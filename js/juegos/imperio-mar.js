// Pesca, flota y desembarcos deterministas. Los barcos usan rutas de agua separadas
// de las terrestres. El transporte mantiene a sus pasajeros vivos dentro del motor.
import { BT, BUILDINGS, UF, UNITS, UT } from "./imperio-datos.js";
import { budgetAllows, budgetCharge } from "./imperio-macro.js";

import { automaticBuildAllowed, macroCanSpend, productionCounts, trainPlanned } from "./imperio-plan.js";

const dist = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
const PASS = new Set([0, 7, 8]);
const WATER = new Set([1, 9]);
const EMBARKED = 14;
const EXPEDITION_SLOT = 8;
const NAV_EXP = 10, NAV_FISH = 11, NAV_PORT = 12, NAV_WAR = 13;
const cost = (g, p, type) => g.unitCost(p, type);

function coast(g) {
  if (g.coasts) return g.coasts;
  const v = g.views();
  const out = [];
  for (let y = 2; y < g.H - 2; y++) for (let x = 2; x < g.W - 2; x++) {
    if (!PASS.has(v.terr[y * g.W + x])) continue;
    for (const [dx,dy] of (g.hex?g.neighbours:[[1,0],[-1,0],[0,1],[0,-1]])) {
      const wx = x + dx, wy = y + dy;
      if (WATER.has(v.terr[wy * g.W + wx])) out.push({ x, y, wx, wy });
    }
  }
  g.coasts = out;
  return out;
}

function nearestCoast(g, x, y, predicate = () => true) {
  let best = null, distance = Infinity;
  for (const pt of coast(g)) {
    const d = dist(x, y, pt.x, pt.y);
    if (d >= distance || !g.e.isPassable(pt.x, pt.y) || !predicate(pt)) continue;
    distance = d; best = pt;
  }
  return best;
}

function portCoast(g, b) {
  if (!g.views().balive[b]) return null;
  const [x,y] = g.bcenter(b);
  return nearestCoast(g, x, y, pt => dist(x,y,pt.x,pt.y) <= 25);
}

export function choosePort(g, p, scan, planned = false) {
  const tc = g.mainTC(p);
  if (tc < 0 || !automaticBuildAllowed(g, p, "muelle") || !planned && (scan.vills.length < 6 || g.P[p].dec.city === "manual")) return false;
  const ai = g.P[p].ai;
  if (g.tick < (ai.portRetry || 0)) return;
  const [x,y] = g.bcenter(tc), buildCost = g.bldCost(p, BT.muelle);
  const P = g.P[p], category = P.dec.strategy && !ai.expedition ? (P.dec.budget?.eco > 0 ? "eco" : "army") : null;
  if (category && !budgetAllows(g,p,category,buildCost)) return false;
  if (!macroCanSpend(g, p, buildCost) || g.res(p)[1] < buildCost[1] + (planned ? 0 : 35)) return false;
  const field = g.e.dropFieldSlot(p, 0);
  const sites = coast(g).filter(pt => dist(x,y,pt.x,pt.y) < 40 ** 2 && g.e.fieldDist(field, pt.x, pt.y) < 65535);
  sites.sort((a,b) => dist(x,y,a.x,a.y) - dist(x,y,b.x,b.y));
  for (const pt of sites.slice(0, 100)) for (const [dx,dy] of [[0,0],[-1,0],[0,-1],[-1,-1]]) {
    const bx = pt.x + dx, by = pt.y + dy;
    if (!g.e.canPlace(BT.muelle, p, bx, by, 0)) continue;
    if (g.place(p, "muelle", bx, by) >= 0) { g.pay(p, buildCost); if(category)budgetCharge(g,p,category,buildCost); return true; }
  }
  ai.portRetry = g.tick + 80;
}

function fishing(g, p, scan, port) {
  const P = g.P[p], ai = P.ai, v = g.views(), e = g.e;
  const boats = scan.fleet.filter(u => v.utype[u] === UT.pesquero && !P.manual.has(u));
  if (!boats.length) return;
  const berth = portCoast(g, port);
  if (!berth) return;
  if (ai.fishingPort !== port || !ai.fishShore) {
    ai.fishingPort = port; ai.fishShore = berth; ai.fishRetry=0;
    e.setNavalPoint(p, NAV_PORT, berth.wx, berth.wy, 2);
    ai.fishTile = null;
  }
  if ((ai.fishTile == null || v.terr[ai.fishTile] !== 9) && g.tick >= (ai.fishRetry || 0)) {
    let best = -1, bestD = 65535;
    const field = e.navalSlot(p, NAV_PORT);
    for (let i = 0; i < g.N; i++) {
      if (v.terr[i] !== 9) continue;
      const d = e.fieldDist(field, i % g.W, i / g.W | 0);
      if (d < bestD) { best = i; bestD = d; }
    }
    ai.fishTile = best;
    if (best >= 0) e.setNavalPoint(p, NAV_FISH, best % g.W, best / g.W | 0, 1);
    else ai.fishRetry=g.tick+300;
  }
  const tile = ai.fishTile, fx = tile >= 0 ? tile % g.W + .5 : 0, fy = tile >= 0 ? (tile / g.W | 0) + .5 : 0;
  for (const u of boats) {
    const x = v.ux[u], y = v.uy[u];
    const returning = v.ucarry[u] >= UNITS[UT.pesquero].carry - .01 || tile < 0 || v.ufield[u] === e.navalSlot(p, NAV_PORT) && v.ucarry[u] > 0;
    if (returning) {
      if (dist(x,y,berth.wx,berth.wy) <= 9) {
        const amount = v.ucarry[u];
        g.give(p, [amount,0,0,0]); v.pstat[p * 8 + 4] += Math.floor(amount); v.ucarry[u] = 0;
        if (tile >= 0) e.orderMove(u, e.navalSlot(p, NAV_FISH));
        else e.orderGuard(u,x,y);
      } else if (v.ufield[u] !== e.navalSlot(p, NAV_PORT) || v.ustate[u] !== 13) e.orderMove(u, e.navalSlot(p,NAV_PORT));
    } else if (dist(x,y,fx,fy) <= 5) {
      if (v.ustate[u] !== 15 || v.utask[u] !== tile) e.orderFish(u,tile);
    } else if (v.ufield[u] !== e.navalSlot(p,NAV_FISH) || v.ustate[u] !== 13) e.orderMove(u,e.navalSlot(p,NAV_FISH));
  }
}

function trainFleet(g,p,scan,ports) {
  const P = g.P[p], v = g.views();
  const counts = {};
  const goal = P.dec.plan?.goals?.sea;
  const military = !P.dec.strategy || P.dec.budget?.army > 0;
  const landOnly = P.dec.strategy && P.dec.budget?.eco === 0 && goal == null;
  for (const u of scan.fleet) counts[v.utype[u]] = (counts[v.utype[u]] || 0) + 1;
  for (const b of ports) for (const it of g.bq[b] || []) if (it.kind === "unit") counts[it.key] = (counts[it.key] || 0) + 1;
  for (const b of ports) {
    if (g.busy(b) || g.pop(p) + g.queuedPop(p) >= g.popCap(p)) continue;
    if (goal != null && P.ai.expedition && P.age >= 1 && !counts[UT.transporte]) {
      if (g.trainUnit(p, b, UT.transporte)) counts[UT.transporte] = 1;
      continue;
    }
    if (goal != null && Object.values(counts).reduce((a,b)=>a+b,0) >= goal) continue;
    let type = -1, category = "army";
    if (P.age >= 1 && (P.ai.expedition || military && g.settings.mapType === "migraciones") && !counts[UT.transporte]) type = UT.transporte;
    else if ((counts[UT.pesquero] || 0) < Math.min(P.age === 0 ? 2 : 4, Math.max(1, Math.floor(scan.vills.length / 7))) && g.res(p)[1] >= (P.age === 0 ? 170 : 100)) { type = UT.pesquero; category = "eco"; }
    else if (military && !landOnly && P.age >= 1 && (P.dec.posture !== "crecer" || g.settings.mapType === "migraciones") && scan.fleet.length < 6 + P.age * 3) type = P.age === 3 && (counts[UT.bombardero] || 0) < 2 ? UT.bombardero : g.lineUnit(p,"galera");
    if (type < 0 && goal != null && P.dec.navy !== false) {
      type = P.age === 0 ? UT.pesquero : g.lineUnit(p,"galera");
      if (type === UT.pesquero) category = "eco";
    }
    if (type < 0) continue;
    const price = cost(g,p,type);
    if (type !== UT.transporte && (P.ai.colony || P.ai.expedition?.colonize) && g.res(p)[1] < g.bldCost(p,BT.centro)[1] + price[1]) continue;
    if (macroCanSpend(g, p, price) && budgetAllows(g,p,category,price) && g.trainUnit(p,b,type)) {
      budgetCharge(g,p,category,price); counts[type] = (counts[type] || 0) + 1;
    }
  }
}

function warFleet(g,p,scan) {
  const P = g.P[p], ai = P.ai, v = g.views(), e = g.e;
  if (ai.warAt != null && g.tick - ai.warAt < 100) return;
  const fleet = scan.fleet.filter(u => !P.manual.has(u) && !(UNITS[v.utype[u]].flags & (UF.FISH | UF.TRANSPORT)));
  if (!fleet.length) return;
  ai.warAt = g.tick;
  const enemy = g.P.find(Q => !Q.defeated && g.enemies(p,Q.id));
  const seen=g.hex?[...(ai.intel?.memory?.values()||[])].sort((a,b)=>b.seen-a.seen)[0]:enemy?{x:enemy.startX,y:enemy.startY}:null;
  const target=P.dec.target||(P.dec.posture==="atacar"&&seen?seen:{x:P.startX,y:P.startY});
  const at = nearestCoast(g,target.x,target.y);
  if (!at) return;
  const field = e.setNavalPoint(p,NAV_WAR,at.wx,at.wy,3);
  for (const u of fleet) if (e.fieldDist(field, ...g.tileAt(v.ux[u],v.uy[u])) < 65535) e.orderAttackMove(u,field);
}

export function startExpedition(g, p, cmd) {
  const P = g.P[p], v = g.views();
  if (!g.expanded || !g.naval || !Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return;
  if (P.ai.expedition) {
    g.alert(p, "info", "An expedition is already underway.");
    return;
  }
  const [q,r]=g.tileAt(cmd.x,cmd.y);
  const x=Math.min(g.W-2,Math.max(1,q)),y=Math.min(g.H-2,Math.max(1,r));
  const destination = nearestCoast(g, x, y);
  if (!destination) return;

  const selected = Array.isArray(cmd.ids) && cmd.group === "seleccion" ? new Set(cmd.ids) : null;
  const troops = [], villagers = [];
  for (let u = 0, high = g.e.unitHigh(); u < high; u++) {
    if (v.uown[u] !== p || UNITS[v.utype[u]].flags & UF.NAVAL || v.ustate[u] === EMBARKED || v.ustate[u] === 9) continue;
    const def = UNITS[v.utype[u]];
    if (v.utype[u] === UT.aldeano) villagers.push(u);
    else if (selected ? selected.has(u) : !cmd.group || cmd.group === "todos" || def.cat === cmd.group) troops.push(u);
  }
  if (!cmd.colonize) {
    // Reservar los transportes para las tropas que realmente necesitan cruzar.
    const destinationField = g.e.setOrderPoint(p, EXPEDITION_SLOT, destination.x, destination.y, 2);
    for (let i = troops.length - 1; i >= 0; i--) {
      const u = troops[i];
      if (g.e.fieldDist(destinationField, ...g.tileAt(v.ux[u],v.uy[u])) < 65535) troops.splice(i, 1);
    }
    if (P.kind === "ai") {
      troops.sort((a, b) => dist(v.ux[a], v.uy[a], P.startX, P.startY) - dist(v.ux[b], v.uy[b], P.startX, P.startY) || a - b);
    }
  }
  const first = cmd.colonize ? villagers[0] ?? troops[0] : troops[0];
  if (first == null) {
    g.alert(p, "info", "The expedition needs troops or settlers.");
    return;
  }
  const source = nearestCoast(g, v.ux[first], v.uy[first]);
  if (!source || dist(source.x, source.y, destination.x, destination.y) < 36) {
    g.alert(p, "info", "Choose a distant coast for landing.");
    return;
  }
  const field = g.e.setNavalPoint(p, NAV_EXP, destination.wx, destination.wy, 1);
  if (g.e.fieldDist(field, source.wx, source.wy) >= 65535) {
    g.alert(p, "info", "The selected coasts are not connected by sea.");
    return;
  }
  const landField = g.e.setOrderPoint(p, EXPEDITION_SLOT, source.x, source.y, 2);
  const eligible = u => g.e.fieldDist(landField, ...g.tileAt(v.ux[u],v.uy[u])) < 65535;
  const byDistance = (a, b) => dist(v.ux[a], v.uy[a], source.x, source.y) - dist(v.ux[b], v.uy[b], source.x, source.y) || a - b;
  const colonists = cmd.colonize ? villagers.filter(eligible).sort(byDistance).slice(0, 2) : [];
  const party = [...colonists, ...troops.filter(eligible).sort(byDistance).slice(0, 12 - colonists.length)];
  if (!party.length) {
    g.alert(p, "info", "Troops cannot reach the embarkation coast.");
    return;
  }
  P.ai.expedition = { source, destination, x, y, party, colonize: Boolean(cmd.colonize), phase: "preparando", at: g.tick, ship: null };
  g.alert(p, "info", "Expedition ordered · assembling ship and troops.", -1, source.x, source.y);
}

function settle(g, p, x, y) {
  const price = g.bldCost(p, BT.centro);
  if (!g.canPay(p, price)) return false;
  for (let r = 0; r < 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const bx = x + dx - 2, by = y + dy - 2;
    if (!g.e.canPlace(BT.centro, p, bx, by, 0)) continue;
    if (g.place(p, "centro", bx, by) >= 0) {
      g.pay(p, price);
      return true;
    }
  }
  return false;
}

export function cancelExpedition(g, p) {
  const P = g.P[p], ex = P.ai.expedition, v = g.views(), e = g.e;
  if (!ex) return;
  const loaded = ex.ship != null && ex.party.some(u => v.uown[u] === p && v.ustate[u] === EMBARKED && v.utask[u] === ex.ship);
  if (loaded && v.uown[ex.ship] === p && dist(v.ux[ex.ship], v.uy[ex.ship], ex.source.x, ex.source.y) > 20) {
    ex.phase = "regresando";
    ex.at = g.tick;
    e.orderMove(ex.ship, e.setNavalPoint(p, NAV_EXP, ex.source.wx, ex.source.wy, 1));
    return;
  }
  if (ex.ship != null && v.uown[ex.ship] === p) {
    e.disembark(ex.ship, ex.source.x, ex.source.y);
    P.manual.delete(ex.ship);
    e.orderGuard(ex.ship, v.ux[ex.ship], v.uy[ex.ship]);
  }
  for (const u of ex.party) {
    if (P.manual.get(u) !== EXPEDITION_SLOT) continue;
    P.manual.delete(u);
    if (v.uown[u] !== p || v.ustate[u] === EMBARKED) continue;
    if (v.utype[u] === UT.aldeano) e.orderIdle(u);
    else e.orderGuard(u, v.ux[u], v.uy[u]);
  }
  P.ai.expedition = null;
  g.alert(p, "info", "Expedition canceled.");
}

function expeditionThink(g, p, scan) {
  const P = g.P[p], ai = P.ai, ex = ai.expedition, v = g.views(), e = g.e;
  if (!ex) return;
  const valid = u => v.uown[u] === p;
  const ship = ex.ship;
  if (ship != null && (!valid(ship) || v.utype[ship] !== UT.transporte || ex.lost)) {
    for (const u of ex.party) if (P.manual.get(u) === EXPEDITION_SLOT) P.manual.delete(u);
    ai.expedition = null;
    g.alert(p, "info", "The expedition ship was lost.");
    return;
  }
  if (ex.phase === "regresando") {
    if (dist(v.ux[ship], v.uy[ship], ex.source.x, ex.source.y) <= 20) cancelExpedition(g, p);
    else if (g.tick - ex.at > 600 && v.ustate[ship] !== 13) {
      e.orderMove(ship, e.setNavalPoint(p, NAV_EXP, ex.source.wx, ex.source.wy, 1));
      ex.at = g.tick;
    }
    return;
  }
  if (ex.phase === "preparando") {
    const available = scan.fleet.find(u => v.utype[u] === UT.transporte && !P.manual.has(u));
    if (available == null) return;
    ex.ship = available;
    ex.phase = "embarcando";
    ex.at = g.tick;
    P.manual.set(available, 100 + NAV_EXP);
    e.orderMove(available, e.setNavalPoint(p, NAV_EXP, ex.source.wx, ex.source.wy, 1));
    const field = e.setOrderPoint(p, EXPEDITION_SLOT, ex.source.x, ex.source.y, 2);
    for (const u of ex.party) if (valid(u)) {
      P.manual.set(u, EXPEDITION_SLOT);
      ai.attackers?.delete(u);
      e.orderMove(u, field);
    }
    return;
  }
  if (ex.phase === "embarcando") {
    for (const u of ex.party) {
      if (valid(u) && v.ustate[u] !== EMBARKED && P.manual.get(u) === EXPEDITION_SLOT) e.embark(u, ship);
    }
    const aboard = ex.party.filter(u => valid(u) && v.ustate[u] === EMBARKED && v.utask[u] === ship);
    if (aboard.length === ex.party.length || g.tick - ex.at > 650) {
      for (const u of ex.party) {
        if (aboard.includes(u) || P.manual.get(u) !== EXPEDITION_SLOT) continue;
        P.manual.delete(u);
        if (v.utype[u] === UT.aldeano && valid(u)) e.orderIdle(u);
      }
      if (!aboard.length) {
        P.manual.delete(ship);
        ai.expedition = null;
        g.alert(p, "info", "The group could not board the transport.");
        return;
      }
      ex.party = aboard;
      ex.phase = "navegando";
      ex.at = g.tick;
      e.orderMove(ship, e.setNavalPoint(p, NAV_EXP, ex.destination.wx, ex.destination.wy, 1));
    }
    return;
  }
  if (ex.phase === "navegando") {
    if (dist(v.ux[ship], v.uy[ship], ex.destination.x, ex.destination.y) > 20) {
      if (g.tick - ex.at > 600 && v.ustate[ship] !== 13) {
        e.orderMove(ship, e.setNavalPoint(p, NAV_EXP, ex.destination.wx, ex.destination.wy, 1));
        ex.at = g.tick;
      }
      return;
    }
    const n = e.disembark(ship, ex.destination.x, ex.destination.y);
    if (!n) return;
    const soldiers = ex.party.filter(u => valid(u) && v.utype[u] !== UT.aldeano && v.ustate[u] !== EMBARKED);
    const colonists = ex.party.filter(u => valid(u) && v.utype[u] === UT.aldeano && v.ustate[u] !== EMBARKED);
    for (const u of ex.party) if (P.manual.get(u) === EXPEDITION_SLOT) P.manual.delete(u);
    const field = e.setOrderPoint(p, 7, ex.x, ex.y, 3);
    for (const u of soldiers) {
      P.manual.set(u, 7);
      e.orderAttackMove(u, field);
    }
    if (P.kind !== "ai" && soldiers.length) P.manualOrders.set(7, { group: "seleccion", action: "avanzar", x: ex.x, y: ex.y });
    if (ex.colonize && colonists.length) {
      if (!settle(g, p, ex.x, ex.y)) ai.colony = { x: ex.destination.x, y: ex.destination.y, colonists };
      ai.migrated = true;
    }
    if (P.kind === "ai" && soldiers.length) {
      const attack = e.setOrderPoint(p, 0, ex.x, ex.y, 3);
      ai.attackers ??= new Set();
      for (const u of soldiers) {
        P.manual.delete(u);
        ai.attackers.add(u);
        e.orderAttackMove(u, attack);
      }
      ai.attacking = true;
      ai.launchSize = soldiers.length;
    }
    P.manual.delete(ship);
    ai.expedition = null;
    g.alert(p, "info", `Landing complete · ${n} units.`, -1, ex.destination.x, ex.destination.y);
  }
}

export function navalThink(g, p, scan) {
  if (!g.expanded || !g.naval) return;
  const P = g.P[p], ai = P.ai;
  if (ai.colony) {
    if (!ai.colony.colonists.some(u => g.views().uown[u] === p)) {
      ai.colony = null;
      ai.migrated = false;
    } else if (settle(g, p, ai.colony.x, ai.colony.y)) ai.colony = null;
  }
  const coastalOrders = !P.dec.strategy || P.dec.budget?.eco > 0 || P.dec.plan?.mix?.sea || P.dec.plan?.goals?.sea > 0 || g.settings.mapType === "migraciones";
  if (P.dec.navy !== false && coastalOrders || ai.expedition) {
    const ports = scan.done.get("muelle") || [];
    if (!scan.count("muelle")) choosePort(g, p, scan);
    if (ports.length) {
      if (P.dec.navy !== false) {
        fishing(g, p, scan, ports[0]);
        warFleet(g, p, scan);
      }
      if (P.dec.plan?.mix?.sea) {
        // Una expedición explícita puede pedir un transporte adicional.
        const counts = productionCounts(g, p);
        if (ai.expedition && P.age >= 1 && !counts.live[UT.transporte] && !counts.queued[UT.transporte] && g.pop(p) + g.queuedPop(p) < g.popCap(p)) {
          const b = ports.find(b => !g.busy(b));
          if (b != null) g.trainUnit(p, b, UT.transporte);
        }
        if (P.dec.navy !== false) trainPlanned(g, p, "sea", scan, (b, t) => {
          const price = cost(g, p, t), category = t === UT.pesquero ? "eco" : "army";
          if (!macroCanSpend(g, p, price) || !budgetAllows(g, p, category, price) || !g.trainUnit(p, b, t)) return false;
          budgetCharge(g, p, category, price);
          return true;
        });
      } else trainFleet(g, p, scan, ports);
    }
  }
  if (P.kind === "ai" && g.settings.mapType === "migraciones" && !ai.expedition && P.age >= 1 &&
      scan.mil.length >= 5 && scan.fleet.some(u => g.views().utype[u] === UT.transporte) && g.tick >= (ai.nextExpedition || 0)) {
    ai.nextExpedition = g.tick + 100;
    const enemy = g.P.find(Q => !Q.defeated && g.enemies(p, Q.id));
    if (!ai.migrated) startExpedition(g, p, { x: g.W / 2, y: g.H / 2, group: "todos", colonize: true });
    else if (P.dec.posture === "atacar") {
      if(g.hex){
        const remembered=[...(ai.intel?.memory?.values()||[])].sort((a,b)=>b.seen-a.seen)[0];
        if(remembered)startExpedition(g,p,{x:remembered.x,y:remembered.y,group:"todos"});
        else {
          const unknown=coast(g).find(pt=>!ai.intel?.explored?.[pt.y*g.W+pt.x]&&dist(pt.x,pt.y,P.startX,P.startY)>24**2);
          if(unknown)startExpedition(g,p,{x:unknown.x,y:unknown.y,group:"todos"});
        }
      }else if(enemy)startExpedition(g,p,{x:enemy.startX,y:enemy.startY,group:"todos"});
    }
  }
  expeditionThink(g, p, scan);
}
