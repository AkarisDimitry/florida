// Órdenes tácticas y construcción elegida por el jugador. Comparten el motor, los costes
// y el turno sincronizado con el mayordomo. Las seis rutas manuales son independientes.
import { BUILDINGS, BT, UF, UNITS, UT } from "./imperio-datos.js";
import {orderScouts,releaseScout} from "./imperio-macro.js";

export const GROUPS = [
  ["todos", "Entire army"], ["inf", "Infantry"], ["arch", "Archers"],
  ["cav", "Cavalry"], ["siege", "Siege"], ["seleccion", "Selection"], ["naval", "Fleet"],
];
export const ORDERS = [
  ["avanzar", "Attack here"], ["mover", "Move"], ["defender", "Defend here"],
  ["retirada", "Retreat"], ["auto", "Return to AI"], ["explorar", "Scout area"],
];
export const ECO_PRESETS = {
  equilibrio: { f: 45, w: 35, g: 15, s: 5 },
  alimento: { f: 72, w: 20, g: 8, s: 0 },
  madera: { f: 30, w: 60, g: 8, s: 2 },
  oro: { f: 32, w: 23, g: 40, s: 5 },
  piedra: { f: 30, w: 25, g: 10, s: 35 },
};
export const ARMY_PRESETS = {
  equilibrado: { inf: 30, arch: 30, cav: 30, siege: 10 },
  infanteria: { inf: 70, arch: 20, cav: 0, siege: 10 },
  distancia: { inf: 20, arch: 65, cav: 10, siege: 5 },
  movilidad: { inf: 10, arch: 20, cav: 65, siege: 5 },
  asedio: { inf: 35, arch: 20, cav: 10, siege: 35 },
};
const dist2 = (x, y, a, b) => (x - a) ** 2 + (y - b) ** 2;

function home(g, p) {
  const tc = g.mainTC(p);
  return tc >= 0 ? g.bcenter(tc) : [g.P[p].startX, g.P[p].startY];
}
function point(g, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const [q,r]=g.tileAt(x,y);return [Math.max(0,Math.min(g.W-1,q)),Math.max(0,Math.min(g.H-1,r))];
}
function targetUnits(g, p, cmd) {
  const v = g.views();
  const wanted = cmd.group === "seleccion" && Array.isArray(cmd.ids) ? new Set(cmd.ids.slice(0, g.MAXU)) : null;
  const units = [];
  for (let u = 0; u < g.e.unitHigh(); u++) {
    if (v.uown[u] !== p || v.utype[u] === UT.aldeano || v.ustate[u] === 14 || g.P[p].ai.expedition?.ship === u) continue;
    const def = UNITS[v.utype[u]];
    if (wanted ? wanted.has(u) : cmd.group === "todos" && !(def.flags & UF.NAVAL) || def.cat === cmd.group) units.push(u);
  }
  return units;
}

function resumeUnit(g, p, u) {
  const { manual, ai } = g.P[p];
  manual.delete(u);
  ai.attackers?.delete(u);
  if (g.views().uown[u] !== p) return;
  if (UNITS[g.views().utype[u]].flags & UF.NAVAL) g.e.orderGuard(u,g.views().ux[u],g.views().uy[u]);
  else if (ai.rally) g.e.orderAttackMove(u, g.e.orderSlot(p, 1));
  else g.e.orderGuard(u, g.views().ux[u], g.views().uy[u]);
}

export function pruneOrders(g, p) {
  const P = g.P[p];
  const v = g.views();
  for (const u of P.manual.keys()) if (v.uown[u] !== p) P.manual.delete(u);
  const occupied = new Set(P.manual.values());
  for (const slot of P.manualOrders.keys()) if (!occupied.has(slot)) {
    P.manualOrders.delete(slot);
    if (slot >= 100) g.e.clearNaval(p, slot - 100);
    else g.e.clearOrder(p, slot);
  }
}

export function tacticalOrder(g, p, cmd) {
  if (!g.modern) return;
  const slot = GROUPS.findIndex(([key]) => key === cmd.group) + 2;
  if (slot < 2 || !ORDERS.some(([action]) => action === cmd.action) || !g.expanded && (cmd.group === "naval" || cmd.action === "explorar")) return;
  const P = g.P[p];
  const units = targetUnits(g, p, cmd);
  if (!units.length) return;
  if (cmd.action === "auto") {
    for (const u of units) {if(g.revision>=7)releaseScout(g,p,u,false);resumeUnit(g, p, u);}
    pruneOrders(g, p);
    if(g.revision>=4)g.alert(p,"order",`AI control restored · ${units.length} units`,-1,null,null,"↻");
    return;
  }
  const at = cmd.action === "retirada" ? g.tileAt(...home(g,p)) : point(g, cmd.x, cmd.y);
  if (!at) return;
  const v = g.views();
  const land = units.filter(u => !(UNITS[v.utype[u]].flags & UF.NAVAL));
  const sea = units.filter(u => UNITS[v.utype[u]].flags & UF.NAVAL);
  if(land.length&&g.revision>=7&&cmd.action==="explorar"){
    const count=orderScouts(g,p,land,at);
    g.alert(p,"order",`${count} independent scout${count===1?"":"s"} assigned`,-1,...at,"🔭");
  }else if (land.length){
    if(g.revision>=7)for(const u of land)releaseScout(g,p,u,false);
    applyOrder(g,p,cmd,slot,land,at,false);
  }
  if (sea.length && g.expanded && g.naval) {
    let destination = at;
    if (cmd.action === "retirada") {
      const dock = g.buildingsOf(p,"muelle").find(b => v.bprog[b] >= 1);
      if (dock != null) destination = g.tileAt(...g.bcenter(dock));
    }
    applyOrder(g,p,cmd,slot,sea,destination,true);
  }
  pruneOrders(g,p);
}

function applyOrder(g,p,cmd,slot,units,at,naval) {
  const P = g.P[p];
  let [x,y] = at;
  if (naval) {
    let best = null, bd = Infinity;
    for (let dy=-6;dy<=6;dy++) for (let dx=-6;dx<=6;dx++) {
      const d=dx*dx+dy*dy;
      if (d<bd && g.e.isWaterPassable(x+dx,y+dy)) { bd=d;best=[x+dx,y+dy]; }
    }
    if (!best) { g.alert(p,"info","Choose navigable water."); return; }
    [x,y]=best;
  }
  // El campo apunta a un área, por lo que también sirve para llegar al borde de un edificio.
  const precise = g.expanded && (cmd.action === "mover" || cmd.action === "explorar");
  const onFreeTile = naval ? g.e.isWaterPassable(x,y) : g.e.isPassable(x,y);
  const radius = precise && onFreeTile ? 1 : cmd.action === "defender" || precise ? 2 : 3;
  let passable = false;
  for (let dy = -radius; dy <= radius && !passable; dy++)
    for (let dx = -radius; dx <= radius; dx++) if (dx * dx + dy * dy <= radius * radius + radius && (naval ? g.e.isWaterPassable(x+dx,y+dy) : g.e.isPassable(x+dx,y+dy))) { passable = true; break; }
  if (!passable) { g.alert(p, "info", "That destination is unreachable."); return; }
  const ids = new Set(units), key = naval ? 100 + slot : slot;
  for (const [u, oldSlot] of P.manual) if (oldSlot === key && !ids.has(u)) resumeUnit(g, p, u);
  const field = naval ? g.e.setNavalPoint(p,slot,x,y,radius) : g.e.setOrderPoint(p, slot, x, y, radius);
  P.manualOrders.set(key, { group: cmd.group, action: cmd.action, x, y });
  if(g.revision>=4)g.alert(p,"order",`${ORDERS.find(([k])=>k===cmd.action)[1]} · ${units.length} ${naval?"ships":"units"}`,-1,x,y,"🎯");
  for (const u of units) {
    P.manual.set(u, key);
    P.ai.attackers?.delete(u);
    if (cmd.action === "avanzar") g.e.orderAttackMove(u, field);
    else g.e.orderMove(u, field);
  }
}

export function trainingTypes(g, p, kind) {
  const types = new Set();
  for (const unit of UNITS) {
    if (!g.availableUnit(UT[unit.key])) continue;
    if (unit.bld !== kind || unit.age > g.P[p].age) continue;
    const type = unit.line === "unica" ? g.uniqueUnit(p) : unit.line ? g.lineUnit(p, unit.line) : UT[unit.key];
    if (type >= 0 && UNITS[type].bld === kind && UNITS[type].age <= g.P[p].age) types.add(type);
  }
  return [...types];
}

function canBuildNear(g, p, x, y) {
  const v = g.views();
  for (let b = 0; b < g.e.buildingHigh(); b++) {
    if (!v.balive[b] || v.bown[b] !== p || v.bprog[b] < 1) continue;
    const [bx, by] = g.bcenter(b);
    if (dist2(x, y, bx, by) <= 22 ** 2) return true;
  }
  for (let u = 0; u < g.e.unitHigh(); u++)
    if (v.uown[u] === p && v.utype[u] === UT.aldeano && dist2(x, y, v.ux[u], v.uy[u]) <= 9 ** 2) return true;
  return false;
}

export function cityBuild(g, p, cmd) {
  if (!g.modern || !Object.hasOwn(BT, cmd.key) || !g.availableBuilding(BT[cmd.key])) return;
  const type = BT[cmd.key], def = BUILDINGS[type];
  const at = point(g, cmd.x, cmd.y);
  if (!at || def.age > g.P[p].age) return;
  const [cx, cy] = at;
  const [x,y]=g.hex?g.anchor(cmd.x,cmd.y,def.size):g.anchor(cx,cy,def.size);
  const cost = g.bldCost(p, type);
  if (!canBuildNear(g, p, cx, cy)) { g.alert(p, "info", "Build near your town or a villager."); return; }
  if (!g.e.canPlace(type, p, x, y, 0)) { g.alert(p, "info", "Find clear land for " + def.name.toLowerCase() + "."); return; }
  if (!g.pay(p, cost)) { g.alert(p, "info", "Not enough resources to build " + def.name.toLowerCase() + "."); return; }
  if (g.place(p, cmd.key, x, y) < 0) g.give(p, cost);
  else g.alert(p, "build", "Construction ordered · " + def.name, -1, cx, cy, def.icon);
}

export function trainManual(g, p, cmd) {
  if (!g.modern || !Number.isInteger(cmd.b) || !Number.isInteger(cmd.type)) return;
  const b = cmd.b, v = g.views();
  if (b < 0 || b >= g.e.buildingHigh() || !v.balive[b] || v.bown[b] !== p || v.bprog[b] < 1) return;
  const kind = BUILDINGS[v.btype[b]].key;
  if (!trainingTypes(g, p, kind).includes(cmd.type)) return;
  const q = g.bq[b] || [];
  if (q.some(it => it.kind === "age") || q.length >= 6 || g.pop(p) + g.queuedPop(p) >= g.popCap(p)) {
    g.alert(p, "info", "Queue or population limit reached."); return;
  }
  if (!g.trainUnit(p, b, cmd.type)) g.alert(p, "info", "Not enough resources to train.");
}

export function commandSummary(g, p) {
  const P = g.P[p], v = g.views();
  const counts = new Map();
  for (const slot of P.manual.values()) counts.set(slot, (counts.get(slot) || 0) + 1);
  const buildings = Object.fromEntries(BUILDINGS.map(b => [b.key, { total: 0, done: 0 }]));
  for (let b = 0; b < g.e.buildingHigh(); b++) if (v.balive[b] && v.bown[b] === p) {
    const count = buildings[BUILDINGS[v.btype[b]].key];
    count.total++;
    if (v.bprog[b] >= 1) count.done++;
  }
  return {
    orders: [...P.manualOrders].map(([slot, order]) => ({ ...order, count: counts.get(slot) || 0 })).filter(order => order.count).concat(g.revision>=7?[...(P.ai.scouts?.values()||[])].filter(s=>s.target).map(s=>({group:"seleccion",action:"explorar",x:s.target.x,y:s.target.y,count:1})):[]),
    buildings,
    buildCosts: BUILDINGS.map((_, t) => g.bldCost(p, t)),
    training: Object.fromEntries(BUILDINGS.filter((_,t) => g.availableBuilding(t)).map(b => [b.key, trainingTypes(g, p, b.key).map(t => ({ t, cost: g.unitCost(p, t) }))])),
  };
}
