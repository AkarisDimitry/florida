// Toda foto subida fuera del chat se publica también en el chat (Ajustes → Fotos). Aquí se apunta qué fotos van en cada mensaje y
// se publica cuando ya están en la base de datos: al momento o, si no hay señal, cuando la cola (cola.js) termine de subirlas.
// La lista se guarda en el móvil, así que cerrar la app no la pierde. Los tickets de compra no pasan por aquí.
import { state, ctx, read, persist } from "./state.js";
import { settings } from "./settings.js";
import { getName } from "./store.js";
import { queuedStates } from "./cola.js";

const KEY = "viaje.paraElChat";
const PER_MESSAGE = 10; // el máximo de un álbum (chat_trip_send)
const MAX_AGE = 7 * 864e5; // pasado este tiempo ya no se publica por sorpresa
const MAX_TRIES = 5;
const session = crypto.randomUUID(); // lo que dejó a medias otra apertura se da por terminado

const load = () => {
  const list = read(KEY, []);
  return Array.isArray(list) ? list : [];
};
// Siempre sobre lo último guardado: mientras se publica pueden apuntarse fotos nuevas.
function change(key, next) {
  const list = load();
  const i = list.findIndex((item) => item.key === key);
  if (i < 0) {
    if (next) list.push(next);
  } else if (next) list[i] = next;
  else list.splice(i, 1);
  persist(KEY, list);
}

// Las fotos de una misma acción. `add(id)` por cada una guardada y `done()` al terminar; devuelve el mensaje o mensajes a publicar.
export function chatBatch(caption = "", { always = false } = {}) {
  if (ctx.store?.mode !== "supabase" || (!always && settings.photosToChat === false)) return { add() {}, done() {} };
  const owner = ctx.store.user?.id ?? null; // sin sesión: las publica quien entre, igual que la cola las adopta
  const keys = [];
  let current = null;
  return {
    add(id) {
      if (!current || current.ids.length >= PER_MESSAGE) {
        current = { key: crypto.randomUUID(), owner, ids: [], caption: keys.length ? "" : caption.slice(0, 1000), at: Date.now(), open: session };
        keys.push(current.key);
      }
      current.ids.push(id);
      change(current.key, current);
    },
    done() {
      for (const item of load()) if (keys.includes(item.key)) change(item.key, { ...item, open: null });
      announcePhotos();
    },
  };
}

// Un mensaje por grupo: un álbum si son varias (si falta esa parte de la base de datos, un mensaje por foto).
async function post(ids, caption) {
  const sb = ctx.store.sb;
  const name = getName() || "Viajero";
  if (ids.length > 1) {
    const { error } = await sb.rpc("chat_trip_send", { p_id: ids[0], p_name: name, p_body: caption, p_reply: null, p_content: { type: "album", ids } });
    if (!error) return;
    if (!["PGRST202", "42883"].includes(error.code)) throw error;
  }
  for (const [i, id] of ids.entries()) {
    // El mensaje usa el id de la foto: repetir el envío no lo duplica.
    const { error } = await sb.from("chat_messages").insert({ id, name, body: i ? "" : caption, attached_photo: id });
    if (error && error.code !== "23505") throw error;
  }
}

async function run() {
  const me = ctx.store?.user?.id;
  if (ctx.store?.mode !== "supabase" || !me || !state.member || navigator.onLine === false) return;
  for (const item of load()) {
    if (Date.now() - item.at > MAX_AGE) {
      change(item.key, null);
      continue;
    }
    if ((item.owner && item.owner !== me) || item.open === session) continue;
    // Primero la cola y después la base: una foto que ya no está en la cola o llegó a la base o se descartó.
    const queued = await queuedStates();
    if (item.ids.some((id) => queued.has(id) && queued.get(id) !== "error")) continue; // aún subiendo
    const { data, error } = await ctx.store.sb.from("photos").select("id").in("id", item.ids).eq("created_by", me);
    if (error) return;
    const uploaded = new Set((data ?? []).map((row) => row.id));
    const ready = item.ids.filter((id) => uploaded.has(id));
    const failed = item.ids.filter((id) => !uploaded.has(id) && queued.get(id) === "error"); // esperan a que se reintenten
    try {
      if (ready.length) await post(ready, item.caption);
    } catch (err) {
      console.warn("Publicar fotos en el chat:", err.message || err);
      if (/fetch|network|timeout/i.test(err.message || "")) continue; // sin señal: se reintenta sin gastar intentos
      const tries = (item.tries || 0) + 1;
      change(item.key, tries < MAX_TRIES ? { ...item, tries } : null);
      continue;
    }
    if (!failed.length) change(item.key, null);
    else if (ready.length) change(item.key, { ...item, ids: failed, caption: "" });
  }
}

let running = null;
let again = false;
export function announcePhotos() {
  if (running) {
    again = true; // se apuntó algo mientras se publicaba
    return running;
  }
  running = run()
    .catch((err) => console.warn("Publicar fotos en el chat:", err.message || err))
    .finally(() => {
      running = null;
      if (again) {
        again = false;
        announcePhotos();
      }
    });
  return running;
}
