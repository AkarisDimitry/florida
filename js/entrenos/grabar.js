// Grabadora de entrenamientos: GPS del móvil → puntos [lat, lng, altura, segundos]. Mantiene la pantalla encendida (los navegadores
// pausan el GPS con la pantalla apagada), descarta lecturas malas, guarda un borrador en el móvil por si se cierra la app, y si se
// activa «en vivo» publica la posición cada ~10 s para que los demás puedan seguir el entrenamiento.
import { distanceM, computeStats, paceSecPerKm } from "./calculo.js";
import * as datos from "./datos.js";
import { geolocationMessage } from "../geo.js";

const DRAFT_KEY = "viaje.entrenos.borrador";
const MAX_ACCURACY_M = 50; // peores lecturas que esta se ignoran
const MIN_STEP_M = 3; // movimientos menores son ruido del GPS
const HEARTBEAT_S = 15; // parado también se anota un punto cada tanto
const LIVE_EVERY_MS = 10_000;

export const rec = {
  status: "idle", // idle | running | paused
  sport: "correr",
  live: false,
  liveOk: null, // null aún no | true | false (último envío en vivo)
  points: [],
  distance: 0, // metros acumulados mientras se graba (la cifra final se recalcula con todos los puntos)
  startedAt: 0, // ms (época) del primer inicio
  accumulatedMs: 0, // tiempo activo ya sumado (sin pausas)
  resumedAt: 0, // ms del último «seguir»
  gps: "buscando", // buscando | ok | debil | error
  accuracy: null,
  lastFix: 0,
  error: null,
};
let watchId = null;
let ticker = null;
let wakeLock = null;
let lastLive = 0;
let lastSave = 0;
let listener = () => {};
export const onUpdate = (fn) => {
  listener = fn || (() => {});
};
const emit = () => {
  try {
    listener(snapshot());
  } catch {
    /* la pantalla se repinta sola; un fallo de dibujo no para la grabación */
  }
};

export const elapsedS = () => (rec.accumulatedMs + (rec.status === "running" ? Date.now() - rec.resumedAt : 0)) / 1000;

export function snapshot() {
  const t = elapsedS();
  return {
    status: rec.status,
    sport: rec.sport,
    elapsed: t,
    distance: rec.distance,
    pace: paceSecPerKm(rec.distance, t),
    gps: rec.gps,
    accuracy: rec.accuracy,
    points: rec.points.length,
    live: rec.live,
    liveOk: rec.liveOk,
    error: rec.error,
  };
}

async function lockScreen() {
  try {
    wakeLock = (await navigator.wakeLock?.request("screen")) ?? null;
  } catch {
    wakeLock = null; // sin permiso o sin soporte: se graba igualmente
  }
}
async function unlockScreen() {
  try {
    await wakeLock?.release();
  } catch {
    /* ya estaba suelto */
  }
  wakeLock = null;
}
// Al volver a la app el navegador suelta el bloqueo de pantalla: se pide otra vez.
document.addEventListener("visibilitychange", () => {
  if (rec.status === "running") {
    if (!document.hidden) lockScreen();
    else saveDraft(true);
  }
});
// Si el sistema cierra la app (o se recarga la página), lo grabado hasta ahora queda en el borrador.
window.addEventListener("pagehide", () => {
  if (rec.status !== "idle") saveDraft(true);
});

// ---------- borrador ----------
function saveDraft(force = false) {
  const now = Date.now();
  if (!force && now - lastSave < 10_000) return;
  lastSave = now;
  try {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ sport: rec.sport, startedAt: rec.startedAt, activeMs: Math.round(elapsedS() * 1000), distance: rec.distance, points: rec.points, savedAt: now }),
    );
  } catch {
    /* sin espacio: se sigue grabando sin borrador */
  }
}
export const clearDraft = () => {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* nada */
  }
};
// Un entrenamiento sin terminar (la app se cerró o el móvil se apagó). Solo si tiene ruta.
export function draft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY));
    return d && Array.isArray(d.points) && d.points.length >= 2 && Number.isFinite(d.startedAt) ? d : null;
  } catch {
    return null;
  }
}

// ---------- GPS ----------
function onPosition(pos) {
  const c = pos.coords;
  rec.accuracy = Math.round(c.accuracy);
  rec.lastFix = Date.now();
  if (c.accuracy > MAX_ACCURACY_M) {
    rec.gps = "debil";
    emit();
    return;
  }
  rec.gps = "ok";
  rec.error = null;
  if (rec.status === "running") {
    const t = Math.round(elapsedS());
    const p = [c.latitude, c.longitude, Number.isFinite(c.altitude) ? Math.round(c.altitude * 10) / 10 : null, t];
    const last = rec.points[rec.points.length - 1];
    const d = last ? distanceM(last, p) : 0;
    if (!last || d >= MIN_STEP_M || t - last[3] >= HEARTBEAT_S) {
      const dt = last ? t - last[3] : 0;
      if (!(last && dt > 0 && d / dt > 45)) rec.distance += d; // un salto de GPS no suma
      rec.points.push(p);
      saveDraft();
    }
    publishLive(p);
  }
  emit();
}
function onError(err) {
  if (err.code === 1) {
    rec.gps = "error";
    rec.error = geolocationMessage(err);
    // Sin permiso no se puede grabar: se pausa para no seguir contando tiempo sin ruta.
    if (rec.status === "running") pause();
  } else {
    rec.gps = "buscando"; // tiempo agotado o señal perdida: normal bajo un puente o dentro de un edificio
  }
  emit();
}

async function publishLive(p) {
  const now = Date.now();
  if (!rec.live || now - lastLive < LIVE_EVERY_MS) return;
  lastLive = now;
  const step = Math.max(1, Math.ceil(rec.points.length / 120));
  const trail = rec.points.filter((_, i) => i % step === 0 || i === rec.points.length - 1).slice(-120).map((q) => [Math.round(q[0] * 1e5) / 1e5, Math.round(q[1] * 1e5) / 1e5]);
  try {
    await datos.liveSet({ sport: rec.sport, started_at: new Date(rec.startedAt).toISOString(), lat: p[0], lng: p[1], distance_m: rec.distance, duration_s: elapsedS(), trail });
    rec.liveOk = true;
  } catch (err) {
    rec.liveOk = false;
    console.warn("Entrenamiento en vivo:", err.message);
  }
  emit();
}

function startWatch() {
  if (watchId != null) return;
  watchId = navigator.geolocation.watchPosition(onPosition, onError, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
}
function stopWatch() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
}
function startTicker() {
  if (ticker) return;
  ticker = setInterval(() => {
    // Sin lecturas desde hace mucho: la señal se perdió.
    if (rec.status === "running" && rec.lastFix && Date.now() - rec.lastFix > 20_000 && rec.gps === "ok") rec.gps = "buscando";
    emit();
  }, 1000);
}
function stopTicker() {
  clearInterval(ticker);
  ticker = null;
}

// ---------- control ----------
// → null si empezó, o un texto con el motivo.
export function start(sport, { live = false } = {}) {
  if (rec.status !== "idle") return "Ya hay un entrenamiento en marcha.";
  if (!navigator.geolocation) return "Este navegador no puede obtener la ubicación.";
  Object.assign(rec, { status: "running", sport, live, liveOk: null, points: [], distance: 0, startedAt: Date.now(), accumulatedMs: 0, resumedAt: Date.now(), gps: "buscando", accuracy: null, lastFix: 0, error: null });
  lastLive = 0;
  lastSave = 0;
  startWatch();
  startTicker();
  lockScreen();
  saveDraft(true);
  emit();
  return null;
}

export function pause() {
  if (rec.status !== "running") return;
  rec.accumulatedMs += Date.now() - rec.resumedAt;
  rec.status = "paused";
  saveDraft(true);
  emit();
}
export function resume() {
  if (rec.status !== "paused") return;
  rec.resumedAt = Date.now();
  rec.status = "running";
  lockScreen();
  startWatch();
  emit();
}
// Retoma un borrador guardado (en pausa, para que la persona decida cuándo seguir).
export function restore(d) {
  if (rec.status !== "idle" || !d) return false;
  if (!navigator.geolocation) return false;
  Object.assign(rec, { status: "paused", sport: d.sport || "correr", live: false, liveOk: null, points: d.points, distance: d.distance || 0, startedAt: d.startedAt, accumulatedMs: d.activeMs || 0, resumedAt: 0, gps: "buscando", accuracy: null, lastFix: 0, error: null });
  startWatch();
  startTicker();
  emit();
  return true;
}

// Termina: para el GPS y la pantalla. Devuelve lo grabado (el borrador se queda hasta clearDraft()).
export function finish() {
  if (rec.status === "idle") return null;
  if (rec.status === "running") rec.accumulatedMs += Date.now() - rec.resumedAt;
  const secs = Math.round(rec.accumulatedMs / 1000);
  const points = rec.points.slice();
  const out = { sport: rec.sport, started_at: new Date(rec.startedAt).toISOString(), points, activeS: secs };
  const wasLive = rec.live;
  stopWatch();
  stopTicker();
  unlockScreen();
  Object.assign(rec, { status: "idle", points: [], distance: 0, live: false, liveOk: null, gps: "buscando", accuracy: null });
  if (wasLive) datos.liveStop().catch(() => {});
  emit();
  return out;
}

// Descarta lo grabado sin guardarlo.
export function discard() {
  finish();
  clearDraft();
}

// Cifras definitivas de lo grabado (con todos los puntos).
export const statsOf = (points, activeS) => {
  const s = computeStats(points);
  // El tiempo es el de la grabación (sin pausas), no el último punto menos el primero.
  return { ...s, duration_s: Math.max(s.duration_s, activeS || 0) };
};

export const isActive = () => rec.status !== "idle";
// Activar o apagar «en vivo» a mitad del entrenamiento.
export function setLive(on) {
  rec.live = Boolean(on);
  rec.liveOk = null;
  lastLive = 0;
  if (!on) datos.liveStop().catch(() => {});
  emit();
}
