// Service worker: la web se abre desde la copia guardada en el móvil (sin esperar a la red) y funciona sin conexión.
// La copia se renueva ENTERA: cuando hay una publicación nueva se descarga en otra caché, en segundo plano, y se estrena al
// abrir o recargar; así nunca se mezclan archivos de dos versiones. También guarda las librerías, el mapa ya visto y los avisos.
// Supabase, rutas y búsquedas van siempre a la red (las fotos y los datos los guarda la propia página).
const VERSION = "v68";
const FIELD_LEAGUE_ASSETS = "viaje-field-league-art-v2";
const ALISIOS_ASSETS = "viaje-alisios-v8-hd";
const LIBS = "viaje-libs"; // librerías de otros servidores, con versión fija en la dirección: valen para siempre
const MAP = "viaje-mapa"; // estilo, teselas y letras del mapa ya vistos
const MAP_MAX = 900;
const META = "viaje-meta"; // qué copia de la web está en uso
const SHARE = "viaje-compartido"; // fotos recibidas desde la galería del móvil, a la espera de subirse
const SHELL_FILES = [
  "./", "index.html", "css/styles.css", "manifest.webmanifest", "icons/icon.svg",
  "js/album.js", "js/albumview.js", "js/mapimage.js", "js/pdf.js", "js/settings.js", "js/weather.js", "js/places.js", "js/live.js",
  "js/juegos/carga.js", "js/juegos/index.js", "js/juegos/batalla.js", "js/juegos/bolsa.js", "js/juegos/bingo.js", "js/juegos/dibujos.js", "js/juegos/dibujos-lienzo.js", "css/juego-dibujos.css",
  "css/juegos.css", "css/bateria.css", "css/ubicar.css", "css/chat.css", "js/chat.js", "js/chatswipe.js", "css/actualizar.css", "js/actualizar.js", "css/reacciones.css", "css/estado.css", "js/estado.js", "js/reacciones.js", "js/valoraciones.js", "js/emojis.js", "js/ubicar.js", "js/bateria.js", "js/recorrido.js", "js/maprecorrido.js", "css/juego-batalla.css", "css/juego-bolsa.css", "css/juego-bingo.css", "js/ideas.js", "js/media.js", "js/comments.js", "js/attach.js", "js/accessdialog.js", "js/people.js", "js/presence.js", "js/ledger.js", "js/extras.js", "js/expensedialog.js", "js/share.js", "js/discover.js",
  "js/app.js", "js/config.js", "js/dialogs.js", "js/export.js", "js/geo.js", "js/icons.js",
  "js/images.js", "js/map.js", "js/state.js", "js/store.js", "js/trip.js", "js/util.js", "js/views.js",
  "js/fotos-cache.js", "js/copia.js", "js/anunciar.js", "js/chat-fiesta.js", "js/chat-choca.js", "js/celebraciones.js", "js/doble-toque.js", "js/pdf-arte.js", "js/pdf-paginas.js", "js/pdf-cronologia.js", "js/hitos.js", "fuentes/album/mano.ttf", "fuentes/album/titulo.ttf", "fuentes/album/texto.ttf", "fuentes/album/texto-negrita.ttf", "js/chat-videos.js", "js/camara.js", "js/camara-filtros.js", "js/camara-edicion.js", "js/vendor/supabase.js", "css/juegos.css", "icons/apple-touch-icon.png",
  "field-league.html", "field-league-assets.html", "field-league-combat.html", "css/field-league-combat-gallery.css", "css/juego-field-league.css", "js/juegos/field-league.js",
  ...["ability-info","asset-gallery","architecture","arena","art","art-data","atlas-preview","atlas-worker","battle","bulbasaur-practice","bulbasaur-effects","elemental-vfx","elemental-rules","elemental-rules-v6","battle-spatial","battle-fields-v6","ranged-visuals","ranged-glyphs","ranged-effects","elemental-status-art","battle-rock-art","practice-hud","practice-environment","passives","campaign","capture","combat-power","combat-art","combat-sprites","combat-gallery","tactical-profiles","original-techniques","data","decoration","district-prefetch","district-worker","ecology","effects","encounters","entity-fragments","environment","fauna","forest","game","generation-rules","geography","held-items","hydrology","loadout","low-poly","model-library","network","npc-routines","nursery","obstacles","offline","palette","render-chunks","routes","rules","scene3d","sites","sound","spatial","story","tactics","tiles","tile-data","tile-layout","view","world-art","world-layout","world-map","world-structure"].map(k=>"js/juegos/field-league/"+k+".js"),
  "css/juego-alisios.css", "js/juegos/alisios.js", "js/juegos/alisios/descarga.js", "js/juegos/alisios/marcha-worker.js",
  ...["entorno","catalogo","cartas","bestiario","doctrina","instrumentos","mapas","motor","pintura","caminos","clima-alisios","paisaje","efectos","vista","estadisticas","interfaz","sonido","red","juego","rutas-planeta","geologia","tiles","planeta","registro-torres","efectos-catalogo","migracion","campana","ingenieria","logistica","operaciones","repeticiones","cartografia","operaciones-vista","identidad","biomas","construccion","senales"].map(k=>"js/juegos/alisios/"+k+".js"),
  "css/juego-turno.css", "js/juegos/turno.js", "js/juegos/turno-mundo.js", "js/juegos/turno-3d.js", "js/juegos/turno-partida.js", "js/juegos/turno-red.js",
  "js/juegos/turno-arte.js", "js/juegos/turno-ciudad.js", "js/juegos/turno-miami-datos.js", "js/juegos/turno-reglas.js", "js/juegos/turno-estadisticas.js",
  "js/juegos/turno-sonido.js", "js/juegos/turno-construccion.js", "js/juegos/turno-misiones.js", "js/juegos/turno-inventario.js",
  "js/juegos/turno-mochila.js", "js/juegos/turno-trafico.js",
  "js/juegos/turno-pisos.js", "js/juegos/turno-interiores.js", "js/juegos/turno-acciones.js", "js/juegos/turno-acciones-ui.js", "js/juegos/turno-pantalla.js",
  "js/juegos/turno-calle.js", "js/juegos/turno-hordas.js", "js/juegos/turno-mejoras.js",
  "css/juego-mesa.css", "js/juegos/mesa.js", "js/juegos/mesa-red.js", "js/juegos/mesa-ia.js", "js/juegos/mesa-ajedrez.js",
  "js/juegos/mesa-damas.js", "js/juegos/mesa-reversi.js", "js/juegos/mesa-cuatro.js", "js/juegos/mesa-backgammon.js", // juegos de mesa
  "css/juego-imperio.css", "js/juegos/imperio.js", "js/juegos/imperio-red.js", "js/juegos/imperio-datos.js", "js/juegos/imperio-mundo.js",
  "js/juegos/imperio-ia.js", "js/juegos/imperio-worker.js", "js/juegos/imperio-vista.js", "js/juegos/imperio-partida.js", "js/juegos/imperio-ordenes.js",
  "js/juegos/imperio-motor.wasm", "js/juegos/imperio-macro.js", "js/juegos/imperio-plan.js", "js/juegos/imperio-mar.js", "js/juegos/imperio-estrategia.js", "js/juegos/imperio-autoplay.js", "js/juegos/imperio-hex.js", "js/juegos/imperio-mapas.js", "img/imperio-sprites-v6.webp", "img/imperio-terreno.webp", "img/imperio-cards-v4.webp", // Imperio
  "js/chat-viaje.js", "js/chat-mapa.js", "js/memorias.js", "js/viaje-auto.js", "css/viaje.css",
  "js/chat-stickers.js", "js/chat-style.js", "js/chat-effects.js", "css/chat-style.css", "img/chat-miami.svg",
  "js/chat-live.js", "js/chat-media.js", "js/chat-klipy.js", "js/chat-voice.js", "img/chat-amor.gif", "img/chat-sol.gif", "img/chat-vuelo.gif", "img/chat-fiesta.gif",
  "js/chat-social.js", "js/chat-local.js", "js/chat-panel.js", "js/maplibre.js", "img/chat-viaje.svg",
  "css/cola.css", "js/cola.js", "js/formatos.js", "js/fotoloc.js", // cola de fotos sin conexión, formatos de foto y ubicación de las fotos
  "css/encuentro.css", "js/encuentro.js", // punto de encuentro
  "css/ia.css", "js/ia.js", "js/ia-contexto.js", "js/ia-dialogos.js", // ayudas de IA (✨)
  "css/avisos.css", "js/avisos.js", "js/avisos-push.js", "icons/badge.png", // avisos: alertas en pantalla, campana y notificaciones
  "css/entrenos.css", "js/mas.js", "js/entrenos/index.js", "js/entrenos/datos.js", "js/entrenos/grabar.js", "js/entrenos/calculo.js", "js/entrenos/gpx.js", // entrenamientos y la pestaña «Más»
  "css/pixel.css", "js/pixel.js", "fuentes/pixel/jersey-10.woff2", "fuentes/pixel/jersey-15.woff2", "img/pixel/playa-dia.png", "img/pixel/playa-noche.png", "img/pixel/cielo-dia.png", "img/pixel/cielo-noche.png", "img/pixel/astro-dia.png", "img/pixel/astro-noche.png", // estilo «Pixel art»
  "css/categorias.css", "js/categorias.js", "js/gastopresets.js", "js/gastoloc.js", "js/mapgastos.js", // categorías de gasto, atajos, ubicación del gasto y gastos en el mapa
];
// Lo imprescindible para abrir la app se descarga entero antes de usar una copia. Lo de los juegos es opcional: llega después.
const OPTIONAL = /^(js\/juegos\/(?!carga\.js)|css\/juego-|css\/field-league|field-league|img\/imperio)/;
const CORE_FILES = [...new Set(SHELL_FILES.filter((file) => !OPTIONAL.test(file)))];
const EXTRA_FILES = [...new Set(SHELL_FILES.filter((file) => OPTIONAL.test(file)))];
const FIELD_LEAGUE_FILES = EXTRA_FILES.filter((file) => /^(field-league|css\/field-league|css\/juego-field-league|js\/juegos\/field-league(?:\/|\.js))/.test(file));
const LIB_HOSTS = ["cdn.jsdelivr.net"];
const LIB_FILES = ["maplibre-gl@4.7.1/dist/maplibre-gl.js", "maplibre-gl@4.7.1/dist/maplibre-gl.css", "exifr@7.1.3/dist/lite.esm.mjs"].map((p) => `https://cdn.jsdelivr.net/npm/${p}`);
const MAP_HOST = "tiles.openfreemap.org";

// Ejecuta `task` sobre todos los elementos, de `size` en `size`.
async function each(items, size, task) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) await task(items[next++]);
  }));
}

// ---------- copia de la web ----------
const pointerUrl = () => new URL("__copia-activa", self.registration.scope).href;
async function readPointer() {
  const saved = await (await caches.open(META)).match(pointerUrl());
  return saved ? saved.json() : null; // { active: { cache }, next: { cache } | null }
}
async function writePointer(value) {
  await (await caches.open(META)).put(pointerUrl(), new Response(JSON.stringify(value)));
}

// Identifica lo publicado: el contenido de version.json y la fecha que pone el servidor (GitHub Pages la cambia en cada
// publicación, así que la copia se renueva aunque se olvide editar version.json).
async function published() {
  const response = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`version.json: ${response.status}`);
  const mark = response.headers.get("last-modified") || response.headers.get("etag") || "";
  const { version = "" } = await response.json();
  return `${version} ${mark}`.trim();
}

async function fill(cache, file) {
  if (await cache.match(file)) return; // una descarga cortada se retoma donde iba
  const response = await fetch(file, { cache: "no-cache" }); // lo que no ha cambiado no se vuelve a bajar (304)
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  await cache.put(file, response);
}

async function tellClients(message) {
  for (const client of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) client.postMessage(message);
}

async function updateCopy() {
  const name = `viaje-shell-${VERSION} ${await published()}`;
  let pointer = await readPointer();
  if ((pointer?.next ?? pointer?.active)?.cache !== name) {
    const cache = await caches.open(name);
    await each(CORE_FILES, 8, (file) => fill(cache, file));
    pointer = await readPointer();
    const ready = { cache: name };
    pointer = pointer?.active ? { active: pointer.active, next: ready } : { active: ready, next: null };
    await writePointer(pointer);
  }
  if (pointer.next) await tellClients({ type: "version-ready" });
}

let updating = null; // varias peticiones a la vez comparten la misma comprobación
function checkUpdate() {
  updating ??= updateCopy().finally(() => (updating = null));
  return updating;
}

async function fillExtras() {
  const pointer = await readPointer();
  if (!pointer || self.navigator?.connection?.saveData) return;
  const cache = await caches.open((pointer.next ?? pointer.active).cache);
  await each(EXTRA_FILES, 4, (file) => fill(cache, file).catch(() => {}));
}

// An explicit offline download from Field League also needs its optional
// entry points and modules, even when the travel app has never been opened.
async function fillFieldLeague() {
  const pointer = await readPointer();
  if (!pointer?.active) throw new Error("No hay una copia activa");
  const cache = await caches.open((pointer.next ?? pointer.active).cache);
  await each(FIELD_LEAGUE_FILES, 6, (file) => fill(cache, file));
}

async function dropOldCopies() {
  const pointer = await readPointer();
  const keep = [pointer?.active?.cache, pointer?.next?.cache, LIBS];
  const old = (await caches.keys()).filter((key) => /^viaje-(shell|cdn)-/.test(key) && !keep.includes(key));
  await Promise.all(old.map((key) => caches.delete(key)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await checkUpdate(); // si falta algún archivo imprescindible, la instalación falla y sigue la anterior
      const libs = await caches.open(LIBS);
      await Promise.all(LIB_FILES.map((url) => fill(libs, url).catch(() => {})));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(dropOldCopies().then(() => self.clients.claim()));
});

// La página pide comprobar si hay versión nueva (al abrirse, al volver a ella y cada pocos minutos).
self.addEventListener("message", (event) => {
  if (event.data?.type === "cache-field-league") {
    const port = event.ports[0];
    event.waitUntil(fillFieldLeague().then(() => port?.postMessage({ ok: true })).catch(() => port?.postMessage({ ok: false })));
    return;
  }
  if (event.data?.type !== "check-update") return;
  event.waitUntil(checkUpdate().catch(() => {}).then(fillExtras).catch(() => {}));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // "Compartir" desde la galería del móvil: el navegador envía las fotos por POST a esta dirección.
  if (request.method === "POST" && url.origin === location.origin && url.pathname.endsWith("/compartir")) {
    event.respondWith(receiveShared(request));
    return;
  }
  if (request.method !== "GET") return;
  if (url.origin === location.origin && (url.pathname.includes("/img/alisios/") || url.pathname.includes("/audio/alisios/"))) event.respondWith(cacheFirst(request, ALISIOS_ASSETS));
  else if (url.origin === location.origin && url.pathname.includes("/img/field-league/")) event.respondWith(cacheFirst(request, FIELD_LEAGUE_ASSETS));
  else if (url.origin === location.origin) {
    if (!(url.pathname.endsWith("/version.json") && url.search)) event.respondWith(fromCopy(event));
  } else if (LIB_HOSTS.includes(url.hostname)) event.respondWith(cacheFirst(request));
  else if (url.hostname === MAP_HOST) event.respondWith(fromMap(event, url));
});

async function fromCopy(event) {
  const { request } = event;
  const navigating = request.mode === "navigate";
  let pointer = await readPointer();
  if (navigating) {
    // Solo al abrir o recargar se estrena una copia ya descargada.
    if (pointer?.next) {
      pointer = { active: pointer.next, next: null };
      await writePointer(pointer);
    }
    event.waitUntil(checkUpdate().catch(() => {}).then(dropOldCopies));
  }
  const cache = pointer ? await caches.open(pointer.active.cache) : null;
  const cached = await cache?.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const response = await fetch(request, { cache: "no-cache" });
    // Las direcciones con parámetros llevan contenido (un lugar o fotos compartidas): no se guardan.
    if (cache && response.status === 200 && !new URL(request.url).search) event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
    return response;
  } catch (err) {
    const home = navigating && ((await cache?.match("./")) ?? (await cache?.match("index.html")));
    if (home) return home;
    throw err;
  }
}

// Mapa: lo ya visto se sirve de la copia. La versión de las teselas cambia cada semana y se ignora en la clave.
let mapPuts = 0;
async function fromMap(event, url) {
  const cache = await caches.open(MAP);
  const key = url.origin + url.pathname.replace(/^\/planet\/[^/]+\//, "/planet/_/");
  const cached = await cache.match(key);
  const download = async () => {
    const response = await fetch(event.request);
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(cache.put(key, copy).then(async () => {
        if (++mapPuts % 60) return;
        const keys = await cache.keys();
        await Promise.all(keys.slice(0, Math.max(0, keys.length - MAP_MAX)).map((old) => cache.delete(old)));
      }).catch(() => {}));
    }
    return response;
  };
  if (!cached) return download();
  // El estilo y el índice del mapa se renuevan por detrás; las teselas no cambian.
  if (url.pathname === "/planet" || url.pathname.startsWith("/styles/")) event.waitUntil(download().catch(() => {}));
  return cached;
}

// Guarda las fotos recibidas y abre la app, que las subirá al álbum (ver app.js). Si lo compartido es un texto o un
// enlace (p. ej. un sitio desde Google Maps), abre la app con ese texto para proponer una actividad nueva.
async function receiveShared(request) {
  const form = await request.formData();
  const files = form.getAll("fotos").filter((f) => typeof f !== "string" && f.type.startsWith("image/"));
  const text = ["title", "text", "url"].map((k) => form.get(k)).filter((v) => typeof v === "string" && v.trim()).join("\n");
  if (!files.length && /https?:\/\/\S*(instagram\.com\/(reel|reels|p|tv)\/|youtube\.com\/(shorts|watch)|youtu\.be\/|tiktok\.com\/)/i.test(text))
    return Response.redirect(`${self.registration.scope}?video=${encodeURIComponent(Array.from(text).slice(0, 900).join(""))}#chat`, 303);
  if (!files.length && text) return Response.redirect(`${self.registration.scope}?lugar=${encodeURIComponent(Array.from(text).slice(0, 1500).join(""))}#plan`, 303);
  const cache = await caches.open(SHARE);
  for (const old of await cache.keys()) await cache.delete(old);
  await Promise.all(
    files.map((file, i) =>
      cache.put(`${self.registration.scope}compartido/${i}`, new Response(file, { headers: { "Content-Type": file.type, "X-Nombre": encodeURIComponent(file.name || `foto-${i + 1}.jpg`) } })),
    ),
  );
  return Response.redirect(`${self.registration.scope}?compartido=${files.length}#fotos`, 303);
}

async function cacheFirst(request, namespace = LIBS) {
  const cache = await caches.open(namespace);
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === "opaque") await cache.put(request, response.clone()).catch(() => {});
  return response;
}

// ---------- avisos (Web Push) ----------
// La Edge Function `push` envía un JSON {id, kind, title, body, url, tag, urgent, image, ts}. Con la web visible y en primer plano no se
// enseña la notificación del sistema: se avisa a la página para que muestre su alerta resaltada (así no suena dos veces). En iPhone sí se
// enseña siempre: Safari retira la suscripción a quien recibe avisos sin mostrar ninguna notificación.
const IOS = /iPhone|iPad|iPod/.test(self.navigator?.userAgent || "");

async function handlePush(event) {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Nuestro viaje", body: event.data ? event.data.text() : "" };
  }
  const urgent = Boolean(data.urgent);
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const front = windows.find((c) => c.visibilityState === "visible" && c.focused);
  if (front) {
    front.postMessage({ type: "push", ...data });
    if (!IOS) return;
  }
  const chat = data.kind === "chat", social = chat && data.tag?.startsWith("chat-social-");
  const message = /^(?:respuesta|alerta)-([a-f\d-]{36})$/i.exec(data.tag || "")?.[1];
  const url = message ? `#chat?m=${message}` : data.url || "#mapa";
  const actions = chat ? social ? [{ action: "ver", title: "Participar" }] :
    [{ action: "responder", title: "Responder" }, { action: "ver", title: "Ver chat" }] :
    urgent ? [{ action: "ver", title: "Ver alerta" }] : [];
  await self.registration.showNotification(data.title || "Nuestro viaje", {
    body: data.body || "",
    icon: "icons/icon-192.png",
    badge: "icons/badge.png",
    image: data.image || undefined,
    tag: data.tag || data.id || "aviso", // renotify exige una etiqueta
    renotify: true,
    timestamp: data.ts || Date.now(),
    data: { url, id: data.id || null, kind: data.kind || null },
    vibrate: urgent ? [300, 120, 300, 120, 600] : [180, 80, 180],
    silent: false,
    requireInteraction: urgent,
    actions,
    lang: "es",
  });
}
self.addEventListener("push", (event) => event.waitUntil(handlePush(event)));

// Tocar la notificación: se enfoca la web que ya esté abierta y se la lleva al sitio del aviso, o se abre una nueva.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "#mapa";
  const url = event.action === "responder" ? target + (target.includes("?") ? "&" : "?") + "compose=1" : target;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((c) => c.url.startsWith(self.registration.scope));
      if (open) {
        await open.focus().catch(() => {});
        open.postMessage({ type: "navigate", url });
        return;
      }
      await self.clients.openWindow(new URL(url, self.registration.scope).href);
    })(),
  );
});

// El navegador cambió o caducó la suscripción: se intenta renovarla aquí; la web la guarda en la base de datos al abrirse
// (el service worker no tiene la sesión de la persona) y se avisa a las ventanas abiertas para que lo hagan ya.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
        if (!event.newSubscription && key) await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      } catch {
        /* sin permiso o sin red: la web lo detectará al abrirse y avisará */
      }
      for (const c of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) c.postMessage({ type: "resubscribed" });
    })(),
  );
});
