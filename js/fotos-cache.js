// Las fotos conservan sus bytes en el móvil por cuenta y ruta de Storage, aunque cambie la firma: las que se ven y, en segundo
// plano, todas las demás (Ajustes → «Fotos sin internet»), para poder verlas sin conexión.
import { ctx, state } from "./state.js";
import { esc } from "./util.js";
import { settings } from "./settings.js";

const prefix = "viaje-fotos-local-v1";
const limits = { thumb: [3000, 320 * 1024], full: [1200, 2560 * 1024] }; // [cuántas, peso máximo de cada una]
const selector = "[data-foto-cache]";
const mounted = new Map();
const pending = new Map();
let owner = null;
let writes = Promise.resolve();
let puts = 0;
let observer;

const pathOf = (photo, size) => size === "thumb" ? photo.thumb_path || photo.path : photo.path || photo.thumb_path;
const urlOf = (photo, size) => size === "thumb" ? photo.thumb_url || photo.full_url : photo.full_url || photo.thumb_url;
const useCache = (photo) => ctx.store?.mode === "supabase" && Boolean(photo?.id && (photo.path || photo.thumb_path));
const cacheName = (scope, size) => `${prefix}-${scope}-${size}`;
const cacheKey = (path) => new URL(`?archivo=${encodeURIComponent(path)}`, new URL("./", location.href)).href;

export function photoAttrs(photo, size = "thumb", attr = "src") {
  return useCache(photo)
    ? `data-foto-cache="${esc(photo.id)}" data-foto-size="${size}"`
    : `${attr}="${esc(urlOf(photo, size) || "")}"`;
}

export function bindPhoto(el, photo, size = "thumb") {
  if (useCache(photo)) {
    if (el.dataset.fotoCache !== String(photo.id)) el.dataset.fotoCache = photo.id;
    if (el.dataset.fotoSize !== size) el.dataset.fotoSize = size;
    return;
  }
  delete el.dataset.fotoCache;
  delete el.dataset.fotoSize;
  const attr = el.tagName === "A" ? "href" : "src";
  const url = urlOf(photo, size) || "";
  if (url && el.getAttribute(attr) !== url) el.setAttribute(attr, url);
}

async function fetchBlob(url) {
  if (!url) throw new Error("La foto todavía no está disponible.");
  const response = await fetch(url);
  if (!response.ok) throw new Error("No se pudo descargar la foto.");
  return response.blob();
}

export async function photoBlob(photo, size = "full") {
  if (!useCache(photo)) return fetchBlob(urlOf(photo, size));
  const scope = owner;
  if (!scope) throw new Error("Inicia sesión para abrir la foto.");
  const path = pathOf(photo, size);
  const name = cacheName(scope, size);
  const key = cacheKey(path);
  const requestId = name + key;
  if (!pending.has(requestId)) {
    const request = (async () => {
      const cache = await globalThis.caches?.open(name).catch(() => null);
      const saved = await cache?.match(key).catch(() => null);
      if (saved) return saved.blob();
      if (owner !== scope) throw new Error("La sesión cambió.");
      const url = await ctx.store.photoLink(path);
      const blob = await fetchBlob(url);
      const [count, bytes] = limits[size];
      if (cache && blob.size <= bytes && /^image\/(jpeg|png|webp|gif|avif)$/.test(blob.type)) {
        writes = writes.then(async () => {
          if (owner !== scope) return;
          await cache.put(key, new Response(blob, { headers: { "Content-Type": blob.type } }));
          if (++puts % 25) return; // recorrer la caché entera en cada foto sería lento
          const keys = await cache.keys();
          await Promise.all(keys.slice(0, Math.max(0, keys.length - count)).map((old) => cache.delete(old)));
        }).catch(() => {}); // si no hay cuota o el navegador bloquea la caché, se sigue viendo la foto
        await writes;
      }
      return blob;
    })().finally(() => pending.delete(requestId));
    pending.set(requestId, request);
  }
  const blob = await pending.get(requestId);
  if (owner !== scope) throw new Error("La sesión cambió.");
  return blob;
}

function release(el, clear = false) {
  const current = mounted.get(el);
  if (!current) return;
  observer?.unobserve(el);
  if (current.url) URL.revokeObjectURL(current.url);
  if (clear && el.matches(selector)) el.removeAttribute(el.tagName === "A" ? "href" : "src");
  mounted.delete(el);
}

async function load(el, current) {
  if (!current || current.loading || current.url) return;
  const photo = state.photos.find((p) => String(p.id) === current.id);
  if (!photo) return;
  current.loading = true;
  const attr = el.tagName === "A" ? "href" : "src";
  try {
    const blob = await photoBlob(photo, current.size);
    if (mounted.get(el) !== current || !el.isConnected) return;
    current.url = URL.createObjectURL(blob);
    el.setAttribute(attr, current.url);
  } catch {
    const url = urlOf(photo, current.size);
    if (url && owner && mounted.get(el) === current && navigator.onLine) el.setAttribute(attr, url);
  } finally {
    current.loading = false;
  }
}

function track(el) {
  const id = el.dataset.fotoCache;
  const size = el.dataset.fotoSize === "full" ? "full" : "thumb";
  const current = mounted.get(el);
  if (current && current.id === id && current.size === size) return;
  release(el, true);
  if (!id || !owner || !el.isConnected) return;
  const next = { id, size, url: null, loading: false };
  mounted.set(el, next);
  if (el.loading === "lazy" && observer) observer.observe(el);
  else load(el, next);
}

export function initPhotoCache() {
  if (typeof IntersectionObserver === "function") {
    observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) if (isIntersecting) {
        observer.unobserve(target);
        load(target, mounted.get(target));
      }
    }, { rootMargin: "200px" });
  }
  const visit = (node, fn) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches(selector)) fn(node);
    node.querySelectorAll(selector).forEach(fn);
  };
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") track(record.target);
      for (const node of record.addedNodes) visit(node, track);
      for (const node of record.removedNodes) if (!node.isConnected) visit(node, (el) => release(el));
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-foto-cache", "data-foto-size"] });
  addEventListener("online", () => {
    for (const [el, current] of mounted) if (!current.url && !current.loading) {
      if (el.loading === "lazy" && observer) observer.observe(el);
      else load(el, current);
    }
  });
}

export function syncPhotoCache() {
  const next = ctx.store?.mode === "supabase" && state.member && ctx.store.user
    ? `${new URL(ctx.store.photoOrigin).hostname}-${ctx.store.user.id}`
    : null;
  if (next === owner) return;
  const previous = owner;
  owner = next;
  for (const el of mounted.keys()) release(el, true);
  if (previous) writes = writes.then(() => Promise.all(
    Object.keys(limits).map((size) => globalThis.caches?.delete(cacheName(previous, size))),
  )).catch(() => {});
}

// ---------- guardar todas las fotos para verlas sin conexión ----------

const wantedSizes = () =>
  settings.offlinePhotos === "off" ? [] : settings.offlinePhotos === "thumbs" || navigator.connection?.saveData ? ["thumb"] : ["thumb", "full"];

let keeping = null;
let again = false;
const handled = new Set(); // ya pedidas en esta sesión: una que no quepa no se vuelve a bajar en cada refresco
const listeners = new Set();
export const onPhotosKept = (fn) => listeners.add(fn);
const tell = () => listeners.forEach((fn) => fn());

// Cuántas fotos están ya completas en el móvil (en los tamaños que pide el ajuste).
export async function offlinePhotoStatus() {
  const sizes = wantedSizes();
  const total = state.photos.length;
  if (!owner || !globalThis.caches || !sizes.length) return { total, saved: 0, off: !sizes.length, running: false, sizes };
  const have = await Promise.all(sizes.map(async (size) => new Set((await (await caches.open(cacheName(owner, size))).keys()).map((r) => r.url))));
  const saved = state.photos.filter((p) => sizes.every((size, i) => have[i].has(cacheKey(pathOf(p, size))))).length;
  return { total, saved, off: false, running: Boolean(keeping), sizes };
}

// Baja lo que falte (primero todas las miniaturas), de tres en tres y sin estorbar; quita las fotos que ya se borraron.
async function keepNow() {
  const scope = owner;
  if (!scope || !globalThis.caches || navigator.onLine === false) return;
  navigator.storage?.persist?.().catch(() => {}); // que el sistema no lo borre cuando necesite espacio
  for (const size of wantedSizes()) {
    if (owner !== scope) return; // se cerró la sesión a medias
    const cache = await caches.open(cacheName(scope, size));
    const have = new Set((await cache.keys()).map((r) => r.url));
    const current = new Set(state.photos.map((p) => cacheKey(pathOf(p, size))));
    // Con la lista vacía no se borra nada: puede que aún no haya cargado.
    if (current.size) for (const url of have) if (!current.has(url)) await cache.delete(url);
    const idOf = (p) => cacheName(scope, size) + cacheKey(pathOf(p, size));
    const missing = state.photos.slice(0, limits[size][0]).filter((p) => !have.has(cacheKey(pathOf(p, size))) && !handled.has(idOf(p)));
    let next = 0;
    let fails = 0;
    await Promise.all(
      [0, 1, 2].map(async () => {
        while (next < missing.length && fails < 5 && owner === scope && navigator.onLine !== false) {
          const photo = missing[next++];
          try {
            await photoBlob(photo, size);
            handled.add(idOf(photo));
            fails = 0;
          } catch {
            fails++;
          }
          if (next % 10 === 0) tell();
        }
      }),
    );
  }
}

export function keepPhotosOffline() {
  if (keeping) {
    again = true; // llegaron fotos nuevas mientras tanto: se da otra vuelta
    return keeping;
  }
  keeping = keepNow()
    .catch((err) => console.warn("Fotos sin conexión:", err.message || err))
    .finally(() => {
      keeping = null;
      if (again) {
        again = false;
        keepPhotosOffline();
      }
      tell();
    });
  tell();
  return keeping;
}
