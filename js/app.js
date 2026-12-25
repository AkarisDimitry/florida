import { state, ctx, hashOf, viewOfHash, planTabOfHash, persist } from "./state.js";
import { createStore, getName, setName } from "./store.js";
import { loadMapLibrary } from "./maplibre.js";
import { createMap } from "./map.js";
import { prepareImage } from "./images.js";
import { batchLocator, photoLocationEnabled } from "./fotoloc.js";
import { PHOTO_ACCEPT } from "./formatos.js";
import { icon } from "./icons.js";
import { $, $$, esc, guarded, toast, hasCoords, reducedMotion, schemaHint, authHint, utc, capitalize, fmtDayShort, todayIso } from "./util.js";
import { allDays, locatedStops, stopsOfDay, currentRoutes, onRoutesChange, photosNewestFirst, dayTargets, friendsNow, syncTripDates } from "./trip.js";
import { loadWeather } from "./weather.js";
import { startSharing, stopSharing } from "./live.js";
import { cityName, nearbyWiki } from "./places.js";
import { currentPosition } from "./geo.js";
import { settings, onSettingChange } from "./settings.js";
import { renderHeader, renderPlan, renderPhotos, renderFood, renderChips, renderSheet, gate } from "./views.js";
import { initDialogs, openActivity, openProfile, openPdfOptions, requireName, showPhoto, refreshLightbox } from "./dialogs.js";
import { initExpenseDialog, openExpense } from "./expensedialog.js";
import { ledgerText, TYPICAL_ITEMS } from "./extras.js";
import { canonical } from "./ledger.js";
import { dayPlanText, parseSharedPlace } from "./share.js";
import { initDiscover, openDiscover } from "./discover.js";
import { initAccess, openAccess, refreshAccess } from "./accessdialog.js";
import { startPresence, stopPresence, refreshPeople } from "./presence.js";
import { initPeople, refreshPeopleDialog } from "./people.js";
import { initAvisos, syncAvisos, showAlert, goTo } from "./avisos.js";
import { initPhotoCache, syncPhotoCache, keepPhotosOffline } from "./fotos-cache.js";
import { saveCopy, readCopy, clearCopies } from "./copia.js";
import { chatBatch, announcePhotos } from "./anunciar.js";
import { initDoubleTap } from "./doble-toque.js";
import { initEncuentro, syncEncuentro, encuentroActions, meetupsAvailable, activeMeetup } from "./encuentro.js";
import { renderJuegos, gameAction, syncGames, gameEvent, loadGames, gamesLoaded } from "./juegos/carga.js";
import { renderEntrenos, syncEntrenos, trainActions, trainEvent } from "./entrenos/index.js";
import { renderMas } from "./mas.js";
import { commentActions, submitComment, deleteComment, cancelRecordings, commentsOf, withReplies, attachmentsOf, removeAttachments } from "./comments.js";
import { pickFiles } from "./media.js";
import { ideasActions } from "./ideas.js";
import { categoryActions } from "./categorias.js";
import { mapExpenses } from "./mapgastos.js";
import { currentTracks } from "./maprecorrido.js";
import { ubicarActions } from "./ubicar.js";
import { initChat, syncChat, enterChat, leaveChat, ackChat, openChatMessage, postChatSocial, composeChat } from "./chat.js";
import { openSocial, SOCIAL_GAMES } from "./chat-social.js";
import { initUpdates } from "./actualizar.js";
import { reaccionesActions, syncReacciones } from "./reacciones.js";
import { syncEstado } from "./estado.js";
import { valoracionesActions, syncValoraciones } from "./valoraciones.js";
import { syncIa, iaApi } from "./ia.js";
import { renderAlbum, hydrateAlbum, stopHydrating } from "./albumview.js";
import { initCola, colaStart, colaSynced, colaActions, colaLoginNote, usable as colaUsable, enqueue as colaEnqueue, kick as colaKick, settle as colaSettle, beginBatch as colaBeginBatch, blockedReason as colaBlocked, ColaError } from "./cola.js";

const main = $("#main");
const mapView = $("#map-view");
const chatView = $("#chat-view");

const darkQuery = matchMedia("(prefers-color-scheme: dark)");
const theme = () => (settings.theme === "auto" ? (darkQuery.matches ? "dark" : "light") : settings.theme);
const dayLabel = (day) => capitalize(fmtDayShort.format(utc(day)));

// ---------- datos ----------

// Última copia de los datos de esta cuenta. Las fotos se guardan aparte, por ruta, sin sus enlaces (fotos-cache.js).
function saveSnapshot() {
  const photos = state.photos.map(({ full_url, thumb_url, ...meta }) => meta);
  const audios = state.audios.map(({ audio_url, ...meta }) => meta);
  const { activities, comments, expenses, checklist, attach, extras, access } = state;
  saveCopy("", ctx.store.user.id, { activities, comments, photos, audios, expenses, checklist, attach, extras, access, member: true });
}

const isNetworkError = (err) => err instanceof TypeError || /fetch|network|failed to/i.test(err?.message || "");
let dataOwner;

const celebrations = async () => (await import("./celebraciones.js")).checkCelebrations();

async function refresh() {
  const supabase = ctx.store.mode === "supabase";
  const owner = ctx.store.user?.id;
  if (supabase && dataOwner !== owner) {
    dataOwner = owner;
    Object.assign(state, { activities: [], comments: [], photos: [], audios: [], expenses: [], checklist: [], isAdmin: false, requests: [], myRequest: null, member: !owner, offline: false });
    syncPhotoCache();
    syncChat();
  }
  try {
    if (supabase && !owner) {
      Object.assign(state, { activities: [], comments: [], photos: [], audios: [], expenses: [], checklist: [], isAdmin: false, requests: [], myRequest: null, member: true, offline: false });
      clearCopies();
    } else {
      const data = await ctx.store.load(() => {
        // Con el acceso comprobado el chat ya se puede abrir mientras se firman fotos y audios.
        if (owner !== ctx.store.user?.id || state.view !== "chat" || state.member) return;
        state.member = true;
        render();
      });
      if (ctx.store.user?.id !== owner) return;
      Object.assign(state, data, { offline: false });
      syncTripDates();
      if (supabase && state.member) saveSnapshot();
      else if (supabase) clearCopies();
    }
  } catch (err) {
    if (ctx.store.user?.id !== owner) return;
    const snapshot = supabase && owner ? readCopy("", owner) : null;
    if (snapshot && isNetworkError(err)) {
      Object.assign(state, snapshot, { offline: true });
      syncTripDates();
    } else {
      console.error(err);
      toast(err.message || "No se pudieron cargar los datos");
    }
  }
  syncPhotoCache();
  colaSynced(); // fotos en cola: cambia los mosaicos locales por los reales y reanuda la subida
  render();
  refreshEnvironment();
  syncPresence();
  syncAvisos();
  afterStartup(celebrations);
  if (supabase && state.member && !state.offline) {
    afterStartup(keepPhotosOffline); // en segundo plano, solo lo que falte
    announcePhotos(); // fotos subidas que aún no se han publicado en el chat
  }
}

// Al abrir se pinta lo último guardado en el móvil, sin esperar a la red; refresh() lo pone al día después.
function showSavedCopy() {
  const owner = ctx.store.mode === "supabase" ? ctx.store.user?.id : null;
  const saved = readCopy("", owner);
  if (!saved) return;
  dataOwner = owner;
  ctx.store.seed(saved);
  Object.assign(state, saved, { offline: navigator.onLine === false });
  syncTripDates();
  syncPhotoCache();
  render();
  refreshEnvironment();
}

// Solo cambió quién está en línea o dónde está: recarga ligera (no vuelve a pedir actividades, fotos, etc.).
let peopleTimer;
const schedulePeople = () => {
  clearTimeout(peopleTimer);
  peopleTimer = setTimeout(refreshPeople, 400);
};

// Repinta solo lo que muestra personas: el botón de la cabecera, los viajeros en el mapa y el panel «Viajeros».
function applyPeople() {
  renderHeader();
  if (state.view === "map" && ctx.map?.ready()) {
    pushMapData();
    $("#map-chips").innerHTML = renderChips();
  }
  refreshPeopleDialog();
}

// La presencia solo corre con sesión iniciada y siendo viajero autorizado.
function syncPresence() {
  if (ctx.store.mode === "supabase" && ctx.store.user && state.member && state.presenceOn) startPresence(applyPeople);
  else stopPresence();
}

let refreshTimer;
const scheduleRefresh = () => {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refresh, 150);
};

// ---------- vistas ----------

// Pantalla de entrada: nombre y correo en dos campos, sin diálogos. Después, el enlace del correo o su código de 6 cifras.
const EMAIL_KEY = "viaje.correo";
const rememberedEmail = () => {
  try {
    return localStorage.getItem(EMAIL_KEY) || "";
  } catch {
    return "";
  }
};

function loginGate() {
  const d = state.drafts;
  const email = state.loginEmail || d.login_email || rememberedEmail();
  if (state.loginStep === "code") {
    return `<div class="gate login"><div class="gate-art">${icon("check", 34)}</div>
      <h2>Revisa tu correo</h2>
      <p>Hemos enviado un mensaje a <strong>${esc(email)}</strong> (mira también en «spam»). Pulsa el enlace <strong>desde este mismo móvil</strong>, o escribe aquí el código de 6 cifras que trae.</p>
      <form class="login-form" data-form="code">
        <input name="code" inputmode="numeric" autocomplete="one-time-code" enterkeyhint="go" maxlength="10" placeholder="Código del correo" aria-label="Código del correo" required value="${esc(d.login_code || "")}">
        <button class="btn primary" type="submit">Entrar con el código</button>
      </form>
      <button class="link-btn" data-action="login-back">Usar otro correo o enviarlo de nuevo</button></div>`;
  }
  return `<div class="gate login"><div class="gate-art">${icon("map", 34)}</div>
    <h2>Entra al viaje</h2>
    <p>Escribe tu nombre y tu correo y te enviamos un enlace. <strong>Solo hace falta una vez:</strong> la sesión se queda guardada en este dispositivo.</p>${colaLoginNote()}
    <form class="login-form" data-form="login">
      <input name="name" maxlength="40" autocomplete="given-name" placeholder="Tu nombre" aria-label="Tu nombre" required value="${esc(d.login_name ?? getName())}">
      <input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" enterkeyhint="send" placeholder="Tu correo" aria-label="Tu correo" required value="${esc(email)}">
      <button class="btn primary" type="submit">Enviar enlace de acceso</button>
    </form></div>`;
}

function gateHtml() {
  if (ctx.store.mode === "supabase" && !ctx.store.user) return loginGate();
  if (!state.member) {
    const r = state.myRequest;
    let text = `Has entrado como <strong>${esc(ctx.store.user.email)}</strong>, pero ese correo aún no está en la lista de viajeros.`;
    let button = "";
    if (!state.access) text += " Pide a quien organiza el viaje que te añada.";
    else if (r?.status === "pending") {
      text += " Tu solicitud de acceso está <strong>pendiente</strong>: quien organiza el viaje tiene que aprobarla. Cuando lo haga, pulsa «Comprobar de nuevo».";
      button = `<button class="btn primary" data-action="recheck-access">Comprobar de nuevo</button>`;
    } else if (r?.status === "denied") text += " Tu solicitud de acceso fue rechazada. Si crees que es un error, habla con quien organiza el viaje.";
    else {
      text += " Puedes pedir acceso: quien organiza el viaje lo recibirá y podrá aprobarlo.";
      button = `<button class="btn primary" data-action="request-access">Pedir acceso</button>`;
    }
    return gate("Aún no tienes acceso", text, button);
  }
  return "";
}

let renderedKey = null;
let renderDeferred = false;
let mapWasVisible = false;
let mapFitted = false;

// Las secciones de «Más» (entrenos, juegos, álbum) se ven con la pestaña «Más» marcada.
const TAB_ORDER = $$("#tabbar .tab").map((tab) => tab.dataset.view);
if (!viewOfHash(location.hash) && TAB_ORDER.includes(settings.home)) state.view = settings.home;

function loadGameStyles() {
  if (document.querySelector("link[data-game-css]")) return;
  for (const game of ["batalla", "bolsa", "bingo", "dibujos", "turno", "mesa", "imperio", "alisios"]) {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `css/juego-${game}.css` });
    link.dataset.gameCss = game;
    document.head.append(link);
  }
}
const tabOf = (view) => ({ train: "more", games: "more", album: "more" })[view] ?? view;

function render({ user = false } = {}) {
  renderHeader();
  const gated = gateHtml();
  const view = gated ? "gate" : state.view;
  // El Plan tiene subpestañas (días, comida, cuentas, maleta): cada una cuenta como una vista distinta.
  const viewKey = view === "plan" ? `plan:${state.planTab}` : view;
  if (renderedKey !== null && renderedKey !== viewKey) cancelRecordings(); // al cambiar de sección no se sigue grabando
  document.body.dataset.view = view;
  const tabbar = $("#tabbar");
  tabbar.style.setProperty("--tab-i", Math.max(0, TAB_ORDER.indexOf(tabOf(state.view))));
  for (const tab of $$(".tab", tabbar)) {
    if (tab.dataset.view === tabOf(state.view)) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }

  if (view === "games") loadGameStyles();
  // El álbum cuenta también lo de los juegos: se cargan y se repinta.
  if (view === "album" && !gamesLoaded()) loadGames().then(() => state.view === "album" && render(), () => {});
  const showMap = view === "map";
  // Si suena una nota de voz, el repintado espera a que termine o se pause (si no, se cortaría el audio cada vez que alguien escribe).
  const playing = [...document.querySelectorAll("#main audio, #lightbox audio")].find((a) => !a.paused && !a.ended);
  if (playing && !user && !showMap && renderedKey === viewKey) {
    if (!renderDeferred) {
      renderDeferred = true;
      const flush = () => {
        renderDeferred = false;
        render();
      };
      playing.addEventListener("pause", flush, { once: true });
      playing.addEventListener("ended", flush, { once: true });
    }
    return;
  }
  const showChat = view === "chat";
  mapView.hidden = !showMap;
  chatView.hidden = !showChat;
  main.hidden = showMap || showChat;
  if (showChat) enterChat();
  else leaveChat();
  if (!showMap && mapWasVisible) {
    ctx.map.stopPlayback();
    ctx.map.cancelPick();
  }

  if (showMap) {
    renderMapView(!mapWasVisible);
  } else if (showChat) {
    /* el chat dibuja su propio contenedor (js/chat.js) */
  } else {
    // Un refresco remoto no debe quitarle el foco a quien está escribiendo un comentario.
    const typingId = document.activeElement?.closest?.(".comment-form")?.dataset.key;
    const typingPack = Boolean(document.activeElement?.matches?.(".pack-form input[name=text]"));
    // Los juegos marcan con data-keep los campos que no deben perder lo escrito ni el foco cuando se repinta la página.
    const field = document.activeElement;
    const keep = field?.dataset?.keep && main.contains(field) ? { id: field.dataset.keep, value: field.value, from: field.selectionStart, to: field.selectionEnd } : null;
    let html = gated;
    try {
      html ||= { plan: renderPlan, photos: renderPhotos, more: renderMas, train: renderEntrenos, games: renderJuegos, album: renderAlbum }[view]();
    } catch (err) {
      // Un dato raro no debe dejar la sección en blanco.
      console.error(err);
      html = gate("No se pudo mostrar esta sección", esc(err.message || String(err)));
    }
    main.innerHTML = html;
    if (view === "plan") applyPlanFilter();
    if (view === "album") hydrateAlbum(main);
    else stopHydrating();
    if (typingId) {
      const input = main.querySelector(`.comment-form[data-key="${CSS.escape(typingId)}"] input[name=body]`);
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    }
    if (keep) {
      const input = main.querySelector(`[data-keep="${CSS.escape(keep.id)}"]`);
      if (input) {
        input.value = keep.value;
        input.focus();
        try {
          input.setSelectionRange(keep.from, keep.to);
        } catch {
          /* campos sin selección (número, fecha…) */
        }
      }
    }
    if (typingPack) {
      const input = main.querySelector(".pack-form input[name=text]");
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    }
    main.classList.remove("enter");
    if (renderedKey !== viewKey) {
      void main.offsetWidth; // reinicia las animaciones de entrada solo al cambiar de vista
      main.classList.add("enter");
    }
  }
  mapWasVisible = showMap;
  renderedKey = viewKey;
  refreshLightbox();
  refreshAccess();
  syncGames();
  syncEntrenos(); // entrenamientos: carga, seguimiento en vivo e indicador mientras se graba
  syncChat(); // chat: carga y tiempo real cuando hay sesión de viajero
  syncReacciones(); // reacciones y estrellas: carga y tiempo real cuando hay sesión
  syncValoraciones();
  syncIa(); // ayudas de IA (✨): comprueba si están disponibles y enciende sus botones
  syncEstado(); // administradores: aviso de las partes de la base de datos que faltan
  syncEncuentro(); // punto de encuentro: banner de arriba, pin del mapa y carga de datos
}

// ---------- datos automáticos: tiempo y ciudad de cada día ----------

let environmentKey = "";
// Lo que no se ve al abrir (tiempo, Wikipedia, ciudades, descarga de fotos) espera unos segundos para no estorbar al chat.
let startupDone = false;
const startup = new Promise((resolve) => setTimeout(() => resolve((startupDone = true)), 3000));
const afterStartup = (fn) => startup.then(() => fn());
let environmentWaiting = false;

async function refreshEnvironment() {
  if (state.view === "chat" && !startupDone) {
    if (!environmentWaiting) afterStartup(refreshEnvironment);
    environmentWaiting = true;
    return;
  }
  const targets = dayTargets();
  const key = JSON.stringify(targets.map((t) => [t.day, t.lat.toFixed(1), t.lng.toFixed(1)]));
  if (key === environmentKey) return;
  environmentKey = key;
  if (!targets.length) {
    Object.assign(state, { weather: new Map(), places: {} });
    return;
  }
  try {
    state.weather = await loadWeather(targets);
    render();
    loadFact(targets);
    // Las ciudades van de una en una (Nominatim pide ir despacio) y se guardan en el navegador.
    for (const t of targets) {
      if (key !== environmentKey) return; // los datos cambiaron mientras tanto
      const name = await cityName(t.lat, t.lng).catch(() => null);
      if (name && state.places[t.day] !== name) {
        state.places[t.day] = name;
        if (state.view !== "map") render();
      }
    }
    render();
  } catch (err) {
    console.warn("Datos automáticos no disponibles:", err.message || err);
    environmentKey = ""; // se reintenta en el próximo refresco
  }
}

// Una curiosidad de Wikipedia sobre la zona del día en que se dan ideas (hoy, o el primer día antes del viaje).
function loadFact(targets) {
  const today = todayIso();
  const target = targets.find((t) => t.day === today) ?? targets.find((t) => t.day >= today) ?? targets[0];
  if (!target || state.facts[target.day]) return;
  nearbyWiki(target.lat, target.lng, 1)
    .then((items) => {
      if (!items[0]) return;
      state.facts[target.day] = { ...items[0], extract: items[0].extract.length > 200 ? `${items[0].extract.slice(0, 197).replace(/\s+\S*$/, "")}…` : items[0].extract };
      if (state.view === "plan" && state.planTab === "days") render();
    })
    .catch(() => {});
}

// Filtro del itinerario: oculta tarjetas y días sin repintar (así no se pierde el foco al escribir).
function applyPlanFilter() {
  const q = state.filter.q.trim().toLowerCase();
  const cat = state.filter.cat;
  const filtering = Boolean(q || cat);
  let shown = 0;
  for (const section of main.querySelectorAll(".day")) {
    let any = false;
    for (const card of section.querySelectorAll(".card")) {
      const match = (!cat || card.dataset.cat === cat) && (!q || card.dataset.search.includes(q));
      card.hidden = !match;
      any ||= match;
      if (match) shown++;
    }
    section.hidden = filtering && !any;
  }
  for (const block of main.querySelectorAll(".free-days")) block.hidden = filtering;
  const none = main.querySelector(".filter-empty");
  if (none) none.hidden = !filtering || shown > 0;
}

// ---------- mapa ----------

function mapPhotos() {
  return photosNewestFirst().filter(hasCoords);
}

function pushMapData() {
  ctx.map.update({
    stops: locatedStops(),
    photos: mapPhotos(),
    routes: currentRoutes(),
    friends: friendsNow(),
    tracks: currentTracks(),
    layers: state.layers,
    activeDay: state.day,
    selected: state.selectedStop,
    selectedPhoto: state.selectedPhoto,
  });
}

function allCoords() {
  return [...currentRoutes().flatMap((r) => r.coords), ...locatedStops().map((s) => [s.lng, s.lat]), ...(state.layers.photos ? mapPhotos().map((p) => [p.lng, p.lat]) : []), ...(state.layers.expenses !== false ? mapExpenses().map((e) => [e.lng, e.lat]) : []), ...(state.layers.tracks !== false ? currentTracks().flatMap((t) => t.coords) : [])];
}

async function renderMapView(becameVisible) {
  const map = ctx.map;
  if (!window.maplibregl) {
    $("#map-sheet").innerHTML = '<div class="sheet-empty" role="status">Cargando el mapa…</div>';
    const ready = await loadMapLibrary();
    if (mapView.hidden) return;
    if (!ready) {
      $("#map-sheet").innerHTML = '<div class="sheet-empty">Mapa sin conexión <button class="btn small" data-action="retry-map">Reintentar</button></div>';
      return;
    }
  }
  if (!map.ready() && !map.init(theme())) {
    $("#map-chips").innerHTML = "";
    $("#map-sheet").innerHTML = `<div class="sheet-empty"><div><strong>No se puede mostrar el mapa</strong><p>${esc(map.error()?.message ?? "")}</p></div></div>`;
    return;
  }
  if (becameVisible) map.resize();
  pushMapData();

  $("#map-chips").innerHTML = renderChips();
  const sheet = $("#map-sheet");
  const scroll = sheet.querySelector(".sheet-track")?.scrollLeft ?? 0;
  sheet.innerHTML = renderSheet();
  const track = sheet.querySelector(".sheet-track");
  if (track) track.scrollLeft = scroll;
  syncMapControls();

  if (!mapFitted) {
    const coords = allCoords();
    if (coords.length) {
      mapFitted = true;
      map.fit(coords, { maxZoom: 13, duration: 0 });
    }
  }
}

function syncMapControls() {
  for (const input of $$("[data-layer]")) input.checked = state.layers[input.dataset.layer];
  $("#live-switch-row").hidden = ctx.store?.mode !== "supabase";
  $("#live-switch").checked = state.sharing;
  for (const button of $$("[data-road]")) button.setAttribute("aria-pressed", String(button.dataset.road === String(state.roadMode)));
  const playing = ctx.map.isPlaying();
  $("#fab-play").innerHTML = `${icon(playing ? "pause" : "play", 20)}<span>${playing ? "Detener el viaje" : "Reproducir el viaje"}</span>`;
  $("#meetup-row").hidden = !meetupsAvailable() || !!activeMeetup(); // con un encuentro activo ya sale como botón rojo arriba
  $("#fab-play").classList.toggle("is-on", playing);
  $("#fab-play").setAttribute("aria-label", playing ? "Detener la reproducción" : "Reproducir el viaje");
  $("#fab-locate").classList.toggle("is-on", ctx.map.isLocating());
}

function showMapBanner(html, { cancellable = false } = {}) {
  const banner = $("#map-banner");
  banner.innerHTML = `<span>${html}</span>${cancellable ? `<button type="button" class="link-btn" data-action="cancel-pick">Cancelar</button>` : ""}`;
  banner.hidden = false;
}
const hideMapBanner = () => ($("#map-banner").hidden = true);

function fitAll() {
  const coords = allCoords();
  if (coords.length) ctx.map.fit(coords, { maxZoom: 13 });
}

function selectDay(day) {
  ctx.map.stopPlayback();
  state.day = day || null;
  state.selectedStop = null;
  render();
  if (!state.day) return fitAll();
  const route = currentRoutes().find((r) => r.day === state.day);
  const stops = stopsOfDay(state.day);
  ctx.map.fit(route ? route.coords : stops.map((s) => [s.lng, s.lat]));
  if (route) ctx.map.drawIn(route.coords, route.color, route.day);
}

function selectStop(id) {
  const stop = locatedStops().find((s) => s.id === id);
  if (!stop) return;
  state.selectedStop = id;
  render();
  ctx.map.flyTo(stop.lat, stop.lng, 15);
  $(`.stop-card[data-stop="${CSS.escape(id)}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
}

async function togglePlay() {
  if (ctx.map.isPlaying()) return ctx.map.stopPlayback();
  const routes = currentRoutes().filter((r) => !state.day || r.day === state.day);
  if (!routes.length) return toast("Para reproducir el viaje hacen falta al menos dos lugares con ubicación en el mismo día.");
  $("#layers-panel").hidden = true;
  const stopsById = new Map(locatedStops().map((s) => [s.id, s]));
  const started = ctx.map.play(
    routes.map((r) => ({ day: r.day, color: r.color, coords: r.coords, stops: stopsOfDay(r.day) })),
    {
      onSegment: (segment) => showMapBanner(`${icon("route", 16)} ${esc(dayLabel(segment.day))}`),
      onStop: (id) => showMapBanner(`${icon("pin", 16)} ${esc(stopsById.get(id)?.title ?? "")}`),
      onEnd: () => {
        hideMapBanner();
        syncMapControls();
      },
    },
  );
  syncMapControls();
  await started;
}

function setView(view, planTab = "days") {
  const tab = view === "plan" ? planTab : "days";
  if (view === state.view && tab === state.planTab) return;
  state.view = view;
  state.planTab = tab;
  history.replaceState(null, "", `${location.pathname}${location.search}${hashOf(view, tab)}`);
  window.scrollTo(0, 0);
  navigator.vibrate?.(8);
  render();
}

async function openChatPlan(id) {
  if (!state.activities.some((a) => a.id === id)) await refresh();
  if (!state.activities.some((a) => a.id === id)) return toast("Ese plan ya no está en el itinerario.");
  state.filter = { q: "", cat: "" };
  if (state.view === "plan" && state.planTab === "days") render();
  goTo(`#plan?a=${id}`);
}

async function openChatGame(game, room) {
  if (!Object.hasOwn(SOCIAL_GAMES, game)) return;
  state.game = game;
  if (state.view === "games") render();
  else setView("games");
  if (game === "turno" && room) {
    await loadGames();
    await gameAction("turno-join-room")({ code: room });
  }
}

// Lleva a la persona al mapa para que toque un punto; vuelve a la vista de origen al terminar.
async function pickOnMap(text) {
  const previous = state.view;
  const previousTab = state.planTab; // al volver, la misma sección del Itinerario (p. ej. Cuentas, si se elige el sitio de un gasto)
  if (!await loadMapLibrary()) { toast("El mapa no está disponible."); return null; }
  setView("map");
  if (!ctx.map.ready()) {
    toast("El mapa no está disponible.");
    setView(previous, previousTab);
    return null;
  }
  showMapBanner(`${icon("pin", 16)} ${esc(text)}`, { cancellable: true });
  const spot = await ctx.map.pick();
  hideMapBanner();
  setView(previous, previousTab);
  return spot;
}

async function focusStopOnMap(id) {
  if (!await loadMapLibrary()) return toast("No se pudo cargar el mapa.");
  state.selectedStop = id;
  state.day = null;
  setView("map");
  render();
  selectStop(id);
}

// Lleva al mapa a donde ha compartido su ubicación otro viajero.
async function focusPerson(lat, lng) {
  if (!await loadMapLibrary()) return toast("No se pudo cargar el mapa.");
  state.day = null;
  setView("map");
  if (ctx.map.ready()) ctx.map.flyTo(lat, lng, 15);
}

async function focusPhotoOnMap(id) {
  if (!await loadMapLibrary()) return toast("No se pudo cargar el mapa.");
  const photo = state.photos.find((p) => p.id === id);
  if (!hasCoords(photo)) return;
  state.selectedPhoto = id;
  setView("map");
  render();
  ctx.map.flyTo(photo.lat, photo.lng, 16.5);
  setTimeout(() => {
    if (state.selectedPhoto === id) {
      state.selectedPhoto = null;
      if (state.view === "map") pushMapData();
    }
  }, 7000);
}

// ---------- eventos ----------

const actions = {
  profile: () => openProfile(),
  upload: () => requireName() && $("#photo-input").click(),
  "open-photo": ({ id }) => showPhoto(id),
  add: ({ day, category, title }) => openActivity({ day: day || undefined, category, title }),
  edit: ({ id }) => openActivity({ id }),
  delete: async ({ id }) => {
    const a = state.activities.find((x) => x.id === id);
    if (confirm(`¿Borrar «${a?.title}»? También se borrarán sus comentarios y sus notas de voz.`)) {
      // La base de datos borra las filas (comentarios y audios) pero no los archivos, ni las fotos que vinieron en los
      // comentarios: se apuntan antes y se quitan después de borrar la actividad (si esta falla, no se pierde nada).
      const comments = withReplies(commentsOf("activity", id));
      const { photos, audios } = attachmentsOf(comments);
      for (const audio of state.audios.filter((x) => x.activity_id === id)) if (!audios.includes(audio)) audios.push(audio);
      await ctx.store.deleteActivity(id);
      await removeAttachments({ photos, audios });
      await refresh();
    }
  },
  "del-comment": ({ id }) => deleteComment(id),
  "del-audio": async ({ id }) => {
    const audio = state.audios.find((a) => a.id === id);
    if (!audio || !confirm("¿Borrar esta nota de voz?")) return;
    await ctx.store.deleteAudio(audio);
    await refresh();
  },
  camera: async () => {
    if (!requireName()) return;
    const files = await pickFiles({ camera: true });
    if (files.length) await uploadFiles(files);
  },
  "show-on-map": ({ id }) => focusStopOnMap(id),
  "invite-plan": ({ id }) => openSocial({ activity: id }),
  "invite-game": ({ game, room }) => openSocial({ game, room }),
  "retry-map": () => renderMapView(true),
  "day-on-map": async ({ day }) => {
    if (!await loadMapLibrary()) return toast("No se pudo cargar el mapa.");
    setView("map");
    selectDay(day);
  },
  "photos-on-map": async () => {
    if (!await loadMapLibrary()) return toast("No se pudo cargar el mapa.");
    setView("map");
    const coords = mapPhotos().map((p) => [p.lng, p.lat]);
    if (coords.length) ctx.map.fit(coords, { maxZoom: 14 });
  },
  "album-pdf": () => openPdfOptions(),
  "go-album": () => setView("album"),
  "go-view": ({ view }) => setView(view),
  "locate-me": async () => {
    const pos = await currentPosition();
    state.me = { lat: pos.lat, lng: pos.lng };
    render();
  },
  "filter-cat": ({ cat }) => {
    state.filter.cat = cat || "";
    for (const chip of main.querySelectorAll(".chip-filter")) chip.classList.toggle("is-on", (chip.dataset.cat || "") === state.filter.cat);
    applyPlanFilter();
  },
  "fit-friends": () => {
    const coords = [...friendsNow().map((f) => [f.lng, f.lat]), ...(state.me ? [[state.me.lng, state.me.lat]] : [])];
    if (coords.length) ctx.map.fit(coords, { maxZoom: 14 });
  },
  "select-day": ({ day }) => selectDay(day),
  "select-stop": ({ id }) => selectStop(id),
  "cancel-pick": () => ctx.map.cancelPick(),

  "login-back": () => {
    state.loginStep = null;
    delete state.drafts.login_code;
    render();
  },
  "request-access": async () => {
    if (!requireName()) return;
    try {
      await ctx.store.requestAccess(getName());
    } catch (err) {
      throw schemaHint(err);
    }
    toast("Solicitud enviada: quien organiza el viaje la verá en la web.", 6000);
    await refresh();
  },
  "recheck-access": async () => {
    await refresh();
    if (!state.member) toast("Todavía pendiente de aprobación.", 3500);
  },
  "open-access": () => openAccess(),
  "plan-tab": ({ tab }) => setView("plan", tab),
  "go-expenses": () => setView("plan", "expenses"),
  "go-map": () => setView("map"),
  "add-expense": () => openExpense({ kind: "gasto" }),
  "add-purchase": () => openExpense({ kind: "compra" }),
  "cuentas-filter": ({ kind }) => {
    state.cuentas = kind;
    render();
  },
  "edit-expense": ({ id }) => openExpense({ id }),
  "split-activity": ({ id }) => openExpense({ fromActivity: id }),
  "share-ledger": () => shareText(ledgerText(), "Cuentas del viaje"),
  "share-day": ({ day }) => shareText(dayPlanText(day), "Plan del día"),
  "toggle-pack": async ({ id }) => {
    const item = state.checklist.find((i) => i.id === id);
    if (!item || !requireName()) return;
    navigator.vibrate?.(10);
    await ctx.store.saveChecklistItem({ id, done: !item.done, done_by_name: item.done ? null : getName() });
    await refresh();
  },
  "delete-pack": async ({ id }) => {
    await ctx.store.deleteChecklistItem(id);
    await refresh();
  },
  "add-pack": async ({ text }) => {
    if (!requireName()) return;
    await addPackItems([text]);
  },
  "add-typical-pack": async () => {
    if (!requireName()) return;
    await addPackItems(TYPICAL_ITEMS);
  },
};

let packBusy = false; // un segundo toque mientras se guarda no debe repetir los elementos
Object.assign(actions, trainActions, commentActions, ideasActions, colaActions);
Object.assign(actions, encuentroActions, categoryActions, ubicarActions, reaccionesActions, valoracionesActions);

async function addPackItems(texts, assigned_to = null) {
  if (packBusy) return 0;
  packBusy = true;
  try {
    return await addPackItemsNow(texts, assigned_to);
  } finally {
    packBusy = false;
  }
}

async function addPackItemsNow(texts, assigned_to) {
  const have = new Set(state.checklist.map((i) => i.text.trim().toLowerCase()));
  const fresh = [...new Set(texts.map((t) => t.trim()).filter(Boolean))].filter((t) => !have.has(t.toLowerCase()));
  try {
    for (const text of fresh) await ctx.store.saveChecklistItem({ text, assigned_to, done: false });
  } catch (err) {
    throw schemaHint(err);
  }
  await refresh();
  return fresh.length;
}

// En el móvil se abre la hoja de compartir; en el ordenador (donde esa hoja suele ser poco útil) se copia el texto.
async function shareText(text, title) {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title, text });
      return;
    } catch (err) {
      if (err.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast("Copiado: ya puedes pegarlo en el chat del grupo");
  } catch {
    toast("No se pudo copiar el texto.");
  }
}

const onAction = guarded(async (event) => {
  if (event.target.closest("a[href]")) return; // los enlaces (cómo llegar, abrir) siguen su curso
  const element = event.target.closest("[data-action]");
  if (!element) return;
  const name = element.dataset.action;
  await (actions[name] ?? gameAction(name))?.({ ...element.dataset });
});
main.addEventListener("click", onAction);
$("#banner").addEventListener("click", onAction);
$(".map-ui").addEventListener("click", onAction);
$(".map-ui").addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches(".stop-card")) {
    event.preventDefault();
    event.target.click();
  }
});

main.addEventListener(
  "submit",
  guarded(async (event) => {
    if ((await gameEvent("onSubmit", event)) || (await trainEvent("onSubmit", event))) return;
    const loginForm = event.target.closest(".login-form");
    if (loginForm) {
      event.preventDefault();
      const button = loginForm.querySelector("button[type=submit]");
      button.disabled = true;
      try {
        if (loginForm.dataset.form === "login") {
          const name = loginForm.elements.name.value.trim();
          const email = loginForm.elements.email.value.trim().toLowerCase();
          if (!name || !email) return;
          setName(name);
          try {
            localStorage.setItem(EMAIL_KEY, email);
          } catch {
            /* sin almacenamiento: se escribirá de nuevo */
          }
          try {
            await ctx.store.signIn(email);
          } catch (err) {
            throw authHint(err);
          }
          state.loginEmail = email;
          state.loginStep = "code";
          toast("Enlace enviado. Revisa tu correo.", 6000);
          render();
        } else {
          try {
            await ctx.store.verifyCode(state.loginEmail || rememberedEmail(), loginForm.elements.code.value);
          } catch {
            throw new Error("El código no es correcto o ya caducó. Revisa el último correo o pide uno nuevo.");
          }
          state.loginStep = null;
          delete state.drafts.login_code;
          toast("¡Listo! Ya has entrado y no hará falta repetirlo.", 4000);
        }
      } finally {
        button.disabled = false;
      }
      return;
    }
    const packForm = event.target.closest(".pack-form");
    if (packForm) {
      event.preventDefault();
      if (!requireName()) return;
      const text = packForm.text.value.trim();
      if (!text) return;
      delete state.drafts.pack;
      delete state.drafts.packWho;
      const who = packForm.assigned_to.value ? canonical(packForm.assigned_to.value) : null;
      await addPackItems([text], who);
      return;
    }
    const form = event.target.closest(".comment-form");
    if (!form) return;
    event.preventDefault();
    if (!requireName()) return;
    await submitComment(form);
  }),
);
// La persona elegida en "quién lo lleva" también se conserva si la página se repinta (p. ej. por un cambio ajeno).
main.addEventListener("change", (event) => {
  gameEvent("onChange", event);
  trainEvent("onChange", event);
  if (event.target.closest(".pack-form") && event.target.name === "assigned_to") state.drafts.packWho = event.target.value;
});
main.addEventListener("input", (event) => {
  gameEvent("onInput", event);
  trainEvent("onInput", event);
  if (event.target.id === "plan-search") {
    state.filter.q = event.target.value;
    applyPlanFilter();
    return;
  }
  if (event.target.closest(".login-form")) state.drafts[`login_${event.target.name}`] = event.target.value;
  if (event.target.closest(".pack-form") && event.target.name === "text") state.drafts.pack = event.target.value;
  const form = event.target.closest(".comment-form");
  if (form) state.drafts[form.dataset.key] = event.target.value;
});
// Menús «⋯» (views.js): se cierran al tocar fuera o una opción, y solo hay uno abierto a la vez.
document.addEventListener("click", (event) => {
  const inside = event.target.closest(".menu");
  const onOption = inside && event.target.closest(".menu-list > *");
  for (const m of document.querySelectorAll(".menu[open]")) if (m !== inside || onOption) m.open = false;
});

// Al abrir un menú se desplaza lo justo para que no quede tapado por la barra de pestañas.
document.addEventListener("toggle", (event) => event.target.matches?.(".menu[open]") && event.target.querySelector(".menu-list")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), true);

// "toggle" no burbujea, por eso se escucha en la fase de captura.
main.addEventListener(
  "toggle",
  (event) => {
    const id = event.target.dataset?.id;
    if (!id) return;
    if (event.target.open) state.open.add(id);
    else state.open.delete(id);
  },
  true,
);

// pestañas
const TABS = { map: ["map", "Mapa"], plan: ["calendar", "Plan"], chat: ["conversation", "Chat"], photos: ["images", "Fotos"], more: ["grid", "Más"] };
for (const tab of $$("#tabbar .tab")) {
  const [ico, label] = TABS[tab.dataset.view];
  const graphic = tab.dataset.view === "chat" ? `<span class="tab-chat-icon">${icon(ico, 26)}</span>` : icon(ico, 22);
  tab.innerHTML = `${graphic}<span class="tab-label">${label}</span>`;
  tab.addEventListener("click", () => setView(tab.dataset.view));
}
initChat();
initDoubleTap(); // ❤️ con doble toque en cualquier foto
initUpdates(); // aviso de «versión nueva» (compara version.json)
$("#data-btn").innerHTML = icon("more", 22);
$(".people-ico").innerHTML = icon("users", 17);
$("#fab-fit").innerHTML = icon("fit", 22);
$("#fab-locate").innerHTML = icon("locate", 22);
$("#fab-layers").innerHTML = icon("layers", 22);
$("#fab-discover").innerHTML = `${icon("compass", 20)}<span>Descubrir cerca</span>`;

// controles del mapa
// El visor de fotos tiene sus propios comentarios (con las mismas acciones, envío y borradores que los de la página).
const lightboxEl = $("#lightbox");
lightboxEl.addEventListener("click", onAction);
lightboxEl.addEventListener(
  "submit",
  guarded(async (event) => {
    const form = event.target.closest(".comment-form");
    if (!form) return;
    event.preventDefault();
    if (!requireName()) return;
    await submitComment(form);
  }),
);
lightboxEl.addEventListener("input", (event) => {
  const form = event.target.closest(".comment-form");
  if (form) state.drafts[form.dataset.key] = event.target.value;
});
lightboxEl.addEventListener("toggle", (event) => (event.target.open ? state.open.add(event.target.dataset?.id) : state.open.delete(event.target.dataset?.id)), true);

$("#fab-play").addEventListener("click", guarded(togglePlay));
$("#fab-fit").addEventListener("click", () => selectDay(null));
$("#fab-discover").addEventListener("click", () => openDiscover());
$("#fab-locate").addEventListener("click", () => {
  if (ctx.map.isLocating()) {
    ctx.map.stopLocate();
    toast("Ubicación desactivada", 2500);
  } else {
    ctx.map.locate({
      onPosition: (pos) => (state.me = pos),
      onError: (err) => {
        toast(err.message);
        syncMapControls();
      },
    });
  }
  syncMapControls();
});
$("#fab-layers").addEventListener("click", () => {
  const panel = $("#layers-panel");
  panel.hidden = !panel.hidden;
  $("#fab-layers").setAttribute("aria-expanded", String(!panel.hidden));
  $("#fab-layers").classList.toggle("is-on", !panel.hidden);
});
$("#layers-panel").addEventListener("change", (event) => {
  const layer = event.target.dataset.layer;
  if (!layer) return;
  state.layers[layer] = event.target.checked;
  persist("viaje.capas", state.layers);
  pushMapData();
});
$("#layers-panel").addEventListener("click", (event) => {
  if (event.target.closest(".panel-act")) $("#fab-layers").click(); // tras elegir una acción, el panel se cierra para ver el mapa
  const road = event.target.closest("[data-road]")?.dataset.road;
  if (road == null) return;
  state.roadMode = road === "true";
  persist("viaje.rutaCarretera", state.roadMode);
  render();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !$("#layers-panel").hidden) $("#fab-layers").click();
});

// subida de fotos (desde el selector o desde "Compartir" en la galería del móvil)
// «Reto del día»: se hace la foto con la cámara y se sube con el reto como pie de foto.
async function cameraChallenge(text) {
  if (!requireName()) return;
  const files = await pickFiles({ camera: true });
  if (files.length) await uploadFiles(files, { caption: `Reto: ${text}` });
}

// Ubicación de las fotos (fotoloc.js): la del GPS de la propia foto si la trae y, si no, la del dispositivo al elegirla o hacerla
// (si la persona no lo apagó en Ajustes). Un aviso más claro cuando ninguna ha quedado situada.
const prepareOptions = () => ({ onConvert: () => toast("Convirtiendo la foto a JPEG…", 60000) });

function noLocationToast() {
  toast(
    photoLocationEnabled()
      ? "Subidas, pero sin ubicación: no se pudo saber dónde estás (revisa el permiso de ubicación del navegador). Puedes colocarlas a mano: abre la foto y elige el punto en el mapa."
      : "Subidas, pero ninguna trae ubicación. Puedes colocarlas a mano (abre la foto y elige el punto en el mapa) o activar «Poner mi ubicación a las fotos» en Ajustes.",
    11000,
  );
}

// Con Supabase, cada foto se prepara, se guarda PRIMERO en el móvil (cola.js: se ve ya en la galería como «En cola») y se sube desde
// ahí: sin señal se queda guardada y sube sola al volver la red, sin duplicados. `afterSaved` se llama cuando todo está a salvo.
async function uploadFiles(files, { caption = null, afterSaved = null, takenAt = null, toChat = false } = {}) {
  if (!colaUsable()) {
    await uploadFilesDirect(files, { caption }); // modo demo o navegador sin IndexedDB: subida directa, como siempre
    afterSaved?.();
    return;
  }
  const endBatch = colaBeginBatch();
  const share = chatBatch(caption ?? "", { always: toChat });
  try {
    const saved = [];
    const failed = [];
    let full = null;
    const locator = batchLocator();
    for (const [i, file] of files.entries()) {
      toast(navigator.onLine === false ? `Guardando foto ${i + 1} de ${files.length}…` : `Subiendo foto ${i + 1} de ${files.length}…`, 60000);
      try {
        const prepared = await prepareImage(file, prepareOptions());
        if (takenAt) prepared.taken_at ??= takenAt;
        prepared.locSource = await locator.fill(prepared); // GPS de la foto, o dónde estás ahora (capturado ya, no al subir)
        const { id } = await colaEnqueue(prepared, { caption });
        saved.push(id);
        share.add(id);
        colaKick(); // sube mientras se prepara la siguiente
      } catch (err) {
        if (err instanceof ColaError) {
          full = err;
          break;
        }
        console.error(err);
        failed.push(err.message || file.name);
      }
    }
    if (!full) afterSaved?.();
    const result = await colaSettle(saved);
    share.done(); // las que sigan en cola se publican cuando terminen de subir
    const problems = [...failed, ...result.failed];
    const blocked = colaBlocked();
    const one = result.queued === 1;
    const queuedHere = one ? "La foto está guardada" : `Las ${result.queued} fotos están guardadas`;
    const uploadedHere = result.uploaded ? `${result.uploaded === 1 ? "1 ya subida" : `${result.uploaded} ya subidas`}. ` : "";
    if (full) toast(`${full.message}${saved.length ? ` Se guardaron ${saved.length} de ${files.length}.` : ""}`, 10000);
    else if (problems.length) {
      toast(`${problems.length} de ${files.length} sin subir: ${problems[0]}${result.uploaded ? ` Se subieron ${result.uploaded}.` : ""}${result.queued ? ` ${result.queued} siguen en cola.` : ""}`, 9000);
    } else if (result.queued) {
      if (blocked === "auth") toast(`${uploadedHere}${queuedHere} en el móvil y ${one ? "se subirá" : "se subirán"} cuando vuelvas a entrar.`, 9000);
      else if (blocked === "name") toast(`${uploadedHere}${queuedHere} en el móvil. Pon tu nombre en el perfil y ${one ? "se subirá" : "se subirán"}.`, 9000);
      else if (navigator.onLine === false) toast(`${uploadedHere}📥 Sin conexión: ${queuedHere.toLowerCase()} en el móvil y ${one ? "se subirá sola" : "se subirán solas"} cuando vuelva la señal.`, 9000);
      else toast(`${uploadedHere}${queuedHere} en el móvil: no se pudo subir ahora${result.reason ? ` (${result.reason.toLowerCase()})` : ""} y ${one ? "se reintentará sola" : "se reintentarán solas"}.`, 9000);
    } else uploadedToast(result.uploaded, result.located);
  } finally {
    endBatch();
  }
}

function uploadedToast(uploaded, located) {
  if (located === uploaded) toast(uploaded === 1 ? "Foto subida, con su ubicación" : `${uploaded} fotos subidas, todas con ubicación`);
  else if (located === 0) noLocationToast();
  else toast(`${uploaded} fotos subidas, ${located} con ubicación. Las demás se pueden colocar a mano desde el visor.`, 8000);
}

// Subida directa (sin cola), para el modo demo y los navegadores sin IndexedDB.
async function uploadFilesDirect(files, { caption = null } = {}) {
  const failed = [];
  let uploaded = 0;
  let located = 0;
  const locator = batchLocator();
  const share = chatBatch(caption ?? "");
  for (const [i, file] of files.entries()) {
    toast(`Subiendo foto ${i + 1} de ${files.length}…`, 60000);
    try {
      const prepared = await prepareImage(file, prepareOptions());
      await locator.fill(prepared);
      try {
        const id = await ctx.store.addPhoto(prepared);
        share.add(id);
        if (caption) await ctx.store.updatePhoto(id, { caption }).catch(() => {}); // el pie de foto es un extra: si falla, la foto queda igual
      } catch (err) {
        throw schemaHint(err);
      }
      uploaded++;
      if (hasCoords(prepared)) located++;
      await refresh();
    } catch (err) {
      console.error(err);
      failed.push(err.message || file.name);
    }
  }
  share.done();
  if (failed.length) toast(`${failed.length} de ${files.length} sin subir: ${failed[0]}`, 8000);
  else if (located === uploaded) toast(uploaded === 1 ? "Foto subida, con su ubicación" : `${uploaded} fotos subidas, todas con ubicación`);
  else if (located === 0) noLocationToast();
  else toast(`${uploaded} fotos subidas, ${located} con ubicación. Las demás se pueden colocar a mano desde el visor.`, 8000);
}

$("#photo-input").accept = PHOTO_ACCEPT; // en iPhone solo image/*: iOS convierte él mismo las HEIC a JPEG
$("#photo-input").addEventListener(
  "change",
  guarded(async (event) => {
    const input = event.target;
    const files = [...input.files];
    input.value = "";
    await uploadFiles(files);
  }),
);

// Fotos recibidas con "Compartir" desde la galería (Android, app instalada): las guardó el service worker en la caché
// `viaje-compartido`. Con la cola, la caché solo se vacía cuando las fotos ya están a salvo en la cola del móvil (si la app se
// cerrara a medias, se leerían de nuevo en vez de perderse).
async function receiveSharedPhotos() {
  if (!new URLSearchParams(location.search).has("compartido")) return;
  history.replaceState(null, "", `${location.pathname}#fotos`);
  const cache = await caches.open("viaje-compartido");
  const requests = await cache.keys();
  const files = await Promise.all(
    requests.map(async (request) => {
      const response = await cache.match(request);
      const blob = await response.blob();
      return new File([blob], decodeURIComponent(response.headers.get("X-Nombre") || "foto.jpg"), { type: blob.type });
    }),
  );
  const clear = async () => {
    for (const request of requests) await cache.delete(request);
  };
  if (!files.length) return;
  setView("photos");
  if (colaUsable()) {
    // Sin sesión o sin nombre también se guardan: se suben solas cuando la persona entre (la cola las conserva).
    toast(`Recibidas ${files.length} ${files.length === 1 ? "foto" : "fotos"} desde la galería`, 2500);
    await uploadFiles(files, { afterSaved: clear });
    return;
  }
  await clear();
  if (ctx.store.mode === "supabase" && !ctx.store.user) return toast("Inicia sesión y vuelve a compartir las fotos.", 8000);
  if (!getName()) return toast("Pon tu nombre en el perfil y vuelve a compartir las fotos.", 8000);
  toast(`Recibidas ${files.length} ${files.length === 1 ? "foto" : "fotos"} desde la galería`, 2500);
  await uploadFiles(files);
}

// Un reel o short compartido desde Instagram, YouTube o TikTok: queda escrito en el chat para enviarlo.
function receiveSharedVideo() {
  const text = new URLSearchParams(location.search).get("video");
  if (!text) return;
  history.replaceState(null, "", `${location.pathname}#chat`);
  setView("chat");
  composeChat(text);
}

// Un sitio compartido desde otra app (p. ej. Google Maps → Compartir → Viaje): se propone como actividad nueva.
async function receiveSharedPlace() {
  const text = new URLSearchParams(location.search).get("lugar");
  if (!text) return;
  history.replaceState(null, "", `${location.pathname}#plan`);
  if (ctx.store.mode === "supabase" && !ctx.store.user) return toast("Inicia sesión y vuelve a compartir el lugar.", 8000);
  // Sin nombre en el perfil no se puede crear nada: se guarda el lugar y se retoma al poner el nombre.
  if (!getName()) {
    state.pendingShared = text;
    toast("Pon tu nombre para añadir el lugar compartido.", 8000);
    return openProfile();
  }
  openSharedPlace(text);
}

function openSharedPlace(text) {
  const place = parseSharedPlace(text);
  setView("plan");
  openActivity({ day: state.day || undefined, ...place, searchQuery: place.query });
}

function resumeSharedPlace() {
  const text = state.pendingShared;
  if (!text || !getName()) return;
  state.pendingShared = null;
  openSharedPlace(text);
}

// ---------- ubicación en vivo ----------

function syncSharingUi() {
  $("#live-chip").hidden = !state.sharing;
  $("#live-switch").checked = state.sharing;
  $("#live-toggle").checked = state.sharing;
}

async function setSharing(on) {
  if (on === state.sharing) return syncSharingUi();
  try {
    if (on) {
      if (ctx.store.mode !== "supabase") toast("Compartir la ubicación necesita conectar Supabase (ver docs/DESPLIEGUE.md).");
      else if (requireName() && confirm("Los demás viajeros verán tu posición en el mapa mientras tengas la app abierta con esto activado. ¿Compartir mi ubicación?")) {
        startSharing({
          onError: (err) => toast(err.message), // p. ej. no se pudo enviar una posición: se sigue intentando
          onFatal: (err) => {
            toast(err.message);
            setSharing(false);
          },
        });
        state.sharing = true;
        toast("Compartiendo tu ubicación con los viajeros");
      }
    } else {
      state.sharing = false;
      await stopSharing();
      toast("Has dejado de compartir tu ubicación", 3000);
    }
  } catch (err) {
    state.sharing = false;
    toast(err.message || "No se pudo cambiar la ubicación en vivo");
  }
  syncSharingUi();
  refreshPeople();
}

$("#live-switch").addEventListener("change", (event) => setSharing(event.target.checked));
$("#live-toggle").addEventListener("change", (event) => setSharing(event.target.checked));
$("#live-chip").addEventListener("click", () => confirm("¿Dejar de compartir tu ubicación con los viajeros?") && setSharing(false));
// Las etiquetas "hace 3 min" de los viajeros se renuevan cada medio minuto.
setInterval(() => {
  if (state.view === "map" && ctx.map?.ready() && friendsNow().length) pushMapData();
}, 30_000);

let pdfBusy = false;
async function exportPdf(options) {
  if (pdfBusy) return toast("Ya se está preparando el PDF…");
  pdfBusy = true;
  try {
    await loadGames().catch(() => {}); // sin ellos el álbum sale igual, sin la parte de juegos
    await (await import("./pdf.js")).exportAlbumPdf(options);
  } finally {
    pdfBusy = false;
  }
}

onSettingChange((key) => {
  if (key === "theme") ctx.map?.setTheme(theme());
  if (key === "offlinePhotos" && ctx.store?.mode === "supabase" && state.member) keepPhotosOffline();
  if (ctx.store) render();
});

// Con el teclado del móvil abierto se esconde la barra de pestañas flotante (en CSS), para que no tape el campo.
const isTextField = (el) => Boolean(el?.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]), textarea, select") && !el.closest("dialog"));
document.addEventListener("focusin", (event) => document.body.classList.toggle("typing", isTextField(event.target)));
document.addEventListener("focusout", () => setTimeout(() => document.body.classList.toggle("typing", isTextField(document.activeElement)), 60));

// ---------- arranque ----------

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && ctx.store) scheduleRefresh();
});
// Enlaces como «…/#fotos» (accesos directos de la app instalada, marcadores) cambian de vista.
window.addEventListener("hashchange", () => {
  const hash = location.hash;
  const view = viewOfHash(hash);
  if (ctx.store && /^#(?:chat\?(?:m|compose)=|plan\?a=)/.test(hash)) return goTo(hash);
  if (view && ctx.store) setView(view, planTabOfHash(location.hash));
});
darkQuery.addEventListener("change", () => ctx.map?.setTheme(theme()));
initDialogs();
initExpenseDialog();
initDiscover();
initAccess();
initPeople();
initAvisos();
initPhotoCache();
initEncuentro({ chips: () => state.view === "map" && ctx.map?.ready() && ($("#map-chips").innerHTML = renderChips()) });

try {
  // Foto hecha con la cámara del chat sin señal: va a la cola y se publica en el chat al subir.
  const uploadShot = ({ file, caption, taken_at }) => uploadFiles([file], { caption, takenAt: taken_at, toChat: true });
  ctx.actions = { uploadShot, go: setView, openActivity, showTripPhotos: showPhoto, openDiscover, cameraChallenge, refresh, render, pickOnMap, focusPhotoOnMap, exportPdf, resumeSharedPlace, setSharing, focusPerson,
    alert: showAlert, ackChat, openChatMessage, postChatSocial, openChatPlan, openChatGame, ...iaApi,
    showCodeStep: (email) => { state.loginEmail = email; state.loginStep = "code"; render(); } };
  ctx.store = await createStore(scheduleRefresh, schedulePeople);
  if (ctx.store.mode === "supabase") await initCola(); // fotos guardadas en el móvil esperando señal (cola.js)
  ctx.map = createMap({
    container: $("#map"),
    onStop: selectStop,
    onPhoto: showPhoto,
    onLongPress: ({ lat, lng }) => {
      navigator.vibrate?.(15);
      openActivity({ day: state.day || undefined, lat, lng });
    },
  });
  onRoutesChange(render);
  // Avisa a la red de seguridad de index.html de que esta versión de los archivos ha arrancado bien.
  document.documentElement.dataset.appReady = "1";
  try {
    sessionStorage.removeItem("viaje.recargaSinCache");
  } catch {
    /* sin sessionStorage */
  }
  window.addEventListener("online", scheduleRefresh);
  showSavedCopy();
  await refresh();
  colaStart();
  await receiveSharedPhotos().catch((err) => console.warn("Fotos compartidas:", err.message || err));
  receiveSharedVideo();
  await receiveSharedPlace().catch((err) => console.warn("Lugar compartido:", err.message || err));
} catch (err) {
  console.error(err);
  $("#session-btn").hidden = true;
  main.hidden = false;
  main.innerHTML = gate("No se pudo arrancar", `${esc(err.message || String(err))}<br><br>Si la web se acaba de actualizar, recárgala sin caché (Ctrl/Cmd + Mayús + R).`);
}

// Instalación y uso sin conexión: solo en HTTPS (en local se evita para no cachear versiones viejas).
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Sin service worker:", err.message));
}
