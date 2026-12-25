// Cámara propia del chat. Modos foto, vídeo (hasta 60 s), dúo (las dos cámaras) y collage; zoom con dos dedos, filtros
// deslizando, temporizador, flash, formato, cuadrícula, nivel, y al terminar un editor (luz, dibujo, stickers, marcos) con
// opción de guardar en el móvil. Si el navegador no deja usarla, queda la cámara del móvil. Se carga solo al abrirla.
import { FILTERS, cssFilter } from "./camara-filtros.js";
import { STICKERS, INKS, FRAMES, crop, duo, collage, filtered, compose } from "./camara-edicion.js";
import { icon } from "./icons.js";
import { hasCoords, esc } from "./util.js";
import { state } from "./state.js";
import { nearest, currentPosition } from "./geo.js";
import { settings } from "./settings.js";
import { pickFiles } from "./media.js";
import { decodePhoto } from "./formatos.js";
import { readMetadata } from "./images.js";

const MAX_SIDE = 1920;
const PREVIEW_SIDE = 1280;
const CLIP_SECONDS = 60;
const CLIP_BYTES = 16 * 1024 * 1024; // límite del almacén chat-video
const PREFS = "viaje.camara";
const RATIOS = { "4:3": 4 / 3, "1:1": 1, "16:9": 16 / 9 };
const SAVED = ["facing", "filter", "timer", "grid", "stamp", "mirror", "ratio", "strip"];
const readPrefs = () => {
  try {
    return JSON.parse(localStorage.getItem(PREFS)) || {};
  } catch {
    return {};
  }
};
// Hora de reloj del móvil escrita como UTC: así se guarda taken_at (ver images.js).
const wallClock = (date = new Date()) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const jpegBlob = (canvas) => {
  // Síncrono a propósito: compartir con el móvil exige seguir dentro del mismo toque.
  const bytes = atob(canvas.toDataURL("image/jpeg", 0.92).split(",")[1]);
  return new Blob([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], { type: "image/jpeg" });
};
const fileName = (ext) => `viaje-${wallClock().slice(0, 19).replace(/[T:]/g, "-")}.${ext}`;

let open = null;

// onUse({ file, caption, surprise, taken_at?, lat?, lng? }); onVideo({ blob, seconds, caption, id }) → promesa, o null.
export function openCamera({ onUse, onVideo = null }) {
  if (open) return;
  const prefs = readPrefs();
  const view = { facing: "environment", filter: "normal", timer: 0, grid: false, stamp: false, mirror: true, ratio: "4:3", strip: false, ...prefs, mode: "photo", zoom: 1, flash: false, level: false, lens: null };
  if (!RATIOS[view.ratio]) view.ratio = "4:3";
  let stream = null, track = null, shot = null, busy = false, closed = false, starts = 0;
  let recording = null, ultraWide = null, panel = null, ink = INKS[2], hintTimer = null, frameRequest = 0;

  const modes = [["photo", "Foto"], ...(onVideo && window.MediaRecorder ? [["video", "Vídeo"]] : []), ["duo", "Dúo"], ["collage", "Collage"]];
  const toggle = (action, label) => `<button type="button" data-cam="${action}" aria-pressed="false">${label}</button>`;

  const dialog = document.createElement("dialog");
  dialog.className = "camara";
  dialog.setAttribute("aria-label", "Cámara");
  dialog.innerHTML = `
    <div class="cam-top">
      <button type="button" data-cam="close" aria-label="Cerrar la cámara">${icon("x", 24)}</button>
      <button type="button" data-cam="flash" aria-pressed="false" aria-label="Flash">⚡</button>
      <button type="button" data-cam="format" aria-label="Formato"></button>
      <button type="button" data-cam="timer" aria-label="Temporizador"></button>
      <button type="button" data-cam="more" aria-expanded="false" aria-label="Más opciones">⋯</button>
    </div>
    <div class="cam-tray" hidden>
      ${toggle("grid", "# Cuadrícula")}${toggle("level", "📐 Nivel")}${toggle("stamp", "📍 Lugar y fecha")}${toggle("mirror", "🪞 Selfie en espejo")}
      <button type="button" data-cam="system">${icon("camera", 18)} Cámara del móvil</button>
    </div>
    <div class="cam-stage">
      <div class="cam-view">
        <video class="cam-feed" playsinline muted autoplay></video>
        <div class="cam-grid" hidden></div>
        <div class="cam-level" hidden></div>
        <div class="cam-focus" hidden></div>
      </div>
      <canvas class="cam-shot" role="img" aria-label="Foto hecha"></canvas>
      <video class="cam-clip" playsinline controls loop></video>
      <p class="cam-hint" aria-live="polite"></p>
      <div class="cam-count" aria-live="assertive"></div>
      <div class="cam-flash"></div>
      <input type="range" class="cam-exposure" aria-label="Exposición" hidden>
      <div class="cam-zoom" role="group" aria-label="Zoom"></div>
      <button type="button" data-cam="fx" class="cam-fx" aria-expanded="false" aria-label="Filtros">✨</button>
      <p class="cam-error" hidden></p>
    </div>
    <div class="cam-live">
      <div class="cam-filters" role="group" aria-label="Filtros" hidden></div>
      <div class="cam-modes" role="group" aria-label="Modo">${modes.map(([id, name]) => `<button type="button" data-cam="mode" data-mode="${id}">${name}</button>`).join("")}</div>
      <div class="cam-bar">
        <button type="button" data-cam="gallery" aria-label="Elegir de la galería">🖼️<small>Galería</small></button>
        <button type="button" data-cam="shoot" class="cam-shutter" aria-label="Hacer la foto"></button>
        <button type="button" data-cam="flip" aria-label="Cambiar de cámara">🔄<small>Girar</small></button>
      </div>
    </div>
    <div class="cam-review">
      <div class="cam-tools">${[["filters", "✨", "Filtros"], ["light", "☀️", "Luz"], ["draw", "✏️", "Dibujar"], ["stickers", "😎", "Stickers"], ["frame", "🖼️", "Marco"]].map(([id, emoji, name]) => `<button type="button" data-cam="tool" data-tool="${id}" aria-pressed="false">${emoji}<small>${name}</small></button>`).join("")}</div>
      <div class="cam-panel" data-panel="filters" hidden><div class="cam-filters" role="group" aria-label="Filtros de la foto"></div></div>
      <div class="cam-panel" data-panel="light" hidden><input type="range" class="cam-light" min="0.6" max="1.5" step="0.05" value="1" aria-label="Luz de la foto"></div>
      <div class="cam-panel cam-row" data-panel="draw" hidden>${INKS.map((c) => `<button type="button" data-cam="ink" data-ink="${c}" class="cam-ink" style="background:${c}" aria-label="Color ${c}" aria-pressed="false"></button>`).join("")}<button type="button" data-cam="undo">↶ Deshacer</button></div>
      <div class="cam-panel" data-panel="stickers" hidden>
        <div class="cam-row cam-stickers">${STICKERS.map((s) => `<button type="button" data-cam="sticker" data-s="${esc(s)}">${s}</button>`).join("")}</div>
        <div class="cam-row"><button type="button" data-cam="smaller">− Más pequeño</button><button type="button" data-cam="bigger">＋ Más grande</button><button type="button" data-cam="undo">↶ Deshacer</button></div>
      </div>
      <div class="cam-panel cam-row" data-panel="frame" hidden>${FRAMES.map(([id, name]) => `<button type="button" data-cam="frame" data-frame="${id}" aria-pressed="false">${name}</button>`).join("")}${toggle("stamp", "📍 Lugar y fecha")}</div>
      <input type="text" class="cam-caption" maxlength="300" placeholder="Añade un texto…" aria-label="Texto de la foto">
      <label class="switch"><input type="checkbox" class="cam-surprise"><span>Foto sorpresa: se ve al tocarla</span></label>
      <div class="cam-actions">
        <button type="button" data-cam="retake" class="btn ghost">Repetir</button>
        <button type="button" data-cam="save" class="btn ghost" aria-label="Guardar en el móvil">⤓ Guardar</button>
        <button type="button" data-cam="use" class="btn primary">Enviar al grupo</button>
      </div>
    </div>`;
  document.body.append(dialog);
  const el = (sel) => dialog.querySelector(sel);
  const all = (sel) => dialog.querySelectorAll(sel);
  const video = el(".cam-feed");
  const stage = el(".cam-stage");

  const save = () => {
    try {
      localStorage.setItem(PREFS, JSON.stringify(Object.fromEntries(SAVED.map((k) => [k, view[k]]))));
    } catch {
      /* sin almacenamiento: no se recuerdan */
    }
  };
  // Los avisos van dentro del diálogo: el toast general queda detrás de él.
  function hint(text, ms = 0) {
    clearTimeout(hintTimer);
    el(".cam-hint").textContent = text;
    if (ms) hintTimer = setTimeout(() => (el(".cam-hint").textContent = ""), ms);
  }

  // ---------- vista en directo ----------

  const caps = () => track?.getCapabilities?.() ?? {};
  const nativeZoom = () => (caps().zoom?.max > 1 ? caps().zoom : null);
  const digital = () => (nativeZoom() ? 1 : view.zoom);
  const maxZoom = () => (nativeZoom() ? Math.min(8, nativeZoom().max) : view.mode === "video" ? 1 : 5);
  const usingUltra = () => Boolean(view.lens) && view.facing === "environment";
  function aspect() {
    const vw = video.videoWidth || 3, vh = video.videoHeight || 4;
    if (view.mode === "video") return vw / vh; // el vídeo se graba entero
    return vh > vw ? 1 / RATIOS[view.ratio] : RATIOS[view.ratio];
  }
  // El visor tiene la forma de la foto que va a salir.
  function layout() {
    const box = stage.getBoundingClientRect(), ar = aspect();
    let w = box.width, h = w / ar;
    if (h > box.height) [w, h] = [box.height * ar, box.height];
    Object.assign(el(".cam-view").style, { width: `${Math.floor(w)}px`, height: `${Math.floor(h)}px` });
  }

  function paintZoom() {
    const current = usingUltra() ? 0.5 : view.zoom;
    const steps = [...(ultraWide && view.facing === "environment" ? [0.5] : []), ...[1, 2, 3].filter((z) => z <= maxZoom())];
    const active = [...steps].reverse().find((z) => z <= current + 0.01) ?? steps[0];
    el(".cam-zoom").innerHTML = steps.length < 2 ? "" : steps.map((z) => `<button type="button" data-cam="zoom" data-z="${z}" aria-pressed="${z === active}">${z === active && z !== 0.5 ? Number(current.toFixed(1)) : z}×</button>`).join("");
  }

  function paint() {
    const isVideo = view.mode === "video";
    el("[data-cam=timer]").textContent = view.timer ? `⏱ ${view.timer}` : "⏱";
    el("[data-cam=timer]").setAttribute("aria-pressed", String(Boolean(view.timer)));
    el("[data-cam=format]").textContent = view.mode === "collage" ? (view.strip ? "Tira" : "2×2") : view.ratio;
    el("[data-cam=format]").hidden = isVideo;
    for (const key of ["flash", "grid", "level", "stamp", "mirror"]) for (const b of all(`[data-cam=${key}]`)) b.setAttribute("aria-pressed", String(key === "stamp" && shot ? shot.edit?.stamp : view[key]));
    el(".cam-grid").hidden = !view.grid;
    if (!view.level) el(".cam-level").hidden = true;
    video.style.filter = isVideo ? "" : cssFilter(view.filter);
    video.style.transform = `${view.facing === "user" ? "scaleX(-1) " : ""}scale(${digital()})`;
    for (const b of all("[data-cam=filter]")) b.setAttribute("aria-pressed", String(b.dataset.f === (shot?.edit?.filter ?? view.filter)));
    for (const b of all("[data-cam=mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === view.mode));
    el(".cam-fx").hidden = isVideo;
    if (isVideo) el(".cam-live .cam-filters").hidden = true;
    el("[data-cam=shoot]").classList.toggle("video", isVideo);
    el("[data-cam=shoot]").setAttribute("aria-label", recording ? "Parar la grabación" : isVideo ? "Grabar vídeo" : "Hacer la foto");
    paintZoom();
    layout();
  }

  const stop = () => {
    for (const t of stream?.getTracks() ?? []) t.stop();
    stream = track = null;
  };

  async function start() {
    const turn = ++starts;
    stop();
    el(".cam-error").hidden = true;
    el(".cam-exposure").hidden = true;
    el("[data-cam=shoot]").disabled = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("sin cámara en el navegador");
      const isVideo = view.mode === "video";
      const which = usingUltra() ? { deviceId: { exact: view.lens } } : { facingMode: view.facing };
      const size = isVideo ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } } : { width: { ideal: MAX_SIDE }, height: { ideal: 1440 } };
      const ask = (audio) => navigator.mediaDevices.getUserMedia({ audio, video: { ...which, ...size } });
      // Sin permiso de micrófono el vídeo se graba mudo.
      const got = isVideo ? await ask(true).catch(() => ask(false)) : await ask(false);
      if (closed || shot || turn !== starts) return got.getTracks().forEach((t) => t.stop());
      stream = got;
      track = got.getVideoTracks()[0];
      video.srcObject = got;
      await video.play().catch(() => {});
      if (!video.videoWidth) await Promise.race([new Promise((resolve) => video.addEventListener("loadedmetadata", resolve, { once: true })), wait(3000)]);
      if (turn !== starts) return;
      el("[data-cam=shoot]").disabled = busy;
      setZoom(view.zoom);
      findUltraWide();
    } catch (err) {
      if (turn !== starts) return;
      console.warn("Cámara:", err.name, err.message);
      el(".cam-error").textContent = err.name === "NotAllowedError" ? "No hay permiso para usar la cámara. Actívalo en los ajustes del navegador o usa «⋯ → Cámara del móvil»." : "No se pudo abrir la cámara aquí. Usa «⋯ → Cámara del móvil» o la galería.";
      el(".cam-error").hidden = false;
    }
  }

  // Algunos móviles anuncian el gran angular como una cámara aparte (los nombres solo se ven con el permiso dado).
  async function findUltraWide() {
    if (ultraWide !== null) return;
    ultraWide = "";
    const devices = (await navigator.mediaDevices.enumerateDevices?.().catch(() => [])) ?? [];
    ultraWide = devices.find((d) => d.kind === "videoinput" && /ultra/i.test(d.label) && !/front|frontal|delantera/i.test(d.label))?.deviceId ?? "";
    if (ultraWide && !closed) paintZoom();
  }

  function setZoom(z) {
    view.zoom = Math.min(maxZoom(), Math.max(1, z));
    const range = nativeZoom();
    if (range) track.applyConstraints({ advanced: [{ zoom: Math.min(range.max, Math.max(range.min, view.zoom)) }] }).catch(() => {});
    paint();
  }

  const flip = () => {
    view.facing = view.facing === "user" ? "environment" : "user";
    view.zoom = 1;
    view.lens = null;
    save();
    paint();
    return start();
  };

  function stepFilter(step) {
    const i = FILTERS.findIndex((f) => f[0] === view.filter);
    const [id, name] = FILTERS[(i + step + FILTERS.length) % FILTERS.length];
    view.filter = id;
    hint(name, 900);
    save();
    paint();
  }

  // Miniaturas de los filtros sacadas de la imagen actual.
  function fillFilters(holder, source, options) {
    let thumb = "";
    try {
      thumb = crop(source, { ar: 1, max: 96, ...options }).toDataURL("image/jpeg", 0.7);
    } catch {
      /* todavía no hay imagen: solo los nombres */
    }
    holder.innerHTML = FILTERS.map(([id, name]) => `<button type="button" data-cam="filter" data-f="${id}" aria-pressed="false">${thumb ? `<img src="${thumb}" alt="" style="filter:${cssFilter(id)}">` : ""}<small>${name}</small></button>`).join("");
  }

  // Enfoque y exposición en el punto tocado, solo donde la cámara lo permite.
  function focusAt(event) {
    const box = el(".cam-view").getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    const can = caps();
    if (can.focusMode?.includes("single-shot")) {
      track.applyConstraints({ advanced: [{ pointsOfInterest: [{ x: view.facing === "user" ? 1 - x : x, y }], focusMode: "single-shot" }] }).catch(() => {});
      const ring = el(".cam-focus");
      Object.assign(ring.style, { left: `${x * 100}%`, top: `${y * 100}%` });
      ring.hidden = false;
      setTimeout(() => (ring.hidden = true), 800);
    }
    const range = can.exposureCompensation;
    if (range) {
      const slider = el(".cam-exposure");
      Object.assign(slider, { min: range.min, max: range.max, step: range.step || 0.1, value: track.getSettings?.().exposureCompensation ?? 0, hidden: false });
    }
  }

  const onMotion = (event) => {
    const g = event.accelerationIncludingGravity;
    const line = el(".cam-level");
    if (!g || g.x == null || Math.abs(g.x) + Math.abs(g.y) < 4) return void (line.hidden = true); // móvil tumbado
    const angle = (Math.atan2(g.x, g.y) * 180) / Math.PI;
    const off = angle - 90 * Math.round(angle / 90);
    line.hidden = !view.level || Boolean(shot);
    line.style.transform = `rotate(${off}deg)`;
    line.classList.toggle("ok", Math.abs(off) < 1.5);
  };
  async function setLevel(on) {
    window.removeEventListener("devicemotion", onMotion);
    view.level = on;
    if (on) {
      // iOS pide permiso, y solo desde un toque.
      const answer = await window.DeviceMotionEvent?.requestPermission?.().catch(() => "denied");
      if (answer === "denied") {
        view.level = false;
        hint("Sin permiso para usar el sensor del móvil.", 2500);
      } else window.addEventListener("devicemotion", onMotion);
    }
    paint();
  }

  // ---------- capturar ----------

  const torch = async (on) => {
    if (!caps().torch) return false;
    try {
      await track.applyConstraints({ advanced: [{ torch: on }] });
      return true;
    } catch {
      return false;
    }
  };

  async function countdown(seconds, label = "") {
    if (label) hint(label, seconds * 1000 + 1500);
    for (let n = seconds; n > 0 && !closed; n--) {
      el(".cam-count").textContent = n;
      await wait(1000);
    }
    el(".cam-count").textContent = "";
  }

  const grab = () => {
    if (!video.videoWidth) throw new Error("La cámara todavía no está lista.");
    return crop(video, { ar: aspect(), zoom: digital(), mirror: view.facing === "user" && view.mirror, max: MAX_SIDE });
  };

  // En Android la cámara trasera puede dar la foto a resolución completa; si tarda o falla se usa el fotograma del visor.
  async function fullStill() {
    if (!window.ImageCapture || view.facing !== "environment" || !track) return null;
    try {
      const blob = await Promise.race([new window.ImageCapture(track).takePhoto(), wait(3000).then(() => null)]);
      if (!blob) return null;
      const bitmap = await createImageBitmap(blob);
      if (bitmap.width > bitmap.height !== video.videoWidth > video.videoHeight) return null;
      const seen = crop(bitmap, { ar: video.videoWidth / video.videoHeight, max: Math.min(4096, MAX_SIDE * digital()) });
      bitmap.close?.();
      return crop(seen, { ar: aspect(), zoom: digital(), max: MAX_SIDE });
    } catch {
      return null;
    }
  }

  async function capture() {
    let lit = false;
    if (view.flash) {
      lit = view.facing === "environment" && (await torch(true));
      if (!lit) el(".cam-flash").classList.add("on"); // sin linterna: la pantalla en blanco alumbra
      await wait(lit ? 350 : 250);
    }
    try {
      const canvas = (await fullStill()) ?? grab();
      navigator.vibrate?.(20);
      stage.classList.remove("blink");
      void stage.offsetWidth;
      stage.classList.add("blink");
      return canvas;
    } finally {
      if (lit) await torch(false);
      el(".cam-flash").classList.remove("on");
    }
  }

  async function position() {
    if (settings.locatePhotos === false) return null;
    try {
      return await Promise.race([currentPosition(), wait(4000).then(() => null)]);
    } catch {
      return null;
    }
  }

  async function takeCollage() {
    const shots = [];
    for (let i = 0; i < 4 && !closed; i++) {
      if (i) await countdown(2, `Foto ${i + 1} de 4`);
      shots.push(await capture());
    }
    return closed ? null : collage(shots, view.strip ? "strip" : "grid");
  }

  async function takeDuo() {
    const first = await capture(), facing = view.facing;
    try {
      view.facing = facing === "user" ? "environment" : "user";
      view.zoom = 1;
      paint();
      await start();
      if (closed || !track) return null;
      await countdown(3, view.facing === "user" ? "¡Ahora tu cara!" : "¡Ahora lo que ves!");
      return closed ? null : duo(first, await capture());
    } finally {
      view.facing = facing;
    }
  }

  async function shoot() {
    if (recording) return finishRecording();
    if (busy || !track) return;
    busy = true;
    el("[data-cam=shoot]").disabled = true;
    el(".cam-live .cam-filters").hidden = true;
    try {
      if (view.mode === "video") {
        await countdown(view.timer);
        if (!closed) record();
        return;
      }
      const where = position();
      await countdown(view.timer);
      if (closed) return;
      const canvas = view.mode === "collage" ? await takeCollage() : view.mode === "duo" ? await takeDuo() : await capture();
      if (!canvas) return;
      const at = await where;
      if (!closed) review({ kind: "photo", base: canvas, at, takenAt: wallClock(), filter: view.filter, stamp: view.stamp });
    } catch (err) {
      hint(err.message || "No se pudo hacer la foto.", 3500);
    } finally {
      busy = false;
      if (!shot) el("[data-cam=shoot]").disabled = !track;
    }
  }

  function record() {
    const mime = ["video/mp4", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime || !stream) return hint("Este móvil no puede grabar vídeo aquí.", 3500);
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_800_000, audioBitsPerSecond: 64000 });
    const chunks = [];
    const take = { recorder, started: performance.now(), total: 0, timer: null };
    recorder.ondataavailable = (e) => {
      if (!e.data.size) return;
      take.total += e.data.size;
      if (take.total <= CLIP_BYTES) chunks.push(e.data);
      else finishRecording();
    };
    recorder.onstop = () => {
      const seconds = Math.min(CLIP_SECONDS, Math.max(1, Math.round((performance.now() - take.started) / 1000)));
      endRecording();
      if (closed) return;
      if (!chunks.length) return hint("No se grabó nada.", 3000);
      review({ kind: "video", blob: new Blob(chunks, { type: mime.split(";")[0] }), seconds, id: crypto.randomUUID() });
    };
    recording = take;
    recorder.start(500);
    if (view.flash && view.facing === "environment") torch(true);
    dialog.classList.add("recording");
    const tick = () => {
      const seconds = (performance.now() - take.started) / 1000;
      hint(`● ${clockText(seconds)} / ${clockText(CLIP_SECONDS)}`);
      if (seconds >= CLIP_SECONDS) finishRecording();
    };
    take.timer = setInterval(tick, 250);
    tick();
    el("[data-cam=shoot]").disabled = false;
    paint();
  }
  function endRecording() {
    if (!recording) return;
    clearInterval(recording.timer);
    recording = null;
    torch(false);
    dialog.classList.remove("recording");
    hint("");
  }
  function finishRecording() {
    if (recording?.recorder.state === "recording") recording.recorder.stop();
  }

  // ---------- revisar y editar ----------

  const info = () => {
    const near = shot.at && nearest(shot.at, state.activities.filter(hasCoords), 0.4);
    const date = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(shot.takenAt ?? wallClock()));
    return { place: near?.title ?? "", date };
  };

  function review(data) {
    const { filter = "normal", stamp = false, ...rest } = data;
    shot = rest;
    if (shot.kind === "photo") shot.edit = { filter, light: 1, frame: "none", stamp, marks: [] };
    stop(); // cámara apagada mientras se revisa
    hint("");
    dialog.classList.add("reviewing");
    dialog.classList.toggle("is-video", shot.kind === "video");
    openPanel(null);
    el(".cam-light").value = 1;
    el(".cam-surprise").checked = false;
    el("[data-cam=retake]").textContent = shot.original ? "Volver" : "Repetir";
    const use = el("[data-cam=use]");
    use.disabled = false;
    use.textContent = "Enviar al grupo";
    if (shot.kind === "video") {
      shot.url = URL.createObjectURL(shot.blob);
      const clip = el(".cam-clip");
      clip.muted = false;
      clip.src = shot.url;
      // Se ve solo al terminar de grabar; si el navegador no deja sonar sin un toque, empieza en silencio.
      clip.play().catch(() => ((clip.muted = true), clip.play().catch(() => {})));
    } else {
      fillFilters(el(".cam-review .cam-filters"), shot.base);
      paintShot();
    }
    paint();
  }

  function paintShot() {
    cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    if (!shot?.base) return;
    const { filter, light } = shot.edit, key = `${filter}|${light}`;
    if (shot.cacheKey !== key) {
      shot.cache = filtered(shot.base, filter, light, PREVIEW_SIDE);
      shot.cacheKey = key;
    }
    const out = compose(shot.cache, shot.edit, info());
    const canvas = el(".cam-shot");
    canvas.width = out.width;
    canvas.height = out.height;
    canvas.getContext("2d").drawImage(out, 0, 0);
    shot.inner = out.inner;
    for (const b of all("[data-cam=frame]")) b.setAttribute("aria-pressed", String(b.dataset.frame === shot.edit.frame));
  }
  const repaintSoon = () => (frameRequest ||= requestAnimationFrame(paintShot));

  function openPanel(name) {
    panel = name;
    for (const p of all(".cam-panel")) p.hidden = p.dataset.panel !== name;
    for (const b of all("[data-cam=tool]")) b.setAttribute("aria-pressed", String(b.dataset.tool === name));
    for (const b of all("[data-cam=ink]")) b.setAttribute("aria-pressed", String(b.dataset.ink === ink));
  }

  const lastSticker = () => shot?.selected && shot.edit.marks.includes(shot.selected) ? shot.selected : [...(shot?.edit?.marks ?? [])].reverse().find((m) => m.type === "sticker");
  const resize = (factor, from) => {
    const s = lastSticker();
    if (!s) return;
    s.size = Math.min(0.7, Math.max(0.06, (from ?? s.size) * factor));
    repaintSoon();
  };

  // La foto terminada a tamaño completo. La de la galería sin retoques se manda tal cual, con sus metadatos.
  function finalFile() {
    const e = shot.edit;
    if (shot.original && e.filter === "normal" && e.light === 1 && e.frame === "none" && !e.stamp && !e.marks.length) return { file: shot.original, original: true };
    const out = compose(filtered(shot.base, e.filter, e.light, MAX_SIDE), e, info());
    return { file: new File([jpegBlob(out)], fileName("jpg"), { type: "image/jpeg" }), original: false };
  }

  function download() {
    const file = shot.kind === "video" ? new File([shot.blob], fileName(shot.blob.type === "video/mp4" ? "mp4" : "webm"), { type: shot.blob.type }) : finalFile().file;
    const link = () => {
      const url = URL.createObjectURL(file);
      Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      hint("Guardado en Descargas.", 2500);
    };
    // En el móvil la hoja de compartir permite «Guardar imagen» en la galería.
    if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) navigator.share({ files: [file] }).catch((err) => err.name !== "AbortError" && link());
    else link();
  }

  async function use() {
    const caption = el(".cam-caption").value.trim();
    const button = el("[data-cam=use]");
    button.disabled = true;
    if (shot.kind === "video") {
      const { blob, seconds, id } = shot;
      button.textContent = "Enviando…";
      try {
        await onVideo({ blob, seconds, id, caption });
        close();
      } catch (err) {
        console.warn("Vídeo:", err.message || err);
        if (closed) return;
        hint("No se pudo enviar. Puedes reintentarlo o guardarlo en el móvil.");
        button.textContent = "Reintentar";
        button.disabled = false;
      }
      return;
    }
    try {
      const { file, original } = finalFile();
      const where = shot.at && !original ? { lat: Number(shot.at.lat.toFixed(6)), lng: Number(shot.at.lng.toFixed(6)) } : {};
      const data = { file, caption, surprise: el(".cam-surprise").checked, ...(!original && { taken_at: shot.takenAt }), ...where };
      close();
      onUse(data);
    } catch (err) {
      hint(err.message || "No se pudo preparar la foto.", 3500);
      button.disabled = false;
    }
  }

  // La selección tiene que abrirse dentro del propio toque: algunos navegadores lo exigen.
  async function fromGallery() {
    const [file] = await pickFiles();
    if (!file || closed) return;
    if (file.type === "image/gif") {
      close();
      return onUse({ file, caption: "", surprise: false });
    }
    try {
      hint("Abriendo la foto…");
      const image = await decodePhoto(file);
      const base = crop(image, { max: MAX_SIDE });
      image.close?.();
      const meta = await readMetadata(file);
      const at = Number.isFinite(meta.lat) ? { lat: meta.lat, lng: meta.lng } : null;
      if (!closed) review({ kind: "photo", base, original: file, at, takenAt: meta.taken_at });
    } catch (err) {
      hint(err.message || "No se pudo abrir esa foto.", 3500);
    }
  }

  const discard = () => {
    if (shot?.url) URL.revokeObjectURL(shot.url);
    shot = null;
    el(".cam-clip").pause();
    el(".cam-clip").removeAttribute("src");
  };

  function close() {
    if (closed) return;
    closed = true;
    finishRecording();
    stop();
    discard();
    cancelAnimationFrame(frameRequest);
    clearTimeout(hintTimer);
    resizing.disconnect();
    window.removeEventListener("devicemotion", onMotion);
    document.removeEventListener("visibilitychange", onHide);
    if (dialog.open) dialog.close();
    dialog.remove();
    open = null;
  }
  const onHide = () => {
    if (document.hidden) {
      if (recording) finishRecording();
      stop();
    } else if (!shot) start();
  };

  // ---------- gestos sobre la imagen ----------

  const pointers = new Map();
  let gesture = null, lastTap = 0;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  // Punto del toque sobre la foto, de 0 a 1 (descontando el marco).
  const onPhoto = (event) => {
    const canvas = el(".cam-shot"), box = canvas.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * canvas.width, py = ((event.clientY - box.top) / box.height) * canvas.height;
    return [(px - shot.inner.x) / shot.inner.w, (py - shot.inner.y) / shot.inner.h];
  };

  stage.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button, input, .cam-clip") || shot?.kind === "video") return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stage.setPointerCapture?.(event.pointerId);
    if (pointers.size === 2) {
      if (gesture?.stroke) shot.edit.marks.splice(shot.edit.marks.indexOf(gesture.stroke), 1); // era un pellizco, no un trazo
      gesture = { pinch: spread() || 1, zoom: view.zoom, size: lastSticker()?.size };
      return;
    }
    gesture = { x: event.clientX, y: event.clientY };
    if (!shot) return;
    const [x, y] = onPhoto(event);
    if (panel === "draw") {
      gesture.stroke = { type: "stroke", color: ink, points: [[x, y]] };
      shot.edit.marks.push(gesture.stroke);
    } else {
      const { w, h } = shot.inner, unit = Math.min(w, h);
      gesture.drag = [...shot.edit.marks].reverse().find((m) => m.type === "sticker" && Math.hypot((m.x - x) * w, (m.y - y) * h) < m.size * unit * 0.7);
      if (gesture.drag) shot.selected = gesture.drag;
    }
    repaintSoon();
  });
  stage.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId) || !gesture) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture.pinch) {
      if (pointers.size < 2) return;
      const factor = spread() / gesture.pinch;
      return shot ? resize(factor, gesture.size) : setZoom(gesture.zoom * factor);
    }
    if (!shot) return;
    const [x, y] = onPhoto(event);
    if (gesture.stroke) gesture.stroke.points.push([x, y]);
    else if (gesture.drag) Object.assign(gesture.drag, { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) });
    else return;
    repaintSoon();
  });
  const release = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    const done = gesture;
    if (!pointers.size) gesture = null;
    if (!done || done.pinch || shot || busy || recording || event.type === "pointercancel") return;
    const dx = event.clientX - done.x, dy = event.clientY - done.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) {
      if (view.mode !== "video") stepFilter(dx < 0 ? 1 : -1);
    } else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      const now = performance.now();
      if (now - lastTap < 300) flip();
      else focusAt(event);
      lastTap = now;
    }
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  // ---------- botones ----------

  const actions = {
    shoot,
    flip,
    close,
    use,
    save: download,
    gallery: fromGallery,
    flash: () => ((view.flash = !view.flash), paint()),
    grid: () => ((view.grid = !view.grid), save(), paint()),
    mirror: () => ((view.mirror = !view.mirror), save(), paint()),
    level: () => setLevel(!view.level),
    timer: () => ((view.timer = view.timer === 0 ? 3 : view.timer === 3 ? 10 : 0), save(), paint()),
    format() {
      const keys = Object.keys(RATIOS);
      if (view.mode === "collage") view.strip = !view.strip;
      else view.ratio = keys[(keys.indexOf(view.ratio) + 1) % keys.length];
      save();
      paint();
    },
    more(button) {
      const tray = el(".cam-tray");
      tray.hidden = !tray.hidden;
      button.setAttribute("aria-expanded", String(!tray.hidden));
      layout();
    },
    stamp() {
      if (shot?.edit) {
        shot.edit.stamp = !shot.edit.stamp;
        repaintSoon();
      } else {
        view.stamp = !view.stamp;
        save();
      }
      paint();
    },
    fx(button) {
      const strip = el(".cam-live .cam-filters");
      strip.hidden = !strip.hidden;
      button.setAttribute("aria-expanded", String(!strip.hidden));
      if (!strip.hidden) fillFilters(strip, video, { zoom: digital(), mirror: view.facing === "user" });
      paint();
    },
    filter(button) {
      if (shot?.edit) {
        shot.edit.filter = button.dataset.f;
        repaintSoon();
      } else {
        view.filter = button.dataset.f;
        save();
      }
      paint();
    },
    mode(button) {
      const next = button.dataset.mode;
      if (next === view.mode) return;
      const restart = next === "video" || view.mode === "video"; // el vídeo necesita micrófono
      view.mode = next;
      if (restart) view.zoom = 1;
      hint({ photo: "", video: "Toca para grabar, hasta 1 minuto", duo: "Las dos cámaras en una foto", collage: "4 fotos seguidas" }[next], 2200);
      paint();
      if (restart) start();
    },
    zoom(button) {
      const z = Number(button.dataset.z);
      const lens = z === 0.5 ? ultraWide : null;
      view.zoom = Math.max(1, z);
      if (lens === view.lens) return setZoom(view.zoom);
      view.lens = lens;
      paint();
      start();
    },
    system() {
      const picking = pickFiles({ camera: true });
      close();
      picking.then(([file]) => file && onUse({ file, caption: "", surprise: false }));
    },
    tool: (button) => openPanel(panel === button.dataset.tool ? null : button.dataset.tool),
    ink(button) {
      ink = button.dataset.ink;
      openPanel("draw");
    },
    sticker(button) {
      const n = shot.edit.marks.filter((m) => m.type === "sticker").length;
      shot.selected = { type: "sticker", emoji: button.dataset.s, x: 0.5 + ((n % 3) - 1) * 0.18 * Number(n > 0), y: 0.4 + (n % 4) * 0.08, size: 0.2 };
      shot.edit.marks.push(shot.selected);
      repaintSoon();
    },
    bigger: () => resize(1.25),
    smaller: () => resize(0.8),
    undo() {
      shot.edit.marks.pop();
      repaintSoon();
    },
    frame(button) {
      shot.edit.frame = button.dataset.frame;
      repaintSoon();
    },
    retake() {
      discard();
      dialog.classList.remove("reviewing", "is-video");
      el("[data-cam=shoot]").disabled = true;
      paint();
      start();
    },
  };

  dialog.addEventListener("close", close);
  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-cam]");
    if (!button) return;
    const name = button.dataset.cam;
    // Mientras dispara o graba solo valen cerrar y el obturador.
    if ((busy || recording) && name !== "close" && name !== "shoot") return;
    actions[name]?.(button);
  });
  el(".cam-light").addEventListener("input", (event) => {
    if (!shot?.edit) return;
    shot.edit.light = Number(event.target.value);
    repaintSoon();
  });
  el(".cam-exposure").addEventListener("input", (event) => {
    track?.applyConstraints({ advanced: [{ exposureMode: "continuous", exposureCompensation: Number(event.target.value) }] }).catch(() => {});
  });
  document.addEventListener("visibilitychange", onHide);
  const resizing = new ResizeObserver(layout);
  open = { close };
  dialog.showModal();
  resizing.observe(stage);
  paint();
  start();
}

export const closeCamera = () => open?.close();
