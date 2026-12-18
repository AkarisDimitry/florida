// Juegos de mesa: ajedrez, damas, reversi, cuatro en línea y backgammon. Cada juego es un motor puro (mesa-<juego>.js:
// reglas, máquina y vista) y este módulo pone el menú, los turnos y los cuatro modos:
//   · ia: contra la máquina (tres niveles), sin conexión.       · local: dos personas en el mismo móvil.
//   · vs: en línea contra otro viajero.                          · coop: en línea, dos viajeros en equipo contra la máquina.
// Las partidas locales se guardan en el navegador. Las de línea viven en board_matches (juego_mesa.sql) como lista de
// jugadas; cada navegador la reproduce y comprueba que todas sean legales.
import { state, ctx } from "../state.js";
import { getName } from "../store.js";
import { esc, sleep, toast } from "../util.js";
import { think } from "./mesa-ia.js";
import ajedrez from "./mesa-ajedrez.js";
import damas from "./mesa-damas.js";
import reversi from "./mesa-reversi.js";
import cuatro from "./mesa-cuatro.js";
import backgammon from "./mesa-backgammon.js";
import * as red from "./mesa-red.js";

export const meta = {
  id: "mesa", title: "Juegos de mesa", emoji: "♟️", solo: true,
  blurb: "Ajedrez, damas, reversi, cuatro en línea y backgammon · contra la máquina, en equipo o contra otro viajero",
};
export const available = () => true;

export const BOARD_GAMES = { ajedrez, damas, reversi, cuatro, backgammon };
const ORDER = ["ajedrez", "damas", "reversi", "cuatro", "backgammon"];
const LEVELS = ["Fácil", "Normal", "Difícil"];
const MODES = {
  ia: ["Contra la máquina", "Tú solo, tres niveles"],
  local: ["Dos en este móvil", "Os pasáis el móvil por turnos"],
  vs: ["Contra un viajero", "En línea, cada uno en su móvil"],
  coop: ["En equipo contra la máquina", "En línea: dos viajeros se turnan en el mismo bando"],
};
const SAVE_KEY = "mesa-partida";
const FLIPPABLE = new Set(["ajedrez", "damas", "backgammon"]);

const S = {
  active: false, screen: "home", pick: "ajedrez", mode: "ia", variant: "internacional", side: 0, level: 1,
  m: null, list: [], net: "idle", listAt: 0, poll: null, listPoll: null,
};
const sb = () => ctx.store?.sb;
const me = () => ctx.store?.user?.id;
const canOnline = () => Boolean(sb() && me() && state.member && !state.offline && ctx.store?.mode === "supabase");
const paint = () => { if (S.active) ctx.actions.render(); };
const online = (mode) => mode === "vs" || mode === "coop";

// ---------- partida ----------
function makeMatch(cfg) {
  const m = {
    game: cfg.game, mode: cfg.mode, variant: cfg.game === "damas" ? cfg.variant || "internacional" : "",
    side: cfg.side ?? 0, level: cfg.level ?? 1, seed: cfg.seed, opening: cfg.opening ?? null,
    moves: [], notes: [], pos: null, ui: {}, invalid: null, thinking: false, busy: false, pending: [],
    row: cfg.row ?? null, version: cfg.row?.version ?? -1, flipped: false,
  };
  replay(m, cfg.moves || []);
  return m;
}
const G = (m) => BOARD_GAMES[m.game];
const sidesOf = (m) => G(m).sidesOf?.(m.pos) ?? G(m).sides;

// Reproduce la lista de jugadas desde el principio, comprobando cada una. Se queda con la parte válida.
function replay(m, moves) {
  const game = G(m);
  let pos = game.init({ variant: m.variant, seed: m.seed, opening: m.opening });
  const notes = [], valid = [];
  m.invalid = null;
  for (let i = 0; i < moves.length; i++) {
    const mv = moves[i];
    const legal = game.result(pos) ? [] : game.moves(pos);
    const found = legal.find((o) => game.key(o) === game.key(mv));
    if (!found) { m.invalid = i; break; }
    notes.push(game.notation(pos, found));
    valid.push(found);
    pos = game.play(pos, found);
  }
  m.pos = pos; m.moves = valid; m.notes = notes; m.ui = {};
}

function push(m, mv) {
  const game = G(m);
  m.notes.push(game.notation(m.pos, mv));
  m.moves.push(mv);
  m.pos = game.play(m.pos, mv);
  m.ui = {};
  if (m.row) m.pending.push(mv);
}

const mySeat = (m) => (!m.row ? null : m.row.seat0 === me() ? 0 : m.row.seat1 === me() ? 1 : null);
const seatSide = (row, seat) => (row.mode === "coop" || seat === 0 ? row.host_side : 1 - row.host_side);
// El lado propio: el que se ve abajo y desde el que se cuentan los resultados.
function mySide(m) {
  if (m.mode === "ia") return m.side;
  if (m.row) { const seat = mySeat(m); return seat === null ? 0 : seatSide(m.row, seat); }
  return 0;
}

// Quién mueve el lado `side` ahora: me (esta pantalla), ai (la máquina, calculada aquí), remote (otro móvil), none.
function controller(m, side) {
  if (m.invalid !== null || outcome(m)) return "none";
  if (!m.row) return m.mode === "ia" && side !== m.side ? "ai" : "me";
  const row = m.row, seat = mySeat(m);
  if (row.status !== "playing" || seat === null) return "none";
  const mine = row.turn_seat === seat;
  if (row.mode === "coop") return side === row.host_side ? (mine ? "me" : "remote") : mine ? "ai" : "remote";
  return side === seatSide(row, seat) && mine ? "me" : "remote";
}

// Resultado: el de la base de datos si la cerró (abandono o tablas pactadas); si no, el de las reglas.
function outcome(m) {
  if (m.row?.status === "finished" && m.row.result) return { winner: m.row.result.winner ?? null, reason: m.row.result.reason };
  return G(m).result(m.pos);
}

function playerLabel(m, side) {
  const row = m.row;
  if (!row) {
    if (m.mode === "ia") return side === m.side ? "Tú" : `Máquina · ${LEVELS[m.level]}`;
    return sidesOf(m)[side];
  }
  if (row.mode === "coop") {
    if (side !== row.host_side) return `Máquina · ${LEVELS[row.level]}`;
    return [row.seat0_name, row.seat1_name].filter(Boolean).join(" y ");
  }
  const seat = side === row.host_side ? 0 : 1;
  const id = seat === 0 ? row.seat0 : row.seat1;
  if (!id) return "Esperando rival…";
  return id === me() ? "Tú" : (seat === 0 ? row.seat0_name : row.seat1_name);
}

function aiMove(m) {
  const game = G(m);
  if (game.ai) return game.ai(m.pos, m.level);
  return think(game, m.pos, game.levels[m.level]);
}

async function runAI(m) {
  if (m.thinking) return;
  m.thinking = true;
  paint();
  try {
    await sleep(350);
    while (S.m === m && !outcome(m) && controller(m, G(m).turn(m.pos)) === "ai") {
      push(m, aiMove(m));
      paint();
      await sleep(250);
    }
  } finally {
    m.thinking = false;
  }
  if (S.m !== m) return;
  if (m.row) await flush(m); else save(m);
  paint();
}

// Después de cada cambio: si le toca a la máquina, que juegue; si es una partida en línea con jugadas sin enviar, enviarlas.
function proceed(m) {
  if (S.m !== m) return;
  if (controller(m, G(m).turn(m.pos)) === "ai") { runAI(m); return; }
  if (m.row && m.pending.length) { flush(m); return; }
  if (!m.row) save(m);
  paint();
}

async function flush(m) {
  if (!m.pending.length || m.busy) return;
  m.busy = true;
  paint();
  const res = G(m).result(m.pos);
  try {
    const row = await red.sendMoves(sb(), m.row.id, m.version, m.pending, res ? { winner: res.winner ?? null, reason: res.reason } : null);
    m.pending = [];
    adopt(m, row);
  } catch (err) {
    toast(err.message || "No se pudo enviar la jugada.");
    m.pending = [];
    await refresh(m, true);
  } finally {
    m.busy = false;
    paint();
  }
}

function adopt(m, row) {
  if (!row) return;
  const changed = row.version !== m.version || (row.moves && row.moves.length !== m.moves.length);
  m.row = { ...m.row, ...row };
  if (changed && row.moves) replay(m, row.moves);
  m.version = row.version;
}

async function refresh(m, force = false) {
  if (!m.row || (!force && (m.busy || m.thinking || m.pending.length))) return;
  try {
    const row = await red.getMatch(sb(), m.row.id);
    if (S.m !== m) return;
    if (!row) { toast("Esa partida ya no existe."); closeMatch(); return; }
    const before = `${m.version}|${m.row.status}|${m.row.draw_offer}|${m.row.turn_seat}`;
    adopt(m, row);
    if (force || before !== `${m.version}|${m.row.status}|${m.row.draw_offer}|${m.row.turn_seat}`) proceed(m);
  } catch (err) {
    if (force) toast(err.message);
  }
}

function save(m) {
  if (m.row) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      game: m.game, mode: m.mode, variant: m.variant, side: m.side, level: m.level, seed: m.seed, moves: m.moves,
    }));
  } catch { /* sin espacio: la partida sigue en memoria */ }
}
function saved() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    return data && BOARD_GAMES[data.game] && Array.isArray(data.moves) ? data : null;
  } catch { return null; }
}

function startLocal(cfg) {
  S.m = makeMatch({ ...cfg, seed: Math.floor(Math.random() * 2147483646) + 1 });
  S.screen = "play";
  proceed(S.m);
}

function openRow(row) {
  S.m = makeMatch({
    game: row.game, mode: row.mode, variant: row.variant, side: row.host_side, level: row.level ?? 1,
    seed: row.seed, opening: row.opening, moves: row.moves || [], row,
  });
  S.screen = "play";
  startPolls();
  proceed(S.m);
}

function closeMatch() {
  S.m = null;
  S.screen = "home";
  startPolls();
  paint();
}

// ---------- consultas periódicas ----------
function stopPolls() {
  clearInterval(S.poll); clearInterval(S.listPoll);
  S.poll = S.listPoll = null;
}
function startPolls() {
  stopPolls();
  if (!S.active || !canOnline()) return;
  const visible = () => document.visibilityState === "visible";
  if (S.m?.row) {
    S.poll = setInterval(() => {
      const m = S.m;
      if (!m?.row || !visible() || m.row.status === "finished") return;
      refresh(m);
    }, 2500);
  } else {
    loadList();
    S.listPoll = setInterval(() => { if (visible()) loadList(); }, 10000);
  }
}

async function loadList() {
  if (!canOnline()) return;
  try {
    S.list = await red.listMatches(sb());
    S.net = "ready";
  } catch (err) {
    S.net = red.missingTable(err) ? "missing" : "error";
  }
  S.listAt = Date.now();
  paint();
}

// ---------- pantallas ----------
const button = (action, label, attrs = "", cls = "btn") => `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`;

function gameName(row) {
  const game = BOARD_GAMES[row.game];
  return `${game.emoji} ${game.title}${row.variant === "inglesa" ? " inglesas" : ""}`;
}

function onlineHome() {
  if (!canOnline()) {
    return `<p class="mesa-note">Para jugar en línea con otros viajeros hace falta iniciar sesión y tener conexión. Contra la máquina y en el mismo móvil se juega siempre.</p>`;
  }
  if (S.net === "missing") {
    return `<div class="notice"><p><strong>Para jugar en línea falta una parte de la base de datos.</strong> Ejecuta <code>supabase/todo_en_uno.sql</code> en Supabase (SQL Editor) para activar «Juegos de mesa en línea». Mientras tanto se puede jugar contra la máquina y en el mismo móvil.</p></div>`;
  }
  if (S.net === "error") return `<p class="mesa-note">No se pudieron cargar las partidas en línea. Se reintentará enseguida.</p>`;
  if (S.net !== "ready") return `<p class="mesa-note">Cargando partidas en línea…</p>`;
  const uid = me();
  const mine = S.list.filter((r) => r.status === "playing" && (r.seat0 === uid || r.seat1 === uid));
  const waitingMine = S.list.filter((r) => r.status === "waiting" && r.seat0 === uid);
  const open = S.list.filter((r) => r.status === "waiting" && r.seat0 !== uid);
  const watching = S.list.filter((r) => r.status === "playing" && r.seat0 !== uid && r.seat1 !== uid);
  const done = S.list.filter((r) => r.status === "finished").slice(0, 6);
  const item = (r, text, actions) => `<li><span><strong>${esc(gameName(r))}</strong><small>${text}</small></span><span class="mesa-row-actions">${actions}</span></li>`;
  const rival = (r) => esc(r.seat0 === uid ? r.seat1_name : r.seat0_name);
  const section = (title, rows) => (rows.length ? `<h4>${title}</h4><ul class="mesa-list">${rows.join("")}</ul>` : "");
  const html = [
    section("Tus partidas", mine.map((r) => {
      const seat = r.seat0 === uid ? 0 : 1;
      const turn = r.turn_seat === seat;
      const text = r.mode === "coop" ? `En equipo con ${rival(r)} · ${turn ? "<b>os toca (a ti)</b>" : `juega ${rival(r)}`}` : `Contra ${rival(r)} · ${turn ? "<b>te toca</b>" : "juega el rival"}`;
      return item(r, text, button("mesa-open", turn ? "Jugar" : "Ver", `data-id="${r.id}"`, turn ? "btn primary small" : "btn small"));
    })),
    section("Retos abiertos", open.map((r) => {
      const game = BOARD_GAMES[r.game];
      const sides = r.game === "damas" && r.variant === "inglesa" ? ["Negras", "Blancas"] : game.sides;
      const text = r.mode === "coop" ? `${esc(r.seat0_name)} busca compañero contra la máquina (${LEVELS[r.level]})`
        : `${esc(r.seat0_name)} te reta · tú jugarías con ${sides[1 - r.host_side].toLowerCase()}`;
      return item(r, text, button("mesa-join", "Unirme", `data-id="${r.id}"`, "btn primary small"));
    })),
    section("Esperando rival", waitingMine.map((r) => item(r, r.mode === "coop" ? "Busca compañero de equipo" : "Nadie se ha unido todavía",
      button("mesa-open", "Abrir", `data-id="${r.id}"`, "btn small") + button("mesa-cancel", "Cancelar", `data-id="${r.id}"`, "btn small")))),
    section("Otras partidas en juego", watching.map((r) => item(r, `${esc(r.seat0_name)} ${r.mode === "coop" ? "y" : "contra"} ${esc(r.seat1_name || "")}`,
      button("mesa-open", "Mirar", `data-id="${r.id}"`, "btn small")))),
    section("Terminadas", done.map((r) => item(r, esc(finishedText(r)), button("mesa-open", "Ver", `data-id="${r.id}"`, "btn small")))),
  ].join("");
  return html || `<p class="mesa-note">No hay partidas en línea. Elige un juego y el modo «Contra un viajero» o «En equipo» para crear una.</p>`;
}

function finishedText(row) {
  const res = row.result || {};
  const reason = res.reason ? ` · ${res.reason}` : "";
  if (res.winner === null || res.winner === undefined) return `Tablas${reason}`;
  if (row.mode === "coop") return `${res.winner === row.host_side ? `Ganaron ${row.seat0_name} y ${row.seat1_name}` : "Ganó la máquina"}${reason}`;
  const winnerSeat = res.winner === row.host_side ? 0 : 1;
  return `Ganó ${winnerSeat === 0 ? row.seat0_name : row.seat1_name}${reason}`;
}

function renderHome() {
  const resume = saved();
  let resumeHtml = "";
  if (resume) {
    const m = makeMatch(resume);
    if (!outcome(m) && m.moves.length) {
      const game = BOARD_GAMES[resume.game];
      resumeHtml = `<div class="mesa-resume"><span>${game.emoji} <strong>${game.title}</strong> · ${esc(MODES[resume.mode][0].toLowerCase())} · ${m.moves.length} jugadas</span>
        ${button("mesa-resume", "Continuar partida", "", "btn primary")}</div>`;
    }
  }
  return `<div class="mesa-home">
    ${resumeHtml}
    <div class="mesa-games">${ORDER.map((id) => {
      const g = BOARD_GAMES[id];
      return `<button type="button" class="mesa-game" data-action="mesa-pick" data-game="${id}">
        <span class="mesa-game-emoji" aria-hidden="true">${g.emoji}</span><span><strong>${g.title}</strong><small>${esc(g.blurb)}</small></span></button>`;
    }).join("")}</div>
    <section class="mesa-online"><h3>En línea</h3>${onlineHome()}</section>
  </div>`;
}

const choice = (key, value, label, current, extra = "") =>
  `<button type="button" class="mesa-choice" data-action="mesa-opt" data-key="${key}" data-value="${value}" aria-pressed="${String(current) === String(value)}"${extra}>${label}</button>`;

function renderSetup() {
  const game = BOARD_GAMES[S.pick];
  const sides = S.pick === "damas" && S.variant === "inglesa" ? ["Negras", "Blancas"] : game.sides;
  const net = canOnline() && S.net !== "missing";
  const modes = Object.entries(MODES).map(([id, [label, hint]]) => {
    const off = online(id) && !net;
    return `<button type="button" class="mesa-choice mesa-mode" data-action="mesa-opt" data-key="mode" data-value="${id}" aria-pressed="${S.mode === id}"${off ? " disabled" : ""}>
      <strong>${label}</strong><small>${off ? (canOnline() ? "Falta instalar juego_mesa en Supabase" : "Necesita sesión y conexión") : hint}</small></button>`;
  }).join("");
  const sideLegend = S.mode === "coop" ? "Bando del equipo" : S.mode === "vs" ? "Tú juegas con" : "Juegas con";
  const firstNote = S.pick === "backgammon" ? "<small class=\"mesa-note\">En backgammon empieza quien saque más en la tirada inicial.</small>" : "";
  const start = S.mode === "ia" || S.mode === "local" ? "Empezar" : S.mode === "vs" ? "Crear reto" : "Crear partida en equipo";
  return `<div class="mesa-setup">
    <div class="mesa-setup-head"><span class="mesa-game-emoji" aria-hidden="true">${game.emoji}</span><div><h3>${game.title}</h3><p>${esc(game.blurb)}</p></div></div>
    <details class="mesa-rules"><summary>Reglas</summary><ul>${game.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></details>
    ${S.pick === "damas" ? `<fieldset class="mesa-field"><legend>Reglamento</legend><div class="mesa-choices">${game.variants.map((v) => choice("variant", v.id, v.label, S.variant)).join("")}</div></fieldset>` : ""}
    <fieldset class="mesa-field"><legend>Modo</legend><div class="mesa-choices mesa-modes">${modes}</div></fieldset>
    ${S.mode !== "local" ? `<fieldset class="mesa-field"><legend>${sideLegend}</legend><div class="mesa-choices">
      ${choice("side", 0, `${sides[0]}${S.pick !== "backgammon" ? " (empiezan)" : ""}`, S.side)}${choice("side", 1, sides[1], S.side)}${choice("side", "azar", "Al azar", S.side)}</div>${firstNote}</fieldset>` : ""}
    ${S.mode === "ia" || S.mode === "coop" ? `<fieldset class="mesa-field"><legend>Nivel de la máquina</legend><div class="mesa-choices">${LEVELS.map((l, i) => choice("level", i, l, S.level)).join("")}</div></fieldset>` : ""}
    <div class="mesa-start">${button("mesa-start", start, "", "btn primary")}</div>
  </div>`;
}

function statusText(m) {
  const res = outcome(m);
  if (m.invalid !== null) return `⚠️ La jugada n.º ${m.invalid + 1} de esta partida no cumple las reglas. Se muestra hasta la última jugada válida.`;
  if (res) {
    if (res.winner === null || res.winner === undefined) return `🤝 Tablas · ${res.reason}`;
    if (m.mode === "local") return `🏁 Ganan las ${sidesOf(m)[res.winner].toLowerCase()} · ${res.reason}`;
    const machine = m.mode === "ia" ? res.winner !== m.side : m.row?.mode === "coop" && res.winner !== m.row.host_side;
    if (machine) return `🤖 Gana la máquina · ${res.reason}`;
    if (m.row?.mode === "coop") return `🏆 ¡Ha ganado el equipo! · ${res.reason}`;
    const who = playerLabel(m, res.winner);
    return who === "Tú" ? `🏆 ¡Has ganado! · ${res.reason}` : `🏳️ Gana ${who} · ${res.reason}`;
  }
  if (m.row?.status === "waiting") {
    return m.row.seat0 === me() ? (m.row.mode === "coop" ? "Esperando compañero de equipo… Aparece en «Retos abiertos» para los demás viajeros." : "Esperando rival… Aparece en «Retos abiertos» para los demás viajeros.") : "Esta partida espera un segundo jugador.";
  }
  const side = G(m).turn(m.pos);
  const sideName = sidesOf(m)[side];
  if (m.thinking) return `La máquina piensa (${sideName.toLowerCase()})…`;
  if (m.busy) return "Enviando la jugada…";
  const who = controller(m, side);
  if (who === "me") {
    if (m.mode === "local") return `Turno de las ${sideName.toLowerCase()}`;
    if (m.row?.mode === "coop") return `Te toca a ti mover por el equipo (${sideName.toLowerCase()})`;
    return `Te toca (${sideName.toLowerCase()})`;
  }
  if (who === "remote") {
    if (m.row?.mode === "coop") {
      const mate = mySeat(m) === 0 ? m.row.seat1_name : m.row.seat0_name;
      return side === m.row.host_side ? `Le toca a ${mate}` : `Le toca a ${mate}: después juega la máquina`;
    }
    return `Turno de ${playerLabel(m, side)} (${sideName.toLowerCase()})`;
  }
  if (mySeat(m) === null && m.row) return `Mirando · juegan las ${sideName.toLowerCase()}`;
  return "";
}

function chessLog(notes) {
  const rows = [];
  for (let i = 0; i < notes.length; i += 2) rows.push(`<li>${esc(notes[i])}${notes[i + 1] ? ` &nbsp; ${esc(notes[i + 1])}` : ""}</li>`);
  return rows.join("");
}

function renderPlay() {
  const m = S.m;
  const game = G(m);
  const res = outcome(m);
  const turn = game.turn(m.pos);
  const interactive = controller(m, turn) === "me" && !m.thinking && !m.busy && !m.pending.length;
  const legal = interactive ? game.moves(m.pos) : [];
  const flip = FLIPPABLE.has(m.game) && (m.mode === "local" ? m.flipped : mySide(m) === 1);
  const sides = sidesOf(m);
  const players = [0, 1].map((side) => `<div class="mesa-player${!res && turn === side && m.row?.status !== "waiting" ? " is-turn" : ""}">
      <span class="mesa-token mesa-token-${m.game} side-${side}${m.game === "damas" && sides[0] === "Negras" ? " swap" : ""}" aria-hidden="true"></span>
      <span><small>${esc(sides[side])}</small><strong>${esc(playerLabel(m, side))}</strong></span></div>`);
  const order = mySide(m) === 1 ? [players[1], players[0]] : players;
  const row = m.row, seat = mySeat(m);
  const playing = row ? row.status === "playing" && seat !== null : !res;
  const offer = row?.draw_offer;
  const drawBanner = row && row.status === "playing" && offer !== null && offer !== undefined && seat !== null
    ? offer === seat ? `<p class="mesa-note">Ofreciste tablas. Se retira si alguien juega.</p>`
      : `<div class="mesa-offer"><p><strong>${esc(offer === 0 ? row.seat0_name : row.seat1_name)}</strong> ofrece tablas.</p>
        ${button("mesa-draw", "Aceptar", 'data-act="accept"', "btn primary small")}${button("mesa-draw", "Rechazar", 'data-act="decline"', "btn small")}</div>` : "";
  const tools = [];
  if (!row && m.moves.length && !m.thinking) tools.push(button("mesa-undo", "Deshacer", "", "btn small"));
  if (m.mode === "local" && FLIPPABLE.has(m.game)) tools.push(button("mesa-flip", "Girar tablero", "", "btn small"));
  if (row && playing && row.mode === "vs" && ["ajedrez", "damas"].includes(m.game) && offer === null) tools.push(button("mesa-draw", "Ofrecer tablas", 'data-act="offer"', "btn small"));
  if (row && playing) tools.push(button("mesa-resign", "Rendirse", "", "btn small"));
  if (row?.status === "waiting" && row.seat0 === me()) tools.push(button("mesa-cancel", "Cancelar reto", `data-id="${row.id}"`, "btn small"));
  const again = (res || m.invalid !== null) && (!row || seat !== null) ? `<div class="mesa-again">${button("mesa-again", row ? "Revancha" : "Otra partida", "", "btn primary")}</div>` : "";
  const log = m.notes.length ? `<details class="mesa-log"><summary>Jugadas (${m.notes.length})</summary>
    <ol>${m.game === "ajedrez" ? chessLog(m.notes) : m.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ol></details>` : "";
  return `<div class="mesa-play">
    <div class="mesa-bar">${button("mesa-home", "‹ Juegos de mesa", "", "btn small")}<strong>${game.emoji} ${game.title}${m.variant === "inglesa" ? " inglesas" : ""}</strong></div>
    <div class="mesa-players">${order.join("")}</div>
    <p class="mesa-status" role="status" aria-live="polite">${esc(statusText(m))}</p>
    ${drawBanner}
    <div class="mesa-stage${interactive ? " is-live" : ""}">${game.view(m.pos, m.ui, { legal, interactive, flip, sides, result: res })}</div>
    ${again}
    ${tools.length ? `<div class="mesa-tools">${tools.join("")}</div>` : ""}
    ${log}
  </div>`;
}

export function render() {
  if (S.screen === "play" && S.m) return renderPlay();
  if (S.screen === "setup") return renderSetup();
  return renderHome();
}

// ---------- acciones ----------
const guard = (fn) => async (data) => {
  try { await fn(data); } catch (err) { console.error(err); toast(err.message || "Algo salió mal."); paint(); }
};

function resolveSide() { return S.side === "azar" ? (Math.random() < 0.5 ? 0 : 1) : +S.side; }

export const actions = {
  "mesa-pick": ({ game }) => {
    if (!BOARD_GAMES[game]) return;
    S.pick = game;
    S.screen = "setup";
    if (online(S.mode) && (!canOnline() || S.net === "missing")) S.mode = "ia";
    paint();
  },
  "mesa-opt": ({ key, value }) => {
    if (key === "mode" && MODES[value]) S.mode = value;
    if (key === "variant" && ["internacional", "inglesa"].includes(value)) S.variant = value;
    if (key === "side" && ["0", "1", "azar"].includes(value)) S.side = value === "azar" ? "azar" : +value;
    if (key === "level" && ["0", "1", "2"].includes(value)) S.level = +value;
    paint();
  },
  "mesa-home": () => closeMatch(),
  "mesa-resume": () => {
    const data = saved();
    if (!data) return;
    S.m = makeMatch(data);
    S.screen = "play";
    stopPolls();
    proceed(S.m);
  },
  "mesa-start": guard(async () => {
    const cfg = { game: S.pick, mode: S.mode, variant: S.variant, side: resolveSide(), level: S.level };
    if (!online(cfg.mode)) { stopPolls(); startLocal(cfg); return; }
    const row = await red.createMatch(sb(), { ...cfg, name: getName() || "Viajero" });
    openRow(await red.getMatch(sb(), row.id));
    toast(cfg.mode === "vs" ? "Reto creado: aparece en «Retos abiertos» para los demás viajeros." : "Partida creada: falta un compañero de equipo.");
  }),
  "mesa-open": guard(async ({ id }) => {
    const row = await red.getMatch(sb(), id);
    if (!row) { toast("Esa partida ya no existe."); loadList(); return; }
    openRow(row);
  }),
  "mesa-join": guard(async ({ id }) => {
    await red.joinMatch(sb(), id, getName() || "Viajero");
    openRow(await red.getMatch(sb(), id));
  }),
  "mesa-cancel": guard(async ({ id }) => {
    await red.cancelMatch(sb(), id);
    if (S.m?.row?.id === id) closeMatch(); else loadList();
  }),
  "mesa-tap": ({ cell }) => {
    const m = S.m;
    if (!m) return;
    const game = G(m);
    if (controller(m, game.turn(m.pos)) !== "me" || m.thinking || m.busy || m.pending.length) return;
    const out = game.tap(m.pos, m.ui, String(cell), game.moves(m.pos));
    m.ui = out.ui || {};
    if (out.move) { push(m, out.move); proceed(m); } else paint();
  },
  "mesa-undo": () => {
    const m = S.m;
    if (!m || m.row || m.thinking || !m.moves.length) return;
    let keep = m.moves.length - 1;
    if (m.mode === "ia") {
      // Volver a la última posición en la que te tocaba a ti.
      const game = G(m);
      const sideAt = (n) => { let p = game.init({ variant: m.variant, seed: m.seed }); for (const mv of m.moves.slice(0, n)) p = game.play(p, mv); return game.turn(p); };
      while (keep > 0 && sideAt(keep) !== m.side) keep--;
      if (sideAt(keep) !== m.side) return;
    }
    replay(m, m.moves.slice(0, keep));
    proceed(m);
  },
  "mesa-flip": () => { if (S.m) { S.m.flipped = !S.m.flipped; paint(); } },
  "mesa-resign": guard(async () => {
    const m = S.m;
    if (!m?.row || !confirm("¿Seguro que quieres rendirte?")) return;
    adopt(m, await red.resign(sb(), m.row.id));
    paint();
  }),
  "mesa-draw": guard(async ({ act }) => {
    const m = S.m;
    if (!m?.row) return;
    adopt(m, await red.draw(sb(), m.row.id, act));
    if (act === "offer") toast("Oferta de tablas enviada.");
    paint();
  }),
  "mesa-again": guard(async () => {
    const m = S.m;
    if (!m) return;
    if (!m.row) { startLocal({ game: m.game, mode: m.mode, variant: m.variant, side: m.side, level: m.level }); return; }
    const row = await red.createMatch(sb(), {
      game: m.game, mode: m.row.mode, variant: m.variant, side: m.row.mode === "vs" ? 1 - mySide(m) : m.row.host_side, level: m.row.level ?? 1,
      name: getName() || "Viajero",
    });
    openRow(await red.getMatch(sb(), row.id));
    toast("Revancha creada: aparece en «Retos abiertos».");
  }),
};

// ---------- ciclo de vida ----------
export function enter() {
  S.active = true;
  startPolls();
  if (S.m) proceed(S.m);
}
export function leave() {
  S.active = false;
  stopPolls();
}

export async function peek() {
  if (!canOnline() || Date.now() - S.listAt < 15000) return;
  try { S.list = await red.listMatches(sb()); S.net = "ready"; } catch (err) { S.net = red.missingTable(err) ? "missing" : "error"; }
  S.listAt = Date.now();
  ctx.actions.render();
}

export function badge() {
  const uid = me();
  if (S.net === "ready" && uid) {
    const turns = S.list.filter((r) => r.status === "playing" && ((r.seat0 === uid && r.turn_seat === 0) || (r.seat1 === uid && r.turn_seat === 1))).length;
    if (turns) return turns === 1 ? "Te toca en 1 partida" : `Te toca en ${turns} partidas`;
    const open = S.list.filter((r) => r.status === "waiting" && r.seat0 !== uid).length;
    if (open) return open === 1 ? "1 reto abierto" : `${open} retos abiertos`;
  }
  return "";
}

// Para el álbum: las partidas en línea terminadas que se cargaron.
export function summary() {
  const done = S.list.filter((r) => r.status === "finished");
  if (!done.length) return null;
  const wins = {};
  for (const r of done) {
    const res = r.result || {};
    if (res.winner === null || res.winner === undefined || r.mode === "coop") continue;
    const name = res.winner === r.host_side ? r.seat0_name : r.seat1_name;
    wins[name] = (wins[name] || 0) + 1;
  }
  const best = Object.entries(wins).sort((a, b) => b[1] - a[1])[0];
  return {
    lines: done.slice(0, 8).map((r) => `${BOARD_GAMES[r.game].title}: ${r.seat0_name} ${r.mode === "coop" ? "y" : "contra"} ${r.seat1_name}. ${finishedText(r)}`),
    highlights: [{ label: "Partidas de mesa", value: String(done.length) }, ...(best ? [{ label: "Más victorias", value: `${best[0]} (${best[1]})` }] : [])],
    images: [],
  };
}
