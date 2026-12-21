// Distribución de inversión y órdenes duraderas de una ciudad. Todas las cifras
// se calculan con el estado de la simulación, también al reproducir turnos.
import {hexRing,hexDist2} from "./imperio-hex.js";
import { BT, BUILDINGS, UF, UNITS, UT } from "./imperio-datos.js";
import { automaticBuildAllowed, macroCanSpend } from "./imperio-plan.js";

export const BUDGET_CATEGORIES = [
  ["vill", "Villagers"], ["eco", "Economy upgrades"], ["army", "Military units"], ["mil", "Military upgrades"],
];
export const BUDGET_PRESETS = {
  equilibrado: { vill: 30, eco: 25, army: 30, mil: 15 },
  crecimiento: { vill: 48, eco: 32, army: 12, mil: 8 },
  guerra: { vill: 12, eco: 10, army: 53, mil: 25 },
  tecnologia: { vill: 15, eco: 35, army: 15, mil: 35 },
};
const sum = values => values.reduce((total, value) => total + value, 0);
const keys = BUDGET_CATEGORIES.map(([key]) => key);
const dist = (a, b, x, y) => (a - x) ** 2 + (b - y) ** 2;

export function setBudget(g, p, cmd) {
  const P = g.P[p];
  if (!g.expanded) return;
  if (cmd.auto) { P.dec.budget = null; P.investment = null; return; }
  const weights = Object.fromEntries(keys.map(key => [key, Math.min(100, Math.max(0, Math.round(Number(cmd[key]) || 0)))]));
  const total = sum(Object.values(weights));
  if (!total) return;
  const stock = sum(g.res(p));
  P.dec.budget = weights;
  P.investment = { bank: Object.fromEntries(keys.map(k => [k, stock * weights[k] / total])), lastStock: stock, paid: 0, spent: Object.fromEntries(keys.map(k => [k, 0])) };
}

export function budgetThink(g, p) {
  const P = g.P[p], plan = P.investment;
  if (!plan) return;
  const stock = sum(g.res(p));
  const incoming = Math.max(0, stock - plan.lastStock + plan.paid);
  const total = sum(Object.values(P.dec.budget));
  for (const key of keys) plan.bank[key] = Math.min(Math.max(1200, stock * 2), plan.bank[key] + incoming * P.dec.budget[key] / total);
  plan.lastStock = stock;
  plan.paid = 0;
}

function budgetPool(P,key) {
  const own = ["vill","eco"].includes(key) ? ["vill","eco"] : ["army","mil"];
  return {own, other:keys.filter(k=>!own.includes(k))};
}

export function budgetAllows(g, p, key, cost) {
  const P = g.P[p];
  if (!P.investment) return true;
  if (P.dec.budget[key] <= 0) return false;
  if (g.revision < 7) return P.investment.bank[key] + 1e-6 >= sum(cost);
  const {own,other}=budgetPool(P,key),bank=P.investment.bank;
  const otherWeight=sum(other.map(k=>P.dec.budget[k]));
  if (!otherWeight) return true;
  const stock=sum(g.res(p)),balance=sum(own.map(k=>bank[k]));
  // Credits are shared within economy or military, and unused credit on the
  // opposite side can fund a new investment while retaining a working reserve.
  const excess=Math.max(0,sum(other.map(k=>bank[k]))-Math.max(450,stock*.25*otherWeight/Math.max(1,sum(Object.values(P.dec.budget)))));
  return balance+excess+1e-6>=sum(cost) || stock>=2500&&sum(cost)<=Math.max(100,stock*.12)&&balance>=-stock*.12;
}

export function budgetCharge(g, p, key, cost) {
  const plan = g.P[p].investment;
  if (!plan) return;
  const amount = sum(cost);
  if(g.revision<7)plan.bank[key]=Math.max(0,plan.bank[key]-amount);
  else {
    const {own}=budgetPool(g.P[p],key);
    let remaining=amount;
    for(const source of [key,...own.filter(k=>k!==key)]) {
      const use=Math.min(remaining,Math.max(0,plan.bank[source]));
      plan.bank[source]-=use;remaining-=use;
    }
    plan.bank[key]-=remaining;
  }
  plan.spent[key] += amount;
}

// Cuatro tramos y puertas en los centros. Las vetas, rocas y árboles se aprovechan
// cuando ya bloquean el paso. Si se agotan o destruyen, la ronda siguiente tapa el hueco.
export function perimeter(x, y, radius) {
  const tiles = [];
  for (let i = -radius; i < radius; i++) tiles.push([x+i,y-radius]);
  for (let i = -radius; i < radius; i++) tiles.push([x+radius,y+i]);
  for (let i = -radius; i < radius; i++) tiles.push([x-i,y+radius]);
  for (let i = -radius; i < radius; i++) tiles.push([x-radius,y-i]);
  return tiles.map(([tx, ty]) => ({ x: tx, y: ty, gate: tx === x || ty === y }));
}

export function fortify(g, p, scan) {
  const P = g.P[p], material = P.dec.fortify;
  if (!g.expanded || !["madera", "piedra"].includes(material) || scan.vills.length < 4) return;
  const tc = g.mainTC(p);
  if (tc < 0) return;
  const [cx,cy]=g.hex?[g.P[p].startX,g.P[p].startY]:g.bcenter(tc).map(Math.floor), radius=g.hex?10:g.settings.mapType==="arena"?11:10;
  const v=g.views(),e=g.e,tiles=g.hex?[...hexRing(radius)].map(([dx,dy])=>({x:cx+dx,y:cy+dy,gate:dx===0||dy===0||dx+dy===0})):perimeter(cx,cy,radius);
  const maxPending = Math.max(2, Math.min(10, Math.floor(scan.vills.length / 3)));
  let pending = scan.pending.filter(b => BUILDINGS[v.btype[b]].wall).length;
  if (pending >= maxPending) return;
  let placed = 0;
  e.setBatchBuildings(true);
  try {
    // Construir por secciones contiguas, dejando el trabajo de la economía en marcha.
    const cursor = P.ai.wallCursor || 0;
    for (let i = 0; i < tiles.length && pending < maxPending && placed < 3; i++) {
      const index = (cursor + i) % tiles.length, { x, y, gate } = tiles[index];
      if (x <= 0 || y <= 0 || x >= g.W - 1 || y >= g.H - 1) continue;
      const key = gate ? "puerta" : material === "piedra" && P.age >= 1 ? "muralla" : "empalizada";
      const type = BT[key], cost = g.bldCost(p, type), existing = v.occ[y * g.W + x] - 1;
      if (!automaticBuildAllowed(g, p, key) || !macroCanSpend(g, p, cost) || P.dec.strategy && !budgetAllows(g,p,"army",cost)) continue;
      if (existing >= 0) {
        if (key === "muralla" && v.bown[existing] === p && v.btype[existing] === BT.empalizada && v.bprog[existing] >= 1 && g.canPay(p, cost)) {
          g.pay(p, cost); if(P.dec.strategy) budgetCharge(g,p,"army",cost); v.btype[existing] = type;
          v.bhp[existing] = v.bhp[existing] / v.bs[(p * g.NBT + BT.empalizada) * 16] * v.bs[(p * g.NBT + type) * 16];
          placed++;
        }
        continue;
      }
      if (!e.canPlace(type, p, x, y, 0)) continue;
      if (!g.canPay(p, cost)) break;
      if (g.place(p, key, x, y) >= 0) {
        g.pay(p, cost); if(P.dec.strategy) budgetCharge(g,p,"army",cost); pending++; placed++; P.ai.wallCursor = (index + 1) % tiles.length;
      }
    }
  } finally {
    e.setBatchBuildings(false);
    if (placed) e.refreshField(5 + g.NP * 5 + p);
  }
}

export const MAX_SCOUTS = 6;
const SCOUT_SLOT=9;
export function releaseScout(g,p,u,returnToArmy=true){
  const P=g.P[p],ai=P.ai,scout=ai.scouts?.get(u);
  if(!scout)return false;
  ai.scouts.delete(u);g.e.clearOrder(p,scout.slot);
  const v=g.views();
  if(returnToArmy&&v.uown[u]===p&&!P.manual.has(u)){
    if(ai.rally)g.e.orderAttackMove(u,g.e.orderSlot(p,1));
    else g.e.orderGuard(u,v.ux[u],v.uy[u]);
  }
  return true;
}
function recruitScout(g,p,u,manual=false,anchor=null){
  const P=g.P[p],ai=P.ai,scouts=ai.scouts??=new Map();
  if(scouts.has(u)){
    const scout=scouts.get(u);
    if(manual){scout.manual=true;scout.anchor=anchor;scout.target=null;scout.checkAt=0;}
    return true;
  }
  const used=new Set([...scouts.values()].map(s=>s.slot));
  let slot=SCOUT_SLOT;
  while(used.has(slot))slot++;
  if(slot>=SCOUT_SLOT+MAX_SCOUTS)return false;
  P.manual.delete(u);ai.attackers?.delete(u);
  scouts.set(u,{slot,manual,anchor,target:null,failed:new Map(),checkAt:0});
  return true;
}

export function orderScouts(g,p,units,at){
  const scouts=g.P[p].ai.scouts??=new Map(),selected=units.slice(0,MAX_SCOUTS);
  const wanted=new Set(selected);
  for(const [u] of scouts)if(!wanted.has(u))releaseScout(g,p,u);
  for(const u of selected)recruitScout(g,p,u,true,at);
  return selected.length;
}

function exploreIndependently(g,p,scan,intel){
  const P=g.P[p],ai=P.ai,v=g.views(),e=g.e,scouts=ai.scouts??=new Map();
  for(const [u,scout] of scouts)if(v.uown[u]!==p||v.ustate[u]===14||v.ustate[u]===9||P.manual.has(u)||!scout.manual&&P.dec.explore===false)releaseScout(g,p,u,!P.manual.has(u));
  if(ai.threat?.n>=5){
    for(const [u,scout] of scouts)if(!scout.manual)releaseScout(g,p,u);
    ai.scoutDoneUntil=g.tick+100;
  }
  const manual=[...scouts.values()].filter(s=>s.manual).length;
  const count=P.dec.explore===false?manual:Math.max(manual,Math.min(MAX_SCOUTS,P.dec.scoutCount??(P.kind==="ai"&&P.level==="dificil"?2:1)));
  for(const [u,scout] of [...scouts].reverse())if(scouts.size>count&&!scout.manual)releaseScout(g,p,u);
  if(scouts.size<count&&g.tick>=(ai.scoutDoneUntil||0)){
    const candidates=scan.mil.filter(u=>!scouts.has(u)&&!P.manual.has(u)&&UNITS[v.utype[u]].cat!=="siege"&&!(UNITS[v.utype[u]].flags&UF.NAVAL)).sort((a,b)=>{
      const speed=u=>v.us[(p*g.NUT+v.utype[u])*28+1];
      const light=u=>v.utype[u]===UT.explorador||v.utype[u]===UT.cab_ligera?1:0;
      return light(b)-light(a)||speed(b)-speed(a)||a-b;
    });
    const stage=P.age>=3?"final":P.age>=2?"follow":"opening";
    const aggressive=["tower","tower_control","castle_drop"].includes(P.dec.strategy?.[stage]?.key);
    const anchor=aggressive&&!intel.memory.size?[Math.max(1,Math.min(g.W-2,g.W*.7-P.startX*.4)),Math.max(1,Math.min(g.H-2,g.H*.7-P.startY*.4))]:null;
    for(const u of candidates.slice(0,count-scouts.size)){
      recruitScout(g,p,u);
      if(anchor)scouts.get(u).anchor=anchor;
    }
  }
  if(!scouts.size||[...scouts.values()].every(s=>g.tick<s.checkAt))return;
  const sector=10,cols=Math.ceil(g.W/sector),rows=Math.ceil(g.H/sector),explored=intel.explored;
  const claimed=new Set([...scouts.values()].map(s=>s.target?.sector).filter(key=>key!=null));
  const candidates=[];
  for(let r=0;r<rows;r++)for(let q=0;q<cols;q++){
    const x=Math.min(g.W-1,q*sector+5),y=Math.min(g.H-1,r*sector+5);
    let unknown=0,point=null;
    for(const [dx,dy] of [[0,0],[-3,0],[3,0],[0,-3],[0,3],[-3,3],[3,-3]]){
      const tx=x+dx,ty=y+dy;
      if(tx<0||ty<0||tx>=g.W||ty>=g.H)continue;
      if(!explored[ty*g.W+tx]){unknown++;if(!point&&e.isPassable(tx,ty))point=[tx,ty];}
    }
    if(unknown&&point)candidates.push({sector:r*cols+q,x:point[0],y:point[1],unknown});
  }
  for(const [u,scout] of scouts){
    ai.attackers?.delete(u);
    const hp=v.uhp[u]/Math.max(1,v.us[(p*g.NUT+v.utype[u])*28]);
    if(hp<.35||!scout.manual&&ai.threat?.n>=5){
      if(ai.rally&&v.ufield[u]!==e.orderSlot(p,1))e.orderMove(u,e.orderSlot(p,1));
      if(scout.target)claimed.delete(scout.target.sector);
      scout.target=null;scout.checkAt=g.tick+80;continue;
    }
    if(g.tick<scout.checkAt)continue;
    const field=e.orderSlot(p,scout.slot),[ux,uy]=g.tileAt(v.ux[u],v.uy[u]);
    if(scout.target){
      const distance=e.fieldDist(field,ux,uy);
      if(distance>4&&distance<65535&&distance+1<scout.lastDistance&&v.ufield[u]===field){
        scout.lastDistance=distance;scout.stallAt=g.tick;scout.checkAt=g.tick+35;continue;
      }
      if(distance>4&&distance<65535&&g.tick-scout.stallAt<100&&v.ufield[u]===field){scout.checkAt=g.tick+25;continue;}
      if(distance>4)scout.failed.set(scout.target.sector,g.tick+500);
      claimed.delete(scout.target.sector);scout.target=null;
      if(distance<=4)scout.anchor=null;
    }
    const priority=target=>hexDist2(target.x-ux,target.y-uy)/(1+target.unknown*.1)+(scout.anchor?hexDist2(target.x-scout.anchor[0],target.y-scout.anchor[1])*2:0);
    const available=candidates.filter(target=>!claimed.has(target.sector)&&g.tick>=(scout.failed.get(target.sector)||0)).sort((a,b)=>priority(a)-priority(b)||a.sector-b.sector);
    for(const target of available.slice(0,5)){
      const f=e.setOrderPoint(p,scout.slot,target.x,target.y,1),distance=e.fieldDist(f,ux,uy);
      if(distance>=65535){scout.failed.set(target.sector,g.tick+500);continue;}
      e.orderMove(u,f);scout.target=target;scout.lastDistance=distance;scout.stallAt=g.tick;claimed.add(target.sector);break;
    }
    scout.checkAt=g.tick+(scout.target?35:80);
    if(!scout.target&&available.length===0&&scout.anchor)scout.anchor=null;
    if(!scout.target&&!scout.manual&&!candidates.length){releaseScout(g,p,u);ai.scoutDoneUntil=g.tick+300;}
  }
}

export function autoExplore(g, p, scan, intel=null) {
  if(g.revision>=7){exploreIndependently(g,p,scan,intel);return;}
  const P = g.P[p], ai = P.ai, v = g.views(), e = g.e;
  if (!g.expanded || P.dec.explore === false) {
    if (ai.scout != null && v.uown[ai.scout] === p && ai.rally && !P.manual.has(ai.scout)) e.orderAttackMove(ai.scout,e.orderSlot(p,1));
    ai.scout = null; return;
  }
  if (ai.scout != null && (v.uown[ai.scout] !== p || P.manual.has(ai.scout))) ai.scout = null;
  if (ai.scout == null) ai.scout = scan.mil.find(u => !P.manual.has(u) && (v.utype[u] === UT.explorador || v.utype[u] === UT.cab_ligera));
  const scout = ai.scout;
  if (scout == null) return;
  const sector = 12, cols = Math.ceil(g.W / sector), rows = Math.ceil(g.H / sector);
  ai.explored ??= new Uint8Array(cols * rows);
  if (!ai.exploreAt || g.tick - ai.exploreAt >= 30) {
    for (let u = 0, high = e.unitHigh(); u < high; u++) if (v.uown[u] === p && v.ustate[u] !== 14 && v.ustate[u] !== 9) {
      const sx = Math.min(cols - 1, Math.max(0, Math.floor(v.ux[u] / sector)));
      const sy = Math.min(rows - 1, Math.max(0, Math.floor(v.uy[u] / sector)));
      ai.explored[sy * cols + sx] = 1;
    }
    ai.exploreAt = g.tick;
  }
  ai.attackers?.delete(scout);
  const hp = v.uhp[scout] / Math.max(1, v.us[(p * g.NUT + v.utype[scout]) * 28]);
  if (hp < .35 || ai.threat?.n >= 5) {
    if (ai.rally && v.ufield[scout] !== e.orderSlot(p, 1)) e.orderMove(scout, e.orderSlot(p, 1));
    return;
  }
  if (ai.scoutAt != null && g.tick - ai.scoutAt < (v.ustate[scout] === 13 ? 90 : 40)) return;
  const targets = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (ai.explored[y * cols + x]) continue;
    const wx = Math.min(g.W - 2, Math.max(1, x * sector + 6)), wy = Math.min(g.H - 2, Math.max(1, y * sector + 6));
    if (!e.isPassable(wx, wy)) continue;
    targets.push({ i: y * cols + x, x: wx, y: wy, d: dist(v.ux[scout], v.uy[scout], wx, wy) });
  }
  targets.sort((a, b) => a.d - b.d || a.i - b.i);
  for (const target of targets.slice(0, 3)) {
    const field = e.setOrderPoint(p, 9, target.x, target.y, 3);
    if (e.fieldDist(field,...g.tileAt(v.ux[scout],v.uy[scout])) >= 65535) { ai.explored[target.i] = 2; continue; }
    e.orderMove(scout, field); ai.scoutAt = g.tick; return;
  }
  ai.scoutAt = g.tick;
}

export function investmentSummary(g, p) {
  const plan = g.P[p].investment;
  return plan ? { bank: Object.fromEntries(keys.map(k => [k, Math.floor(plan.bank[k])])), spent: { ...plan.spent } } : null;
}
