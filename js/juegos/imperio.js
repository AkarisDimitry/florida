// «Imperio»: estrategia en tiempo real de construir, recolectar y conquistar con un mayordomo que ejecuta la estrategia
// y órdenes directas de tropas, obras y entrenamiento.
// Mapas grandes con niebla de guerra; el núcleo de la simulación es WebAssembly (fuentes/imperio/motor.ts).
// Modos: contra la máquina (sin conexión) y en línea por equipos o todos contra todos (juego_imperio.sql).
import { state, ctx } from "../state.js";
import { getName } from "../store.js";
import { esc, toast } from "../util.js";
import { AGES, CIVS, CARDS, LEVELS, MAP_SIZES, MAP_TYPES, PLAYER_COLORS, POP_LIMITS, SPEEDS, TIME_LIMITS } from "./imperio-datos.js";
import * as red from "./imperio-red.js";

export const meta = {
  id: "imperio", title: "Empire", emoji: "🏰", solo: true,
  blurb: "Medieval real-time strategy · command your troops, build cities and grow your empire",
};
export const available = () => true;

const WASM = new URL("./imperio-motor.wasm", import.meta.url).href;
const SAVE = "imperio-config";
const DELAY = 2;

const S = {
  active: false, screen: "home", mode: "solo", list: [], net: "idle", listAt: 0, poll: null, row: null, game: null, busy: false,
  cfg: loadCfg(),
  expandedMaps: null,
};
const sb = () => ctx.store?.sb;
const me = () => ctx.store?.user?.id;
const canOnline = () => Boolean(sb() && me() && state.member && !state.offline && ctx.store?.mode === "supabase");
const paint = () => { if (S.active) ctx.actions.render(); };

function defaultCfg() {
  return {
    size: 192, mapType: "arabia", popLimit: 200, timeLimit: 0, speed: 2, soloSpeed: 8, revision: 3, seed: "",
    seats: [
      { kind: "human", civ: "silvanos", team: 0, level: "normal" },
      { kind: "ai", civ: "estepa", team: 1, level: "normal" },
    ],
  };
}
function loadCfg() {
  try {
    const c = JSON.parse(localStorage.getItem(SAVE) || "null");
    if (c && Array.isArray(c.seats) && c.seats.length >= 2) return { ...defaultCfg(), ...c, ...(c.revision === 3 ? {} : { timeLimit: 0, soloSpeed: 8, revision: 3 }) };
  } catch { /* configuración corrupta: la de siempre */ }
  return defaultCfg();
}
const saveCfg = () => { try { localStorage.setItem(SAVE, JSON.stringify(S.cfg)); } catch { /* sin almacenamiento */ } };

// ---------- vistas ----------
const civOptions = (sel) => CIVS.map((c) => `<option value="${c.key}"${c.key === sel ? " selected" : ""}>${c.emblem} ${esc(c.name)}</option>`).join("");
const levelOptions = (sel) => LEVELS.map((l) => `<option value="${l.key}"${l.key === sel ? " selected" : ""}>${esc(l.name)}</option>`).join("");
const teamOptions = (sel, n) => Array.from({ length: Math.max(2, n) }, (_, i) => `<option value="${i}"${i === sel ? " selected" : ""}>Team ${i + 1}</option>`).join("");
const pick = (key, value, label, current) => `<button type="button" class="imp-pick" data-action="imperio-opt" data-key="${key}" data-value="${value}" aria-pressed="${String(current) === String(value)}">${label}</button>`;

function renderHome() {
  const online = canOnline();
  const mine = S.list.filter((r) => r.imperio_seats?.some((s) => s.user_id === me()) && r.status !== "finished");
  const open = S.list.filter((r) => r.status === "lobby" && !r.imperio_seats?.some((s) => s.user_id === me()));
  const listRow = (r, action, label) => {
    const humans = r.imperio_seats.filter((s) => s.kind === "human").map((s) => s.name).join(", ");
    const free = r.imperio_seats.filter((s) => s.kind === "open").length;
    return `<li><span><strong>${esc(mapName(r.size))} · ${esc(typeName(r.map_type))} · ${r.imperio_seats.length} players</strong>
      <small>${esc(humans)}${free ? ` · ${free} open` : ""} · ${r.status === "playing" ? "in progress" : "waiting"}</small></span>
      <button type="button" class="btn small primary" data-action="${action}" data-id="${r.id}">${label}</button></li>`;
  };
  return `<div class="imp-home">
    <div class="imp-hero"><span class="imp-hero-emoji" aria-hidden="true">🏰</span><div>
      <h3>Build, gather and conquer</h3>
      <p>Direct the economy, cities and armies in real time. Shape your army composition, expand your empire and choose powerful illustrated cards.</p></div></div>
    <div class="imp-modes">
      <button type="button" class="imp-mode" data-action="imperio-setup" data-mode="solo"><span aria-hidden="true">🤖</span><span><strong>Against AI</strong><small>Offline · 2–8 empires, three difficulty levels</small></span></button>
      <button type="button" class="imp-mode" data-action="imperio-setup" data-mode="online" ${online && S.net !== "missing" ? "" : "disabled"}><span aria-hidden="true">🌐</span><span><strong>Online</strong><small>${online ? S.net === "missing" ? "Requires the game database update" : "Cooperative or competitive multiplayer" : "Requires a connection and account"}</small></span></button>
    </div>
    ${mine.length ? `<section class="imp-online"><h4>Your matches</h4><ul class="imp-list">${mine.map((r) => listRow(r, "imperio-open", r.status === "playing" ? "Rejoin" : "Open")).join("")}</ul></section>` : ""}
    ${open.length ? `<section class="imp-online"><h4>Open matches</h4><ul class="imp-list">${open.map((r) => listRow(r, "imperio-open", "View")).join("")}</ul></section>` : ""}
    <details class="imp-rules"><summary>How to play</summary>${rulesHtml()}</details>
    <details class="imp-rules"><summary>The five civilizations</summary>${CIVS.map((c) => `<div class="imp-civ"><strong>${c.emblem} ${esc(c.name)}</strong><small>${esc(c.blurb)}</small>
      <ul>${c.bonuses.map((b) => `<li>${esc(b)}</li>`).join("")}<li>Unique technology: ${esc(c.techName)} (${esc(c.techDesc)})</li></ul></div>`).join("")}</details>
    <p class="imp-note">Large eight-empire maps run best on a desktop or tablet.</p>
  </div>`;
}

const mapName = (size) => MAP_SIZES.find((m) => m.size === size)?.name ?? `${size}²`;
const typeName = (key) => MAP_TYPES.find((m) => m.key === key)?.name ?? key;

function rulesHtml() {
  return `<ul>
    <li><strong>Plan and Economy</strong> · choose your production targets, investment, reserves and worker distribution.</li>
    <li><strong>City</strong> · set building quotas and construction priorities, or place buildings directly.</li>
    <li><strong>Army</strong> · choose an exact composition, stance and tactical commands. Spearmen counter cavalry, skirmishers counter archers, rams destroy buildings.</li>
    <li><strong>Technology</strong> · research upgrades and enter the next age. Each age requires two buildings from the previous one.</li>
    <li><strong>Cards</strong> · ${CARDS.length} illustrated cards, including ${CIVS.length*2} civilization-specific cards. Each offer gives you four real seconds to choose one of three.</li>
    <li><strong>Victory</strong> · destroy enemy buildings and villagers, or earn the highest score before the time limit.</li>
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
  const mapTypes = online && S.expandedMaps === false ? MAP_TYPES.filter(m => ["pradera","bosque","lagos"].includes(m.key)) : MAP_TYPES;
  const types = mapTypes.map((m) => pick("mapType", m.key, `${m.name}<small>${m.desc}</small>`, row ? row.map_type : c.mapType)).join("");
  const pops = POP_LIMITS.map((p) => pick("popLimit", p, `${p}`, row ? row.pop_limit : c.popLimit)).join("");
  const times = TIME_LIMITS.map((t) => pick("timeLimit", t, t ? `${t} min` : "Conquest ∞", row ? row.time_limit : c.timeLimit)).join("");
  const seatRow = (s, i) => {
    const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
    const mineSeat = s.user_id && s.user_id === me();
    let who;
    if (!online) who = i === 0 ? `<strong>You</strong>` : `<select data-imp-seat="${i}" data-field="kind"><option value="ai" selected>AI</option></select>`;
    else if (s.kind === "human") who = `<strong>${esc(s.name || "Player")}${mineSeat ? " (you)" : ""}</strong>`;
    else if (isHost) who = `<select data-imp-seat="${i}" data-field="kind"><option value="open"${s.kind === "open" ? " selected" : ""}>Open (player)</option><option value="ai"${s.kind === "ai" ? " selected" : ""}>AI</option></select>`;
    else who = s.kind === "open" ? `<button type="button" class="btn small primary" data-action="imperio-sit" data-seat="${i}">Join this seat</button>` : "AI";
    const canCiv = online ? (mineSeat || (isHost && s.kind !== "human")) : true;
    const civ = canCiv ? `<select data-imp-seat="${i}" data-field="civ">${civOptions(s.civ)}</select>` : `<span>${esc(CIVS.find((x) => x.key === s.civ)?.name ?? "")}</span>`;
    const team = isHost ? `<select data-imp-seat="${i}" data-field="team">${teamOptions(s.team, n)}</select>` : `<span>Team ${s.team + 1}</span>`;
    const level = s.kind === "ai" || (!online && i > 0) ? (isHost ? `<select data-imp-seat="${i}" data-field="level">${levelOptions(s.level)}</select>` : `<span>${esc(LEVELS.find((l) => l.key === s.level)?.name ?? "")}</span>`) : "";
    const remove = isHost && i > 1 && (!online || s.kind !== "human" || !row) ? `<button type="button" class="btn small" data-action="imperio-seat-del" data-seat="${i}" aria-label="Remove">✕</button>` : "";
    return `<li class="imp-seat"><i class="imp-swatch" style="background:${color}"></i>${who}${civ}${team}${level}${remove}</li>`;
  };
  const head = online ? (row ? `Online match · code ${esc(row.code)}` : "New online match") : "Against AI";
  const canStart = !online || (row && isHost && !seats.some((s) => s.kind === "open") && seats.filter((s) => s.kind === "human").length >= 2);
  const startLabel = online ? (row ? "Start match" : "Create lobby") : "Start";
  return `<div class="imp-setup">
    <div class="imp-setup-head"><button type="button" class="btn small" data-action="imperio-home">‹ Empire</button><h3>${head}</h3></div>
    ${online && row ? `<p class="imp-note">${isHost ? "Other players can find this lobby under Open matches and join a seat. Start when everyone is ready." : "Choose an open seat and civilization. The host starts the match."}</p>` : ""}
    <section><h4>Players</h4><p class="imp-note">AI difficulty changes decisions and reactions. Everyone uses the same resources and rates for their civilization.</p><ul class="imp-seats">${seats.map(seatRow).join("")}</ul>
      ${isHost && n < 8 ? `<button type="button" class="btn small" data-action="imperio-seat-add">＋ Add ${online ? "seat" : "empire"}</button>` : ""}
      ${online && !isHost && row && !seats.some((s) => s.user_id === me()) ? "" : ""}</section>
    <section ${isHost ? "" : 'class="is-readonly"'}><h4>Map</h4><div class="imp-picks">${sizes}</div><div class="imp-picks">${types}</div>${online && S.expandedMaps === false ? '<p class="imp-note">The five new online maps require the database update. They are available offline.</p>' : ""}${online ? row ? `<small class="imp-note">Map seed · ${row.seed}</small>` : "" : `<label class="imp-seed">Map seed <input type="number" min="1" max="2147483647" step="1" data-imp-seed placeholder="Random" value="${esc(c.seed ?? "")}"></label>`}</section>
    <section ${isHost ? "" : 'class="is-readonly"'}><h4>Population limit</h4><div class="imp-picks">${pops}</div>
      <h4>Duration</h4><div class="imp-picks">${times}</div>
      <h4>Speed</h4><div class="imp-picks">${(online && S.expandedMaps === false ? [1, 2] : SPEEDS).map(v => pick(online ? "speed" : "soloSpeed", v, v === 1 ? "Normal" : `×${v}`, online ? row?.speed ?? c.speed : c.soloSpeed)).join("")}</div></section>
    <div class="imp-setup-actions">
      ${isHost ? `<button type="button" class="btn primary" data-action="imperio-start" ${canStart || (online && !row) ? "" : "disabled"}>${startLabel}</button>` : ""}
      ${online && row ? `<button type="button" class="btn" data-action="imperio-leave">${isHost ? "Close lobby" : "Leave lobby"}</button>` : ""}
    </div>
    ${online && row && isHost && !canStart ? `<p class="imp-note">Fill all open seats with players or AI and have at least two human players before starting.</p>` : ""}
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
      toast("Rejoining match…");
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
    wasm: WASM, settings, me: seat, online, net, modernStart: online && net.isHost && !rejoin,
    onEnd: (res) => {
      if (online && !finished) { finished = true; red.finishMatch(sb(), row.id, { team: res.over.team, reason: res.over.reason, tick: res.over.tick }).catch(() => {}); }
    },
    onExit: () => { S.game = null; if (S.active) { startPolls(); loadList(); paint(); } },
  });
}

function soloSettings() {
  const c = S.cfg;
  const name = getName() || "You";
  let ai = 0;
  return {
    seed: Number(c.seed) > 0 && Number(c.seed) <= 2147483647 ? Math.round(Number(c.seed)) : (Math.random() * 2147483646 | 0) + 1, size: c.size, mapType: c.mapType, popLimit: c.popLimit, timeLimit: c.timeLimit, speed: SPEEDS.includes(c.soloSpeed) ? c.soloSpeed : 8,
    players: c.seats.map((s, i) => ({ name: i === 0 ? name : `AI ${++ai}`, civ: s.civ, team: s.team, kind: i === 0 ? "human" : "ai", level: s.level })),
  };
}

// ---------- red ----------
async function loadList() {
  if (!canOnline()) return;
  try {
    S.list = await red.listMatches(sb());
    if (S.expandedMaps === null) S.expandedMaps = await red.expandedMaps(sb());
    if (S.mode === "online" && !S.row && S.expandedMaps === false) {
      if (!["pradera","bosque","lagos"].includes(S.cfg.mapType)) S.cfg.mapType = "pradera";
      if (S.cfg.speed > 2) S.cfg.speed = 2;
    }
    S.net = "ready";
  } catch (err) { S.net = red.missingTable(err) ? "missing" : "error"; }
  S.listAt = Date.now();
  paint();
}
async function refreshRow() {
  if (!S.row) return;
  try {
    const row = await red.getMatch(sb(), S.row.id);
    if (!row || row.status === "closed") { S.row = null; S.screen = "home"; toast("The lobby closed."); loadList(); return; }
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
  try { await fn(data); } catch (err) { console.error(err); toast(err.message || "Something went wrong."); } finally { S.busy = false; paint(); }
};

// Puestos tal como los manda el anfitrión (los humanos se identifican en la base de datos).
const seatsPayload = (seats) => seats.map((s) => ({ kind: s.kind, civ: s.civ, team: s.team, level: s.level || "normal" }));
const cfgOf = (row) => ({ size: row.size, mapType: row.map_type, popLimit: row.pop_limit, timeLimit: row.time_limit, speed: row.speed });

async function pushRow(change) {
  const row = S.row;
  const cfg = { ...cfgOf(row), ...(change.cfg || {}) };
  const seats = change.seats || row.imperio_seats.map((s) => ({ ...s }));
  await red.updateMatch(sb(), row.id, cfg, seatsPayload(seats), getName() || "Player");
  S.row = await red.getMatch(sb(), row.id);
}

export const actions = {
  "imperio-home": guard(async () => {
    if (S.row && S.row.status === "lobby") { /* sigue sentado: la sala aparece en «Your matches» */ }
    S.row = null; S.screen = "home"; loadList();
  }),
  "imperio-setup": ({ mode }) => {
    S.mode = mode === "online" && canOnline() ? "online" : "solo";
    S.row = null;
    S.screen = "setup";
    if (S.mode === "online") {
      if (S.expandedMaps === false) {
        if (!["pradera","bosque","lagos"].includes(S.cfg.mapType)) S.cfg.mapType = "pradera";
        if (S.cfg.speed > 2) S.cfg.speed = 2;
      }
      // en línea, los demás puestos empiezan libres
      S.cfg.seats = S.cfg.seats.map((s, i) => ({ ...s, kind: i === 0 ? "human" : s.kind === "ai" && S.cfg.seats.length > 2 ? "ai" : "open" }));
    } else S.cfg.seats = S.cfg.seats.map((s, i) => ({ ...s, kind: i === 0 ? "human" : "ai" }));
    paint();
  },
  "imperio-opt": guard(async ({ key, value }) => {
    const v = ["size", "popLimit", "timeLimit", "speed", "soloSpeed"].includes(key) ? Number(value) : value;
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
    await red.joinMatch(sb(), S.row.id, Number(seat), getName() || "Player", civ);
    S.row = await red.getMatch(sb(), S.row.id);
  }),
  "imperio-open": guard(async ({ id }) => {
    const row = await red.getMatch(sb(), id);
    if (!row || row.status === "closed") { toast("That match no longer exists."); loadList(); return; }
    const seat = row.imperio_seats.find((s) => s.user_id === me());
    if (row.status === "playing" || row.status === "finished") {
      if (!seat) { toast("That match has already started."); return; }
      if (row.status === "finished") { toast("That match has finished."); return; }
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
      const row = await red.createMatch(sb(), S.cfg, seatsPayload(S.cfg.seats), getName() || "Player");
      S.row = await red.getMatch(sb(), row.id);
      saveCfg();
      toast(`Lobby created (code ${row.code}). Find it in Open matches.`);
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
  if (el.matches?.("[data-imp-seed]")) {
    S.cfg.seed = el.value && Number(el.value) > 0 ? Math.min(2147483647, Math.round(Number(el.value))) : "";
    el.value = S.cfg.seed;
    saveCfg();
    return true;
  }
  if (!el.matches?.("select[data-imp-seat]")) return false;
  const i = Number(el.dataset.impSeat);
  const field = el.dataset.field;
  const value = field === "team" ? Number(el.value) : el.value;
  await guard(async () => {
    if (S.row) {
      const mine = S.row.imperio_seats.find((s) => s.seat === i)?.user_id === me();
      if (mine && field === "civ") { await red.joinMatch(sb(), S.row.id, i, getName() || "Player", value); S.row = await red.getMatch(sb(), S.row.id); return; }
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
  if (playing) return playing === 1 ? "1 match in progress" : `${playing} matches in progress`;
  const open = S.list.filter((r) => r.status === "lobby" && r.imperio_seats?.some((s) => s.kind === "open") && !r.imperio_seats.some((s) => s.user_id === uid)).length;
  return open ? (open === 1 ? "1 open lobby" : `${open} open lobbies`) : "";
}
export function summary() {
  const done = S.list.filter((r) => r.status === "finished" && r.result);
  if (!done.length) return null;
  return {
    lines: done.slice(0, 6).map((r) => {
      const winners = r.imperio_seats.filter((s) => s.team === r.result.team).map((s) => (s.kind === "human" ? s.name : "AI"));
      return `Empire (${mapName(r.size)}): winner ${[...new Set(winners)].join(" and ") || "none"}${r.result.reason === "tiempo" ? " by score" : " by conquest"}.`;
    }),
    highlights: [{ label: "Empire matches", value: String(done.length) }],
    images: [],
  };
}
