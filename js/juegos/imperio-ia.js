// IA de «Imperio».
//  · think(g, p): el «mayordomo». Cada segundo ejecuta las decisiones macro del jugador (las tuyas si eres humano, las de
//    decide() si es la máquina): reparte aldeanos, construye casas, depósitos, granjas y edificios militares, entrena,
//    investiga según el foco, avanza de era cuando se pide, defiende la base y lanza oleadas contra el objetivo.
//  · decide(g, p): las decisiones macro de un jugador de la máquina (cada 5 s).
// Determinista: solo usa el estado del mundo, enteros/operaciones básicas y recorridos en orden fijo.
import { AGES, BUILDINGS, BT, C, CIV, LEVELS, TECH, TECHS, UF, UNITS, UT } from "./imperio-datos.js";
import {hexRing,hexDist2,footprint,buildingCenter} from "./imperio-hex.js";
import { pruneOrders } from "./imperio-ordenes.js";
import { autoExplore, releaseScout, budgetAllows, budgetCharge, budgetThink, fortify } from "./imperio-macro.js";
import { navalThink, choosePort } from "./imperio-mar.js";
import { activeStrategy, strategyProfile, strategyBuildings, activeBuildOrder, strategyThink } from "./imperio-estrategia.js";
import { selectedProduction,forecastProduction } from "./imperio-autoplay.js";
import { apportion, automaticBuildAllowed, macroCanSpend, productionLines, productionCounts, trainPlanned, villagerGoal, landGoal } from "./imperio-plan.js";

const ST = { IDLE: 0, GORES: 1, GATHER: 2, RETURN: 3, GOBUILD: 4, BUILD: 5, GOFARM: 6, FARM: 7, FLEE: 8, GARRISON: 9, AMOVE: 10, GUARD: 11, ATTACK: 12, MOVE: 13 };
const UNREACH = 65535;
const CAT_BLD = { inf: "cuartel", arch: "galeria", cav: "establo", siege: "taller" };
const RES_OF_KIND = [0, 0, 1, 2, 3, 0];  // bayas, caza, madera, oro, piedra, granja → comida/madera/oro/piedra

// ---------- reconocimiento ----------
function scan(g, p) {
  const v = g.views();
  const e = g.e;
  const s = {
    vills: [], mil: [], fleet: [], embarked: 0, idle: [], builders: new Map(), gather: [[], [], [], []], foodSub: [0, 0, 0], farmers: new Map(),
    cat: { inf: 0, arch: 0, cav: 0, siege: 0 }, b: new Map(), done: new Map(), pending: [], milSupply: 0,
  };
  for (let u = 0, high = e.unitHigh(); u < high; u++) {
    if (v.uown[u] !== p) continue;
    const t = v.utype[u];
    const d = UNITS[t];
    if (g.expanded && (v.ustate[u] === 14 || t === UT.aldeano && g.P[p].manual.get(u) === 8)) { s.embarked++; continue; }
    if (g.expanded && d.flags & UF.NAVAL) { s.fleet.push(u); continue; }
    if (t === UT.aldeano) {
      s.vills.push(u);
      const st = v.ustate[u];
      if (st === ST.IDLE) s.idle.push(u);
      else if (st === ST.GOBUILD || st === ST.BUILD) {
        const b = v.utask[u];
        if (!s.builders.has(b)) s.builders.set(b, []);
        s.builders.get(b).push(u);
      } else if (st === ST.GOFARM || st === ST.FARM) { s.gather[0].push(u); s.foodSub[2]++; s.farmers.set(v.utask[u], u); }
      else if (st === ST.GORES || st === ST.GATHER) {
        const k = v.utask[u];
        s.gather[RES_OF_KIND[k] ?? 0].push(u);
        if (k <= 1) s.foodSub[k]++;
      } else if (st === ST.RETURN) {
        const k = v.ucarryT[u];
        s.gather[RES_OF_KIND[k] ?? 0].push(u);
        if (k === 5) { s.foodSub[2]++; s.farmers.set(v.utask[u], u); } else if (k <= 1) s.foodSub[k]++;
      } else if (st === ST.FLEE || st === ST.GARRISON) {
        // cuentan donde estaban
      }
    } else {
      s.mil.push(u);
      if (d.cat) s.cat[d.cat]++;
      s.milSupply += d.cost[0] + d.cost[1] + d.cost[2] * 1.5;
    }
  }
  for (let b = 0, high = e.buildingHigh(); b < high; b++) {
    if (!v.balive[b] || v.bown[b] !== p) continue;
    const key = BUILDINGS[v.btype[b]].key;
    if (!s.b.has(key)) { s.b.set(key, []); s.done.set(key, []); }
    s.b.get(key).push(b);
    if (v.bprog[b] >= 1) s.done.get(key).push(b);
    else s.pending.push(b);
  }
  s.count = (key) => s.b.get(key)?.length ?? 0;
  s.countDone = (key) => s.done.get(key)?.length ?? 0;
  return s;
}

const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

// ---------- colocar edificios ----------
// Busca en espiral alrededor de (ax, ay) un sitio libre. margin: casillas libres alrededor (caminos).
function findSpot(g, p, key, ax, ay, maxR = 24, margin = 1) {
  const bt = BT[key];
  const size = BUILDINGS[bt].size;
  const [x0,y0]=g.anchor(ax,ay,size);
  for (let r = 0; r <= maxR; r++) {
    for (let i = -r; i <= r; i++) {
      for (const [dx, dy] of [[i, -r], [r, i], [-i, r], [-r, -i]]) {
        if (r > 0 && (Math.abs(dx) !== r && Math.abs(dy) !== r)) continue;
        const x = x0 + dx, y = y0 + dy;
        if (g.e.canPlace(bt, p, x, y, margin)) return [x, y];
      }
      if (r === 0) break;
    }
  }
  return null;
}

function build(g, p, key, ax, ay, opts = {}) {
  const bt = BT[key];
  const cost = g.bldCost(p, bt);
  const active = activeStrategy(g.P[p]);
  const category = !active || opts.essential || ["casa","granja","molino","aserradero","campamento"].includes(key) ? null :
    ["centro","mercado"].includes(key) ? "eco" : ["herreria","universidad"].includes(key) ? "mil" : "army";
  if (category && !budgetAllows(g,p,category,cost)) return -1;
  if (!automaticBuildAllowed(g, p, key) || !macroCanSpend(g, p, cost) || !g.canPay(p, cost)) return -1;
  const spot = opts.spot ?? findSpot(g, p, key, ax, ay, opts.maxR ?? 24, opts.margin ?? 1);
  if (!spot) return -1;
  g.pay(p, cost);
  const b = g.place(p, key, spot[0], spot[1], false);
  if (b < 0) g.give(p, cost);
  else if (category) budgetCharge(g,p,category,cost);
  return b;
}

// Baja por un campo de flujo desde (x, y) hasta su origen (p. ej. el borde del bosque más cercano).
function descend(g, f, x, y, steps = 400) {
  let [cx,cy]=g.tileAt(x,y);
  let d = g.e.fieldDist(f, cx, cy);
  if (d >= UNREACH) return null;
  for (let i = 0; i < steps && d > 0; i++) {
    let best = d, bx = cx, by = cy;
    for (const [dx,dy] of (g.hex?g.neighbours:[[-1,-1],[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1],[1,1]])) {
      const nd = g.e.fieldDist(f, cx + dx, cy + dy);
      if (nd < best) { best = nd; bx = cx + dx; by = cy + dy; }
    }
    if (best >= d) break;
    d = best; cx = bx; cy = by;
  }
  return [cx, cy];
}

function home(g, p) {
  const tc = g.mainTC(p);
  if (tc >= 0) return g.bcenter(tc);
  return [g.P[p].startX, g.P[p].startY];
}

// Casilla libre junto al centro urbano (los campos de flujo no tienen valor dentro de un edificio).
function homeTile(g, p) {
  const P = g.P[p];
  const tc = g.mainTC(p);
  if (tc < 0) return [Math.floor(P.startX), Math.floor(P.startY)];
  const v = g.views();
  const x0 = v.bx[tc], y0 = v.by[tc], s = g.hex?2:4;
  if (P.ai.homeTile && P.ai.homeTileB === tc && g.e.isPassable(P.ai.homeTile[0], P.ai.homeTile[1])) return P.ai.homeTile;
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < s + 2 * r; k++) {
      for (const [x, y] of [[x0 + k - r, y0 + s + r], [x0 - 1 - r, y0 + k - r], [x0 + s + r, y0 + k - r], [x0 + k - r, y0 - 1 - r]]) {
        if (g.e.isPassable(x, y)) { P.ai.homeTile = [x, y]; P.ai.homeTileB = tc; return [x, y]; }
      }
    }
  }
  return [x0 + 1, y0 + s];
}
const fieldFromHome = (g, p, f) => { const [x, y] = homeTile(g, p); return g.e.fieldDist(f, x, y); };

// Dirección hacia el centro del mapa (para colocar el ejército y los edificios militares delante).
function forward(g, p) {
  const [hx, hy] = home(g, p);
  const dx = g.W / 2 - hx, dy = g.H / 2 - hy;
  const l = Math.sqrt(dx * dx + dy * dy) || 1;
  return [dx / l, dy / l];
}

// ---------- reparto de aldeanos ----------
function assignVillagers(g, p, s) {
  const P = g.P[p];
  const v = g.views();
  const e = g.e;
  const d = P.dec;
  const busy = new Set();
  for (const list of s.builders.values()) for (const u of list) busy.add(u);
  const workers = s.vills.length - busy.size;
  const hard=g.hex&&P.kind==="ai"&&P.level==="dificil",easy=g.hex&&P.kind==="ai"&&P.level==="facil";
  const early=g.hex&&P.age===0&&s.vills.length<(hard?15:12)&&d.plan?.autoVillagers!==false&&!d.plan?.workers;
  const pct=early?(easy?[62,33,5,0]:[75,25,0,0]):g.revision>=7&&!d.plan?.workers&&P.ai.productionForecast?P.ai.productionForecast.allocation:[d.eco.f,d.eco.w,d.eco.g,d.eco.s];
  // sin oro o piedra alcanzables, ese porcentaje pasa a comida y madera
  const reach = (kind) => fieldFromHome(g, p, e.resFieldSlot(kind)) < UNREACH;
  const avail = [true, reach(2), reach(3), reach(4)];
  const want = pct.map((x, i) => (avail[i] ? x : 0));
  if (!avail[2]) want[0] += pct[2] / 2, want[1] += pct[2] / 2;
  if (!avail[3]) want[1] += pct[3];
  const wsum = want.reduce((a, b) => a + b, 0) || 1;
  const exact=d.plan?.workers||hard||g.revision>=7;
  const target = exact ? Object.values(apportion(Object.fromEntries(want.map((n,i) => [i,n])), workers)) : want.map((x) => Math.round(workers * x / wsum));
  const have = s.gather.map((l) => l.length);
  const deficit = (i) => target[i] - have[i];
  if (deficit(0) <= 0) P.ai.farmWood = false;

  const assign = (u, r) => {
    if (r === 0) assignFood(g, p, s, u);
    else e.orderGather(u, r + 1);
    have[r]++;
  };
  // ociosos
  for (const u of s.idle) {
    if (busy.has(u)) continue;
    let best = 0, bd = -1e9;
    for (let r = 0; r < 4; r++) if (avail[r] && deficit(r) > bd) { bd = deficit(r); best = r; }
    assign(u, best);
  }
  // reequilibrar poco a poco (2 por segundo)
  const tolerance = exact ? 1 : 2;
  const maxMoves = exact ? Math.max(2, Math.min(8, Math.ceil(workers / 10))) : 2;
  for (let moves = 0; moves < maxMoves; moves++) {
    let over = -1, under = -1;
    for (let r = 0; r < 4; r++) {
      if (deficit(r) <= -tolerance && (over < 0 || deficit(r) < deficit(over))) over = r;
      if (avail[r] && deficit(r) >= tolerance && (under < 0 || deficit(r) > deficit(under))) under = r;
    }
    if (over < 0 || under < 0) break;
    const list = s.gather[over];
    // el que menos lleva encima
    let pick = -1, carry = 1e9;
    for (const u of list) if (!busy.has(u) && v.ucarry[u] < carry) { carry = v.ucarry[u]; pick = u; }
    if (pick < 0) break;
    list.splice(list.indexOf(pick), 1);
    have[over]--;
    assign(pick, under);
  }
}

function assignFood(g, p, s, u) {
  const e = g.e;
  const P = g.P[p];
  // bayas y caza cerca (menos de 30 casillas de camino) antes que granjas
  const near = (kind) => fieldFromHome(g, p, e.resFieldSlot(kind)) < 60;
  if (s.foodSub[1] < 7 && near(1)) { e.orderGather(u, 1); s.foodSub[1]++; return; }
  if (s.foodSub[0] < 6 && near(0)) { e.orderGather(u, 0); s.foodSub[0]++; return; }
  // granja libre
  const v = g.views();
  for (const b of s.done.get("granja") ?? []) {
    if (!s.farmers.has(b)) { e.orderFarm(u, b); s.farmers.set(b, u); s.foodSub[2]++; return; }
  }
  // granja nueva junto a un depósito de comida
  const b = newFarm(g, p, s);
  if (b >= 0) {
    // la construye el propio granjero y después la trabaja
    e.orderBuild(u, b);
    s.farmers.set(b, u);
    (P.ai.farmBuilder ??= {})[u] = b;
    return;
  }
  // sin madera para granjas: a la madera mientras tanto
  e.orderGather(u, 2);
  void v;
}

function newFarm(g, p, s) {
  const v = g.views();
  const cost = g.bldCost(p, BT.granja);
  const P = g.P[p];
  if (!automaticBuildAllowed(g, p, "granja")) { P.ai.farmWood = false; return -1; }
  if (!macroCanSpend(g, p, cost) || !g.canPay(p, cost)) { P.ai.farmWood = true; return -1; }
  const drops = [...(s.done.get("centro") ?? []), ...(s.done.get("molino") ?? [])];
  let best = null, bd = 1e9;
  for (const db of drops) {
    const size = BUILDINGS[v.btype[db]].size;
    const x = v.bx[db], y = v.by[db];
    const [cx,cy]=g.bcenter(db);
    if(g.hex){
      for(let r=1;r<=6;r++)for(const [dx,dy] of hexRing(r)){
        const fx=x+dx,fy=y+dy,dd=hexDist2(fx+.833333-cx,fy+.833333-cy);
        if(dd<bd&&g.e.canPlace(BT.granja,p,fx,fy,0)){bd=dd;best=[fx,fy];}
      }
      continue;
    }
    // rejilla de granjas alineada con el depósito, dos anillos
    for (let fy = y - 6; fy <= y + size + 3; fy += 3) {
      for (let fx = x - 6; fx <= x + size + 3; fx += 3) {
        const dd = dist2(fx + 1.5, fy + 1.5, cx, cy);
        if (dd >= bd || dd > (size / 2 + 6) ** 2) continue;
        if (g.e.canPlace(BT.granja, p, fx, fy, 0)) { bd = dd; best = [fx, fy]; }
      }
    }
  }
  if (best) {
    g.pay(p, cost);
    P.ai.needMill = false;
    P.ai.farmWood = false;
    return g.place(p, "granja", best[0], best[1], false);
  }
  P.ai.needMill = true;
  return -1;
}

// ---------- constructores ----------
function staffBuildings(g, p, s) {
  const v = g.views();
  const e = g.e;
  const P = g.P[p];
  if(g.revision>=7&&P.ai.forwardFieldSite!=null){
    const b=P.ai.forwardFieldSite;
    if(!v.balive[b]||v.bown[b]!==p||v.bprog[b]>=1){e.clearOrder(p,8);delete P.ai.forwardFieldSite;}
  }
  for (const b of s.pending) {
    const key = BUILDINGS[v.btype[b]].key;
    const have = s.builders.get(b)?.length ?? 0;
    if (key === "granja") {
      // la construye su granjero; si nadie, el aldeano libre más cercano
      if (have > 0) continue;
    }
    const want = g.revision>=7&&P.ai.forwardSite===b?Math.min(4,Math.max(2,Math.floor(s.vills.length/8))):key === "centro" || key === "castillo" ? 4 : (key === "casa" || key === "granja" || BUILDINGS[v.btype[b]].wall ? 1 : 2);
    if (have >= want) continue;
    // aldeano más cercano que no esté construyendo ni en una granja
    const [cx, cy] = g.bcenter(b);
    let best = -1, bd = 1e12;
    for (const u of s.vills) {
      const st = v.ustate[u];
      if (st === ST.GOBUILD || st === ST.BUILD || st === ST.FARM || st === ST.GOFARM || st === ST.FLEE || st === ST.GARRISON) continue;
      const dd = dist2(v.ux[u], v.uy[u], cx, cy);
      // preferir leñeros y ociosos
      const bias = (st === ST.IDLE ? 0.5 : (v.utask[u] === 2 ? 0.8 : 1));
      if (dd * bias < bd) { bd = dd * bias; best = u; }
    }
    if (best >= 0) {
      if(g.revision>=7&&P.ai.forwardFieldSite===b)e.orderBuildAt(best,b,e.orderSlot(p,8));
      else e.orderBuild(best, b);
      if (!s.builders.has(b)) s.builders.set(b, []);
      s.builders.get(b).push(best);
    }
  }
  // granjeros que terminaron de construir su granja: a trabajarla
  if (P.ai.farmBuilder) {
    for (const [uk, b] of Object.entries(P.ai.farmBuilder)) {
      const u = Number(uk);
      if (v.uown[u] !== p || !v.balive[b]) { delete P.ai.farmBuilder[uk]; continue; }
      if (v.bprog[b] >= 1 && v.ustate[u] === ST.IDLE) { e.orderFarm(u, b); delete P.ai.farmBuilder[uk]; }
    }
  }
}

// ---------- depósitos ----------
const DROP_TASKS=[
  {key:"aserradero",kind:2,resource:1,drop:1},
  {key:"campamento",kind:3,resource:2,drop:2},
  {key:"campamento",kind:4,resource:3,drop:2},
  {key:"molino",kind:0,resource:0,drop:0},
];
function bestDropSpot(g,p,s,only=null,forced=false) {
  const v=g.views(),e=g.e,stock=g.res(p),P=g.P[p],rich=stock[1]>=500;
  const candidateTasks=DROP_TASKS.filter(t=>!only||t.key===only);
  const [hx,hy]=homeTile(g,p);
  let best=null;
  for(const task of candidateTasks){
    if(!automaticBuildAllowed(g,p,task.key))continue;
    const list=s.gather[task.resource].filter(u=>task.resource!==0||v.utask[u]===0&&[ST.GORES,ST.GATHER].includes(v.ustate[u]));
    const positions=[];
    for(const u of list){
      let spot;
      if(v.ustate[u]===ST.GATHER)spot=g.tileAt(v.ux[u],v.uy[u]);
      else if(v.ustate[u]===ST.GORES)spot=descend(g,e.resFieldSlot(task.kind),v.ux[u],v.uy[u],150);
      if(!spot)continue;
      const distance=e.fieldDist(e.dropFieldSlot(p,task.drop),...spot)/2;
      if(distance>=UNREACH/2)continue;
      if(distance>=(rich?4:8)||forced)positions.push({spot,distance});
    }
    if(!positions.length&&forced){
      const spot=descend(g,e.resFieldSlot(task.kind),hx,hy,150);
      if(spot)positions.push({spot,distance:e.fieldDist(e.dropFieldSlot(p,task.drop),...spot)/2});
    }
    if(!positions.length)continue;
    const deposits=[...(s.b.get(task.key)||[]),...(forced?[]:s.b.get("centro")||[])];
    // Several workers at the same vein count as one candidate, but all of
    // their avoided walking contributes to the construction decision.
    const candidates=new Set();
    for(const {spot} of positions){
      const key=spot[1]*g.W+spot[0];
      if(candidates.has(key))continue;candidates.add(key);
      const anchor=findSpot(g,p,task.key,spot[0]+.5,spot[1]+.5,4,0);
      if(!anchor)continue;
      const [x,y]=buildingCenter(...anchor,BUILDINGS[BT[task.key]].size,g.hex);
      if(deposits.some(b=>v.balive[b]&&hexDist2(g.bcenter(b)[0]-x,g.bcenter(b)[1]-y)<(rich?3.7:5)**2))continue;
      if(deposits.some(b=>v.balive[b]&&v.bprog[b]<1&&hexDist2(g.bcenter(b)[0]-x,g.bcenter(b)[1]-y)<9**2))continue;
      const gain=positions.reduce((total,{spot:[q,r],distance})=>total+Math.max(0,Math.min(40,distance)-Math.sqrt(hexDist2(q+.5-x,r+.5-y))-1),0);
      const threshold=forced?0:rich?4:16;
      if(gain>=threshold&&(!best||gain>best.gain))best={key:task.key,anchor,gain};
    }
  }
  return best;
}
function efficientDrops(g,p,s) {
  const P=g.P[p],v=g.views(),stock=g.res(p),rich=stock[1]>=500;
  if(g.tick<(P.ai.nextDropCheck||0))return;
  P.ai.nextDropCheck=g.tick+(rich?20:35);
  const pending=s.pending.filter(b=>["molino","aserradero","campamento"].includes(BUILDINGS[v.btype[b]].key)).length;
  if(pending>=(rich?Math.min(3,Math.max(1,Math.floor(s.vills.length/12))):1))return;
  const choice=bestDropSpot(g,p,s);
  if(choice){
    const cost=g.bldCost(p,BT[choice.key]);
    if(affordable(g,p,cost)&&build(g,p,choice.key,0,0,{spot:choice.anchor,margin:0})>=0)return;
  }
  if(P.ai.needMill&&affordable(g,p,g.bldCost(p,BT.molino))){
    const [hx,hy]=home(g,p),[fx,fy]=forward(g,p),n=s.count("molino"),side=n%2?1:-1;
    if(build(g,p,"molino",hx-fx*10+side*fy*8,hy-fy*10-side*fx*8,{maxR:18,margin:2})>=0)P.ai.needMill=false;
  }
}
function dropSites(g, p, s) {
  if(g.revision>=7){efficientDrops(g,p,s);return;}
  const e = g.e;
  const v = g.views();
  const P = g.P[p];
  const [hx, hy] = homeTile(g, p);
  const pendingKey = (key) => s.pending.some((b) => BUILDINGS[v.btype[b]].key === key);
  const plan = [
    { key: "aserradero", kind: 2, list: s.gather[1], d: 1 },
    { key: "campamento", kind: 3, list: s.gather[2], d: 2 },
    { key: "campamento", kind: 4, list: s.gather[3], d: 2 },
    { key: "molino", kind: 0, list: [], d: 0 },
  ];
  for (const it of plan) {
    if (pendingKey(it.key)) continue;
    if (it.key === "molino") {
      // un molino junto a las bayas (y, más adelante, para más granjas)
      if (s.count("molino") === 0 && s.foodSub[0] >= 2) {
        const spot = descend(g, e.resFieldSlot(0), hx, hy);
        if (spot && dist2(spot[0], spot[1], hx, hy) > 36) { build(g, p, "molino", spot[0], spot[1], { maxR: 5 }); return; }
      }
      if (P.ai.needMill) {
        // no caben más granjas: molino nuevo con sitio libre alrededor, detrás o a los lados de la base
        const [fx, fy] = forward(g, p);
        const n = s.count("molino");
        const side = n % 2 ? 1 : -1;
        const b = build(g, p, "molino", hx - fx * 11 + side * fy * 9, hy - fy * 11 - side * fx * 9, { maxR: 20, margin: 3 });
        if (b >= 0) P.ai.needMill = false;
        return;
      }
      continue;
    }
    if (it.list.length === 0) continue;
    // distancia media al depósito de los que recolectan
    let total = 0, n = 0, sx = 0, sy = 0;
    for (const u of it.list) {
      if (v.ustate[u] !== ST.GATHER) continue;
      const dd = e.fieldDist(e.dropFieldSlot(p,it.d),...g.tileAt(v.ux[u],v.uy[u]));
      if (dd >= UNREACH) continue;
      total += dd / 2; n++; sx += v.ux[u]; sy += v.uy[u];
    }
    if (n === 0) {
      // nadie recolectando todavía: depósito en el recurso más cercano si está lejos del centro urbano
      const spot = descend(g, e.resFieldSlot(it.kind), hx, hy);
      if (!spot) continue;
      if (dist2(spot[0], spot[1], hx, hy) < 49) continue;
      const near = (s.b.get(it.key) ?? []).some((b) => { const [bx, by] = g.bcenter(b); return dist2(bx, by, spot[0], spot[1]) < 49; });
      if (!near) { build(g, p, it.key, spot[0], spot[1], { maxR: 5 }); return; }
      continue;
    }
    if (total / n > 6 && n >= 2) {
      build(g, p, it.key, sx / n, sy / n, { maxR: 6 });
      return;
    }
  }
}

// ---------- casas ----------
function housing(g, p, s) {
  const P = g.P[p];
  const cap = g.popCap(p);
  const limit = g.settings.popLimit + P.popBonus;
  if (cap >= limit) return;
  const producers = 1 + s.countDone("cuartel") + s.countDone("galeria") + s.countDone("establo") + s.countDone("taller") + s.countDone("castillo");
  const pendingHouses = s.pending.filter((b) => g.views().btype[b] === BT.casa).length;
  const room = cap + pendingHouses * 5 - g.pop(p) - (g.revision >= 4 ? g.queuedPop(p) : 0);
  if (room > 2 + Math.min(producers, 6) * 1.5) return;
  if (pendingHouses >= 1 + Math.floor(producers / 3)) return;
  const [hx, hy] = home(g, p);
  const [fx, fy] = forward(g, p);
  const n = s.count("casa");
  // detrás del centro urbano, en abanico
  const ang = [[0, 1], [1, 0.5], [-1, 0.5], [1, -0.3], [-1, -0.3], [0.5, 1], [-0.5, 1]][n % 7];
  const r = 7 + Math.floor(n / 7) * 3;
  const ax = hx - fx * r * ang[1] + fy * r * ang[0];
  const ay = hy - fy * r * ang[1] - fx * r * ang[0];
  build(g, p, "casa", ax, ay, { maxR: 14 });
}

// ---------- militares ----------
// Reconocimiento por sectores pequeños alrededor de las tropas y edificios aliados.
// Se conserva el recuerdo de los edificios vistos. No se usa el mapa de niebla de la pantalla
// local, que es distinto en cada cliente de una partida sincronizada.
const VISION_DISCS=Array.from({length:21},(_,radius)=>{
  const offsets=[];
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++)
    if(hexDist2(dx,dy)<=radius*radius+radius)offsets.push([dx,dy]);
  return offsets;
});
function hexIntelligence(g,p) {
  const P=g.P[p],ai=P.ai,v=g.views(),period=P.kind==="ai"?{facil:65,normal:45,dificil:25}[P.level]||45:35;
  if(ai.intel&&g.tick-ai.intelAt<period)return ai.intel;
  const coverage=ai.intel?.coverage||new Uint8Array(g.N),explored=ai.intel?.explored||new Uint8Array(g.N);
  const memory=ai.intel?.memory||new Map(),buildings=new Set(),unitIds=new Set();
  coverage.fill(0);
  const sources=new Map();
  const reveal=(x,y,r)=>{
    const [q,s]=g.tileAt(x,y),i=s*g.W+q;
    if(q<0||s<0||q>=g.W||s>=g.H)return;
    const radius=Math.max(0,Math.min(20,Math.floor(r)));
    if((sources.get(i)??-1)<radius)sources.set(i,radius);
  };
  const visible=(x,y)=>{
    const [q,r]=g.tileAt(x,y);return q>=0&&r>=0&&q<g.W&&r<g.H&&coverage[r*g.W+q]===1;
  };
  for(let u=0;u<g.e.unitHigh();u++){
    const owner=v.uown[u];
    if(owner===255||g.enemies(p,owner)||v.ustate[u]===ST.GARRISON||v.ustate[u]===14)continue;
    reveal(v.ux[u],v.uy[u],v.us[(owner*g.NUT+v.utype[u])*28+9]);
  }
  for(let b=0;b<g.e.buildingHigh();b++){
    if(!v.balive[b]||g.enemies(p,v.bown[b]))continue;
    const owner=v.bown[b],type=v.btype[b];
    reveal(...g.bcenter(b),v.bs[(owner*g.NBT+type)*16+6]+1);
  }
  for(const [tile,radius] of sources){
    const q=tile%g.W,r=Math.floor(tile/g.W);
    for(const [dx,dy] of VISION_DISCS[radius]){
      const x=q+dx,y=r+dy;
      if(x<0||y<0||x>=g.W||y>=g.H)continue;
      const i=y*g.W+x;coverage[i]=1;explored[i]=1;
    }
  }
  const mix={inf:0,arch:0,cav:0,siege:0,mounted:0,total:0};
  for(let u=0;u<g.e.unitHigh();u++){
    const owner=v.uown[u];
    if(owner===255||!g.enemies(p,owner)||v.ustate[u]===ST.GARRISON||v.ustate[u]===14||!visible(v.ux[u],v.uy[u]))continue;
    unitIds.add(u);
    const unit=UNITS[v.utype[u]],cat=unit.cat;
    if(cat&&Object.hasOwn(mix,cat)){mix[cat]++;mix.total++;if(unit.mounted)mix.mounted++;}
  }
  const visibleSites=new Set();
  for(let b=0;b<g.e.buildingHigh();b++){
    if(!v.balive[b]||!g.enemies(p,v.bown[b]))continue;
    const type=v.btype[b],key=v.by[b]*g.W+v.bx[b];
    if(!footprint(BUILDINGS[type].size).some(([dx,dy])=>coverage[(v.by[b]+dy)*g.W+v.bx[b]+dx]))continue;
    const [x,y]=g.bcenter(b);
    buildings.add(b);visibleSites.add(key);
    memory.set(key,{x,y,type,owner:v.bown[b],seen:g.tick});
  }
  // Remember last known positions until the remembered site is observed empty.
  for(const [key,site] of memory)if(visible(site.x,site.y)&&!visibleSites.has(key))memory.delete(key);
  ai.intelAt=g.tick;
  return ai.intel={coverage,explored,memory,buildings,unitIds,mix,visible};
}
function scoutingTarget(g,p,cx,cy,units) {
  const intel=hexIntelligence(g,p), ai=g.P[p].ai, v=g.views();
  const remembered=[...intel.memory.values()].sort((a,b)=>hexDist2(a.x-cx,a.y-cy)-hexDist2(b.x-cx,b.y-cy)||b.seen-a.seen);
  const candidates=remembered.map(site=>({x:site.x,y:site.y,score:-1000}));
  const sector=12;
  for(let r=6;r<g.H-6;r+=sector)for(let q=6;q<g.W-6;q+=sector){
    const key=r*g.W+q;
    if(intel.explored[key]||ai.unreachable?.has(key))continue;
    candidates.push({x:q+.5,y:r+.5,score:hexDist2(q-cx,r-cy)});
  }
  candidates.sort((a,b)=>a.score-b.score);
  for(const candidate of candidates.slice(0,16)){
    const [x,y]=g.tileAt(candidate.x,candidate.y),field=g.e.setOrderPoint(p,0,x,y,3);
    if (units.length && !units.some(u => g.e.fieldDist(field, ...g.tileAt(v.ux[u], v.uy[u])) < 65535)) {
      (ai.unreachable??=new Set()).add(y*g.W+x);continue;
    }
    ai.aimPoint=[x,y];ai.aimB=null;return true;
  }
  return false;
}
function intelligence(g, p) {
  if(g.hex)return hexIntelligence(g,p);
  const ai = g.P[p].ai;
  if (ai.intel && g.tick - ai.intelAt < 50) return ai.intel;
  const v = g.views(), cell = 8, cols = Math.ceil(g.W / cell), rows = Math.ceil(g.H / cell);
  const coverage = new Uint8Array(cols * rows);
  const reveal = (x, y, radius) => {
    const x0 = Math.max(0, Math.floor((x - radius) / cell)), x1 = Math.min(cols - 1, Math.floor((x + radius) / cell));
    const y0 = Math.max(0, Math.floor((y - radius) / cell)), y1 = Math.min(rows - 1, Math.floor((y + radius) / cell));
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) coverage[cy * cols + cx] = 1;
  };
  for (let u = 0; u < g.e.unitHigh(); u++) if (v.uown[u] !== 255 && !g.enemies(p, v.uown[u]) && v.ustate[u] !== ST.GARRISON && v.ustate[u] !== 14)
    reveal(v.ux[u], v.uy[u], UNITS[v.utype[u]].los);
  for (let b = 0; b < g.e.buildingHigh(); b++) if (v.balive[b] && !g.enemies(p, v.bown[b]) && v.bprog[b] >= 1) {
    const [x, y] = g.bcenter(b);
    reveal(x, y, BUILDINGS[v.btype[b]].los);
  }
  const visible = (x, y) => coverage[Math.floor(y / cell) * cols + Math.floor(x / cell)] === 1;
  const mix = { inf: 0, arch: 0, cav: 0, siege: 0, mounted: 0, total: 0 };
  for (let u = 0; u < g.e.unitHigh(); u++) {
    if (v.uown[u] === 255 || !g.enemies(p, v.uown[u]) || !visible(v.ux[u], v.uy[u])) continue;
    const unit = UNITS[v.utype[u]], cat = unit.cat;
    if (cat && Object.hasOwn(mix, cat)) { mix[cat]++; mix.total++; if(unit.mounted)mix.mounted++; }
  }
  const buildings = ai.intel?.buildings || new Set();
  for (let b = 0; b < g.e.buildingHigh(); b++) if (v.balive[b] && g.enemies(p, v.bown[b])) {
    const [x, y] = g.bcenter(b);
    if (visible(x, y)) buildings.add(b);
  }
  for (const b of buildings) if (!v.balive[b]) buildings.delete(b);
  ai.intelAt = g.tick;
  ai.intel = { buildings, mix };
  return ai.intel;
}

function enemyMix(g, p) {
  if (g.modern) return intelligence(g, p).mix;
  const P = g.P[p];
  if (P.ai.mixAt && g.tick - P.ai.mixAt < 100) return P.ai.mix;
  const v = g.views();
  const mix = { inf: 0, arch: 0, cav: 0, siege: 0, total: 0 };
  for (let u = 0; u < g.e.unitHigh(); u++) {
    const o = v.uown[u];
    if (o === 255 || !g.enemies(p, o)) continue;
    const d = UNITS[v.utype[u]];
    if (!d.cat) continue;
    mix[d.cat]++;
    mix.total++;
  }
  P.ai.mix = mix;
  P.ai.mixAt = g.tick;
  return mix;
}

function chooseUnit(g, p, cat, s) {
  const P = g.P[p];
  const civ = CIV[P.civ];
  const mix = enemyMix(g, p);
  const share = (k) => (mix.total ? mix[k] / mix.total : 0);
  const rot = (P.ai.rot = (P.ai.rot ?? 0) + 1);
  const uu = UNITS[UT[civ.unique]];
  const hasCastle = s.countDone("castillo") > 0;
  if (cat === "inf") {
    if (P.age === 0) return g.expanded && P.dec.army.arch >= P.dec.army.inf && rot % 3 === 0 ? UT.hondero : UT.milicia;
    const mounted = share("cav") + (g.revision>=4 ? share("mounted")*.8 : 0);
    const spear = mounted > 0.3 || (rot % 3 === 0 && mounted > 0.1);
    return g.lineUnit(p, spear ? "lanza" : "espada");
  }
  if (cat === "arch") {
    if (P.age === 0) return -1;
    if (share("arch") > 0.35 && rot % 3 !== 0) return g.lineUnit(p, "hostig");
    if (P.age >= 2 && (civ.key === "estepa" ? rot % 2 === 0 : rot % 5 === 0)) return UT.arquero_caballo;
    return g.lineUnit(p, "arco");
  }
  if (cat === "cav") {
    if (P.age === 0) return -1;
    const r = g.res(p);
    if (g.expanded && P.age >= 2 && (share("cav")+(g.revision>=4?share("mounted")*.8:0)) > .28 && r[2] >= 60) return UT.camello;
    if (P.age >= 2 && r[2] >= 75 && share("arch") < 0.5) return g.lineUnit(p, "pesada");
    return g.lineUnit(p, "ligera");
  }
  if (cat === "siege") {
    if (P.age < 2) return -1;
    if (P.dec.posture === "atacar" && (s.cat.siege === 0 || rot % 3 !== 0)) return UT.ariete;
    return share("inf") > 0.4 && rot % 2 === 0 ? UT.escorpion : g.lineUnit(p, "mangonel");
  }
  if (cat === "unique" && hasCastle) return g.uniqueUnit(p);
  void uu;
  return -1;
}

function reserveFor(g, p, category = null) {
  const P = g.P[p];
  const r = [0, 0, 0, 0];
  if (P.wantAge || P.ai.strategyAgeSaving || (P.kind === "ai" && P.ai.ageSoon)) {
    const c = g.ageCost(p);
    if (c) for (let i = 0; i < 4; i++) r[i] += c[i];
  }
  // madera para granjas: la comida va antes que el ejército
  if (P.ai.farmWood) r[1] += 2 * g.bldCost(p, BT.granja)[1];
  if(g.revision>=7&&category!=="research"&&P.ai.techSaving) {
    const cost=g.techCost(p,P.ai.techSaving);
    cost.forEach((n,i)=>r[i]+=n);
  }
  if (g.expanded && (P.ai.colony || P.ai.expedition?.colonize)) {
    const c=g.bldCost(p,BT.centro); r[1]+=c[1]; r[3]+=c[3];
  }
  if(g.expanded && P.kind==="ai" && P.ai.siegeNeeded && (P.ai.lastScan?.cat.siege??0)<2 && category!=="siege"){
    // Una muralla enemiga necesita máquinas. Reservar sus materiales evita
    // que la cola de arqueros consuma toda la madera antes de fabricar asedio.
    if(!g.has(p,"taller"))r[1]+=g.bldCost(p,BT.taller)[1];
    else { const c=g.unitCost(p,UT.ariete);r[1]+=c[1];r[2]+=c[2]; }
  }
  return r;
}
function affordable(g, p, cost, category = null) {
  const r = g.res(p);
  const res = reserveFor(g, p, category);
  return macroCanSpend(g, p, cost) && cost.every((c,i) => g.revision >= 4 && c === 0 || r[i] - res[i] >= c);
}

function villagers(g, p, s) {
  if(g.revision>=6&&g.P[p].dec.plan?.autoVillagers===false)return;
  const P = g.P[p], exact = P.dec.plan?.goals?.vill != null;
  const counts = exact ? productionCounts(g, p) : null;
  const live = exact ? counts.live[UT.aldeano] : s.vills.length;
  let queued = exact ? counts.queued[UT.aldeano] : 0;
  if (!exact) for (const tc of s.done.get("centro") ?? []) for (const it of g.bq[tc] ?? []) if (it.kind === "unit") queued++;
  let free = g.popCap(p) - g.pop(p) - g.queuedPop(p);
  for (const tc of s.done.get("centro") ?? []) {
    if (g.busy(tc) || free <= 0) continue;
    if (live + queued >= villagerGoal(g, p)) break;
    const cost = g.unitCost(p, UT.aldeano);
    if (macroCanSpend(g,p,cost) && (g.revision>=6?(live+queued<[16,24,34,42][P.age]||affordable(g,p,cost)):activeStrategy(P)&&live+queued<[20,30,42,42][P.age]||budgetAllows(g,p,"vill",cost)) && g.trainUnit(p, tc, UT.aldeano)) { budgetCharge(g, p, "vill", cost); queued++; free--; }
  }
}

function production(g, p, s) {
  const P = g.P[p], v = g.views(), d = P.dec;
  if (trainPlanned(g, p, "land", s, (b, t) => {
    const cost = g.unitCost(p, t);
    if (g.revision>=7&&P.ai.techSaving&&TECH[P.ai.techSaving]?.bld===UNITS[t].bld&&g.canPay(p,g.techCost(p,P.ai.techSaving)))return false;
    if (!affordable(g, p, cost, UNITS[t].cat) || !budgetAllows(g, p, "army", cost) || !g.trainUnit(p, b, t)) return false;
    budgetCharge(g, p, "army", cost);
    return true;
  })) return;
  let free = g.popCap(p) - g.pop(p) - g.queuedPop(p);
  if (d.plan?.goals?.land != null) {
    const {live, queued} = productionCounts(g, p);
    const soldiers = UNITS.reduce((n, unit, t) => n + (t !== UT.aldeano && !(unit.flags & UF.NAVAL) ? live[t] + queued[t] : 0), 0);
    free = Math.min(free, d.plan.goals.land - soldiers);
  }
  // ejército
  const army = s.mil.length;
  const goal = landGoal(g, p, s.vills.length);
  if (g.hex && P.kind === "ai" && P.level === "facil") {
    const counts = productionCounts(g, p);
    const queued = counts.queued.reduce((sum, count, type) => sum + (type !== UT.aldeano && !(UNITS[type].flags & UF.NAVAL) ? count : 0), 0);
    free = Math.min(free, goal - army - queued);
  }
  if (army >= goal || free <= 0) return;
  const total = d.army.inf + d.army.arch + d.army.cav + d.army.siege || 1;
  const planned = { ...s.cat };
  if (g.modern) for (const list of s.done.values()) for (const b of list) for (const it of g.bq[b] ?? []) {
    const cat = it.kind === "unit" && UNITS[it.key].cat;
    if (cat && Object.hasOwn(planned, cat)) planned[cat]++;
  }
  const order = ["inf", "arch", "cav", "siege"].sort((a, b) => (planned[a] / Math.max(1, d.army[a])) - (planned[b] / Math.max(1, d.army[b])) || a.localeCompare(b));
  for (const cat of order) {
    if (d.army[cat] <= 0) continue;
    for (const b of s.done.get(CAT_BLD[cat]) ?? []) {
      if (g.busy(b) || free <= 0) continue;
      let t = chooseUnit(g, p, cat, s);
      if (g.revision >= 4 && (t < 0 || !affordable(g,p,g.unitCost(p,t),cat) || !budgetAllows(g,p,"army",g.unitCost(p,t)))) {
        // Use the preferred counter first, but keep a production building working
        // when its ideal recruit is unaffordable. Exact compositions bypass this.
        const alternatives = {inf:[g.lineUnit(p,"lanza"),g.lineUnit(p,"espada")],arch:[g.lineUnit(p,"hostig"),g.lineUnit(p,"arco")],cav:[g.lineUnit(p,"ligera"),g.lineUnit(p,"pesada"),UT.camello],siege:[UT.escorpion,UT.ariete,g.lineUnit(p,"mangonel")]}[cat];
        const candidates = [t,...alternatives];
        t = candidates.find(type => type >= 0 && UNITS[type].age <= P.age && UNITS[type].bld === CAT_BLD[cat] && affordable(g,p,g.unitCost(p,type),cat) && budgetAllows(g,p,"army",g.unitCost(p,type))) ?? -1;
      }
      if (t < 0) continue;
      const cost = g.unitCost(p, t);
      if (!affordable(g, p, cost, cat) || !budgetAllows(g, p, "army", cost)) continue;
      if (g.trainUnit(p, b, t)) { budgetCharge(g, p, "army", cost); free--; planned[cat]++; }
    }
  }
  // castillo: unidad única
  const uniqCat = UNITS[UT[CIV[P.civ].unique]].cat;
  if (d.army[uniqCat] > 0) {
    for (const b of s.done.get("castillo") ?? []) {
      if (g.busy(b) || free <= 0) continue;
      const t = g.expanded && P.age === 3 && P.dec.posture === "atacar" && (P.ai.siegeNeeded || s.cat.siege > 1 && (P.ai.thinks || 0) % 4 === 0) ? UT.trebuchet : g.uniqueUnit(p);
      const cost = g.unitCost(p, t);
      if (affordable(g, p, cost, t===UT.trebuchet?"siege":null) && budgetAllows(g, p, "army", cost) && g.trainUnit(p, b, t)) { budgetCharge(g, p, "army", cost); free--; }
    }
  }
  void total; void v;
}

function pressureKind(P){return strategyProfile(P)?.pressure||(activeStrategy(P)?.key==="tower"?"torre":null);}
function forwardFortification(g,p,s,key) {
  const P=g.P[p],ai=P.ai,v=g.views(),e=g.e;
  if(g.tick<(ai.pressureRetry||0))return false;
  ai.pressureRetry=g.tick+45;
  const [hx,hy]=home(g,p),intel=intelligence(g,p);
  const posts=g.buildingsOf(p,key),pending=posts.filter(b=>v.bprog[b]<1);
  const history=ai.pressureHistory??=[];
  for(const record of history){
    if(record.failedAt!=null)continue;
    const alive=v.balive[record.b]&&v.bown[record.b]===p&&v.btype[record.b]===BT[record.key];
    const center=alive?g.bcenter(record.b):null;
    if(!center||hexDist2(center[0]-record.x,center[1]-record.y)>.1)record.failedAt=g.tick;
  }
  ai.pressureHistory=history.filter(record=>record.failedAt==null||g.tick-record.failedAt<1800);
  if(pending.length||ai.forwardFieldSite!=null)return false;
  const lost=ai.pressureHistory.filter(record=>record.failedAt!=null);
  if(lost.length&&s.mil.length<6)return false;
  const targets=[...intel.memory.values()].filter(site=>!BUILDINGS[site.type].wall);
  const valuable=site=>["campamento","aserradero","molino","centro"].includes(BUILDINGS[site.type].key)?0:1;
  targets.sort((a,b)=>valuable(a)-valuable(b)||hexDist2(a.x-hx,a.y-hy)-hexDist2(b.x-hx,b.y-hy));
  const size=BUILDINGS[BT[key]].size,range=v.bs[(p*g.NBT+BT[key])*16+4]||8;
  for(const site of targets.slice(0,8)){
    // Set the first strongpoint on the friendly-facing edge of the known
    // enemy economy, then cover different approaches with later towers.
    const dx=site.x-hx,dy=site.y-hy,distance=Math.sqrt(hexDist2(dx,dy))||1;
    if(distance<12)continue;
    for(const offset of [0,1,-1,2,-2,3,-3]){
      const side=offset*4,back=Math.max(5,Math.min(9,range*.85));
      const x=site.x-dx/distance*back-dy/distance*side,y=site.y-dy/distance*back+dx/distance*side;
      const anchor=findSpot(g,p,key,x,y,2,0);
      if(!anchor)continue;
      const [cx,cy]=buildingCenter(...anchor,size,g.hex);
      if(posts.some(b=>hexDist2(g.bcenter(b)[0]-cx,g.bcenter(b)[1]-cy)<5.5**2))continue;
      if(lost.some(record=>hexDist2(record.x-cx,record.y-cy)<7**2))continue;
      if(intel.memory.size>2&&targets.some(enemy=>BUILDINGS[enemy.type].atk>0&&hexDist2(enemy.x-cx,enemy.y-cy)<(BUILDINGS[enemy.type].range+.5)**2))continue;
      if(hexDist2(cx-site.x,cy-site.y)>12**2)continue;
      const [qx,qy]=g.tileAt(cx,cy),field=e.setOrderPoint(p,8,qx,qy,2);
      const reachable=s.vills.some(u=>e.fieldDist(field,...g.tileAt(v.ux[u],v.uy[u]))<UNREACH);
      e.clearOrder(p,8);
      if(!reachable)continue;
      const b=build(g,p,key,cx,cy,{spot:anchor,margin:0});
      if(b>=0){ai.forwardSite=b;ai.forwardFieldSite=b;e.setOrderBuilding(p,8,b);ai.pressureHistory.push({b,key,x:cx,y:cy});g.alert(p,"build",key==="torre"?"Forward tower ordered":"Forward castle ordered",b,cx,cy,BUILDINGS[BT[key]].icon);return true;}
      return false;
    }
  }
  return false;
}

// Las obras encargadas se cuentan desde que existe el cimiento. Los objetivos
// explícitos preceden a la construcción orientativa y se reponen si hay bajas.
function plannedInfrastructure(g, p, s) {
  const P = g.P[p], plan = P.dec.plan;
  if (!plan || !s.vills.length) return;
  const targets={...strategyBuildings(P,g.revision),...plan.build};
  const land = plan.mix?.land;
  if ((land || plan.goals?.land > 0) && P.dec.city !== "manual" && (g.revision<7||!plan.strategyLandOff)) for (const line of productionLines(g, p, "land")) {
    const wanted = land ? land[line.key] > 0 : P.dec.army[UNITS[line.type].cat] > 0;
    if (wanted && line.unlocked && targets[line.bld] == null) targets[line.bld] = 1;
  }
  if ((plan.mix?.sea || plan.goals?.sea > 0) && P.dec.navy !== false && P.dec.city !== "manual" && targets.muelle == null) targets.muelle = 1;
  if (!Object.values(targets).some(n => n > 0)) return;
  const pending = g.buildingsOf(p).filter(b => g.views().bprog[b] < 1).length;
  let room = Math.max(0, Math.min(8, 1 + Math.floor(s.vills.length / 10)) - pending);
  if (!room) return;
  const [hx, hy] = home(g, p), [fx, fy] = forward(g, p);
  // El jugador puede adelantar un tipo de obra al resto de sus encargos.
  const ordered=g.revision>=6?activeBuildOrder(P,g.revision).map(row=>row.key):[];
  const order=[...new Set([...ordered,"centro","casa","granja","molino","aserradero","campamento","cuartel","galeria","establo","taller","monasterio","castillo","herreria","mercado","universidad","torre","muelle","empalizada","muralla","puerta"])];
  const first=plan.firstBuild||(g.revision<6?strategyProfile(P)?.first:null);
  if (first && order.includes(first)) { order.splice(order.indexOf(first),1); order.unshift(first); }
  const retry = P.ai.planBuildRetry ??= {};
  for (const key of order) {
    const target = targets[key], def = BUILDINGS[BT[key]];
    if (target == null || !g.availableBuilding(BT[key]) || def.age > P.age || !room || g.tick < (retry[key] || 0)) continue;
    let count = g.buildingsOf(p, key).length;
    while (count < target && room > 0) {
      if (key === "muelle") {
        if (!choosePort(g, p, s, true)) break;
      } else if(g.revision>=7&&key===pressureKind(P)){
        if(!affordable(g,p,g.bldCost(p,BT[key]))||!forwardFortification(g,p,s,key))break;
      } else {
        const side = count % 2 ? 1 : -1;
        const radius = key === "centro" ? 12 + Math.floor(count / 4) * 8 : 6 + Math.floor(count / 3) * 4;
        let ax = hx + fx * radius * (key === "casa" || key === "granja" ? -1 : 1) + fy * side * radius;
        let ay = hy + fy * radius * (key === "casa" || key === "granja" ? -1 : 1) - fx * side * radius;
        if (g.revision<7&&activeStrategy(P)?.key === "tower" && key === "torre") {
          const enemy = nearestEnemyBuilding(g,p,hx,hy,9999);
          if (enemy >= 0) {
            const [ex,ey] = g.bcenter(enemy), dx=ex-hx, dy=ey-hy, distance=Math.sqrt(dx*dx+dy*dy)||1;
            const advance = Math.max(8,distance-8+count*2);
            ax = hx+dx/distance*advance; ay = hy+dy/distance*advance;
          } else {
            ax = hx + fx * (17 + count * 9); ay = hy + fy * (17 + count * 9);
          }
        }
        const cost = g.bldCost(p, BT[key]);
        if (!g.canPay(p, cost) || !macroCanSpend(g, p, cost) || g.revision>=7 && !plan.build?.[key] && !affordable(g,p,cost)) break;
        const drop=g.revision>=7&&["molino","aserradero","campamento"].includes(key)?bestDropSpot(g,p,s,key,true):null;
        if (build(g, p, key, ax, ay, { spot:drop?.anchor, maxR: Math.min(40, 18 + count), margin: key === "granja" || drop ? 0 : 1 }) < 0) { retry[key] = g.tick + 50; break; }
      }
      count++; room--;
    }
    if(g.revision>=6&&ordered.includes(key)&&count<target&&P.dec.city!=="manual"&&!(g.revision>=7&&key===pressureKind(P)))return;
  }
}

// ---------- edificios militares y de era ----------
function infrastructure(g, p, s) {
  const P = g.P[p];
  const d = P.dec;
  if (g.modern && P.kind === "human" && d.city === "manual") return;
  const vills=s.vills.length;
  const hard=g.hex&&P.kind==="ai"&&P.level==="dificil",easy=g.hex&&P.kind==="ai"&&P.level==="facil";
  const [hx, hy] = home(g, p);
  const [fx, fy] = forward(g, p);
  const ahead = (k) => [hx + fx * (9 + k * 2) + fy * ((k % 3) - 1) * 6, hy + fy * (9 + k * 2) - fx * ((k % 3) - 1) * 6];
  const tryBuild = (key, k = 0, opts = {}) => {
    const bt = BT[key];
    if (BUILDINGS[bt].age > P.age) return false;
    if (!affordable(g, p, g.bldCost(p, bt), key==="taller"?"siege":null)) return false;
    const [ax, ay] = opts.at ?? ahead(s.count(key) + k);
    return build(g, p, key, ax, ay, { maxR: 18, margin: 1, essential:opts.essential }) >= 0;
  };
  // requisitos de la siguiente era (si se quiere avanzar): antes que nada, aunque haya otra obra pendiente
  const wantAge = P.wantAge || d.autoAge || (P.kind === "ai" && P.ai.ageSoon);
  if (wantAge) {
    const ready = g.ageReady(p);
    if (!ready.ok && ready.missing) {
      const pref = activeStrategy(P)?.share === 0 ?
        ["molino","aserradero","campamento","mercado","herreria","universidad","taller","cuartel","galeria","establo","castillo"] :
        ["cuartel", "molino", "aserradero", "campamento", "herreria", "galeria", "establo", "mercado", "taller", "universidad", "castillo"];
      const next = AGES[P.age + 1];
      // los que ya hay o se están levantando cuentan: no se construyen más de los que pide la era
      const counted = next.from.filter((k) => s.count(k) > 0).length + (next.castleCounts && s.count("castillo") > 0 ? next.castleCounts - 1 : 0);
      const miss = pref.filter((k) => ready.missing.includes(k));
      for (const key of miss) {
        if (counted >= next.need) break;
        if (s.count(key) > 0) continue;
        if (tryBuild(key,0,{essential:true})) return;
      }
    }
  }
  if (activeStrategy(P) && g.revision<7) {
    if (activeStrategy(P).share > 0 && P.age >= 1 && !s.count("herreria")) tryBuild("herreria");
    return;
  }
  if(g.revision>=7){
    const forecast=P.ai.productionForecast,goal=P.dec.plan?.goals?.vill??villagerGoal(g,p);
    const pending=g.buildingsOf(p).filter(b=>g.views().bprog[b]<1&&!["casa","granja"].includes(BUILDINGS[g.views().btype[b]].key)).length;
    if(pending>=Math.min(7,Math.max(1,Math.floor(vills/12)+1)))return;
    // First let economic investment scale town centers, then add production
    // buildings only when the forecast can feed more simultaneous queues.
    if(P.age>=1&&!easy&&P.dec.plan?.autoVillagers!==false&&vills<goal&&s.count("centro")<Math.min(4,1+Math.floor(vills/25))&&!P.ai.threat&&(!activeStrategy(P)||activeStrategy(P).share<100)){
      if(tryBuild("centro",0,{at:[hx-fy*13-fx*8,hy+fx*13-fy*8]}))return;
    }
    const targets=forecast?.targets||{};
    const deficits=Object.entries(targets).filter(([key,n])=>g.buildingsOf(p,key).length<n&&(!P.dec.plan?.build||P.dec.plan.build[key]==null)).sort((a,b)=>(b[1]-s.count(b[0]))-(a[1]-s.count(a[0])));
    for(const [key] of deficits){
      if(key===pressureKind(P)){if(affordable(g,p,g.bldCost(p,BT[key]))&&forwardFortification(g,p,s,key))return;}
      else if(tryBuild(key))return;
    }
    const militaryShare=forecast?.share??50;
    if(P.age>=1&&militaryShare>0&&!s.count("herreria")&&tryBuild("herreria"))return;
    if(P.age>=2&&militaryShare>0&&!s.count("universidad")&&vills>=18&&tryBuild("universidad"))return;
    if(P.age===3&&militaryShare>0&&!easy&&vills>=35&&!s.count("castillo")&&!P.techs.has("conscripcion")&&g.res(p)[3]>=650&&tryBuild("castillo"))return;
    if(P.age>=1&&vills>=18&&!s.count("mercado")&&(!activeStrategy(P)||activeStrategy(P).share<100||g.res(p).some(n=>n>1500))&&tryBuild("mercado",0,{essential:activeStrategy(P)?.share===100}))return;
    if(activeStrategy(P))return;
    // Rival defensive towers remain part of the normal AI's choices.
    if(!easy&&(d.focus==="defensa"||d.posture==="defender")&&s.count("torre")<1+Math.floor(vills/14))tryBuild("torre");
    return;
  }
  const pendingMil = s.pending.filter((b) => !["casa", "granja"].includes(BUILDINGS[g.views().btype[b]].key)).length;
  if (pendingMil >= (vills > 40 ? 2 : 1)) return;
  if(g.expanded && P.kind==="ai" && P.ai.siegeNeeded && P.age>=2 && !s.count("taller")) {
    if(tryBuild("taller"))return;
  }
  if (g.revision >= 4 && P.kind === "ai" && !easy && P.age >= (hard||CIV[P.civ].style==="eco"?1:2) && vills >= (hard?24:CIV[P.civ].style==="eco"?26:32) && vills < d.vill && s.count("centro") < 2 && !P.ai.threat && !P.ai.expedition && !P.ai.colony) {
    const stock=g.res(p), price=g.bldCost(p,BT.centro);
    if(stock[1]>=price[1]+(hard?90:150) && stock[3]>=price[3]+(hard?30:50) && tryBuild("centro",0,{at:[hx-fy*13-fx*8,hy+fx*13-fy*8]})) return;
  }
  if (g.expanded && g.settings.mapType === "migraciones" && P.kind === "ai" && P.age >= 1 && !s.count("mercado") && vills >= 15) {
    if (tryBuild("mercado")) return;
  }
  // edificios de producción según la composición
  if (P.age === 0) {
    if (d.plan?.mix?.land) return;
    if (vills >= 14 && s.count("cuartel") === 0 && d.army.inf > 0) tryBuild("cuartel");
    return;
  }
  const slots = Math.max(1, Math.floor(vills / 7) + (d.posture === "atacar" ? 1 : 0) - (d.posture === "crecer" ? 1 : 0));
  const total = d.army.inf + d.army.arch + d.army.cav + d.army.siege || 1;
  for (const cat of ["inf", "arch", "cav", "siege"]) {
    if (d.plan?.mix?.land) continue;
    const key = CAT_BLD[cat];
    if (d.army[cat] <= 0) continue;
    if (BUILDINGS[BT[key]].age > P.age) continue;
    const want = Math.max(1, Math.round(slots * d.army[cat] / total));
    if (s.count(key) < Math.min(want, easy?1:cat==="siege"?2:6)) { if (tryBuild(key)) return; }
  }
  // herrería, mercado, universidad
  if (s.count("herreria") === 0 && (vills >= 20 || d.focus !== "eco")) { if (tryBuild("herreria")) return; }
  if (P.age >= 2 && s.count("universidad") === 0 && (vills >= 35 || d.focus === "defensa")) { if (tryBuild("universidad")) return; }
  if (s.count("mercado") === 0 && vills >= 30 && P.kind === "ai") { if (tryBuild("mercado")) return; }
  // castillo
  const uniqShare = d.army[UNITS[UT[CIV[P.civ].unique]].cat];
  if (!easy && !d.plan?.mix?.land && P.age >= 2 && s.count("castillo") < (d.focus === "defensa" ? 2 : 1) + Math.floor(vills / 60) && (uniqShare > 0 || d.posture !== "crecer")) {
    if (tryBuild("castillo", 0, { at: [hx + fx * 7, hy + fy * 7] })) return;
  }
  // torres (defensa)
  if (!easy && (d.focus === "defensa" || d.posture === "defender") && s.count("torre") < 1 + Math.floor(vills/12)) {
    const n = s.count("torre");
    const spots = [...(s.done.get("campamento") ?? []), ...(s.done.get("aserradero") ?? []), ...(s.done.get("centro") ?? [])];
    if (spots.length) {
      const [bx, by] = g.bcenter(spots[n % spots.length]);
      tryBuild("torre", 0, { at: [bx + fx * 3, by + fy * 3] });
    }
  }
}

// ---------- investigaciones ----------
const PRIO = {
  eco: ["telar", "hacha", "collera", "carretilla", "oro1", "sierra", "arado", "piedra1", "oro2", "carro", "vigia", "sierra2", "rotacion", "piedra2", "forja1", "flecha1", "up_armas", "ainf1", "acab1", "aarc1"],
  ataque: ["hacha", "collera", "telar", "forja1", "flecha1", "up_armas", "carretilla", "ainf1", "acab1", "aarc1", "up_balle", "up_espada", "up_pica", "up_ligera", "up_hostig", "linajes", "unica", "forja2", "flecha2", "ainf2", "acab2", "aarc2", "sierra", "arado", "oro1", "ganaderia", "anillo", "balistica", "up_unica", "conscripcion", "forja3", "flecha3", "ainf3", "acab3", "aarc3", "up_campeon", "up_alab", "up_arba", "up_pesada", "up_onagro", "carro", "oro2"],
  defensa: ["telar", "vigia", "hacha", "collera", "flecha1", "carretilla", "torres2", "mamposteria", "ainf1", "aarc1", "flecha2", "sierra", "arado", "oro1", "unica", "arquitectura", "flecha3", "piedra1", "piedra2", "forja1", "forja2", "up_armas", "up_balle", "up_pica", "carro", "oro2"],
};
function relevant(g, p, key, s) {
  const tt = TECH[key];
  const P = g.P[p];
  const mix = P.dec.plan?.mix?.land;
  if(g.revision>=7&&mix){
    const selected=productionLines(g,p,"land").filter(l=>mix[l.key]>0);
    const categories=new Set(selected.map(l=>UNITS[l.type].cat));
    const pressure=strategyProfile(P)?.pressure||activeStrategy(P)?.key==="tower";
    if(tt.line){
      const unit=UNITS[UT[tt.line[0]]];
      if(unit.flags&UF.NAVAL)return Boolean(P.dec.plan?.mix?.sea?.[unit.line||unit.key]||s.fleet.length);
      return Boolean(mix[unit.line||unit.key]);
    }
    if(tt.mil==="melee")return categories.has("inf")||categories.has("cav");
    if(tt.mil==="unique")return Boolean(mix.unica);
    if(tt.mil==="any")return selected.length>0;
    if(tt.mil==="arch"&&key.startsWith("flecha")&&pressure)return true;
    if(tt.mil&&["inf","arch","cav","siege"].includes(tt.mil))return categories.has(tt.mil);
    if(tt.mil==="naval")return s.fleet.length>0;
    if(tt.def&&key==="torres2"&&!pressure&&P.dec.posture!=="defender"&&!s.count("torre"))return false;
  }
  const a = mix ? Object.fromEntries(["inf", "arch", "cav", "siege"].map(cat => [cat, productionLines(g, p, "land").filter(l => UNITS[l.type].cat === cat).reduce((total, l) => total + (mix[l.key] || 0), 0)])) : P.dec.army;
  if (tt.mil === "inf" && a.inf <= 0) return false;
  if (tt.mil === "arch" && a.arch <= 0 && (key !== "flecha1" || activeStrategy(P)?.share === 100)) return false;
  if (tt.mil === "cav" && a.cav <= 0) return false;
  if (tt.mil === "siege" && a.siege <= 0) return false;
  if (key === "oro1" || key === "oro2") return s.gather[2].length >= 3;
  if (key === "piedra1" || key === "piedra2") return s.gather[3].length >= 3;
  if (tt.line) {
    // mejorar la línea solo si se usa
    const from = UNITS[UT[tt.line[0]]];
    return s.mil.some((u) => g.views().utype[u] === UT[from.key]) || ["up_armas", "up_balle", "up_ligera"].includes(key);
  }
  return true;
}
function research(g, p, s) {
  const P = g.P[p];
  let done = 0;
  const list = [];
  if (P.techWish) list.push(P.techWish);
  if(g.revision>=7&&P.dec.plan?.research===false&&!P.techWish)delete P.ai.techSaving;
  if(g.revision>=7&&P.ai.techSaving&&P.dec.plan?.research!==false)list.push(P.ai.techSaving);
  if (P.dec.plan?.research !== false) {
    const priorities=PRIO[P.dec.focus];
    if(g.hex&&P.kind==="ai"&&P.level==="dificil"&&s.mil.length>=6)
      list.push(...priorities.filter(k=>TECH[k]?.mil||TECH[k]?.def),...priorities.filter(k=>!TECH[k]?.mil&&!TECH[k]?.def));
    else list.push(...(strategyProfile(P)?.techs||[]),...priorities);
    if (P.dec.focus !== "ataque") list.push(...PRIO.ataque);
    if(g.revision>=7){
      if(activeStrategy(P)?.key==="tower"||strategyProfile(P)?.pressure)list.unshift("flecha1","torres2","flecha2","mamposteria","flecha3");
      list.push(...TECHS.map(t=>t.key));
    }
    if (g.expanded && g.naval && s.fleet.length && (activeStrategy(P)?.share !== 100 || P.dec.plan?.mix?.sea || P.dec.plan?.goals?.sea > 0)) list.push("galera_guerra", "velas", "blindaje_naval");
  }
  if(g.revision>=7){
    const income=P.ai.productionForecast?.income||[0,0,0,0],stock=g.res(p);
    const old=P.ai.techSaving;
    delete P.ai.techSaving;
    const choices=[...new Set(list)];
    for(const key of choices){
      const tt=TECH[key];
      if(!tt||!g.canResearch(p,key)||!s.countDone(tt.bld)||key!==P.techWish&&!relevant(g,p,key,s))continue;
      if(P.kind==="ai"&&P.level==="facil")continue;
      if(key==="telar"&&s.vills.length<15&&!P.ai.threat)continue;
      const cost=g.techCost(p,key),category=tt.mil||tt.def||tt.uniqueTech?"mil":"eco";
      if(key!==P.techWish&&P.dec.budget&&P.dec.budget[category]<=0)continue;
      const ageReserve=reserveFor(g,p,"research");
      const canSoon=cost.every((n,i)=>n===0||stock[i]+income[i]*.85>=n+Math.max(ageReserve[i],P.dec.plan?.reserves?.[i]||0));
      if(canSoon&&(!g.canPay(p,cost)||key===old||s.done.get(tt.bld).some(b=>g.busy(b)))){
        P.ai.techSaving=key;break;
      }
    }
    if(P.ai.techSaving)list.unshift(P.ai.techSaving);
  }
  for (const key of g.revision>=7?[...new Set(list)]:list) {
    if (done >= 2) break;
    const tt = TECH[key];
    if (!tt || !g.canResearch(p, key)) continue;
    if (g.hex && P.kind === "ai" && P.level === "facil" && !["telar", "hacha", "collera", "forja1", "flecha1", "up_armas", "up_balle", "up_ligera"].includes(key)) continue;
    if (key !== P.techWish && !relevant(g, p, key, s)) continue;
    // telar: en cuanto hay 15 aldeanos o nos atacan
    if (key === "telar" && s.vills.length < 15 && !(P.ai.threatAt && g.tick - P.ai.threatAt < 300)) continue;
    const blds = s.done.get(tt.bld) ?? [];
    const b = blds.find((x) => !g.busy(x));
    if (b == null) continue;
    // el centro urbano no deja de hacer aldeanos por una investigación salvo telar/carretilla
    const cost = g.techCost(p, key), category = tt.mil || tt.def || tt.uniqueTech ? "mil" : "eco";
    const requested = key === P.techWish;
    if (requested && P.dec.plan) { if (!g.canPay(p, cost)) continue; }
    else if (!affordable(g, p, cost, g.revision>=7&&P.ai.techSaving===key?"research":null) || !requested && !budgetAllows(g, p, category, cost)) continue;
    if (g.research(p, b, key)) {
      budgetCharge(g, p, category, cost);
      done++;
      if (key === P.techWish) P.techWish = null;
      if(g.revision>=7&&key===P.ai.techSaving)delete P.ai.techSaving;
    }
  }
}

// ---------- era ----------
function ageUp(g, p, s) {
  const P = g.P[p];
  const want = P.wantAge || (P.dec.autoAge && autoAgeReady(g, p, s)) || (P.kind === "ai" && P.ai.ageSoon);
  if (!want || P.age >= AGES.length - 1) return;
  if (!g.ageReady(p).ok) return;
  if (!g.canPay(p, g.ageCost(p))) return;
  const tc = (s.done.get("centro") ?? []).find((b) => !g.bq[b]?.some((it) => it.kind !== "unit")) ?? -1;
  if (tc < 0) return;
  // el centro urbano deja de hacer aldeanos mientras avanza (se reembolsa lo que tenía en cola)
  const q = g.bq[tc];
  for (const it of q.splice(0)) if (it.kind === "unit") g.give(p, g.unitCost(p, it.key));
  g.startAge(p, tc);
}
function autoAgeReady(g, p, s) {
  const P = g.P[p];
  const n = s.vills.length;
  const profile = strategyProfile(P), choice = activeStrategy(P);
  if (profile?.fastAge) return n >= (P.age === 0 ? 16 : 22);
  if (choice && P.age === 1 && choice.share >= 70 && s.mil.length < 6 && n < 38) return false;
  return (P.age === 0 && n >= 20) || (P.age === 1 && n >= 30) || (P.age === 2 && n >= 42);
}

// ---------- defensa y ataque ----------
function military(g, p, s) {
  const P = g.P[p];
  const e = g.e;
  const v = g.views();
  const ai = P.ai;
  const [hx, hy] = home(g, p);
  const [fx, fy] = forward(g, p);
  if (!ai.rally) {
    ai.rally = [Math.round(hx + fx * 7), Math.round(hy + fy * 7)];
    e.setOrderPoint(p, 1, ai.rally[0], ai.rally[1], 3);
    ai.k1 = "rally";
  }
  const f0 = e.orderSlot(p, 0), f1 = e.orderSlot(p, 1);
  ai.attackers ??= new Set();
  for (const u of ai.attackers) if (v.uown[u] !== p) ai.attackers.delete(u);

  // amenaza: enemigos militares cerca de mis edificios (cada 2 s)
  if ((ai.thinks ?? 0) % 2 === 0 || (ai.threatAt && g.tick - ai.threatAt < 10)) {
    let tx = 0, ty = 0, n = 0;
    const bases = [...(s.done.get("centro") ?? []), ...(s.done.get("castillo") ?? []), ...(s.done.get("torre") ?? []), ...(s.done.get("aserradero") ?? []), ...(s.done.get("campamento") ?? []), ...(s.done.get("molino") ?? [])].map((b) => g.bcenter(b));
    if (bases.length) {
      const visible=g.hex?intelligence(g,p).unitIds:null;
      for (let u = 0; u < e.unitHigh(); u++) {
        const o = v.uown[u];
        if (o === 255 || !g.enemies(p, o) || visible&&!visible.has(u)) continue;
        if (v.utype[u] === UT.aldeano) continue;
        const x = v.ux[u], y = v.uy[u];
        for (const [bx, by] of bases) {
          if (dist2(x, y, bx, by) < 16 * 16) { tx += x; ty += y; n++; break; }
        }
      }
    }
    ai.threat = n > 0 ? { x: tx / n, y: ty / n, n } : null;
  }
  const defenders = s.mil.filter((u) => !ai.attackers.has(u) && (!g.modern || !P.manual.has(u)) && (!g.expanded || ai.scout !== u) && (g.revision<7||!ai.scouts?.has(u)));
  if (ai.threat) {
    const { x, y } = ai.threat;
    if (g.revision >= 4 && P.kind === "ai" && ai.threat.n > defenders.length + 2 && ai.attackers.size) {
      const nearby = [...ai.attackers].filter(u=>!P.manual.has(u) && dist2(v.ux[u],v.uy[u],x,y)<32*32).sort((a,b)=>dist2(v.ux[a],v.uy[a],x,y)-dist2(v.ux[b],v.uy[b],x,y));
      const recall = Math.min(nearby.length,Math.ceil(ai.threat.n * 1.15)-defenders.length);
      for (const u of nearby.slice(0,recall)) { ai.attackers.delete(u); defenders.push(u); e.orderAttackMove(u,f1); }
      if (!ai.attackers.size) ai.attacking=false;
    }
    if (ai.k1 !== "threat" || dist2(x, y, ai.k1x, ai.k1y) > 25) {
      e.setOrderPoint(p, 1, Math.round(x), Math.round(y), 2);
      ai.k1 = "threat"; ai.k1x = x; ai.k1y = y;
      for (const u of defenders) if (v.ustate[u] !== ST.ATTACK) e.orderAttackMove(u, f1);
    }
    // si el ataque es grande y no hay ejército, todos al refugio
    if (ai.threat.n > defenders.length + 3) {
      for (const u of s.vills) {
        if (v.ustate[u] === ST.GARRISON || v.ustate[u] === ST.FLEE) continue;
        if (dist2(v.ux[u], v.uy[u], x, y) < 12 * 12) {
          const b = nearestHome(g, s, v.ux[u], v.uy[u]);
          if (b >= 0) e.orderGarrison(u, b);
        }
      }
    }
  } else if (ai.k1 === "threat") {
    e.setOrderPoint(p, 1, ai.rally[0], ai.rally[1], 3);
    ai.k1 = "rally";
    for (const u of defenders) if (v.ustate[u] !== ST.ATTACK) e.orderAttackMove(u, f1);
  }

  if(g.revision>=7&&!ai.threat&&pressureKind(P)&&ai.forwardSite!=null&&v.balive[ai.forwardSite]&&v.bown[ai.forwardSite]===p&&ai.k1!=="forward"+ai.forwardSite){
    const [x,y]=g.tileAt(...g.bcenter(ai.forwardSite));
    e.setOrderPoint(p,1,x,y,3);ai.k1="forward"+ai.forwardSite;
    for(const u of defenders)if(v.ustate[u]!==ST.ATTACK)e.orderAttackMove(u,f1);
  }
  // ataque
  const posture = P.dec.posture;
  if (posture !== "atacar") {
    if (ai.attacking) {
      ai.attacking = false;
      for (const u of ai.attackers) e.orderAttackMove(u, f1);
      ai.attackers.clear();
    }
    return;
  }
  const hard=g.hex&&P.kind==="ai"&&P.level==="dificil";
  const observed=hard?enemyMix(g,p).total:0;
  const wave=hard?Math.max(12+P.age*3,Math.min(30,Math.ceil(observed*1.05))):P.kind==="ai"?(g.modern?7:10)+P.age*2:5;
  const reserve=g.modern&&P.kind==="ai"?Math.max(2,Math.ceil(s.mil.length*(g.revision>=4&&ai.threat?.n ? .3 : hard ? .22 : .18))):0;
  if (!ai.attacking) {
    if (g.modern && P.kind === "ai" && g.tick < (ai.restUntil || 0)) return;
    const allReady = defenders.filter((u) => v.ustate[u] === ST.GUARD || v.ustate[u] === ST.AMOVE);
    if (g.revision >= 4 && P.kind === "ai") allReady.sort((a,b)=> {
      // Keep weakened units at home while healthier forces lead an attack.
      const hp = u=>v.uhp[u]/v.us[(p*g.NUT+v.utype[u])*28];
      return hp(b)-hp(a)||a-b;
    });
    const ready = allReady.slice(0, Math.max(0, allReady.length - reserve));
    if (ready.length >= wave || (ready.length > 0 && P.kind === "human" && ai.retarget)) {
      if (!aimTarget(g, p, ready)) return;
      for (const u of ready) { e.orderAttackMove(u, f0); ai.attackers.add(u); }
      ai.attacking = true;
      ai.launchSize = ready.length;
      ai.retarget = false;
    }
    return;
  }
  // refuerzos: los que esperan en el punto de reunión se suman
  if (!ai.threat) {
    let more = Math.max(0, defenders.length - reserve);
    for (const u of defenders) {
      if (more > 0 && v.ustate[u] === ST.GUARD && dist2(v.ux[u], v.uy[u], ai.rally[0], ai.rally[1]) < 36) { e.orderAttackMove(u, f0); ai.attackers.add(u); more--; }
    }
  }
  // objetivo nuevo si el actual cayó, si el jugador eligió otro o cada 6 s si nadie pelea
  const arrived = [...ai.attackers].filter((u) => v.ustate[u] === ST.GUARD);
  const sightPursuit = g.hex && ai.aimB == null && g.tick - (ai.aimAt ?? 0) > 60 && intelligence(g, p).unitIds.size > 0;
  if (ai.retarget || sightPursuit || (g.tick - (ai.aimAt ?? 0) > 60 && arrived.length > ai.attackers.size / 2) || (ai.aimB != null && (!g.hex ? !v.balive[ai.aimB] : !intelligence(g,p).buildings.has(ai.aimB)))) {
    if (aimTarget(g, p, [...ai.attackers])) {
      for (const u of ai.attackers) if (v.ustate[u] !== ST.ATTACK) e.orderAttackMove(u, f0);
    }
    ai.retarget = false;
  }
  // retirada si el grupo se ha quedado en casi nada (solo la máquina; tú decides la postura)
  if (P.kind === "ai" && ai.attackers.size < Math.max(3, (ai.launchSize ?? 0) * (g.modern ? .42 : .25))) {
    for (const u of ai.attackers) e.orderAttackMove(u, f1);
    ai.attackers.clear();
    ai.attacking = false;
    if (g.modern) ai.restUntil = g.tick + 120;
  }
}

function nearestHome(g, s, x, y) {
  let best = -1, bd = 1e12;
  for (const key of ["centro", "castillo"]) for (const b of s.done.get(key) ?? []) {
    const [bx, by] = g.bcenter(b);
    const dd = dist2(bx, by, x, y);
    if (dd < bd) { bd = dd; best = b; }
  }
  return best;
}

// Elige el punto o edificio enemigo al que atacar. Devuelve false si no hay nada.
function aimTarget(g, p, units) {
  const P = g.P[p];
  const e = g.e;
  const v = g.views();
  const ai = P.ai;
  ai.aimAt = g.tick;
  // centro del grupo
  let cx = 0, cy = 0, n = 0;
  for (const u of units) { cx += v.ux[u]; cy += v.uy[u]; n++; }
  if (n) { cx /= n; cy /= n; } else [cx, cy] = home(g, p);
  if (P.dec.target) {
    const { x, y } = P.dec.target;
    // si en el punto elegido hay un edificio enemigo, a por él; si no, al punto
    const b = nearestEnemyBuilding(g, p, x, y, 8);
    if (b >= 0) { e.setOrderBuilding(p, 0, b); ai.aimB = b; }
    else {
      if (ai.aimPoint && ai.aimPoint[0] === x && ai.aimPoint[1] === y && !ai.retarget) {
        // ya estamos ahí y no hay nada: buscar lo más cercano al punto
        const b2 = nearestEnemyBuilding(g, p, x, y, 9999);
        if (b2 >= 0) { e.setOrderBuilding(p, 0, b2); ai.aimB = b2; return true; }
      }
      e.setOrderPoint(p, 0, x, y, 3); ai.aimB = null; ai.aimPoint = [x, y];
    }
    return true;
  }
  // automático: el edificio enemigo más cercano al grupo, prefiriendo los importantes
  const siege = units.some(u => UNITS[v.utype[u]].cat === "siege");
  const b = nearestEnemyBuilding(g, p, cx, cy, 9999, siege);
  if (b < 0) {
    if (!g.modern) return false;
    if (g.hex) {
      const intel = intelligence(g, p);
      const targets = [...intel.unitIds].filter(u => v.uown[u] !== 255 && g.enemies(p, v.uown[u]) && intel.visible(v.ux[u], v.uy[u]));
      targets.sort((a, b) => hexDist2(v.ux[a] - cx, v.uy[a] - cy) - hexDist2(v.ux[b] - cx, v.uy[b] - cy));
      if (targets.length) {
        const [x, y] = g.tileAt(v.ux[targets[0]], v.uy[targets[0]]);
        e.setOrderPoint(p, 0, x, y, 3);
        ai.aimB = null; ai.aimPoint = [x, y];
        return true;
      }
      return scoutingTarget(g, p, cx, cy, units);
    }
    // Sin un edificio reconocido, explorar hacia el frente rival. Alterna el terreno de llegada.
    const enemy = g.P.filter(Q => !Q.defeated && g.enemies(p, Q.id))
      .sort((a, b) => dist2(cx, cy, a.startX, a.startY) - dist2(cx, cy, b.startX, b.startY))[0];
    if (!enemy) return false;
    const offset = ((g.tick / 60 | 0) % 3 - 1) * 6;
    const x = Math.max(1, Math.min(g.W - 2, Math.round(enemy.startX + offset)));
    const y = Math.max(1, Math.min(g.H - 2, Math.round(enemy.startY - offset)));
    e.setOrderPoint(p, 0, x, y, 3);
    ai.aimB = null; ai.aimPoint = [x, y];
    return true;
  }
  e.setOrderBuilding(p, 0, b);
  ai.aimB = b;
  return true;
}
function nearestEnemyBuilding(g, p, x, y, maxR, siege = false) {
  const v = g.views();
  const known = g.modern ? intelligence(g, p).buildings : null;
  let best = -1, bd = maxR * maxR;
  for (let b = 0; b < g.e.buildingHigh(); b++) {
    if (!v.balive[b] || !g.enemies(p, v.bown[b])) continue;
    if (known && !known.has(b)) continue;
    const key = BUILDINGS[v.btype[b]].key;
    const [bx, by] = g.bcenter(b);
    let dd = dist2(bx, by, x, y);
    if (key === "granja" || key === "casa") dd *= 1.6;
    if (key === "centro" || key === "castillo") dd *= 0.8;
    if (g.modern && maxR > 8) {
      if (["aserradero", "campamento", "molino"].includes(key) && !siege) dd *= .6;
      if (["centro", "castillo", "torre"].includes(key)) dd *= siege ? .65 : 2;
      if (v.bprog[b] < 1) dd *= .7;
    }
    if (dd < bd) { bd = dd; best = b; }
  }
  return best;
}

// ---------- mercado (solo la máquina) ----------
function market(g, p) {
  if (!g.has(p, "mercado")) return;
  const r = g.res(p);
  if(g.revision>=7){
    const P=g.P[p],forecast=P.ai.productionForecast;
    if(!forecast||P.dec.plan?.autoTrade===false)return;
    const reserved=reserveFor(g,p);
    const need=forecast.demand.map((n,i)=>Math.max(120,n*.9,reserved[i],P.dec.plan?.reserves?.[i]||0));
    const low=[0,1,2,3].filter(i=>forecast.demand[i]>10&&r[i]<need[i]*.65).sort((a,b)=>r[a]/need[a]-r[b]/need[b])[0];
    if(low==null)return;
    const high=[0,1,3].filter(i=>i!==low&&r[i]>Math.max(650,need[i]*2.2)+100).sort((a,b)=>(r[b]-need[b])-(r[a]-need[a]))[0];
    if(low!==2&&r[2]>=g.market[low]+Math.max(150,need[2])&&macroCanSpend(g,p,[0,0,g.market[low],0]))g.command(p,{t:"mercado",op:"comprar",r:low});
    else if(high!=null){const cost=[0,0,0,0];cost[high]=100;if(macroCanSpend(g,p,cost))g.command(p,{t:"mercado",op:"vender",r:high});}
    return;
  }
  // vender lo que sobra (comida, madera o piedra) si falta otra cosa; comprar lo que falta con oro
  const low = [0, 1, 3].filter((i) => r[i] < 200).sort((a, b) => r[a] - r[b])[0];
  if (low == null) return;
  const high = [0, 1, 3].filter((i) => i !== low && r[i] > 1000).sort((a, b) => r[b] - r[a])[0];
  if (r[2] < g.market[low] + 200 && high != null) g.command(p, { t: "mercado", op: "vender", r: high });
  else if (r[2] >= g.market[low] + 200) g.command(p, { t: "mercado", op: "comprar", r: low });
}

// ---------- entrada ----------
export function think(g, p) {
  const P = g.P[p];
  if (P.defeated) return;
  if (g.modern) pruneOrders(g, p);
  const s = scan(g, p);
  strategyThink(g,p);
  if (activeStrategy(P)) P.ai.strategyAgeSaving = P.dec.autoAge && P.age < 3 && autoAgeReady(g,p,s);
  if (g.expanded) budgetThink(g, p);
  if(g.revision>=7 && (P.ai.forecastAt==null || g.tick-P.ai.forecastAt>=50)) {
    const rot=P.ai.rot;
    const preferred=Object.entries(P.dec.army).filter(([key,n])=>Object.hasOwn(CAT_BLD,key)&&n>0).map(([cat,weight])=>({type:chooseUnit(g,p,cat,s),weight}));
    P.ai.rot=rot;
    if(P.kind==="ai"&&P.age>=2&&P.level!=="facil"&&P.dec.army[UNITS[UT[CIV[P.civ].unique]].cat]>0)preferred.push({type:g.uniqueUnit(p),weight:15});
    const lines=selectedProduction(g,p,preferred);
    forecastProduction(g,p,s,lines,reserveFor(g,p,"research"));
    P.ai.forecastAt=g.tick;
  }
  ageUp(g, p, s);
  const priority = P.dec.plan?.priority || "eco";
  if (priority === "build") plannedInfrastructure(g, p, s);
  housing(g, p, s);
  staffBuildings(g, p, s);
  assignVillagers(g, p, s);
  dropSites(g, p, s);
  const earlyResearch=g.revision>=7||priority==="tech"||Boolean(strategyProfile(P)?.techs?.length)||g.hex&&P.kind==="ai"&&P.level==="dificil"&&P.age>=1&&s.mil.length>=6;
  if (earlyResearch) research(g, p, s);
  if (priority === "army") { production(g, p, s); if (g.expanded) navalThink(g, p, s); }
  villagers(g, p, s);
  if (priority !== "army") production(g, p, s);
  if (!earlyResearch) research(g, p, s);
  if (priority !== "build") plannedInfrastructure(g, p, s);
  infrastructure(g, p, s);
  if (g.expanded) { fortify(g, p, s); autoExplore(g, p, s, g.revision>=7?intelligence(g,p):null); if (priority !== "army") navalThink(g, p, s); }
  military(g, p, s);
  P.ai.thinks = (P.ai.thinks ?? 0) + 1;
  if((P.kind==="ai"||g.revision>=7&&P.kind==="human"&&activeStrategy(P))&&P.ai.thinks%5===0&&!(g.hex&&P.level==="facil"&&P.kind==="ai"))market(g,p);
  P.ai.lastScan = { vills: s.vills.length, mil: s.mil.length, fleet: s.fleet.length, embarked: s.embarked, idle: s.idle.length, gather: s.gather.map((l) => l.length), cat: s.cat, foodSub: s.foodSub };
}

export function onSpawn(g, p, u, b = -1) {
  const v = g.views();
  const e = g.e;
  const P = g.P[p];
  if (g.modern) { P.manual.delete(u); P.ai.attackers?.delete(u); }
  if(g.revision>=7)releaseScout(g,p,u,false);
  if (g.expanded && UNITS[v.utype[u]].flags & UF.NAVAL) { e.orderGuard(u, v.ux[u], v.uy[u]); return; }
  if (v.utype[u] === UT.aldeano) return;   // el mayordomo lo asigna en el siguiente segundo
  const ai = P.ai;
  if (ai.attacking && P.dec.posture === "atacar" && !ai.threat) {
    e.orderAttackMove(u, e.orderSlot(p, 0));
    ai.attackers?.add(u);
  } else if (ai.rally) e.orderAttackMove(u, e.orderSlot(p, 1));
  else e.orderGuard(u, v.ux[u], v.uy[u]);
  void b;
}

// Decisiones de un jugador de la máquina.
export function decide(g, p) {
  const P = g.P[p];
  const d = P.dec;
  const civ = CIV[P.civ];
  const level = LEVELS.find((l) => l.key === P.level) || LEVELS[1];
  const ai = P.ai;
  const vills = ai.lastScan?.vills ?? 0;
  const army = ai.lastScan?.mil ?? 0;
  const secs = g.tick / 10;
  // economía según la era
  const eco = [
    { f: 55, w: 40, g: 5, s: 0 },
    { f: 47, w: 35, g: 15, s: 3 },
    { f: 40, w: 28, g: 25, s: 7 },
    { f: 38, w: 25, g: 30, s: 7 },
  ][P.age];
  if (ai.ageSoon && P.age === 1) eco.g += 5, eco.w -= 5;
  // apertura: casi todo a la comida para que el centro urbano no pare
  if (P.age === 0 && vills < (g.revision>=4&&civ.style==="eco"?16:12)) { eco.f = 75; eco.w = 25; eco.g = 0; eco.s = 0; }
  // reservas desequilibradas: menos gente en lo que sobra
  const r = g.res(p);
  const keys = ["f", "w", "g", "s"];
  for (let i = 0; i < 3; i++) {
    if (r[i] < 1200) continue;
    const poor = [0, 1, 2].filter((j) => j !== i).sort((a, b) => r[a] - r[b])[0];
    const moved = Math.min(eco[keys[i]] - 5, r[i] > 2500 ? 20 : 10);
    if (moved > 0) { eco[keys[i]] -= moved; eco[keys[poor]] += moved; }
  }
  if (r[3] > 700 && eco.s > 0) { eco.w += eco.s; eco.s = 0; }
  if (g.modern && P.age > 0) {
    // Si falta un insumo de la era siguiente, desviar parte de los trabajadores que ya lo cubren.
    const need = ai.ageSoon ? g.ageCost(p) : [180, 160, 120, 0];
    if (need) {
      const poor = [0, 1, 2].sort((a,b) => (r[a] - need[a]) - (r[b] - need[b]))[0];
      const rich = [0, 1, 2].filter(i => i !== poor).sort((a,b) => (r[b]-need[b]) - (r[a]-need[a]))[0];
      if (r[poor] < need[poor] && r[rich] > need[rich] + 150) {
        const shift = Math.min(10, Math.max(0, eco[keys[rich]] - 12));
        eco[keys[rich]] -= shift; eco[keys[poor]] += shift;
      }
    }
  }
  d.eco = eco;
  d.vill = {facil: g.hex ? 24 : 60, normal: 90, dificil: g.hex ? 95 : 110}[level.key] ?? 90;
  if (g.expanded && g.settings.mapType === "migraciones" && (!ai.migrated || ai.colony)) {
    d.vill = Math.min(d.vill, P.age === 0 ? 24 : 40);
    if (r[1] < 350) {
      const shift=Math.min(20,Math.max(0,eco.f-25));
      eco.f-=shift;eco.w+=shift;
    }
  }
  // ejército: preferencia de la civilización ajustada por lo que tiene el enemigo
  const mix = enemyMix(g, p);
  const army0 = { ...civ.pref };
  if(g.expanded&&P.age>=2){
    const v=g.views(), known=ai.intel?.buildings;
    ai.siegeNeeded=Boolean(known&&[...known].filter(b=>v.balive[b]&&BUILDINGS[v.btype[b]].wall).length>=4);
    if(ai.siegeNeeded){
      army0.siege+=28;
      const shift=Math.min(15,Math.max(0,eco.f-22));
      eco.f-=shift;eco.w+=shift;eco.g+=5;
    }
  }
  if (!(g.hex && level.key === "facil") && mix.total > 5) {
    const adapt=g.hex&&level.key==="dificil"?1.5:1;
    const sh = (k) => mix[k] / mix.total;
    if (sh("cav") + (g.revision>=4?sh("mounted")*.8:0) > 0.4) { army0.inf += 15*adapt; army0.cav -= 10*adapt; }
    if (sh("arch") > 0.4) { army0.cav += 10*adapt; army0.arch += 5*adapt; army0.inf -= 10*adapt; }
    if (sh("inf") > 0.5) { army0.arch += 10*adapt; army0.siege += 5*adapt; }
  }
  for (const k of Object.keys(army0)) army0[k] = Math.max(0, army0[k]);
  if (P.age < 2) army0.siege = 0;
  if (g.expanded && !g.settings.timeLimit && P.age >= 2 && secs > 1500) {
    army0.siege += 18;
    army0.cav += 8;
  }
  if(g.hex&&level.key==="dificil"&&P.age>0&&!ai.ageSoon){
    const category=Object.keys(army0).sort((a,b)=>army0[b]-army0[a])[0];
    const priorities=category==="arch"?["g","w"]:category==="cav"?["f","g"]:category==="siege"?["w","g"]:["f","g"];
    for(const key of priorities){
      const target=keys.indexOf(key);
      if(r[target]>250)continue;
      const donor=keys.filter(k=>k!==key&&eco[k]>(k==="f"?33:k==="w"?18:k==="g"?12:3)).sort((a,b)=>r[keys.indexOf(b)]-r[keys.indexOf(a)])[0];
      if(donor){const amount=Math.min(7,eco[donor]-(donor==="f"?33:donor==="w"?18:donor==="g"?12:3));eco[donor]-=amount;eco[key]+=amount;}
    }
  }
  d.army = army0;
  d.focus = P.age >= 2 ? "ataque" : (P.age === 1 && !(g.revision>=4&&civ.style==="eco"&&vills<42) ? "ataque" : "eco");
  // era: umbrales de aldeanos y tiempo
  ai.ageSoon = (P.age === 0 && vills >= 19 + (level.key === "facil" ? 3 : 0)) ||
    (P.age === 1 && vills >= 27 && secs > 720 * (level.key === "facil" ? 1.3 : 1)) ||
    (P.age === 2 && vills >= 40 && secs > 1260 * (level.key === "facil" ? 1.3 : 1));
  // postura
  if (g.modern) {
    const slow = level.key === "facil" ? 1.25 : g.hex&&level.key==="dificil"?.83:1;
    ai.ageSoon = P.age === 0 ? vills >= (level.key === "facil" ? 20 : g.hex&&level.key==="dificil"?18:17)
      : P.age === 1 ? vills >= 24 && secs > 510 * slow
      : P.age === 2 && vills >= 34 && secs > 900 * slow;
    if (ai.threat && ai.threat.n >= 4) d.focus = "defensa";
    if(g.hex&&level.key==="dificil"&&ai.threat?.n>=3&&army<ai.threat.n*1.4){ai.ageSoon=false;d.focus="defensa";}
    if (g.hex && level.key === "facil") ai.ageSoon = P.age === 0 ? vills >= 20 && secs > 420 : P.age === 1 ? vills >= 22 && secs > 1200 : P.age === 2 && vills >= 24 && secs > 2100;
  }
  if (g.expanded && !(g.hex&&level.key==="facil") && vills >= 16 && ai.threat?.n >= 4 && r[1] >= 300 && !d.fortify) d.fortify = P.age >= 1 && r[3] >= 250 ? "piedra" : "madera";
  if (g.revision >= 4 && P.age >= 1 && vills >= 16 && ai.ageSoon) {
    const next=g.ageCost(p);
    if(next) {
      const missing=[0,1,2].filter(i=>next[i]>0).sort((a,b)=>(r[a]/next[a])-(r[b]/next[b]))[0];
      const donor=[0,1,2].filter(i=>i!==missing).sort((a,b)=>r[b]-r[a])[0];
      if(missing!=null&&r[missing]<next[missing]*.65&&r[donor]>(next[donor]||0)+250){const shift=Math.min(8,Math.max(0,eco[keys[donor]]-14));eco[keys[donor]]-=shift;eco[keys[missing]]+=shift;}
    }
  }
  const lateConquest = g.expanded && !g.settings.timeLimit && P.age >= 2 && secs > 1500;
  const underAttack = ai.threat && ai.threat.n >= (g.modern ? Math.max(3, Math.ceil(army * (lateConquest ? .75 : .45))) : 3);
  const counterPressure=g.revision>=4&&level.key!=="facil"&&P.age>=1&&secs>level.attackAt*.62&&army>=13+P.age&&mix.total>=3&&mix.total<army*.6;
  const attackDelay = g.hex && level.key === "facil" ? 1.45 : g.modern ? .72 : 1;
  if (underAttack) d.posture = "defender";
  else if (counterPressure || lateConquest && army >= 8 || secs > level.attackAt * attackDelay && army >= (g.modern ? 8 + P.age * 3 : 10 + P.age * 5)) d.posture = "atacar";
  else if (d.posture === "atacar" && army < 4) d.posture = "crecer";
  else if (d.posture === "defender") d.posture = "crecer";
  d.target = null;
}
