// Diálogos: actividad (con búsqueda de lugar y ubicación), perfil, visor de fotos y panel de datos.
import { memories } from "./memorias.js";
import { bindPhoto, keepPhotosOffline, offlinePhotoStatus, onPhotosKept } from "./fotos-cache.js";
import { config } from "./config.js";
import { state, ctx } from "./state.js";
import { icon } from "./icons.js";
import { $, $$, esc, hasCoords, CATEGORIES, guarded, toast, hideToast, schemaHint, authHint, fmtStamp, fmtStampWallClock } from "./util.js";
import { getName, setName } from "./store.js";
import { defaultDay, photoTime, photosNewestFirst } from "./trip.js";
import { currentPosition, nearest, reversePlace, searchPlaces } from "./geo.js";
import { EXPORTERS } from "./export.js";
import { settings, setSetting } from "./settings.js";
import { threadHtml, commentsOf, cancelRecordings, withReplies, attachmentsOf, removeAttachments } from "./comments.js";
import { resetActivityDraft, uploadActivityDraft, hasDraft, initAttach } from "./attach.js";
import { reactionBarHtml, likeOnce } from "./reacciones.js";
import { ratingBoxHtml } from "./valoraciones.js";
import { iaSettingsOpen } from "./ia.js";

const activityDialog = $("#activity-dialog");
const activityForm = $("#activity-form");
const profileDialog = $("#profile-dialog");
const profileForm = $("#profile-form");
const lightbox = $("#lightbox");
const dataDialog = $("#data-dialog");
const settingsDialog = $("#settings-dialog");
const pdfDialog = $("#pdf-dialog");
const pdfForm = $("#pdf-form");

// ---------- perfil ----------

export function openProfile() {
  const needsEmail = ctx.store.mode === "supabase" && !ctx.store.user;
  const signedIn = ctx.store.mode === "supabase" && ctx.store.user;
  profileForm.elements.name.value = getName();
  profileForm.elements.email.required = needsEmail;
  $("#email-field").hidden = !needsEmail;
  $("#signout-btn").hidden = !signedIn;
  $("#profile-title").textContent = needsEmail ? "Entrar" : "Tu perfil";
  $("#profile-hint").textContent = needsEmail
    ? "Te enviaremos un enlace al correo; ábrelo en este mismo dispositivo."
    : signedIn
      ? `Has entrado como ${ctx.store.user.email}. Al cerrar sesión se borran de este dispositivo los mensajes guardados, borradores y envíos pendientes del chat.`
      : "Tu nombre aparece junto a lo que añades y comentas.";
  $("#profile-submit").textContent = needsEmail ? "Enviar enlace" : "Guardar";
  profileDialog.showModal();
}

export function requireName() {
  if (getName()) return true;
  toast("Primero dinos tu nombre.");
  openProfile();
  return false;
}

// ---------- actividad ----------

let searchResults = [];

function setLocation(lat, lng) {
  const has = Number.isFinite(lat) && Number.isFinite(lng);
  activityForm.elements.lat.value = has ? lat : "";
  activityForm.elements.lng.value = has ? lng : "";
  $("#loc-chip").hidden = !has;
  $("#loc-text").innerHTML = has ? `${icon("pin", 14)} ${lat.toFixed(4)}, ${lng.toFixed(4)}` : "";
}

const numberOrNull = (value) => (value === "" || value == null ? null : Number(value));

function readDraft() {
  const f = new FormData(activityForm);
  return Object.fromEntries(["title", "day", "start_time", "category", "cost", "place", "notes", "lat", "lng", "rating"].map((k) => [k, f.get(k) ?? ""]));
}

function fillForm(v) {
  const e = activityForm.elements;
  e.title.value = v.title ?? "";
  e.day.value = v.day ?? "";
  e.start_time.value = v.start_time ? String(v.start_time).slice(0, 5) : "";
  e.category.value = v.category ?? "otro";
  e.cost.value = v.cost ?? "";
  e.place.value = v.place ?? "";
  e.notes.value = v.notes ?? "";
  setLocation(numberOrNull(v.lat), numberOrNull(v.lng));
  for (const radio of $$("[name=rating]", activityForm)) radio.checked = radio.value === String(v.rating ?? "");
  $("#geo-results").hidden = true;
}

// Rellena el nombre del lugar a partir de las coordenadas, sin pisar lo que haya escrito la persona.
async function suggestPlaceName(lat, lng) {
  try {
    const found = await reversePlace(lat, lng);
    if (found && !activityForm.elements.place.value) activityForm.elements.place.value = found.name;
  } catch {
    /* el nombre es opcional */
  }
}

export function openActivity({ id, day, start_time, category, lat, lng, title, place, notes, searchQuery, fromChat=false } = {}) {
  if (!requireName()) return;
  const a = state.activities.find((x) => x.id === id);
  state.editingId = a?.id ?? null;
  $("#activity-title").textContent = a ? "Editar actividad" : "Nueva actividad";
  activityForm.reset();
  activityForm.dataset.chat = String(fromChat);
  fillForm({ ...(a ?? {}), start_time: a?.start_time ?? start_time, day: a?.day ?? day ?? defaultDay(), category: a?.category ?? category ?? "otro", lat: a?.lat ?? lat, lng: a?.lng ?? lng, title: a?.title ?? title, place: a?.place ?? place, notes: a?.notes ?? notes });
  resetActivityDraft(a?.id ?? null);
  activityDialog.showModal();
  if (!a && Number.isFinite(lat) && !place) suggestPlaceName(lat, lng);
  if (!a && searchQuery && !Number.isFinite(lat)) guarded(() => runSearch(searchQuery))(); // lugar compartido sin coordenadas: se busca por el nombre
}

// Sesga la búsqueda hacia donde ya hay lugares (o hacia la vista inicial del mapa).
function searchBias() {
  const located = state.activities.filter(hasCoords);
  if (!located.length) return { lng: config.map.center[0], lat: config.map.center[1] };
  return { lat: located.reduce((s, a) => s + a.lat, 0) / located.length, lng: located.reduce((s, a) => s + a.lng, 0) / located.length };
}

async function runSearch(override) {
  const query = (typeof override === "string" ? override : activityForm.elements.place.value).trim();
  if (query.length < 3) return toast("Escribe al menos 3 letras del lugar.");
  const button = $("#geo-search");
  button.disabled = true;
  const list = $("#geo-results");
  try {
    searchResults = await searchPlaces(query, searchBias());
    list.innerHTML = searchResults.length
      ? searchResults.map((r, i) => `<li><button type="button" data-i="${i}"><strong>${esc(r.name)}</strong><span>${esc(r.detail)}</span></button></li>`).join("")
      : `<li class="none">Sin resultados. Prueba con otro nombre o elige el punto en el mapa.</li>`;
    list.hidden = false;
  } finally {
    button.disabled = false;
  }
}

let savingActivity = false;

function bindActivityDialog() {
  initAttach();
  const e = activityForm.elements;
  e.category.innerHTML = Object.entries(CATEGORIES)
    .map(([value, c]) => `<option value="${value}">${c.emoji} ${c.label}</option>`)
    .join("");

  $("#geo-search").addEventListener("click", guarded(runSearch));
  e.place.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    guarded(runSearch)();
  });
  $("#geo-results").addEventListener("click", (event) => {
    const result = searchResults[event.target.closest("button")?.dataset.i];
    if (!result) return;
    e.place.value = result.name;
    if (!e.title.value.trim()) e.title.value = result.name;
    setLocation(result.lat, result.lng);
    $("#geo-results").hidden = true;
  });

  $("#loc-clear").addEventListener("click", () => setLocation(null, null));
  $("#rating-clear").addEventListener("click", () => $$("[name=rating]", activityForm).forEach((r) => (r.checked = false)));
  $("#loc-here").addEventListener(
    "click",
    guarded(async () => {
      const pos = await currentPosition();
      setLocation(pos.lat, pos.lng);
      if (!e.place.value) suggestPlaceName(pos.lat, pos.lng);
    }),
  );
  $("#loc-pick").addEventListener(
    "click",
    guarded(async () => {
      const draft = readDraft();
      activityDialog.close();
      const spot = await ctx.actions.pickOnMap("Toca el mapa para elegir el lugar");
      fillForm({ ...draft, ...(spot ?? {}) });
      activityDialog.showModal();
      if (spot && !draft.place) suggestPlaceName(spot.lat, spot.lng);
    }),
  );

  activityDialog.addEventListener("close", () => cancelRecordings()); // cerrar el diálogo corta la grabación (y apaga el micrófono)

  activityForm.addEventListener(
    "submit",
    guarded(async (event) => {
      event.preventDefault();
      const f = new FormData(activityForm);
      const activity = {
        day: f.get("day"),
        start_time: f.get("start_time") || null,
        title: f.get("title").trim(),
        category: f.get("category"),
        place: f.get("place").trim() || null,
        lat: numberOrNull(f.get("lat")),
        lng: numberOrNull(f.get("lng")),
        cost: numberOrNull(f.get("cost")),
        rating: numberOrNull(f.get("rating")),
        notes: f.get("notes").trim() || null,
      };
      if (state.editingId) activity.id = state.editingId;
      if (savingActivity) return; // un doble toque no debe guardar dos veces
      savingActivity = true;
      try {
        let id;
        try {
          id = await ctx.store.saveActivity(activity);
        } catch (err) {
          throw schemaHint(err);
        }
        // Las fotos y los audios elegidos se suben ya a la actividad guardada.
        const { failed, reason } = hasDraft() ? await uploadActivityDraft(id) : { failed: 0, reason: "" };
        hideToast(); // quita el aviso «Subiendo foto…»
        activityDialog.close();
        await ctx.actions.refresh();
        if (activityForm.dataset.chat==="true" && !failed) toast("Plan guardado en el itinerario.",2400);
        if (failed) toast(`La actividad se guardó, pero ${failed === 1 ? "un adjunto no se pudo subir" : `${failed} adjuntos no se pudieron subir`}${reason ? ` (${reason})` : ""}. Ábrela para volver a intentarlo.`, 10000);
      } finally {
        savingActivity = false;
      }
    }),
  );
}

// ---------- visor de fotos ----------

// Comentarios de la foto (hilos con respuestas, fotos y audios). Se repintan con cada cambio sin quitar el foco al que escribe
// ni cortar un audio que suena.
function renderLightboxThread(id) {
  const box = $("#lightbox-thread");
  box.hidden = !state.attach;
  if (!state.attach) return;
  const key = `lb:${id}`;
  // Si suena un audio de ESTA foto no se repinta (se cortaría); si se cambió de foto, sí.
  if (box.querySelector("details")?.dataset.id === key && [...box.querySelectorAll("audio")].some((a) => !a.paused && !a.ended)) return;
  const field = document.activeElement;
  const keep = box.contains(field) && field.name === "body" ? { key: field.closest("form").dataset.key, from: field.selectionStart, to: field.selectionEnd } : null;
  box.innerHTML = `<details class="lb-comments" data-id="${key}" ${state.open.has(key) ? "open" : ""}><summary>${icon("chat", 16)} Comentarios <span class="count">${commentsOf("photo", id).length}</span></summary>${threadHtml("photo", id)}</details>`;
  if (keep) {
    const input = box.querySelector(`form[data-key="${CSS.escape(keep.key)}"] input[name=body]`);
    input?.focus();
    try {
      input?.setSelectionRange(keep.from, keep.to);
    } catch {
      /* sin selección */
    }
  }
}

const captionForm = $("#lb-caption-form");
let captionFor = null;

let tripIds=null;
function viewerPhotos() {
  if (!tripIds) return photosNewestFirst();
  const byId=new Map(photosNewestFirst().map((p)=>[p.id,p]));
  return tripIds.map((id)=>byId.get(id)).filter(Boolean);
}
export function showPhoto(id,ids) {
  if (Array.isArray(ids)) tripIds=ids;
  else if (!lightbox.open || !tripIds?.includes(id)) tripIds=null;
  const photos = viewerPhotos();
  const i = photos.findIndex((p) => p.id === id);
  if (i < 0) {
    if (lightbox.open) lightbox.close();
    return;
  }
  const photo = photos[i];
  if (state.lightboxId !== id) cancelRecordings(); // otra foto: no se sigue grabando para la anterior
  state.lightboxId = id;
  const own = photo.created_by === ctx.store.user?.id;
  const located = hasCoords(photo);

  const img = $("#lightbox-img");
  bindPhoto(img, photo, "full");
  img.alt = `Foto de ${photo.created_by_name || "un viajero"}`;

  // taken_at es la hora de reloj de la cámara (se guarda como UTC sin convertir); created_at es un instante real.
  const when = (photo.taken_at ? fmtStampWallClock : fmtStamp).format(new Date(photoTime(photo)));
  $("#lightbox-caption").textContent = `${photo.created_by_name || "Alguien"} · ${photo.taken_at ? "tomada el" : "subida el"} ${when}`;
  const near = located ? nearest(photo, state.activities.filter(hasCoords), 0.4) : null;
  $("#lightbox-where").innerHTML = located
    ? `${icon("pin", 14)} ${near ? `Cerca de «${esc(near.title)}»` : `${photo.lat.toFixed(4)}, ${photo.lng.toFixed(4)}`}`
    : "Sin ubicación";

  const note = $("#lightbox-note");
  note.hidden = !photo.caption;
  note.textContent = photo.caption ? `“${photo.caption}”` : "";
  $("#lb-caption-btn").hidden = !own;
  $("#lb-caption-btn").innerHTML = `${icon("edit", 15)} ${photo.caption ? "Editar pie" : "Añadir pie"}`;
  if (captionForm.hidden === false && captionFor !== id) captionForm.hidden = true; // al cambiar de foto se cierra el editor
  $("#lightbox-react").innerHTML = reactionBarHtml("photo", photo.id);
  $("#lightbox-rate").innerHTML = ratingBoxHtml(photo.id);
  renderLightboxThread(photo.id);
  $("#lb-prev").disabled = i === 0;
  $("#lb-next").disabled = i === photos.length - 1;
  bindPhoto($("#lb-open"), photo, "full");
  $("#lb-delete").hidden = !own;
  $("#lb-map").hidden = !located;
  $("#lb-here").hidden = !own || located;
  $("#lb-pick").hidden = !own;
  $("#lb-pick").innerHTML = `${icon("pin", 15)} ${located ? "Cambiar ubicación" : "Elegir en el mapa"}`;
  $("#lb-unplace").hidden = !own || !located;
  if (!lightbox.open) lightbox.showModal();
}

export function refreshLightbox() {
  if (lightbox.open) showPhoto(state.lightboxId);
}

function stepPhoto(delta) {
  const photos = viewerPhotos();
  const next = photos[photos.findIndex((p) => p.id === state.lightboxId) + delta];
  if (next) showPhoto(next.id);
}

function bindLightbox() {
  $("#lb-map").innerHTML = `${icon("map", 15)} Ver en el mapa`;
  $("#lb-here").innerHTML = `${icon("locate", 15)} Usar mi ubicación`;
  const selected = () => state.lightboxId;
  const place = async (spot) => {
    await ctx.store.updatePhoto(selected(), { lat: spot?.lat ?? null, lng: spot?.lng ?? null });
    await ctx.actions.refresh();
  };

  // Pie de foto (solo la persona que la subió).
  $("#lb-caption-btn").addEventListener("click", () => {
    const photo = state.photos.find((p) => p.id === selected());
    if (!photo) return;
    captionFor = photo.id;
    captionForm.elements.caption.value = photo.caption ?? "";
    captionForm.hidden = false;
    captionForm.elements.caption.focus();
  });
  $("#lb-caption-cancel").addEventListener("click", () => (captionForm.hidden = true));
  captionForm.addEventListener(
    "submit",
    guarded(async (event) => {
      event.preventDefault();
      const caption = captionForm.elements.caption.value.trim() || null;
      try {
        await ctx.store.updatePhoto(captionFor, { caption });
      } catch (err) {
        throw schemaHint(err);
      }
      captionForm.hidden = true;
      await ctx.actions.refresh();
    }),
  );
  captionForm.addEventListener("keydown", (event) => event.stopPropagation()); // las flechas mueven el cursor, no la foto

  // Deslizar con el dedo para pasar de foto.
  let touch = null;
  const stage = $(".lightbox-stage");
  stage.addEventListener("touchstart", (event) => (touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null), { passive: true });
  stage.addEventListener("touchend", (event) => {
    if (!touch) return;
    const dx = event.changedTouches[0].clientX - touch.x;
    const dy = event.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) stepPhoto(dx < 0 ? 1 : -1);
  });

  // Doble toque en la foto: ❤️ (con un corazón que salta). No quita la reacción si ya estaba.
  stage.addEventListener("dblclick", () => {
    if (!state.lightboxId) return;
    likeOnce("photo", state.lightboxId);
    const heart = Object.assign(document.createElement("span"), { className: "heart-pop", textContent: "❤️" });
    heart.setAttribute("aria-hidden", "true");
    stage.append(heart);
    setTimeout(() => heart.remove(), 800);
    navigator.vibrate?.(10);
  });
  $("#lb-prev").addEventListener("click", () => stepPhoto(-1));
  $("#lb-next").addEventListener("click", () => stepPhoto(1));
  lightbox.addEventListener("keydown", (event) => {
    if (event.target.closest?.("input, textarea, [contenteditable]")) return; // las flechas mueven el cursor, no la foto
    if (event.key === "ArrowLeft") stepPhoto(-1);
    else if (event.key === "ArrowRight") stepPhoto(1);
  });
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) lightbox.close();
  });
  // Al cerrar el visor se para el audio que sonara y se cancela la grabación (si no, seguiría con el visor ya oculto).
  lightbox.addEventListener("close", () => {
    tripIds=null;
    cancelRecordings();
    for (const audio of lightbox.querySelectorAll("audio")) audio.pause();
  });

  $("#lb-map").addEventListener("click", () => {
    const id = selected();
    lightbox.close();
    ctx.actions.focusPhotoOnMap(id);
  });
  $("#lb-here").addEventListener("click", guarded(async () => place(await currentPosition())));
  $("#lb-pick").addEventListener(
    "click",
    guarded(async () => {
      const id = selected();
      lightbox.close();
      const spot = await ctx.actions.pickOnMap("Toca el mapa para colocar la foto");
      if (spot) await place(spot);
      showPhoto(id);
    }),
  );
  $("#lb-unplace").addEventListener(
    "click",
    guarded(async () => {
      if (confirm("¿Quitar la ubicación de esta foto?")) await place(null);
    }),
  );
  $("#lb-delete").addEventListener(
    "click",
    guarded(async () => {
      const photo = state.photos.find((p) => p.id === selected());
      if (!photo || !confirm("¿Borrar esta foto? No se puede deshacer.")) return;
      // Sus comentarios se borran con ella; los audios y fotos que llevaban se apuntan para quitarlos después.
      const attachments = attachmentsOf(withReplies(commentsOf("photo", photo.id)));
      await ctx.store.deletePhoto(photo);
      lightbox.close();
      await removeAttachments(attachments);
      await ctx.actions.refresh();
    }),
  );
}

// ---------- ajustes y opciones del PDF ----------

function syncSettings() {
  for (const group of $$("[data-setting]")) {
    for (const button of $$("button", group)) button.setAttribute("aria-pressed", String(String(settings[group.dataset.setting]) === button.dataset.value));
  }
}

export function openSettings() {
  syncSettings();
  $("#home-view").value = settings.home;
  $("#live-section").hidden = ctx.store?.mode !== "supabase";
  $("#live-toggle").checked = Boolean(state.sharing);
  $("#photo-loc-toggle").checked = settings.locatePhotos !== false;
  $("#photo-chat-toggle").checked = settings.photosToChat !== false;
  $("#celebrations-toggle").checked = settings.celebrations !== false;
  settingsDialog.showModal();
  iaSettingsOpen(); // tarjeta «IA»: estado de la función, pasos y gasto de hoy
}

export function openPdfOptions() {
  for (const name of ["pdfMaps", "pdfComments", "pdfWiki", "pdfAppendix"]) pdfForm.elements[name].checked = settings[name];
  pdfForm.elements.pdfMemories.closest("label").hidden = !memories().length;
  pdfForm.elements.pdfMemories.checked = false; // consentimiento en cada exportación
  pdfForm.elements.pdfQuality.value = settings.pdfQuality;
  const canShareFiles = typeof navigator.canShare === "function" && navigator.canShare({ files: [new File(["x"], "album.pdf", { type: "application/pdf" })] });
  $("#pdf-share").hidden = !canShareFiles;
  pdfDialog.showModal();
}

function bindSettings() {
  $("#settings-btn").innerHTML = `<span class="list-ico">${icon("layers", 20)}</span><span class="list-text"><strong>Ajustes</strong><small>Pantalla de inicio, tema, unidades y ubicación en vivo</small></span>`;
  $("#settings-btn").addEventListener("click", () => {
    dataDialog.close();
    openSettings();
  });
  settingsDialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-setting] button");
    if (!button) return;
    setSetting(button.closest("[data-setting]").dataset.setting, button.dataset.value);
    syncSettings();
  });
  $("#home-view").addEventListener("change", (event) => setSetting("home", event.target.value));
  $("#photo-loc-toggle").addEventListener("change", (event) => setSetting("locatePhotos", event.target.checked)); // fotos sin GPS: poner mi ubicación
  $("#celebrations-toggle").addEventListener("change", (event) => setSetting("celebrations", event.target.checked));
  $("#photo-chat-toggle").addEventListener("change", (event) => setSetting("photosToChat", event.target.checked));

  const run = (share) =>
    guarded(async () => {
      for (const name of ["pdfMaps", "pdfComments", "pdfWiki", "pdfAppendix"]) setSetting(name, pdfForm.elements[name].checked);
      setSetting("pdfQuality", pdfForm.elements.pdfQuality.value);
      pdfDialog.close();
      await ctx.actions.exportPdf({ share, includeMemories: pdfForm.elements.pdfMemories.checked });
    });
  pdfForm.addEventListener("submit", (event) => {
    event.preventDefault();
    run(false)();
  });
  $("#pdf-share").addEventListener("click", run(true));
}

// ---------- datos y móvil ----------

export function openData() {
  $("#demo-hint").hidden = ctx.store?.mode !== "demo";
  const pending = state.requests.filter((r) => r.status === "pending").length;
  $("#access-btn").hidden = !state.isAdmin;
  $("#access-btn").innerHTML = `<span class="list-ico">${icon("share", 20)}</span><span class="list-text"><strong>Viajeros y solicitudes${pending ? ` · ${pending} pendiente${pending === 1 ? "" : "s"}` : ""}</strong><small>Aprobar a quien pide acceso, añadir o quitar viajeros</small></span>`;
  paintOfflineStatus();
  dataDialog.showModal();
}

// Cuántas fotos están ya en este móvil (para saber si se puede salir sin internet).
async function paintOfflineStatus() {
  const section = $("#offline-section");
  section.hidden = ctx.store?.mode !== "supabase" || !ctx.store.user || !state.member;
  if (section.hidden) return;
  const { total, saved, off, running } = await offlinePhotoStatus().catch(() => ({ total: 0, saved: 0, off: true }));
  const photos = off
    ? "Guardar las fotos está desactivado (Ajustes → Fotos sin internet)."
    : !total
      ? "Todavía no hay fotos que guardar."
      : saved >= total
        ? `✅ Las ${total} fotos están guardadas en este móvil.`
        : `${saved} de ${total} fotos guardadas${running ? "… descargando" : ""}.`;
  $("#offline-status").textContent = `${photos} El plan, las cuentas y el chat ya se pueden ver sin conexión.`;
  $("#offline-save").hidden = off || saved >= total;
  $("#offline-save").disabled = running;
}

const EXPORT_ITEMS = [
  ["pdf", "book", "Álbum del viaje", "PDF con mapas, fotos, gastos, comidas y comentarios"],
  ["json", "file", "Copia completa", "Actividades, comentarios, gastos, maleta y datos de fotos (JSON)"],
  ["csv", "file", "Actividades en hoja de cálculo", "CSV para Excel, Numbers o Google Sheets"],
  ["gastos", "wallet", "Gastos repartidos", "CSV con quién pagó cada gasto y entre quién se reparte"],
  ["gpx", "route", "Ruta y lugares", "GPX para apps de navegación y Google Earth"],
  ["geojson", "map", "Mapa", "GeoJSON con lugares, fotos y rutas (QGIS, etc.)"],
  ["ics", "calendarPlus", "Calendario del móvil", "ICS: añade el itinerario a tu calendario"],
  ["zip", "images", "Todas las fotos", "ZIP con las fotos y un CSV con sus ubicaciones"],
];

function bindDataDialog() {
  $("#export-list").innerHTML = EXPORT_ITEMS.map(
    ([kind, ico, title, sub]) =>
      `<button type="button" class="list-btn" data-export="${kind}"><span class="list-ico">${icon(ico, 20)}</span><span class="list-text"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span></button>`,
  ).join("");
  $("#export-list").addEventListener(
    "click",
    guarded(async (event) => {
      const kind = event.target.closest("[data-export]")?.dataset.export;
      if (!kind) return;
      if (kind === "pdf") {
        dataDialog.close();
        return openPdfOptions();
      }
      // El PDF y el ZIP tardan: se cierra el panel para ver el progreso, que se muestra encima de la página.
      if (kind === "zip" || kind === "pdf") dataDialog.close();
      await EXPORTERS[kind]();
      if (kind !== "zip" && kind !== "pdf") toast("Archivo descargado");
    }),
  );

  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  $("#ios-hint").hidden = !(ios && !standalone);

  const installButton = $("#install-btn");
  installButton.innerHTML = `<span class="list-ico">${icon("phone", 20)}</span><span class="list-text"><strong>Instalar la app</strong><small>Icono en la pantalla de inicio y acceso sin conexión</small></span>`;
  let deferredInstall = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstall = event;
    installButton.hidden = standalone;
  });
  installButton.addEventListener(
    "click",
    guarded(async () => {
      if (!deferredInstall) return;
      deferredInstall.prompt();
      await deferredInstall.userChoice;
      deferredInstall = null;
      installButton.hidden = true;
    }),
  );

  const shareButton = $("#share-btn");
  shareButton.innerHTML = `<span class="list-ico">${icon("share", 20)}</span><span class="list-text"><strong>Compartir el enlace</strong><small>Envíaselo a quien viaja contigo</small></span>`;
  shareButton.addEventListener(
    "click",
    guarded(async () => {
      const url = location.origin + location.pathname;
      if (navigator.share) {
        try {
          await navigator.share({ title: config.trip.name, text: `Mira el viaje: ${config.trip.name}`, url });
        } catch (err) {
          if (err.name !== "AbortError") throw err;
        }
      } else {
        await navigator.clipboard.writeText(url);
        toast("Enlace copiado");
      }
    }),
  );
}

// ---------- arranque ----------

export function initDialogs() {
  for (const el of $$("[data-icon]")) el.innerHTML = icon(el.dataset.icon);
  for (const button of $$("[data-close]")) button.addEventListener("click", () => button.closest("dialog").close());

  $("#offline-save").addEventListener("click", () => {
    keepPhotosOffline();
    paintOfflineStatus();
  });
  onPhotosKept(() => dataDialog.open && paintOfflineStatus());

  $("#geo-search").innerHTML = `${icon("search", 15)} Buscar`;
  $("#loc-here").innerHTML = `${icon("locate", 15)} Mi ubicación`;
  $("#loc-pick").innerHTML = `${icon("pin", 15)} Elegir en el mapa`;

  profileForm.addEventListener(
    "submit",
    guarded(async (event) => {
      event.preventDefault();
      const f = new FormData(profileForm);
      setName(f.get("name").trim());
      if (ctx.store.mode === "supabase" && !ctx.store.user) {
        try {
          await ctx.store.signIn(f.get("email").trim());
        } catch (err) {
          throw authHint(err);
        }
        ctx.actions.showCodeStep?.(f.get("email").trim().toLowerCase());
        toast("Listo: revisa tu correo y abre el enlace de acceso.");
      }
      profileDialog.close();
      ctx.actions.render();
      ctx.actions.resumeSharedPlace?.();
    }),
  );
  $("#signout-btn").addEventListener(
    "click",
    guarded(async () => {
      await ctx.store.stopHeartbeat?.().catch(() => {}); // deja de aparecer en línea antes de cerrar la sesión
      await ctx.store.signOut();
      profileDialog.close();
    }),
  );
  $("#session-btn").addEventListener("click", openProfile);
  $("#data-btn").addEventListener("click", openData);

  bindActivityDialog();
  bindLightbox();
  bindDataDialog();
  bindSettings();
}
