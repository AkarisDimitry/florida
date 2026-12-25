// Álbum del viaje en PDF (jsPDF, cargado solo al exportar), con aire de libro de recortes. Cada página lleva una lámina pintada en
// un canvas (fondo temático, fotos con formas, cinta y pegatinas: js/pdf-arte.js) y, encima, el texto vectorial (seleccionable) y los
// enlaces. Todo se monta en el navegador y se descarga directo.
import { photoBlob } from "./fotos-cache.js";
import { state } from "./state.js";
import { toast, hideToast, slug, download, hasCoords, money, formatKm, formatTemp, utc, sleep, safeFormat, $ } from "./util.js";
import { settings } from "./settings.js";
import { loadWeather, describeWeather } from "./weather.js";
import { cityName, nearbyWiki } from "./places.js";
import { analyzeDays, nightlyStory } from "./viaje-auto.js";
import { loadMemories, memories } from "./memorias.js";
import { buildAlbum } from "./album.js";
import { mapImage } from "./mapimage.js";
import { fetchRoadRoute } from "./geo.js";
import { routePlan, dayTargets } from "./trip.js";
import { CATEGORIES } from "./categorias.js";
import * as arte from "./pdf-arte.js";
import { timelinePages, calendarPages, boardingPasses } from "./pdf-cronologia.js";
import { Pages, W, H, M, CW, PT, rgb, latin, when, mapsUrl, love } from "./pdf-paginas.js";

const JSPDF = "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js";
const LIMIT = H - 20; // por debajo no se escribe: ahí va el pie
const C = { ink: "#22334d", muted: "#485c73", line: "#d7dfe6", soft: "#f5f6fa", brand: "#226264", brand2: "#76516c", gold: "#db821a", white: "#ffffff", paper: "#fffaf2" };
const P = ["#cceee3","#ffdbcc","#e4def9","#cfeaf9","#fbe9b4","#fad8e6"];
const BARS = ["#ab9ad7","#e8b069","#67bbae","#df8ca0","#82b4db","#90bc81"];
const CATEGORY_INK = new Map(CATEGORIES.map(({key},i)=>[key,["#e5b877","#e7898a","#a794d6","#77acd3","#59ac99","#8eba70","#df96bb","#a4b3c7"][i]]));

const fullDate = new Intl.DateTimeFormat("es", { timeZone:"UTC", day: "numeric", month: "long", year: "numeric" });
const monthShort = new Intl.DateTimeFormat("es", { month: "short", timeZone: "UTC" });
const BOTTOM_MESA = H - 20;
const capDay = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: "UTC" });
const coords = (o) => `${o.lat.toFixed(5)}, ${o.lng.toFixed(5)}`;

async function loadJsPdf() {
  if (!window.jspdf) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = JSPDF;
      script.onload = resolve;
      script.onerror = () => reject(new Error("No se pudo cargar el generador de PDF. Revisa la conexión."));
      document.head.append(script);
    });
  }
  return window.jspdf.jsPDF;
}

// ---------- imágenes ----------

// Reducida y comprimida: con cientos de fotos no cabrían todas descomprimidas en la memoria de un teléfono.
async function loadPhoto(image, maxSide, quality, asData = false) {
  const blob = typeof image === "string" ? await (await fetch(image)).blob() : await photoBlob(image);
  const source = await createImageBitmap(blob);
  const ratio = Math.min(1, maxSide / Math.max(source.width, source.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(source.width * ratio), height: Math.round(source.height * ratio) });
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close?.();
  const size = { w: canvas.width, h: canvas.height };
  if (asData) return { ...size, data: canvas.toDataURL("image/jpeg", quality) };
  return { ...size, blob: await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no se pudo preparar la foto"))), "image/jpeg", quality)) };
}

// Tipografías propias del álbum (fuentes/album, licencia OFL): a mano, titulares redondeados y texto.
const FONTS = [["mano", "normal", "mano"], ["titulo", "normal", "titulo"], ["texto", "normal", "texto"], ["texto", "bold", "texto-negrita"]];
let fontData;
async function loadFonts() {
  fontData ||= Promise.all(FONTS.map(async ([family, style, file]) => {
    const response = await fetch(new URL(`../fuentes/album/${file}.ttf`, import.meta.url));
    if (!response.ok) throw new Error("No se pudieron cargar las letras del álbum. Revisa la conexión.");
    const buffer = await response.arrayBuffer();
    if (family === "titulo") document.fonts.add(await new FontFace("AlbumTitulo", buffer.slice(0)).load());
    let binary = "";
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { family, style, file: `${file}.ttf`, base64: btoa(binary) };
  }));
  fontData.catch(() => (fontData = null)); // sin conexión: se vuelve a intentar la próxima vez
  return fontData;
}

async function mapPicture(url) {
  const image = Object.assign(new Image(), { src: url });
  await image.decode();
  return image;
}

const emojiCache = new Map();
function emojiPng(emoji) {
  if (!emojiCache.has(emoji)) {
    const canvas = Object.assign(document.createElement("canvas"), { width: 96, height: 96 });
    const g = canvas.getContext("2d");
    g.font = "74px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(emoji, 48, 52);
    emojiCache.set(emoji, canvas.toDataURL("image/png"));
  }
  return emojiCache.get(emoji);
}

// ---------- el libro ----------

class Book extends Pages {
  constructor(jsPDF, fonts, album, maps, images, { opts, wiki, dpi }) {
    super(jsPDF, fonts, images, dpi);
    this.album = album;
    this.maps = maps;
    this.opts = opts;
    this.wiki = wiki;
    this.y = M;
    this.context = ""; // texto del encabezado de las páginas siguientes
    this.contents = [];
    this.dayLinks = new Map();
    this.dayPages = new Map();
    this.calendarLinks = [];
    this.accent = P[0];
    this.sectionTitle = "Álbum de viaje";
  }

  // Al terminar una hoja de lista con mucho papel en blanco, se recorta el papel donde acaba el texto y vuelve a asomar el fondo.
  settle() {
    const flow = this.flow, y = this.y + 9;
    this.flow = null;
    if (!flow || flow.page !== this.pageNumber || H - 18 - y < 44) return;
    const art = this.start({ on: flow.page, theme: flow.theme, seed: `${flow.seed}bis` }), { g, r } = art;
    g.save();
    g.beginPath();
    g.rect(0, y - 6, W, H);
    g.clip();
    arte.note(g, "torn", 7, 14, W - 14, y - 14, "rgba(255,254,250,.96)", r);
    g.restore();
    art.busy.push({ x0: 0, y0: 0, x1: W, y1: y + 3 });
    this.finish(art, { stickers: 7, doodles: 6, whisper: true, from: y - 6 });
  }
  start(options) {
    this.settle();
    return super.start(options);
  }

  // Hoja para listas y tablas: fondo pintado como las demás y, encima, un papel claro donde se escribe.
  page(label = this.context) {
    const names = ["cuaderno", "acuarela", "kraft", "retro", "mar", "arte", "comida", "camino", "naturaleza", "magia"].filter((n) => n !== this.theme);
    const theme = names.sort((a, b) => (this.themesUsed.get(a) ?? 0) - (this.themesUsed.get(b) ?? 0))[0];
    this.themesUsed.set(theme, (this.themesUsed.get(theme) ?? 0) + 1);
    const seed = `${this.sectionTitle}${label}`, art = this.start({ theme, seed });
    const { g, r, t } = art;
    arte.note(g, "torn", 7, 14, W - 14, H - 32, "rgba(255,254,250,.9)", r);
    arte.tape(g, W / 2 + r(-40, 40), 14.5, 34, r(-3, 3), arte.blend(t.a, "#ffffff", 0.2), r);
    const list = r.shuffle(t.stickers);
    [[W - 9, 19], [8, 25], [W - 8, H - 27], [9, H - 26]].forEach(([x, y], i) => arte.sticker(g, list[i], x, y, i % 2 ? 11 : 14, r(-18, 18)));
    const head = [this.sectionTitle, label !== this.sectionTitle ? label : ""].filter(Boolean).join("  ·  ");
    arte.wash(g, 13, 4, this.width(latin(head), "bold", 8.5) + 6, 7, "cuaderno", 0.8);
    art.ops.push(() => this.tag(head, 16, 8.8, 8.5, C.brand));
    this.finish(art, { stickers: 0, doodles: 0 });
    this.flow = { page: this.pageNumber, theme, seed };
    this.y = M + 9;
  }

  need(h) {
    if (this.y + h > LIMIT) this.page();
  }

  // Párrafo con saltos de línea y de página automáticos.
  text(str, { size = 10, style = "normal", color = C.ink, x = M, w = CW, lh = 1.4, gap = 1.2 } = {}) {
    const d = this.doc;
    this.font(style);
    d.setFontSize(size);
    this.ink(color);
    const lineH = size * PT * lh;
    const lines = d.splitTextToSize(latin(str), w);
    for (const line of lines) {
      this.need(lineH);
      d.text(line, x, this.y + size * PT * 0.85);
      this.y += lineH;
    }
    this.y += gap;
    return lines.length;
  }

  heading(str, { size = 18, color = C.ink } = {}) {
    this.need(size * PT * 2 + 6);
    // Trazo de rotulador detrás del título.
    this.fill(this.accent);
    this.doc.roundedRect(M - 1, this.y + size * PT * 0.62, Math.min(CW, this.width(latin(str), "title", size) + 5), size * PT * 0.5, 1.8, 1.8, "F");
    this.text(str, { size, style: "title", color, x: M + 1, w: CW - 2, gap: 4 });
  }

  subheading(str) {
    this.y += 2;
    this.text(str.toUpperCase(), { size: 8.5, style: "bold", color: C.muted, gap: 1.6 });
  }

  // Línea de datos con piezas: texto, { url, text } (enlace) o { stars }.
  meta(parts, { x = M, w = CW, size = 8.8 } = {}) {
    const d = this.doc;
    this.font("normal");
    d.setFontSize(size);
    const lineH = size * PT * 1.6;
    this.need(lineH);
    const sep = "  ·  ";
    let cx = x;
    parts.forEach((part, i) => {
      const text = typeof part === "string" ? latin(part) : latin(part.text ?? "");
      const itemW = part.stars ? 5 * 4.1 : d.getTextWidth(text);
      const sepW = i && cx > x ? d.getTextWidth(sep) : 0;
      if (cx > x && cx + sepW + itemW > x + w) {
        this.y += lineH;
        this.need(lineH);
        cx = x;
      } else if (sepW) {
        this.ink(C.line);
        d.text(sep, cx, this.y + size * PT * 0.95);
        cx += sepW;
      }
      if (part.stars) cx += this.stars(cx, this.y + lineH / 2 - 0.2, part.stars);
      else {
        this.font("normal");
        d.setFontSize(size);
        this.ink(part.url ? C.brand : C.muted);
        d.text(text, cx, this.y + size * PT * 0.95);
        if (part.url) d.link(cx, this.y, itemW, lineH, { url: part.url });
        cx += itemW;
      }
    });
    this.y += lineH + 0.8;
  }

  // ---------- páginas ----------

  tag(str, x, y, size=10, color=C.ink, align="left", width=CW, style="bold") {
    const d = this.doc;
    let value = latin(str).replace(/\n/g, " ");
    this.ink(color);
    this.font(style);
    d.setFontSize(size);
    if (d.getTextWidth(value) > width) {
      d.setFontSize(Math.max(7, size * width / d.getTextWidth(value)));
      if (d.getTextWidth(value) > width) value = d.splitTextToSize(value, width - 3)[0] + "…";
    }
    d.text(value, x, y, {align});
  }

  async cover() {
    const { trip, stats, perDay, cover } = this.album;
    const cities = [...new Set(perDay.map((r)=>r.city).filter(Boolean))];
    const dest = trip.destination && trip.destination !== "Destino por definir" ? trip.destination : cities.join("  /  ");
    const art = this.start({ on: 1, seed: trip.name, theme: "playa" });
    const { g, r, t } = art;
    const photos = cover.filter((p) => this.images.has(p.id)).slice(0, 5), bitmaps = await this.decode(photos);
    // Título grande, a mano alzada.
    const name = latin(trip.name || "Nuestro viaje");
    let size = 58;
    while (size > 24 && this.width(name, "title", size) > CW - 6) size -= 2;
    this.font("title", size);
    const title = this.doc.splitTextToSize(name, CW - 4).slice(0, 2), step = size * PT * 1.1;
    const y0 = 30, bottom = y0 + step * title.length;
    title.forEach((row, i) => arte.marker(g, 105 - this.width(row, "title", size) / 2, y0 + step * i + size * PT * 0.72, this.width(row, "title", size), t.a, r));
    art.busy.push({ x0: 10, y0: 10, x1: 200, y1: bottom + 22 });
    art.ops.push(() => {
      this.spin("el álbum de nuestro viaje", 105, 18, -2, { size: 22, color: t.ink });
      title.forEach((row, i) => this.spin(row, 105, y0 + step * (i + 0.42), 0, { style: "title", size, color: t.title }));
      if (dest) this.spin(dest, 105, bottom + 7, 0, { style: "title", size: 15, color: t.ink });
      if (trip.start && trip.end) this.spin(`${fullDate.format(utc(trip.start))} – ${fullDate.format(utc(trip.end))}`, 105, bottom + 14.5, 0, { style: "normal", size: 11, color: t.ink });
    });
    const top = bottom + 21, box = { x: 11, y: top, w: 188, h: 226 - top };
    if (photos.length) this.paste(art, photos, arte.collage(photos.map((p) => this.aspect(p) * 0.94), box, r, 300).cells, bitmaps);
    else {
      arte.sticker(g, "🏝️", 105, top + box.h / 2, 78, -4);
      art.busy.push({ x0: 60, y0: top + 20, x1: 150, y1: top + box.h - 20 });
    }
    if (trip.start) {
      const day = new Date(utc(trip.start));
      arte.postmark(g, 176, 244, 15, (dest || trip.name).split(/[/,(]/)[0].trim(), [String(day.getUTCDate()), monthShort.format(day)], t.title);
      art.busy.push({ x0: 158, y0: 227, x1: 206, y1: 262 });
    }
    // Las cifras, en etiquetas de papel.
    const facts = [[stats.tripDays || stats.days, "días"], [stats.activities, "planes"], [stats.photos, "fotos"], [stats.km ? formatKm(stats.km) : stats.places, stats.km ? "de itinerario" : "lugares"]];
    facts.forEach(([v, label], i) => {
      const x = 29 + i * 36.5, y = 243 + (i % 2) * 4, turn = r(-5, 5);
      arte.blot(g, x, y, 17, 12.5, arte.blend([t.c, t.b, t.a, "#c6a4f5"][i], "#ffffff", 0.45), r);
      art.busy.push({ x0: x - 18, y0: y - 14, x1: x + 18, y1: y + 14 });
      art.ops.push(() => {
        this.spin(String(v), x, y - 2.2, turn, { style: "title", size: 19, color: C.ink, width: 30 });
        this.spin(label, x, y + 5, turn, { size: 13.5, color: C.ink, width: 30 });
      });
    });
    const authors = stats.authors.length ? `por ${stats.authors.length > 1 ? `${stats.authors.slice(0, -1).join(", ")} y ${stats.authors.at(-1)}` : stats.authors[0]}` : "";
    arte.wash(g, 30, 264, 150, 16, "playa", 0.75);
    art.busy.push({ x0: 24, y0: 260, x1: 186, y1: 292 });
    art.ops.push(() => {
      if (authors) this.spin(authors, 105, 269, -1, { size: 21, color: t.ink, width: 142 });
      this.spin("abrir el índice", 105, 279, 0, { style: "bold", size: 10, color: t.title });
      this.doc.link(65, 274, 80, 10, { pageNumber: 2 });
    });
    this.finish(art, { stickers: 8, foot: false });
    for (const b of bitmaps.values()) b.close?.();
  }

  async section(title, subtitle, emoji, draw) {
    this.accent = P[this.contents.length % P.length];
    this.sectionTitle = title;
    const page = this.pageNumber + 1;
    await draw();
    if (page <= this.doc.getNumberOfPages()) this.contents.push({title,subtitle,emoji,page,color:this.accent});
  }

  // El índice, como un tablón con un papelito por sección. La página 2 se dejó en blanco: se pinta cuando ya se sabe dónde empieza todo.
  contentsPage() {
    const art = this.start({ on: 2, theme: "cuaderno", seed: "indice" }), { g, r, t } = art;
    const n = this.contents.length, step = Math.min(31, 212 / n), h = step - 6;
    arte.marker(g, 18, 31, 62, "#ffd166", r);
    arte.wash(g, 18, 36, 150, 7, "cuaderno", 0.8);
    art.busy.push({ x0: 10, y0: 10, x1: 172, y1: 46 });
    art.ops.push(() => {
      this.spin("Índice", 18, 25, 0, { style: "title", size: 40, color: t.title, align: "left" });
      this.spin("Tocá un papelito para ir a esa parte. Desde el pie de cada página podés volver acá.", 19, 39.5, 0, { style: "normal", size: 10, color: t.ink, align: "left" });
    });
    this.contents.forEach(({ title, subtitle, emoji, page, color }, i) => {
      const x = i % 2 ? 22 : 13, y = 52 + i * step, w = 175;
      arte.note(g, "torn", x, y, w, h, color, r);
      arte.tape(g, x + r(24, w - 40), y, 24, r(-5, 5), arte.blend(r.pick([t.a, "#ffb3a7", "#ffd166", "#9fd8c4"]), "#ffffff", 0.1), r);
      arte.sticker(g, emoji, x + 14, y + h / 2, Math.min(17, h * 0.75), r(-10, 10));
      art.busy.push({ x0: x - 2, y0: y - 4, x1: x + w + 2, y1: y + h + 2 });
      art.ops.push(() => {
        this.spin(title, x + 28, y + h * 0.36, 0, { style: "title", size: 17, color: C.ink, align: "left" });
        this.spin(subtitle, x + 28, y + h * 0.72, 0, { style: "normal", size: 9.5, color: C.muted, align: "left", width: 122 });
        this.spin(`p. ${page}`, x + w - 7, y + h * 0.5, 0, { style: "title", size: 13, color: C.brand, align: "right" });
        this.doc.link(x, y, w, h, { pageNumber: page });
      });
    });
    const y = 53 + n * step;
    if (y < 262) {
      arte.wash(g, 16, y, 178, 11, "cuaderno", 0.8);
      art.busy.push({ x0: 12, y0: y - 2, x1: 198, y1: y + 14 });
      art.ops.push(() => this.write(this.lines([{ text: "Las distancias del itinerario son estimaciones entre paradas. Los importes de los planes y los gastos compartidos se muestran por separado para no contarlos dos veces.", size: 8.6, color: C.muted }], 174), 18, y + 1, C.muted));
    }
    this.finish(art, { stickers: 5, doodles: 8 });
  }

  insights() {
    const {perDay,photoIndex,ledger} = this.album;
    const info = analyzeDays(perDay,photoIndex.map((item)=>item.photo));
    const {mostPhotos,mostSpent,longest,busiest,sums,times} = info;
    const cards = [
      mostPhotos && ["MÁS FOTOS",mostPhotos.label,`${mostPhotos.photos} de ${sums.photos} fotos  ·  ${Math.round(100*mostPhotos.photos/sums.photos)} %`],
      mostSpent && [ledger?"MAYOR GASTO":"MAYOR COSTO PREVISTO",mostSpent.label,money.format(mostSpent.spent)],
      longest && ["RUTA MÁS LARGA",longest.label,formatKm(longest.km)],
      busiest && ["MÁS PLANES",busiest.label,`${busiest.plans} de ${sums.plans} planes`],
    ].filter(Boolean);
    if (!cards.length && !photoIndex.length) return;
    const d = this.doc;
    this.need(21+Math.ceil(cards.length/2)*31);
    this.y += 6;
    this.heading("El ritmo del viaje", {size:16});
    cards.forEach(([label,title,value],i)=>{
      const x=M+(i%2)*93, y=this.y+Math.floor(i/2)*31;
      this.fill(P[(i+2)%P.length]);
      d.roundedRect(x,y,89,27,3,3,"F");
      this.tag(label,x+5,y+7,8,C.muted);
      this.tag(title,x+5,y+15,13);
      this.tag(value,x+5,y+22,9.5,C.ink,"left",78,"normal");
    });
    this.y+=Math.ceil(cards.length/2)*31;
    if (sums.spent) this.text(`${ledger ? "Gasto compartido" : "Costo previsto"} medio por jornada registrada · ${money.format(info.avgSpent)}`,{size:10,color:C.brand,style:"bold"});
    if (!photoIndex.length) return;
    this.need(66);
    this.subheading("¿Cuándo sacamos más fotos?");
    const labels = ["00 – 06 h","06 – 12 h","12 – 18 h","18 – 24 h"];
    const max=Math.max(...times,1);
    for (const [i,n] of times.entries()) {
      this.tag(labels[i],M,this.y+5,9.5,C.ink);
      this.fill(C.soft);
      d.roundedRect(M+30,this.y,CW-49,6,2,2,"F");
      if (n) {
        this.fill(BARS[i]);
        const w=(CW-49)*n/max, r=Math.min(w/2,2);
        d.roundedRect(M+30,this.y,w,6,r,r,"F");
      }
      this.tag(n,W-M,this.y+5,10,C.ink,"right");
      this.y+=9;
    }
    this.text(`${info.located} % de las fotos tienen ubicación. Usamos la hora de la cámara o, si falta, la de subida en Florida.`,{size:9,color:C.muted});
  }

  memoryPiece(r) {
    const parts = [
      { text: "RECUERDO DE LA NOCHE", style: "bold", size: 8.5, color: "#8a5fd0" },
      { text: `${r.messages} ${r.messages === 1 ? "mensaje" : "mensajes"} en el chat`, size: 9, color: C.muted },
      r.route && { text: `${r.route.who} · ${formatKm(r.route.km)} en línea recta entre ${r.route.n} paradas según fotos y gastos.`, size: 9.5 },
      r.places.length && { text: `En las fotos · ${r.places.join(" / ")}`, size: 9.5 },
      ...r.quotes.map((q) => ({ text: `“${latin(q.body)}” — ${q.name || "Alguien"}`, style: "hand", size: 15 })),
    ].filter(Boolean);
    return { parts, photos: [], emoji: "🌙", kind: "bubble", hint: { text: "noche", hour: 22 } };
  }

  async otherNights() {
    const days = new Set(this.album.chapters.map((c) => c.day));
    const rows = this.album.recaps.filter((r) => !days.has(r.day)).reverse();
    if (!rows.length) return;
    const pieces = rows.map((r) => {
      const piece = this.memoryPiece(r);
      piece.parts.unshift({ text: fullDate.format(utc(r.day)), style: "title", size: 15 });
      return piece;
    });
    await this.compose(pieces, { seed: "noches", opener: this.banner("Más noches del viaje", "lo que se dijo cuando ya no había fotos") });
  }

  // Cabecera sencilla de una lámina: título a rotulador y una frase a mano.
  banner(title, line) {
    return {
      height: 48,
      draw: (art) => {
        const { g, r, t } = art, size = 34;
        const w = Math.min(CW, this.width(latin(title), "title", size));
        arte.wash(g, 16, 14, w + 4, 26, art.name, 0.4);
        arte.marker(g, 17, 27, w, t.b, r);
        art.busy.push({ x0: 8, y0: 8, x1: 24 + Math.max(w, Math.min(170, this.width(latin(line), "hand", 18))), y1: 45 });
        art.ops.push(() => {
          this.spin(title, 17, 22, 0, { style: "title", size, color: t.title, align: "left" });
          this.spin(line, 18, 36, -1, { size: 18, color: t.ink, align: "left", width: 170 });
        });
      },
    };
  }

  // Las cifras del viaje, como manchas de pintura de distintos tamaños, y el mapa pegado debajo.
  async statsPage() {
    const { stats, highlights, photoIndex, cover } = this.album;
    const tiles = [
      [String(stats.days), stats.days === 1 ? "día con recuerdos" : "días con recuerdos"],
      [String(stats.places), stats.places === 1 ? "lugar en el mapa" : "lugares en el mapa"],
      [String(stats.photos), stats.photosLocated ? `fotos (${stats.photosLocated} con ubicación)` : "fotos"],
      [stats.km ? formatKm(stats.km) : "-", stats.kmByRoad ? "itinerario por carretera" : "itinerario estimado"],
      [money.format(stats.spent), "costo de los planes"],
      [stats.foodPlaces ? String(stats.foodPlaces) : "-", stats.foodAverage ? `sitios para comer (media ${stats.foodAverage.toFixed(1).replace(".", ",")}/5)` : "sitios para comer"],
    ];
    const art = this.start({ theme: "arte", seed: "cifras" }), { g, r, t } = art, map = this.maps.get("overview");
    this.themesUsed.set("arte", 1);
    this.banner("El viaje en cifras", "todo lo que cabe en unos días").draw(art);
    const big = map ? 1 : 1.32, spots = [[42, 74, 33], [106, 68, 27], [168, 78, 31], [38, 126, 25], [100, 121, 32], [167, 131, 27]];
    const colors = r.shuffle(["#ffc2cd", "#bfe3ff", "#ffe29a", "#c9f0cf", "#e2d1fb", "#ffd3b8"]);
    tiles.forEach(([value, text], i) => {
      const [x, y0, s] = spots[i], y = 50 + (y0 - 42) * big, turn = r(-5, 5);
      arte.blot(g, x, y, s, s * 0.76 * (map ? 1 : 1.15), colors[i], r);
      art.busy.push({ x0: x - s, y0: y - s * 0.8, x1: x + s, y1: y + s * 0.8 });
      art.ops.push(() => {
        this.spin(value, x, y - s * 0.14, turn, { style: "title", size: s * 1.15, color: C.ink, width: s * 1.6 });
        this.font("hand", 14);
        this.doc.splitTextToSize(latin(text), s * 1.6).slice(0, 2).forEach((row, k) => this.spin(row, x, y + s * 0.22 + k * 5.2, turn, { size: 14, color: C.ink, width: s * 1.6 }));
      });
    });
    if (map) {
      const image = await mapPicture(map);
      const spec = { x: 105, y: 214, w: 158, h: 91, turn: -2.2, shape: "polaroid", seed: "mapa" };
      arte.framed(g, image, spec);
      arte.tape(g, 40, 170, 30, -38, "#ffd166", r);
      arte.tape(g, 166, 164, 30, 34, "#ff9fb0", r);
      art.busy.push({ x0: 22, y0: 162, x1: 188, y1: 276 });
      art.ops.push(() => this.spin("por acá anduvimos", 107, 267, -2.2, { size: 19, color: C.ink }));
    }
    this.finish(art, { stickers: 7, doodles: 7, whisper: true });

    const facts = [
      highlights.topFood && ["Lo más rico", `${highlights.topFood.title} (${highlights.topFood.rating}/5)`],
      highlights.busiest && ["El día más movido", `${highlights.busiest.title}: ${highlights.busiest.activities.length} actividades`],
      highlights.longest && ["La ruta más larga", `${highlights.longest.title} (${formatKm(highlights.longest.km)})`],
      highlights.priciest && ["El plan más caro", `${highlights.priciest.title} (${money.format(highlights.priciest.cost)})`],
      stats.comments && ["Se dijo de todo", `${stats.comments} ${stats.comments === 1 ? "comentario" : "comentarios"} en las actividades`],
    ].filter(Boolean);
    // La foto del viaje: la que más reacciones tiene (si nadie reaccionó todavía, una de la portada).
    const all = photoIndex.map((e) => e.photo).filter((p) => this.images.has(p.id));
    const best = [...all].sort((a, b) => love(b) - love(a))[0], loved = best ? love(best) : 0, photo = loved ? best : cover.find((p) => this.images.has(p.id));
    if (!photo && !facts.length) return;
    const parts = facts.flatMap(([title, text]) => [{ text: title, style: "hand", size: 16, color: "#c0446a", gap: 0 }, { text, size: 10, gap: 2.4 }]);
    const line = loved ? `${loved} ${loved === 1 ? "reacción" : "reacciones"} del grupo${photo.created_by_name ? `, y la sacó ${photo.created_by_name}` : ""}` : photo ? "de esas que hay que imprimir" : "lo mejor de cada cosa";
    await this.compose([{ parts, photos: photo ? [photo] : [], emoji: "🏆", hint: {} }], { seed: "mejor", hint: {}, opener: this.banner(photo ? "La foto del viaje" : "Destacados", line) });
  }

  // Una ficha por persona, con una foto suya y lo que más hizo.
  async crew() {
    const { perPerson, photoIndex } = this.album;
    const people = perPerson.map((p) => {
      const own = photoIndex.map((e) => e.photo).filter((x) => x.created_by_name === p.name && this.images.has(x.id));
      return { ...p, love: own.reduce((n, x) => n + love(x), 0), photo: [...own].sort((a, b) => love(b) - love(a))[0] };
    });
    if (!people.some((p) => p.photo)) return;
    const top = (key) => {
      const max = Math.max(...people.map((p) => p[key] || 0)), who = people.filter((p) => p[key] === max);
      return max > 0 && who.length === 1 ? who[0].name : "";
    };
    const roles = [["photos", "📸", "ojo de águila: quien más fotos sacó"], ["love", "💖", "imán de corazones"], ["comments", "💬", "la voz del grupo"], ["places", "🧭", "la brújula oficial"], ["audios", "🎙️", "la radio del viaje"], ["paid", "💳", "la billetera más generosa"]];
    const winners = roles.map(([key, emoji, text]) => ({ who: top(key), emoji, text })), spare = ["buena compañía, siempre", "el alma de la fiesta", "sin su risa no era lo mismo", "imprescindible en cada foto"];
    for (let i = 0, n; i < people.length; i += n) {
      n = this.share(people.length - i, 5);
      const group = people.slice(i, i + n), art = this.start({ seed: `equipo${i}`, theme: i ? undefined : "acuarela" }), { g, r, t } = art;
      const bitmaps = await this.decode(group.map((p) => p.photo).filter(Boolean));
      this.banner(i ? "Más del equipo" : "El equipo", "sin ellos, esto era solo un mapa").draw(art);
      const rowH = Math.min(74, 222 / group.length);
      group.forEach((p, k) => {
        const left = k % 2 === 0, y = 50 + k * rowH + rowH / 2, size = Math.min(rowH - 14, 58), x = left ? 50 : 160, image = p.photo && bitmaps.get(p.photo.id);
        const spec = { x, y, w: size * 1.12, h: size, turn: left ? -3 : 3, shape: ["scallop", "blob", "leaf", "stamp", "print"][k], seed: p.name };
        if (image) arte.framed(g, image, spec);
        else {
          arte.blot(g, x, y, size * 0.5, size * 0.46, arte.blend(t.b, "#ffffff", 0.3), r);
          arte.sticker(g, "😎", x, y, size * 0.6, -6);
        }
        art.busy.push({ photo: true, x0: x - size * 0.6, y0: y - size / 2, x1: x + size * 0.6, y1: y + size / 2 });
        const mine = winners.filter((w) => w.who === p.name).slice(0, 2);
        const say = mine.length ? mine : [{ emoji: "🫶", text: spare[(i + k) % spare.length] }];
        const count = (n, one, many) => n && `${n} ${n === 1 ? one : many}`;
        const facts = [count(p.photos, "foto", "fotos"), count(p.places, "lugar", "lugares"), count(p.comments, "comentario", "comentarios"), count(p.audios, "audio", "audios"), count(p.love, "reacción", "reacciones")].filter(Boolean).join("  ·  ");
        const rows = this.lines([{ text: p.name, style: "title", size: 22, color: t.title, gap: 1 }, ...say.map((w) => ({ text: w.text, style: "hand", size: 16, gap: 0.4 })), ...(facts ? [{ text: facts, size: 9, color: C.muted, gap: 0 }] : [])], 84);
        const h = this.height(rows), box = { x: left ? 92 : 20, y: y - h / 2, w: 98, h };
        this.card(art, rows, box, { emoji: say[0].emoji });
      });
      this.finish(art, { stickers: 6, whisper: true });
      for (const b of bitmaps.values()) b.close?.();
    }
  }

  // Última página: todas las fotos formando un corazón.
  async farewell() {
    const photos = this.album.photoIndex.map((e) => e.photo).filter((p) => this.images.has(p.id));
    if (photos.length < 3) return;
    const art = this.start({ theme: "noche", seed: "final" }), { g, r, t } = art;
    const { cells, cell } = arte.heartCells(photos.length, 105, 138, 172), chosen = r.shuffle(photos);
    let last = -1, image = null;
    // Se descomprimen de una en una: aquí pueden estar todas las del viaje.
    const slots = cells.map((at, i) => ({ at, i: i % chosen.length })).sort((a, b) => a.i - b.i);
    for (const { at, i } of slots) {
      if (i !== last) {
        image?.close?.();
        image = await createImageBitmap(this.images.get(chosen[i].id).blob);
        last = i;
      }
      arte.framed(g, image, { x: at[0], y: at[1], w: cell * 0.86, h: cell * 0.86, turn: r(-6, 6), shape: "tile", seed: String(i) });
    }
    image?.close?.();
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
    art.busy.push({ x0: Math.min(...xs) - cell / 2, y0: Math.min(...ys) - cell / 2, x1: Math.max(...xs) + cell / 2, y1: Math.max(...ys) + cell / 2 }, { x0: 20, y0: 14, x1: 190, y1: 48 }, { x0: 14, y0: 228, x1: 196, y1: 280 });
    const { authors } = this.album.stats;
    art.ops.push(() => {
      this.spin("Fin... por ahora", 105, 28, -2, { style: "title", size: 38, color: t.title });
      this.spin("cada foto de este corazón es un ratito juntos", 105, 42, -1, { size: 18, color: t.ink });
      authors.slice(0, 10).forEach((name, i, all) => {
        const cols = Math.min(all.length, 5), row = Math.floor(i / cols), wide = 172 / cols;
        this.spin(name, 105 + ((i % cols) - (Math.min(cols, all.length - row * cols) - 1) / 2) * wide, 238 + row * 13, [-5, 3, -2, 5, -4][i % 5], { size: 25, color: ["#ffd0dd", "#bfe8ff", "#ffe9a8", "#cdf3d2", "#e3d4ff"][i % 5], width: wide - 4 });
      });
      this.spin("¿y el próximo?", 105, 270, 0, { size: 20, color: t.title });
    });
    this.finish(art, { stickers: 6, doodles: 5 });
  }

  perPerson() {
    const list = this.album.perPerson;
    if (!list.length) return;
    const cols = [
      { title: "VIAJERO", x: 0, w: 46 },
      { title: "FOTOS", x: 46, w: 16, align: "right" },
      { title: "LUGARES", x: 62, w: 20, align: "right" },
      { title: "COMENT.", x: 82, w: 20, align: "right" },
      { title: "AUDIOS", x: 102, w: 18, align: "right" },
      { title: "PAGÓ", x: 120, w: 30, align: "right" },
      { title: "SALDO", x: 150, w: 32, align: "right" },
    ];
    const rows = list.map((p) => {
      const sign = p.balance > 0.004 ? "+" : p.balance < -0.004 ? "-" : "";
      return [p.name,p.photos,p.places,p.comments,p.audios,money.format(p.paid),sign+money.format(Math.abs(p.balance))];
    });
    this.table("Por persona","Aportes de cada viajero y balance de gastos compartidos.",cols,rows);
  }

  daySummary() {
    const days = this.album.perDay;
    if (!days.length) return;
    const rows = days.map((r) => [r.number ? `Día ${r.number}` : r.phase === "antes" ? "Previa" : r.phase === "despues" ? "Yapa" : "-", r.label, r.city || "", String(r.plans), String(r.photos), r.km ? formatKm(r.km) : "-", money.format(r.spent || 0)]);
    const sum = (k) => days.reduce((s, r) => s + (r[k] || 0), 0);
    rows.push(["Total", "", "", String(sum("plans")), String(sum("photos")), sum("km") ? formatKm(sum("km")) : "-", money.format(days.reduce((s, r) => s + (r.spent || 0), 0))]);
    this.table("Día a día", this.album.ledger ? "Importes compartidos en Cuentas. Las distancias corresponden al itinerario." : "Importes y distancias previstos en el itinerario.", [
      { title: "DÍA", x: 0, w: 16 },
      { title: "FECHA", x: 16, w: 34 },
      { title: "CIUDAD", x: 50, w: 52 },
      { title: "PLANES", x: 102, w: 18, align: "right" },
      { title: "FOTOS", x: 120, w: 16, align: "right" },
      { title: "KM", x: 136, w: 22, align: "right" },
      { title: this.album.ledger ? "GASTO" : "PREVISTO", x: 158, w: 24, align: "right" },
    ], rows, {days});
    if (this.album.chapters.length) this.text("Tocá la fecha de una jornada para abrir su capítulo.",{size:8.5,color:C.brand});
    this.insights();
  }

  games() {
    const list = this.album.games;
    if (!list.length) return;
    this.context = "Juegos";
    this.page("");
    this.heading("Juegos", { size: 22 });
    this.text("Los retos y competiciones del viaje.", { size: 10, color: C.muted, gap: 4 });
    for (const g of list) {
      this.need(24);
      const d = this.doc;
      d.addImage(emojiPng(g.emoji), "PNG", M, this.y + 0.4, 6, 6);
      this.y -= 0.2;
      this.text(g.title, { x: M + 8.5, w: CW - 8.5, size: 14, style: "bold", gap: 1.5 });
      if (g.highlights?.length) this.meta(g.highlights.map((h) => `${h.label}: ${h.value}`), { size: 9.2 });
      for (const l of g.lines ?? []) this.text(`•  ${l}`, { size: 9.6, gap: 1 });
      const shown = (g.images ?? []).map((u) => this.gameImages?.get(u)).filter(Boolean).slice(0, 6);
      if (shown.length) {
        this.need(36);
        const bw = 40;
        shown.forEach((img, i) => {
          const scale = Math.min(bw / img.w, 34 / img.h);
          d.addImage(img.data, "JPEG", M + i * (bw + 3) + (bw - img.w * scale) / 2, this.y + (34 - img.h * scale) / 2, img.w * scale, img.h * scale, undefined, "FAST");
        });
        this.y += 38;
      }
      this.y += 5;
    }
  }

  awards() {
    const list = this.album.awards;
    for (let i = 0; i < list.length; i += 8) {
      const art = this.start({ theme: i ? undefined : "retro", seed: `premios${i}` }), { g, r, t } = art;
      this.banner("Premios del viaje", "y el jurado, que somos nosotros, decidió...").draw(art);
      const colors = r.shuffle(["#f2b632", "#ef8f7a", "#7cc4b5", "#a894dc", "#7fb8e6", "#ec92b4", "#9cc574", "#e9a15b"]);
      const group = list.slice(i, i + 8), rows = Math.ceil(group.length / 2), step = Math.min(56, 220 / rows);
      group.forEach((a, k) => {
        const alone = k === group.length - 1 && k % 2 === 0, x = alone ? 58 : 11 + (k % 2) * 95, y = 52 + Math.floor(k / 2) * step + (k % 2) * 5;
        const turn = r(-2, 2);
        arte.note(g, "torn", x + 16, y + 3, 76, 42, arte.blend(colors[k], "#ffffff", 0.78), r);
        arte.medal(g, x + 16, y + 20, 14.5, colors[k], a.emoji);
        art.busy.push({ x0: x, y0: y, x1: x + 94, y1: y + 52 });
        art.ops.push(() => {
          this.spin(a.title, x + 62, y + 12, turn, { style: "bold", size: 9, color: C.muted, width: 56 });
          this.font("title", 15);
          const names = this.doc.splitTextToSize(latin(a.winner), 54).slice(0, 2);
          names.forEach((row, n) => this.spin(row, x + 62, y + (names.length > 1 ? 20 : 22) + n * 6.4, turn, { style: "title", size: 15, color: C.ink, width: 56 }));
          this.spin(a.detail, x + 62, y + (names.length > 1 ? 34 : 32), turn, { size: 15, color: C.ink, width: 56 });
        });
      });
      this.finish(art, { stickers: 6 });
    }
  }

  // «Gastos por categoría»: barras por categoría y, por persona, una barra apilada con lo que le toca y lo que pagó (sin emojis en el texto:
  // los de las categorías van como imagen, igual que en «Gastos»).
  categories() {
    const c = this.album.categories;
    if (!c || !c.total) return;
    const d = this.doc;
    this.context = "Gastos por categoría";
    this.page("");
    this.heading("Gastos por categoría", { size: 22 });
    this.text(money.format(c.total / 100), { size: 26, style: "bold", color: C.brand, gap: 0.5 });
    this.text(`en ${c.count} ${c.count === 1 ? "apunte repartido" : "apuntes repartidos"}`, { size: 10, color: C.muted, gap: 4 });
    this.subheading("Por categoría");
    for (const r of c.rows) {
      this.need(8);
      d.addImage(emojiPng(r.emoji), "PNG", M, this.y, 4.6, 4.6);
      this.font("normal");
      d.setFontSize(9.5);
      this.ink(C.ink);
      d.text(latin(r.label), M + 6.4, this.y + 3.5);
      const bx = M + 40;
      const bw = CW - 40 - 40;
      this.fill(C.soft);
      d.roundedRect(bx, this.y + 0.4, bw, 4, 2, 2, "F");
      this.fill(CATEGORY_INK.get(r.key) || r.color);
      d.roundedRect(bx, this.y + 0.4, Math.max(3, (r.cents / c.rows[0].cents) * bw), 4, 2, 2, "F");
      this.font("bold");
      this.ink(C.ink);
      d.text(latin(money.format(r.cents / 100)), W - M - 11, this.y + 3.5, { align: "right" });
      this.font("normal");
      this.ink(C.muted);
      d.text(latin(r.cents * 100 < c.total ? "<1 %" : `${Math.round((r.cents * 100) / c.total)} %`), W - M, this.y + 3.5, { align: "right" });
      this.y += 7.4;
    }
    const perPerson = (data, title) => {
      if (!data.rows.length) return;
      this.subheading(title);
      const max = data.rows[0].cents;
      for (const p of data.rows) {
        this.need(19);
        this.font("bold");
        d.setFontSize(10);
        this.ink(C.ink);
        d.text(latin(p.name), M, this.y + 3.6, { maxWidth: CW - 34 });
        d.text(latin(money.format(p.cents / 100)), W - M, this.y + 3.6, { align: "right" });
        const parts = CATEGORIES.filter((k) => p.byCat.get(k.key));
        let x = M;
        for (const k of parts) {
          const w = (CW * (p.cents / max) * p.byCat.get(k.key)) / p.cents;
          this.fill(CATEGORY_INK.get(k.key) || k.color);
          d.rect(x, this.y + 5.2, w, 3.2, "F");
          x += w;
        }
        this.y += 10;
        this.text(parts.map((k) => `${k.label} ${money.format(p.byCat.get(k.key) / 100)}`).join("  ·  "), { size: 8.4, color: C.muted, gap: 2.4 });
      }
    };
    perPerson(c.owed, "Lo que le toca a cada uno");
    perPerson(c.paid, "Lo que pagó cada uno");
    if (c.guessed) this.text(`${c.guessed} ${c.guessed === 1 ? "apunte" : "apuntes"} sin categoría guardada: se ${c.guessed === 1 ? "calcula" : "calculan"} por las palabras del concepto.`, { size: 8.4, color: C.muted, gap: 2 });
  }

  ledger() {
    const l = this.album.ledger;
    if (!l) return;
    const d = this.doc;
    this.context = "Cuentas entre viajeros";
    this.page("");
    this.heading("Cuentas entre viajeros", { size: 22 });
    this.text(money.format(l.total), { size: 26, style: "bold", color: C.brand, gap: 0.5 });
    this.text(`en ${l.count} ${l.count === 1 ? "gasto repartido" : "gastos repartidos"}`, { size: 10, color: C.muted, gap: 4 });
    this.subheading("Para quedar en paz");
    if (!l.payments.length) this.text("Todos en paz: nadie debe nada.", { size: 10 });
    for (const p of l.payments) {
      this.need(8);
      this.font("bold");
      d.setFontSize(10.5);
      this.ink(C.ink);
      d.text(latin(`${p.from}  ->  ${p.to}`), M, this.y + 4);
      d.text(latin(money.format(p.amount)), W - M, this.y + 4, { align: "right" });
      this.stroke(C.line);
      d.line(M, this.y + 6, W - M, this.y + 6);
      this.y += 7.6;
    }
    this.subheading("Lo que pagó cada uno");
    for (const r of l.rows) {
      this.need(8);
      this.font("bold");
      d.setFontSize(10);
      this.ink(C.ink);
      d.text(latin(r.name), M, this.y + 4);
      this.font("normal");
      this.ink(C.muted);
      d.text(latin(`pagó ${money.format(r.paid)}`), M + 70, this.y + 4);
      d.text(latin(`le tocan ${money.format(r.owed)}`), M + 108, this.y + 4);
      this.font("bold");
      this.ink(r.balance > 0.004 ? C.brand2 : r.balance < -0.004 ? "#b91c1c" : C.muted);
      d.text(latin(`${r.balance > 0.004 ? "+" : r.balance < -0.004 ? "-" : ""}${money.format(Math.abs(r.balance))}`), W - M, this.y + 4, { align: "right" });
      this.stroke(C.line);
      d.line(M, this.y + 6, W - M, this.y + 6);
      this.y += 7.6;
    }
    this.subheading("Todos los gastos");
    for (const e of l.items) {
      this.font("normal");
      d.setFontSize(9);
      const title=d.splitTextToSize(latin(e.title),74);
      const who=d.splitTextToSize(latin(`pagó ${e.paid_by}, entre ${e.people}`),52);
      const rowH=3+4*Math.max(title.length,who.length);
      this.need(rowH);
      this.ink(C.muted);
      d.text(latin(safeFormat(capDay, `${e.day}T00:00:00Z`)), M, this.y + 3.8);
      this.ink(C.ink);
      d.text(title, M + 22, this.y + 3.8);
      this.ink(C.muted);
      d.text(who, M + 100, this.y + 3.8);
      this.font("bold");
      this.ink(C.ink);
      d.text(latin(money.format(e.amount)), W - M, this.y + 3.8, { align: "right" });
      this.stroke("#e6ebf2");
      this.y+=rowH;
      d.line(M,this.y-1,W-M,this.y-1);
    }
  }

  // Un día: cabecera con el mapa (o una foto) y, después, láminas con sus planes y sus fotos.
  async chapter(c) {
    this.dayPages.set(c.day, this.pageNumber + 1);
    const map = this.maps.get(`day:${c.day}`), loose = c.loosePhotos.filter((p) => this.images.has(p.id));
    const hero = !map && loose.length ? [...loose].sort((a, b) => love(b) - love(a))[0] : null;
    const picture = map ? await mapPicture(map) : null;
    const big = (c.number ? `DÍA ${c.number}` : c.phaseName || "FOTOS").toUpperCase(), size = Math.min(46, (46 * 118) / this.width(big, "title", 46)), summary = this.lines([{ text: c.summary || "", size: 10 }], 62);
    const recap = this.album.recaps.find((r) => r.day === c.day), wiki = this.wiki.get(c.day);
    const pass = c.milestones.length > 0 && !c.activities.length && !loose.length && !recap && !wiki?.length;
    const withPicture = !pass && (picture || hero), height = pass ? 262 : withPicture ? 132 : c.summary ? 76 : 50;
    const opener = {
      height,
      photos: hero ? [hero] : [],
      draw: (art, bitmaps) => {
        const { g, r, t } = art, flip = (c.number || 0) % 2 === 0;
        const w = this.width(big, "title", size);
        arte.wash(g, 13, 11, Math.max(w, 90) + 6, 36, art.name, 0.42);
        arte.marker(g, 15, 28, w, t.dark ? "#c78bd6" : t.b, r);
        art.busy.push({ x0: 6, y0: 6, x1: 138, y1: 48 });
        art.ops.push(() => {
          this.spin(big, 15, 21.5, 0, { style: "title", size, color: t.title, align: "left" });
          this.spin(c.phaseText ? `${c.title}, ${c.phaseText}` : c.title, 16, 36.5, -1, { size: 23, color: t.ink, align: "left", width: 118 });
          if (c.city) this.spin(c.city, 16, 45, 0, { style: "bold", size: 11, color: t.ink, align: "left", width: 118 });
        });
        if (c.day) {
          const day = new Date(utc(c.day));
          arte.postmark(g, 177, 26, 14, c.city || this.album.trip.name, [String(day.getUTCDate()), monthShort.format(day)], t.dark ? "#ffe29a" : t.title, r(-16, 10));
          art.busy.push({ x0: 160, y0: 8, x1: 208, y1: 42 });
        }
        if (c.weather?.tmax != null) {
          const [emoji] = describeWeather(c.weather.code);
          arte.sticker(g, emoji, 147, 23, 17, r(-8, 8));
          art.busy.push({ x0: 134, y0: 10, x1: 161, y1: 42 });
          art.ops.push(() => this.spin(`${formatTemp(c.weather.tmax)} / ${formatTemp(c.weather.tmin)}`, 147, 37, 0, { size: 15, color: t.ink }));
        }
        if (pass) return boardingPasses(this, art, c);
        const image = picture ?? bitmaps.get(hero?.id);
        if (image) {
          const iw = picture ? 116 : 108, ih = picture ? 60 : 62;
          const spec = { x: flip ? 74 : 137, y: 87, w: iw - 6, h: ih, turn: flip ? -2.4 : 2.4, shape: picture ? r.pick(["stamp", "torn", "polaroid"]) : "polaroid", seed: c.day };
          const foot = arte.framed(g, image, spec), a = (spec.turn * Math.PI) / 180;
          arte.tape(g, spec.x + Math.sin(a) * (ih / 2 + 3), spec.y - Math.cos(a) * (ih / 2 + 3), 28, spec.turn + 4, arte.blend(t.c, "#ffffff", 0.1), r);
          art.busy.push({ photo: true, x0: spec.x - iw / 2, y0: 52, x1: spec.x + iw / 2, y1: 124 + foot / 3 });
          if (hero) this.caption(art, hero, spec, (dx, dy) => [spec.x + Math.cos(a) * dx - Math.sin(a) * dy, spec.y + Math.sin(a) * dx + Math.cos(a) * dy], true);
          else if (foot > 10) art.ops.push(() => this.spin("la jornada, en el mapa", spec.x - Math.sin(a) * 36, spec.y + 36.5, spec.turn, { size: 16, color: C.ink }));
        }
        if (summary.length) {
          const rows = withPicture ? summary : this.lines([{ text: c.summary, size: 10 }], 160), h = this.height(rows);
          this.card(art, rows, { x: !withPicture ? 16 : flip ? 136 : 9, y: withPicture ? 88 - h / 2 : 52, w: withPicture ? 66 : 176, h }, { kind: withPicture ? "sticky" : "torn" });
        }
      },
    };
    if (withPicture && summary.length) summary.splice(0, summary.length, ...this.lines([{ text: c.summary, size: 9.6 }], 53));
    const pieces = c.activities.map((a) => this.activityPiece(a));
    if (!pass) pieces.unshift(...c.milestones.map((p) => ({
      photos: [], emoji: p.emoji, kind: "torn", hint: { text: "vuelo", category: "transporte" },
      parts: [
        { text: p.dir === "star" ? "Fecha especial" : p.dir === "in" ? "Punto clave: llegada" : "Punto clave: partida", style: "bold", size: 8.5, color: C.brand, gap: 0.8 },
        { text: p.title, style: "title", size: 19, gap: 1 },
        p.route && { text: p.route, style: "hand", size: 17, gap: 1 },
        p.time && { text: p.time.slice(0, 5), size: 9, color: C.muted },
        p.notes && { text: p.notes, size: 10 },
      ].filter(Boolean),
    })));
    if (recap) pieces.push(this.memoryPiece(recap));
    if (wiki?.length) pieces.push({
      photos: [], emoji: "🔎", kind: "sticky", hint: {},
      parts: [
        { text: "¿Sabías que cerca de acá...?", style: "hand", size: 18, color: "#c0446a" },
        ...wiki.flatMap((item) => [{ text: item.title, style: "bold", size: 10, url: item.url, gap: 0.4 }, { text: item.extract, size: 9, gap: 2.6 }]),
        { text: "Texto de Wikipedia, licencia CC BY-SA 4.0.", size: 7, color: "#6b7285" },
      ],
    });
    await this.compose(pieces, { seed: c.day || "fotos", opener, loose: loose.filter((p) => p !== hero), hint: { day: c.day, text: c.city } });
  }

  activityPiece(a) {
    const time = a.start_time?.slice(0, 5) ?? "";
    const parts = [
      { text: a.title, style: "title", size: 15, gap: 1 },
      a.place && a.place !== a.title && { text: a.place, style: "bold", size: 9.5, color: C.brand, gap: 0.6, url: hasCoords(a) ? mapsUrl(a) : "" },
      { text: [time, a.cost != null ? (Number(a.cost) ? money.format(a.cost) : "gratis") : "", a.created_by_name ? `idea de ${a.created_by_name}` : ""].filter(Boolean).join("  ·  "), size: 9, color: C.muted, gap: 1 },
      a.rating && { stars: a.rating },
      a.notes && { text: a.notes, size: 10, gap: 1.6 },
      // Un PDF no reproduce audio: se deja constancia de las notas de voz (están en el álbum de la web).
      ...(a.audios ?? []).map((n) => ({ text: `Nota de voz de ${n.created_by_name || "alguien"} (${Math.floor(n.seconds / 60)}:${String(n.seconds % 60).padStart(2, "0")})`, size: 8.8, color: C.muted })),
      ...(this.opts.comments ? a.comments : []).map((c) => {
        const label = c.body || (c.attached_audio ? "(nota de voz)" : c.attached_photo ? "(foto)" : "");
        return label && { text: `“${latin(label)}” — ${c.created_by_name || "Alguien"}`, style: "hand", size: 14.5, gap: 1.2 };
      }),
    ].filter((p) => p && (p.stars || latin(p.text)));
    return { parts, photos: a.photos, badge: a.order, emoji: a.cat.emoji, hint: { text: [a.title, a.place, a.notes].join(" "), category: a.category, hour: time ? Number(time.slice(0, 2)) : null } };
  }

  expenses() {
    const e = this.album.expenses;
    if (!e.total) return;
    this.context = "Costos previstos";
    this.page("");
    this.heading("Costos previstos", { size: 22 });
    this.text(money.format(e.total), { size: 26, style: "bold", color: C.brand, gap: 0.5 });
    this.text(`en los planes del itinerario${e.daysWithCost > 1 ? `  ·  ${money.format(e.perDay)} de media por día con gastos` : ""}`, { size: 10, color: C.muted, gap: 4 });
    const bars = (rows, max) => {
      for (const r of rows) {
        this.need(8);
        const d = this.doc;
        if (r.emoji) d.addImage(emojiPng(r.emoji), "PNG", M, this.y, 4.6, 4.6);
        this.font("normal");
        d.setFontSize(9.5);
        this.ink(C.ink);
        d.text(latin(r.label), M + (r.emoji ? 6.4 : 0), this.y + 3.5);
        const bx = M + 52;
        const bw = CW - 52 - 30;
        this.fill(C.soft);
        d.roundedRect(bx, this.y + 0.4, bw, 4, 2, 2, "F");
        this.fill(BARS[rows.indexOf(r)%BARS.length]);
        d.roundedRect(bx, this.y + 0.4, Math.max(3, (r.total / max) * bw), 4, 2, 2, "F");
        this.ink(C.ink);
        this.font("bold");
        d.text(latin(money.format(r.total)), W - M, this.y + 3.5, { align: "right" });
        this.y += 7.4;
      }
    };
    this.subheading("Por tipo");
    bars(e.byCategory.map((c) => ({ label: c.label, emoji: c.emoji, total: c.total })), e.byCategory[0].total);
    if (e.byDay.length > 1) {
      this.subheading("Por día");
      bars(e.byDay, Math.max(...e.byDay.map((r) => r.total)));
    }
    this.subheading("Los planes más caros");
    e.top.forEach((a, i) => {
      this.need(6.5);
      this.font("normal");
      this.doc.setFontSize(10);
      this.ink(C.ink);
      this.tag(`${i+1}. ${a.title}`, M, this.y+3.6,10,C.ink,"left",CW-37,"normal");
      this.font("bold");
      this.doc.text(latin(money.format(a.cost)), W - M, this.y + 3.6, { align: "right" });
      this.stroke(C.line);
      this.doc.line(M, this.y + 5.4, W - M, this.y + 5.4);
      this.y += 6.6;
    });
  }

  // La mesa puesta: cada sitio es un plato con su foto.
  async food() {
    const { food } = this.album;
    if (!food.length) return;
    const rated = food.filter((f) => f.rating), total = food.reduce((a, f) => a + Number(f.cost || 0), 0);
    const line = [`${food.length} ${food.length === 1 ? "parada" : "paradas"}`, rated.length ? `${(rated.reduce((a, f) => a + f.rating, 0) / rated.length).toFixed(1).replace(".", ",")} de 5 de media` : "", total ? `${money.format(total)} previstos` : ""].filter(Boolean).join("  ·  ");
    for (let i = 0; i < food.length; ) {
      const n = Math.min(i ? 4 : 3, food.length - i), group = food.slice(i, i + n), top = i ? 15 : 52;
      const art = this.start({ theme: i % 7 === 0 || i % 7 === 3 ? "comida" : undefined, seed: `mesa${i}`, hint: {} }), { g, r, t } = art;
      const photos = group.map((f) => f.photos.find((p) => this.images.has(p.id))), bitmaps = await this.decode(photos.filter(Boolean));
      if (!i) this.banner("Dónde comimos", line).draw(art);
      const step = Math.min(78, (BOTTOM_MESA - top) / n);
      group.forEach((f, k) => {
        const left = (i + k) % 2 === 0, rad = Math.min(33, step / 2 - 3), y = top + step * (k + 0.5), x = left ? 14 + rad : W - 14 - rad;
        const image = photos[k] && bitmaps.get(photos[k].id);
        arte.plate(g, image, x, y, rad, t.dark ? "#8a5fd0" : t.a);
        if (!image) arte.sticker(g, r.pick(["🍽️", "🍝", "🥘", "🍔", "🌮", "🍦"]), x, y, rad * 0.95, r(-10, 10));
        art.busy.push({ x0: x - rad, y0: y - rad, x1: x + rad, y1: y + rad });
        const rows = this.lines([
          { text: f.title, style: "title", size: 16, gap: 1 },
          { text: [f.dayTitle, f.place && f.place !== f.title ? f.place : "", f.cost != null ? money.format(f.cost) : ""].filter(Boolean).join("  ·  "), size: 9.5, color: C.muted },
          ...(f.rating ? [{ stars: f.rating }] : []),
          ...(photos[k]?.caption ? [{ text: photos[k].caption.slice(0, 140), style: "hand", size: 14 }] : []),
        ], 88);
        const h = this.height(rows), w = 102;
        this.card(art, rows, { x: left ? x + rad + 5 : x - rad - 5 - w, y: y - h / 2, w, h }, { badge: i + k + 1 });
      });
      this.finish(art, { stickers: 6, whisper: true });
      for (const b of bitmaps.values()) b.close?.();
      i += n;
    }
  }

  async orphans() {
    const photos = this.album.orphans.filter((p) => this.images.has(p.id));
    if (!photos.length) return;
    await this.compose([], { seed: "sueltas", loose: photos, opener: this.banner("Más recuerdos", "fotos que no supimos dónde poner, pero que tenían que estar") });
  }

  // Tablas con los metadatos: lugares y fotos.
  table(title, intro, columns, rows, {join=false,days}={}) {
    if (!rows.length) return;
    this.context = title;
    if (join && this.y + 49 + rows.length*9 <= LIMIT) this.y += 12;
    else this.page("");
    this.heading(title, { size: 21 });
    this.text(intro, { size: 10, color: C.muted, gap: 4 });
    const d = this.doc;
    const header = () => {
      this.fill(this.accent);
      d.roundedRect(M, this.y, CW, 9, 2, 2, "F");
      for (const col of columns) this.tag(col.title, M+col.x+(col.align==="right" ? col.w-1.5 : 1.5), this.y+5.6, 7.8, C.ink, col.align, col.w-3);
      this.y += 10;
    };
    header();
    for (const [i,row] of rows.entries()) {
      const font = () => {
        this.font(row[0]==="Total" ? "bold" : "normal");
        d.setFontSize(8.7);
      };
      font();
      const cells=columns.map((col,k)=>d.splitTextToSize(latin(row[k]), col.w-3));
      const lines=Math.max(...cells.map((c)=>c.length),1);
      if (this.y + 4 + 4*lines > LIMIT) { this.page(); header(); }
      for (let start=0; start<lines;) {
        const count=Math.min(lines-start,Math.floor((LIMIT-this.y-4)/4));
        const h=4+4*count;
        if (i%2===0 || row[0]==="Total") {
          this.fill(row[0]==="Total" ? this.accent : C.soft);
          d.rect(M,this.y,CW,h,"F");
        }
        font();
        this.ink(C.ink);
        columns.forEach((col,k)=>{
          const x=M+col.x+(col.align==="right"?col.w-1.5:1.5);
          cells[k].slice(start,start+count).forEach((line,j)=>d.text(line,x,this.y+5+j*4,{align:col.align || "left"}));
        });
        if (days?.[i] && !start) this.dayLinks.set(days[i].day,{page:this.pageNumber,y:this.y,h});
        this.y+=h;
        start+=count;
        if(start<lines) { this.page(); header(); }
      }
    }
  }

  chrome() {
    const d = this.doc;
    const total = d.getNumberOfPages();
    for (const [day,link] of this.dayLinks) {
      const pageNumber=this.dayPages.get(day);
      if (!pageNumber) continue;
      d.setPage(link.page);
      d.link(M,link.y,CW,link.h,{pageNumber});
    }
    for (const { day, page, x, y, w, h } of this.calendarLinks) {
      if (!this.dayPages.has(day)) continue;
      d.setPage(page);
      d.link(x, y, w, h, { pageNumber: this.dayPages.get(day) });
    }
    for (let i=2; i<=total; i++) {
      d.setPage(i);
      this.tag(this.album.trip.name,M,H-7.4,8,C.muted,"left",75,"normal");
      if (i>2) {
        this.tag("Volver al índice",W/2,H-7.4,8.5,C.brand,"center");
        d.link(W/2-20,H-14,40,11,{pageNumber:2});
      }
      this.tag(`${i} / ${total}`,W-M,H-7.4,8.5,C.ink,"right");
    }
  }
}

// ---------- exportación ----------

const unique = (list) => [...new Map(list.map((p) => [p.id, p])).values()];

// Calidad de las fotos incrustadas: [lado máximo en px, calidad JPEG]. Con muchas fotos se baja un escalón.
// El tercer valor son los puntos por pulgada de cada lámina.
const QUALITY = { small: [700, 0.72, 115], normal: [1000, 0.82, 150], high: [1500, 0.88, 200] };
function photoQuality(level, count) {
  const order = ["small", "normal", "high"];
  const index = Math.max(0, order.indexOf(level) - (count > 150 ? 1 : 0));
  return QUALITY[order[index]];
}

// Pregunta qué hacer con el PDF ya montado. Se hace en un diálogo para que "Compartir" salga de un toque nuevo
// (los navegadores no dejan abrir la hoja de compartir pasados unos segundos desde el último toque).
function chooseDelivery(name, blob, pages) {
  const dialog = $("#pdf-ready");
  $("#pdf-ready-info").textContent = `${name} · ${pages} páginas · ${(blob.size / 1e6).toFixed(1).replace(".", ",")} MB`;
  return new Promise((resolve) => {
    const done = (choice) => {
      dialog.close();
      resolve(choice);
    };
    $("#pdf-ready-download").onclick = () => done("download");
    $("#pdf-ready-share").onclick = async () => {
      try {
        await navigator.share({ files: [new File([blob], name, { type: "application/pdf" })], title: name.replace(/\.pdf$/, "") });
        done("shared");
      } catch (err) {
        if (err.name !== "AbortError") done("download"); // no se pudo abrir "Compartir": se descarga
      }
    };
    dialog.addEventListener("close", () => resolve("closed"), { once: true });
    dialog.showModal();
  });
}

export async function exportAlbumPdf({ share = false, includeMemories = false, onProgress = (text) => toast(text, 240000) } = {}) {
  const opts = { maps: settings.pdfMaps, comments: settings.pdfComments, wiki: settings.pdfWiki, appendix: settings.pdfAppendix, quality: settings.pdfQuality };

  // 0. Tiempo y ciudad de cada día (suelen estar ya guardados en el navegador).
  const targets = dayTargets();
  if (targets.length) {
    onProgress("Consultando el tiempo y los lugares…");
    try {
      state.weather = await loadWeather(targets);
    } catch {
      /* sin tiempo: el álbum sale igual */
    }
    for (const t of targets) {
      if (state.places[t.day]) continue;
      const name = await cityName(t.lat, t.lng).catch(() => null);
      if (name) state.places[t.day] = name;
    }
  }
  // Las rutas por carretera tienen que estar calculadas antes de dibujar los mapas.
  if (state.roadMode) {
    onProgress("Calculando las rutas…");
    await Promise.all(routePlan().map((item) => fetchRoadRoute(item.points)));
  }
  if (includeMemories && !await loadMemories(true)) throw new Error("No se pudieron verificar las frases del grupo. Reintentá con conexión o desactivá los recuerdos del chat.");
  const album = buildAlbum();
  album.recaps = includeMemories ? memories().map((row)=>nightlyStory(row, {...state, comments: []})) : [];
  if (album.isEmpty && !album.recaps.length) throw new Error("Todavía no hay nada que poner en el álbum.");
  const jsPDF = await loadJsPdf();

  // 1. mapas
  const maps = new Map();
  if (opts.maps) {
    const mapJobs = [];
    if (album.routes.length || album.placeIndex.length) mapJobs.push(["overview", { stops: album.placeIndex, routes: album.routes, width: 900, height: 520, numbered: false }]);
    for (const c of album.chapters) {
      if (c.stops.length) mapJobs.push([`day:${c.day}`, { stops: c.stops, routes: c.route ? [c.route] : [], width: 900, height: 520, numbered: true }]);
    }
    for (const [i, [id, options]] of mapJobs.entries()) {
      onProgress(`Dibujando los mapas… ${i + 1} de ${mapJobs.length}`);
      const image = await mapImage(options);
      if (image) maps.set(id, image);
    }
  }

  // 2. curiosidades de los alrededores
  const wiki = new Map();
  if (opts.wiki) {
    const withCenter = album.chapters.filter((c) => c.center);
    for (const [i, c] of withCenter.entries()) {
      onProgress(`Buscando curiosidades de cada lugar… ${i + 1} de ${withCenter.length}`);
      try {
        const items = await nearbyWiki(c.center.lat, c.center.lng);
        if (items.length) wiki.set(c.day, items);
      } catch {
        /* sin curiosidades de ese día */
      }
    }
  }

  // 3. fotos (reducidas para que el PDF no pese demasiado)
  const photos = unique([...album.cover, ...album.chapters.flatMap((c) => [...c.activities.flatMap((a) => a.photos), ...c.loosePhotos]), ...album.orphans]);
  const [maxSide, quality, dpi] = photoQuality(opts.quality, photos.length);
  const images = new Map();
  let failed = 0;
  for (const [i, photo] of photos.entries()) {
    onProgress(`Preparando las fotos… ${i + 1} de ${photos.length}`);
    try {
      images.set(photo.id, await loadPhoto(photo, maxSide, quality));
    } catch (err) {
      failed++;
      console.warn("Foto omitida en el PDF:", err.message || err);
    }
  }

  // 3b. fotos de los juegos (ganadoras, pruebas del bingo…), pocas y pequeñas
  const gameImages = new Map();
  for (const g of album.games) {
    for (const url of (g.images ?? []).slice(0, 6)) {
      try {
        gameImages.set(url, await loadPhoto(url, 600, quality, true));
      } catch {
        /* esa foto no sale en el PDF */
      }
    }
  }

  // 4. láminas
  onProgress("Montando el PDF…");
  await sleep(30); // deja respirar a la interfaz antes del trabajo pesado

  const book = new Book(jsPDF, await loadFonts(), album, maps, images, { opts, wiki, dpi });
  book.gameImages = gameImages;
  await book.cover();
  book.doc.addPage(); // El índice se completa al conocer la página de inicio de cada sección.
  await book.section("La cronología", "Llegadas, partidas y cuánto estuvo cada persona", "🛬", () => timelinePages(book));
  await book.section("El calendario", "Mes a mes, con los puntos clave y una foto por día", "📅", () => calendarPages(book));
  await book.section("El viaje en cifras", "Los números, el mapa y la foto del viaje", "🌈", () => book.statsPage());
  await book.section("Día a día", "Comparación de jornadas, gastos y horarios de las fotos", "🗓️", () => book.daySummary());
  const chapters = async (phase) => {
    for (const [i, c] of album.chapters.entries()) {
      if (c.phase !== phase) continue;
      onProgress(`Decorando las páginas… día ${i + 1} de ${album.chapters.length}`);
      await sleep(0);
      await book.chapter(c);
    }
  };
  await book.section("Modo valija", "La previa: lo que pasó antes de despegar", "🧳", () => chapters("antes"));
  await book.section("Nuestro diario", "Planes, lugares y fotos, día por día", "📖", () => chapters("viaje"));
  await book.section("La yapa", "Lo que siguió después del viaje y otros recuerdos", "🎁", async () => {
    await chapters("despues");
    await book.otherNights();
    await book.orphans();
  });
  await book.section("A la mesa", "Dónde comimos y qué nos gustó", "🍽️", () => book.food());
  await book.section("Los viajeros", "El equipo, los premios y los juegos", "🏆", async () => {
    await book.crew();
    book.awards();
    book.perPerson();
    book.games();
  });
  await book.section("Las cuentas", "Costos previstos, gastos por categoría y saldos", "💸", () => {
    book.expenses();
    book.categories();
    book.ledger();
  });
  if (opts.appendix) await book.section("Guía de consulta", "Lugares, coordenadas e índice de fotos", "🧭", () => {
    const placeRows = album.placeIndex.map((s, i) => [String(i + 1), s.dayTitle, s.start_time?.slice(0, 5) ?? "", s.title, coords(s)]);
    book.table("Lugares y coordenadas", "Todos los lugares con ubicación, en orden cronológico.", [
      { title: "N.º", x: 0, w: 10 },
      { title: "DÍA", x: 10, w: 34 },
      { title: "HORA", x: 44, w: 14 },
      { title: "LUGAR", x: 58, w: 78 },
      { title: "LATITUD, LONGITUD", x: 136, w: 46 },
    ], placeRows);
    const photoRows = album.photoIndex.map((e) => [String(e.n), when(e.photo), e.author, e.near?.title ?? "", hasCoords(e.photo) ? coords(e.photo) : "sin ubicación"]);
    book.table("Índice de fotos", "Cuándo, quién y dónde se hizo cada foto (la ubicación viene del GPS de la foto o se colocó a mano).", [
      { title: "N.º", x: 0, w: 10 },
      { title: "FECHA Y HORA", x: 10, w: 36 },
      { title: "AUTOR", x: 46, w: 28 },
      { title: "CERCA DE", x: 74, w: 62 },
      { title: "LATITUD, LONGITUD", x: 136, w: 46 },
    ], photoRows, {join:placeRows.length>0});
  });
  await book.section("Hasta la próxima", "Todas las fotos en un corazón", "💛", () => book.farewell());
  book.contentsPage();
  book.chrome();

  const { trip } = album;
  const destination=trip.destination==="Destino por definir" ? [...new Set(album.perDay.map((r)=>r.city).filter(Boolean))].join(", ") : trip.destination;
  book.doc.setProperties({
    title: latin(`${trip.name} - Álbum del viaje`),
    subject: latin(destination || "Álbum del viaje"),
    author: latin(album.stats.authors.join(", ") || "Viaje colaborativo"),
    keywords: latin(["viaje", "álbum", destination].filter(Boolean).join(", ")),
    creator: "Viaje colaborativo",
  });
  const pages = book.doc.getNumberOfPages();
  const blob = book.doc.output("blob");
  const name = `${slug(trip.name)}-album-${new Date().toISOString().slice(0, 10)}.pdf`;
  hideToast(); // quita el aviso de progreso

  let delivered = "download";
  if (share) delivered = await chooseDelivery(name, blob, pages);
  if (delivered === "download") download(name, "application/pdf", blob);
  if (delivered !== "closed") toast(`Álbum ${delivered === "shared" ? "compartido" : "descargado"}: ${pages} páginas${failed ? ` (${failed} fotos no se pudieron incluir)` : ""}`, 6000);
  return { pages, bytes: blob.size, maps: maps.size, photos: images.size, failedPhotos: failed, wikiDays: wiki.size, delivered };
}
