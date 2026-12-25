// Cámara propia del chat: girar, zoom, flash, temporizador, cuadrícula, filtros, collage de 4, sello de lugar y fecha, texto y
// foto sorpresa. Si el navegador no deja usarla, queda la cámara del móvil. Se carga solo al abrirla.
import { FILTERS, cssFilter, applyFilter } from "./camara-filtros.js";
import { icon } from "./icons.js";
import { toast, hasCoords } from "./util.js";
import { state } from "./state.js";
import { nearest, currentPosition } from "./geo.js";
import { settings } from "./settings.js";
import { pickFiles } from "./media.js";

const MAX_SIDE = 1920;
const PREFS = "viaje.camara";
const readPrefs = () => {
  try {
    return JSON.parse(localStorage.getItem(PREFS)) || {};
  } catch {
    return {};
  }
};
// Hora de reloj del móvil escrita como UTC: así se guarda taken_at (ver images.js).
const wallClock = (date = new Date()) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString();

let open = null;

// onUse({ file, caption, surprise, taken_at, lat?, lng? })
export function openCamera({ onUse }) {
  if (open) return;
  const prefs = readPrefs();
  const view = { facing: prefs.facing || "environment", filter: prefs.filter || "normal", timer: prefs.timer || 0, grid: Boolean(prefs.grid), stamp: Boolean(prefs.stamp), flash: false, collage: false, zoom: 1 };
  let stream = null, track = null, shot = null, busy = false, closed = false;

  const dialog = document.createElement("dialog");
  dialog.className = "camara";
  dialog.setAttribute("aria-label", "Cámara");
  dialog.innerHTML = `
    <div class="cam-top">
      <button type="button" data-cam="close" aria-label="Cerrar la cámara">${icon("x", 24)}</button>
      <button type="button" data-cam="flash" aria-pressed="false" aria-label="Flash">⚡</button>
      <button type="button" data-cam="timer" aria-label="Temporizador"></button>
      <button type="button" data-cam="grid" aria-pressed="false" aria-label="Cuadrícula">#</button>
      <button type="button" data-cam="stamp" aria-pressed="false" aria-label="Poner lugar y fecha en la foto">📍</button>
      <button type="button" data-cam="collage" aria-pressed="false" aria-label="Collage de 4 fotos">▦</button>
    </div>
    <div class="cam-stage">
      <video playsinline muted autoplay></video>
      <img class="cam-shot" alt="Foto hecha" hidden>
      <div class="cam-grid" hidden></div>
      <div class="cam-count" aria-live="assertive"></div>
      <div class="cam-flash"></div>
      <div class="cam-zoom" role="group" aria-label="Zoom">${[1, 2, 3].map((z) => `<button type="button" data-cam="zoom" data-z="${z}" aria-pressed="${z === 1}">${z}×</button>`).join("")}</div>
      <p class="cam-error" hidden></p>
    </div>
    <div class="cam-live">
      <div class="cam-filters" role="group" aria-label="Filtros">${FILTERS.map(([id, name]) => `<button type="button" data-cam="filter" data-f="${id}" aria-pressed="${id === view.filter}">${name}</button>`).join("")}</div>
      <div class="cam-bar">
        <button type="button" data-cam="system" aria-label="Usar la cámara del móvil">${icon("camera", 22)}<small>Móvil</small></button>
        <button type="button" data-cam="shoot" class="cam-shutter" aria-label="Hacer la foto"></button>
        <button type="button" data-cam="flip" aria-label="Cambiar de cámara">🔄<small>Girar</small></button>
      </div>
    </div>
    <div class="cam-review" hidden>
      <input type="text" class="cam-caption" maxlength="300" placeholder="Añade un texto…" aria-label="Texto de la foto">
      <label class="switch"><input type="checkbox" class="cam-surprise"><span>Foto sorpresa: se ve al tocarla</span></label>
      <div class="cam-actions">
        <button type="button" data-cam="retake" class="btn ghost">Repetir</button>
        <button type="button" data-cam="use" class="btn primary">Enviar al grupo</button>
      </div>
    </div>`;
  document.body.append(dialog);
  const el = (sel) => dialog.querySelector(sel);
  const video = el("video");

  const save = () => {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ facing: view.facing, filter: view.filter, timer: view.timer, grid: view.grid, stamp: view.stamp }));
    } catch {
      /* sin almacenamiento: no se recuerdan */
    }
  };
  const paint = () => {
    el("[data-cam=timer]").textContent = view.timer ? `⏱ ${view.timer}` : "⏱";
    for (const key of ["flash", "grid", "stamp", "collage"]) el(`[data-cam=${key}]`).setAttribute("aria-pressed", String(view[key]));
    el("[data-cam=timer]").setAttribute("aria-pressed", String(Boolean(view.timer)));
    el(".cam-grid").hidden = !view.grid || Boolean(shot);
    video.style.filter = cssFilter(view.filter);
    // Zoom real de la cámara si lo admite; si no, se recorta el centro.
    const digital = track?.getCapabilities?.().zoom ? 1 : view.zoom;
    video.style.transform = `${view.facing === "user" ? "scaleX(-1) " : ""}scale(${digital})`;
    for (const b of dialog.querySelectorAll("[data-cam=filter]")) b.setAttribute("aria-pressed", String(b.dataset.f === view.filter));
    for (const b of dialog.querySelectorAll("[data-cam=zoom]")) b.setAttribute("aria-pressed", String(Number(b.dataset.z) === view.zoom));
  };

  const stop = () => {
    for (const t of stream?.getTracks() ?? []) t.stop();
    stream = track = null;
  };

  async function start() {
    stop();
    el(".cam-error").hidden = true;
    el("[data-cam=shoot]").disabled = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("sin cámara en el navegador");
      const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: view.facing, width: { ideal: MAX_SIDE }, height: { ideal: 1440 } } });
      if (closed || shot) return got.getTracks().forEach((t) => t.stop());
      stream = got;
      track = got.getVideoTracks()[0];
      video.srcObject = got;
      await video.play().catch(() => {});
      el("[data-cam=shoot]").disabled = false;
      applyZoom();
    } catch (err) {
      console.warn("Cámara:", err.name, err.message);
      el(".cam-error").textContent = err.name === "NotAllowedError" ? "No hay permiso para usar la cámara. Actívalo en los ajustes del navegador o usa el botón «Móvil»." : "No se pudo abrir la cámara aquí. Usa el botón «Móvil».";
      el(".cam-error").hidden = false;
    }
  }

  function applyZoom() {
    const range = track?.getCapabilities?.().zoom;
    if (range) track.applyConstraints({ advanced: [{ zoom: Math.min(range.max, Math.max(range.min, view.zoom)) }] }).catch(() => {});
    paint();
  }

  const torch = async (on) => {
    if (!track?.getCapabilities?.().torch) return false;
    try {
      await track.applyConstraints({ advanced: [{ torch: on }] });
      return true;
    } catch {
      return false;
    }
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function countdown(seconds) {
    for (let n = seconds; n > 0 && !closed; n--) {
      el(".cam-count").textContent = n;
      await wait(1000);
    }
    el(".cam-count").textContent = "";
  }

  // El fotograma actual, recortado como se ve (zoom digital y espejo en la cámara frontal).
  function frame() {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) throw new Error("La cámara todavía no está lista.");
    const zoom = track?.getCapabilities?.().zoom ? 1 : view.zoom;
    const sw = vw / zoom, sh = vh / zoom;
    const ratio = Math.min(1, MAX_SIDE / Math.max(sw, sh));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(sw * ratio);
    canvas.height = Math.round(sh * ratio);
    const g = canvas.getContext("2d", { willReadFrequently: true });
    if (view.facing === "user") {
      g.translate(canvas.width, 0);
      g.scale(-1, 1);
    }
    g.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  async function flashAndGrab() {
    let lit = false;
    if (view.flash) {
      lit = view.facing === "environment" && (await torch(true));
      if (!lit) el(".cam-flash").classList.add("on"); // sin linterna: la pantalla en blanco alumbra
      await wait(lit ? 350 : 250);
    }
    try {
      return frame();
    } finally {
      if (lit) await torch(false);
      el(".cam-flash").classList.remove("on");
    }
  }

  function collageOf(shots) {
    const w = Math.round(shots[0].width / 2), h = Math.round(shots[0].height / 2), gap = 8;
    const canvas = document.createElement("canvas");
    canvas.width = w * 2 + gap * 3;
    canvas.height = h * 2 + gap * 3;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    shots.forEach((s, i) => g.drawImage(s, gap + (i % 2) * (w + gap), gap + Math.floor(i / 2) * (h + gap), w, h));
    return canvas;
  }

  async function position() {
    if (settings.locatePhotos === false) return null;
    try {
      return await Promise.race([currentPosition(), wait(4000).then(() => null)]);
    } catch {
      return null;
    }
  }

  function stampOn(canvas, at) {
    const g = canvas.getContext("2d");
    const near = at && nearest(at, state.activities.filter(hasCoords), 0.4);
    const date = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" }).format(new Date());
    const text = near ? `📍 ${near.title} · ${date}` : date;
    const size = Math.max(16, Math.round(canvas.width / 28));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = `700 ${size}px system-ui, sans-serif`;
    const width = Math.min(g.measureText(text).width, canvas.width - size * 2);
    g.fillStyle = "rgba(0,0,0,.45)";
    g.beginPath();
    g.roundRect?.(size * 0.6, canvas.height - size * 2.4, width + size, size * 1.8, size * 0.6);
    g.fill();
    g.fillStyle = "#fff";
    g.textBaseline = "middle";
    g.fillText(text, size * 1.1, canvas.height - size * 1.5, width);
  }

  async function shoot() {
    if (busy || !track) return;
    busy = true;
    el("[data-cam=shoot]").disabled = true;
    try {
      const where = position();
      await countdown(view.timer);
      if (closed) return;
      let canvas;
      if (view.collage) {
        const shots = [];
        for (let i = 0; i < 4 && !closed; i++) {
          if (i) await countdown(2);
          shots.push(await flashAndGrab());
          toast(`Foto ${i + 1} de 4`, 900);
        }
        if (closed) return;
        canvas = collageOf(shots);
      } else canvas = await flashAndGrab();
      const g = canvas.getContext("2d", { willReadFrequently: true });
      if (view.filter !== "normal") {
        const pixels = g.getImageData(0, 0, canvas.width, canvas.height);
        applyFilter(pixels.data, view.filter);
        g.putImageData(pixels, 0, 0);
      }
      const at = await where;
      if (view.stamp) stampOn(canvas, at);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!blob || closed) return;
      shot = { file: new File([blob], `foto-${Date.now()}.jpg`, { type: "image/jpeg" }), url: URL.createObjectURL(blob), taken_at: wallClock(), ...(at && { lat: Number(at.lat.toFixed(6)), lng: Number(at.lng.toFixed(6)) }) };
      stop(); // cámara apagada mientras se revisa
      review(true);
    } catch (err) {
      toast(err.message || "No se pudo hacer la foto.");
    } finally {
      busy = false;
      if (!shot) el("[data-cam=shoot]").disabled = false;
    }
  }

  function review(on) {
    video.hidden = on;
    el(".cam-shot").hidden = !on;
    if (on) el(".cam-shot").src = shot.url;
    el(".cam-live").hidden = on;
    el(".cam-zoom").hidden = on;
    el(".cam-review").hidden = !on;
    for (const b of dialog.querySelectorAll(".cam-top button:not([data-cam=close])")) b.hidden = on;
    paint();
  }

  const discard = () => {
    if (shot) URL.revokeObjectURL(shot.url);
    shot = null;
  };

  function close() {
    if (closed) return;
    closed = true;
    stop();
    discard();
    document.removeEventListener("visibilitychange", onHide);
    if (dialog.open) dialog.close();
    dialog.remove();
    open = null;
  }
  const onHide = () => {
    if (document.hidden) stop();
    else if (!shot) start();
  };

  dialog.addEventListener("close", close);
  dialog.addEventListener("click", (event) => {
    const target = event.target.closest("[data-cam]");
    if (!target) return;
    const action = target.dataset.cam;
    if (action === "close") return close();
    if (action === "shoot") return shoot();
    if (action === "retake") {
      discard();
      review(false);
      return start();
    }
    if (action === "use") {
      const { url, ...photo } = shot;
      const data = { ...photo, caption: el(".cam-caption").value.trim(), surprise: el(".cam-surprise").checked };
      close();
      return onUse(data);
    }
    if (action === "system") {
      // Debe abrirse dentro del propio toque: algunos navegadores lo exigen.
      const picking = pickFiles({ camera: true });
      close();
      return picking.then(([file]) => file && onUse({ file, caption: "", surprise: false, system: true }));
    }
    if (action === "flip") {
      view.facing = view.facing === "user" ? "environment" : "user";
      view.zoom = 1;
      save();
      paint();
      return start();
    }
    if (action === "zoom") {
      view.zoom = Number(target.dataset.z);
      return applyZoom();
    }
    if (action === "filter") view.filter = target.dataset.f;
    else if (action === "timer") view.timer = view.timer === 0 ? 3 : view.timer === 3 ? 10 : 0;
    else view[action] = !view[action];
    save();
    paint();
  });
  document.addEventListener("visibilitychange", onHide);
  open = { close };
  dialog.showModal();
  paint();
  start();
}

export const closeCamera = () => open?.close();
