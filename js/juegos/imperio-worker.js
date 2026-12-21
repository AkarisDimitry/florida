// Hilo de la simulación de «Imperio» (Web Worker de módulo). Corre el mundo a 10 pasos por segundo (por la velocidad
// elegida) y manda a la pantalla, en cada vuelta, una foto compacta de lo que el jugador puede ver: unidades y
// edificios visibles, niebla, casillas que cambiaron, efectos y el estado de su imperio. La pantalla solo dibuja.
//
// En línea funciona por pasos sincronizados (lockstep): el tiempo se reparte en turnos de TURN pasos; las órdenes que
// da el jugador durante el turno n se ejecutan en el turno n + DELAY en todos los navegadores a la vez. Un turno solo
// se ejecuta cuando han llegado los mensajes de ese turno de todos los jugadores humanos (aunque vengan vacíos). La
// red la lleva el hilo principal (imperio-red.js); aquí solo se ordena y se espera.
import { createWorld, loadEngine, TICKS_PER_SECOND, EV, CARD_CLOCK_HZ } from "./imperio-mundo.js";
import { AGES, BUILDINGS, CARD, CIV, SPEEDS, TECH, TECHS, UNITS, villagerJob } from "./imperio-datos.js";
import { commandSummary } from "./imperio-ordenes.js";
import { investmentSummary } from "./imperio-macro.js";
import {footprint} from "./imperio-hex.js";
import { planSummary } from "./imperio-plan.js";

export const TURN = 5;
export const DELAY = 2;
export const turnTicks = speed => speed <= 2 ? TURN : Math.round(TURN * speed / 2);
const HASH_EVERY = 20;     // turnos entre comprobaciones de sincronía
const MAX_STEPS = 40;      // pasos como mucho por vuelta (para no congelar si el navegador se durmió)

let g = null;
let me = 0;                // jugador que mira y manda desde esta pantalla
let viewers = 0;           // jugadores cuya vista comparte (su equipo)
let online = false;
let speed = 1;
let turnSize = TURN;
let paused = false;
let fogOff = false;
let timer = null;
let last = 0;
let budget = 0;
let lastFogTick = -1;
let lastSnapshot = -100;
let lastHud = -100;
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
let boot = null;
const rememberedBuildings=new Map();

const post = (msg, transfer) => self.postMessage(msg, transfer || []);

self.onmessage = async (event) => {
  const m = event.data;
  try {
    if (m.t === "init") await init(m);
    else if (m.t === "cmd") command(m.cmd);
    else if (m.t === "speed" && !online) { speed = SPEEDS.includes(m.v) ? m.v : 1; budget=Math.min(budget,2);last=performance.now();g?.e.setFogInterval(Math.max(2, speed / 2)); }
    else if (m.t === "pause") {
      if(!online){
        paused=Boolean(m.v);budget=0;last=performance.now();
        if(g&&paused){for(const {p,cmd} of solo.splice(0))g.command(p,cmd);snapshot(false,true);}
      }
    }
    else if (m.t === "turn") receive(m.p, m.turn, m.cmds, m.h);
    else if (m.t === "fog") { fogOff = Boolean(m.off); if (fogOff) g.e.revealAll(); }
    else if (m.t === "stop") { clearInterval(timer); timer = null; g = null; }
  } catch (error) {
    post({ t: "error", message: String(error?.message || error) });
  }
};

async function init(m) {
  online=Boolean(m.online);
  speed=SPEEDS.includes(m.speed)?m.speed:1;
  turnSize=online?turnTicks(speed):TURN;
  me=m.me??0;
  historyUntil=Number.isInteger(m.historyUntil)?m.historyUntil:-1;
  if(m.history)for(const row of m.history)storeTurn(row.p,row.turn,row.cmds);
  maxRecv=Math.max(historyUntil,...turnCmds.keys());
  const module=await loadEngine(m.wasm);
  boot={m,module};
  if(online&&m.modernStart&&me===(m.settings.hostSeat??0)){
    // A geometry change must be known before creating the world. Send and
    // persist the normal first lockstep command even before the clock starts.
    const cmds=[{t:"reglas",v:7}];
    storeTurn(me,DELAY,cmds);sentTurn=DELAY;
    post({t:"send",turn:DELAY,cmds,h:null});
  }
  maybeStart();
}
function maybeStart() {
  if(!boot||g)return;
  const {m,module}=boot,host=m.settings.hostSeat??0;
  const first=turnCmds.get(DELAY)?.get(host);
  if(online&&!first&&historyUntil<DELAY&&me!==host)return;
  // Historic matches start under their original rules and apply recorded
  // revisions at the original tick. Geometry revision 6 starts at tick zero.
  const rule=online&&first?.find(c=>c?.t==="reglas"&&[6,7].includes(c.v));
  g=createWorld(module,{...m.settings,speed,modern:!online||Boolean(rule), ...(rule?{revision:rule.v}:{}),
    ruleTick:turnSize*DELAY,externalCardClock:!online,cardGrace:online?(DELAY+1)*turnSize*32/speed:0});
  boot=null;
  g.e.setFogInterval(Math.max(2,speed/2));
  const team=g.P[me]?.team;
  viewers=0;
  for(const P of g.P)if(P.team===team)viewers|=1<<P.id;
  if(m.spectator)viewers=(1<<g.NP)-1;
  g.e.setView(viewers);g.e.updateFog();
  g.e.setFieldBudget(g.N>200000?3:4);
  wasHuman=g.P[me]?.kind==="human";
  const v=g.views();g.newTiles.length=0;
  post({t:"ready",W:g.W,H:g.H,NP:g.NP,me,seed:g.settings.seed,hex:g.hex,
    terr:v.terr.slice(),variants:g.variants?.slice()||null,elevation:g.hex?v.elevation.slice():null,
    players:g.P.map(P=>({id:P.id,name:P.name,civ:P.civ,team:P.team,color:P.color,kind:P.kind,startX:P.startX,startY:P.startY}))});
  last=performance.now();
  timer=setInterval(loop,1000/60);
}

// ---------- órdenes ----------
function command(cmd) {
  if (!g || !cmd || typeof cmd !== "object") return;
  if (!online) {
    if(paused || cmd.t === "carta"){g.command(me,cmd);snapshot(false,true);}
    else solo.push({ p: me, cmd });
    return;
  }
  // sustituido por la máquina: solo puede pedir volver, y lo pide a través del anfitrión
  if (g.P[me]?.kind !== "human") { if (cmd.t === "retomar") post({ t: "ask", cmd: { t: "retomar", p: me } }); return; }
  if (cmd.t === "relevo") {
    // la partida está parada esperando a ese jugador: sus turnos pendientes se sacan de la base de datos (los que no
    // estén iban vacíos) y la orden de relevo sale en el siguiente turno propio
    const cur = Math.floor(g.tick / turnSize);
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
  if (!Number.isInteger(turn)||turn<0)return;
  if(!g){storeTurn(p,turn,cmds);maxRecv=Math.max(maxRecv,turn);maybeStart();return;}
  const cur=Math.floor(g.tick/turnSize);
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
  const elapsed = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.25, elapsed);
  last = now;
  const expired = !online && g.advanceCardTime(elapsed * CARD_CLOCK_HZ);
  if (!paused && !g.over) budget += dt * TICKS_PER_SECOND * speed;
  let steps = 0;
  let stalled = false;
  // detrás de los demás (al volver a entrar o tras una pausa del navegador): se corre a toda velocidad
  // Alcanzar solo el turno que ya ha confirmado el compañero. Si el indicador
  // queda fijo durante toda la vuelta, los dos navegadores se relevan en una
  // carrera de recuperación y aceleran la partida sin respetar el reloj.
  const behind = () => online && maxRecv - Math.floor(g.tick / turnSize) > DELAY + 1;
  const limit = behind() ? 400 : MAX_STEPS;
  while (!paused && (budget >= 1 || behind()) && steps < limit && !g.over) {
    const catchingUp = behind();
    if (!online && steps > 0 && performance.now() - now > 12) break;
    if (online) {
      if (g.tick % turnSize === 0) {
        const turn = g.tick / turnSize;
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
    if (!catchingUp) budget -= 1;
  }
  if (!online && budget > Math.max(2, speed * 2)) budget = Math.max(2, speed * 2);
  if (expired) { lastSnapshot = now; snapshot(stalled,true); }
  else if ((steps > 0 || stalled || !online && paused && g.cardRemaining(me) != null) && (now - lastSnapshot >= 63 || g.over)) {
    lastSnapshot = now;
    snapshot(stalled);
  }
}

// Efectos y casillas de los eventos de este paso (solo lo que se ve).
function collect() {
  const v = g.views();
  const n = g.nev;
  const ev = v.ev;
  const W = g.W;
  const cellIndex=(x,y)=>{const [q,r]=g.tileAt(x,y);return r*W+q;};
  if (g.newTiles.length) { for (const i of g.newTiles) tilesBuf.push(i); g.newTiles.length = 0; }
  for (let i = 0; i < n; i++) {
    const o = i * 8;
    const k = ev[o];
    if (k === EV.TILE) tilesBuf.push(ev[o + 1]);
    else if (k === EV.SHOT || k === EV.MELEE || k === EV.SPLASH || k === EV.DEATH || k === EV.BDEAD || k === EV.BDONE) {
      if (fx.length > 600) continue;
      let x, y;
      if (k === EV.BDONE) {
        [x,y] = g.bcenter(ev[o+1]);
        if (fogOff || v.vis[cellIndex(x,y)] === 2) fx.push(k,x,y,BUILDINGS[ev[o+3]].size,0,0,0,0);
        continue;
      }
      if (k === EV.DEATH || k === EV.BDEAD) { x = ev[o + 4]; y = ev[o + 5]; } else if (k === EV.MELEE) { x = ev[o+3]; y = ev[o+4]; } else { x = ev[o + 1]; y = ev[o + 2]; }
      const t=cellIndex(x,y);
      if (!fogOff && v.vis[t] !== 2) continue;
      fx.push(k, ev[o + 1], ev[o + 2], ev[o + 3], ev[o + 4], ev[o + 5], ev[o + 6], ev[o + 7]);
    }
  }
}

function snapshot(stalled, forceHud = false) {
  const v = g.views();
  const W = g.W;
  const cellIndex=(x,y)=>{const [q,r]=g.tileAt(x,y);return r*W+q;};
  // unidades visibles: id, x, y, tipo, dueño, vida (0-1), ángulo, animación + estado·16
  const uh = g.e.unitHigh();
  const units = new Float32Array(uh * 8);
  let nu = 0;
  for (let u = 0; u < uh; u++) {
    const p = v.uown[u];
    if (p === 255) continue;
    const x = v.ux[u], y = v.uy[u];
    if (!((viewers >> p) & 1) && !fogOff && v.vis[cellIndex(x,y)] !== 2) continue;
    if (v.ustate[u] === 9 || v.ustate[u] === 14) continue;  // dentro de edificio o transporte
    const o = nu * 8;
    units[o] = u; units[o + 1] = x; units[o + 2] = y; units[o + 3] = v.utype[u]; units[o + 4] = p;
    units[o + 5] = v.uhp[u] / Math.max(1, g.P[p] ? unitMaxHp(p, v.utype[u]) : 1);
    const job = v.utype[u] === 0 ? villagerJob(v.ustate[u],v.utask[u],v.ucarryT[u]) : 0;
    units[o + 6] = v.uang[u]; units[o + 7] = v.uanim[u] + v.ustate[u] * 16 + (v.ucarry[u] > 0 ? (v.ucarryT[u] + 1) * 512 : 0) + job * 8192;
    nu++;
  }
  // edificios: id, x, y, tipo, dueño, vida (0-1), progreso, guarnición
  const bh = g.e.buildingHigh();
  const blds=new Float32Array((bh+(g.hex?rememberedBuildings.size:0))*8);
  let nb=0;
  const seenNow=new Set();
  for(let b=0;b<bh;b++){
    if(!v.balive[b])continue;
    const p=v.bown[b],x=v.bx[b],y=v.by[b],type=v.btype[b],key=y*W+x;
    const allied=Boolean((viewers>>p)&1);
    if(!allied&&!fogOff){
      if(g.hex){
        const visible=footprint(BUILDINGS[type].size).some(([dx,dy])=>v.vis[(y+dy)*W+x+dx]===2);
        if(!visible)continue;
      }else if(!v.bseen[b])continue;
    }
    const row=[b,x,y,type,p,v.bhp[b]/Math.max(1,bldMaxHp(p,type)),v.bprog[b],v.bgarr[b]];
    if(g.hex&&!allied){rememberedBuildings.set(key,row);seenNow.add(key);}
    blds.set(row,nb++*8);
  }
  if(g.hex)for(const [key,row] of rememberedBuildings){
    if(seenNow.has(key))continue;
    const [,x,y,type]=row;
    if(fogOff||footprint(BUILDINGS[type].size).some(([dx,dy])=>v.vis[(y+dy)*W+x+dx]===2)){
      rememberedBuildings.delete(key);continue;
    }
    blds.set([-1-key,...row.slice(1)],nb++*8);
  }
  const transfer = [units.buffer, blds.buffer];
  let fog = null;
  if (g.tick - lastFogTick >= 2 || lastFogTick < 0) {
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
  const now = performance.now();
  const withHud = forceHud || now - lastHud >= 150 || g.over || stalled;
  if (withHud) lastHud = now;
  post({
    t: "snap", tick: g.tick, speed, paused, units, nu, blds, nb, fog, tiles, effects, hud: withHud ? hud(stalled) : null,
  }, transfer);
}

const unitMaxHp = (p, t) => g.views().us[(p * g.NUT + t) * 28];
const bldMaxHp = (p, t) => g.views().bs[(p * g.NBT + t) * 16];

// Estado del imperio propio y del resto (lo que la pantalla enseña).
function hud(stalled) {
  const P = g.P[me];
  const v = g.views();
  const queue = [], production=new Map();
  for (let b = 0; b < g.bq.length; b++) {
    const q = g.bq[b];
    if (!q?.length || v.bown[b] !== me || !v.balive[b]) continue;
    const it = q[0];
    for(const [i,item] of q.entries())if(item.kind==="unit"){
      const row=production.get(item.key)||{type:item.key,count:0,active:0,progress:0};
      row.count++;
      if(i===0){row.active++;row.progress=Math.max(row.progress,1-item.left/item.total);}
      production.set(item.key,row);
    }
    queue.push({
      b, bt: v.btype[b], kind: it.kind, key: it.key, left: it.left, total: it.total, more: q.length - 1,
      name: it.kind === "unit" ? UNITS[it.key].name : it.kind === "tech" ? TECH[it.key]?.name : AGES[it.key]?.name,
    });
  }
  const newAlerts = [];
  const all = g.alerts;
  // los avisos se recortan a 200: se sigue por número de paso
  for (const a of all) if (a.seq > alertsSent && (a.p === me || a.kind === "defeat")) newAlerts.push(a);
  if (all.length) alertsSent = Math.max(alertsSent, all[all.length - 1].seq);
  const counts = {};
  const uh = g.e.unitHigh();
  for (let u = 0; u < uh; u++) if (v.uown[u] === me && v.ustate[u] !== 14) counts[v.utype[u]] = (counts[v.utype[u]] ?? 0) + 1;
  return {
    tick: g.tick, res: g.res(me).map(Math.floor), pop: g.pop(me), cap: g.popCap(me), queuedPop: g.modern ? g.queuedPop(me) : 0, age: P.age, ageTimes: P.ageTimes,
    wantAge: P.wantAge, ready: g.ageReady(me), dec: P.dec, techWish: P.techWish, techs: [...P.techs], queue, production:[...production.values()],
    offers: P.offers[0] ?? null, offerId: P.offerId, cardRemaining: g.cardRemaining(me), revision: g.revision, cardsTaken: P.cardsTaken, nextCard: Math.max(0, P.nextCard - g.tick),
    scan: P.ai.lastScan ?? null, counts, alerts: newAlerts, market: g.market.slice(), kind: P.kind, relevo: Boolean(P.relevo),
    defeated: P.defeated, modern: g.modern, expanded: g.expanded, naval: g.naval,
    investment: investmentSummary(g, me), expedition: P.ai.expedition ? { phase: P.ai.expedition.phase, count: P.ai.expedition.party.length } : null,
    city: g.modern ? commandSummary(g, me) : null, plan: planSummary(g, me),
    players: g.P.map((Q) => ({ id: Q.id, score: Q.score, age: Q.age, defeated: Q.defeated, kind: Q.kind, pop: g.pop(Q.id) })),
    over: g.over, waiting: stalled && online ? waitingFor : null, stallTurn: stalled && online ? g.tick / turnSize : null, desync,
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
  techCache = TECHS.filter(t => !t.expanded || g.expanded && g.naval).map((t) => {
    const done = P.techs.has(t.key);
    const status = done ? "done" : busy.has(t.key) ? "busy" : g.canResearch(P.id, t.key,busy) && g.has(P.id, t.bld) ? "ok" : "locked";
    const name = t.uniqueTech ? civ.techName : t.unique ? `${UNITS[g.uniqueUnit(P.id)]?.name ?? "Unique unit"} (Elite)` : t.name;
    const desc = t.uniqueTech ? civ.techDesc : t.line ? `${UNITS.find((u) => u.key === t.line[0]).name} → ${UNITS.find((u) => u.key === t.line[1]).name}` : (t.desc ?? "");
    return { key: t.key, name, desc, age: t.age, bld: t.bld, cost: g.techCost(P.id, t.key), status };
  });
  return techCache;
}

export const cardInfo = (key) => CARD[key];
export const buildingInfo = (t) => BUILDINGS[t];
