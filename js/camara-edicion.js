// Composición de las fotos de la cámara sobre <canvas>: recorte, dúo, collage, luz, filtro, dibujo, stickers, sello y marcos.
// Sin interfaz: camara.js decide cuándo se llama. Las posiciones de dibujo y stickers van de 0 a 1 sobre la foto, así la
// vista previa pequeña y la foto final a tamaño completo quedan iguales.
import { applyFilter } from "./camara-filtros.js";

export const STICKERS = ["😎", "🌴", "🐊", "🦩", "☀️", "🌊", "🍹", "🍦", "❤️", "😂", "🔥", "✈️", "🎉", "👑"];
export const INKS = ["#ffffff", "#111111", "#ef4444", "#facc15", "#38bdf8", "#f472b6"];
export const FRAMES = [["none", "Sin marco"], ["polaroid", "Polaroid"], ["postal", "Postal"]];

const newCanvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const paper = (canvas) => canvas.getContext("2d", { willReadFrequently: true });
const size = (s) => [s.videoWidth || s.naturalWidth || s.width, s.videoHeight || s.naturalHeight || s.height];

// Recorte centrado a la proporción `ar` (ancho/alto), con zoom digital y espejo opcional.
export function crop(source, { ar, zoom = 1, mirror = false, max = 2560 }) {
  const [vw, vh] = size(source);
  let w = vw, h = ar ? vw / ar : vh;
  if (h > vh) [w, h] = [vh * ar, vh];
  w /= zoom;
  h /= zoom;
  const ratio = Math.min(1, max / Math.max(w, h));
  const canvas = newCanvas(w * ratio, h * ratio);
  const g = paper(canvas);
  if (mirror) {
    g.translate(canvas.width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(source, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Dúo: la foto principal con la otra cámara en una ventanita arriba a la izquierda.
export function duo(main, other) {
  const canvas = newCanvas(main.width, main.height);
  const g = paper(canvas);
  g.drawImage(main, 0, 0);
  const short = Math.min(main.width, main.height);
  const w = short * 0.36, h = w * Math.min(1.34, other.height / other.width);
  const gap = short * 0.035, radius = short * 0.04, border = Math.max(3, short * 0.008);
  const cut = crop(other, { ar: w / h });
  g.save();
  g.beginPath();
  g.roundRect ? g.roundRect(gap, gap, w, h, radius) : g.rect(gap, gap, w, h);
  g.clip();
  g.drawImage(cut, gap, gap, w, h);
  g.restore();
  g.strokeStyle = "#fff";
  g.lineWidth = border;
  g.beginPath();
  g.roundRect ? g.roundRect(gap, gap, w, h, radius) : g.rect(gap, gap, w, h);
  g.stroke();
  return canvas;
}

// Collage de 4: cuadrícula 2×2 o tira vertical de fotomatón.
export function collage(shots, style = "grid") {
  const strip = style === "strip";
  const w = Math.round(shots[0].width / 2), h = Math.round(shots[0].height / 2);
  const gap = Math.max(8, Math.round(w / 30));
  const cols = strip ? 1 : 2, rows = Math.ceil(shots.length / cols);
  const canvas = newCanvas(w * cols + gap * (cols + 1), h * rows + gap * (rows + 1));
  const g = paper(canvas);
  g.fillStyle = strip ? "#111" : "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  shots.forEach((s, i) => g.drawImage(s, gap + (i % cols) * (w + gap), gap + Math.floor(i / cols) * (h + gap), w, h));
  return canvas;
}

// La foto con filtro y luz, a lo sumo de `max` de lado. Es la parte cara: camara.js la guarda y solo la rehace al cambiar.
export function filtered(base, filter, light = 1, max = 2560) {
  const ratio = Math.min(1, max / Math.max(base.width, base.height));
  const canvas = newCanvas(base.width * ratio, base.height * ratio);
  const g = paper(canvas);
  g.drawImage(base, 0, 0, canvas.width, canvas.height);
  if (filter !== "normal" || light !== 1) {
    const pixels = g.getImageData(0, 0, canvas.width, canvas.height);
    applyFilter(pixels.data, filter, light);
    g.putImageData(pixels, 0, 0);
  }
  return canvas;
}

function drawMarks(g, marks, w, h) {
  const unit = Math.min(w, h);
  for (const m of marks) {
    if (m.type === "stroke") {
      g.strokeStyle = m.color;
      g.lineWidth = unit * 0.014;
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      m.points.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
      if (m.points.length === 1) g.lineTo(m.points[0][0] * w + 0.1, m.points[0][1] * h);
      g.stroke();
    } else {
      g.font = `${m.size * unit}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#000";
      g.fillText(m.emoji, m.x * w, m.y * h);
      g.textAlign = "start";
    }
  }
}

function drawStamp(g, text, w, h) {
  const px = Math.max(14, Math.round(Math.min(w, h) / 26));
  g.font = `700 ${px}px system-ui, sans-serif`;
  const width = Math.min(g.measureText(text).width, w - px * 3);
  g.fillStyle = "rgba(0,0,0,.45)";
  g.beginPath();
  g.roundRect ? g.roundRect(px * 0.6, h - px * 2.4, width + px, px * 1.8, px * 0.6) : g.rect(px * 0.6, h - px * 2.4, width + px, px * 1.8);
  g.fill();
  g.fillStyle = "#fff";
  g.textBaseline = "middle";
  g.fillText(text, px * 1.1, h - px * 1.5, width);
}

export const stampText = ({ place, date }) => (place ? `📍 ${place} · ${date}` : date);

// Foto lista: dibujo, stickers, sello y marco sobre una ya filtrada. `canvas.inner` dice dónde quedó la foto dentro del marco.
export function compose(photo, { marks = [], stamp = false, frame = "none" }, info = {}) {
  const w = photo.width, h = photo.height, unit = Math.min(w, h);
  const side = frame === "polaroid" ? unit * 0.055 : frame === "postal" ? unit * 0.035 : 0;
  const foot = frame === "polaroid" ? unit * 0.2 : side;
  const canvas = newCanvas(w + side * 2, h + side + foot);
  const g = paper(canvas);
  if (frame !== "none") {
    g.fillStyle = frame === "polaroid" ? "#fdfcf8" : "#fff7e6";
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  g.save();
  g.translate(Math.round(side), Math.round(side));
  g.drawImage(photo, 0, 0);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  drawMarks(g, marks, w, h);
  if (stamp && frame === "none") drawStamp(g, stampText(info), w, h);
  if (frame === "postal") {
    const px = unit * 0.105;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.lineJoin = "round";
    g.strokeStyle = "rgba(0,0,0,.45)";
    g.fillStyle = "#fff";
    for (const [text, y, f] of [["Saludos desde", h - px * 1.75, 0.55], [info.place || "Florida", h - px * 0.6, 1]]) {
      g.font = `italic 800 ${px * f}px Georgia, serif`;
      g.lineWidth = px * f * 0.12;
      g.strokeText(text, w / 2, y, w * 0.92);
      g.fillText(text, w / 2, y, w * 0.92);
    }
  }
  g.restore();
  if (frame === "polaroid") {
    g.fillStyle = "#3b3a36";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `600 ${unit * 0.052}px "Marker Felt", "Comic Sans MS", cursive`;
    g.fillText(stamp ? stampText(info) : info.place || info.date || "", canvas.width / 2, h + side + foot / 2, w * 0.95);
  }
  canvas.inner = { x: Math.round(side), y: Math.round(side), w, h };
  return canvas;
}
