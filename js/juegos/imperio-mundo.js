// Mundo de «Imperio»: envuelve el motor WebAssembly y aplica las reglas de alto nivel. Es determinista: con la misma
// configuración, la misma semilla y las mismas órdenes en los mismos pasos, da la misma partida en cualquier dispositivo
// (por eso la usan igual el modo en solitario, el cooperativo y el VS en línea). Sin Math.random, sin relojes, sin
// funciones trigonométricas: solo enteros, operaciones básicas y el generador propio.
import {
  AGES, BUILDINGS, BT, BFL, C, CARD, CARDS, CARD_EVERY, CIV, DEFAULT_DECISIONS, GATHER, LEVELS, PLAYER_COLORS, TECH, TECHS,
  TILE_RES, UF, UNITS, UT,
} from "./imperio-datos.js";
import { think, decide, onSpawn } from "./imperio-ia.js";

export const TICK_SECONDS = 0.1;
export const TICKS_PER_SECOND = 10;
export const TERRAIN = { GRASS: 0, WATER: 1, WOOD: 2, GOLD: 3, STONE: 4, BERRY: 5, HERD: 6, SAND: 7, SHORE: 8 };
export const STATES = { IDLE: 0, GORES: 1, GATHER: 2, RETURN: 3, GOBUILD: 4, BUILD: 5, GOFARM: 6, FARM: 7, FLEE: 8, GARRISON: 9, AMOVE: 10, GUARD: 11, ATTACK: 12, MOVE: 13 };
export const EV = { SHOT: 1, DEATH: 2, BDEAD: 3, BDONE: 4, TILE: 5, HURT: 6, FARM: 7, STUCK: 8, SPLASH: 9, MELEE: 10 };

const SK = { hp: 0, speed: 1, atkM: 2, atkP: 3, armM: 4, armP: 5, range: 6, minr: 7, reload: 8, los: 9, acc: 10, area: 11, rad: 12,
  "bonus.inf": 13, "bonus.arch": 14, "bonus.cav": 15, "bonus.siege": 16, "bonus.spear": 17, "bonus.build": 18, "bonus.vill": 19,
  cls: 20, flags: 21, regen: 22, bldMul: 23, dmgMul: 24, carry: 25 };
const BK = { hp: 0, armM: 1, armP: 2, atk: 3, range: 4, reload: 5, los: 6, size: 7, flags: 8, arrows: 9, build: 10, garr: 11, food: 12, bonusP: 13 };

// Generador determinista (mulberry32).
export function rng32(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function baseUnitStats(d) {
  const bo = d.bonus;
  return [d.hp, d.speed, d.atkM, d.atkP, d.armM, d.armP, d.range, d.minr, d.reload, d.los, d.acc, d.area, d.rad,
    bo.inf || 0, bo.arch || 0, bo.cav || 0, bo.siege || 0, bo.spear || 0, bo.build || 0, bo.vill || 0,
    d.cls, d.flags, d.regen, 1, 1, d.carry];
}
function baseBldStats(d) {
  return [d.hp, d.armM, d.armP, d.atk, d.range, d.reload, d.los, d.size, d.flags, d.arrows, d.time, d.garr, d.food, d.bonusP];
}

// settings: { seed, size, mapType, popLimit, timeLimit, players: [{ name, civ, team, kind: "human"|"ai", level }], view }
export function createWorld(module, settings) {
  const instance = new WebAssembly.Instance(module, { env: { abort() { throw new Error("Error interno del motor"); } } });
  const e = instance.exports;
  const S = settings;
  const W = S.size, H = S.size, NP = S.players.length;
  e.init(W, H, NP, (S.seed >>> 0) || 1);
  const scratch = e.scratch(64 * 4);
  e.consts(scratch);
  let i32 = new Int32Array(e.memory.buffer);
  const K = Array.from(i32.subarray(scratch >> 2, (scratch >> 2) + 10));
  const [MAXP, MAXU, MAXB, NUT, NBT, SF, BF, NEV, EVW, NFIELDS] = K;
  e.ptrs(scratch);
  const ptr = Array.from(new Int32Array(e.memory.buffer).subarray(scratch >> 2, (scratch >> 2) + 41));
  const N = W * H;

  const g = {
    e, W, H, N, NP, MAXU, MAXB, NUT, NBT, NEV, EVW, NFIELDS, settings: S, tick: 0, over: null,
    rand: rng32(((S.seed >>> 0) ^ 0x9e3779b9) >>> 0), P: [], alerts: [], events: null, nev: 0,
    bq: [], // cola de trabajo por edificio: [{ kind: "unit"|"tech"|"age", key, left, total }]
    market: [100, 100, 100, 100],
    v: null,
  };

  let buffer = null;
  function views() {
    if (buffer === e.memory.buffer) return g.v;
    buffer = e.memory.buffer;
    const f32 = (i, n) => new Float32Array(buffer, ptr[i], n);
    const u8 = (i, n) => new Uint8Array(buffer, ptr[i], n);
    const i32v = (i, n) => new Int32Array(buffer, ptr[i], n);
    g.v = {
      terr: u8(0, N), res: f32(1, N), occ: new Int16Array(buffer, ptr[2], N), vis: u8(3, N),
      ux: f32(4, MAXU), uy: f32(5, MAXU), uhp: f32(6, MAXU), utype: u8(7, MAXU), uown: u8(8, MAXU), ustate: u8(9, MAXU),
      utask: i32v(10, MAXU), utgt: i32v(11, MAXU), ucarry: f32(12, MAXU), ucarryT: u8(13, MAXU), uang: f32(14, MAXU), uanim: u8(15, MAXU),
      bx: i32v(16, MAXB), by: i32v(17, MAXB), btype: u8(18, MAXB), bown: u8(19, MAXB), bhp: f32(20, MAXB), bprog: f32(21, MAXB),
      bfood: f32(22, MAXB), bgarr: i32v(23, MAXB), bseen: u8(24, MAXB), balive: u8(25, MAXB),
      pres: new Float64Array(buffer, ptr[26], MAXP * 4), pgat: f32(27, MAXP * 8), pteam: i32v(28, MAXP), ppop: i32v(29, MAXP),
      us: f32(30, MAXP * NUT * SF), bs: f32(31, MAXP * NBT * BF), ev: f32(32, NEV * EVW), pstat: i32v(33, MAXP * 8),
      ufield: i32v(34, MAXU), ugx: f32(35, MAXU), ugy: f32(36, MAXU), utimer: i32v(37, MAXU), ukills: i32v(38, MAXU),
    };
    return g.v;
  }
  g.views = views;
  views();

  // ---------- jugadores ----------
  for (let p = 0; p < NP; p++) {
    const conf = S.players[p];
    const civ = CIV[conf.civ] || CIV.silvanos;
    const level = LEVELS.find((l) => l.key === conf.level) || LEVELS[1];
    g.P.push({
      id: p, name: conf.name || `Jugador ${p + 1}`, civ: civ.key, team: conf.team ?? p, kind: conf.kind || "ai", level: level.key,
      eco: conf.kind === "ai" ? level.eco : 1, color: PLAYER_COLORS[p % PLAYER_COLORS.length],
      age: 0, techs: new Set(), uadd: new Float64Array(NUT * SF), umul: new Float64Array(NUT * SF).fill(1),
      badd: new Float64Array(NBT * BF), bmul: new Float64Array(NBT * BF).fill(1), gmul: new Float64Array(7).fill(1),
      costMul: new Float64Array(UNITS.length).fill(1), bldCostMul: new Float64Array(BUILDINGS.length).fill(1),
      techCost: {}, techDisc: 0, work: new Float64Array(BUILDINGS.length).fill(1), tempWork: 1, popAdd: new Float64Array(BUILDINGS.length),
      popBonus: 0, freeTechs: 0, ageSpeed: 1, startVill: 3, startRes: [200, 200, 100, 200],
      dec: JSON.parse(JSON.stringify(DEFAULT_DECISIONS)), wantAge: false, techWish: null,
      offers: [], nextCard: CARD_EVERY * TICKS_PER_SECOND, cardsTaken: [], temps: [], loot: null, revealUntil: 0,
      defeated: false, lastHp: new Float64Array(UNITS.length), lastBhp: new Float64Array(BUILDINGS.length),
      ai: {}, startX: 0, startY: 0, score: 0, ageTimes: [],
    });
  }
  // equipos (el motor solo necesita saber quién es enemigo de quién)
  const teams = [...new Set(g.P.map((P) => P.team))];
  for (const P of g.P) views().pteam[P.id] = teams.indexOf(P.team);

  // ---------- modificadores ----------
  function unitFilter(f) {
    if (typeof f === "number") return (d) => (d.cls & f) !== 0;
    if (Array.isArray(f)) return (d) => f.includes(d.key);
    return f;
  }
  function modApi(p) {
    const P = g.P[p];
    return {
      unit(filter, stat, add = 0, mul = 1) {
        const k = SK[stat];
        const test = unitFilter(filter);
        UNITS.forEach((d, t) => {
          if (!test(d)) return;
          P.uadd[t * SF + k] += add;
          P.umul[t * SF + k] *= mul;
        });
      },
      bld(filter, stat, add = 0, mul = 1) {
        BUILDINGS.forEach((d, t) => {
          if (filter !== "all" && !filter.includes(d.key)) return;
          if (stat === "pop") { P.popAdd[t] += add; return; }
          const k = BK[stat];
          P.badd[t * BF + k] += add;
          P.bmul[t * BF + k] *= mul;
        });
      },
      gather(i, mul) { P.gmul[i] *= mul; },
      carry(add) { this.unit(C.VILL, "carry", add); },
      farm(add) { this.bld(["granja"], "food", add); },
      cost(filter, mul) { const test = unitFilter(filter); UNITS.forEach((d, t) => { if (test(d)) P.costMul[t] *= mul; }); },
      bldCost(list, mul) { BUILDINGS.forEach((d, t) => { if (list.includes(d.key)) P.bldCostMul[t] *= mul; }); },
      techCost(list, mul) { for (const k of list) P.techCost[k] = (P.techCost[k] ?? 1) * mul; },
      techDiscount(frac) { P.techDisc = frac; },
      work(list, mul) { BUILDINGS.forEach((d, t) => { if (list.includes(d.key)) P.work[t] *= mul; }); },
      startVill(n) { P.startVill += n; },
      startRes(i, n) { P.startRes[i] += n; },
    };
  }
  g.mod = (p, fn) => { fn(modApi(p)); pushStats(p); };

  function pushStats(p) {
    const P = g.P[p];
    const v = views();
    UNITS.forEach((d, t) => {
      const base = baseUnitStats(d);
      for (let k = 0; k < SF; k++) {
        let val = ((base[k] ?? 0) + P.uadd[t * SF + k]) * P.umul[t * SF + k];
        if (k === SK.acc) val = Math.min(1, val);
        if (k === SK.cls || k === SK.flags) val = base[k];
        v.us[(p * NUT + t) * SF + k] = val;
      }
      const hp = v.us[(p * NUT + t) * SF];
      const old = P.lastHp[t];
      if (old && hp !== old) {
        for (let u = 0; u < e.unitHigh(); u++) {
          if (v.uown[u] === p && v.utype[u] === t) v.uhp[u] = hp > old ? v.uhp[u] + (hp - old) : Math.min(v.uhp[u], hp);
        }
      }
      P.lastHp[t] = hp;
    });
    BUILDINGS.forEach((d, t) => {
      const base = baseBldStats(d);
      for (let k = 0; k < BF; k++) {
        let val = ((base[k] ?? 0) + P.badd[t * BF + k]) * P.bmul[t * BF + k];
        if (k === BK.size || k === BK.flags) val = base[k] ?? 0;
        v.bs[(p * NBT + t) * BF + k] = val;
      }
      const hp = v.bs[(p * NBT + t) * BF];
      const old = P.lastBhp[t];
      if (old && hp > old) {
        for (let b = 0; b < e.buildingHigh(); b++) {
          if (v.balive[b] && v.bown[b] === p && v.btype[b] === t) v.bhp[b] = v.bhp[b] * hp / old;
        }
      }
      P.lastBhp[t] = hp;
    });
    // en el orden de los datos; el motor traduce su tipo de recurso con gatherRate
    for (let i = 0; i < 7; i++) v.pgat[p * 8 + i] = GATHER[i] * P.gmul[i] * (i < 6 ? P.eco : 1);
  }
  g.pushStats = pushStats;

  // ---------- costes ----------
  g.unitCost = (p, t) => UNITS[t].cost.map((c) => Math.round(c * g.P[p].costMul[t]));
  g.bldCost = (p, bt) => BUILDINGS[bt].cost.map((c) => Math.round(c * g.P[p].bldCostMul[bt]));
  g.techCost = (p, key) => {
    const P = g.P[p];
    if (P.freeTechs > 0) return [0, 0, 0, 0];
    const mul = (P.techCost[key] ?? 1) * (1 - P.techDisc);
    return TECH[key].cost.map((c) => Math.round(c * mul));
  };
  g.ageCost = (p) => AGES[g.P[p].age + 1]?.cost ?? null;
  g.res = (p) => { const v = views(); return [v.pres[p * 4], v.pres[p * 4 + 1], v.pres[p * 4 + 2], v.pres[p * 4 + 3]]; };
  g.canPay = (p, cost) => { const r = g.res(p); return cost.every((c, i) => r[i] + 1e-6 >= c); };
  g.pay = (p, cost) => {
    if (!g.canPay(p, cost)) return false;
    const v = views();
    for (let i = 0; i < 4; i++) v.pres[p * 4 + i] -= cost[i];
    return true;
  };
  g.give = (p, amounts) => { const v = views(); for (let i = 0; i < 4; i++) v.pres[p * 4 + i] += amounts[i]; };

  // ---------- consultas ----------
  g.popCap = (p) => {
    const P = g.P[p];
    const v = views();
    let cap = 0;
    for (let b = 0; b < e.buildingHigh(); b++) {
      if (!v.balive[b] || v.bown[b] !== p || v.bprog[b] < 1) continue;
      cap += BUILDINGS[v.btype[b]].pop + P.popAdd[v.btype[b]];
    }
    return Math.min(cap, S.popLimit + P.popBonus);
  };
  g.pop = (p) => views().ppop[p];
  g.queuedPop = (p) => {
    let n = 0;
    const v = views();
    for (let b = 0; b < g.bq.length; b++) {
      const q = g.bq[b];
      if (!q || !v.balive[b] || v.bown[b] !== p) continue;
      for (const it of q) if (it.kind === "unit") n++;
    }
    return n;
  };
  g.enemies = (a, b) => g.P[a].team !== g.P[b].team;
  g.bcenter = (b) => {
    const v = views();
    const s = BUILDINGS[v.btype[b]].size;
    return [v.bx[b] + s / 2, v.by[b] + s / 2];
  };
  g.buildingsOf = (p, key) => {
    const v = views();
    const out = [];
    const t = key == null ? -1 : BT[key];
    for (let b = 0; b < e.buildingHigh(); b++) {
      if (v.balive[b] && v.bown[b] === p && (t < 0 || v.btype[b] === t)) out.push(b);
    }
    return out;
  };
  g.has = (p, key, done = true) => g.buildingsOf(p, key).some((b) => !done || views().bprog[b] >= 1);
  g.mainTC = (p) => {
    const v = views();
    const list = g.buildingsOf(p, "centro").filter((b) => v.bprog[b] >= 1);
    return list.length ? list[0] : -1;
  };

  // La mejor unidad disponible de una línea o categoría (para cartas y la IA).
  g.lineUnit = (p, line) => {
    const P = g.P[p];
    let best = null;
    for (const d of UNITS) {
      if (d.line !== line) continue;
      if (line === "unica") continue;
      if (d.age > P.age) continue;
      // la línea avanza con la mejora correspondiente
      const tech = TECHS.find((tt) => tt.line && tt.line[1] === d.key);
      if (tech && !P.techs.has(tech.key)) continue;
      if (!best || d.age > best.age) best = d;
    }
    return best ? UT[best.key] : -1;
  };
  g.uniqueUnit = (p) => {
    const civ = CIV[g.P[p].civ];
    return g.P[p].techs.has("up_unica") ? UT[`${civ.unique}_e`] : UT[civ.unique];
  };
  g.bestOfCat = (p, cat) => {
    const prefs = { inf: ["espada", "lanza"], arch: ["arco", "hostig"], cav: ["pesada", "ligera"], siege: ["ariete"] }[cat] || ["espada"];
    for (const line of prefs) {
      const t = g.lineUnit(p, line);
      if (t >= 0) return UNITS[t].key;
    }
    return cat === "cav" ? "explorador" : "milicia";
  };

  // ---------- creación ----------
  g.spawn = (p, t, x, y) => {
    const u = e.spawnUnit(p, t, x, y);
    return u;
  };
  g.freeUnits = (p, key, n) => {
    const tc = g.mainTC(p);
    const [x, y] = tc >= 0 ? g.bcenter(tc) : [g.P[p].startX, g.P[p].startY];
    const t = UT[key];
    for (let i = 0; i < n; i++) {
      const u = g.spawn(p, t, x + 3, y + 3);
      if (u >= 0) onSpawn(g, p, u);
    }
  };
  g.place = (p, key, x, y, done = false) => {
    const bt = BT[key];
    const b = e.placeBuilding(p, bt, x, y, done);
    if (b >= 0) g.bq[b] = [];
    return b;
  };

  // ---------- trabajo de los edificios ----------
  g.queue = (b, item) => { (g.bq[b] ??= []).push(item); };
  g.busy = (b) => (g.bq[b]?.length ?? 0) > 0;

  g.trainUnit = (p, b, t) => {
    const cost = g.unitCost(p, t);
    if (!g.pay(p, cost)) return false;
    g.queue(b, { kind: "unit", key: t, left: UNITS[t].time, total: UNITS[t].time });
    return true;
  };
  g.canResearch = (p, key) => {
    const P = g.P[p];
    const tt = TECH[key];
    if (!tt || P.techs.has(key) || P.age < tt.age) return false;
    if (tt.need && !P.techs.has(tt.need)) return false;
    if (tt.line && !UNITS.find((d) => d.key === tt.line[1])) return false;
    if (tt.line && UNITS[UT[tt.line[1]]].age > P.age) return false;
    // no investigar dos veces a la vez
    for (let b = 0; b < g.bq.length; b++) if (g.bq[b]?.some((it) => it.kind === "tech" && it.key === key && views().bown[b] === p)) return false;
    return true;
  };
  g.research = (p, b, key) => {
    const P = g.P[p];
    if (!g.canResearch(p, key)) return false;
    const cost = g.techCost(p, key);
    if (!g.pay(p, cost)) return false;
    if (P.freeTechs > 0) P.freeTechs--;
    const t = TECH[key].time;
    g.queue(b, { kind: "tech", key, left: t, total: t });
    return true;
  };
  g.ageReady = (p) => {
    const P = g.P[p];
    const next = AGES[P.age + 1];
    if (!next) return { ok: false, why: "Ya estás en la última era" };
    const have = new Set();
    for (const key of next.from) if (g.has(p, key)) have.add(key);
    let n = have.size;
    if (next.castleCounts && have.has("castillo")) n = Math.max(n, next.castleCounts);
    if (n < next.need) return { ok: false, why: `Necesitas ${next.need} de: ${next.from.map((k) => BUILDINGS[BT[k]].name.toLowerCase()).join(", ")}`, missing: next.from.filter((k) => !have.has(k)) };
    if (g.bq.some((q, b) => q?.some((it) => it.kind === "age") && views().bown[b] === p && views().balive[b])) return { ok: false, why: "Ya estás avanzando de era" };
    return { ok: true };
  };
  g.startAge = (p, b) => {
    const next = AGES[g.P[p].age + 1];
    if (!g.ageReady(p).ok || !g.pay(p, next.cost)) return false;
    const t = next.time / g.P[p].ageSpeed;
    g.queue(b, { kind: "age", key: g.P[p].age + 1, left: t, total: t });
    g.P[p].ageSpeed = 1;
    return true;
  };

  function finishTech(p, key, b) {
    const P = g.P[p];
    const tt = TECH[key];
    P.techs.add(key);
    if (tt.fx) g.mod(p, tt.fx);
    if (tt.uniqueTech) g.mod(p, CIV[P.civ].tech);
    if (tt.line) convertLine(p, UT[tt.line[0]], UT[tt.line[1]]);
    if (tt.unique) {
      const civ = CIV[P.civ];
      convertLine(p, UT[civ.unique], UT[`${civ.unique}_e`]);
    }
    alert(p, "tech", `Investigado: ${tt.uniqueTech ? CIV[P.civ].techName : tt.name}`, b);
  }
  function convertLine(p, from, to) {
    const v = views();
    const hpFrom = v.us[(p * NUT + from) * SF], hpTo = v.us[(p * NUT + to) * SF];
    for (let u = 0; u < e.unitHigh(); u++) {
      if (v.uown[u] === p && v.utype[u] === from) {
        v.utype[u] = to;
        v.uhp[u] = v.uhp[u] / hpFrom * hpTo;
      }
    }
  }
  function finishAge(p, age) {
    const P = g.P[p];
    P.age = age;
    P.ageTimes[age] = g.tick;
    g.mod(p, (m) => CIV[P.civ].age(m, age));
    alert(p, "age", `¡${AGES[age].name}!`);
    offerCards(p);
    P.wantAge = false;
  }

  function work(b, dt) {
    const v = views();
    const q = g.bq[b];
    if (!q || !q.length || !v.balive[b] || v.bprog[b] < 1) return;
    const p = v.bown[b];
    const P = g.P[p];
    const it = q[0];
    let rate = 1;
    if (it.kind === "unit") rate = P.work[v.btype[b]] * P.tempWork;
    it.left -= dt * rate;
    if (it.left > 0) return;
    if (it.kind === "unit") {
      if (g.pop(p) >= g.popCap(p)) { it.left = 0; P.housed = true; return; }   // espera casa
      const [cx, cy] = g.bcenter(b);
      const s = BUILDINGS[v.btype[b]].size;
      const ang = (P.ai.exit ?? 0);
      const ox = ang === 0 ? s / 2 + 0.7 : -(s / 2 + 0.7);
      const u = g.spawn(p, it.key, cx + ox, cy + s / 2 + 0.7);
      if (u >= 0) onSpawn(g, p, u, b);
    } else if (it.kind === "tech") finishTech(p, it.key, b);
    else if (it.kind === "age") finishAge(p, it.key);
    q.shift();
  }

  // ---------- cartas ----------
  function offerCards(p) {
    const P = g.P[p];
    if (P.defeated) return;
    const pool = CARDS.filter((c) => c.age <= P.age && (!c.civ || c.civ === P.civ) && !(P.cardsTaken.includes(c.key) && c.once !== false && isPermanent(c)));
    const picks = [];
    const bag = pool.slice();
    while (picks.length < 3 && bag.length) {
      const total = bag.reduce((s, c) => s + c.weight, 0);
      let r = g.rand() * total;
      let i = 0;
      for (; i < bag.length - 1; i++) { r -= bag[i].weight; if (r < 0) break; }
      picks.push(bag[i].key);
      bag.splice(i, 1);
    }
    if (!picks.length) return;
    P.offers.push(picks);
    if (P.kind === "ai") {
      const best = picks.map((k) => CARD[k]).sort((a, b) => b.ai - a.ai || a.key.localeCompare(b.key))[0];
      takeCard(p, best.key);
    } else alert(p, "card", "¡Nuevas cartas! Elige una");
  }
  const isPermanent = (c) => ["abundancia", "arqueria", "escudos", "doma", "torres", "medicos", "ingenieros", "mamp", "veteranos", "conquista", "muro", "carpinteros"].includes(c.key);
  function takeCard(p, key) {
    const P = g.P[p];
    if (!P.offers.length || !P.offers[0].includes(key)) return false;
    P.offers.shift();
    P.cardsTaken.push(key);
    const card = CARD[key];
    card.fx(g, p);
    alert(p, "cardTaken", `${card.icon} ${card.name}: ${card.desc}`);
    return true;
  }
  g.tempMod = (p, on, off, secs) => {
    g.mod(p, on);
    g.P[p].temps.push({ until: g.tick + secs * TICKS_PER_SECOND, end: () => g.mod(p, off) });
  };
  g.tempDamage = (p, f, secs) => g.tempMod(p, (m) => m.unit((d) => !(d.cls & C.VILL), "dmgMul", 0, f), (m) => m.unit((d) => !(d.cls & C.VILL), "dmgMul", 0, 1 / f), secs);
  g.tempWork = (p, f, secs) => {
    const P = g.P[p];
    P.tempWork *= f;
    P.temps.push({ until: g.tick + secs * TICKS_PER_SECOND, end: () => { P.tempWork /= f; } });
  };
  g.tempLoot = (p, amount, secs) => { g.P[p].loot = { amount: (g.P[p].loot?.amount ?? 0) + amount, until: g.tick + secs * TICKS_PER_SECOND }; };
  g.reveal = (p, secs) => { g.P[p].revealUntil = g.tick + secs * TICKS_PER_SECOND; };

  // ---------- avisos para la pantalla ----------
  function alert(p, kind, text, b = -1, x = null, y = null) {
    g.alerts.push({ p, kind, text, b, x, y, tick: g.tick });
    if (g.alerts.length > 200) g.alerts.splice(0, g.alerts.length - 200);
  }
  g.alert = alert;

  // ---------- órdenes de los jugadores (decisiones macro) ----------
  const clampInt = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(n) || 0)));
  g.command = (p, cmd) => {
    const P = g.P[p];
    if (!P || P.defeated || g.over || !cmd || typeof cmd !== "object") return;
    const d = P.dec;
    switch (cmd.t) {
      case "eco": {
        const vals = ["f", "w", "g", "s"].map((k) => clampInt(cmd[k], 0, 100));
        if (vals.reduce((a, b) => a + b, 0) <= 0) return;
        [d.eco.f, d.eco.w, d.eco.g, d.eco.s] = vals;
        break;
      }
      case "vill": d.vill = clampInt(cmd.n, 10, 250); break;
      case "postura": if (["crecer", "defender", "atacar"].includes(cmd.v)) d.posture = cmd.v; break;
      case "ejercito": {
        const vals = ["inf", "arch", "cav", "siege"].map((k) => clampInt(cmd[k], 0, 100));
        if (vals.reduce((a, b) => a + b, 0) <= 0) return;
        [d.army.inf, d.army.arch, d.army.cav, d.army.siege] = vals;
        break;
      }
      case "foco": if (["eco", "ataque", "defensa"].includes(cmd.v)) d.focus = cmd.v; break;
      case "objetivo":
        if (cmd.x == null) d.target = null;
        else d.target = { x: clampInt(cmd.x, 0, W - 1), y: clampInt(cmd.y, 0, H - 1) };
        P.ai.retarget = true;
        break;
      case "era": P.wantAge = !P.wantAge; break;
      case "era_auto": d.autoAge = Boolean(cmd.v); break;
      case "investigar": P.techWish = TECH[cmd.key] ? cmd.key : null; break;
      case "carta": takeCard(p, String(cmd.key)); break;
      case "mercado": trade(p, cmd.op, clampInt(cmd.r, 0, 3)); break;
      case "rendirse": defeat(p, "se rindió"); break;
      // en línea: la máquina toma el relevo de un jugador que se fue (y él lo puede retomar al volver)
      case "relevo": {
        const q = g.P[clampInt(cmd.p, 0, NP - 1)];
        if (q && q.kind === "human" && !q.defeated) { q.kind = "ai"; q.relevo = true; alert(q.id, "info", `La máquina juega por ${q.name}`); }
        break;
      }
      case "retomar": {
        const q = g.P[clampInt(cmd.p ?? p, 0, NP - 1)];
        if (q?.relevo && !q.defeated) { q.kind = "human"; q.relevo = false; q.dec = JSON.parse(JSON.stringify(q.dec)); alert(q.id, "info", `${q.name} vuelve a mandar`); }
        break;
      }
      default: break;
    }
  };
  function trade(p, op, r) {
    if (r === 2 || !g.has(p, "mercado")) return;
    const price = g.market[r];
    if (op === "comprar") {
      if (!g.pay(p, [0, 0, price, 0])) return;
      const add = [0, 0, 0, 0]; add[r] = 100; g.give(p, add);
      g.market[r] = Math.min(9999, price + 5);
    } else if (op === "vender") {
      const cost = [0, 0, 0, 0]; cost[r] = 100;
      if (!g.pay(p, cost)) return;
      g.give(p, [0, 0, Math.max(10, Math.round(price * 0.7)), 0]);
      g.market[r] = Math.max(20, price - 5);
    }
  }

  // ---------- derrota y victoria ----------
  function defeat(p, why) {
    const P = g.P[p];
    if (P.defeated) return;
    P.defeated = true;
    P.defeatedAt = g.tick;
    const v = views();
    for (let u = 0; u < e.unitHigh(); u++) if (v.uown[u] === p) e.removeUnit(u);
    for (let b = 0; b < e.buildingHigh(); b++) if (v.balive[b] && v.bown[b] === p) e.removeBuilding(b);
    for (let i = 0; i < NP; i++) alert(i, "defeat", `${P.name} ha sido derrotado (${why})`, -1);
  }
  function checkVictory() {
    const v = views();
    const core = new Array(NP).fill(0);
    const vill = new Array(NP).fill(0);
    for (let b = 0; b < e.buildingHigh(); b++) {
      if (!v.balive[b]) continue;
      const k = BUILDINGS[v.btype[b]].key;
      if (k !== "casa" && k !== "granja" && k !== "torre") core[v.bown[b]]++;
    }
    for (let u = 0; u < e.unitHigh(); u++) if (v.uown[u] !== 255 && v.utype[u] === UT.aldeano) vill[v.uown[u]]++;
    for (const P of g.P) if (!P.defeated && core[P.id] === 0 && vill[P.id] === 0) defeat(P.id, "sin edificios ni aldeanos");
    const alive = [...new Set(g.P.filter((P) => !P.defeated).map((P) => P.team))];
    if (alive.length <= 1) {
      g.over = { team: alive[0] ?? null, reason: "conquista", tick: g.tick };
      return;
    }
    const limit = (S.timeLimit || 0) * 60 * TICKS_PER_SECOND;
    if (limit && g.tick >= limit) {
      const byTeam = new Map();
      for (const P of g.P) if (!P.defeated) byTeam.set(P.team, (byTeam.get(P.team) ?? 0) + score(P.id));
      const best = [...byTeam.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      g.over = { team: best[0], reason: "tiempo", tick: g.tick };
    }
  }
  function score(p) {
    const v = views();
    const P = g.P[p];
    const st = (i) => v.pstat[p * 8 + i];
    return Math.round(st(4) / 10 + st(0) * 5 + st(2) * 25 + P.techs.size * 20 + P.age * 150);
  }
  g.score = score;

  // ---------- paso ----------
  g.step = (commands = []) => {
    if (g.over) return;
    for (const c of commands) g.command(c.p, c.cmd);
    g.tick++;
    const t = g.tick;
    // decisiones de la máquina (cada 5 s) y mayordomo (cada segundo, escalonado por jugador)
    for (const P of g.P) {
      if (P.defeated) continue;
      if (P.kind === "ai" && (t + P.id * 7) % 50 === 0) decide(g, P.id);
      if ((t + P.id * 3) % 10 === 0) think(g, P.id);
    }
    // trabajo de los edificios
    const v = views();
    for (let b = 0; b < g.bq.length; b++) if (g.bq[b]?.length) work(b, TICK_SECONDS);
    // cartas cada 4 minutos
    for (const P of g.P) {
      if (P.defeated) continue;
      if (t >= P.nextCard) { P.nextCard = t + CARD_EVERY * TICKS_PER_SECOND; offerCards(P.id); }
      if (P.temps.length) {
        const keep = [];
        for (const tm of P.temps) { if (t >= tm.until) tm.end(); else keep.push(tm); }
        P.temps = keep;
      }
      if (P.loot && t >= P.loot.until) P.loot = null;
    }
    // motor
    const t0 = g.profile ? performance.now() : 0;
    e.tick();
    if (g.profile) g.tickMs = performance.now() - t0;
    readEvents();
    if (t % 10 === 0) checkVictory();
    if (t % 50 === 0) for (const P of g.P) P.score = score(P.id);
  };

  function readEvents() {
    const v = views();
    const n = e.events();
    g.nev = n;
    g.events = v.ev;
    for (let i = 0; i < n; i++) {
      const o = i * EVW;
      const kind = v.ev[o];
      if (kind === EV.DEATH) {
        const owner = v.ev[o + 2], killer = v.ev[o + 6];
        if (killer >= 0 && g.P[killer]?.loot) g.give(killer, [0, 0, g.P[killer].loot.amount, 0]);
        const ai = g.P[owner]?.ai;
        if (ai) ai.losses = (ai.losses ?? 0) + 1;
      } else if (kind === EV.BDEAD) {
        const b = v.ev[o + 1], owner = v.ev[o + 2], type = v.ev[o + 3];
        g.bq[b] = [];
        const key = BUILDINGS[type].key;
        if (key !== "granja" && v.ev[o + 6] >= 0) alert(owner, "lost", `Has perdido: ${BUILDINGS[type].name}`, -1, v.ev[o + 4], v.ev[o + 5]);
      } else if (kind === EV.HURT) {
        const owner = v.ev[o + 1];
        const P = g.P[owner];
        if (P && (!P.lastHurt || t() - P.lastHurt > 150)) {
          P.lastHurt = t();
          alert(owner, "attack", v.ev[o + 4] === 2 ? "¡Atacan tus edificios!" : "¡Te atacan!", -1, v.ev[o + 2], v.ev[o + 3]);
        }
        if (P) { P.ai.threatX = v.ev[o + 2]; P.ai.threatY = v.ev[o + 3]; P.ai.threatAt = t(); }
      } else if (kind === EV.STUCK && v.ev[o + 3] === 30) {
        // obra a la que no se llega: tras varios intentos sin empezar, se cancela y se devuelve el coste
        const owner = v.ev[o + 2], b = v.ev[o + 4];
        const ai = g.P[owner]?.ai;
        if (ai && v.balive[b] && v.bown[b] === owner && v.bprog[b] <= 0) {
          ai.stuckSites ??= {};
          ai.stuckSites[b] = (ai.stuckSites[b] ?? 0) + 1;
          if (ai.stuckSites[b] >= 3) {
            delete ai.stuckSites[b];
            g.give(owner, g.bldCost(owner, v.btype[b]));
            e.removeBuilding(b);
          }
        }
      } else if (kind === EV.FARM) {
        // granja agotada: se replanta en el mismo sitio si hay madera y la vuelve a trabajar el mismo granjero
        const b = v.ev[o + 1], owner = v.ev[o + 2], u = v.ev[o + 3];
        const P = g.P[owner];
        const cost = g.bldCost(owner, BT.granja);
        const x = v.bx[b], y = v.by[b];
        if (P && !P.defeated && g.canPay(owner, cost) && e.canPlace(BT.granja, owner, x, y, 0)) {
          g.pay(owner, cost);
          const nb = g.place(owner, "granja", x, y, false);
          if (nb >= 0 && v.uown[u] === owner && v.uhp[u] > 0) {
            e.orderBuild(u, nb);
            (P.ai.farmBuilder ??= {})[u] = nb;
          }
          P.ai.farmWood = false;
        } else if (P) P.ai.farmWood = true;
      }
    }
  }
  const t = () => g.tick;

  // ---------- partida inicial ----------
  generateMap(g, views());
  e.rebuildPass();   // el motor necesita saber qué casillas se pisan antes de colocar nada
  for (const P of g.P) {
    const civ = CIV[P.civ];
    g.mod(P.id, (m) => civ.start(m));
    const v = views();
    for (let i = 0; i < 4; i++) v.pres[P.id * 4 + i] = P.startRes[i];
    const tc = g.place(P.id, "centro", P.startX - 2, P.startY - 2, true);
    if (tc < 0) throw new Error("No cabe el centro urbano");
    for (let i = 0; i < P.startVill; i++) {
      const u = g.spawn(P.id, UT.aldeano, P.startX + (i % 3) - 1 + 0.5, P.startY + 3 + Math.floor(i / 3));
      if (u >= 0) onSpawn(g, P.id, u);
    }
    const sc = g.spawn(P.id, UT.explorador, P.startX + 3.5, P.startY - 3);
    if (sc >= 0) onSpawn(g, P.id, sc);
    P.ai.exit = 0;
  }
  e.markAllDirty();
  for (let f = 0; f < NFIELDS; f++) e.refreshField(f);
  return g;
}

// ---------- generador de mapas ----------
function generateMap(g, v) {
  const { W, H, NP, settings: S } = g;
  const rand = rng32(((S.seed >>> 0) * 2654435761) >>> 0);
  const T = TERRAIN;
  const terr = v.terr, res = v.res;
  const set = (x, y, tt, amount = 0) => {
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return;
    terr[y * W + x] = tt;
    res[y * W + x] = amount;
  };
  const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? T.WATER : terr[y * W + x]);
  terr.fill(T.GRASS);
  res.fill(0);
  // borde: agua poco profunda que no se cruza
  for (let x = 0; x < W; x++) { terr[x] = T.WATER; terr[(H - 1) * W + x] = T.WATER; }
  for (let y = 0; y < H; y++) { terr[y * W] = T.WATER; terr[y * W + W - 1] = T.WATER; }

  // posiciones de salida en círculo
  const cx = W / 2, cy = H / 2;
  const R = W * (NP <= 2 ? 0.33 : 0.37);
  const rot = rand() * 6.283;
  // círculo sin trigonometría: usamos una tabla de 64 puntos precalculada con aritmética exacta
  const circle = unitCircle(64);
  const spots = [];
  for (let p = 0; p < NP; p++) {
    const k = Math.floor(rot / 6.283 * 64 + p * 64 / NP) % 64;
    const [ux, uy] = circle[k];
    const x = Math.round(cx + ux * R + (rand() - 0.5) * 4), y = Math.round(cy + uy * R + (rand() - 0.5) * 4);
    spots.push([x, y]);
    g.P[p].startX = x; g.P[p].startY = y;
  }
  const nearStart = (x, y, r) => spots.some(([sx, sy]) => (sx - x) ** 2 + (sy - y) ** 2 < r * r);
  const blob = (x0, y0, r, tt, amount, dens = 1, avoid = 0) => {
    for (let y = Math.floor(y0 - r); y <= y0 + r; y++) for (let x = Math.floor(x0 - r); x <= x0 + r; x++) {
      const d2 = (x - x0) ** 2 + (y - y0) ** 2;
      if (d2 > r * r) continue;
      if (avoid && nearStart(x, y, avoid)) continue;
      if (dens < 1 && rand() > dens * (1 - d2 / (r * r * 1.4))) continue;
      if (get(x, y) !== T.GRASS) continue;
      set(x, y, tt, amount);
    }
  };
  const type = S.mapType;
  // lagos
  if (type === "lagos") {
    const lakes = Math.round(3 + W / 64);
    for (let i = 0; i < lakes; i++) {
      for (let tries = 0; tries < 30; tries++) {
        const x = 10 + rand() * (W - 20), y = 10 + rand() * (H - 20);
        if (nearStart(x, y, 26)) continue;
        const r = 5 + rand() * (W / 22);
        for (let j = 0; j < 4; j++) blob(x + (rand() - 0.5) * r, y + (rand() - 0.5) * r, r * (0.5 + rand() * 0.5), T.WATER, 0, 1, 22);
        break;
      }
    }
    // orillas
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (terr[y * W + x] !== T.GRASS) continue;
      if (get(x + 1, y) === T.WATER || get(x - 1, y) === T.WATER || get(x, y + 1) === T.WATER || get(x, y - 1) === T.WATER) terr[y * W + x] = T.SAND;
    }
  }
  // bosques
  const density = type === "bosque" ? 0.2 : (type === "lagos" ? 0.06 : 0.08);
  const forests = Math.round(W * H * density / 60);
  for (let i = 0; i < forests; i++) {
    const x = 2 + rand() * (W - 4), y = 2 + rand() * (H - 4);
    if (nearStart(x, y, 15)) continue;
    blob(x, y, 2 + rand() * (type === "bosque" ? 7 : 5), T.WOOD, TILE_RES.wood, 0.85, 14);
  }
  // recursos de cada jugador (a distancias fijas para que sea justo)
  for (let p = 0; p < NP; p++) {
    const [sx, sy] = spots[p];
    const toCenter = norm(cx - sx, cy - sy);
    const side = [-toCenter[1], toCenter[0]];
    const at = (fwd, lat) => [Math.round(sx + toCenter[0] * fwd + side[0] * lat), Math.round(sy + toCenter[1] * fwd + side[1] * lat)];
    // bayas
    let [x, y] = at(-2, 7);
    cluster(x, y, 6, T.BERRY, TILE_RES.berry);
    // ganado
    for (let i = 0; i < 8; i++) {
      const [hx, hy] = at(-4 + (i % 4) * 2.5, -6 - Math.floor(i / 4) * 2);
      if (get(hx, hy) === T.GRASS) set(hx, hy, T.HERD, TILE_RES.herd);
    }
    // caza algo más lejos (ciervos y jabalíes)
    for (let i = 0; i < 6; i++) {
      const [hx, hy] = at(9 + (i % 3) * 2, 4 + Math.floor(i / 3) * 2);
      if (get(hx, hy) === T.GRASS) set(hx, hy, T.HERD, TILE_RES.hunt);
    }
    // oro y piedra
    [x, y] = at(4, -9); cluster(x, y, 7, T.GOLD, TILE_RES.gold);
    [x, y] = at(-9, 9); cluster(x, y, 7, T.GOLD, TILE_RES.gold);
    [x, y] = at(-8, -11); cluster(x, y, 5, T.STONE, TILE_RES.stone);
    [x, y] = at(14, 12); cluster(x, y, 5, T.STONE, TILE_RES.stone);
    // bosques cercanos
    [x, y] = at(-11, 0); woodsAt(x, y, 4.5);
    [x, y] = at(6, 12); woodsAt(x, y, 3.5);
    [x, y] = at(-4, -15); woodsAt(x, y, 3.5);
  }
  // oro y piedra extra en el mapa
  const extra = Math.round(W * H / 6000);
  for (let i = 0; i < extra; i++) {
    const x = 6 + rand() * (W - 12), y = 6 + rand() * (H - 12);
    if (nearStart(x, y, 22)) continue;
    cluster(Math.round(x), Math.round(y), 6, rand() < 0.6 ? T.GOLD : T.STONE, rand() < 0.6 ? TILE_RES.gold : TILE_RES.stone);
  }
  // despejar la zona del centro urbano
  for (const [sx, sy] of spots) {
    for (let y = sy - 5; y <= sy + 5; y++) for (let x = sx - 5; x <= sx + 5; x++) {
      const t = get(x, y);
      if (t !== T.WATER && t !== T.GRASS && t !== T.SAND && (Math.abs(x - sx) <= 4 && Math.abs(y - sy) <= 4)) set(x, y, T.GRASS, 0);
    }
  }
  // conectar las bases: si alguna no llega a la primera, abrir un pasillo recto
  for (let p = 1; p < NP; p++) {
    if (!connected(spots[0], spots[p])) carve(spots[0], spots[p]);
  }

  function cluster(x0, y0, n, tt, amount) {
    let x = x0, y = y0;
    let placed = 0, guard = 0;
    while (placed < n && guard++ < 200) {
      if (get(x, y) === T.GRASS || get(x, y) === T.WOOD) { set(x, y, tt, amount); placed++; }
      const r = Math.floor(rand() * 4);
      x += r === 0 ? 1 : r === 1 ? -1 : 0;
      y += r === 2 ? 1 : r === 3 ? -1 : 0;
      if (Math.abs(x - x0) > 2) x = x0;
      if (Math.abs(y - y0) > 2) y = y0;
    }
  }
  function woodsAt(x0, y0, r) {
    for (let y = Math.floor(y0 - r); y <= y0 + r; y++) for (let x = Math.floor(x0 - r); x <= x0 + r; x++) {
      if ((x - x0) ** 2 + (y - y0) ** 2 > r * r) continue;
      if (get(x, y) === T.GRASS) set(x, y, T.WOOD, TILE_RES.wood);
    }
  }
  function walk(x, y) {
    const t = get(x, y);
    return t === T.GRASS || t === T.SAND || t === T.SHORE;
  }
  function connected(a, b) {
    const seen = new Uint8Array(W * H);
    const q = [a[1] * W + a[0]];
    seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      const x = c % W, y = (c - x) / W;
      if (Math.abs(x - b[0]) <= 1 && Math.abs(y - b[1]) <= 1) return true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        const n = ny * W + nx;
        if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1 || seen[n] || !walk(nx, ny)) continue;
        seen[n] = 1;
        q.push(n);
      }
    }
    return false;
  }
  function carve(a, b) {
    const steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(a[0] + (b[0] - a[0]) * i / steps), y = Math.round(a[1] + (b[1] - a[1]) * i / steps);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (get(x + dx, y + dy) === T.WATER || get(x + dx, y + dy) === T.WOOD) set(x + dx, y + dy, T.GRASS, 0);
      }
    }
  }
}

function norm(x, y) {
  const l = Math.sqrt(x * x + y * y) || 1;
  return [x / l, y / l];
}
// Puntos de una circunferencia unidad sin trigonometría (rotaciones exactas por multiplicación compleja).
function unitCircle(n) {
  // cos y sen de 2π/64 con muchos decimales (constantes, idénticas en todas partes)
  const c = 0.9951847266721969, s = 0.0980171403295606;
  const out = [];
  let x = 1, y = 0;
  for (let i = 0; i < n; i++) {
    out.push([x, y]);
    const nx = x * c - y * s;
    y = x * s + y * c;
    x = nx;
  }
  return out;
}

// Carga el módulo WebAssembly (navegador o Node).
export async function loadEngine(source) {
  if (source instanceof WebAssembly.Module) return source;
  if (typeof source === "string" || source instanceof URL) {
    const res = await fetch(source);
    if (!res.ok) throw new Error("No se pudo cargar el motor del juego");
    return WebAssembly.compile(await res.arrayBuffer());
  }
  return WebAssembly.compile(source);
}
