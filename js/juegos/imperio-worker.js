// Hilo de la simulación de «Imperio» (Web Worker de módulo). Corre el mundo a 10 pasos por segundo (por la velocidad
// elegida) y manda a la pantalla, en cada vuelta, una foto compacta de lo que el jugador puede ver: unidades y
// edificios visibles, niebla, casillas que cambiaron, efectos y el estado de su imperio. La pantalla solo dibuja.
//
// En línea funciona por pasos sincronizados (lockstep): el tiempo se reparte en turnos de TURN pasos; las órdenes que
// da el jugador durante el turno n se ejecutan en el turno n + DELAY en todos los navegadores a la vez. Un turno solo
// se ejecuta cuando han llegado los mensajes de ese turno de todos los jugadores humanos (aunque vengan vacíos). La
// red la lleva el hilo principal (imperio-red.js); aquí solo se ordena y se espera.
import { createWorld, loadEngine, TICKS_PER_SECOND, EV } from "./imperio-mundo.js";
import { AGES, BUILDINGS, CARD, CIV, TECH, TECHS, UNITS } from "./imperio-datos.js";

export const TURN = 5;
export const DELAY = 2;
const HASH_EVERY = 20;     // turnos entre comprobaciones de sincronía
const MAX_STEPS = 40;      // pasos como mucho por vuelta (para no congelar si el navegador se durmió)

let g = null;
let me = 0;                // jugador que mira y manda desde esta pantalla
let viewers = 0;           // jugadores cuya vista comparte (su equipo)
let online = false;
let speed = 1;
let paused = false;
let fogOff = false;
let timer = null;
let last = 0;
let budget = 0;
let lastFogTick = -1;
let alertsSent = 0;
let tilesBuf = [];
let fx = [];               // efectos visibles desde la última foto
let solo = [];             // órdenes pendientes en solitario
let historyUntil = -1;     // al volver a entrar: hasta este turno valen las órdenes guardadas (lo que falte iba vacío)
let maxRecv = -1;          // turno más alto recibido de los demás
let wasHuman = true;
// lockstep
let turnCmds = new Map();  // turno -> Map(jugador -> órdenes)
let myQueue = [];          // órdenes del turno actual (salen al cerrarlo)
let sentTurn = -1;         // último turno propio enviado
let hashes = new Map();    // turno -> huella local
let waitingFor = [];
let desync = null;

const post = (msg, transfer) => self.postMessage(msg, transfer || []);

self.onmessage = async (event) => {
  const m = event.data;
  try {
    if (m.t === "init") await init(m);
    else if (m.t === "cmd") command(m.cmd);
    else if (m.t === "speed") { speed = [1, 2, 4, 8].includes(m.v) ? m.v : 1; }
    else if (m.t === "pause") paused = Boolean(m.v) && !online;
    else if (m.t === "turn") receive(m.p, m.turn, m.cmds, m.h);
    else if (m.t === "fog") { fogOff = Boolean(m.off); if (fogOff) g.e.revealAll(); }
    else if (m.t === "stop") { clearInterval(timer); timer = null; g = null; }
  } catch (error) {
    post({ t: "error", message: String(error?.message || error) });
  }
};

async function init(m) {
  const module = await loadEngine(m.wasm);
  g = createWorld(module, m.settings);
  me = m.me ?? 0;
  online = Boolean(m.online);
  speed = m.speed || 1;
  const team = g.P[me]?.team;
  viewers = 0;
  for (const P of g.P) if (P.team === team) viewers |= 1 << P.id;
  if (m.spectator) viewers = (1 << g.NP) - 1;
  g.e.setView(viewers);
  g.e.updateFog();
  // una partida grande (512²) necesita más tiempo para recalcular sus campos de flujo, pero de a poco
  g.e.setFieldBudget(g.N > 200000 ? 3 : 4);
  // en línea, al volver a una partida empezada: se reproducen las órdenes guardadas hasta alcanzar a los demás
  if (m.history) for (const row of m.history) storeTurn(row.p, row.turn, row.cmds);
  historyUntil = Number.isInteger(m.historyUntil) ? m.historyUntil : -1;
  maxRecv = historyUntil;
  wasHuman = g.P[me]?.kind === "human";
  const v = g.views();
  post({
    t: "ready", W: g.W, H: g.H, NP: g.NP, me,
    terr: v.terr.slice(),
    players: g.P.map((P) => ({ id: P.id, name: P.name, civ: P.civ, team: P.team, color: P.color, kind: P.kind, startX: P.startX, startY: P.startY })),
  });
  last = performance.now();
  timer = setInterval(loop, 1000 / 30);
}

// ---------- órdenes ----------
function command(cmd) {
  if (!g || !cmd || typeof cmd !== "object") return;
  if (!online) { solo.push({ p: me, cmd }); return; }
  // sustituido por la máquina: solo puede pedir volver, y lo pide a través del anfitrión
  if (g.P[me]?.kind !== "human") { if (cmd.t === "retomar") post({ t: "ask", cmd: { t: "retomar", p: me } }); return; }
  if (cmd.t === "relevo") {
    // la partida está parada esperando a ese jugador: sus turnos pendientes se sacan de la base de datos (los que no
    // estén iban vacíos) y la orden de relevo sale en el siguiente turno propio
    const cur = Math.floor(g.tick / TURN);
    post({ t: "fill", p: cmd.p, from: cur, to: cur + DELAY - 1 });
  }
  myQueue.push(cmd);
}

function storeTurn(p, turn, cmds) {
  if (!turnCmds.has(turn)) turnCmds.set(turn, new Map());
  const list = turnCmds.get(turn);
  if (!list.has(p)) list.set(p, Array.isArray(cmds) ? cmds.slice(0, 20) : []);
}

function receive(p, turn, cmds, h) {
  if (!g || !Number.isInteger(turn) || turn < 0) return;
  const cur = Math.floor(g.tick / TURN);
  if (turn >= cur) storeTurn(p, turn, cmds);
  if (turn > maxRecv) maxRecv = turn;
  if (h && hashes.has(h[0]) && hashes.get(h[0]) !== h[1] && !desync) {
    desync = { turn: h[0], p };
    post({ t: "desync", turn: h[0], p });
  }
}

// Humanos de los que hay que esperar mensaje (los que no se rindieron ni cedió la máquina).
const humans = () => g.P.filter((P) => P.kind === "human" && !P.defeated).map((P) => P.id);

// ¿Se puede ejecutar el paso siguiente? En línea, al empezar un turno hacen falta las órdenes de todos para ese turno.
function readyFor(turn) {
  if (turn < DELAY || turn <= historyUntil) return true;   // los primeros turnos van vacíos; los ya jugados, guardados
  const got = turnCmds.get(turn);
  const gone = relevados(turn);
  waitingFor = humans().filter((p) => !got?.has(p) && !gone.has(p));
  return waitingFor.length === 0;
}

// Jugadores a los que otro humano pide relevo en este turno: ya no se les espera (ni cuentan sus órdenes).
function relevados(turn) {
  const out = new Set();
  const got = turnCmds.get(turn);
  if (!got) return out;
  const live = new Set(humans());
  for (const [p, cmds] of got) if (live.has(p)) for (const c of cmds) if (c?.t === "relevo" && Number.isInteger(c.p) && c.p !== p) out.add(c.p);
  return out;
}

// Cierra el turno propio: manda las órdenes acumuladas para turno + DELAY.
function closeMyTurn(turn) {
  const target = turn + DELAY;
  if (target <= sentTurn || target <= historyUntil) return;
  sentTurn = target;
  const P = g.P[me];
  if (P && !P.defeated && P.kind === "human") {
    const cmds = myQueue.splice(0, 20);
    storeTurn(me, target, cmds);
    const hTurn = turn - (turn % HASH_EVERY);
    const h = hashes.has(hTurn) && turn % HASH_EVERY === 1 ? [hTurn, hashes.get(hTurn)] : null;
    post({ t: "send", turn: target, cmds, h });
  }
}

// ---------- bucle ----------
function loop() {
  if (!g) return;
  const now = performance.now();
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (!paused && !g.over) budget += dt * TICKS_PER_SECOND * speed;
  let steps = 0;
  let stalled = false;
  // detrás de los demás (al volver a entrar o tras una pausa del navegador): se corre a toda velocidad
  const behind = online && maxRecv - Math.floor(g.tick / TURN) > DELAY + 1;
  const limit = behind ? 400 : MAX_STEPS;
  while ((budget >= 1 || behind) && steps < limit && !g.over) {
    if (online) {
      if (g.tick % TURN === 0) {
        const turn = g.tick / TURN;
        if (!readyFor(turn)) { stalled = true; budget = Math.min(budget, 1); break; }
        closeMyTurn(turn);
        const got = turnCmds.get(turn);
        const cmds = [];
        // solo cuentan las órdenes de quien es humano ahora (las de un jugador recién sustituido pueden no haber
        // llegado a todos); el anfitrión manda además las de relevo y retomar
        const live = new Set(humans());
        for (const p of relevados(turn)) live.delete(p);
        if (got) for (const p of [...got.keys()].sort((a, b) => a - b)) if (live.has(p)) for (const cmd of got.get(p)) cmds.push({ p, cmd });
        turnCmds.delete(turn);
        g.step(cmds);
        // vuelve a mandar: los demás le esperan desde el turno siguiente, así que manda vacíos hasta el que le toca
        const nowHuman = g.P[me]?.kind === "human" && !g.P[me].defeated;
        if (nowHuman && !wasHuman) {
          for (let t2 = turn + 1; t2 <= turn + DELAY; t2++) { storeTurn(me, t2, []); post({ t: "send", turn: t2, cmds: [], h: null }); }
          sentTurn = Math.max(sentTurn, turn + DELAY);
        }
        wasHuman = nowHuman;
        if (turn % HASH_EVERY === 0) {
          hashes.set(turn, g.e.hash());
          if (hashes.size > 10) hashes.delete(hashes.keys().next().value);
        }
      } else g.step();
    } else {
      const cmds = solo.splice(0);
      g.step(cmds);
    }
    collect();
    steps++;
    if (!behind) budget -= 1;
  }
  if (!online && budget > 2) budget = 2;
  if (steps > 0 || stalled) snapshot(stalled);
}

// Efectos y casillas de los eventos de este paso (solo lo que se ve).
function collect() {
  const v = g.views();
  const n = g.nev;
  const ev = v.ev;
  const W = g.W;
  for (let i = 0; i < n; i++) {
    const o = i * 8;
    const k = ev[o];
    if (k === EV.TILE) tilesBuf.push(ev[o + 1]);
    else if (k === EV.SHOT || k === EV.MELEE || k === EV.SPLASH || k === EV.DEATH || k === EV.BDEAD) {
      if (fx.length > 600) continue;
      let x, y;
      if (k === EV.DEATH || k === EV.BDEAD) { x = ev[o + 4]; y = ev[o + 5]; } else { x = ev[o + 1]; y = ev[o + 2]; }
      const t = Math.floor(y) * W + Math.floor(x);
      if (!fogOff && v.vis[t] !== 2) continue;
      fx.push(k, ev[o + 1], ev[o + 2], ev[o + 3], ev[o + 4], ev[o + 5], ev[o + 6], ev[o + 7]);
    }
  }
}

function snapshot(stalled) {
  const v = g.views();
  const W = g.W;
  // unidades visibles: id, x, y, tipo, dueño, vida (0-1), ángulo, animación + estado·16
  const uh = g.e.unitHigh();
  const units = new Float32Array(uh * 8);
  let nu = 0;
  for (let u = 0; u < uh; u++) {
    const p = v.uown[u];
    if (p === 255) continue;
    const x = v.ux[u], y = v.uy[u];
    if (!((viewers >> p) & 1) && !fogOff && v.vis[Math.floor(y) * W + Math.floor(x)] !== 2) continue;
    if (v.ustate[u] === 9) continue;  // dentro de un edificio
    const o = nu * 8;
    units[o] = u; units[o + 1] = x; units[o + 2] = y; units[o + 3] = v.utype[u]; units[o + 4] = p;
    units[o + 5] = v.uhp[u] / Math.max(1, g.P[p] ? unitMaxHp(p, v.utype[u]) : 1);
    units[o + 6] = v.uang[u]; units[o + 7] = v.uanim[u] + v.ustate[u] * 16 + (v.ucarry[u] > 0 ? (v.ucarryT[u] + 1) * 512 : 0);
    nu++;
  }
  // edificios: id, x, y, tipo, dueño, vida (0-1), progreso, guarnición
  const bh = g.e.buildingHigh();
  const blds = new Float32Array(bh * 8);
  let nb = 0;
  for (let b = 0; b < bh; b++) {
    if (!v.balive[b]) continue;
    const p = v.bown[b];
    if (!((viewers >> p) & 1) && !fogOff && !v.bseen[b]) continue;
    const o = nb * 8;
    blds[o] = b; blds[o + 1] = v.bx[b]; blds[o + 2] = v.by[b]; blds[o + 3] = v.btype[b]; blds[o + 4] = p;
    blds[o + 5] = v.bhp[b] / Math.max(1, bldMaxHp(p, v.btype[b])); blds[o + 6] = v.bprog[b]; blds[o + 7] = v.bgarr[b];
    nb++;
  }
  const transfer = [units.buffer, blds.buffer];
  let fog = null;
  if (g.tick !== lastFogTick && (g.tick % 2 === 0 || lastFogTick < 0)) {
    lastFogTick = g.tick;
    fog = v.vis.slice();
    transfer.push(fog.buffer);
  }
  let tiles = null;
  if (tilesBuf.length) {
    tiles = new Int32Array(tilesBuf.length * 2);
    tilesBuf.forEach((t, i) => { tiles[i * 2] = t; tiles[i * 2 + 1] = v.terr[t]; });
    tilesBuf = [];
    transfer.push(tiles.buffer);
  }
  const effects = new Float32Array(fx);
  fx = [];
  transfer.push(effects.buffer);
  post({
    t: "snap", tick: g.tick, speed, paused, units, nu, blds, nb, fog, tiles, effects, hud: hud(stalled),
  }, transfer);
}

const unitMaxHp = (p, t) => g.views().us[(p * g.NUT + t) * 28];
const bldMaxHp = (p, t) => g.views().bs[(p * g.NBT + t) * 16];

// Estado del imperio propio y del resto (lo que la pantalla enseña).
function hud(stalled) {
  const P = g.P[me];
  const v = g.views();
  const queue = [];
  for (let b = 0; b < g.bq.length; b++) {
    const q = g.bq[b];
    if (!q?.length || v.bown[b] !== me || !v.balive[b]) continue;
    const it = q[0];
    queue.push({
      b, bt: v.btype[b], kind: it.kind, key: it.key, left: it.left, total: it.total, more: q.length - 1,
      name: it.kind === "unit" ? UNITS[it.key].name : it.kind === "tech" ? TECH[it.key]?.name : AGES[it.key]?.name,
    });
  }
  const newAlerts = [];
  const all = g.alerts;
  // los avisos se recortan a 200: se sigue por número de paso
  for (const a of all) if (a.tick > alertsSent && (a.p === me || a.kind === "defeat")) newAlerts.push(a);
  if (all.length) alertsSent = Math.max(alertsSent, all[all.length - 1].tick);
  const counts = {};
  const uh = g.e.unitHigh();
  for (let u = 0; u < uh; u++) if (v.uown[u] === me) counts[v.utype[u]] = (counts[v.utype[u]] ?? 0) + 1;
  return {
    tick: g.tick, res: g.res(me).map(Math.floor), pop: g.pop(me), cap: g.popCap(me), age: P.age, ageTimes: P.ageTimes,
    wantAge: P.wantAge, ready: g.ageReady(me), dec: P.dec, techWish: P.techWish, techs: [...P.techs], queue,
    offers: P.offers[0] ?? null, cardsTaken: P.cardsTaken, nextCard: Math.max(0, P.nextCard - g.tick),
    scan: P.ai.lastScan ?? null, counts, alerts: newAlerts, market: g.market.slice(), kind: P.kind, relevo: Boolean(P.relevo),
    defeated: P.defeated,
    players: g.P.map((Q) => ({ id: Q.id, score: Q.score, age: Q.age, defeated: Q.defeated, kind: Q.kind, pop: g.pop(Q.id) })),
    over: g.over, waiting: stalled && online ? waitingFor : null, stallTurn: stalled && online ? g.tick / TURN : null, desync,
    temps: P.temps.length, loot: Boolean(P.loot), techList: techList(P),
  };
}

// Investigaciones: hecha, en curso, disponible (hay edificio y era) o bloqueada.
let techCache = null, techCacheTick = -100;
function techList(P) {
  if (g.tick - techCacheTick < 10 && techCache) return techCache;
  techCacheTick = g.tick;
  const busy = new Set();
  for (let b = 0; b < g.bq.length; b++) for (const it of g.bq[b] ?? []) if (it.kind === "tech" && g.views().bown[b] === P.id) busy.add(it.key);
  const civ = CIV[P.civ];
  techCache = TECHS.map((t) => {
    const done = P.techs.has(t.key);
    const status = done ? "done" : busy.has(t.key) ? "busy" : g.canResearch(P.id, t.key) && g.has(P.id, t.bld) ? "ok" : "locked";
    const name = t.uniqueTech ? civ.techName : t.unique ? `${UNITS[g.uniqueUnit(P.id)]?.name ?? "Unidad única"} de élite` : t.name;
    const desc = t.uniqueTech ? civ.techDesc : t.line ? `${UNITS.find((u) => u.key === t.line[0]).name} → ${UNITS.find((u) => u.key === t.line[1]).name}` : (t.desc ?? "");
    return { key: t.key, name, desc, age: t.age, bld: t.bld, cost: g.techCost(P.id, t.key), status };
  });
  return techCache;
}

export const cardInfo = (key) => CARD[key];
export const buildingInfo = (t) => BUILDINGS[t];
