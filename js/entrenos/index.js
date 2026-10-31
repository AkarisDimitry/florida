// Sección «Entrenos»: guardar entrenamientos (grabados con el móvil o importados de un GPX), verlos, exportarlos y seguir en vivo a
// quien está entrenando. Pantallas: lista, grabando, resumen (antes de guardar), detalle y seguir en vivo. El estado vive aquí; la web
// repinta toda la página con render() y los números del cronómetro se actualizan sin repintar.
import { state, ctx } from "../state.js";
import { settings } from "../settings.js";
import { icon } from "../icons.js";
import { esc, toast, fmtStamp } from "../util.js";
import * as datos from "./datos.js";
import * as rec from "./grabar.js";
import { parseGpx, buildGpx } from "./gpx.js";
import { SPORTS, sportOf, computeStats, splits, projectRoute, elevationProfile, fmtDuration, fmtDistance, fmtPace, fmtMain, unitName, unitMeters } from "./calculo.js";

const S = {
  screen: "hub", // hub | summary | detail | follow   (grabando se decide por rec.isActive())
  sport: "correr",
  share: true, // compartir en vivo al empezar
  filter: "all", // all | mine
  items: [],
  loaded: false,
  loading: false,
  missing: false,
  error: null,
  live: [],
  summary: null, // { source, sport, started_at, points, stats, title, notes, saving }
  sel: null, // entrenamiento abierto
  route: null, // su ruta (null = cargando)
  editing: false,
  followId: null,
  confirmFinish: false,
  draft: undefined, // borrador sin terminar (undefined = aún no se miró)
};
let active = false;
let timers = [];
let finishTimer = null;

const unit = () => settings.distance;
const me = () => ctx.store?.user?.id ?? "local";
const canUse = () => Boolean(ctx.store);
const fmtWhen = (iso) => fmtStamp.format(new Date(iso));
const fmtShort = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short" });

function autoTitle(sport, iso) {
  const h = new Date(iso).getHours();
  const part = h < 6 ? "de madrugada" : h < 12 ? "por la mañana" : h < 15 ? "al mediodía" : h < 20 ? "por la tarde" : "por la noche";
  return `${sportOf(sport).label} ${part}`;
}
const titleOf = (w) => w.title || autoTitle(w.sport, w.started_at);

// ---------- dibujo de la ruta ----------
function routeSvg(points, { h = 200, live = false } = {}) {
  const p = projectRoute(points, 320, h, 16);
  if (!p) return `<div class="tr-map tr-map-empty" style="height:${h}px">Sin ruta para dibujar</div>`;
  return `<svg class="tr-map" viewBox="0 0 320 ${h}" role="img" aria-label="Recorrido del entrenamiento" preserveAspectRatio="xMidYMid meet">
    <defs><pattern id="tr-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="currentColor" stroke-opacity=".08"/></pattern></defs>
    <rect width="320" height="${h}" fill="url(#tr-grid)"/>
    <path class="tr-line-bg" d="${p.d}"/><path class="tr-line" d="${p.d}"/>
    <circle class="tr-dot start" cx="${p.start[0]}" cy="${p.start[1]}" r="5"/>
    <circle class="tr-dot ${live ? "now" : "end"}" cx="${p.end[0]}" cy="${p.end[1]}" r="${live ? 6 : 5}"/>
    ${live ? `<circle class="tr-pulse" cx="${p.end[0]}" cy="${p.end[1]}" r="6"/>` : ""}</svg>`;
}

// ---------- pantallas ----------
const sportChips = (current, action) =>
  `<div class="tr-chips" role="radiogroup" aria-label="Deporte">${Object.entries(SPORTS)
    .map(([id, s]) => `<button type="button" class="tr-chip" role="radio" aria-checked="${id === current}" data-action="${action}" data-sport="${id}"><span aria-hidden="true">${s.emoji}</span> ${s.label}</button>`)
    .join("")}</div>`;

function weekStrip() {
  const since = Date.now() - 7 * 86400000;
  const mine = S.items.filter((w) => w.user_id === me() && Date.parse(w.started_at) >= since);
  if (!mine.length) return "";
  const dist = mine.reduce((a, w) => a + w.distance_m, 0);
  const secs = mine.reduce((a, w) => a + w.duration_s, 0);
  return `<div class="tr-week" aria-label="Tus últimos 7 días"><div><b>${fmtDistance(dist, unit())}</b><small>distancia</small></div><div><b>${mine.length}</b><small>${mine.length === 1 ? "salida" : "salidas"}</small></div><div><b>${fmtDuration(secs)}</b><small>tiempo</small></div></div>`;
}

function itemCard(w) {
  const main = fmtMain(w.sport, w.distance_m, w.moving_s || w.duration_s, unit());
  const mineBadge = w.user_id === me() ? "" : ` · ${esc(w.name)}`;
  return `<button type="button" class="tr-item" data-action="tr-open" data-id="${esc(w.id)}">
    <span class="tr-emoji" aria-hidden="true">${sportOf(w.sport).emoji}</span>
    <span class="tr-item-text"><strong>${esc(titleOf(w))}</strong><small>${esc(fmtShort.format(new Date(w.started_at)))}${mineBadge}${w.pending ? " · ⏳ sin enviar" : ""}</small></span>
    <span class="tr-item-num"><b>${fmtDistance(w.distance_m, unit())}</b><small>${fmtDuration(w.duration_s)} · ${esc(main.value)}</small></span></button>`;
}

function renderHub() {
  const live = S.live.length
    ? `<section class="tr-live-list" aria-label="Entrenando ahora">${S.live
        .map((l) => `<button type="button" class="tr-live" data-action="tr-follow" data-id="${esc(l.user_id)}"><span class="tr-live-dot" aria-hidden="true"></span><span><strong>${esc(l.name)}</strong> está entrenando ${sportOf(l.sport).emoji}<small>${fmtDistance(l.distance_m, unit())} · ${fmtDuration(l.duration_s)} · Seguir en vivo</small></span>${icon("chevronR", 18)}</button>`)
        .join("")}</section>`
    : "";
  const dr = S.draft
    ? `<div class="tr-draft"><div><strong>Tienes un entrenamiento sin terminar</strong><small>${sportOf(S.draft.sport).emoji} ${fmtDistance(S.draft.distance || 0, unit())} · ${fmtDuration((S.draft.activeMs || 0) / 1000)}</small></div><div class="tr-draft-btns"><button type="button" class="btn small primary" data-action="tr-recover">Seguir</button><button type="button" class="btn small" data-action="tr-drop-draft">Descartar</button></div></div>`
    : "";
  const shown = S.items.filter((w) => S.filter === "all" || w.user_id === me());
  let list;
  if (S.missing) list = `<div class="notice">${icon("file", 18)}<p><strong>Falta una parte de la base de datos.</strong> Ejecuta <code>supabase/todo_en_uno.sql</code> en Supabase (SQL Editor) para guardar entrenamientos.</p></div>`;
  else if (S.error && !S.items.length) list = `<div class="notice"><p>No se pudieron cargar los entrenamientos: ${esc(S.error.message || S.error)}</p><button type="button" class="btn small" data-action="tr-reload">Reintentar</button></div>`;
  else if (!S.loaded) list = `<div class="skeleton" aria-hidden="true"><i></i><i></i><i></i></div>`;
  else if (!shown.length) list = `<div class="tr-empty"><span aria-hidden="true">👟</span><strong>Aún no hay entrenamientos</strong><small>Toca «Empezar» al salir, o sube el GPX de tu reloj.</small></div>`;
  else list = `<div class="tr-list">${shown.map(itemCard).join("")}</div>`;
  const sharing = datos.cloud()
    ? `<label class="tr-switch"><input type="checkbox" data-tr="share" ${S.share ? "checked" : ""}><span class="tr-switch-ui" aria-hidden="true"></span><span>Que la familia me siga en vivo</span></label>`
    : `<p class="tr-note">Modo demo: se guarda solo en este navegador.</p>`;
  return `<div class="page-head"><div><h2>Entrenos</h2><p class="page-sub">Guarda tus salidas y síguelas en vivo</p></div></div>
    ${dr}${live}
    <section class="tr-start">
      ${sportChips(S.sport, "tr-sport")}
      <button type="button" class="tr-go" data-action="tr-start"><span class="tr-go-ico">${icon("play", 26)}</span> Empezar</button>
      ${sharing}
      <button type="button" class="link-btn tr-import" data-action="tr-import">${icon("download", 16)} Subir un archivo GPX</button>
      <input type="file" id="tr-file" accept=".gpx,application/gpx+xml,application/xml,text/xml" hidden>
    </section>
    ${weekStrip()}
    <div class="tr-filter" role="tablist"><button type="button" role="tab" aria-selected="${S.filter === "all"}" data-action="tr-filter" data-f="all">Todos</button><button type="button" role="tab" aria-selected="${S.filter === "mine"}" data-action="tr-filter" data-f="mine">Míos</button></div>
    ${list}`;
}

function renderRec() {
  const s = rec.snapshot();
  const paused = s.status === "paused";
  const u = unit();
  const gps = { ok: "Señal GPS buena", debil: `Señal débil (${s.accuracy ?? "?"} m)`, buscando: "Buscando señal GPS…", error: "Sin permiso de ubicación" }[s.gps];
  const speed = sportOf(s.sport).speed;
  return `<div class="tr-rec ${paused ? "paused" : ""}">
    <div class="tr-rec-top"><span class="tr-sport-tag">${sportOf(s.sport).emoji} ${sportOf(s.sport).label}</span><span class="tr-gps ${s.gps}" id="tr-gps"><i aria-hidden="true"></i><span>${gps}</span></span></div>
    <div class="tr-time" id="tr-time" aria-live="off">${fmtDuration(s.elapsed)}</div>
    <div class="tr-stat-row">
      <div><b id="tr-dist">${(s.distance / unitMeters(u)).toFixed(2).replace(".", ",")}</b><small>${unitName(u)}</small></div>
      <div><b id="tr-pace">${speed ? "—" : fmtPace(s.pace, u)}</b><small>${speed ? "velocidad" : `ritmo /${unitName(u)}`}</small></div>
    </div>
    ${s.error ? `<p class="tr-warn">${esc(s.error)}</p>` : ""}
    <p class="tr-keep">${paused ? "En pausa" : "Mantén la pantalla encendida mientras grabas"}</p>
    ${datos.cloud() ? `<label class="tr-switch"><input type="checkbox" data-tr="live" ${s.live ? "checked" : ""}><span class="tr-switch-ui" aria-hidden="true"></span><span id="tr-live-label">${liveLabel(s)}</span></label>` : ""}
    <div class="tr-rec-actions">
      <button type="button" class="tr-big-btn ${paused ? "go" : "pause"}" data-action="${paused ? "tr-resume" : "tr-pause"}">${icon(paused ? "play" : "pause", 28)}<span>${paused ? "Seguir" : "Pausar"}</span></button>
      <button type="button" class="tr-big-btn stop ${S.confirmFinish ? "confirm" : ""}" data-action="tr-finish"><span class="tr-stop-sq" aria-hidden="true"></span><span>${S.confirmFinish ? "¿Seguro? Toca otra vez" : "Terminar"}</span></button>
    </div></div>`;
}
const liveLabel = (s) => (!s.live ? "Compartir en vivo" : s.liveOk === false ? "En vivo (sin conexión, reintentando)" : s.liveOk ? "La familia te ve en vivo" : "Conectando en vivo…");

function statGrid(st, sport) {
  const u = unit();
  const main = fmtMain(sport, st.distance_m, st.moving_s || st.duration_s, u);
  const cells = [
    ["Distancia", fmtDistance(st.distance_m, u)],
    ["Tiempo", fmtDuration(st.duration_s)],
    [main.label, main.value],
    ["Desnivel +", st.elev_gain_m != null ? `${st.elev_gain_m} m` : "—"],
  ];
  if (st.moving_s && st.duration_s && st.duration_s - st.moving_s > 30) cells.push(["En movimiento", fmtDuration(st.moving_s)]);
  if (st.elev_loss_m != null && st.elev_loss_m > 0) cells.push(["Desnivel −", `${st.elev_loss_m} m`]);
  return `<div class="tr-stats" style="--cols:${cells.length === 4 ? 2 : 3}">${cells.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join("")}</div>`;
}

function renderSummary() {
  const m = S.summary;
  if (!m) return renderHub();
  const ok = m.points.length >= 2 && m.stats.distance_m >= 20;
  return `<div class="tr-head"><button type="button" class="btn small" data-action="tr-discard">${icon("chevronL", 16)} Descartar</button><h2>${m.source === "gpx" ? "Archivo importado" : "¡Buen trabajo!"}</h2></div>
    ${routeSvg(m.points, { h: 210 })}
    ${statGrid(m.stats, m.sport)}
    ${ok ? "" : `<p class="tr-warn">Casi no se registró recorrido (menos de 20 m). Si fue una prueba, descártalo.</p>`}
    ${m.source === "gpx" && !m.stats.duration_s ? `<p class="tr-note">Este archivo no trae horas: se guardará sin ritmo ni duración.</p>` : ""}
    <form class="tr-form" data-form="tr-save" autocomplete="off">
      <label>Qué fue${sportChips(m.sport, "tr-pick-sport")}</label>
      <label>Título<input id="tr-title" name="title" maxlength="80" placeholder="${esc(autoTitle(m.sport, m.started_at))}" value="${esc(m.title)}"></label>
      <label>Notas<textarea id="tr-notes" name="notes" maxlength="500" rows="2" placeholder="Cómo te sentiste, por dónde fuiste…">${esc(m.notes)}</textarea></label>
      <small class="tr-note">${esc(fmtWhen(m.started_at))}</small>
      <button type="submit" class="tr-go save" ${m.saving || !ok ? "disabled" : ""}>${m.saving ? "Guardando…" : "Guardar entrenamiento"}</button>
    </form>`;
}

function renderDetail() {
  const w = S.sel;
  if (!w) return renderHub();
  const canEdit = w.user_id === me();
  const route = S.route;
  const st = { distance_m: w.distance_m, duration_s: w.duration_s, moving_s: w.moving_s, elev_gain_m: w.elev_gain_m, elev_loss_m: w.elev_loss_m };
  let body = `<div class="skeleton" aria-hidden="true"><i></i><i></i></div>`;
  if (route) {
    const prof = elevationProfile(route, 320, 70);
    const sp = splits(route, unitMeters(unit()));
    const fastest = sp.length ? Math.min(...sp.filter((x) => !x.partial).map((x) => x.secs / (x.meters / unitMeters(unit()) || 1)), Infinity) : Infinity;
    body = `${routeSvg(route, { h: 230 })}${statGrid(st, w.sport)}
      ${prof ? `<h3 class="tr-h3">Altura <small>${prof.min}–${prof.max} m</small></h3><svg class="tr-prof" viewBox="0 0 320 70" preserveAspectRatio="none" role="img" aria-label="Perfil de altura"><path class="area" d="${prof.area}"/><path class="line" d="${prof.path}"/></svg>` : ""}
      ${sp.length ? `<h3 class="tr-h3">Parciales</h3><div class="tr-splits">${sp
        .map((x) => {
          const per = x.secs / (x.meters / unitMeters(unit()));
          const width = Number.isFinite(fastest) ? Math.max(18, Math.round((fastest / per) * 100)) : 60;
          return `<div class="tr-split ${!x.partial && per === fastest ? "best" : ""}"><span>${x.partial ? fmtDistance(x.meters, unit()) : x.n}</span><i style="width:${Math.min(100, width)}%"></i><b>${fmtPace(per / (unitMeters(unit()) / 1000), unit())}</b></div>`;
        })
        .join("")}</div>` : ""}`;
  }
  const edit = S.editing && canEdit
    ? `<form class="tr-form" data-form="tr-edit"><label>Título<input name="title" maxlength="80" value="${esc(w.title || "")}" placeholder="${esc(autoTitle(w.sport, w.started_at))}"></label><label>Notas<textarea name="notes" maxlength="500" rows="2">${esc(w.notes || "")}</textarea></label><div class="tr-row"><button type="submit" class="btn primary">Guardar cambios</button><button type="button" class="btn" data-action="tr-edit-cancel">Cancelar</button></div></form>`
    : w.notes ? `<p class="tr-notes">${esc(w.notes)}</p>` : "";
  return `<div class="tr-head"><button type="button" class="btn small" data-action="tr-back">${icon("chevronL", 16)} Entrenos</button><h2>${sportOf(w.sport).emoji} ${esc(titleOf(w))}</h2></div>
    <p class="tr-by">${esc(w.name)} · ${esc(fmtWhen(w.started_at))}${w.pending ? " · ⏳ sin enviar (se enviará al tener conexión)" : ""}</p>
    ${body}${edit}
    <div class="tr-row tr-tools">
      <button type="button" class="btn" data-action="tr-gpx" ${route ? "" : "disabled"}>${icon("download", 16)} Exportar GPX</button>
      <button type="button" class="btn" data-action="tr-send">${icon("share", 16)} Compartir</button>
      ${canEdit && !S.editing ? `<button type="button" class="btn" data-action="tr-edit">${icon("edit", 16)} Editar</button>` : ""}
      ${canEdit || state.isAdmin ? `<button type="button" class="btn danger" data-action="tr-delete">${icon("trash", 16)} Borrar</button>` : ""}
    </div>`;
}

function renderFollow() {
  const l = S.live.find((x) => x.user_id === S.followId);
  if (!l) return `<div class="tr-head"><button type="button" class="btn small" data-action="tr-back">${icon("chevronL", 16)} Entrenos</button><h2>Seguir en vivo</h2></div><div class="tr-empty"><span aria-hidden="true">🏁</span><strong>Ya terminó (o perdimos la señal)</strong><small>Mira la lista: su entrenamiento aparecerá allí cuando lo guarde.</small></div>`;
  const trail = Array.isArray(l.trail) && l.trail.length >= 2 ? l.trail.map((p) => [p[0], p[1], null, null]) : [[l.lat, l.lng, null, null], [l.lat + 1e-6, l.lng, null, null]];
  const ageS = Math.max(0, Math.round((Date.now() - Date.parse(l.updated_at)) / 1000));
  const main = fmtMain(l.sport, l.distance_m, l.duration_s, unit());
  return `<div class="tr-head"><button type="button" class="btn small" data-action="tr-back">${icon("chevronL", 16)} Entrenos</button><h2>${sportOf(l.sport).emoji} ${esc(l.name)}</h2></div>
    <p class="tr-by"><span class="tr-live-dot" aria-hidden="true"></span> En vivo · actualizado hace ${ageS < 90 ? `${ageS} s` : `${Math.round(ageS / 60)} min`}</p>
    ${routeSvg(trail, { h: 240, live: true })}
    <div class="tr-stats"><div><small>Distancia</small><b>${fmtDistance(l.distance_m, unit())}</b></div><div><small>Tiempo</small><b>${fmtDuration(l.duration_s)}</b></div><div><small>${esc(main.label)}</small><b>${esc(main.value)}</b></div></div>
    <div class="tr-row tr-tools"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}">${icon("navigate", 16)} Cómo llegar hasta ahí</a></div>`;
}

export function renderEntrenos() {
  if (!canUse()) return `<div class="gate"><h2>Entrenos</h2><p>Cargando…</p></div>`;
  if (rec.isActive()) return renderRec();
  if (S.screen === "summary") return renderSummary();
  if (S.screen === "detail") return renderDetail();
  if (S.screen === "follow") return renderFollow();
  return renderHub();
}

// ---------- carga y ciclo de vida ----------
const go = (screen) => {
  S.screen = screen;
  ctx.actions.render();
  window.scrollTo(0, 0);
};
async function load() {
  if (S.loading) return;
  S.loading = true;
  try {
    const saved = await datos.retryPending();
    if (saved) toast(saved === 1 ? "Se guardó un entrenamiento que estaba pendiente." : `Se guardaron ${saved} entrenamientos pendientes.`);
    const r = await datos.list();
    Object.assign(S, { items: r.items, missing: r.missing, error: r.error, loaded: true });
  } catch (err) {
    S.error = err;
    S.loaded = true;
  } finally {
    S.loading = false;
  }
  if (active && !rec.isActive()) ctx.actions.render();
}
async function loadLive() {
  if (document.hidden || !datos.cloud() || S.missing) return;
  const r = await datos.liveList().catch(() => ({ items: [] }));
  const changed = JSON.stringify(r.items.map((x) => [x.user_id, x.updated_at])) !== JSON.stringify(S.live.map((x) => [x.user_id, x.updated_at]));
  S.live = r.items;
  if (changed && active && !rec.isActive() && (S.screen === "hub" || S.screen === "follow")) ctx.actions.render();
}

export function syncEntrenos() {
  const inView = state.view === "train" && canUse();
  if (inView && !active) {
    active = true;
    S.draft = rec.isActive() ? null : rec.draft();
    S.loaded = false;
    load();
    loadLive();
    timers = [setInterval(loadLive, 12000)];
  } else if (!inView && active) {
    active = false;
    timers.forEach(clearInterval);
    timers = [];
    if (S.screen === "follow") S.screen = "hub";
  }
  chip();
}

window.addEventListener("online", () => {
  if (datos.pending().length) datos.retryPending().then((n) => n && (toast("Se guardó tu entrenamiento pendiente."), active && load()));
});

// Indicador fijo mientras se graba y se está en otra pestaña.
function chip() {
  let el = document.getElementById("tr-chip");
  const show = rec.isActive() && state.view !== "train";
  if (!show) return void el?.remove();
  if (!el) {
    el = document.createElement("button");
    el.id = "tr-chip";
    el.type = "button";
    el.addEventListener("click", () => ctx.actions.go?.("train"));
    document.body.append(el);
  }
  const s = rec.snapshot();
  el.className = `tr-chip-fixed ${s.status === "paused" ? "paused" : ""}`;
  el.innerHTML = `<i aria-hidden="true"></i><b>${fmtDuration(s.elapsed)}</b><span>${fmtDistance(s.distance, unit())}</span>`;
}

// El cronómetro y los números se actualizan en su sitio, sin repintar la página (así no se pierde el foco ni parpadea).
let lastStatus = "idle";
rec.onUpdate((s) => {
  if (s.status !== lastStatus) {
    lastStatus = s.status;
    if (state.view === "train") ctx.actions.render();
    chip();
    return;
  }
  chip();
  if (state.view !== "train" || s.status === "idle") return;
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  };
  set("tr-time", fmtDuration(s.elapsed));
  set("tr-dist", (s.distance / unitMeters(unit())).toFixed(2).replace(".", ","));
  set("tr-pace", sportOf(s.sport).speed ? "—" : fmtPace(s.pace, unit()));
  set("tr-live-label", liveLabel(s));
  const g = document.getElementById("tr-gps");
  if (g) {
    g.className = `tr-gps ${s.gps}`;
    g.lastElementChild.textContent = { ok: "Señal GPS buena", debil: `Señal débil (${s.accuracy ?? "?"} m)`, buscando: "Buscando señal GPS…", error: "Sin permiso de ubicación" }[s.gps];
  }
});

// ---------- acciones ----------
async function openWorkout(w) {
  S.sel = w;
  S.route = null;
  S.editing = false;
  go("detail");
  try {
    S.route = await datos.route(w.id);
  } catch (err) {
    S.route = [];
    toast(`No se pudo cargar la ruta: ${err.message || err}`);
  }
  if (S.sel?.id === w.id && S.screen === "detail") ctx.actions.render();
}

function summaryFrom(source, sport, started_at, points, { title = "", notes = "", stats = computeStats(points) } = {}) {
  S.summary = { source, sport, started_at, points, stats, title, notes, saving: false };
  S.screen = "summary";
  ctx.actions.render();
  window.scrollTo(0, 0);
}

export const trainActions = {
  "tr-sport": ({ sport }) => {
    S.sport = sport;
    ctx.actions.render();
  },
  "tr-pick-sport": ({ sport }) => {
    if (S.summary) S.summary.sport = sport;
    ctx.actions.render();
  },
  "tr-filter": ({ f }) => {
    S.filter = f;
    ctx.actions.render();
  },
  "tr-reload": () => {
    S.loaded = false;
    S.error = null;
    ctx.actions.render();
    load();
  },
  "tr-start": () => {
    const err = rec.start(S.sport, { live: datos.cloud() && S.share });
    if (err) return toast(err);
    S.draft = null;
    S.confirmFinish = false;
    ctx.actions.render();
    window.scrollTo(0, 0);
  },
  "tr-pause": () => rec.pause(),
  "tr-resume": () => rec.resume(),
  "tr-finish": () => {
    if (!S.confirmFinish) {
      S.confirmFinish = true;
      clearTimeout(finishTimer);
      finishTimer = setTimeout(() => {
        S.confirmFinish = false;
        if (state.view === "train" && rec.isActive()) ctx.actions.render();
      }, 4000);
      return ctx.actions.render();
    }
    clearTimeout(finishTimer);
    S.confirmFinish = false;
    const out = rec.finish();
    if (!out) return;
    summaryFrom("grabado", out.sport, out.started_at, out.points, { stats: rec.statsOf(out.points, out.activeS) });
  },
  "tr-recover": () => {
    if (S.draft && rec.restore(S.draft)) {
      S.draft = null;
      ctx.actions.render();
    } else toast("No se pudo retomar el entrenamiento (¿el navegador no da la ubicación?).");
  },
  "tr-drop-draft": () => {
    rec.clearDraft();
    S.draft = null;
    ctx.actions.render();
  },
  "tr-discard": () => {
    if (S.summary && S.summary.points.length > 30 && S.summary.stats.distance_m > 500 && !confirm("¿Descartar este entrenamiento? No se podrá recuperar.")) return;
    rec.clearDraft();
    S.summary = null;
    S.screen = "hub";
    ctx.actions.render();
  },
  "tr-import": () => document.getElementById("tr-file")?.click(),
  "tr-open": ({ id }) => {
    const w = S.items.find((x) => x.id === id);
    if (w) openWorkout(w);
  },
  "tr-back": () => {
    S.sel = null;
    S.route = null;
    S.editing = false;
    S.followId = null;
    go("hub");
    load();
  },
  "tr-follow": ({ id }) => {
    S.followId = id;
    go("follow");
  },
  "tr-edit": () => {
    S.editing = true;
    ctx.actions.render();
  },
  "tr-edit-cancel": () => {
    S.editing = false;
    ctx.actions.render();
  },
  "tr-gpx": () => {
    if (!S.sel || !S.route) return;
    const gpx = buildGpx({ title: titleOf(S.sel), sport: S.sel.sport, started_at: S.sel.started_at, route: S.route });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([gpx], { type: "application/gpx+xml" }));
    a.download = `entreno-${S.sel.started_at.slice(0, 10)}.gpx`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  "tr-send": async () => {
    const w = S.sel;
    if (!w) return;
    const text = `${sportOf(w.sport).emoji} ${titleOf(w)}: ${fmtDistance(w.distance_m, unit())} en ${fmtDuration(w.duration_s)} (${fmtMain(w.sport, w.distance_m, w.moving_s || w.duration_s, unit()).value})`;
    try {
      if (navigator.share) await navigator.share({ title: titleOf(w), text });
      else {
        await navigator.clipboard.writeText(text);
        toast("Copiado: ya puedes pegarlo en el chat.");
      }
    } catch (err) {
      if (err?.name !== "AbortError") toast("No se pudo compartir.");
    }
  },
  "tr-delete": async () => {
    const w = S.sel;
    if (!w || !confirm(`¿Borrar «${titleOf(w)}»? No se puede deshacer.`)) return;
    try {
      await datos.remove(w.id);
      S.items = S.items.filter((x) => x.id !== w.id);
      S.sel = null;
      S.route = null;
      toast("Entrenamiento borrado.");
      go("hub");
    } catch (err) {
      toast(`No se pudo borrar: ${err.message || err}`);
    }
  },
};

// Formularios, campos y el archivo GPX (devuelven true si el evento era de esta sección).
export async function trainEvent(kind, event) {
  const t = event.target;
  if (kind === "onInput" && t.id === "tr-title" && S.summary) return (S.summary.title = t.value), true;
  if (kind === "onInput" && t.id === "tr-notes" && S.summary) return (S.summary.notes = t.value), true;
  if (kind === "onChange" && t.id === "tr-file") {
    const file = t.files?.[0];
    t.value = "";
    if (!file) return true;
    try {
      const g = parseGpx(await file.text());
      const when = g.startedAt || new Date(file.lastModified || Date.now()).toISOString();
      summaryFrom("gpx", g.sport || S.sport, when, g.points, { title: g.name || "" });
    } catch (err) {
      toast(err.message || "No se pudo leer el archivo.");
    }
    return true;
  }
  if (kind === "onChange" && t.dataset?.tr === "share") return (S.share = t.checked), true;
  if (kind === "onChange" && t.dataset?.tr === "live") return rec.setLive(t.checked), true;
  if (kind === "onSubmit") {
    const form = t.closest("form[data-form^='tr-']");
    if (!form) return false;
    event.preventDefault();
    if (form.dataset.form === "tr-save") await saveSummary();
    else if (form.dataset.form === "tr-edit") await saveEdit(form);
    return true;
  }
  return false;
}

async function saveSummary() {
  const m = S.summary;
  if (!m || m.saving) return;
  m.saving = true;
  ctx.actions.render();
  const r = await datos.save({ sport: m.sport, title: m.title, notes: m.notes, started_at: m.started_at, source: m.source, route: m.points, ...m.stats });
  m.saving = false;
  if (r.duplicate) {
    toast("Ese entrenamiento ya estaba guardado.");
    S.summary = null;
    S.screen = "hub";
    rec.clearDraft();
  } else if (!r.ok) {
    toast(r.error?.message || "No se pudo guardar. Tus datos siguen aquí: prueba otra vez.");
  } else {
    rec.clearDraft();
    toast(r.queued ? "Sin conexión: se guardó en el móvil y se enviará solo." : "¡Entrenamiento guardado!");
    S.summary = null;
    S.screen = "hub";
    S.loaded = false;
    load();
  }
  ctx.actions.render();
}

async function saveEdit(form) {
  const w = S.sel;
  if (!w) return;
  const patch = { title: form.elements.title.value, notes: form.elements.notes.value };
  try {
    await datos.update(w.id, patch);
    Object.assign(w, { title: patch.title.trim() || null, notes: patch.notes.trim() || null });
    S.editing = false;
    toast("Cambios guardados.");
  } catch (err) {
    toast(`No se pudo guardar: ${err.message || err}`);
  }
  ctx.actions.render();
}

export const entrenosActive = () => rec.isActive();
