// IA de «Imperio».
//  · think(g, p): el «mayordomo». Cada segundo ejecuta las decisiones macro del jugador (las tuyas si eres humano, las de
//    decide() si es la máquina): reparte aldeanos, construye casas, depósitos, granjas y edificios militares, entrena,
//    investiga según el foco, avanza de era cuando se pide, defiende la base y lanza oleadas contra el objetivo.
//  · decide(g, p): las decisiones macro de un jugador de la máquina (cada 5 s).
// Determinista: solo usa el estado del mundo, enteros/operaciones básicas y recorridos en orden fijo.
import { AGES, BUILDINGS, BT, C, CIV, LEVELS, TECH, TECHS, UNITS, UT } from "./imperio-datos.js";

const ST = { IDLE: 0, GORES: 1, GATHER: 2, RETURN: 3, GOBUILD: 4, BUILD: 5, GOFARM: 6, FARM: 7, FLEE: 8, GARRISON: 9, AMOVE: 10, GUARD: 11, ATTACK: 12, MOVE: 13 };
const UNREACH = 65535;
const CAT_BLD = { inf: "cuartel", arch: "galeria", cav: "establo", siege: "taller" };
const RES_OF_KIND = [0, 0, 1, 2, 3, 0];  // bayas, caza, madera, oro, piedra, granja → comida/madera/oro/piedra

// ---------- reconocimiento ----------
function scan(g, p) {
  const v = g.views();
  const e = g.e;
  const s = {
    vills: [], mil: [], idle: [], builders: new Map(), gather: [[], [], [], []], foodSub: [0, 0, 0], farmers: new Map(),
    cat: { inf: 0, arch: 0, cav: 0, siege: 0 }, b: new Map(), done: new Map(), pending: [], milSupply: 0,
  };
  for (let u = 0; u < e.unitHigh(); u++) {
    if (v.uown[u] !== p) continue;
    const t = v.utype[u];
    const d = UNITS[t];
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
  for (let b = 0; b < e.buildingHigh(); b++) {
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
  const x0 = Math.round(ax - size / 2), y0 = Math.round(ay - size / 2);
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
  if (!g.canPay(p, cost)) return -1;
  const spot = findSpot(g, p, key, ax, ay, opts.maxR ?? 24, opts.margin ?? 1);
  if (!spot) return -1;
  g.pay(p, cost);
  return g.place(p, key, spot[0], spot[1], false);
}

// Baja por un campo de flujo desde (x, y) hasta su origen (p. ej. el borde del bosque más cercano).
function descend(g, f, x, y, steps = 400) {
  let cx = Math.floor(x), cy = Math.floor(y);
  let d = g.e.fieldDist(f, cx, cy);
  if (d >= UNREACH) return null;
  for (let i = 0; i < steps && d > 0; i++) {
    let best = d, bx = cx, by = cy;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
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
  const x0 = v.bx[tc], y0 = v.by[tc], s = 4;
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
  const pct = [d.eco.f, d.eco.w, d.eco.g, d.eco.s];
  const sum = pct.reduce((a, b) => a + b, 0) || 1;
  // sin oro o piedra alcanzables, ese porcentaje pasa a comida y madera
  const reach = (kind) => fieldFromHome(g, p, e.resFieldSlot(kind)) < UNREACH;
  const avail = [true, reach(2), reach(3), reach(4)];
  const want = pct.map((x, i) => (avail[i] ? x : 0));
  if (!avail[2]) want[0] += pct[2] / 2, want[1] += pct[2] / 2;
  if (!avail[3]) want[1] += pct[3];
  const wsum = want.reduce((a, b) => a + b, 0) || 1;
  const target = want.map((x) => Math.round(workers * x / wsum));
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
  for (let moves = 0; moves < 2; moves++) {
    let over = -1, under = -1;
    for (let r = 0; r < 4; r++) {
      if (deficit(r) <= -2 && (over < 0 || deficit(r) < deficit(over))) over = r;
      if (avail[r] && deficit(r) >= 2 && (under < 0 || deficit(r) > deficit(under))) under = r;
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
  if (!g.canPay(p, cost)) { P.ai.farmWood = true; return -1; }
  const drops = [...(s.done.get("centro") ?? []), ...(s.done.get("molino") ?? [])];
  let best = null, bd = 1e9;
  for (const db of drops) {
    const size = BUILDINGS[v.btype[db]].size;
    const x = v.bx[db], y = v.by[db];
    const cx = x + size / 2, cy = y + size / 2;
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
  for (const b of s.pending) {
    const key = BUILDINGS[v.btype[b]].key;
    const have = s.builders.get(b)?.length ?? 0;
    if (key === "granja") {
      // la construye su granjero; si nadie, el aldeano libre más cercano
      if (have > 0) continue;
    }
    const want = key === "centro" || key === "castillo" ? 4 : (key === "casa" || key === "granja" ? 1 : 2);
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
      e.orderBuild(best, b);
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
function dropSites(g, p, s) {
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
      const dd = e.fieldDist(e.dropFieldSlot(p, it.d), Math.floor(v.ux[u]), Math.floor(v.uy[u]));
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
  const room = cap + pendingHouses * 5 - g.pop(p);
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
function enemyMix(g, p) {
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
    if (P.age === 0) return UT.milicia;
    const spear = share("cav") > 0.3 || (rot % 3 === 0 && share("cav") > 0.1);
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

function reserveFor(g, p) {
  const P = g.P[p];
  const r = [0, 0, 0, 0];
  if (P.wantAge || (P.kind === "ai" && P.ai.ageSoon)) {
    const c = g.ageCost(p);
    if (c) for (let i = 0; i < 4; i++) r[i] += c[i];
  }
  // madera para granjas: la comida va antes que el ejército
  if (P.ai.farmWood) r[1] += 2 * g.bldCost(p, BT.granja)[1];
  return r;
}
function affordable(g, p, cost) {
  const r = g.res(p);
  const res = reserveFor(g, p);
  return cost.every((c, i) => r[i] - res[i] >= c);
}

function armyTarget(g, p, s) {
  const P = g.P[p];
  const posture = P.dec.posture;
  if (posture === "atacar") return 9999;
  if (posture === "defender") return 8 + Math.floor(s.vills.length * 0.8);
  if (P.age === 0) return P.ai.threat ? 4 : 0;   // en la primera era, todo a la economía salvo que ataquen
  return 6 + Math.floor(s.vills.length / 2.5);
}

function production(g, p, s) {
  const P = g.P[p];
  const v = g.views();
  const d = P.dec;
  const room = g.popCap(p) - g.pop(p) - g.queuedPop(p);
  // aldeanos
  const villGoal = Math.min(d.vill, Math.floor((g.settings.popLimit + P.popBonus) * 0.75));
  let queuedVill = 0;
  for (const tc of s.done.get("centro") ?? []) for (const it of g.bq[tc] ?? []) if (it.kind === "unit") queuedVill++;
  let free = room;
  for (const tc of s.done.get("centro") ?? []) {
    if (g.busy(tc) || free <= 0) continue;
    if (s.vills.length + queuedVill >= villGoal) break;
    if (g.trainUnit(p, tc, UT.aldeano)) { queuedVill++; free--; }
  }
  // ejército
  const army = s.mil.length;
  if (army >= armyTarget(g, p, s) || free <= 0) return;
  const total = d.army.inf + d.army.arch + d.army.cav + d.army.siege || 1;
  const order = ["inf", "arch", "cav", "siege"].sort((a, b) => (s.cat[a] / Math.max(1, d.army[a])) - (s.cat[b] / Math.max(1, d.army[b])) || a.localeCompare(b));
  for (const cat of order) {
    if (d.army[cat] <= 0) continue;
    for (const b of s.done.get(CAT_BLD[cat]) ?? []) {
      if (g.busy(b) || free <= 0) continue;
      const t = chooseUnit(g, p, cat, s);
      if (t < 0) continue;
      if (!affordable(g, p, g.unitCost(p, t))) continue;
      if (g.trainUnit(p, b, t)) free--;
    }
  }
  // castillo: unidad única
  const uniqCat = UNITS[UT[CIV[P.civ].unique]].cat;
  if (d.army[uniqCat] > 0) {
    for (const b of s.done.get("castillo") ?? []) {
      if (g.busy(b) || free <= 0) continue;
      const t = g.uniqueUnit(p);
      if (affordable(g, p, g.unitCost(p, t)) && g.trainUnit(p, b, t)) free--;
    }
  }
  void total; void v;
}

// ---------- edificios militares y de era ----------
function infrastructure(g, p, s) {
  const P = g.P[p];
  const d = P.dec;
  const vills = s.vills.length;
  const [hx, hy] = home(g, p);
  const [fx, fy] = forward(g, p);
  const ahead = (k) => [hx + fx * (9 + k * 2) + fy * ((k % 3) - 1) * 6, hy + fy * (9 + k * 2) - fx * ((k % 3) - 1) * 6];
  const tryBuild = (key, k = 0, opts = {}) => {
    const bt = BT[key];
    if (BUILDINGS[bt].age > P.age) return false;
    if (!affordable(g, p, g.bldCost(p, bt))) return false;
    const [ax, ay] = opts.at ?? ahead(s.count(key) + k);
    return build(g, p, key, ax, ay, { maxR: 18, margin: 1 }) >= 0;
  };
  // requisitos de la siguiente era (si se quiere avanzar): antes que nada, aunque haya otra obra pendiente
  const wantAge = P.wantAge || d.autoAge || (P.kind === "ai" && P.ai.ageSoon);
  if (wantAge) {
    const ready = g.ageReady(p);
    if (!ready.ok && ready.missing) {
      const pref = ["cuartel", "molino", "aserradero", "campamento", "herreria", "galeria", "establo", "mercado", "taller", "universidad", "castillo"];
      const next = AGES[P.age + 1];
      // los que ya hay o se están levantando cuentan: no se construyen más de los que pide la era
      const counted = next.from.filter((k) => s.count(k) > 0).length + (next.castleCounts && s.count("castillo") > 0 ? next.castleCounts - 1 : 0);
      const miss = pref.filter((k) => ready.missing.includes(k));
      for (const key of miss) {
        if (counted >= next.need) break;
        if (s.count(key) > 0) continue;
        if (tryBuild(key)) return;
      }
    }
  }
  const pendingMil = s.pending.filter((b) => !["casa", "granja"].includes(BUILDINGS[g.views().btype[b]].key)).length;
  if (pendingMil >= (vills > 40 ? 2 : 1)) return;
  // edificios de producción según la composición
  if (P.age === 0) {
    if (vills >= 14 && s.count("cuartel") === 0 && d.army.inf > 0) tryBuild("cuartel");
    return;
  }
  const slots = Math.max(1, Math.floor(vills / 7) + (d.posture === "atacar" ? 1 : 0) - (d.posture === "crecer" ? 1 : 0));
  const total = d.army.inf + d.army.arch + d.army.cav + d.army.siege || 1;
  for (const cat of ["inf", "arch", "cav", "siege"]) {
    const key = CAT_BLD[cat];
    if (d.army[cat] <= 0) continue;
    if (BUILDINGS[BT[key]].age > P.age) continue;
    const want = Math.max(1, Math.round(slots * d.army[cat] / total));
    if (s.count(key) < Math.min(want, cat === "siege" ? 2 : 6)) { if (tryBuild(key)) return; }
  }
  // herrería, mercado, universidad
  if (s.count("herreria") === 0 && (vills >= 20 || d.focus !== "eco")) { if (tryBuild("herreria")) return; }
  if (P.age >= 2 && s.count("universidad") === 0 && (vills >= 35 || d.focus === "defensa")) { if (tryBuild("universidad")) return; }
  if (s.count("mercado") === 0 && vills >= 30 && P.kind === "ai") { if (tryBuild("mercado")) return; }
  // castillo
  const uniqShare = d.army[UNITS[UT[CIV[P.civ].unique]].cat];
  if (P.age >= 2 && s.count("castillo") < (d.focus === "defensa" ? 2 : 1) + Math.floor(vills / 60) && (uniqShare > 0 || d.posture !== "crecer")) {
    if (tryBuild("castillo", 0, { at: [hx + fx * 7, hy + fy * 7] })) return;
  }
  // torres (defensa)
  if ((d.focus === "defensa" || d.posture === "defender") && s.count("torre") < 1 + Math.floor(vills / 12)) {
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
  const a = P.dec.army;
  if (tt.mil === "inf" && a.inf <= 0) return false;
  if (tt.mil === "arch" && a.arch <= 0 && key !== "flecha1") return false;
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
  list.push(...PRIO[P.dec.focus]);
  if (P.dec.focus !== "ataque") list.push(...PRIO.ataque);
  for (const key of list) {
    if (done >= 2) break;
    const tt = TECH[key];
    if (!tt || !g.canResearch(p, key)) continue;
    if (key !== P.techWish && !relevant(g, p, key, s)) continue;
    // telar: en cuanto hay 15 aldeanos o nos atacan
    if (key === "telar" && s.vills.length < 15 && !(P.ai.threatAt && g.tick - P.ai.threatAt < 300)) continue;
    const blds = s.done.get(tt.bld) ?? [];
    const b = blds.find((x) => !g.busy(x));
    if (b == null) continue;
    // el centro urbano no deja de hacer aldeanos por una investigación salvo telar/carretilla
    if (!affordable(g, p, g.techCost(p, key))) continue;
    if (g.research(p, b, key)) {
      done++;
      if (key === P.techWish) P.techWish = null;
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
      for (let u = 0; u < e.unitHigh(); u++) {
        const o = v.uown[u];
        if (o === 255 || !g.enemies(p, o)) continue;
        if (v.utype[u] === UT.aldeano) continue;
        const x = v.ux[u], y = v.uy[u];
        for (const [bx, by] of bases) {
          if (dist2(x, y, bx, by) < 16 * 16) { tx += x; ty += y; n++; break; }
        }
      }
    }
    ai.threat = n > 0 ? { x: tx / n, y: ty / n, n } : null;
  }
  const defenders = s.mil.filter((u) => !ai.attackers.has(u));
  if (ai.threat) {
    const { x, y } = ai.threat;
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
  const wave = P.kind === "ai" ? 10 + P.age * 2 : 5;
  if (!ai.attacking) {
    const ready = defenders.filter((u) => v.ustate[u] === ST.GUARD || v.ustate[u] === ST.AMOVE);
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
    for (const u of defenders) {
      if (v.ustate[u] === ST.GUARD && dist2(v.ux[u], v.uy[u], ai.rally[0], ai.rally[1]) < 36) { e.orderAttackMove(u, f0); ai.attackers.add(u); }
    }
  }
  // objetivo nuevo si el actual cayó, si el jugador eligió otro o cada 6 s si nadie pelea
  const arrived = [...ai.attackers].filter((u) => v.ustate[u] === ST.GUARD);
  if (ai.retarget || (g.tick - (ai.aimAt ?? 0) > 60 && arrived.length > ai.attackers.size / 2) || (ai.aimB != null && !v.balive[ai.aimB])) {
    if (aimTarget(g, p, [...ai.attackers])) {
      for (const u of ai.attackers) if (v.ustate[u] !== ST.ATTACK) e.orderAttackMove(u, f0);
    }
    ai.retarget = false;
  }
  // retirada si el grupo se ha quedado en casi nada (solo la máquina; tú decides la postura)
  if (P.kind === "ai" && ai.attackers.size < Math.max(3, (ai.launchSize ?? 0) * 0.25)) {
    for (const u of ai.attackers) e.orderAttackMove(u, f1);
    ai.attackers.clear();
    ai.attacking = false;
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
  const b = nearestEnemyBuilding(g, p, cx, cy, 9999);
  if (b < 0) return false;
  e.setOrderBuilding(p, 0, b);
  ai.aimB = b;
  return true;
}
function nearestEnemyBuilding(g, p, x, y, maxR) {
  const v = g.views();
  let best = -1, bd = maxR * maxR;
  for (let b = 0; b < g.e.buildingHigh(); b++) {
    if (!v.balive[b] || !g.enemies(p, v.bown[b])) continue;
    const key = BUILDINGS[v.btype[b]].key;
    const [bx, by] = g.bcenter(b);
    let dd = dist2(bx, by, x, y);
    if (key === "granja" || key === "casa") dd *= 1.6;
    if (key === "centro" || key === "castillo") dd *= 0.8;
    if (dd < bd) { bd = dd; best = b; }
  }
  return best;
}

// ---------- mercado (solo la máquina) ----------
function market(g, p) {
  if (!g.has(p, "mercado")) return;
  const r = g.res(p);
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
  const s = scan(g, p);
  ageUp(g, p, s);
  housing(g, p, s);
  staffBuildings(g, p, s);
  assignVillagers(g, p, s);
  dropSites(g, p, s);
  production(g, p, s);
  research(g, p, s);
  infrastructure(g, p, s);
  military(g, p, s);
  P.ai.thinks = (P.ai.thinks ?? 0) + 1;
  if (P.kind === "ai" && P.ai.thinks % 5 === 0) market(g, p);
  P.ai.lastScan = { vills: s.vills.length, mil: s.mil.length, idle: s.idle.length, gather: s.gather.map((l) => l.length), cat: s.cat, foodSub: s.foodSub };
}

export function onSpawn(g, p, u, b = -1) {
  const v = g.views();
  const e = g.e;
  const P = g.P[p];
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
  if (P.age === 0 && vills < 12) { eco.f = 75; eco.w = 25; eco.g = 0; eco.s = 0; }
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
  d.eco = eco;
  d.vill = { facil: 60, normal: 90, dificil: 110 }[level.key] ?? 90;
  // ejército: preferencia de la civilización ajustada por lo que tiene el enemigo
  const mix = enemyMix(g, p);
  const army0 = { ...civ.pref };
  if (mix.total > 5) {
    const sh = (k) => mix[k] / mix.total;
    if (sh("cav") > 0.4) { army0.inf += 15; army0.cav -= 10; }
    if (sh("arch") > 0.4) { army0.cav += 10; army0.arch += 5; army0.inf -= 10; }
    if (sh("inf") > 0.5) { army0.arch += 10; army0.siege += 5; }
  }
  for (const k of Object.keys(army0)) army0[k] = Math.max(0, army0[k]);
  if (P.age < 2) army0.siege = 0;
  d.army = army0;
  d.focus = P.age >= 2 ? "ataque" : (P.age === 1 ? "ataque" : "eco");
  // era: umbrales de aldeanos y tiempo
  ai.ageSoon = (P.age === 0 && vills >= 19 + (level.key === "facil" ? 3 : 0)) ||
    (P.age === 1 && vills >= 27 && secs > 720 * (level.key === "facil" ? 1.3 : 1)) ||
    (P.age === 2 && vills >= 40 && secs > 1260 * (level.key === "facil" ? 1.3 : 1));
  // postura
  const underAttack = ai.threat && ai.threat.n >= 3;
  if (underAttack) d.posture = "defender";
  else if (secs > level.attackAt && army >= 10 + P.age * 5) d.posture = "atacar";
  else if (d.posture === "atacar" && army < 4) d.posture = "crecer";
  else if (d.posture === "defender") d.posture = "crecer";
  d.target = null;
}
