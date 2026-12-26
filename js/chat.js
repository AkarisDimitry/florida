// Chat de la familia con alertas (pestaña «Chat»). Mensajes de texto con foto o nota de voz opcionales, y un botón rojo «Alerta» que
// hace sonar el móvil de todos (o de las personas elegidas) y que cada destinatario confirma con «Entendido».
// Un mensaje se responde arrastrándolo hacia un lado (chatswipe.js) o con «Responder»: lleva la cita del original (columna reply_to,
// supabase/chat_respuestas.sql).
// Todo vive en su propio contenedor (#chat-view): la página no lo repinta, así que no se pierde lo escrito, el foco ni un audio que suena.
// Datos: tablas chat_messages y chat_acks (supabase/chat.sql); las alertas se crean con la función send_alert.
import { state, ctx } from "./state.js";
import { chatStyle } from "./chat-style.js";
import { localChat } from "./chat-local.js";
import { toolsHtml, searchChat, messageOptions, openPanel } from "./chat-panel.js";
import { currentPosition } from "./geo.js";
import { icon } from "./icons.js";
import { $, esc, toast, hideToast, hasCoords, fmtStamp, fmtStampWallClock } from "./util.js";
import { nearest } from "./geo.js";
import { photoTime } from "./trip.js";
import { getName } from "./store.js";
import { hueOf } from "./ledger.js";
import { prepareImage } from "./images.js";
import { batchLocator } from "./fotoloc.js";
import * as fiesta from "./chat-fiesta.js";
import { fiveMatcher, listenShakes, ignoreShakes } from "./chat-choca.js";
import { videoOf, parseVideo, videoCard, playerHtml } from "./chat-videos.js";
import { showExtra } from "./chat-live.js";
import { todayChallenge } from "./ideas.js";
import { pickFiles, canRecord, startRecording, cancelAllRecordings, clock, MAX_SECONDS } from "./media.js";
import { showPhoto } from "./dialogs.js";
import { photoAttrs } from "./fotos-cache.js";
import { reactionBarHtml, reactionOptionsHtml, handleReactionClick, likeOnce, onReaction } from "./reacciones.js";
import { iaTranslateHtml } from "./ia.js";
import { initSwipeReply } from "./chatswipe.js";
import { chatTrip, tripAttachment, albumGroups, longPressOptions, linkedPlan } from "./chat-viaje.js";
import { suggestsPlan } from "./viaje-auto.js";
import { initMemories, loadMemories, clearMemories, paintMemoryLinks, tripChatReady } from "./memorias.js";
import { humorHint, klipyItem } from "./chat-klipy.js";
import { chatMedia, mediaLabel, messageMedia, mediaHtml, graphic } from "./chat-media.js";
import { liveChat, mentionText } from "./chat-live.js";
import { voiceHtml, initVoice, canDictate, dictate, stopDictation } from "./chat-voice.js";
import { insertAtCursor, rememberEmoji, shortEmojiMessage } from "./emojis.js";
import { isSocial, openSocial, socialAction, socialHtml } from "./chat-social.js";

const PAGE = 200; // mensajes que se cargan de golpe (y cada vez que se piden «anteriores»)
const messageId = (id) => /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id || "");
const ALERT_GAP_MS = 15_000; // la base de datos deja una alerta cada 15 s; aquí se evita el error con una cuenta atrás
const TEMPLATES = [
  ["📍", "Ven aquí"],
  ["🆘", "Necesito ayuda"],
  ["🚗", "Nos vamos ya"],
  ["🍽️", "Hora de comer"],
  ["🧭", "Me he perdido"],
  ["⏰", "Llego tarde"],
];

const S = {
  started: false,
  local: null,
  saved: new Set(),
  art: null,
  dirty: false,
  firstNew: null,
  oldest: null,
  interrupted: false,
  loading: false,
  failed: "", // texto del error de carga
  missing: false, // faltan las tablas (no se ha ejecutado todo_en_uno.sql)
  messages: [], // ordenados por fecha
  acks: new Map(), // id de alerta -> [{ user_id, name, at }]
  hasMore: false,
  channel: null,
  timer: null,
  visible: false, // la pestaña Chat está a la vista
  unseenBelow: 0,
  replyTo: null, // id del mensaje al que se está respondiendo
  quotes: new Map(), // id -> mensaje citado que no está en la lista cargada (null = ya no existe)
  quoteLoading: new Set(),
  photo: null, // { file, url } elegida para enviar
  audio: null, // { blob, seconds, mime, url }
  recording: null,
  recSeconds: 0,
  sending: false,
  startingMic: false,
  locating: false,
  alertOpen: false,
  alertTo: new Set(), // vacío = todos
  alertUntil: 0, // hasta cuándo no se puede enviar otra (cuenta atrás)
  alertBusy: false,
  refreshing: null,
};
let live, art, journey, look;
let pendingFocus = null;
const socialBusy = new Set();

let snapshotTimer;
let pendingCompose = false;
const current = (local) => Boolean(local && local === S.local && local.owner === me() && canChat());
const offline = () => navigator.onLine === false || state.offline || S.interrupted;
const isNetworkError = (err) => navigator.onLine === false || err instanceof TypeError || /network|fetch|load failed|sin conexión/i.test(err?.message ?? "");
const confirmed = (m) => !m._pending && !m._failed && !m._queued;
function cacheRecent() {
  clearTimeout(snapshotTimer);
  const local = S.local;
  snapshotTimer = setTimeout(() => {
    if (current(local) && !S.loading && !S.missing && !S.failed) local.snapshot(S.messages, S.acks, PAGE);
  }, 200);
}
function saveDraft() {
  if (!current(S.local)) return;
  const body = q("#chat-input").value;
  S.local.write("borrador", body || S.replyTo ? { body, reply: S.replyTo } : null);
}

const me = () => ctx.store?.user?.id ?? null;
const sb = () => ctx.store?.sb;
const isMine = (m) => Boolean(m.user_id) && m.user_id === me();
const canChat = () => ctx.store?.mode === "supabase" && Boolean(ctx.store.user) && state.member !== false;
const root = () => $("#chat-view");
const q = (sel) => root()?.querySelector(sel);

// ---------- personas conocidas (para elegir a quién va una alerta y para poner nombre a los ids) ----------

function knownPeople() {
  const map = new Map();
  const add = (id, name) => id && name && !map.has(id) && map.set(id, String(name).trim());
  for (const p of state.presence ?? []) add(p.user_id, p.name);
  for (const l of state.live ?? []) add(l.user_id, l.name);
  for (const m of S.messages) add(m.user_id, m.name);
  for (const list of S.acks.values()) for (const a of list) add(a.user_id, a.name);
  return map;
}
const nameOf = (id) => knownPeople().get(id) ?? "Alguien";
const others = () => [...knownPeople()].filter(([id]) => id !== me()).sort((a, b) => a[1].localeCompare(b[1], "es"));

// ---------- formato ----------

const pad = (n) => String(n).padStart(2, "0");
const timeOf = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const dayKey = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const fmtDay = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" });
function dayLabel(iso) {
  const key = dayKey(iso);
  const now = new Date();
  if (key === dayKey(now.toISOString())) return "Hoy";
  if (key === dayKey(new Date(now.getTime() - 86_400_000).toISOString())) return "Ayer";
  const text = fmtDay.format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
// Texto del usuario ya escapado, con los enlaces http(s) clicables.
const linkify = (html) =>
  html.replace(/https?:\/\/[^\s<]+/g, (url) => {
    const clean = url.replace(/[.,;:!?)\]]+$/, "");
    return `<a href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>${url.slice(clean.length)}`;
  });

// ---------- carga y tiempo real ----------

const isMissingColumn = (error) => ["42703", "PGRST204"].includes(error?.code) || /reply_to/i.test(error?.message || "") && /column|schema cache/i.test(error?.message || "");
const isMissingTable = (error) => ["42P01", "PGRST205"].includes(error?.code) || /does not exist|schema cache|could not find the table/i.test(error?.message || "");

async function fetchMessages(before = null) {
  let query = sb().from("chat_messages").select("*").order("created_at", { ascending: false }).limit(PAGE);
  if (before) query = query.lt("created_at", before);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

async function fetchAcks(ids) {
  if (!ids.length) return [];
  const { data, error } = await sb().from("chat_acks").select("*").in("message_id", ids);
  if (error) throw error;
  return data ?? [];
}

function mergeAcks(list) {
  for (const a of list) {
    const have = S.acks.get(a.message_id) ?? [];
    if (!have.some((x) => x.user_id === a.user_id)) S.acks.set(a.message_id, [...have, a]);
  }
}

// Los destinatarios llegan como lista; por si el canal en directo los manda como texto «{a,b}», se normalizan.
function normalize(m) {
  if (typeof m.to_users === "string") m.to_users = m.to_users.replace(/[{}"]/g, "").split(",").filter(Boolean);
  if (typeof m.mention_ids === "string") m.mention_ids = m.mention_ids.replace(/[{}"]/g, "").split(",").filter(Boolean);
  return m;
}

function insertMessage(m) {
  normalize(m);
  const have = S.messages.find((x) => x.id === m.id);
  if (have) {
    // El mensaje propio que se mostró al enviar: se queda con la hora real del servidor.
    if (have._pending !== undefined && m.created_at) have.created_at = m.created_at;
    if (have._queued && !have._pending) {
      Object.assign(have, m, { _queued: false, _failed: false });
      S.local.discard(m.id);
      redrawMessage(have);
    }
    return false;
  }
  S.messages.push(m);
  S.messages.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  return true;
}

function restoreQueue() {
  for (const m of S.local.pending()) {
    const have = S.messages.find((row) => row.id === m.id);
    if (have && confirmed(have)) S.local.discard(m.id);
    else if (!have) insertMessage({ ...m, _queued: true });
  }
}

async function load() {
  const local = S.local;
  if (S.loading || !current(local)) return;
  S.loading = true;
  S.failed = "";
  paint();
  if (S.visible && S.messages.length && !S.oldest) toBottom();
  const initial = new Set(S.messages.map((m) => m.id));
  try {
    if (navigator.onLine === false || state.offline) throw new TypeError("Sin conexión");
    const rows = await fetchMessages();
    if (!current(local)) return;
    // Conservar los envíos locales y lo recibido en directo durante la consulta.
    const extra = S.messages.filter((m) => !confirmed(m) || !initial.has(m.id));
    for (const m of S.messages) if (initial.has(m.id) && confirmed(m)) releaseUrls(m);
    S.messages = rows.map(normalize).reverse();
    S.oldest = S.messages[0]?.created_at;
    S.hasMore = rows.length === PAGE;
    for (const m of extra) if (!S.messages.some((r) => r.id === m.id)) insertMessage(m);
    restoreQueue();
    S.missing = S.interrupted = false;
    if (local.read("visto", null) == null) markSeen();
    ensureQuotes();
    const acks = await fetchAcks(rows.filter((m) => m.kind === "alerta").map((m) => m.id));
    if (current(local)) mergeAcks(acks);
  } catch (err) {
    if (!current(local)) return;
    if (isMissingTable(err)) S.missing = true;
    else if (isNetworkError(err)) S.interrupted = true;
    else S.failed = err.message || "No se pudo cargar el chat.";
  } finally {
    if (current(local)) {
      S.loading = false;
      paint();
      paintBadge();
      // La primera copia debe estar lista aunque se cierre o recargue inmediatamente.
      // Solo agrupamos las escrituras de actualizaciones en directo.
      if (!S.failed && !S.missing && !S.interrupted) local.snapshot(S.messages, S.acks, PAGE);
      if (S.visible) { positionOnEntry(); look?.welcome(); }
      if (!S.failed && !S.missing) { flushQueue(); live?.sync(true); }
    }
  }
}

async function loadMore() {
  const local = S.local;
  const rows = await fetchMessages(S.oldest);
  if (!current(local)) return;
  const acks = await fetchAcks(rows.filter((m) => m.kind === "alerta").map((m) => m.id));
  if (!current(local)) return;
  for (const m of rows) insertMessage(m);
  S.oldest = rows.at(-1)?.created_at ?? S.oldest;
  S.hasMore = rows.length === PAGE;
  mergeAcks(acks);
  const el = list(), before = el.scrollHeight, top = el.scrollTop;
  el.innerHTML = listHtml();
  el.scrollTop = top + el.scrollHeight - before;
  ensureAttachments();
  ensureQuotes();
}

async function loadSaved() {
  const local = S.local;
  const ids = [...S.saved].filter((id) => !S.messages.some((m) => m.id === id));
  if (!ids.length || offline()) return;
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const { data, error } = await sb().from("chat_messages").select("*").in("id", batch);
    if (!current(local)) return;
    if (error) throw error;
    for (const m of data) insertMessage(m);
    for (const id of batch) if (!data.some((m) => m.id === id)) S.saved.delete(id);
  }
  local.write("guardados", [...S.saved]);
  paint();
  ensureQuotes();
}

// Recoge lo que haya llegado desde el último mensaje (por si algún evento en directo se perdió).
async function catchUp() {
  const local = S.local;
  if (!current(local) || S.refreshing || S.missing || S.loading || navigator.onLine === false || state.offline) return;
  if (S.interrupted || S.failed) return load();
  flushQueue();
  live?.sync();
  S.refreshing = (async () => {
    try {
      const last = S.messages.findLast(confirmed)?.created_at;
      let query = sb().from("chat_messages").select("*").order("created_at", { ascending: true }).limit(100);
      if (last) query = query.gt("created_at", last);
      const { data, error } = await query;
      if (error) throw error;
      if (!current(local)) return;
      for (const m of data ?? []) onMessage(m, { silent: false });
      const open = S.messages.filter((m) => m.kind === "alerta").slice(-20).map((m) => m.id);
      const before = [...S.acks.values()].reduce((n, l) => n + l.length, 0);
      const acks = await fetchAcks(open);
      if (!current(local)) return;
      mergeAcks(acks);
      if ([...S.acks.values()].reduce((n, l) => n + l.length, 0) !== before) paintAlerts();
      if (S.visible) {
        const user = me();
        const ids = S.messages.filter(isSocial).map((m) => m.id);
        if (live?.enabled) ids.push(...S.messages.filter((m) => m.kind==="texto" && confirmed(m)).slice(-50).map((m) => m.id));
        for (let offset = 0; offset < ids.length; offset += 60) {
          const batch = ids.slice(offset, offset + 60);
          const latest = await sb().from("chat_messages").select("*").in("id", batch);
          if (!S.started || user !== me()) return;
          if (latest.error) throw latest.error;
          const rows = new Map((latest.data ?? []).map((m) => [m.id, m]));
          for (const id of batch) {
            if (rows.has(id)) updateMessage(rows.get(id));
            else onDeleted(id);
          }
        }
      }
    } catch (err) {
      if (current(local) && isNetworkError(err)) {
        S.interrupted = true;
        paintStatus();
      } else console.warn("Chat:", err.message || err);
    } finally {
      if (current(local)) S.refreshing = null;
    }
  })();
  return S.refreshing;
}

function subscribe() {
  if (S.channel || !sb()) return;
  const local = S.local;
  try {
    S.channel = sb()
      .channel("viaje-chat")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (e) => current(local) && onMessage(e.new))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_messages" }, (e) => current(local) && updateMessage(e.new))
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_messages" }, (e) => current(local) && onDeleted(e.old?.id))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_acks" }, (e) => current(local) && onAck(e.new))
      .on("broadcast", { event: "choca" }, (e) => current(local) && S.visible && !document.hidden && five.receive(e.payload))
      .subscribe();
  } catch (err) {
    console.warn("Chat en directo:", err.message || err);
  }
  // A veces el móvil mantiene el wifi mientras la conexión a internet se corta.
  // En ese caso el navegador no emite "online" al recuperar la señal.
  S.timer = setInterval(() => {
    if (document.hidden || navigator.onLine === false || !current(local)) return;
    if (state.offline) ctx.actions.refresh();
    else catchUp();
  }, 20_000);
}

function unsubscribe() {
  clearInterval(S.timer);
  S.timer = null;
  try {
    if (S.channel) sb()?.removeChannel?.(S.channel);
  } catch {
    /* ya cerrado */
  }
  S.channel = null;
}

// Para las celebraciones: lo cargado del chat (null si todavía no llegó) y los mensajes según entran.
const messageWatchers = new Set();
export const onChatMessage = (fn) => messageWatchers.add(fn);
export const chatMessages = () => (S.started && !S.loading ? S.messages : null);

function onMessage(m, { silent = false } = {}) {
  if (!current(S.local) || !m?.id || !insertMessage(m)) return;
  cacheRecent();
  live?.delivered();
  ensureAttachments();
  if (m.reply_to) ensureQuotes();
  const mine = isMine(m);
  if (S.visible && !document.hidden) {
    appendEl(m, mine);
    if (nearBottom()) {
      markSeen();
      if (!silent && m.kind==="texto" && !S.recording && Date.now()-Date.parse(m.created_at)<10000) look?.sent(messageMedia(m));
    } else paintBadge();
  } else {
    S.dirty = true;
    if (!silent) paintBadge();
  }
  if (!silent) for (const fn of messageWatchers) fn(m);
  if (!silent && m.kind === "texto") receiveFun(m);
  if (!mine && m.kind === "alerta" && (!m.to_users || m.to_users.includes(me()))) receiveAlert(m);
}

function onDeleted(id) {
  if (!id) return;
  journey?.maps.remove(id);
  live?.trackPin({ id });
  if (q("#chat-panel .chat-choices [data-id]")?.dataset.id === id) q("#chat-panel").close();
  if (S.saved.delete(id)) S.local?.write("guardados", [...S.saved]);
  const i = S.messages.findIndex((m) => m.id === id);
  if (i < 0) return;
  const [removed] = S.messages.splice(i, 1);
  releaseUrls(removed);
  cacheRecent();
  S.acks.delete(id);
  S.quotes.set(id, null); // las respuestas que lo citaban pasan a decir «Este mensaje fue eliminado»
  q(`[data-mid="${CSS.escape(id)}"]`)?.remove();
  repaintQuotes([id]);
  if (S.replyTo === id) clearReply();
  tidyDays();
  paintBadge();
}

function onAck(a) {
  if (!a?.message_id) return;
  mergeAcks([a]);
  cacheRecent();
  paintAlerts(a.message_id);
}

function updateMessage(result) {
  const row = Array.isArray(result) ? result[0] : result;
  if (!row?.id) return;
  if (row.kind !== "texto") return updateSocial(row);
  const have = quotedOf(row.id);
  if (have && have.pinned_at === row.pinned_at && have.edited_at === row.edited_at && have.body === row.body) return;
  live?.trackPin(row);
  if (!have || !confirmed(have)) return;
  const changed = have.body !== row.body || have.edited_at !== row.edited_at;
  Object.assign(have,normalize(row));
  cacheRecent();
  if (!changed) return;
  redrawMessage(have);
  repaintQuotes([row.id]);
  if (S.replyTo===row.id) paintReplying();
}

function updateSocial(row) {
  if (!row || !isSocial(row)) return;
  const have = S.messages.find((m) => m.id === row.id);
  if (!have || (have.social?.revision ?? -1) >= row.social.revision) return;
  Object.assign(have, normalize(row));
  cacheRecent();
  const node = q(`[data-mid="${CSS.escape(row.id)}"]`);
  if (!node) return;
  const focus = node.contains(document.activeElement) ? document.activeElement.dataset : null;
  node.outerHTML = messageHtml(have);
  if (focus) {
    const card = q(`[data-mid="${CSS.escape(row.id)}"]`);
    const button = [...card.querySelectorAll("[data-chat]")].find((b) => b.dataset.chat === focus.chat && b.dataset.choice === focus.choice);
    (button || card).focus({ preventScroll: true });
  }
}

export function postChatSocial(row) {
  if (!row || !isSocial(row)) return;
  onMessage(row);
  if (S.visible) openChatMessage(row.id);
  else toast("Invitación publicada en el chat.");
}

export async function openChatMessage(id, compose = false) {
  if (!messageId(id) && !compose) return;
  pendingCompose = compose;
  pendingFocus = id;
  if (!S.started || S.loading || !S.visible) return;
  pendingFocus = null;
  pendingCompose = false;
  if (!messageId(id)) {
    takePendingText();
    toBottom();
    q("#chat-input")?.focus();
    return;
  }
  if (!S.messages.some((m) => m.id === id)) {
    const user = me();
    try {
      const { data, error } = await sb().from("chat_messages").select("*").eq("id", id).maybeSingle();
      if (!S.started || user !== me()) return;
      if (error) throw error;
      if (!data) return toast("Este mensaje ya no está disponible.");
      insertMessage(data);
      paint();
    } catch {
      return toast("No se pudo abrir ese mensaje.");
    }
  }
  requestAnimationFrame(() => {
    if (!S.visible) return;
    if (compose && !S.replyTo && canReplyTo(id)) setReply(id);
    else if (compose) q("#chat-input")?.focus();
    gotoMessage(id);
    q(`[data-mid="${CSS.escape(id)}"].chat-social`)?.focus({ preventScroll: true });
  });
}

// ---------- alertas recibidas ----------

function receiveAlert(m) {
  const title = `🚨 ${m.name} manda una alerta`;
  const alert = ctx.actions.alert;
  if (typeof alert === "function") {
    alert({
      title,
      body: m.body,
      urgent: true,
      sticky: true,
      kind: "alerta",
      url: `#chat?m=${m.id}`,
      id: `alerta-${m.id}`,
      dedupeKey: `alerta-${m.id}`, // la misma clave que usa el aviso del servidor: sale una sola vez
      actions: [
        { label: "Ver", url: `#chat?m=${m.id}`, primary: true },
        { label: "Entendido", onClick: () => ackChat(m.id) },
      ],
    });
  } else {
    toast(`${title}: ${m.body}`, 12000);
    try {
      navigator.vibrate?.([500, 150, 500, 150, 900]);
    } catch {
      /* sin vibración */
    }
  }
}

export async function ackChat(id) {
  const local = S.local;
  if (!current(local)) return;
  const have = S.acks.get(id) ?? [];
  if (have.some((a) => a.user_id === me())) return;
  try {
    const { error } = await sb().from("chat_acks").insert({ message_id: id, name: getName() || "Viajero" });
    if (error && error.code !== "23505") throw error;
    if (!current(local)) return;
    mergeAcks([{ message_id: id, user_id: me(), name: getName() || "Viajero", at: new Date().toISOString() }]);
    cacheRecent();
    paintAlerts(id);
    // Si la alerta a pantalla completa sigue abierta (se confirmó desde el chat), se cierra: ya está atendida.
    document.querySelector(`.aviso-alert[data-id="${CSS.escape(`alerta-${id}`)}"] .aviso-btn:not(.primary)`)?.click();
  } catch (err) {
    toast(err.message || "No se pudo confirmar la alerta.");
  }
}

// ---------- respuestas citando un mensaje ----------

const clip = (text, n) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);
// Lo que se enseña de un mensaje citado: sus primeras palabras, o «📷 Foto» / «🎤 Nota de voz» si no tiene texto.
function snippetOf(m) {
  const link=klipyItem(m.body?.split("\n")[0]);
  const body = link ? "KLIPY · "+link.label : String(m.body ?? "").replace(/\s+/g, " ").trim();
  const mark = m.attached_photo ? "📷 " : m.attached_audio ? "🎤 " : "";
  return clip(body ? `${mark}${body}` : m.attached_photo ? "📷 Foto" : m.attached_audio ? "🎤 Nota de voz" : "", 90);
}
// El mensaje al que contesta `reply_to`: de la lista cargada o, si es muy antiguo, el que se pidió aparte. null = ya no existe.
const quotedOf = (id) => S.messages.find((x) => x.id === id) ?? (S.quotes.has(id) ? S.quotes.get(id) : undefined);

function quoteHtml(m) {
  if (!m.reply_to) return "";
  const original = quotedOf(m.reply_to);
  const gone = original === null;
  const who = gone ? "" : original ? (original.user_id && original.user_id === me() ? "Tú" : original.name) : "";
  const text = gone ? "Este mensaje fue eliminado" : original ? snippetOf(original) : "Cargando…";
  return `<button type="button" class="cquote ${gone ? "is-gone" : ""}" data-chat="goto" data-id="${esc(m.reply_to)}" style="--h:${hueOf(original?.name ?? "")}" ${gone ? "disabled" : ""} aria-label="${esc(`Mensaje citado${who ? ` de ${who}` : ""}: ${text}`)}">${who ? `<strong>${esc(who)}</strong>` : ""}<span>${esc(text)}</span></button>`;
}

// Pide los mensajes citados que no están en la lista (por ser anteriores a lo cargado) y repinta sus citas.
async function ensureQuotes() {
  const loaded = new Set(S.messages.map((m) => m.id));
  const ids = [S.replyTo, ...S.messages.map((m) => m.reply_to)];
  const need = [...new Set(ids.filter((id) => id && !loaded.has(id) && !S.quotes.has(id) && !S.quoteLoading.has(id)))];
  if (!need.length || !sb() || offline()) return;
  const local = S.local;
  need.forEach((id) => S.quoteLoading.add(id));
  try {
    for (let i = 0; i < need.length; i += 50) {
      const batch = need.slice(i, i + 50);
      const { data, error } = await sb().from("chat_messages").select("id,user_id,name,kind,body,attached_photo,attached_audio").in("id", batch);
      if (error) throw error;
      if (!current(local)) return;
      const found = new Map((data ?? []).map((r) => [r.id, r]));
      for (const id of batch) S.quotes.set(id, found.get(id) ?? null);
    }
  } catch (err) {
    console.warn("Chat (citas):", err.message || err);
  } finally {
    if (current(local)) need.forEach((id) => S.quoteLoading.delete(id));
  }
  repaintQuotes(need);
  if (need.includes(S.replyTo)) paintReplying();
}

function repaintQuotes(ids) {
  const set = new Set(ids);
  for (const m of S.messages) {
    if (!m.reply_to || !set.has(m.reply_to)) continue;
    const node = q(`[data-mid="${CSS.escape(m.id)}"] .cquote`);
    if (node) node.outerHTML = quoteHtml(m);
  }
}

function gotoMessage(id) {
  const node = q(`[data-mid="${CSS.escape(id)}"]`);
  if (!node && messageId(id) && !S.messages.some((m) => m.id === id)) return openChatMessage(id);
  if (!node) return toast("Ese mensaje es más antiguo: toca «Ver mensajes anteriores» arriba del chat.", 6000);
  node.scrollIntoView({ block: "center", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  node.classList.remove("is-flash");
  void node.offsetWidth; // reinicia la animación si ya la tenía
  node.classList.add("is-flash");
}

const canReplyTo = (id) => {
  const m = S.messages.find((x) => x.id === id);
  return Boolean(m) && m.kind === "texto" && confirmed(m) && canChat();
};

function setReply(id) {
  if (!canReplyTo(id) || S.recording) return;
  const stick = nearBottom(); // la barra «Respondiendo a…» le quita sitio a la lista: si estaba abajo, se queda abajo
  closePanels();
  S.replyTo = id;
  saveDraft();
  paintComposer();
  if (stick) toBottom();
  q("#chat-input")?.focus();
}

function clearReply() {
  if (!S.replyTo) return;
  const stick = nearBottom();
  S.replyTo = null;
  saveDraft();
  paintComposer();
  if (stick) toBottom();
}

// ---------- fotos y notas de voz de los mensajes ----------

// Las fotos y audios que llegan por el chat se cargan con el resto de datos del viaje; si aún no están, se pide un refresco.
let attachTimer = null;
function ensureAttachments() {
  const photoIds = new Set(state.photos.map((p)=>p.id));
  const missing = S.messages.some((m) => (m.journey?.type==="album" && m.journey.ids.some((id)=>!photoIds.has(id))) || (m.attached_photo && !photoIds.has(m.attached_photo)) || (m.attached_audio && !(state.audios ?? []).some((a) => a.id === m.attached_audio)));
  if (!missing || attachTimer) return;
  attachTimer = setTimeout(async () => {
    attachTimer = null;
    try {
      await ctx.actions.refresh();
    } catch {
      /* se reintenta con el siguiente mensaje */
    }
    repaintAttachments();
  }, 1500);
}

// ---------- dibujo ----------

const avatar = (name) => `<span class="person-dot sm" style="--h:${hueOf(name)}" aria-hidden="true">${esc(String(name).charAt(0).toUpperCase())}</span>`;

function attachmentHtml(m) {
  if (m.journey) return tripAttachment(m);
  const photo = m.attached_photo && state.photos.find((p) => p.id === m.attached_photo);
  const audio = m.attached_audio && (state.audios ?? []).find((a) => a.id === m.attached_audio);
  const item = messageMedia(m);
  let out = item ? mediaHtml(item) : "";
  if (m.attached_photo || m._photoUrl) {
    const hidden = fiesta.interaction(m.body)?.type === "surprise" && !isMine(m) && !revealed().has(m.id);
    out += photo || m._photoUrl
      ? `<button type="button" class="chat-photo ${hidden ? "surprise" : ""}" data-chat="${hidden ? "surprise" : "photo"}" data-id="${esc(hidden ? m.id : m.attached_photo)}" aria-label="${hidden ? "Destapar la foto sorpresa" : "Ver la foto"}"><img ${photo ? photoAttrs(photo) : `src="${esc(m._photoUrl)}"`} alt="" loading="lazy" decoding="async">${hidden ? "<span>🎁 Toca para verla</span>" : ""}</button>${photo && !hidden ? photoMeta(photo) : ""}`
      : `<span class="chat-wait">📷 Cargando la foto…</span>`;
  }
  if (m.attached_audio) {
    const url = audio?.audio_url ?? m._audioUrl;
    out += url
      ? voiceHtml(url, audio?.seconds ?? m._seconds ?? 0)
      : `<span class="chat-wait">${offline() ? "Audio disponible con conexión" : "🎤 Cargando el audio…"}</span>`;
  }
  return out;
}

// Lugar y hora bajo la foto. Sin ubicación solo sale la hora.
function photoMeta(photo) {
  // taken_at es la hora de reloj de la cámara (se muestra sin convertir); created_at es un instante real.
  const when = (photo.taken_at ? fmtStampWallClock : fmtStamp).format(new Date(photoTime(photo)));
  if (!hasCoords(photo)) return `<small class="chat-photo-meta"><span>${esc(when)}</span></small>`;
  const near = nearest(photo, state.activities.filter(hasCoords), 0.4);
  return `<button type="button" class="chat-photo-meta" data-chat="photo-map" data-id="${esc(photo.id)}">${icon("pin", 13)}<span>${near ? esc(near.title) : "Ver en el mapa"} · ${esc(when)}</span></button>`;
}

function optionsButton(m) {
  return `<button type="button" class="chat-options" data-chat="options" data-id="${esc(m.id)}" aria-label="Opciones del mensaje" aria-haspopup="dialog">${S.saved.has(m.id) ? icon("star", 15) : ""}${icon("more", 17)}</button>`;
}

function textHtml(m) {
  const mine = isMine(m);
  const fun = m.journey ? null : fiesta.interaction(m.body);
  let body = m.journey && /^(📸 \d+ fotos|🎥 Videomensaje|📍 Ubicación en vivo)$/.test(m.body) ? "" : fun ? fun.note : messageMedia(m) ? m.body.split("\n").slice(1).join("\n") : m.body;
  const video = fun || m.journey ? null : videoOf(body);
  if (video && body.trim() === video.raw) body = ""; // solo el enlace: basta la tarjeta
  const short = body && shortEmojiMessage(body);
  const mentioned = m.mention_ids?.includes(me());
  return `<div class="cmsg ${mentioned ? "mentioned" : ""} ${mine ? "mine" : ""} ${m._failed ? "is-failed" : ""} ${m._pending ? "is-pending" : ""}" data-mid="${esc(m.id)}">
    ${mine ? "" : avatar(m.name)}
    <div class="cbubble" data-chat="bubble">
      ${mine ? "" : `<strong class="cwho" style="--h:${hueOf(m.name)}">${esc(m.name)}</strong>`}
      ${quoteHtml(m)}
      ${attachmentHtml(m)}
      ${fun ? fiesta.cardHtml(fun, m, getName(), mine) : ""}
      ${video ? videoCard(video) : ""}
      ${body ? `<p${short ? ' class="chat-emoji-message" data-chat="burst"' : ""}>${mentionText(body,linkify)}</p>` : ""}
      ${confirmed(m) && suggestsPlan(m) ? `<button type="button" class="trip-plan" data-chat="plan-message" data-id="${esc(m.id)}">${icon("calendarPlus",15)} <span>${linkedPlan(m)?"Ver plan":"Crear plan"}</span></button>` : ""}
      ${confirmed(m) && body && !fun ? iaTranslateHtml("chat", m.id, body) : ""}
      <div class="cmeta">${confirmed(m) ? `${reactionBarHtml("chat", m.id)}
        ${m.edited_at ? "<span>editado ·</span>" : ""}<time>${esc(timeOf(m.created_at))}</time>
        ${mine ? live?.receiptHtml(m.id) || "" : ""}
        <button type="button" class="chat-reply-btn" data-chat="reply" data-id="${esc(m.id)}" aria-label="Responder a este mensaje">${icon("reply", 16)}</button>
        ${optionsButton(m)}` : m._pending ? "Enviando…" : m._queued ?
          `En espera · <button type="button" class="link-btn" data-chat="cancel-queued" data-id="${esc(m.id)}">Cancelar envío</button>` :
          `<button type="button" class="link-btn" data-chat="retry" data-id="${esc(m.id)}">No se envió · Reintentar</button>`}</div>
    </div>
  </div>`;
}

function alertHtml(m) {
  const mine = isMine(m);
  const acks = S.acks.get(m.id) ?? [];
  const mineAck = acks.some((a) => a.user_id === me());
  const to = m.to_users?.length ? m.to_users.map(nameOf).join(", ") : "todos";
  const seenBy = acks.filter((a) => a.user_id !== m.user_id).map((a) => a.name);
  const expected = m.to_users?.length ? m.to_users : [...knownPeople().keys()].filter((id) => id !== m.user_id);
  const missing = expected.filter((id) => !acks.some((a) => a.user_id === id)).map(nameOf);
  const status = seenBy.length ? `✓ Lo vieron: ${esc(seenBy.join(", "))}` : "Nadie la ha confirmado todavía";
  const pending = mine && missing.length ? `<span class="calert-missing">Faltan: ${esc(missing.join(", "))}</span>` : "";
  const action = !mine && !mineAck && (!m.to_users || m.to_users.includes(me())) ? `<button type="button" class="calert-ok" data-chat="ack" data-id="${esc(m.id)}">Entendido</button>` : !mine && mineAck ? `<span class="calert-you">✓ Lo viste</span>` : "";
  return `<div class="calert" data-mid="${esc(m.id)}" data-kind="alerta">
    <div class="calert-head"><span aria-hidden="true">🚨</span><strong>${mine ? "Tu alerta" : `Alerta de ${esc(m.name)}`}</strong><small>para ${esc(to)} · ${esc(timeOf(m.created_at))}</small>${optionsButton(m)}</div>
    <p class="calert-body">${esc(m.body)}</p>
    <div class="calert-foot"><span class="calert-acks">${status}</span>${pending}${action}${mine ? `<button type="button" class="link-btn chat-del" data-chat="delete" data-id="${esc(m.id)}">Borrar</button>` : ""}</div>
  </div>`;
}

const messageHtml = (m) => isSocial(m) ? socialHtml(m, timeOf(m.created_at), optionsButton(m)) : m.kind === "alerta" ? alertHtml(m) : textHtml(m);

function listHtml() {
  if (!S.messages.length) return `<div class="chat-empty"><span>${icon("conversation", 38)}</span>
    <strong>${offline() ? "Sin mensajes guardados" : "El primer mensaje es tuyo"}</strong>
    <p>${offline() ? "Los textos que envíes quedarán en espera hasta que vuelva la conexión." : "Escribe al grupo o toca + para enviar una foto, organizar un plan o hacer una encuesta."}</p></div>`;
  let day = "";
  let out = S.hasMore ? `<button type="button" class="chat-more" data-chat="more">Ver mensajes anteriores</button>` : "";
  for (const m of S.messages) {
    const key = dayKey(m.created_at);
    if (key !== day) {
      day = key;
      out += `<div class="chat-day" data-day="${esc(key)}"><span>${esc(dayLabel(m.created_at))}</span></div>`;
    }
    if (S.firstNew === m.id) out += '<div class="chat-unread">Mensajes nuevos</div>';
    out += messageHtml(m);
  }
  return out;
}

const list = () => q("#chat-list");
const nearBottom = () => {
  const el = list();
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 90;
};
function keepBottom(change) {
  const box = list();
  const follow = S.visible && nearBottom();
  change();
  if (follow) box.scrollTop = box.scrollHeight;
}

function toBottom() {
  const el = list();
  if (el) el.scrollTop = el.scrollHeight;
  S.unseenBelow = 0;
  if (S.visible && !document.hidden && !S.loading) markSeen();
  paintPill();
}

// Un mensaje nuevo al final (sin repintar los demás: así no se corta un audio que suena).
function appendEl(m, mine) {
  const el = list();
  if (!el) return;
  if (el.querySelector(".chat-empty")) el.innerHTML = "";
  const stick = mine || nearBottom();
  const key = dayKey(m.created_at);
  const days = el.querySelectorAll(".chat-day");
  if (days.item(days.length - 1)?.dataset.day !== key) el.insertAdjacentHTML("beforeend", `<div class="chat-day" data-day="${esc(key)}"><span>${esc(dayLabel(m.created_at))}</span></div>`);
  el.querySelector(`[data-mid="${CSS.escape(m.id)}"]`)?.remove();
  el.insertAdjacentHTML("beforeend", messageHtml(m));
  fiesta.tickCountdowns(el);
  if (stick) toBottom();
  else {
    S.unseenBelow++;
    paintPill();
  }
}

// Quita los rótulos de día que se hayan quedado sin mensajes.
function tidyDays() {
  const el = list();
  if (!el) return;
  for (const day of el.querySelectorAll(".chat-day")) {
    const next = day.nextElementSibling;
    if (!next || next.classList.contains("chat-day")) day.remove();
  }
  if (!S.messages.length) el.innerHTML = listHtml();
}

function paintAlerts(id = null) {
  const el = list();
  if (!el) return;
  for (const m of S.messages) {
    if (m.kind !== "alerta" || (id && m.id !== id)) continue;
    const node = el.querySelector(`[data-mid="${CSS.escape(m.id)}"]`);
    if (node) node.outerHTML = alertHtml(m);
  }
}

function releaseUrls(m) {
  for (const key of ["_photoUrl", "_audioUrl"]) {
    if (m[key]) URL.revokeObjectURL(m[key]);
    delete m[key];
  }
}

const albumLayouts=new WeakMap();
function repaintAttachments() {
  const el = list();
  if (!el) return;
  for (const m of S.messages) {
    if (suggestsPlan(m)) {
      const label=el.querySelector(`[data-mid="${CSS.escape(m.id)}"] .trip-plan span`);
      const text=linkedPlan(m) ? "Ver plan" : "Crear plan";
      if (label && label.textContent!==text) label.textContent=text;
    }
    if (m.journey?.type==="album") {
      const grid=el.querySelector(`[data-mid="${CSS.escape(m.id)}"] .trip-album`);
      if (!grid) continue;
      const html=tripAttachment(m);
      if (albumLayouts.get(grid)!==html) {
        const next=document.createElement("template");
        next.innerHTML=html;
        const updated=next.content.firstElementChild;
        grid.replaceWith(updated);
        albumLayouts.set(updated,html);
      }
    }
    if (!m.attached_photo && !m.attached_audio) continue;
    const node = el.querySelector(`[data-mid="${CSS.escape(m.id)}"]`);
    if (!node || (!node.querySelector(".chat-wait") && !m._photoUrl && !m._audioUrl)) continue;
    const playing = [...node.querySelectorAll("audio")].some((a) => !a.paused);
    if (playing) continue;
    if (m._photoUrl && state.photos.some((p) => p.id === m.attached_photo)) {
      URL.revokeObjectURL(m._photoUrl);
      delete m._photoUrl;
    }
    if (m._audioUrl && state.audios?.some((a) => a.id === m.attached_audio && a.audio_url)) {
      URL.revokeObjectURL(m._audioUrl);
      delete m._audioUrl;
    }
    node.outerHTML = messageHtml(m);
  }
}

function paintPill() {
  const pill = q("#chat-new");
  if (!pill) return;
  const hide = nearBottom();
  if (pill.hidden !== hide) pill.hidden = hide;
  if (hide || pill.dataset.count === String(S.unseenBelow)) return;
  pill.dataset.count = String(S.unseenBelow);
  pill.innerHTML = icon("down", 18) + (S.unseenBelow ? ` ${S.unseenBelow} ${S.unseenBelow === 1 ? "nuevo" : "nuevos"}` : "");
}

const seenAt = () => Date.parse(S.local?.read("visto", "") || "") || 0;
function markSeen() {
  if (!current(S.local)) return;
  const last = S.messages.findLast(confirmed)?.created_at;
  if (last && Date.parse(last) > seenAt()) S.local.write("visto", last);
  else if (!last && !seenAt()) S.local.write("visto", new Date().toISOString());
  paintBadge();
}
function unreadMessages() {
  const t = seenAt();
  return S.messages.filter((m) => !isMine(m) && Date.parse(m.created_at) > t && (!m.to_users || m.to_users.includes(me())));
}
const unread = () => unreadMessages().length;
export const chatUnread = unread;
function paintBadge() {
  const tab = document.querySelector('.tab[data-view="chat"]');
  if (!tab) return;
  let badge = tab.querySelector(".tab-badge");
  if (!badge) {
    badge = document.createElement("span");
    badge.className = "tab-badge";
    badge.hidden = true;
    tab.append(badge);
  }
  const unseen = S.loading && !seenAt() ? [] : unreadMessages();
  const n = unseen.length;
  badge.hidden = n === 0;
  badge.textContent = n > 99 ? "99+" : String(n);
  badge.classList.toggle("has-alert", unseen.some((m) => m.kind === "alerta"));
  tab.setAttribute("aria-label", n ? `Chat, ${n} sin leer` : "Chat");
}

// ---------- estructura de la pantalla ----------

function buildUi() {
  const el = root();
  if (!el || el.dataset.ready) return;
  el.dataset.ready = "1";
  el.innerHTML = `<div class="chat-shell">
    <div class="chat-status" id="chat-status" role="status" hidden></div>
    <div class="trip-stories"><div class="story-bar" id="chat-stories" aria-label="Historias" hidden></div><div class="story-bar" id="chat-recaps" hidden></div>
      <button type="button" data-chat="personalize" class="look-open" title="Personalizar chat" aria-label="Personalizar chat" aria-haspopup="dialog">${icon("sparkle",22)}</button></div>
    <div class="chat-pins" id="chat-pins" aria-label="Mensajes fijados" hidden></div>
    <div class="chat-history">
    <div class="chat-list" id="chat-list" role="log" aria-live="polite" aria-label="Mensajes del chat"></div>
    <button type="button" class="chat-new" id="chat-new" aria-label="Ir al último mensaje" hidden></button>
    </div>
    <div id="chat-typing" role="status" hidden></div>
    <dialog class="chat-panel chat-extra" id="chat-extra" aria-labelledby="chat-extra-title"></dialog>
    <dialog class="chat-panel" id="chat-panel" aria-labelledby="chat-panel-title"></dialog>
    <div class="chat-compose" id="chat-compose">
      <div class="chat-alert" id="chat-alert" hidden></div>
      <div class="chat-replying" id="chat-replying" hidden></div>
      <div class="chat-previews" id="chat-previews" hidden></div>
      <div class="chat-rec" id="chat-rec" hidden></div>
      <div class="chat-emoji" id="chat-emoji" hidden>
        <div class="chat-filters" id="chat-art-tabs" role="group" aria-label="Biblioteca"></div>
        <input type="search" id="chat-emoji-search" placeholder="Buscar emoji" aria-label="Buscar emoji" autocomplete="off">
        <div id="chat-emoji-results"></div>
      </div>
      ${toolsHtml()}
      <button type="button" id="chat-humor" data-chat="kp-hint" hidden></button>
      <div id="chat-mentions" aria-label="Mencionar a un viajero" hidden></div>
      <form class="chat-form" id="chat-form" autocomplete="off">
        <button type="button" class="chat-plus" data-chat="tools" aria-expanded="false" aria-controls="chat-tools" aria-label="Más opciones del chat">${icon("plus", 24)}</button>
        <div class="chat-field">
          <textarea id="chat-input" rows="1" maxlength="1000" placeholder="Mensaje" enterkeyhint="send" aria-label="Mensaje"></textarea>
          <button type="button" class="chat-emoji-toggle" data-chat="emoji" aria-expanded="false" aria-controls="chat-emoji" aria-label="Emojis">${icon("smile", 23)}</button>
        </div>
        <button type="button" class="chat-mic" data-chat="mic" aria-label="Grabar nota de voz" hidden>${icon("mic", 23)}</button>
        <button type="submit" class="chat-send" id="chat-send" aria-label="Enviar el mensaje">${icon("send", 21)}</button>
      </form>
    </div>
  </div>`;
  initVoice(el);
  onReaction((row) => {
    if (row.target_kind !== "chat" || !S.visible) return;
    const bubble = q(`[data-mid="${CSS.escape(String(row.target_id))}"] .cbubble`);
    if (bubble) fiesta.floatEmoji(row.emoji, bubble.getBoundingClientRect());
  });
  el.addEventListener("click", onClick);
  el.addEventListener("click", (event) => {
    if (event.target.closest("#chat-list, #chat-input") && !q("#chat-tools").hidden) closePanels();
  });
  $("#chat-search-open").innerHTML = icon("search", 22);
  $("#chat-search-open").addEventListener("click", () => {
    closePanels();
    searchChat(q("#chat-panel"), {
      state: S, label: (m) => `${dayLabel(m.created_at)} · ${timeOf(m.created_at)}`,
      snippet: snippetOf, loadMore, loadSaved, go: (id) => requestAnimationFrame(() => gotoMessage(id)),
    });
  });
  // Tocar una herramienta mientras se escribe no debe desplazar el cuadro de texto.
  el.addEventListener("mousedown", (event) => {
    if (event.target.closest("#chat-compose button")) event.preventDefault();
  });
  el.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.target.id === "chat-form") send();
  });
  const input = el.querySelector("#chat-input");
  q("#chat-emoji-search").addEventListener("input", (event) => {
    art?.paintPicker();
  });
  el.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.target.closest("dialog")) return;
    if (!q("#chat-emoji").hidden || !q("#chat-tools").hidden || S.alertOpen) {
      event.preventDefault();
      closePanels();
      input.focus();
    } else if (S.replyTo) clearReply();
  });
  input.addEventListener("blur", () => { if (!S.recording) live?.stop(); });
  input.addEventListener("click", () => live?.suggest());
  input.addEventListener("input", () => {
    live?.input();
    autosize();
    saveDraft();
  });
  input.addEventListener("paste", (event) => {
    const files = [...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith("image/"));
    const file=files[0];
    if (files.length>1) {event.preventDefault();return journey?.photos(files);}
    if (!file) return;
    event.preventDefault();
    attachPhoto(file);
  });
  input.addEventListener("keydown", (event) => {
    if (!q("#chat-mentions").hidden && !event.isComposing) {
      if (event.key === "Escape") { event.preventDefault(); live?.stop(); return; }
      if (event.key === "Tab" || event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        q("#chat-mentions button")?.click();
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send();
    }
  });
  longPressOptions(list());
  initSwipeReply(list(), { canReply: canReplyTo, onReply: setReply });
  // Doble toque sobre el texto en el móvil. No interfiere con enlaces, botones ni selección con ratón.
  let tap;
  list().addEventListener("pointerup", (event) => {
    const row = event.target.closest(".cmsg");
    if (event.pointerType !== "touch" || !row || !event.target.matches(".cbubble > p") || offline()) {
      tap = null;
      return;
    }
    const id = row.dataset.mid;
    if (tap && tap.id === id && event.timeStamp - tap.time < 330 &&
        Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 20 && canReplyTo(id)) {
      likeOnce("chat", id);
      tap = null;
    } else tap = { id, time: event.timeStamp, x: event.clientX, y: event.clientY };
  });
  list().addEventListener("scroll", () => {
    if (nearBottom()) {
      S.unseenBelow = 0;
      if (S.visible && !S.loading && !document.hidden && unread()) markSeen();
    }
    paintPill();
  }, { passive: true });
  fitViewport();
  window.visualViewport?.addEventListener("resize", fitViewport);
  window.visualViewport?.addEventListener("scroll", fitViewport);
}

// Con el teclado abierto el área visible se encoge: el chat se ajusta a ella para que escribir no deje el cuadro tapado.
function fitViewport() {
  const el = root();
  const vv = window.visualViewport;
  if (!el || !vv) return;
  document.body.classList.toggle("chat-keyboard", vv.height < window.innerHeight - 100);
  const top = el.getBoundingClientRect().top - (vv.offsetTop || 0);
  el.style.setProperty("--chat-h", `${Math.max(240, Math.round(vv.height - Math.max(0, top)))}px`);
}

function autosize() {
  const input = q("#chat-input");
  if (!input) return;
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  syncSendButton();
}

function updateHumor() {
  const button=q("#chat-humor");
  const hint=art && !S.art && !S.photo && !S.audio && !S.recording && q("#chat-emoji").hidden && q("#chat-tools").hidden &&
    !S.alertOpen && q("#chat-mentions").hidden && humorHint(q("#chat-input").value);
  button.hidden=!hint;
  if (hint) {
    button.dataset.text=hint.term;
    button.textContent=hint.icon+" Buscar en KLIPY · "+hint.term;
  }
}

function syncSendButton() {
  updateHumor();
  const ready = Boolean(q("#chat-input").value.trim() || S.photo || S.audio || S.art);
  const mic = !ready && canRecord() && !offline();
  q(".chat-mic").hidden = !mic;
  q(".chat-send").hidden = mic;
  q(".chat-send").disabled = !ready || S.sending;
  q(".chat-mic").disabled = S.sending;
}

// Estado general: cargando, error, sin tablas, demo… y la lista.
function paint() {
  const el = root();
  if (!el) return;
  buildUi();
  paintStatus();
  const demo = ctx.store?.mode !== "supabase";
  if (!S.visible && current(S.local)) {
    S.dirty = true;
    return;
  }
  const box = list();
  if (S.loading && !S.messages.length) box.innerHTML = `<div class="chat-empty"><span aria-hidden="true">💬</span><strong>Cargando el chat…</strong></div>`;
  else if (demo || S.missing) box.innerHTML = "";
  else {
    box.innerHTML = listHtml();
    S.dirty = false;
    fiesta.tickCountdowns(box);
  }
  paintComposer();
}

function paintStatus() {
  const status = q("#chat-status");
  const demo = ctx.store?.mode !== "supabase";
  let message = "";
  if (demo) message = "El chat está disponible al iniciar sesión con tu grupo de viaje.";
  else if (S.missing) message = "Falta activar el chat en Supabase. Consulta Ajustes → Estado de la base de datos.";
  else if (S.failed) message = 'No se pudo cargar el chat. <button type="button" class="link-btn" data-chat="reload">Reintentar</button>';
  else if (offline()) message = 'Sin conexión · Los textos se enviarán al volver la señal. <button type="button" class="link-btn" data-chat="reload">Reintentar</button>';
  status.hidden = !message;
  status.innerHTML = message;
  q("#chat-compose").hidden = Boolean(demo || S.missing || !canChat());
  syncSendButton();
}

function paintComposer() {
  const previews = q("#chat-previews");
  if (!previews) return;
  const items = [];
  if (S.art) items.push(`<span class="pv chat-art">${graphic(S.art)}<button type="button" class="mini-x" data-chat="clear-art" aria-label="Quitar imagen">✕</button></span>`);
  if (S.photo) items.push(`<span class="pv"><img src="${esc(S.photo.url)}" alt="Foto para enviar"><button type="button" class="mini-x" data-chat="clear-photo" aria-label="Quitar la foto">✕</button></span>`);
  if (S.audio) items.push(`<span class="pv pv-audio">${voiceHtml(S.audio.url,S.audio.seconds)}<button type="button" class="mini-x" data-chat="clear-audio" aria-label="Quitar el audio">✕</button></span>`);
  previews.hidden = !items.length;
  previews.innerHTML = items.join("");
  const recording = Boolean(S.recording);
  const rec = q("#chat-rec");
  rec.hidden = !recording;
  rec.innerHTML = recording
    ? `<span class="rec-dot" aria-hidden="true"></span><strong>Grabando <span id="chat-rec-t">${esc(clock(S.recSeconds))}</span></strong><button type="button" class="btn small primary" data-chat="rec-stop">Parar</button><button type="button" class="btn small ghost" data-chat="rec-cancel">Cancelar</button>${canDictate()?'<button type="button" class="btn small ghost" data-chat="dictate">Transcribir</button>':""}`
    : "";
  paintReplying();
  if (recording) closePanels();
  q("#chat-form").hidden = recording;
  syncSendButton();
  paintAlertPanel();
}

function paintReplying() {
  const bar = q("#chat-replying");
  if (!bar) return;
  const m = S.replyTo && quotedOf(S.replyTo);
  if (!m && !S.loading && !S.quoteLoading.has(S.replyTo)) S.replyTo = null;
  bar.hidden = !m || Boolean(S.recording);
  bar.innerHTML = m
    ? `<span class="chat-replying-ico" aria-hidden="true">↩</span><span class="chat-replying-txt" style="--h:${hueOf(m.name)}"><strong>${esc(isMine(m) ? "Tú" : m.name)}</strong><small>${esc(snippetOf(m))}</small></span><button type="button" class="mini-x" data-chat="reply-cancel" aria-label="Cancelar la respuesta">✕</button>`
    : "";
}

// ---------- el panel de «Alerta» ----------

function paintAlertPanel() {
  const panel = q("#chat-alert");
  const toggle = q('[data-chat="alert-open"]');
  if (!panel) return;
  toggle?.setAttribute("aria-expanded", String(S.alertOpen));
  panel.hidden = !S.alertOpen || Boolean(S.recording);
  if (panel.hidden) return;
  const people = others();
  const prev = panel.querySelector("#chat-alert-text")?.value ?? "";
  const keep = panel.querySelector("#chat-alert-text") === document.activeElement;
  const picked = S.alertTo.size;
  const wait = Math.max(0, Math.ceil((S.alertUntil - Date.now()) / 1000));
  const target = picked ? `${picked} ${picked === 1 ? "persona" : "personas"}` : people.length ? `todos (${people.length})` : "todos";
  panel.innerHTML = `<div class="chat-alert-head"><strong>🚨 Enviar una alerta</strong><small>Hace sonar el móvil de quien la reciba, aunque lo tenga en silencio de avisos.</small></div>
    <div class="chat-templates" role="group" aria-label="Alertas rápidas">${TEMPLATES.map(([e, t]) => `<button type="button" class="chip-btn" data-chat="template" data-text="${esc(t)}"><span aria-hidden="true">${e}</span> ${esc(t)}</button>`).join("")}</div>
    <input id="chat-alert-text" maxlength="200" placeholder="Escribe la alerta…" value="${esc(prev)}" aria-label="Mensaje de la alerta" autocomplete="off">
    <div class="chat-to" role="group" aria-label="A quién se envía"><span class="chat-to-label">Para:</span>
      <button type="button" class="chip-btn ${picked ? "" : "is-on"}" data-chat="to-all" aria-pressed="${!picked}">Todos</button>
      ${people.map(([id, name]) => `<button type="button" class="chip-btn ${S.alertTo.has(id) ? "is-on" : ""}" data-chat="to" data-id="${esc(id)}" aria-pressed="${S.alertTo.has(id)}">${esc(name)}</button>`).join("")}</div>
    <div class="chat-alert-actions"><button type="button" class="btn ghost" data-chat="alert-close">Cancelar</button>
      <button type="button" class="btn danger-solid" data-chat="alert-send" ${S.alertBusy || wait ? "disabled" : ""}>${S.alertBusy ? "Enviando…" : wait ? `Espera ${wait} s` : `🚨 Enviar a ${esc(target)}`}</button></div>`;
  if (keep) {
    const input = panel.querySelector("#chat-alert-text");
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
}

let alertTick = null;
function tickAlert() {
  clearInterval(alertTick);
  alertTick = setInterval(() => {
    paintAlertPanel();
    if (Date.now() >= S.alertUntil) clearInterval(alertTick);
  }, 1000);
}

async function sendAlert() {
  if (offline()) return toast("Se necesita conexión para enviar una alerta.");
  const text = (q("#chat-alert-text")?.value ?? "").trim();
  if (!text) return toast("Escribe el mensaje de la alerta.");
  const ids = [...S.alertTo];
  const count = ids.length || others().length;
  const who = ids.length ? ids.map(nameOf).join(", ") : "todos";
  if (!confirm(`¿Enviar la alerta «${text}» a ${who}?${count ? `\n\nSonará en ${count} ${count === 1 ? "móvil" : "móviles"}.` : ""}`)) return;
  S.alertBusy = true;
  paintAlertPanel();
  try {
    const { data, error } = await sb().rpc("send_alert", { p_body: text, p_to: ids.length ? ids : null, p_name: getName() || null });
    if (error) throw error;
    S.alertOpen = false;
    q("#chat-alert").replaceChildren();
    S.alertTo.clear();
    S.alertUntil = Date.now() + ALERT_GAP_MS;
    const { data: row } = await sb().from("chat_messages").select("*").eq("id", data).maybeSingle();
    if (row) onMessage(row, { silent: true });
    toast("🚨 Alerta enviada.");
  } catch (err) {
    toast(isMissingTable(err) || /send_alert/i.test(err.message || "") ? "Falta ejecutar todo_en_uno.sql en Supabase para enviar alertas." : err.message || "No se pudo enviar la alerta.");
    if (/Espera unos segundos/.test(err.message || "")) {
      S.alertUntil = Date.now() + ALERT_GAP_MS;
      tickAlert();
    }
  } finally {
    S.alertBusy = false;
    paintAlertPanel();
    if (S.alertUntil > Date.now()) tickAlert();
  }
}

// ---------- diversión, cámara y vídeos ----------

const revealed = () => new Set(S.local?.read("sorpresas", []) ?? []);
const seenFx = () => new Set(S.local?.read("fx-vistos", []) ?? []);
const markFx = (id) => S.local?.write("fx-vistos", [...seenFx(), id].slice(-200));
function playFun(item, asked = false) {
  const seen = fiesta.playInteraction(item, { myName: getName(), shakeTarget: root(), asked });
  if (seen === "off" && asked) toast("Las animaciones están apagadas. Actívalas en Ajustes → Animaciones.");
  if (seen !== "calm" || asked || S.local?.read("fx-aviso", false)) return;
  S.local?.write("fx-aviso", true); // se explica una sola vez
  toast("Tu teléfono reduce las animaciones (ahorro de batería o accesibilidad). Para ver los efectos completos: Ajustes → Animaciones → Siempre.", 9000);
}

// También los propios: pueden venir de otro dispositivo con la misma cuenta (los de aquí ya constan como vistos).
function receiveFun(m) {
  const item = fiesta.interaction(m.body);
  if (!fiesta.plays(item) || seenFx().has(m.id)) return;
  if (Date.now() - Date.parse(m.created_at) > 30_000) return playMissed(); // llegó tarde: la app estaba en segundo plano o sin conexión
  if (item.type === "five" && five.recent()) return markFx(m.id); // ya se vio al chocar
  if (S.visible && !document.hidden) {
    markFx(m.id);
    playFun(item);
  } else if (item.type === "buzz" && !isMine(m)) {
    navigator.vibrate?.([220, 80, 220]);
    toast(`📳 ${m.name} manda un zumbido`);
  }
}

// Al entrar en el chat o volver a la app se ve, una vez, el último efecto del día que llegó mientras no mirabas.
let missedTimer = null;
function playMissed() {
  clearTimeout(missedTimer); // pueden llegar varios seguidos al recuperar la conexión
  missedTimer = setTimeout(() => {
    if (!S.visible || document.hidden || !current(S.local)) return;
    const seen = seenFx();
    const missed = S.messages.filter((m) => m.kind === "texto" && !m._queued && !seen.has(m.id) && Date.now() - Date.parse(m.created_at) < 86_400_000 && fiesta.plays(fiesta.interaction(m.body))).slice(-100);
    if (!missed.length) return;
    S.local.write("fx-vistos", [...seen, ...missed.map((m) => m.id)].slice(-200)); // los anteriores no salen después
    playFun(fiesta.interaction(missed.at(-1).body));
  }, 500);
}

// Un mensaje de texto hecho por la app: entra en la misma cola que los escritos, así también sale sin señal.
function postText(body, { force = false } = {}) {
  const local = S.local;
  if (!current(local)) return false;
  if (!getName()) return toast("Pon tu nombre en tu perfil para escribir en el chat."), false;
  if (!force && Date.now() - (S.lastFun || 0) < 3000) return toast("Espera un momento antes de mandar otro."), false;
  const m = { id: crypto.randomUUID(), user_id: me(), name: getName(), kind: "texto", body: body.slice(0, 1000), to_users: null, attached_photo: null, attached_audio: null, reply_to: null, created_at: new Date().toISOString(), _queued: true };
  if (!local.enqueue(m)) return toast("No hay espacio para guardar el envío."), false;
  S.lastFun = Date.now();
  S.messages.push(m);
  appendEl(m, true);
  const item = fiesta.interaction(m.body);
  if (fiesta.plays(item)) {
    markFx(m.id);
    if (!(item.type === "five" && five.recent())) playFun(item, true);
  }
  flushQueue();
  return true;
}

function sendFun(action, id) {
  const panel = q("#chat-panel");
  const label = panel.querySelector("#fiesta-label")?.value ?? "";
  const who = panel.querySelector('input[name="fiesta-to"]:checked')?.value;
  const people = [...new Set([getName(), ...others().map(([, name]) => name)].filter(Boolean))];
  const body =
    action === "fx-send" ? fiesta.effectBody(id)
    : action === "fx-buzz" ? fiesta.buzzBody()
    : action === "fx-throw" ? fiesta.throwBody(id, who)
    : action === "fx-die" ? fiesta.dieBody()
    : action === "fx-coin" ? fiesta.coinBody()
    : action === "fx-roulette" ? fiesta.rouletteBody(people, label)
    : action === "fx-countdown" ? fiesta.countdownBody(Number(id), label)
    : fiesta.photoCallBody(todayChallenge());
  if (postText(body)) panel.close();
}

// ---------- choca esos cinco ----------

let invited = 0;
const five = fiveMatcher({
  me,
  nameOf: (id) => others().find(([who]) => who === id)?.[1],
  send: (payload) => S.channel?.state === "joined" && S.channel.send({ type: "broadcast", event: "choca", payload }).catch?.(() => {}),
  onMatch: ({ name, poster }) => {
    hideToast();
    fiesta.playFive(`${getName()} y ${name}`);
    if (poster) postText(fiesta.fiveBody(getName(), name), { force: true });
  },
  onAlone: () => {
    navigator.vibrate?.(40);
    toast("🖐️ Mano arriba… que alguien más agite el móvil", 2600);
  },
  onInvite: (name) => {
    if (Date.now() - invited < 20_000) return;
    invited = Date.now();
    navigator.vibrate?.(60);
    toast(`🖐️ ${name} quiere chocar los cinco: ¡agita el móvil!`, 4000);
  },
});
const onShake = () => S.visible && !document.hidden && !offline() && !document.querySelector("dialog[open]") && five.shake();

async function askFive() {
  // El permiso del sensor (iPhone) hay que pedirlo aquí, dentro del toque.
  const ready = await listenShakes(onShake);
  if (ready) S.local?.write("choca", true);
  if (!postText(fiesta.fiveAskBody())) return;
  q("#chat-panel").close();
  toast(ready ? "🖐️ ¡Mano arriba! Agiten el móvil los dos a la vez." : "🖐️ ¡Mano arriba! Este móvil no deja agitar: que te choquen con el botón.", 5000);
}
function joinFive(id) {
  const m = S.messages.find((x) => x.id === id);
  listenShakes(onShake);
  if (m) postText(fiesta.fiveBody(m.name || "Alguien", getName()));
}

function openFun() {
  closePanels();
  q("#chat-input").blur();
  openPanel(q("#chat-panel"), "Diversión", fiesta.funPanelHtml([...new Set(others().map(([, name]) => name))]));
}

async function openCam() {
  const local = S.local;
  closePanels();
  q("#chat-input")?.blur();
  try {
    const { openCamera } = await import("./camara.js");
    if (current(local) && S.visible)
      openCamera({
        onUse: (photo) => current(local) && useShot(photo),
        // Los vídeos necesitan «Viaje desde el chat» instalado; sin eso la cámara no ofrece el modo.
        onVideo: tripChatReady() ? (clip) => journey.clip(clip) : null,
      });
  } catch (err) {
    console.warn("Cámara:", err.message || err);
    choosePhoto(true);
  }
}

function useShot({ file, caption, surprise, taken_at, lat, lng }) {
  const body = [surprise ? fiesta.SURPRISE : "", caption].filter(Boolean).join("\n");
  // Sin señal la foto espera en el móvil (cola.js) y se publica en el chat cuando suba.
  if (offline()) return ctx.actions.uploadShot({ file, caption: body, taken_at });
  attachPhoto(file);
  if (S.photo?.file !== file) return;
  Object.assign(S.photo, { taken_at, lat, lng });
  paintComposer();
  const input = q("#chat-input"), draft = input.value;
  input.value = body || draft;
  autosize();
  if (S.sending || !getName()) return saveDraft(); // queda lista para enviar a mano
  send();
  if (body && draft) {
    input.value = draft; // el borrador que estaba escribiendo no se pierde
    autosize();
    saveDraft();
  }
}

async function pasteReel() {
  const input = q("#chat-input");
  let text = "";
  try {
    text = (await navigator.clipboard.readText()).trim();
  } catch {
    /* sin permiso para leer el portapapeles */
  }
  const video = videoOf(text);
  if (video) {
    insertAtCursor(input, video.raw);
    autosize();
    saveDraft();
  } else toast("Copia el enlace del reel o short y pégalo en el mensaje.", 6000);
  input.focus();
}

// Texto que llega de fuera (compartir un reel desde Instagram o YouTube): se deja escrito, sin enviarlo.
let pendingText = "";
export function composeChat(text) {
  pendingText = String(text ?? "").slice(0, 1000);
  openChatMessage(null, true);
}

function takePendingText() {
  if (!pendingText) return;
  const input = q("#chat-input");
  insertAtCursor(input, pendingText);
  pendingText = "";
  autosize();
  saveDraft();
}

// ---------- enviar mensajes ----------

function redrawMessage(m) {
  const node = q(`[data-mid="${CSS.escape(m.id)}"]`);
  if (node) node.outerHTML = messageHtml(m);
  else S.dirty = true;
}

function flushQueue() {
  if (!current(S.local) || offline() || S.loading || S.sending || S.missing || S.failed) return;
  const next = S.messages.find((m) => m._queued && !m._pending);
  if (!next) return;
  if (S.local.queued(next.id)) return send(next);
  onDeleted(next.id); // otra pestaña ya lo envió o canceló
  queueMicrotask(flushQueue);
}

async function send(retry = null) {
  const local = S.local;
  if (!current(local) || S.sending || S.recording || (retry && !isMine(retry))) return;
  const input = q("#chat-input");
  const item = retry ? null : S.art;
  const body = retry ? retry.body : [item && mediaLabel(item), input.value.trim()].filter(Boolean).join("\n");
  if (body.length>1000) return toast("Acortá el texto para enviar la imagen.");
  if (!retry && !body && !S.photo && !S.audio) return;
  if (!getName()) return toast("Pon tu nombre en tu perfil para escribir en el chat.");
  const id = retry?.id ?? crypto.randomUUID();
  const draft = retry ? retry._draft ?? null : { photo: S.photo, audio: S.audio };
  const m = retry ?? { id, user_id: me(), name: getName(), kind: "texto", body, to_users: null, attached_photo: null, attached_audio: null, reply_to: S.replyTo, created_at: new Date().toISOString() };
  if (item && !item.klipy && !item.src && !item.emoji) m.media_id = item.id;
  const textOnly = !(draft?.photo || draft?.audio || m.attached_photo || m.attached_audio);
  if (!textOnly && offline()) return toast("Las fotos y los audios del chat necesitan conexión.");
  // La clave primaria del mensaje es también la del reintento si se pierde la respuesta.
  const stored = textOnly && (local.queued(id) || local.enqueue(m));
  if (offline() && !stored) return toast("No hay espacio para guardar el envío. Conserva el texto y vuelve a intentarlo al tener conexión.");
  if (!retry) {
    live?.stop();
    S.art = null;
    closePanels();
    if (draft.photo) m._photoUrl = draft.photo.url;
    if (draft.audio) Object.assign(m, { _audioUrl: draft.audio.url, _seconds: draft.audio.seconds });
    S.photo = null;
    S.audio = null;
    S.replyTo = null;
    input.value = "";
    saveDraft();
    autosize();
    S.messages.push(m);
    ensureQuotes();
  }
  m._pending = !offline();
  m._queued = !m._pending;
  m._failed = false;
  S.sending = m._pending;
  paintComposer();
  if (retry) redrawMessage(m);
  else {
    appendEl(m, true);
    look?.sent(item || messageMedia(m));
  }
  if (m._queued) return;
  try {
    // Primero los adjuntos (foto o audio), luego el mensaje que los lleva.
    if (draft?.photo && !m.attached_photo) {
      const image = await prepareImage(draft.photo.file);
      const { taken_at, lat, lng } = draft.photo; // foto hecha con la cámara de la app
      if (taken_at) image.taken_at ??= taken_at;
      if (lat != null && image.lat == null) Object.assign(image, { lat, lng });
      await batchLocator().fill(image); // sin GPS en la foto: dónde estás ahora (Ajustes → Fotos)
      if (!current(local)) return;
      m.attached_photo = await ctx.store.addPhoto({ ...image, owner: local.owner });
    }
    if (!current(local)) return;
    if (draft?.audio && !m.attached_audio) m.attached_audio = await ctx.store.addAudio({ blob: draft.audio.blob, seconds: draft.audio.seconds, mime: draft.audio.mime });
    if (!current(local)) return;
    const row = { id: m.id, name: m.name, body: m.body, ...(m.media_id && { media_id: m.media_id }), ...(m.attached_photo && { attached_photo: m.attached_photo }), ...(m.attached_audio && { attached_audio: m.attached_audio }), ...(m.reply_to && { reply_to: m.reply_to }) };
    let { error } = await sb().from("chat_messages").insert(row);
    if (!current(local)) return;
    if (error && row.reply_to && (isMissingColumn(error) || error.code === "42501")) {
      // Sin la columna reply_to (falta ejecutar todo_en_uno.sql) o con el mensaje citado ya borrado: se envía igualmente, sin la cita.
      const noColumn = isMissingColumn(error);
      delete row.reply_to;
      m.reply_to = null;
      ({ error } = await sb().from("chat_messages").insert(row));
      if (!error || error.code === "23505") toast(noColumn ? "Se envió, pero sin la cita: falta ejecutar todo_en_uno.sql en Supabase." : "El mensaje al que respondías ya no existe: se envió sin cita.", 7000);
    }
    if (!current(local)) return;
    if (error && error.code !== "23505") throw error;
    if (stored) local.discard(id);
    if (!error && !m.attached_photo && !m.attached_audio) art?.share(item ?? messageMedia(m));
    m._pending = false;
    delete m._draft;
    cacheRecent();
    S.messages.sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (!retry && S.visible && nearBottom()) markSeen();
    if (m.attached_photo || m.attached_audio) ctx.actions.refresh?.(); // para que la foto o el audio enviados salgan con su dirección firmada
  } catch (err) {
    if (!current(local)) return;
    m._pending = false;
    if (stored && isNetworkError(err)) {
      m._queued = true;
      S.interrupted = true;
      paintStatus();
      return;
    }
    if (stored) local.discard(id);
    m._failed = true;
    m._draft = draft;
    toast(isMissingTable(err) ? "Falta ejecutar todo_en_uno.sql en Supabase para usar el chat." : "No se pudo enviar. Toca «Reintentar» en el mensaje.");
  } finally {
    if (current(local)) {
      S.sending = false;
      redrawMessage(m);
      paintComposer();
      queueMicrotask(flushQueue);
    }
  }
}

async function deleteMessage(id) {
  const m = S.messages.find((x) => x.id === id);
  if (!m || !isMine(m)) return;
  if (!confirm(m.kind === "alerta" ? "¿Borrar esta alerta?" : "¿Borrar este mensaje?")) return;
  try {
    const { error } = await sb().from("chat_messages").delete().eq("id", id);
    if (error) throw error;
    onDeleted(id);
    if (m.journey?.type==="video") {
      const {error}=await sb().storage.from("chat-video").remove([m.journey.path]);
      if(error) toast("Se borró el mensaje, pero no se pudo limpiar el archivo.");
    }
  } catch (err) {
    toast(err.message || "No se pudo borrar.");
  }
}

// ---------- foto y audio ----------

async function choosePhoto(camera) {
  const local = S.local;
  const files = await pickFiles({ camera, multiple:!camera && tripChatReady() });
  if (!files.length || !current(local) || !S.visible) return;
  if (files.length>1) return journey.photos(files);
  attachPhoto(files[0]);
}

function chooseArt(item) {
  if (S.photo || S.audio || S.recording) { toast("Quitá el otro adjunto primero."); return false; }
  S.art = item;
  closePanels();
  paintComposer();
  return true;
}
function attachPhoto(file) {
  if (S.art) return toast("Quitá el sticker o GIF para adjuntar una foto.");
  if (offline()) return toast("Se necesita conexión para adjuntar una foto en el chat.");
  if (file.type==="image/gif" && live?.enabled) return art.create("gif",file);
  if (S.photo) URL.revokeObjectURL(S.photo.url);
  S.photo = { file, url: URL.createObjectURL(file) };
  paintComposer();
}

async function startMic() {
  if (S.recording || S.startingMic) return;
  const local = S.local;
  S.startingMic = true;
  S.audio && URL.revokeObjectURL(S.audio.url);
  S.audio = null;
  S.recSeconds = 0;
  const before = q("#chat-input").value;
  try {
    const handle = await startRecording({
      onTick: (s) => {
        S.recSeconds = s;
        if (s>=MAX_SECONDS && S.recording) stopMic(false);
        const t = q("#chat-rec-t");
        if (t) t.textContent = clock(s);
      },
      onCancel: () => {
        if (!current(local)) return;
        stopDictation(true);
        q("#chat-input").value = before;
        live?.stop();
        S.recording = null;
        paintComposer();
      },
    });
    if (!current(local) || !S.visible || document.hidden) return handle.cancel();
    S.recording = handle;
    live?.typing("graba");
  } catch (err) {
    toast(err.message || "No se pudo grabar.");
  } finally {
    S.startingMic = false;
  }
  paintComposer();
}

async function stopMic(cancel) {
  const handle = S.recording;
  if (!handle) return;
  const local = S.local;
  stopDictation(cancel);
  live?.stop();
  const recorded = cancel ? await handle.cancel() : await handle.stop();
  if (!current(local)) return;
  S.recording = null;
  if (recorded) S.audio = { ...recorded, url: URL.createObjectURL(recorded.blob) };
  paintComposer();
  autosize();
  saveDraft();
}

// ---------- eventos ----------

function closePanels() {
  setEmojiPicker(false);
  q("#chat-tools").hidden = true;
  q('[data-chat="tools"]').setAttribute("aria-expanded", "false");
  S.alertOpen = false;
  paintAlertPanel();
}

function addText(text) {
  const input = q("#chat-input");
  const before = input.value;
  if (insertAtCursor(input, text) === before) return toast("El mensaje supera los 1000 caracteres.");
  autosize();
  saveDraft();
  input.focus();
}

async function sharePosition() {
  if (S.locating) return;
  const local = S.local;
  S.locating = true;
  try {
    const { lat, lng } = await currentPosition();
    if (!current(local) || !S.visible || S.recording) return;
    const url = `https://www.google.com/maps?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
    addText((q("#chat-input").value ? "\n" : "") + "📍 Mi ubicación " + url);
  } catch (err) {
    toast(err.message || "No se pudo obtener la ubicación.");
  } finally { S.locating = false; }
}

function openKlipy(type,term="",section="") {
  keepBottom(()=>{
    closePanels();
    q("#chat-input").blur();
    q("#chat-emoji").hidden=false;
    q("#chat-humor").hidden=true;
    q('[data-chat="emoji"]').setAttribute("aria-expanded","true");
    art?.explore(type,term,section);
  });
}

function setEmojiPicker(open) {
  q("#chat-emoji").hidden = !open;
  q('[data-chat="emoji"]').setAttribute("aria-expanded", String(open));
  if (open) {
    art?.paintPicker("emoji",true);
  } else art?.close();
  updateHumor();
}

async function onClick(event) {
  const panel = q("#chat-panel");
  if (offline() && event.target.closest("[data-action^='react-']")) return toast("Las reacciones necesitan conexión.");
  if (handleReactionClick(event)) {
    panel.close();
    return;
  }
  const picked = event.target.closest("[data-emoji-pick]");
  if (picked && picked.closest("#chat-emoji")) {
    const input = q("#chat-input");
    const before = input.value;
    if (insertAtCursor(input, picked.dataset.emojiPick) !== before) rememberEmoji(picked.dataset.emojiPick);
    autosize();
    saveDraft();
    input.focus();
    return;
  }
  const target = event.target.closest("[data-chat]");
  if (!target) return;
  const { chat, id, text } = { ...target.dataset };
  if (offline() && ["gallery", "mic", "alert-open", "invite", "poll", "social-answer", "social-close", "delete", "ack"].includes(chat)) {
    return toast("Esta acción necesita conexión. Puedes dejar un texto en espera.");
  }
  if (target.closest("#chat-tools")) closePanels();
  if (target.closest(".chat-choices")) panel.close();
  switch (chat) {
    case "personalize":
      closePanels();
      q("#chat-input").blur();
      return look?.open();
    case "kp-open":
      return openKlipy(id,q("#chat-emoji-search").value);
    case "kp-saved":
      return openKlipy("gifs","","fav");
    case "kp-hint":
      return openKlipy("gifs",text);
    case "reply-meme":
      setReply(id);
      if (S.replyTo===id) openKlipy("static-memes");
      return;
    case "art-tab":
      return keepBottom(() => art?.click(chat,id));
    case "art-pick":
    case "art-fav":
    case "art-create":
    case "story":
    case "media-view":
      return art?.click(chat,id,chat==="media-view"
        ? messageMedia(S.messages.find((m) => m.id===target.closest("[data-mid]")?.dataset.mid) || {}) : null);
    case "clear-art":
      S.art = null;
      return paintComposer();
    case "mention":
      return live?.choose(id);
    case "pin-open":
      return openChatMessage(id);
    case "edit":
    case "pin":
    case "reads": {
      const m = S.messages.find((m) => m.id===id);
      if (m && confirmed(m)) return chat==="reads" ? live?.details(id) : live?.[chat](m);
      return;
    }
    case "dictate": {
      const field = q("#chat-input"), prefix = field.value;
      return dictate(target,(phrase) => {
        field.value = [prefix,phrase].filter(Boolean).join(" ").slice(0,field.maxLength);
      });
    }
    case "tools": {
      const open = q("#chat-tools").hidden;
      const stick = nearBottom();
      closePanels();
      if (open) {
        q("#chat-input").blur();
        q("#chat-tools").hidden = false;
        updateHumor();
        target.setAttribute("aria-expanded", "true");
        if (event.detail === 0) q("#chat-tools button").focus();
      }
      if (stick) toBottom();
      return;
    }
    case "phrase":
      return addText((q("#chat-input").value ? " " : "") + text);
    case "plan-message":
      return journey?.plan(S.messages.find((m)=>m.id===id));
    case "watch-video":
      return journey?.play(S.messages.find((m)=>m.id===id));
    case "trip-photo": {
      const m=S.messages.find((m)=>m.id===target.closest("[data-mid]").dataset.mid);
      if (m) showPhoto(id,albumGroups(m.journey).flatMap((g)=>g.photos.map((p)=>p.id)));
      return;
    }
    case "record-video":
      return journey?.video();
    case "live-share":
      return journey?.live();
    case "location":
      return sharePosition();
    case "panel-close":
      return panel.close();
    case "options":
    case "save":
    case "copy-link":
    case "copy": {
      const m = S.messages.find((item) => item.id === id);
      if (!m || !confirmed(m)) return;
      if (chat === "options") {
        closePanels();
        messageOptions(panel, m, S.saved.has(id), isMine(m), snippetOf(m), m.kind === "texto" ? reactionOptionsHtml(id) : "", live?.enabled, Boolean(messageMedia(m)));
      } else if (chat === "save") {
        if (S.saved.has(id)) S.saved.delete(id);
        else S.saved.add(id);
        redrawMessage(m);
        if (!S.local.write("guardados", [...S.saved])) return toast("Sin espacio. Este cambio solo durará mientras la app esté abierta.");
        toast(S.saved.has(id) ? "Guardado en este dispositivo. Búscalo en la lupa." : "Quitado de guardados.");
      } else {
        try {
          await navigator.clipboard.writeText(chat === "copy" ? m.body : `${location.origin}${location.pathname}#chat?m=${encodeURIComponent(id)}`);
          toast(chat === "copy" ? "Mensaje copiado." : "Enlace copiado. Solo podrán abrirlo los viajeros con acceso.");
        } catch { toast("No se pudo copiar al portapapeles."); }
      }
      return;
    }
    case "cancel-queued": {
      const m = S.messages.find((item) => item.id === id);
      if (!m?._queued || !S.local.discard(id)) return;
      onDeleted(id);
      if (!q("#chat-input").value) addText(m.body);
      return;
    }
    case "invite":
      return openSocial();
    case "poll":
      return openSocial({ kind: "encuesta" });
    case "social-answer":
    case "social-close":
    case "social-link": {
      const message = S.messages.find((m) => m.id === id);
      if (!message || !isSocial(message) || socialBusy.has(id)) return;
      socialBusy.add(id);
      target.setAttribute("aria-busy", "true");
      try {
        updateSocial(await socialAction(chat, message, target.dataset.choice));
      } catch (err) {
        toast(err.message || "No se pudo guardar tu respuesta.");
      } finally {
        socialBusy.delete(id);
        target.removeAttribute("aria-busy");
      }
      return;
    }
    case "camera":
      return openCam();
    case "fun":
      return openFun();
    case "reel":
      return pasteReel();
    case "fx-send": case "fx-buzz": case "fx-throw": case "fx-die": case "fx-coin": case "fx-roulette": case "fx-countdown": case "fx-photo-call":
      return sendFun(chat, id);
    case "fx-five":
      return askFive();
    case "fx-five-join":
      return joinFive(id);
    case "fx-replay": {
      const item = fiesta.interaction(S.messages.find((m) => m.id === id)?.body);
      if (item) playFun(item, true);
      return;
    }
    case "burst": {
      const emoji = [...new Intl.Segmenter().segment(target.textContent.trim())][0]?.segment;
      if (emoji) fiesta.popEmoji(emoji, target.getBoundingClientRect(), 22);
      return;
    }
    case "surprise": {
      S.local.write("sorpresas", [...revealed(), id].slice(-200));
      const m = S.messages.find((x) => x.id === id);
      if (!m) return;
      redrawMessage(m);
      fiesta.playEffect("confeti");
      return;
    }
    case "video": {
      const video = parseVideo(id);
      if (video) showExtra(q("#chat-extra"), video.name, playerHtml(video), () => {});
      return;
    }
    case "gallery":
      return choosePhoto(false);
    case "clear-photo":
      S.photo && URL.revokeObjectURL(S.photo.url);
      S.photo = null;
      return paintComposer();
    case "clear-audio":
      S.audio && URL.revokeObjectURL(S.audio.url);
      S.audio = null;
      return paintComposer();
    case "mic":
      return startMic();
    case "emoji": {
      const open = q("#chat-emoji").hidden;
      keepBottom(() => { closePanels(); setEmojiPicker(open); });
      if (open && event.detail === 0) q("#chat-emoji-search").focus();
      return;
    }
    case "rec-stop":
      return stopMic(false);
    case "rec-cancel":
      return stopMic(true);
    case "photo":
      return showPhoto(id);
    case "photo-map":
      return ctx.actions.focusPhotoOnMap(id);
    case "alert-open":
      closePanels();
      S.alertOpen = true;
      paintAlertPanel();
      if (S.alertOpen) {
        if (S.alertUntil > Date.now()) tickAlert();
        q("#chat-alert-text")?.focus();
      }
      return;
    case "alert-close":
      S.alertOpen = false;
      return paintAlertPanel();
    case "template": {
      const input = q("#chat-alert-text");
      input.value = text;
      input.focus();
      return;
    }
    case "to-all":
      S.alertTo.clear();
      return paintAlertPanel();
    case "to":
      if (S.alertTo.has(id)) S.alertTo.delete(id);
      else S.alertTo.add(id);
      return paintAlertPanel();
    case "alert-send":
      return sendAlert();
    case "ack":
      return ackChat(id);
    case "delete":
      return deleteMessage(id);
    case "retry": {
      const m = S.messages.find((x) => x.id === id);
      return m && send(m);
    }
    case "more": {
      target.disabled = true;
      try {
        await loadMore();
      } catch (err) {
        target.disabled = false;
        toast(err.message || "No se pudieron cargar.");
      }
      return;
    }
    case "reload":
      if (state.offline) await ctx.actions.refresh();
      return load();
    case "reply":
      return setReply(id);
    case "reply-cancel":
      return clearReply();
    case "goto":
      return gotoMessage(id);
    case "bubble":
      return;
    default:
  }
}

// ---------- ciclo de vida (lo llama app.js) ----------

export function initChat() {
  buildUi();
  initMemories();
  document.addEventListener("viaje:memorias",()=>{q(".trip-tools").hidden=!tripChatReady();});
  paint();
  q("#chat-new").addEventListener("click", toBottom);
  window.addEventListener("offline", () => {
    S.interrupted = true;
    paintStatus();
  });
  window.addEventListener("online", () => {
    if (!state.offline && S.started) catchUp();
  });
  window.addEventListener("pagehide", () => {
    if (current(S.local) && !S.loading && !S.failed && !S.missing) S.local.snapshot(S.messages, S.acks, PAGE);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { live?.stop(); look?.stop(); return; }
    if (!S.started) return;
    art?.expire();
    if (S.visible) live?.sync(true);
    live?.checkRead();
    if (S.visible && S.dirty) positionOnEntry();
    else if (S.visible) playMissed();
    catchUp();
  });
}

function resetAccount() {
  unsubscribe();
  stopDictation(true);
  journey?.destroy();
  journey=null;
  clearMemories();
  paintMemoryLinks();
  q(".trip-tools").hidden=true;
  live?.destroy();
  look?.destroy();
  look=null;
  art?.destroy();
  live = art = null;
  S.art = null;
  clearTimeout(snapshotTimer);
  clearTimeout(attachTimer);
  attachTimer = null;
  clearInterval(alertTick);
  cancelAllRecordings();
  for (const m of S.messages) releaseUrls(m);
  for (const item of [S.photo, S.audio]) if (item) URL.revokeObjectURL(item.url);
  S.local?.clear();
  Object.assign(S, {
    local: null, started: false, messages: [], loading: false, failed: "", missing: false,
    photo: null, audio: null, recording: null, sending: false, interrupted: false,
    replyTo: null, firstNew: null, oldest: null, hasMore: false, unseenBelow: 0,
    alertUntil: 0, alertBusy: false, refreshing: null, dirty: false,
  });
  for (const collection of [S.acks, S.quotes, S.quoteLoading, S.saved, S.alertTo, socialBusy]) collection.clear();
  pendingFocus = null;
  pendingCompose = false;
  closePanels();
  q("#chat-panel").close();
  for (const id of ["chat-panel", "chat-list", "chat-alert", "chat-replying", "chat-previews"]) q("#" + id).replaceChildren();
  q("#chat-input").value = "";
  paintStatus();
}

// Se llama en cada render, también si cambia la cuenta sin pasar por la pantalla de entrada.
export function syncChat() {
  if (S.started && !current(S.local)) resetAccount();
  if (canChat() && !S.started) {
    S.local = localChat(me());
    S.started = true;
    const shared = { local:S.local, db:sb(), q, current, offline, stick:keepBottom };
    journey = chatTrip({...shared,chat:S,clearReply,postMessage:onMessage});
    look=chatStyle({...shared,root:root(),resize:autosize,latest:()=>{
      const last=S.messages.at(-1);
      return last?.kind==="texto" && confirmed(last) ? messageMedia(last) : null;
    }});
    art = chatMedia({ ...shared, viewer:look.viewer, choose:chooseArt, history:()=>({messages:S.messages,hasMore:S.hasMore,oldest:S.oldest}) });
    live = liveChat({ ...shared, state:S, update:updateMessage, media:art, afterInput:() => { autosize(); saveDraft(); } });
    S.saved = new Set(S.local.read("guardados", []));
    const recent = S.local.read("recientes", {});
    S.messages = recent.rows ?? [];
    mergeAcks(recent.confirmations ?? []);
    restoreQueue();
    const draft = S.local.read("borrador", {});
    q("#chat-input").value = draft.body || "";
    S.replyTo = draft.reply || null;
    autosize();
    subscribe();
    if (S.visible) look.enter(true);
    load();
  } else if (S.started) {
    if (S.interrupted && !state.offline && navigator.onLine !== false) catchUp();
    if (S.visible) {
      paintStatus();
      repaintAttachments();
    }
  }
  if (S.started && (S.visible || state.view==="album")) loadMemories();
  paintBadge();
}

function positionOnEntry() {
  if (!S.visible || !current(S.local)) return;
  const unseen = seenAt() ? unreadMessages() : [];
  const first = unseen[0]?.id ?? null;
  if (S.dirty || first !== S.firstNew) {
    S.firstNew = first;
    paint();
  }
  autosize();
  S.unseenBelow = unseen.length;
  playMissed();
  takePendingText();
  if (pendingFocus || pendingCompose) return openChatMessage(pendingFocus, pendingCompose);
  const marker = q(".chat-unread");
  if (marker) marker.scrollIntoView({ block: "start" });
  if (!marker || nearBottom()) toBottom();
  else paintPill();
}

export function enterChat() {
  if (S.visible) return;
  S.visible = true;
  // Quien ya chocó alguna vez puede volver a hacerlo con solo agitar (en iPhone, tras tocar el botón otra vez).
  if (S.local?.read("choca", false) && typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission !== "function") listenShakes(onShake);
  fitViewport();
  if (!S.started || !current(S.local)) paint();
  else {
    positionOnEntry();
    look?.enter(S.loading);
    art?.expire();
    live?.sync(true);
    journey?.maps.reload();
    repaintAttachments();
    paintAlerts();
    catchUp();
  }
  requestAnimationFrame(fitViewport);
}

export function leaveChat() {
  if (!S.visible) return;
  S.visible = false;
  ignoreShakes();
  look?.leave();
  fiesta.stopScreen();
  journey?.interrupt();
  journey?.maps.render();
  live?.stop();
  stopDictation(true);
  q("#chat-extra").close();
  for (const audio of root().querySelectorAll("audio")) audio.pause();
  cancelAllRecordings();
  S.recording = null;
  q("#chat-panel").close();
  closePanels();
  paintComposer();
  paintBadge();
}
