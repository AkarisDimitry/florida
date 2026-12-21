// Objetivos macro reproducibles. Los porcentajes identifican líneas de unidades,
// así que una mejora tecnológica conserva su cupo y cambia el tipo producido.
import { AGES, BUILDINGS, BT, CIV, UF, UNITS, UT } from "./imperio-datos.js";

export const MIX_PRESETS = {
  mixto: { espada: 25, lanza: 15, arco: 30, ligera: 20, ariete: 10 },
  infanteria: { espada: 65, lanza: 25, arco: 10 },
  arqueros: { arco: 65, hostig: 20, lanza: 15 },
  caballeria: { ligera: 35, pesada: 50, camello: 15 },
  asedio: { ariete: 25, mangonel: 25, escorpion: 15, espada: 35 },
  marina: { pesquero: 40, galera: 50, transporte: 10 },
};
const family = type => UNITS[type].line || UNITS[type].key;
const integer = (value, max) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));
const sum = values => values.reduce((a, b) => a + b, 0);

export function productionLines(g, p, domain) {
  const P = g.P[p], lines = new Map();
  for (const unit of UNITS) {
    const type = UT[unit.key], sea = Boolean(unit.flags & UF.NAVAL);
    if (type === UT.aldeano || sea !== (domain === "sea") || !g.availableUnit(type)) continue;
    if (unit.line === "unica" && unit.key !== CIV[P.civ].unique) continue;
    const key = family(type);
    if (lines.has(key)) continue;
    const current = key === "unica" ? g.uniqueUnit(p) : unit.line ? g.lineUnit(p, key) : type;
    const unlocked = current >= 0 && UNITS[current].age <= P.age;
    lines.set(key, { key, type: unlocked ? current : type, unlocked, bld: unit.bld, age: unit.age });
  }
  return [...lines.values()];
}

// Reparto por restos mayores: el total siempre coincide con el solicitado,
// incluso si el objetivo es pequeño o los porcentajes tienen decimales.
export function apportion(weights, total) {
  const entries = Object.entries(weights), weight = sum(entries.map(([, n]) => n));
  const result = Object.fromEntries(entries.map(([key]) => [key, 0]));
  if (!weight) return result;
  const parts = entries.map(([key, n], i) => ({ key, i, exact: n * total / weight }));
  for (const { key, exact } of parts) result[key] = Math.floor(exact);
  parts.sort((a, b) => (b.exact % 1) - (a.exact % 1) || a.i - b.i);
  const left = total - sum(Object.values(result));
  for (const { key } of parts.slice(0, left)) result[key]++;
  return result;
}

function adjustShare(previous, key, value, fallback) {
  const others = Object.fromEntries(Object.entries(previous).filter(([k]) => k !== key));
  if (!sum(Object.values(others)) && fallback) others[fallback] = 1;
  return { ...apportion(others, 100 - value), [key]: value };
}

function defaultWeights(lines, domain) {
  return apportion(Object.fromEntries(lines.map(l => [l.key, (domain === "sea" ? MIX_PRESETS.marina : MIX_PRESETS.mixto)[l.key] || 0])), 100);
}

export function macroCommand(g, p, cmd) {
  if (!g.expanded) return;
  const d = g.P[p].dec;
  const plan = d.plan ??= {};
  if (g.revision>=7) g.P[p].ai.forecastAt=-Infinity;
  if (cmd.t === "macro_mix") {
    if (!["land", "sea"].includes(cmd.domain) || cmd.domain === "sea" && !g.naval) return;
    const lines = productionLines(g, p, cmd.domain), mixes = plan.mix ??= {};
    if (cmd.auto) { delete mixes[cmd.domain]; return; }
    if (Object.hasOwn(MIX_PRESETS, cmd.preset)) {
      const weights = Object.fromEntries(lines.map(l => [l.key, MIX_PRESETS[cmd.preset][l.key] || 0]));
      if (sum(Object.values(weights))) mixes[cmd.domain] = apportion(weights, 100);
      return;
    }
    const previous = mixes[cmd.domain] || defaultWeights(lines, cmd.domain);
    if (!lines.some(l => l.key === cmd.line)) { if (cmd.enable) mixes[cmd.domain] = previous; return; }
    const fallback = lines.find(l => l.key !== cmd.line && l.unlocked) || lines.find(l => l.key !== cmd.line);
    mixes[cmd.domain] = adjustShare(previous, cmd.line, integer(cmd.n, 100), fallback?.key);
  } else if (cmd.t === "macro_workers") {
    if (!["f", "w", "g", "s"].includes(cmd.key)) return;
    d.eco = adjustShare(d.eco, cmd.key, integer(cmd.n, 100), cmd.key === "f" ? "w" : "f");
    plan.workers = true;
  } else if (cmd.t === "macro_goal") {
    if (!["vill", "land", "sea"].includes(cmd.domain) || cmd.domain === "sea" && !g.naval) return;
    const goals = plan.goals ??= {};
    if (cmd.n == null) delete goals[cmd.domain];
    else goals[cmd.domain] = integer(cmd.n, g.settings.popLimit + g.P[p].popBonus);
  } else if (cmd.t === "macro_build") {
    if (!Object.hasOwn(BT, cmd.key) || !g.availableBuilding(BT[cmd.key])) return;
    const targets = plan.build ??= {};
    if (g.P[p].ai.planBuildRetry) delete g.P[p].ai.planBuildRetry[cmd.key];
    if (cmd.delta === 1 || cmd.delta === -1) targets[cmd.key] = integer((targets[cmd.key] ?? g.buildingsOf(p, cmd.key).length) + cmd.delta, g.MAXB);
    else if (cmd.n == null) delete targets[cmd.key];
    else targets[cmd.key] = integer(cmd.n, g.MAXB);
    if (!targets[cmd.key] && plan.firstBuild === cmd.key) plan.firstBuild = null;
  } else if (cmd.t === "macro_build_priority") {
    if (Object.hasOwn(BT, cmd.key) && g.availableBuilding(BT[cmd.key]) && !BUILDINGS[BT[cmd.key]].wall && plan.build?.[cmd.key] > 0) plan.firstBuild = plan.firstBuild === cmd.key ? null : cmd.key;
  } else if (cmd.t === "macro_reserve") {
    if (!Number.isInteger(cmd.r) || cmd.r < 0 || cmd.r > 3) return;
    const reserves = plan.reserves ??= [0, 0, 0, 0];
    reserves[cmd.r] = integer(cmd.n, 1000000);
  } else if (cmd.t === "macro_priority") {
    if (["eco", "build", "army", "tech"].includes(cmd.v)) plan.priority = cmd.v;
  } else if (cmd.t === "macro_research") plan.research = Boolean(cmd.v);
}

export function automaticBuildAllowed(g, p, key) {
  const target = g.P[p].dec.plan?.build?.[key];
  return target == null || g.buildingsOf(p, key).length < target;
}

export function macroCanSpend(g, p, cost) {
  const reserves = g.P[p].dec.plan?.reserves;
  return !reserves || cost.every((n, i) => !n || g.views().pres[p * 4 + i] + 1e-6 >= n + reserves[i]);
}

export function productionCounts(g, p) {
  const v = g.views(), live = Array(UNITS.length).fill(0), queued = live.slice();
  for (let u = 0; u < g.e.unitHigh(); u++) if (v.uown[u] === p) live[v.utype[u]]++;
  for (let b = 0; b < g.bq.length; b++) if (v.balive[b] && v.bown[b] === p) {
    for (const item of g.bq[b] || []) if (item.kind === "unit") queued[item.key]++;
  }
  return { live, queued };
}

function familyCounts(counts, domain) {
  const result = {};
  for (let type = 1; type < UNITS.length; type++) {
    if (Boolean(UNITS[type].flags & UF.NAVAL) !== (domain === "sea")) continue;
    const key = family(type), row = result[key] ??= { live: 0, queued: 0 };
    row.live += counts.live[type]; row.queued += counts.queued[type];
  }
  return result;
}

export function villagerGoal(g, p) {
  const P = g.P[p], limit = g.settings.popLimit + P.popBonus;
  return Math.min(P.dec.plan?.goals?.vill ?? Math.min(P.dec.vill, Math.floor(limit * .75)), limit);
}

export function landGoal(g, p, vills) {
  const P = g.P[p], posture = P.dec.posture;
  let automatic = posture === "atacar" ? 9999 : posture === "defender" ? Math.max(8 + Math.floor(vills * .8), g.modern ? (P.ai.threat?.n || 0) + 5 : 0) : P.age === 0 ? P.ai.threat ? 4 : 0 : 6 + Math.floor(vills / 2.5);
  if(g.revision>=7&&P.age>0&&P.dec.strategy){
    const stage=P.age>=3?"final":P.age>=2?"follow":"opening";
    const share=P.dec.strategy[stage]?.share||0;
    const workers=P.dec.plan?.autoVillagers===false?vills:villagerGoal(g,p);
    const capacity=Math.max(0,g.settings.popLimit+P.popBonus-workers);
    automatic=Math.max(automatic,Math.ceil(capacity*share/100));
  }
  const forgiving = g.hex && P.kind === "ai" && P.level === "facil" ? 3 + P.age : 9999;
  return P.dec.plan?.goals?.land??(P.dec.plan?.strategyLandOff?0:Math.min(automatic,forgiving));
}

function goalFor(g, p, domain, vills) {
  const P = g.P[p], limit = g.settings.popLimit + P.popBonus, goals = P.dec.plan?.goals;
  const auto = domain === "land" ? landGoal(g, p, vills) : 6 + P.age * 3;
  const workers = g.revision>=7&&P.dec.plan?.autoVillagers===false?vills:villagerGoal(g,p);
  return Math.min(goals?.[domain] ?? Math.min(auto, Math.max(0, limit - workers - (domain === "land" ? goals?.sea || 0 : goals?.land || 0))), limit);
}

// Los cupos usan el tamaño final deseado. Una línea bloqueada conserva su sitio;
// las bajas, las unidades embarcadas, las mejoras y todas las colas se contabilizan.
export function trainPlanned(g, p, domain, scan, train) {
  const mix = g.P[p].dec.plan?.mix?.[domain];
  if (!mix) return false;
  const counts = productionCounts(g, p), rows = familyCounts(counts, domain);
  const goal = goalFor(g, p, domain, counts.live[UT.aldeano]);
  const quotas = apportion(mix, goal);
  let total = sum(Object.values(rows).map(r => r.live + r.queued));
  let room = g.popCap(p) - g.pop(p) - g.queuedPop(p);
  const lines = productionLines(g, p, domain).filter(l => l.unlocked && mix[l.key] > 0 && scan.done.get(l.bld)?.length);
  const activeWeights = Object.fromEntries(lines.map(l => [l.key, mix[l.key]]));
  let activeTotal = sum(lines.map(l => rows[l.key].live + rows[l.key].queued));
  for (const [key, buildings] of scan.done) {
    const options = lines.filter(l => l.bld === key);
    if (!options.length) continue;
    for (const b of buildings) {
      if (total >= goal || room <= 0) return true;
      if (g.busy(b)) continue;
      const next = apportion(activeWeights, activeTotal + 2);
      options.sort((a, b) => (rows[a.key].live + rows[a.key].queued) / mix[a.key] - (rows[b.key].live + rows[b.key].queued) / mix[b.key]);
      for (const line of options) {
        const row = rows[line.key];
        const slack = g.revision>=7?Math.max(1,Math.floor(activeTotal*.07)):0;
        if (row.live + row.queued >= Math.min(quotas[line.key], next[line.key]+slack)) continue;
        if (train(b, line.type)) { row.queued++; total++; activeTotal++; room--; break; }
      }
    }
  }
  return true;
}

export function planSummary(g, p) {
  if (!g.expanded) return null;
  const P = g.P[p], plan = P.dec.plan || {}, counts = productionCounts(g, p);
  const villagers = { live: counts.live[UT.aldeano], queued: counts.queued[UT.aldeano], goal: villagerGoal(g, p), exact: plan.goals?.vill ?? null };
  const summary = { villagers, land: null, sea: null, limit: g.settings.popLimit + P.popBonus, ...(g.revision>=7?{forecast:P.ai.productionForecast??null,scouting:P.ai.scouts?.size??0,saving:P.ai.techSaving??null}:{}) };
  for (const domain of g.naval ? ["land", "sea"] : ["land"]) {
    const lines = productionLines(g, p, domain), rows = familyCounts(counts, domain), mix = plan.mix?.[domain];
    const goal = goalFor(g, p, domain, villagers.live), weights = mix || defaultWeights(lines, domain), quotas = apportion(weights, goal);
    summary[domain] = { exact: Boolean(mix), target: plan.goals?.[domain] ?? null, goal, live: sum(Object.values(rows).map(r => r.live)), queued: sum(Object.values(rows).map(r => r.queued)), lines: lines.map(l => ({ ...l, ...rows[l.key], pct: weights[l.key] || 0, quota: quotas[l.key] || 0, cost: g.unitCost(p, l.type), status: !l.unlocked ? `${AGES[l.age].short} Age` : g.has(p, l.bld) ? "Ready" : plan.build?.[l.bld] === 0 ? "Building target is zero" : `Needs ${BUILDINGS[BT[l.bld]].name.toLowerCase()}` })) };
  }
  return summary;
}
