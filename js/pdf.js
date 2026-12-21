// Álbum del viaje en PDF (jsPDF, cargado solo al exportar). Texto vectorial (seleccionable), mapas e imágenes
// incrustados, enlaces a los lugares y metadatos del documento. Todo se monta en el navegador y se descarga directo.
import { photoBlob } from "./fotos-cache.js";
import { state } from "./state.js";
import { toast, hideToast, slug, download, hasCoords, money, formatKm, formatTemp, utc, sleep, safeFormat, $ } from "./util.js";
import { settings } from "./settings.js";
import { loadWeather, describeWeather } from "./weather.js";
import { cityName, nearbyWiki } from "./places.js";
import { analyzeDays, groupPhotos, nightlyStory } from "./viaje-auto.js";
import { loadMemories, memories } from "./memorias.js";
import { buildAlbum } from "./album.js";
import { mapImage } from "./mapimage.js";
import { fetchRoadRoute } from "./geo.js";
import { routePlan, dayTargets } from "./trip.js";
import { CATEGORIES } from "./categorias.js";

const JSPDF = "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js";
const W = 210;
const H = 297;
const M = 14; // margen
const CW = W - 2 * M; // ancho útil
const LIMIT = H - 20; // por debajo no se escribe: ahí va el pie
const PT = 0.3528; // mm por punto tipográfico
const C = { ink: "#22334d", muted: "#485c73", line: "#d7dfe6", soft: "#f5f6fa", brand: "#226264", brand2: "#76516c", gold: "#db821a", white: "#ffffff", paper: "#fffaf2" };
const P = ["#cceee3","#ffdbcc","#e4def9","#cfeaf9","#fbe9b4","#fad8e6"];
const BARS = ["#ab9ad7","#e8b069","#67bbae","#df8ca0","#82b4db","#90bc81"];
const CATEGORY_INK = new Map(CATEGORIES.map(({key},i)=>[key,["#e5b877","#e7898a","#a794d6","#77acd3","#59ac99","#8eba70","#df96bb","#a4b3c7"][i]]));

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// Las fuentes estándar del PDF solo llevan Latin-1: se cambian o quitan los símbolos que no existen
// (emojis, ★, ≈…). Los acentos, la ñ, el € y las comillas tipográficas sí se conservan.
const SWAPS = { "≈": "~", "→": "->", "★": "*", "✓": "ok", "→": "->" };
export const latin = (text) =>
  String(text ?? "")
    .normalize("NFC")
    .replace(/[≈→★✓]/g, (c) => SWAPS[c])
    .replace(/[^\n -~ -ÿ–—‘’“”•…€]/gu, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

const capDate = new Intl.DateTimeFormat("es", { timeZone:"America/New_York", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const capDateWall = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("es", { timeZone:"UTC", day: "numeric", month: "long", year: "numeric" });
const capDay = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: "UTC" });
const when = (p) => safeFormat(p.taken_at ? capDateWall : capDate, p.taken_at || p.created_at);
const coords = (o) => `${o.lat.toFixed(5)}, ${o.lng.toFixed(5)}`;
const mapsUrl = (o) => `https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}`;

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

async function loadPhoto(image, maxSide, { bitmap = false, quality = 0.8 } = {}) {
  const blob = typeof image === "string" ? await (await fetch(image)).blob() : await photoBlob(image);
  const source = await createImageBitmap(blob);
  const ratio = Math.min(1, maxSide / Math.max(source.width, source.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(source.width * ratio), height: Math.round(source.height * ratio) });
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close?.();
  const result = { data: canvas.toDataURL("image/jpeg", quality), w: canvas.width, h: canvas.height };
  if (bitmap) result.canvas = canvas;
  return result;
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

// Como "object-fit: cover": rellena el rectángulo recortando lo que sobre.
function drawCover(g, image, x, y, w, h) {
  const scale = Math.max(w / image.width, h / image.height);
  const sw = w / scale;
  const sh = h / scale;
  g.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
}

function coverCanvas(images) {
  const w = 1456, h = 1008, gap = 16;
  const canvas = Object.assign(document.createElement("canvas"), { width:w, height:h });
  const g = canvas.getContext("2d");
  g.fillStyle = C.paper;
  g.fillRect(0, 0, w, h);
  function frame(i, x, y, width, height) {
    g.save();
    g.beginPath();
    g.roundRect(x, y, width, height, 44);
    g.clip();
    drawCover(g, images[i], x, y, width, height);
    g.restore();
  }
  const n = images.length;
  if (!n) {
    // Postal de sol, dunas y mar cuando el viaje aún no tiene fotos.
    g.beginPath();
    g.roundRect(0, 0, w, h, 48);
    g.clip();
    const sky = g.createLinearGradient(0, 0, 0, 640);
    sky.addColorStop(0, "#b6dbea");
    sky.addColorStop(1, "#ffddcb");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff1ad";
    g.beginPath();
    g.arc(920, 479, 235, 0, Math.PI * 2);
    g.fill();
    for (const [i,color] of ["#91c7cc","#79b8b8","#3d929c","#f9ceaa","#ed9a8a"].entries()) {
      g.fillStyle = color;
      const y = 557 + i * 88;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(488, y - 32 * i, 880, y + 49 * i, w, y - 20 * i);
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.fill();
    }
    g.strokeStyle = "#345469";
    g.lineWidth = 10;
    g.lineCap = "round";
    for (const [x,y,r] of [[265,252,66],[410,348,44],[483,218,30]]) {
      g.beginPath();
      g.moveTo(x-r,y-r*.5);
      g.quadraticCurveTo(x-r*.2,y-r*.5,x,y);
      g.quadraticCurveTo(x+r*.2,y-r*.7,x+r,y-r*.7);
      g.stroke();
    }
  } else if (n === 1) frame(0, 0, 0, w, h);
  else {
    const right = n === 2 ? 736 : 880;
    frame(0, 0, 0, right-gap, h);
    const rows = n === 5 ? 2 : n-1;
    const cols = n === 5 ? 2 : 1;
    const cellW = (w-right+gap)/cols, cellH = (h+gap)/rows;
    for (let j = 0; j < n-1; j++) frame(j+1, right + (j%cols)*cellW, Math.floor(j/cols)*cellH, cellW-gap, cellH-gap);
  }
  return canvas.toDataURL("image/jpeg", 0.88);
}

// ---------- el libro ----------

class Book {
  constructor(jsPDF, album, maps, images, { opts, wiki }) {
    this.doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    this.album = album;
    this.maps = maps;
    this.images = images;
    this.opts = opts;
    this.wiki = wiki;
    this.y = M;
    this.context = ""; // texto del encabezado de las páginas siguientes
    this.labels = new Map(); // nº de página -> { text, banded }
    this.contents = [];
    this.dayLinks = new Map();
    this.dayPages = new Map();
    this.accent = P[0];
    this.sectionTitle = "Álbum de viaje";
    this.labels.set(1, { cover: true });
  }

  fill(hex) { this.doc.setFillColor(...rgb(hex)); }
  ink(hex) { this.doc.setTextColor(...rgb(hex)); }
  stroke(hex) { this.doc.setDrawColor(...rgb(hex)); }
  get pageNumber() { return this.doc.internal.getCurrentPageInfo().pageNumber; }

  page(label = this.context, banded = false) {
    this.doc.addPage();
    this.labels.set(this.pageNumber, { text: label, banded, accent: this.accent, section: this.sectionTitle });
    this.y = M + 6;
  }

  need(h) {
    if (this.y + h > LIMIT) this.page();
  }

  // Párrafo con saltos de línea y de página automáticos.
  text(str, { size = 10, style = "normal", color = C.ink, x = M, w = CW, lh = 1.4, gap = 1.2 } = {}) {
    const d = this.doc;
    d.setFont("helvetica", style);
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
    this.fill(C.brand);
    this.doc.roundedRect(M, this.y + 1, 2.2, size * PT * 1.3, 1, 1, "F");
    this.text(str, { size, style: "bold", color, x: M + 6, w: CW - 6, gap: 3 });
  }

  subheading(str) {
    this.y += 2;
    this.text(str.toUpperCase(), { size: 8.5, style: "bold", color: C.muted, gap: 1.6 });
  }

  // Estrellas dibujadas (la fuente del PDF no tiene ★). Devuelve el ancho ocupado.
  stars(x, cy, n, r = 1.7) {
    const d = this.doc;
    for (let i = 0; i < 5; i++) {
      const cx = x + r + i * (r * 2 + 0.7);
      const pts = Array.from({ length: 10 }, (_, k) => {
        const a = (-90 + k * 36) * (Math.PI / 180);
        const rr = k % 2 ? r * 0.45 : r;
        return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
      });
      this.fill(i < n ? C.gold : C.line);
      d.lines(pts.slice(1).map((p, k) => [p[0] - pts[k][0], p[1] - pts[k][1]]), pts[0][0], pts[0][1], [1, 1], "F", true);
    }
    return 5 * (r * 2 + 0.7);
  }

  // Línea de datos con piezas: texto, { url, text } (enlace) o { stars }.
  meta(parts, { x = M, w = CW, size = 8.8 } = {}) {
    const d = this.doc;
    d.setFont("helvetica", "normal");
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
        d.setFont("helvetica", "normal");
        d.setFontSize(size);
        this.ink(part.url ? C.brand : C.muted);
        d.text(text, cx, this.y + size * PT * 0.95);
        if (part.url) d.link(cx, this.y, itemW, lineH, { url: part.url });
        cx += itemW;
      }
    });
    this.y += lineH + 0.8;
  }

  quote(c, { x, w, color }) {
    const d = this.doc;
    d.setFont("helvetica", "italic");
    d.setFontSize(9);
    const lines = d.splitTextToSize(`“${latin(c.body)}”`, w - 6);
    const lineH = 9 * PT * 1.4;
    const h = lines.length * lineH + 4.4;
    this.need(h);
    this.fill(color);
    d.rect(x, this.y, 0.9, h - 1, "F");
    this.ink(C.ink);
    d.setFont("helvetica", "italic");
    d.setFontSize(9);
    lines.forEach((line, i) => d.text(line, x + 4, this.y + 9 * PT * 0.85 + i * lineH));
    d.setFont("helvetica", "bold");
    d.setFontSize(7.6);
    this.ink(C.muted);
    d.text(latin(c.created_by_name || "Alguien"), x + 4, this.y + lines.length * lineH + 2.6);
    this.y += h + 1;
  }

  photoGrid(photos, { x = M, w = CW, cols = 3, boxH = 38, gap = 3 } = {}) {
    if (!photos.length) return;
    const d = this.doc;
    const cellW = (w - gap * (cols - 1)) / cols;
    for (let i = 0; i < photos.length; i += cols) {
      const row = photos.slice(i, i + cols);
      const rowH = boxH + 9 + (row.some((p) => p.caption) ? 3.6 : 0);
      this.need(rowH);
      row.forEach((p, k) => {
        const cx = x + k * (cellW + gap);
        const img = this.images.get(p.id);
        this.fill(C.soft);
        d.rect(cx, this.y, cellW, boxH, "F");
        if (img) {
          const scale = Math.min(cellW / img.w, boxH / img.h);
          const iw = img.w * scale;
          const ih = img.h * scale;
          d.addImage(img.data, "JPEG", cx + (cellW - iw) / 2, this.y + (boxH - ih) / 2, iw, ih, undefined, "FAST");
        } else {
          d.setFont("helvetica", "italic");
          d.setFontSize(7.5);
          this.ink(C.muted);
          d.text("foto no disponible", cx + cellW / 2, this.y + boxH / 2, { align: "center" });
        }
        let ty = this.y + boxH + 3.4;
        if (p.caption) {
          d.setFont("helvetica", "italic");
          d.setFontSize(7.6);
          this.ink(C.ink);
          const lines = d.splitTextToSize(latin(p.caption), cellW);
          d.text(lines.length > 1 ? `${lines[0].replace(/\s+\S*$/, "")}...` : lines[0] ?? "", cx, ty, { maxWidth: cellW });
          ty += 3.6;
        }
        d.setFont("helvetica", "normal");
        d.setFontSize(7.2);
        this.ink(C.muted);
        this.tag([p.created_by_name,when(p)].filter(Boolean).join(" · "),cx,ty,7.2,C.muted,"left",cellW,"normal");
        if (hasCoords(p)) {
          this.ink("#8a98ad");
          d.text(coords(p), cx, ty + 3.2, { maxWidth: cellW });
          d.link(cx, ty + 0.8, cellW, 3, { url: mapsUrl(p) });
        }
      });
      this.y += rowH;
    }
  }

  mapPicture(id, caption) {
    const image = this.maps.get(id);
    if (!image) return;
    const h = (CW * 520) / 900;
    this.need(h + 6);
    this.doc.addImage(image, "JPEG", M, this.y, CW, h, undefined, "FAST");
    this.stroke(C.line);
    this.doc.rect(M, this.y, CW, h, "S");
    this.y += h + 1.5;
    if (caption) this.text(caption, { size: 8, color: C.muted, gap: 3 });
  }

  // ---------- páginas ----------

  tag(str, x, y, size=10, color=C.ink, align="left", width=CW, style="bold") {
    const d = this.doc;
    let value = latin(str).replace(/\n/g, " ");
    this.ink(color);
    d.setFont("helvetica", style);
    d.setFontSize(size);
    if (d.getTextWidth(value) > width) {
      d.setFontSize(Math.max(7, size * width / d.getTextWidth(value)));
      if (d.getTextWidth(value) > width) value = d.splitTextToSize(value, width - 3)[0] + "…";
    }
    d.text(value, x, y, {align});
  }

  cover(coverData) {
    const { trip, stats, perDay } = this.album;
    const d = this.doc;
    this.fill(C.paper);
    d.rect(0,0,W,H,"F");
    const cities = [...new Set(perDay.map((r)=>r.city).filter(Boolean))];
    const dest = trip.destination && trip.destination !== "Destino por definir" ? trip.destination : cities.join("  /  ");
    this.tag("ÁLBUM DE VIAJE", M, 21, 11, C.brand);
    P.forEach((color,i)=>{
      this.fill(color);
      d.circle(W-M-4-10*i, 19.5, 4, "F");
    });
    this.tag(trip.name || "Nuestro viaje", M, 48, 39);
    if (dest) this.tag(dest, M, 61, 15, C.brand);
    if (trip.start && trip.end) this.tag(`${fullDate.format(utc(trip.start))} – ${fullDate.format(utc(trip.end))}`, M, 72, 12, C.muted, "left", CW, "normal");
    d.addImage(coverData, "JPEG", M, 83, CW, 126, undefined, "FAST");
    const facts = [[perDay.length || stats.days,"JORNADAS"], [stats.activities,"PLANES"], [stats.photos,"FOTOS"], [stats.km ? formatKm(stats.km) : stats.places, stats.km ? "DE ITINERARIO" : "LUGARES"]];
    facts.forEach(([v,label],i)=>{
      const x=M+i*46.5;
      this.fill(P[i]);
      d.roundedRect(x,217,42.5,30,4,4,"F");
      this.tag(v, x+21.25, 231, 18, C.ink, "center", 38);
      this.tag(label, x+21.25, 240, 8, C.muted, "center", 38);
    });
    this.tag(stats.authors.join("   ·   "), M, 263, 11, C.ink, "left", CW, "normal");
    this.stroke(C.line);
    d.line(M,272,W-M,272);
    this.tag("ABRIR EL ÍNDICE   >", W-M,282,9,C.brand,"right");
    d.link(W-M-55,274,55,14,{pageNumber:2});
  }

  section(title, subtitle, draw) {
    this.accent = P[this.contents.length % P.length];
    this.sectionTitle = title;
    const page = this.pageNumber + 1;
    draw();
    if (page <= this.pageNumber) this.contents.push({title,subtitle,page,color:this.accent});
  }

  contentsPage() {
    const d=this.doc;
    d.setPage(2);
    this.tag("Índice",M,32,28);
    this.tag("Tocá una sección para ir a ella. Desde el pie de cada página podés volver acá.",M,43,11,C.muted,"left",CW,"normal");
    this.contents.forEach(({title,subtitle,page,color},i)=>{
      const y=56+i*31;
      this.fill(color);
      d.roundedRect(M,y,CW,26,4,4,"F");
      this.tag(String(i+1).padStart(2,"0"), M+7, y+15.5, 14, C.brand);
      this.tag(title,M+24,y+11,14);
      this.tag(subtitle,M+24,y+19,9.5,C.muted,"left",CW-52,"normal");
      this.tag(`p. ${page}`,W-M-6,y+15.5,11,C.brand,"right");
      d.link(M,y,CW,26,{pageNumber:page});
    });
    const y=65+this.contents.length*31;
    if (y<247) {
      this.tag("SOBRE ESTE ÁLBUM",M,y,9,C.brand);
      this.tag("Las distancias del itinerario son estimaciones entre paradas. Los importes de los planes",M,y+9,10,C.muted,"left",CW,"normal");
      this.tag("y los gastos compartidos se muestran por separado para evitar contarlos dos veces.",M,y+15,10,C.muted,"left",CW,"normal");
    }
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

  memory(r) {
    this.need(38);
    this.subheading(`Recuerdo de la noche  ·  ${r.messages} ${r.messages===1?"mensaje":"mensajes"}`);
    if (r.route) this.text(`${r.route.who} · ${formatKm(r.route.km)} en línea recta entre ${r.route.n} paradas según fotos y gastos.`,{size:10,color:C.brand});
    if (r.places.length) this.text(`En las fotos · ${r.places.join(" / ")}`,{size:10});
    for (const q of r.quotes) this.quote({...q,created_by_name:q.name},{x:M,w:CW,color:BARS[2]});
    this.y+=3;
  }

  otherNights() {
    const days=new Set(this.album.chapters.map((c)=>c.day));
    const rows=this.album.recaps.filter((r)=>!days.has(r.day)).reverse();
    if (!rows.length) return;
    this.context="Más noches del viaje";
    this.page("");
    this.heading(this.context);
    for (const r of rows) {
      this.need(54);
      this.text(fullDate.format(utc(r.day)),{style:"bold",size:14});
      this.memory(r);
    }
  }

  statsPage() {
    const { stats, highlights } = this.album;
    this.context = "El viaje en cifras";
    this.page("");
    this.heading("El viaje en cifras", { size: 22 });
    const tiles = [
      [String(stats.days), stats.days === 1 ? "día con recuerdos" : "días con recuerdos"],
      [String(stats.places), stats.places === 1 ? "lugar en el mapa" : "lugares en el mapa"],
      [stats.km ? formatKm(stats.km) : "-", stats.kmByRoad ? "itinerario por carretera" : "itinerario estimado"],
      [String(stats.photos), stats.photosLocated ? `fotos (${stats.photosLocated} con ubicación)` : "fotos"],
      [money.format(stats.spent), "costo de los planes"],
      [stats.foodPlaces ? String(stats.foodPlaces) : "-", stats.foodAverage ? `sitios para comer (media ${stats.foodAverage.toFixed(1).replace(".", ",")}/5)` : "sitios para comer"],
    ];
    const gap = 5;
    const tw = (CW - gap * 2) / 3;
    const th = 27;
    tiles.forEach(([value, label], i) => {
      const x = M + (i % 3) * (tw + gap);
      const y = this.y + Math.floor(i / 3) * (th + gap);
      this.fill(P[i]);
      this.doc.roundedRect(x, y, tw, th, 3, 3, "F");
      this.doc.setFont("helvetica", "bold");
      this.doc.setFontSize(value.length > 9 ? 14 : 19);
      this.ink(C.brand);
      this.doc.text(latin(value), x + 4, y + 11.5);
      this.doc.setFont("helvetica", "normal");
      this.doc.setFontSize(8);
      this.ink(C.muted);
      this.doc.text(this.doc.splitTextToSize(latin(label), tw - 8), x + 4, y + 17.5);
    });
    this.y += 2 * (th + gap) + 2;
    if (this.maps.get("overview")) {
      this.subheading("El recorrido");
      this.mapPicture("overview");
    }
    const facts = [
      highlights.topFood && `Mejor valorado para comer: ${highlights.topFood.title} (${highlights.topFood.rating}/5)`,
      highlights.busiest && `Día con más planes: ${highlights.busiest.title} (${highlights.busiest.activities.length} actividades)`,
      highlights.longest && `Ruta más larga: ${highlights.longest.title} (${formatKm(highlights.longest.km)})`,
      highlights.priciest && `Plan más caro: ${highlights.priciest.title} (${money.format(highlights.priciest.cost)})`,
      stats.authors.length && `Han aportado: ${stats.authors.join(", ")}`,
      stats.comments && `${stats.comments} ${stats.comments===1 ? "comentario" : "comentarios"} en las actividades`,
    ].filter(Boolean);
    if (facts.length) {
      this.subheading("Destacados");
      for (const f of facts) this.text(`•  ${f}`, { size: 10, gap: 1.6 });
    }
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
    const rows = days.map((r) => [r.number ? `Día ${r.number}` : "-", r.label, r.city || "", String(r.plans), String(r.photos), r.km ? formatKm(r.km) : "-", money.format(r.spent || 0)]);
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
    if (!list.length) return;
    const d = this.doc;
    this.context = "Premios del viaje";
    if (!this.album.perPerson.length || this.y > 196) this.page("");
    else this.y+=10;
    this.heading("Premios del viaje", { size: 22 });
    this.text("Datos curiosos calculados automáticamente con todo lo que habéis ido añadiendo.", { size: 10, color: C.muted, gap: 4 });
    const gap = 5;
    const cw = (CW - gap) / 2;
    const ch = 25;
    list.forEach((a, i) => {
      if (i % 2 === 0) this.need(ch + gap);
      const x = M + (i % 2) * (cw + gap);
      const y = this.y;
      this.fill(P[i%P.length]);
      d.roundedRect(x, y, cw, ch, 3, 3, "F");
      d.addImage(emojiPng(a.emoji), "PNG", x + 4, y + 7.5, 10, 10);
      d.setFont("helvetica", "bold");
      d.setFontSize(7.2);
      this.ink(C.muted);
      d.text(latin(a.title.toUpperCase()), x + 17, y + 7.2, { maxWidth: cw - 20 });
      d.setFontSize(11);
      this.ink(C.ink);
      const winner = d.splitTextToSize(latin(a.winner), cw - 20)[0] ?? "";
      d.text(winner, x + 17, y + 13.6);
      d.setFont("helvetica", "normal");
      d.setFontSize(8.6);
      this.ink(C.muted);
      d.text(latin(a.detail), x + 17, y + 19.2, { maxWidth: cw - 20 });
      if (i % 2 === 1 || i === list.length - 1) this.y += ch + gap;
    });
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
      d.setFont("helvetica", "normal");
      d.setFontSize(9.5);
      this.ink(C.ink);
      d.text(latin(r.label), M + 6.4, this.y + 3.5);
      const bx = M + 40;
      const bw = CW - 40 - 40;
      this.fill(C.soft);
      d.roundedRect(bx, this.y + 0.4, bw, 4, 2, 2, "F");
      this.fill(CATEGORY_INK.get(r.key) || r.color);
      d.roundedRect(bx, this.y + 0.4, Math.max(3, (r.cents / c.rows[0].cents) * bw), 4, 2, 2, "F");
      d.setFont("helvetica", "bold");
      this.ink(C.ink);
      d.text(latin(money.format(r.cents / 100)), W - M - 11, this.y + 3.5, { align: "right" });
      d.setFont("helvetica", "normal");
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
        d.setFont("helvetica", "bold");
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
      d.setFont("helvetica", "bold");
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
      d.setFont("helvetica", "bold");
      d.setFontSize(10);
      this.ink(C.ink);
      d.text(latin(r.name), M, this.y + 4);
      d.setFont("helvetica", "normal");
      this.ink(C.muted);
      d.text(latin(`pagó ${money.format(r.paid)}`), M + 70, this.y + 4);
      d.text(latin(`le tocan ${money.format(r.owed)}`), M + 108, this.y + 4);
      d.setFont("helvetica", "bold");
      this.ink(r.balance > 0.004 ? C.brand2 : r.balance < -0.004 ? "#b91c1c" : C.muted);
      d.text(latin(`${r.balance > 0.004 ? "+" : r.balance < -0.004 ? "-" : ""}${money.format(Math.abs(r.balance))}`), W - M, this.y + 4, { align: "right" });
      this.stroke(C.line);
      d.line(M, this.y + 6, W - M, this.y + 6);
      this.y += 7.6;
    }
    this.subheading("Todos los gastos");
    for (const e of l.items) {
      d.setFont("helvetica", "normal");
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
      d.setFont("helvetica", "bold");
      this.ink(C.ink);
      d.text(latin(money.format(e.amount)), W - M, this.y + 3.8, { align: "right" });
      this.stroke("#e6ebf2");
      this.y+=rowH;
      d.line(M,this.y-1,W-M,this.y-1);
    }
  }

  chapter(c) {
    this.context = c.number ? `Día ${c.number} · ${c.title}` : c.title;
    this.page(this.context, true);
    this.dayPages.set(c.day,this.pageNumber);
    this.y = 0;
    this.fill(P[((c.number||1)-1)%P.length]);
    this.doc.rect(0, 0, W, 31, "F");
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(9);
    this.ink(C.brand);
    this.doc.text(c.number ? `DÍA ${c.number}` : "FOTOS", M, 10.5);
    this.doc.setFontSize(17);
    this.ink(C.ink);
    this.doc.text(latin(c.title), M, 19.5);
    if (c.city) {
      this.doc.setFont("helvetica", "normal");
      this.doc.setFontSize(9.5);
      this.ink(C.brand);
      this.tag(c.city,M,26.5,10,C.brand,"left",c.weather ? 68 : CW);
    }
    if (c.weather?.tmax != null) {
      const [emoji, label] = describeWeather(c.weather.code);
      const text = latin(`${formatTemp(c.weather.tmax)} / ${formatTemp(c.weather.tmin)}  ·  ${label}${c.weather.kind === "typical" ? " (media de 5 años)" : ""}`);
      this.doc.setFont("helvetica", "normal");
      this.doc.setFontSize(9);
      this.ink(C.ink);
      this.doc.text(text, W - M, 26, { align: "right" });
      this.doc.addImage(emojiPng(emoji), "PNG", W - M - this.doc.getTextWidth(text) - 7.5, 21.6, 5.6, 5.6);
    }
    const facts = [`${c.activities.length} ${c.activities.length === 1 ? "actividad" : "actividades"}`, c.km ? `${formatKm(c.km)}${c.route?.road ? "" : " en línea recta"}` : "", c.cost ? money.format(c.cost)+" previstos" : ""].filter(Boolean);
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(9);
    this.doc.text(latin(facts.join("  ·  ")), W - M, 10.5, { align: "right" });
    this.y = 37;
    const map = this.maps.get(`day:${c.day}`);
    if (map && c.activities.length>1) {
      const top=this.y;
      const mapW=116, mapH=mapW*520/900;
      this.doc.addImage(map,"JPEG",W-M-mapW,top,mapW,mapH,undefined,"FAST");
      this.tag("LA JORNADA", M, top+5, 9, C.brand);
      this.y+=10;
      this.text(c.summary, {size:10, w:CW-mapW-6, color:C.muted});
      this.y=Math.max(this.y,top+mapH)+5;
    } else {
      if (c.summary) this.text(c.summary, {size:10,color:C.muted,gap:3});
      if (map) this.mapPicture(`day:${c.day}`);
    }
    const recap=this.album.recaps.find((r)=>r.day===c.day);
    if (recap) this.memory(recap);
    for (const a of c.activities) this.entry(a, c.color);
    this.wikiBlock(this.wiki.get(c.day));
    for (const group of groupPhotos(c.loosePhotos, [])) {
      this.need(60);
      this.subheading("Fotos del día · "+group.label);
      this.photoGrid(group.photos, { cols: 3, boxH: 40 });
    }
  }

  entry(a, color) {
    const d = this.doc;
    const x0 = M + 11;
    const w = CW - 11;
    const firstRow = a.photos.length ? 50 : 0;
    d.setFont("helvetica", "bold");
    d.setFontSize(11.5);
    const titleH=d.splitTextToSize(latin(a.title),w).length*6;
    d.setFont("helvetica", "normal");
    d.setFontSize(9.5);
    const noteH=a.notes ? d.splitTextToSize(latin(a.notes),w).length*4.8 : 0;
    this.need(Math.min(165,16+titleH+noteH+firstRow));
    const top = this.y;
    // insignia: número del lugar en el mapa, o el icono del tipo
    if (a.order) {
      this.fill(color);
      d.circle(M + 4, top + 4.6, 4, "F");
      d.setFont("helvetica", "bold");
      d.setFontSize(9.5);
      this.ink(C.white);
      d.text(String(a.order), M + 4, top + 5.9, { align: "center" });
    } else {
      this.fill(C.soft);
      d.circle(M + 4, top + 4.6, 4, "F");
      d.addImage(emojiPng(a.cat.emoji), "PNG", M + 1.6, top + 2.2, 4.8, 4.8);
    }
    this.text(a.title, { x: x0, w, size: 11.5, style: "bold", gap: 0.3 });
    const parts = [
      a.start_time ? a.start_time.slice(0, 5) : "",
      a.place ? (hasCoords(a) ? { text: a.place, url: mapsUrl(a) } : a.place) : "",
      a.cost != null ? money.format(a.cost) : "",
      a.rating ? { stars: a.rating } : "",
      a.created_by_name ? `por ${a.created_by_name}` : "",
    ].filter(Boolean);
    if (parts.length) this.meta(parts, { x: x0, w });
    if (a.notes) this.text(a.notes, { x: x0, w, size: 9.5, color: "#334155", gap: 1.2 });
    if (a.photos.length && this.y+50>LIMIT) {
      this.page();
      this.text(a.title, {x:x0,w,size:10,style:"bold"});
    }
    this.photoGrid(a.photos, {x:x0,w,cols:3,boxH:36});
    // Un PDF no reproduce audio: se deja constancia de las notas de voz (están en el álbum de la web).
    for (const n of a.audios ?? []) this.text(`Nota de voz de ${n.created_by_name || "alguien"} (${Math.floor(n.seconds / 60)}:${String(n.seconds % 60).padStart(2, "0")})`, { x: x0, w, size: 8.6, style: "italic", color: C.muted, gap: 1.4 });
    if (this.opts.comments) {
      for (const c of a.comments) {
        const label = c.body || (c.attached_audio ? "(nota de voz)" : c.attached_photo ? "(foto)" : "");
        if (label) this.quote({ ...c, body: label }, { x: x0, w, color });
      }
    }
    const added = safeFormat(fullDate, a.created_at);
    const details = [hasCoords(a) ? coords(a) : "", added ? `añadido el ${added}` : ""].filter(Boolean).join("  ·  ");
    this.text(details, { x: x0, w, size: 7.2, color: "#8a98ad", gap: 4.5 });
  }

  wikiBlock(items) {
    if (!items?.length) return;
    this.y += 2;
    this.subheading("Cerca de aquí · Wikipedia");
    for (const item of items) {
      this.need(15);
      const top = this.y;
      this.text(item.title, { size: 9.5, style: "bold", color: C.brand, gap: 0.2 });
      this.doc.link(M, top, CW, 5, { url: item.url });
      this.text(item.extract, { size: 8.6, color: "#475569", gap: 2.4 });
    }
    this.text("Texto de Wikipedia, licencia CC BY-SA 4.0.", { size: 7, color: "#8a98ad", gap: 3 });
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
        d.setFont("helvetica", "normal");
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
        d.setFont("helvetica", "bold");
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
      this.doc.setFont("helvetica", "normal");
      this.doc.setFontSize(10);
      this.ink(C.ink);
      this.tag(`${i+1}. ${a.title}`, M, this.y+3.6,10,C.ink,"left",CW-37,"normal");
      this.doc.setFont("helvetica", "bold");
      this.doc.text(latin(money.format(a.cost)), W - M, this.y + 3.6, { align: "right" });
      this.stroke(C.line);
      this.doc.line(M, this.y + 5.4, W - M, this.y + 5.4);
      this.y += 6.6;
    });
  }

  food() {
    const { food } = this.album;
    if (!food.length) return;
    this.context = "Dónde comimos";
    this.page("");
    this.heading("Dónde comimos", { size: 22 });
    const rated=food.filter((f)=>f.rating);
    const total=food.reduce((a,f)=>a+Number(f.cost||0),0);
    const facts = [[food.length,"Paradas"], [rated.length ? (rated.reduce((a,f)=>a+f.rating,0)/rated.length).toFixed(1).replace(".",",")+" / 5" : "–","Valoración media"], [total ? money.format(total) : "–","Costo previsto"]];
    facts.forEach(([value,label],i)=>{
      const x=M+i*62;
      this.fill(P[(i+1)%P.length]);
      this.doc.roundedRect(x,this.y,58,25,3,3,"F");
      this.tag(value,x+5,this.y+11,15);
      this.tag(label,x+5,this.y+19,9,C.muted);
    });
    this.y+=33;
    this.subheading("Por valoración");
    food.forEach((f, i) => {
      const d = this.doc;
      const photo = f.photos.find((p) => this.images.get(p.id));
      const rowH = photo ? 52 : 23;
      this.need(rowH + 3);
      const top = this.y;
      this.fill(C.soft);
      d.circle(M + 4, top + 4.4, 4, "F");
      d.setFont("helvetica", "bold");
      d.setFontSize(10);
      this.ink(C.brand);
      d.text(String(i + 1), M + 4, top + 5.7, { align: "center" });
      const textX = M + 11;
      const textW = photo ? CW - 11 - 72 : CW - 11;
      this.y = top;
      this.text(f.title, { x: textX, w: textW, size: 11.5, style: "bold", gap: 0.3 });
      const parts = [f.dayTitle, f.place && f.place !== f.title ? f.place : "", f.cost != null ? money.format(f.cost) : "", f.rating ? { stars: f.rating } : ""].filter(Boolean);
      this.meta(parts, { x: textX, w: textW });
      if (photo?.caption) this.text(photo.caption.slice(0,140),{x:textX,w:textW,size:9,style:"italic"});
      if (photo) {
        const img = this.images.get(photo.id);
        const scale = Math.min(66 / img.w, 46 / img.h);
        d.addImage(img.data, "JPEG", W - M - 66 + (66 - img.w * scale) / 2, top + (46 - img.h * scale) / 2, img.w * scale, img.h * scale, undefined, "FAST");
      }
      this.y = Math.max(this.y+3,top + rowH);
      this.stroke(C.line);
      d.line(M, this.y - 1.5, W - M, this.y - 1.5);
    });
  }

  orphans() {
    if (!this.album.orphans.length) return;
    this.context = "Más recuerdos";
    this.page("");
    this.heading("Más recuerdos", { size: 22 });
    this.text("Fotos que no se pudieron situar en un día o en un lugar del itinerario.", { size: 10, color: C.muted, gap: 4 });
    this.photoGrid(this.album.orphans, { cols: 3, boxH: 42 });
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
      function font() {
        d.setFont("helvetica", row[0]==="Total" ? "bold" : "normal");
        d.setFontSize(8.7);
      }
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
    for (let i=2; i<=total; i++) {
      d.setPage(i);
      const label = this.labels.get(i);
      if (!label.banded) {
        this.fill(label.accent);
        d.rect(0,0,W,3,"F");
        this.tag(label.section.toUpperCase(),M,11,8,C.brand);
        if (label.text) this.tag(label.text,W-M,11,8,C.muted,"right",100);
      }
      this.stroke(C.line);
      d.line(M,H-14,W-M,H-14);
      this.tag(this.album.trip.name,M,H-8,8,C.muted,"left",75,"normal");
      if (i>2) {
        this.tag("Volver al índice",W/2,H-8,8.5,C.brand,"center");
        d.link(W/2-20,H-14,40,13,{pageNumber:2});
      }
      this.tag(`${i} / ${total}`,W-M,H-8,8.5,C.ink,"right");
    }
  }
}

// ---------- exportación ----------

const unique = (list) => [...new Map(list.map((p) => [p.id, p])).values()];

// Calidad de las fotos incrustadas: [lado máximo en px, calidad JPEG]. Con muchas fotos se baja un escalón.
const QUALITY = { small: [700, 0.7], normal: [1000, 0.8], high: [1500, 0.86] };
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
  const [maxSide, quality] = photoQuality(opts.quality, photos.length);
  const images = new Map();
  let failed = 0;
  for (const [i, photo] of photos.entries()) {
    onProgress(`Preparando las fotos… ${i + 1} de ${photos.length}`);
    try {
      images.set(photo.id, await loadPhoto(photo, maxSide, { quality }));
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
        gameImages.set(url, await loadPhoto(url, maxSide, { quality }));
      } catch {
        /* esa foto no sale en el PDF */
      }
    }
  }

  // 4. portada con collage
  const coverImages = [];
  for (const photo of album.cover.slice(0, 5)) {
    try {
      const { canvas } = await loadPhoto(photo, 1100, { bitmap: true });
      coverImages.push(canvas);
    } catch {
      /* se omite esa foto en el collage */
    }
  }
  onProgress("Montando el PDF…");
  await sleep(30); // deja respirar a la interfaz antes del trabajo pesado

  const book = new Book(jsPDF, album, maps, images, { opts, wiki });
  book.gameImages = gameImages;
  book.cover(coverCanvas(coverImages));
  book.page(""); // El índice se completa al conocer la página de inicio de cada sección.
  book.section("El viaje en cifras", "Mapa, datos del grupo y momentos destacados", () => book.statsPage());
  book.section("Día a día", "Comparación de jornadas, gastos y horarios de las fotos", () => book.daySummary());
  book.section("Nuestro diario", "Planes, lugares y fotos en orden cronológico", () => {
    for (const c of album.chapters) book.chapter(c);
    book.otherNights();
    book.orphans();
  });
  book.section("A la mesa", "Dónde comimos y qué nos gustó", () => book.food());
  book.section("Las cuentas", "Costos previstos, gastos por categoría y saldos", () => {
    book.expenses();
    book.categories();
    book.ledger();
  });
  book.section("Los viajeros", "Aportes, premios y juegos del grupo", () => {
    book.perPerson();
    book.awards();
    book.games();
  });
  if (opts.appendix) book.section("Guía de consulta", "Lugares, coordenadas e índice de fotos", () => {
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
