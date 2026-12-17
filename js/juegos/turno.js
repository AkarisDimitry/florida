// Turno Cero: selección de equipo, modo individual y salas para viajeros.
import { state, ctx } from "../state.js";
import { getName } from "../store.js";
import { esc, toast } from "../util.js";
import { FLOOR_LIMIT, MIAMI } from "./turno-ciudad.js";
import { SYNERGIES, UPGRADES } from "./turno-mejoras.js";
import { DURATIONS, GEAR, ITEMS, START_GEARS, STRUCTURES, TYPES } from "./turno-reglas.js";
import { OUTCOMES, duration, overview } from "./turno-estadisticas.js";
import * as red from "./turno-red.js";

export const meta = { id: "turno", title: "Turno Cero", emoji: "🧟", blurb: "Supervivencia 3D en Miami · individual y cooperativo", solo: true };
export const available = () => true;

const S = {
  active: false, gear: "pulse", minutes: 10, rooms: [], room: null, status: "checking",
  busy: false, timer: 0, poll: null, match: null, generation: 0,
};
const sb = () => ctx.store?.sb;
const me = () => ctx.store?.user?.id;
const canCoop = () => Boolean(sb() && me() && state.member && !state.offline);
const paint = () => { if (S.active && !S.match) ctx.actions.render(); };
const rosterOf = (room) => (room.turno_players || []).slice().sort((a, b) => a.joined_at.localeCompare(b.joined_at));

function gearHtml() {
  return `<fieldset class="turno-options">
    <legend>Equipo</legend>
    ${START_GEARS.map((key) => [key, GEAR[key]]).map(([key, g]) => `<button type="button" data-action="turno-gear" data-gear="${key}" aria-pressed="${S.gear === key}">
      <strong>${g.label}</strong><small>${g.blurb}</small></button>`).join("")}
  </fieldset>`;
}

function fieldGuide() {
  const resources = ["med", "ammo", "water", "parts", "xp", "upgrade", "container"].map((id) => ITEMS[id]);
  const badge = (label, color) => `<li style="--tier:${color}">${label}</li>`;
  return `<details class="turno-guide">
    <summary>Controles, recursos y enemigos</summary>
    <p>WASD mueve, Mayús esprinta, clic izquierdo o F dispara, R recarga, Espacio salta y C agacha. <kbd>P</kbd> activa pantalla completa y <kbd>M</kbd> amplía el mapa. Elige la mejora con <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> mientras sigues apuntando.</p>
    <p>Abre Construir con <kbd>B</kbd> y apunta al suelo. ${Object.values(STRUCTURES).map((rule) =>
      `<kbd>${rule.key}</kbd> coloca ${rule.label.toLowerCase()} por ${rule.cost} materiales`,
    ).join(" · ")}. Cambia el tamaño del muro con <kbd>G</kbd>. En el móvil se puede tocar cada pieza.</p>
    <p><kbd>T</kbd> abre Acciones para comer, vendarte, descansar, reforzar puertas y reparar autos. <kbd>H</kbd> empuja infectados o toca bocina al conducir. <kbd>L</kbd> enciende la linterna. Usa <kbd>E</kbd> para hablar, conducir, accionar puertas y registrar contenedores.</p>
    <p>Busca suministros en los puestos de la calle y entra en los edificios preparado para encontrar grupos de infectados. El minimapa muestra la planta actual. Pulsa <kbd>M</kbd> para ver la ciudad y localizar las torres de hasta ${FLOOR_LIMIT} pisos. Abre la mochila con <kbd>I</kbd> cerca de un banco de trabajo.</p>
    <ul aria-label="Combinaciones de mejoras">${SYNERGIES.map(({ label, color, needs }) => badge(`${label} · ${needs.map((i) => UPGRADES[i].label).join(" + ")}`, color)).join("")}</ul>
    <ul aria-label="Colores de recursos">${resources.map(({ label, color }) => badge(label, color)).join("")}</ul>
    <ul aria-label="Clases de infectados">${TYPES.map((type) => badge(`${type.label} · ${type.rank}`, type.color)).join("")}</ul>
    <p>Busca agua y munición en las calles. Usa 3 materiales en los bancos de las casas para fabricar suministros. Cada 3 bajas seguidas, con hasta 7 segundos entre ellas, dan 2 XP adicionales.</p>
  </details>`;
}

function showStats() {
  const report = overview(me());
  const dialog = Object.assign(document.createElement("dialog"), { className: "turno-report" });
  dialog.setAttribute("aria-label", "Estadísticas de Turno Cero");
  const metrics = [
    ["Partidas", report.played], ["Evacuaciones", report.wins], ["Récord de bajas", report.record],
    ["Precisión", `${report.accuracy} %`], ["Evacuación más rápida", report.best === null ? "—" : duration(report.best)],
  ];
  dialog.innerHTML = `
    <div class="dialog-head"><h2>Estadísticas</h2><button type="button" class="btn" data-turno-report-close>Cerrar</button></div>
    <dl>${metrics.map(([label, n]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`).join("")}</dl>
    ${report.played ? `
      <ul class="turno-result-classes" aria-label="Bajas por clase">${TYPES.map((type, i) => `<li style="--tier:${type.color}">${type.label} ${report.classes[i]}</li>`).join("")}</ul>
      <h3>Partidas recientes</h3><ol>${report.recent.map((run) =>
        `<li><strong>${OUTCOMES[run.outcome]}</strong><small>${run.mode === "coop" ? "Cooperativo" : "Individual"} · ${duration(run.elapsed)} · ${esc(run.kills)} bajas</small></li>`,
      ).join("")}</ol>` : "<p>Tus resultados aparecerán después de jugar.</p>"}
  `;
  document.body.append(dialog);
  dialog.querySelector("[data-turno-report-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
}

function lobby(room) {
  const players = rosterOf(room);
  const host = room.host_id === me();
  return `<section class="turno-card turno-lobby">
    <div class="turno-lobby-top"><div><h3>Sala cooperativa</h3><p>${players.length}/4 viajeros</p></div>
      <button type="button" class="btn" data-action="turno-copy" aria-label="Copiar código ${esc(room.code)}">Código <b>${esc(room.code)}</b></button>
    </div>
    <ul>${players.map((p) => `<li><strong>${esc(p.name)}</strong><span>${GEAR[p.gear].label}${p.user_id === room.host_id ? " · anfitrión" : ""}</span></li>`).join("")}</ul>
    <div class="turno-lobby-actions">
      ${host && !room.started_at ? `<button type="button" class="btn" data-action="invite-game" data-game="turno" data-room="${esc(room.code)}">Invitar a esta sala</button>` : ""}
      ${host ? `<button type="button" class="btn primary" data-action="turno-start" ${S.busy || room.started_at || players.length < 2 ? "disabled" : ""}>${room.started_at ? "Partida en curso" : `Iniciar · ${room.duration} min`}</button>`
        : "<p>Esperando al anfitrión…</p>"}
      <button type="button" class="btn" data-action="turno-leave" ${S.busy ? "disabled" : ""}>Salir de la sala</button>
    </div>
  </section>`;
}

function onlineHtml() {
  if (!canCoop()) return '<p class="turno-note">El cooperativo está disponible con sesión de viajero y conexión.</p>';
  if (S.status === "missing") return `<p class="turno-note">El cooperativo necesita instalar «Turno Cero» en Supabase.${state.isAdmin ? " Está en Ajustes → Estado de la base de datos." : ""}</p>`;
  if (S.status === "error") return '<p class="turno-note">No se pudieron consultar las salas. Se volverá a intentar automáticamente.</p>';
  if (S.status === "checking") return '<p class="turno-note">Buscando salas…</p>';
  return `<section class="turno-card">
    <div class="turno-lobby-top"><div><h3>Cooperativo</h3><p>2–4 viajeros</p></div>
      <button type="button" class="btn" data-action="turno-create" ${S.busy ? "disabled" : ""}>Crear sala</button></div>
    <form class="turno-join" data-form="turno-join" autocomplete="off">
      <label for="turno-code">Código de sala</label>
      <div><input id="turno-code" name="code" data-keep="turno-code" maxlength="8" minlength="8" pattern="[a-fA-F0-9]{8}" placeholder="Código de 8 caracteres"
        autocapitalize="characters" spellcheck="false" required><button type="submit" class="btn" ${S.busy ? "disabled" : ""}>Unirse</button></div>
    </form>
    ${S.rooms.length ? `<ul class="turno-rooms">${S.rooms.map((r) => {
      const people = r.turno_players || [];
      const host = people.find((p) => p.user_id === r.host_id)?.name || "Viajero";
      return `<li><span><b>Sala de ${esc(host)}</b><small>${people.length}/4 · ${r.duration} min</small></span>
        <button type="button" class="btn small" data-action="turno-join-room" data-code="${esc(r.code)}" ${S.busy || people.length >= 4 ? "disabled" : ""}>Unirse</button></li>`;
    }).join("")}</ul>` : '<p class="turno-note">Todavía no hay salas abiertas.</p>'}
  </section>`;
}

export function render() {
  if (S.room) return lobby(S.room);
  return `<div class="turno-ui">
    <section class="turno-intro">
      <div><h3>Downtown Miami</h3><p class="turno-objective">Recupera tres celdas y defiende la evacuación.</p>
      <p>Explora 90 edificios infestados de hasta ${FLOOR_LIMIT} pisos y combina mejoras para desbloquear sinergias.</p>
      <a href="${MIAMI.maps}" target="_blank" rel="noopener">Ver Downtown en Google Maps</a></div>
      <div class="turno-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    </section>
    ${gearHtml()}
    <fieldset class="turno-options turno-duration">
      <legend>Duración máxima</legend>
      ${DURATIONS.map((mins) => `<button type="button" data-action="turno-minutes" data-minutes="${mins}" aria-pressed="${S.minutes === mins}">${mins} min</button>`).join("")}
    </fieldset>
    <div class="turno-lobby-actions">
      <button type="button" class="btn primary turno-solo" data-action="turno-solo" ${S.busy ? "disabled" : ""}>Jugar en solitario</button>
      <button type="button" class="btn" data-action="turno-stats">Estadísticas</button>
    </div>
    <p class="turno-start-hint"><strong>F</strong> o clic izquierdo para disparar. <strong>P</strong> activa pantalla completa y <strong>T</strong> abre Acciones. En el móvil, usa los botones y arrastra el escenario para apuntar.</p>
    ${onlineHtml()}
    ${fieldGuide()}
    <small class="turno-credit">Datos viales de <a href="${MIAMI.attribution}" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · © OpenMapTiles</small>
  </div>`;
}

async function play(room = null) {
  if (S.match) return;
  const gen = S.generation;
  const { playTurno } = await import("./turno-partida.js");
  if (!S.active || gen !== S.generation || S.match) return;
  const who = room ? me() : "local";
  const roster = room ? rosterOf(room) : [{ user_id: who, name: getName() || "Viajero", gear: S.gear }];
  const client = sb();
  S.match = playTurno({
    seed: room?.seed ?? (crypto.getRandomValues(new Uint32Array(1))[0] || 1),
    minutes: room?.duration ?? S.minutes, roster, me: who, owner: me(), sb: client, room,
    onClose: () => {
      S.match = null;
      S.room = null;
      if (room) red.leaveRoom(client, room.id).catch(() => {});
      paint();
      refreshLobby();
    },
  });
}

function refreshLobby() {
  if (!S.active || S.match || S.busy || S.poll || document.hidden || !canCoop()) return;
  const generation = S.generation;
  const current = S.room?.id;
  S.poll = (async () => {
    try {
      const data = current ? await red.getRoom(sb(), current) : await red.listRooms(sb());
      if (!S.active || S.generation !== generation || current !== S.room?.id) return;
      const previous = JSON.stringify([S.status, S.room, S.rooms]);
      S.status = "ok";
      if (current) {
        S.room = data;
        if (!data) toast("La sala se cerró.");
        if (data?.started_at && data.host_id !== me()) await play(data);
      } else {
        const own = data.find((r) => r.host_id === me() || (r.turno_players || []).some((p) => p.user_id === me()));
        if (own) {
          S.room = own;
          if (own.started_at && own.host_id !== me()) await play(own);
        }
        S.rooms = data.filter((r) => !r.started_at);
      }
      if (previous !== JSON.stringify([S.status, S.room, S.rooms])) paint();
    } catch (err) {
      if (generation !== S.generation) return;
      const status = red.noRoomsSql(err) ? "missing" : "error";
      if (S.status !== status) {
        S.status = status;
        paint();
      }
    }
  })().finally(() => { S.poll = null; });
}

async function busy(fn) {
  if (S.busy || !S.active) return;
  S.busy = true;
  paint();
  try {
    await fn();
  } finally {
    S.busy = false;
    paint();
    refreshLobby();
  }
}

async function reserve(action, starting = false) {
  const generation = S.generation;
  const client = sb();
  if (!canCoop() || !client) throw new Error("Inicia sesión y comprueba tu conexión.");
  const room = await action(client);
  if (!S.active || S.generation !== generation) {
    await red.leaveRoom(client, room.id).catch(() => {});
    return;
  }
  S.room = { ...room, turno_players: room.turno_players || [] };
  const full = await red.getRoom(client, room.id);
  if (!S.active || S.generation !== generation || S.room?.id !== room.id) return;
  if (!full) throw new Error("La sala se cerró.");
  S.room = full;
  if (full.started_at && (starting || full.host_id !== me())) await play(full);
}

const join = (code) => busy(() => reserve((client) => red.joinRoom(client, code.toUpperCase(), getName(), S.gear)));

export const actions = {
  "turno-gear": ({ gear }) => { if (START_GEARS.includes(gear)) { S.gear = gear; paint(); } },
  "turno-minutes": ({ minutes }) => { if (DURATIONS.includes(+minutes)) { S.minutes = +minutes; paint(); } },
  "turno-solo": () => busy(() => play()),
  "turno-stats": showStats,
  "turno-create": () => busy(() => reserve((client) => red.createRoom(client, getName(), S.gear, S.minutes))),
  "turno-join-room": ({ code }) => join(code),
  "turno-start": () => busy(async () => {
    const current = S.room;
    if (!current || current.started_at) return;
    await reserve((client) => red.startRoom(client, current.id), true);
  }),
  "turno-copy": async () => {
    const code = S.room?.code;
    if (!code) return;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(code);
        toast("Código copiado");
        return;
      } catch { /* el código sigue visible en el botón */ }
    }
    toast(`Código de sala ${code}`);
  },
  "turno-leave": () => busy(async () => {
    const id = S.room?.id;
    if (!id) return;
    await red.leaveRoom(sb(), id);
    S.room = null;
  }),
};

export async function onSubmit(event) {
  if (event.target.dataset.form !== "turno-join") return false;
  event.preventDefault();
  const code = String(new FormData(event.target).get("code") ?? "").trim();
  if (/^[0-9a-f]{8}$/i.test(code)) await join(code);
  return true;
}

export function enter() {
  S.active = true;
  S.status = "checking";
  S.rooms = [];
  S.generation++;
  refreshLobby();
  S.timer = setInterval(refreshLobby, 2500);
}

export function leave() {
  S.active = false;
  S.generation++;
  clearInterval(S.timer);
  if (S.match) S.match.close();
  else if (S.room) {
    red.leaveRoom(sb(), S.room.id).catch(() => {});
    S.room = null;
  }
}
