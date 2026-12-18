// «Imperio»: estrategia en tiempo real de construir, recolectar y conquistar en la que el imperio se juega solo y tú
// tomas las decisiones grandes (reparto de aldeanos, postura, mezcla de tropas, eras, investigaciones y cartas).
// Mapas grandes con niebla de guerra; el núcleo de la simulación es WebAssembly (fuentes/imperio/motor.ts).
// Modos: contra la máquina (sin conexión) y en línea por equipos o todos contra todos (juego_imperio.sql).
import { state, ctx } from "../state.js";
import { getName } from "../store.js";
import { esc, toast } from "../util.js";
import { AGES, CIVS, CARDS, LEVELS, MAP_SIZES, MAP_TYPES, PLAYER_COLORS, POP_LIMITS, TIME_LIMITS } from "./imperio-datos.js";
import * as red from "./imperio-red.js";

export const meta = {
  id: "imperio", title: "Imperio", emoji: "🏰", solo: true,
  blurb: "Estrategia en tiempo real que se juega sola: tú decides la economía, el ejército, las eras y las cartas",
};
export const available = () => true;

const WASM = new URL("./imperio-motor.wasm", import.meta.url).href;
const SAVE = "imperio-config";
const DELAY = 2;

const S = {
  active: false, screen: "home", mode: "solo", list: [], net: "idle", listAt: 0, poll: null, row: null, game: null, busy: false,
  cfg: loadCfg(),
};
const sb = () => ctx.store?.sb;
const me = () => ctx.store?.user?.id;
const canOnline = () => Boolean(sb() && me() && state.member && !state.offline && ctx.store?.mode === "supabase");
const paint = () => { if (S.active) ctx.actions.render(); };

function defaultCfg() {
  return {
    size: 192, mapType: "pradera", popLimit: 200, timeLimit: 0, speed: 1,
    seats: [
      { kind: "human", civ: "silvanos", team: 0, level: "normal" },
      { kind: "ai", civ: "estepa", team: 1, level: "normal" },
    ],
  };
}
function loadCfg() {
  try {
    const c = JSON.parse(localStorage.getItem(SAVE) || "null");
    if (c && Array.isArray(c.seats) && c.seats.length >= 2) return { ...defaultCfg(), ...c };
  } catch { /* configuración corrupta: la de siempre */ }
  return defaultCfg();
}
const saveCfg = () => { try { localStorage.setItem(SAVE, JSON.stringify(S.cfg)); } catch { /* sin almacenamiento */ } };

// ---------- vistas ----------
const civOptions = (sel) => CIVS.map((c) => `<option value="${c.key}"${c.key === sel ? " selected" : ""}>${c.emblem} ${esc(c.name)}</option>`).join("");
const levelOptions = (sel) => LEVELS.map((l) => `<option value="${l.key}"${l.key === sel ? " selected" : ""}>${esc(l.name)}</option>`).join("");
const teamOptions = (sel, n) => Array.from({ length: Math.max(2, n) }, (_, i) => `<option value="${i}"${i === sel ? " selected" : ""}>Equipo ${i + 1}</option>`).join("");
const pick = (key, value, label, current) => `<button type="button" class="imp-pick" data-action="imperio-opt" data-key="${key}" data-value="${value}" aria-pressed="${String(current) === String(value)}">${label}</button>`;

function renderHome() {
  const online = canOnline();
  const mine = S.list.filter((r) => r.imperio_seats?.some((s) => s.user_id === me()) && r.status !== "finished");
  const open = S.list.filter((r) => r.status === "lobby" && !r.imperio_seats?.some((s) => s.user_id === me()));
  const listRow = (r, action, label) => {
    const humans = r.imperio_seats.filter((s) => s.kind === "human").map((s) => s.name).join(", ");
    const free = r.imperio_seats.filter((s) => s.kind === "open").length;
    return `<li><span><strong>${esc(mapName(r.size))} · ${esc(typeName(r.map_type))} · ${r.imperio_seats.length} jugadores</strong>
      <small>${esc(humans)}${free ? ` · ${free} libre${free > 1 ? "s" : ""}` : ""} · ${r.status === "playing" ? "en juego" : "esperando"}</small></span>
      <button type="button" class="btn small primary" data-action="${action}" data-id="${r.id}">${label}</button></li>`;
  };
  return `<div class="imp-home">
    <div class="imp-hero"><span class="imp-hero-emoji" aria-hidden="true">🏰</span><div>
      <h3>Construye, recolecta y conquista</h3>
      <p>Tus aldeanos y soldados se mueven solos. Tú decides el reparto de la economía, cuándo avanzar de era, qué tropas entrenar, a quién atacar y qué carta elegir cada 4 minutos.</p></div></div>
    <div class="imp-modes">
      <button type="button" class="imp-mode" data-action="imperio-setup" data-mode="solo"><span aria-hidden="true">🤖</span><span><strong>Contra la máquina</strong><small>Sin conexión, de 2 a 8 imperios, tres niveles</small></span></button>
      <button type="button" class="imp-mode" data-action="imperio-setup" data-mode="online" ${online && S.net !== "missing" ? "" : "disabled"}><span aria-hidden="true">🌐</span><span><strong>En línea</strong><small>${online ? S.net === "missing" ? "Falta instalar juego_imperio.sql" : "En equipo contra la máquina o unos contra otros" : "Necesita conexión y la base de datos del viaje"}</small></span></button>
    </div>
    ${mine.length ? `<section class="imp-online"><h4>Tus partidas</h4><ul class="imp-list">${mine.map((r) => listRow(r, "imperio-open", r.status === "playing" ? "Volver" : "Abrir")).join("")}</ul></section>` : ""}
    ${open.length ? `<section class="imp-online"><h4>Partidas abiertas</h4><ul class="imp-list">${open.map((r) => listRow(r, "imperio-open", "Ver")).join("")}</ul></section>` : ""}
    <details class="imp-rules"><summary>Cómo se juega</summary>${rulesHtml()}</details>
    <details class="imp-rules"><summary>Las cinco civilizaciones</summary>${CIVS.map((c) => `<div class="imp-civ"><strong>${c.emblem} ${esc(c.name)}</strong><small>${esc(c.blurb)}</small>
      <ul>${c.bonuses.map((b) => `<li>${esc(b)}</li>`).join("")}<li>Técnica única: ${esc(c.techName)} (${esc(c.techDesc)})</li></ul></div>`).join("")}</details>
    <p class="imp-note">Funciona en el móvil, pero un mapa enorme con 8 imperios va mejor en un ordenador o una tableta.</p>
  </div>`;
}

const mapName = (size) => MAP_SIZES.find((m) => m.size === size)?.name ?? `${size}²`;
const typeName = (key) => MAP_TYPES.find((m) => m.key === key)?.name ?? key;

function rulesHtml() {
  return `<ul>
    <li><strong>Economía</strong>: repartes los aldeanos entre comida, madera, oro y piedra. El mayordomo caza, recoge bayas, planta granjas, construye casas y depósitos y huye al centro urbano si atacan.</li>
    <li><strong>Eras</strong>: ${AGES.slice(1).map((a) => `${esc(a.short)} (${a.cost.map((c, i) => (c ? `${c} ${["comida", "madera", "oro", "piedra"][i]}` : "")).filter(Boolean).join(" y ")})`).join(", ")}. Cada una pide dos edificios de la anterior.</li>
    <li><strong>Ejército</strong>: eliges la postura (crecer, defender, atacar), la mezcla de infantería, arqueros, caballería y asedio, y un objetivo en el mapa. Lanceros contra caballería, hostigadores contra arqueros, arietes contra edificios: los números y bonificaciones siguen el género.</li>
    <li><strong>Cartas</strong>: ${CARDS.length} cartas, ${CIVS.length * 2} de ellas propias de una civilización. Cada 4 minutos y al subir de era eliges una de tres.</li>
    <li><strong>Victoria</strong>: destruye los edificios y aldeanos enemigos. Con límite de tiempo gana la puntuación más alta.</li>
  </ul>`;
}

function renderSetup() {
  const c = S.cfg;
  const online = S.mode === "online";
  const row = S.row;
  const isHost = !row || row.host_id === me();
  const seats = row ? row.imperio_seats : c.seats.map((s, i) => ({ ...s, seat: i }));
  const n = seats.length;
  const sizes = MAP_SIZES.map((m) => pick("size", m.size, `${m.name}<small>${m.size}×${m.size}</small>`, row ? row.size : c.size)).join("");
  const types = MAP_TYPES.map((m) => pick("mapType", m.key, `${m.name}<small>${m.desc}</small>`, row ? row.map_type : c.mapType)).join("");
  const pops = POP_LIMITS.map((p) => pick("popLimit", p, `${p}`, row ? row.pop_limit : c.popLimit)).join("");
  const times = TIME_LIMITS.map((t) => pick("timeLimit", t, t ? `${t} min` : "Sin límite", row ? row.time_limit : c.timeLimit)).join("");
  const seatRow = (s, i) => {
    const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
    const mineSeat = s.user_id && s.user_id === me();
    let who;
    if (!online) who = i === 0 ? `<strong>Tú</strong>` : `<select data-imp-seat="${i}" data-field="kind"><option value="ai" selected>Máquina</option></select>`;
    else if (s.kind === "human") who = `<strong>${esc(s.name || "Viajero")}${mineSeat ? " (tú)" : ""}</strong>`;
    else if (isHost) who = `<select data-imp-seat="${i}" data-field="kind"><option value="open"${s.kind === "open" ? " selected" : ""}>Libre (viajero)</option><option value="ai"${s.kind === "ai" ? " selected" : ""}>Máquina</option></select>`;
    else who = s.kind === "open" ? `<button type="button" class="btn small primary" data-action="imperio-sit" data-seat="${i}">Sentarme aquí</button>` : "Máquina";
    const canCiv = online ? (mineSeat || (isHost && s.kind !== "human")) : true;
    const civ = canCiv ? `<select data-imp-seat="${i}" data-field="civ">${civOptions(s.civ)}</select>` : `<span>${esc(CIVS.find((x) => x.key === s.civ)?.name ?? "")}</span>`;
    const team = isHost ? `<select data-imp-seat="${i}" data-field="team">${teamOptions(s.team, n)}</select>` : `<span>Equipo ${s.team + 1}</span>`;
    const level = s.kind === "ai" || (!online && i > 0) ? (isHost ? `<select data-imp-seat="${i}" data-field="level">${levelOptions(s.level)}</select>` : `<span>${esc(LEVELS.find((l) => l.key === s.level)?.name ?? "")}</span>`) : "";
    const remove = isHost && i > 1 && (!online || s.kind !== "human" || !row) ? `<button type="button" class="btn small" data-action="imperio-seat-del" data-seat="${i}" aria-label="Quitar">✕</button>` : "";
    return `<li class="imp-seat"><i class="imp-swatch" style="background:${color}"></i>${who}${civ}${team}${level}${remove}</li>`;
  };
  const head = online ? (row ? `Partida en línea · código ${esc(row.code)}` : "Nueva partida en línea") : "Contra la máquina";
  const canStart = !online || (row && isHost && !seats.some((s) => s.kind === "open") && seats.filter((s) => s.kind === "human").length >= 2);
  const startLabel = online ? (row ? "Empezar la partida" : "Crear la sala") : "Empezar";
  return `<div class="imp-setup">
    <div class="imp-setup-head"><button type="button" class="btn small" data-action="imperio-home">‹ Imperio</button><h3>${head}</h3></div>
    ${online && row ? `<p class="imp-note">${isHost ? "Los demás viajeros ven esta sala en «Partidas abiertas» y eligen un puesto libre. Cuando estén todos, empieza." : "Elige un puesto libre y tu civilización. La partida empieza cuando el anfitrión la lance."}</p>` : ""}
    <section><h4>Jugadores</h4><ul class="imp-seats">${seats.map(seatRow).join("")}</ul>
      ${isHost && n < 8 ? `<button type="button" class="btn small" data-action="imperio-seat-add">＋ Añadir ${online ? "puesto" : "imperio"}</button>` : ""}
      ${online && !isHost && row && !seats.some((s) => s.user_id === me()) ? "" : ""}</section>
    <section ${isHost ? "" : 'class="is-readonly"'}><h4>Mapa</h4><div class="imp-picks">${sizes}</div><div class="imp-picks">${types}</div></section>
    <section ${isHost ? "" : 'class="is-readonly"'}><h4>Población máxima</h4><div class="imp-picks">${pops}</div>
      <h4>Tiempo</h4><div class="imp-picks">${times}</div>
      ${online ? `<h4>Velocidad</h4><div class="imp-picks">${pick("speed", 1, "Normal", row ? row.speed : c.speed)}${pick("speed", 2, "Rápida ×2", row ? row.speed : c.speed)}</div>` : ""}</section>
    <div class="imp-setup-actions">
      ${isHost ? `<button type="button" class="btn primary" data-action="imperio-start" ${canStart || (online && !row) ? "" : "disabled"}>${startLabel}</button>` : ""}
      ${online && row ? `<button type="button" class="btn" data-action="imperio-leave">${isHost ? "Cerrar la sala" : "Salir de la sala"}</button>` : ""}
    </div>
    ${online && row && isHost && !canStart ? `<p class="imp-note">Para empezar no puede quedar ningún puesto libre (pásalo a «Máquina») y hacen falta al menos dos viajeros.</p>` : ""}
  </div>`;
}

export function render() {
  if (S.screen === "setup") return renderSetup();
  return renderHome();
}

// ---------- partida ----------
async function launch({ settings, me: seat, online, row, rejoin }) {
  if (S.game) return;
  const { playImperio } = await import("./imperio-partida.js");
  let net = null;
  if (online) {
    net = red.connect(sb(), row, seat, { host: row.host_id === me() });
    if (rejoin) {
      toast("Recuperando la partida…");
      await new Promise((r) => setTimeout(r, 2500));
      const others = row.imperio_seats.filter((s) => s.kind === "human" && s.seat !== seat).map((s) => net.latest.get(s.seat)).filter((t) => t != null);
      const rows = await red.history(sb(), row.id);
      const maxDb = rows.reduce((m, r) => Math.max(m, r.turn), -1);
      const current = others.length ? Math.min(...others) - DELAY : maxDb + 1;
      net.history = rows;
      net.historyUntil = Math.max(-1, current - 1);
    }
  }
  stopPolls();
  let finished = false;
  S.game = playImperio({
    wasm: WASM, settings, me: seat, online, net,
    onEnd: (res) => {
      if (online && !finished) { finished = true; red.finishMatch(sb(), row.id, { team: res.over.team, reason: res.over.reason, tick: res.over.tick }).catch(() => {}); }
    },
    onExit: () => { S.game = null; if (S.active) { startPolls(); loadList(); paint(); } },
  });
}

function soloSettings() {
  const c = S.cfg;
  const name = getName() || "Tú";
  let ai = 0;
  return {
    seed: (Math.random() * 2147483646 | 0) + 1, size: c.size, mapType: c.mapType, popLimit: c.popLimit, timeLimit: c.timeLimit, speed: 1,
    players: c.seats.map((s, i) => ({ name: i === 0 ? name : `Máquina ${++ai}`, civ: s.civ, team: s.team, kind: i === 0 ? "human" : "ai", level: s.level })),
  };
}

// ---------- red ----------
async function loadList() {
  if (!canOnline()) return;
  try { S.list = await red.listMatches(sb()); S.net = "ready"; } catch (err) { S.net = red.missingTable(err) ? "missing" : "error"; }
  S.listAt = Date.now();
  paint();
}
async function refreshRow() {
  if (!S.row) return;
  try {
    const row = await red.getMatch(sb(), S.row.id);
    if (!row || row.status === "closed") { S.row = null; S.screen = "home"; toast("La sala se cerró."); loadList(); return; }
    // no se pisa un desplegable que el usuario tiene abierto
    if (document.activeElement?.matches?.("select[data-imp-seat]")) return;
    S.row = row;
    if (row.status === "playing") {
      const seat = row.imperio_seats.find((s) => s.user_id === me());
      if (seat && !S.game) await launch({ settings: red.settingsOf(row), me: seat.seat, online: true, row, rejoin: false });
    }
    paint();
  } catch (err) { console.error(err); }
}
function startPolls() {
  stopPolls();
  S.poll = setInterval(() => {
    if (S.game) return;
    if (S.row && S.screen === "setup") refreshRow();
    else if (S.screen === "home" && Date.now() - S.listAt > 15000) loadList();
  }, 2500);
}
function stopPolls() { clearInterval(S.poll); S.poll = null; }

const guard = (fn) => async (data) => {
  if (S.busy) return;
  S.busy = true;
  try { await fn(data); } catch (err) { console.error(err); toast(err.message || "Algo salió mal."); } finally { S.busy = false; paint(); }
};

// Puestos tal como los manda el anfitrión (los humanos se identifican en la base de datos).
const seatsPayload = (seats) => seats.map((s) => ({ kind: s.kind, civ: s.civ, team: s.team, level: s.level || "normal" }));
const cfgOf = (row) => ({ size: row.size, mapType: row.map_type, popLimit: row.pop_limit, timeLimit: row.time_limit, speed: row.speed });

async function pushRow(change) {
  const row = S.row;
  const cfg = { ...cfgOf(row), ...(change.cfg || {}) };
  const seats = change.seats || row.imperio_seats.map((s) => ({ ...s }));
  await red.updateMatch(sb(), row.id, cfg, seatsPayload(seats), getName() || "Viajero");
  S.row = await red.getMatch(sb(), row.id);
}

export const actions = {
  "imperio-home": guard(async () => {
    if (S.row && S.row.status === "lobby") { /* sigue sentado: la sala aparece en «Tus partidas» */ }
    S.row = null; S.screen = "home"; loadList();
  }),
  "imperio-setup": ({ mode }) => {
    S.mode = mode === "online" && canOnline() ? "online" : "solo";
    S.row = null;
    S.screen = "setup";
    if (S.mode === "online") {
      // en línea, los demás puestos empiezan libres
      S.cfg.seats = S.cfg.seats.map((s, i) => ({ ...s, kind: i === 0 ? "human" : s.kind === "ai" && S.cfg.seats.length > 2 ? "ai" : "open" }));
    } else S.cfg.seats = S.cfg.seats.map((s, i) => ({ ...s, kind: i === 0 ? "human" : "ai" }));
    paint();
  },
  "imperio-opt": guard(async ({ key, value }) => {
    const v = ["size", "popLimit", "timeLimit", "speed"].includes(key) ? Number(value) : value;
    if (S.row) { if (S.row.host_id === me()) await pushRow({ cfg: { [key]: v } }); return; }
    S.cfg[key] = v;
    saveCfg();
  }),
  "imperio-seat-add": guard(async () => {
    const seats = S.row ? S.row.imperio_seats.map((s) => ({ ...s })) : S.cfg.seats;
    if (seats.length >= 8) return;
    const used = new Set(seats.map((s) => s.civ));
    const civ = CIVS.find((c) => !used.has(c.key))?.key ?? CIVS[seats.length % CIVS.length].key;
    const seat = { kind: S.mode === "online" ? "open" : "ai", civ, team: seats.length % 2, level: "normal" };
    if (S.row) await pushRow({ seats: [...seats, seat] });
    else { S.cfg.seats.push(seat); saveCfg(); }
  }),
  "imperio-seat-del": guard(async ({ seat }) => {
    const i = Number(seat);
    if (S.row) { await pushRow({ seats: S.row.imperio_seats.filter((s) => s.seat !== i) }); return; }
    if (i > 0 && S.cfg.seats.length > 2) { S.cfg.seats.splice(i, 1); saveCfg(); }
  }),
  "imperio-sit": guard(async ({ seat }) => {
    const civ = CIVS[0].key;
    await red.joinMatch(sb(), S.row.id, Number(seat), getName() || "Viajero", civ);
    S.row = await red.getMatch(sb(), S.row.id);
  }),
  "imperio-open": guard(async ({ id }) => {
    const row = await red.getMatch(sb(), id);
    if (!row || row.status === "closed") { toast("Esa partida ya no existe."); loadList(); return; }
    const seat = row.imperio_seats.find((s) => s.user_id === me());
    if (row.status === "playing" || row.status === "finished") {
      if (!seat) { toast("Esa partida ya empezó."); return; }
      if (row.status === "finished") { toast("Esa partida ya terminó."); return; }
      await launch({ settings: red.settingsOf(row), me: seat.seat, online: true, row, rejoin: true });
      return;
    }
    S.mode = "online"; S.row = row; S.screen = "setup";
  }),
  "imperio-leave": guard(async () => {
    if (!S.row) return;
    await red.leaveMatch(sb(), S.row.id);
    S.row = null; S.screen = "home";
    loadList();
  }),
  "imperio-start": guard(async () => {
    if (S.mode !== "online") { saveCfg(); await launch({ settings: soloSettings(), me: 0, online: false }); return; }
    if (!S.row) {
      const row = await red.createMatch(sb(), S.cfg, seatsPayload(S.cfg.seats), getName() || "Viajero");
      S.row = await red.getMatch(sb(), row.id);
      saveCfg();
      toast(`Sala creada (código ${row.code}). Aparece en «Partidas abiertas».`);
      return;
    }
    const row = await red.startMatch(sb(), S.row.id);
    S.row = await red.getMatch(sb(), row.id);
    const seat = S.row.imperio_seats.find((s) => s.user_id === me());
    await launch({ settings: red.settingsOf(S.row), me: seat.seat, online: true, row: S.row, rejoin: false });
  }),
};

// Desplegables de los puestos (civilización, equipo, nivel, tipo).
export async function onChange(event) {
  const el = event.target;
  if (!el.matches?.("select[data-imp-seat]")) return false;
  const i = Number(el.dataset.impSeat);
  const field = el.dataset.field;
  const value = field === "team" ? Number(el.value) : el.value;
  await guard(async () => {
    if (S.row) {
      const mine = S.row.imperio_seats.find((s) => s.seat === i)?.user_id === me();
      if (mine && field === "civ") { await red.joinMatch(sb(), S.row.id, i, getName() || "Viajero", value); S.row = await red.getMatch(sb(), S.row.id); return; }
      if (S.row.host_id !== me()) return;
      await pushRow({ seats: S.row.imperio_seats.map((s) => (s.seat === i ? { ...s, [field]: value } : { ...s })) });
      return;
    }
    const s = S.cfg.seats[i];
    if (!s) return;
    s[field] = value;
    saveCfg();
  })();
  return true;
}
export const onSubmit = async () => false;
export const onInput = async () => false;

// ---------- ciclo de vida ----------
export function enter() {
  S.active = true;
  startPolls();
  loadList();
}
export function leave() {
  S.active = false;
  stopPolls();
}
export async function peek() {
  if (!canOnline() || Date.now() - S.listAt < 15000) return;
  await loadList();
}
export function badge() {
  const uid = me();
  if (S.net !== "ready" || !uid) return "";
  const playing = S.list.filter((r) => r.status === "playing" && r.imperio_seats?.some((s) => s.user_id === uid)).length;
  if (playing) return playing === 1 ? "1 partida en juego" : `${playing} partidas en juego`;
  const open = S.list.filter((r) => r.status === "lobby" && r.imperio_seats?.some((s) => s.kind === "open") && !r.imperio_seats.some((s) => s.user_id === uid)).length;
  return open ? (open === 1 ? "1 sala abierta" : `${open} salas abiertas`) : "";
}
export function summary() {
  const done = S.list.filter((r) => r.status === "finished" && r.result);
  if (!done.length) return null;
  return {
    lines: done.slice(0, 6).map((r) => {
      const winners = r.imperio_seats.filter((s) => s.team === r.result.team).map((s) => (s.kind === "human" ? s.name : "la máquina"));
      return `Imperio (${mapName(r.size)}): ganó ${[...new Set(winners)].join(" y ") || "nadie"}${r.result.reason === "tiempo" ? " por puntos" : " por conquista"}.`;
    }),
    highlights: [{ label: "Partidas de Imperio", value: String(done.length) }],
    images: [],
  };
}
