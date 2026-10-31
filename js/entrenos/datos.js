// Entrenamientos: acceso a los datos. Con Supabase usa las tablas workouts y workout_live (supabase/entrenos.sql); en modo demo guarda
// en este navegador. Un entrenamiento terminado se apunta primero en una cola local y solo se quita cuando la base de datos lo
// confirma: si no hay cobertura al terminar la carrera, no se pierde y se reintenta solo.
import { ctx } from "../state.js";
import { getName } from "../store.js";
import { simplifyRoute } from "./calculo.js";

const LOCAL_KEY = "viaje.entrenos.v1"; // modo demo: todos los entrenamientos
const QUEUE_KEY = "viaje.entrenos.pendientes"; // con Supabase: los que aún no se han podido guardar

const read = (key, fallback) => {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // sin espacio o sin almacenamiento
  }
};

export const cloud = () => ctx.store?.mode === "supabase" && Boolean(ctx.store.sb);
const sb = () => ctx.store.sb;
const me = () => ctx.store?.user?.id ?? "local";
export const myName = () => getName() || "Viajero";

// ¿Faltan las tablas (no se ejecutó todo_en_uno.sql)?
export const isMissing = (error) =>
  Boolean(error) && (["42P01", "PGRST205", "PGRST202", "42883"].includes(error.code) || /does not exist|schema cache|could not find (the )?(table|function)/i.test(error.message || ""));
const isNetwork = (error) => !error?.code && /fetch|network|failed|load failed|timeout|offline/i.test(error?.message || String(error));

const LIST_COLUMNS = "id,user_id,name,sport,title,notes,started_at,duration_s,distance_m,moving_s,elev_gain_m,elev_loss_m,source,created_at";

// ---------- cola de pendientes ----------
export const pending = () => read(QUEUE_KEY, []).filter((w) => w && w.id);
const setPending = (list) => write(QUEUE_KEY, list);

// ---------- leer ----------
// → { items, missing, error }. Los pendientes salen primero con pending: true.
export async function list() {
  const queued = pending().map(({ route, ...w }) => ({ ...w, user_id: me(), name: myName(), pending: true }));
  if (!cloud()) {
    const all = read(LOCAL_KEY, []).map(({ route, ...w }) => ({ ...w, user_id: me(), name: w.name || myName() }));
    return { items: all.sort((a, b) => b.started_at.localeCompare(a.started_at)), missing: false, error: null };
  }
  const { data, error } = await sb().from("workouts").select(LIST_COLUMNS).order("started_at", { ascending: false }).limit(300);
  if (error) return { items: queued, missing: isMissing(error), error };
  const have = new Set((data ?? []).map((w) => w.id));
  return { items: [...queued.filter((w) => !have.has(w.id)), ...(data ?? [])], missing: false, error: null };
}

// La ruta completa de un entrenamiento (solo se pide al abrirlo).
export async function route(id) {
  const queued = pending().find((w) => w.id === id);
  if (queued) return queued.route ?? [];
  if (!cloud()) return read(LOCAL_KEY, []).find((w) => w.id === id)?.route ?? [];
  const { data, error } = await sb().from("workouts").select("route").eq("id", id).maybeSingle();
  if (error) throw error;
  return Array.isArray(data?.route) ? data.route : [];
}

// ---------- guardar ----------
// → { ok: true } | { ok: true, queued: true } (sin conexión: queda en la cola) | { ok: false, duplicate: true } | { ok: false, error }
export async function save(input) {
  const w = {
    id: input.id || crypto.randomUUID(),
    sport: input.sport || "correr",
    title: input.title?.trim() || null,
    notes: input.notes?.trim() || null,
    started_at: input.started_at,
    duration_s: Math.max(0, Math.round(input.duration_s || 0)),
    distance_m: Math.max(0, Math.round(input.distance_m || 0)),
    moving_s: input.moving_s ?? null,
    elev_gain_m: input.elev_gain_m ?? null,
    elev_loss_m: input.elev_loss_m ?? null,
    source: input.source === "gpx" ? "gpx" : "grabado",
    route: simplifyRoute(input.route),
  };
  if (w.route.length < 2) return { ok: false, error: new Error("La ruta no tiene puntos suficientes.") };
  if (!cloud()) {
    const all = read(LOCAL_KEY, []);
    if (all.some((x) => x.id === w.id || (x.started_at === w.started_at && x.distance_m === w.distance_m))) return { ok: false, duplicate: true };
    if (!write(LOCAL_KEY, [{ ...w, name: myName() }, ...all])) return { ok: false, error: new Error("No hay espacio en este navegador para guardarlo.") };
    return { ok: true };
  }
  // 1) a la cola (por si falla la red); 2) a la base de datos; 3) fuera de la cola.
  const queue = pending().filter((x) => x.id !== w.id);
  if (!setPending([w, ...queue])) return { ok: false, error: new Error("No hay espacio en este móvil para guardarlo.") };
  return flushOne(w);
}

async function flushOne(w) {
  const { error } = await sb().from("workouts").insert({ ...w, user_id: me(), name: myName() });
  const drop = () => setPending(pending().filter((x) => x.id !== w.id));
  if (!error) {
    drop();
    return { ok: true };
  }
  if (error.code === "23505") {
    drop(); // ya estaba (un reintento que sí llegó, o el mismo GPX importado dos veces)
    return /workouts_pkey/.test(error.message || "") ? { ok: true } : { ok: false, duplicate: true };
  }
  if (isNetwork(error)) return { ok: true, queued: true };
  if (isMissing(error)) return { ok: false, error: new Error("Falta ejecutar todo_en_uno.sql en Supabase para guardar entrenamientos."), missing: true };
  // Un rechazo de la base de datos (fecha rara, límite…) no se reintenta: se quita de la cola y se explica.
  drop();
  return { ok: false, error };
}

// Reintenta los pendientes (al abrir la sección y al volver la conexión). → cuántos se guardaron.
let flushing = false;
export async function retryPending() {
  if (!cloud() || flushing) return 0;
  flushing = true;
  let saved = 0;
  try {
    for (const w of pending()) {
      const r = await flushOne(w);
      if (r.ok && !r.queued) saved++;
      else if (r.queued) break; // sigue sin red: no se insiste con los demás
    }
  } finally {
    flushing = false;
  }
  return saved;
}

export async function update(id, patch) {
  const fields = {};
  if ("title" in patch) fields.title = patch.title?.trim() || null;
  if ("notes" in patch) fields.notes = patch.notes?.trim() || null;
  if ("sport" in patch) fields.sport = patch.sport;
  if (!cloud()) {
    write(LOCAL_KEY, read(LOCAL_KEY, []).map((w) => (w.id === id ? { ...w, ...fields } : w)));
    return;
  }
  const { error } = await sb().from("workouts").update(fields).eq("id", id);
  if (error) throw error;
}

export async function remove(id) {
  if (pending().some((w) => w.id === id)) setPending(pending().filter((w) => w.id !== id));
  if (!cloud()) {
    write(LOCAL_KEY, read(LOCAL_KEY, []).filter((w) => w.id !== id));
    return;
  }
  const { error } = await sb().from("workouts").delete().eq("id", id);
  if (error) throw error;
}

// ---------- en vivo ----------
// Se publica mi posición mientras entreno (workout_live_set). Los errores no interrumpen el entrenamiento.
export async function liveSet(s) {
  if (!cloud()) return;
  const { error } = await sb().rpc("workout_live_set", {
    p_name: myName(),
    p_sport: s.sport,
    p_started_at: s.started_at,
    p_lat: s.lat,
    p_lng: s.lng,
    p_distance_m: Math.round(s.distance_m),
    p_duration_s: Math.round(s.duration_s),
    p_trail: s.trail ?? null,
  });
  if (error) throw error;
}
export async function liveStop() {
  if (!cloud()) return;
  const { error } = await sb().rpc("workout_live_stop");
  if (error && !isMissing(error)) throw error;
}
// Quién está entrenando ahora (sin contarme a mí). → { items, missing }
export async function liveList() {
  if (!cloud()) return { items: [], missing: false };
  const { data, error } = await sb().from("workout_live").select("user_id,name,sport,started_at,lat,lng,distance_m,duration_s,trail,updated_at");
  if (error) return { items: [], missing: isMissing(error) };
  return { items: (data ?? []).filter((r) => r.user_id !== me()), missing: false };
}
