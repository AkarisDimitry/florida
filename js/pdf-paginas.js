// Páginas ilustradas del álbum en PDF: compone cada lámina (qué tema lleva, dónde va cada foto, cada nota y cada pegatina) y escribe
// encima el texto. pdf.js hereda de `Pages` para montar el libro entero; los pinceles están en pdf-arte.js.
import * as arte from "./pdf-arte.js";
import { reactionsOf } from "./reacciones.js";
import { hasCoords, safeFormat } from "./util.js";

export const W = arte.W;
export const H = arte.H;
export const M = 14; // margen
export const CW = W - 2 * M; // ancho útil
export const PT = 0.3528; // mm por punto tipográfico
const TOP = 13;
const BOTTOM = H - 17; // debajo va el pie

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// Las tipografías del álbum llevan solo letras latinas: se cambian o quitan los símbolos que no existen (emojis, ★, ≈…).
// Los acentos, la ñ, el € y las comillas tipográficas sí se conservan.
const SWAPS = { "≈": "~", "→": "->", "★": "*", "✓": "ok" };
export const latin = (text) =>
  String(text ?? "")
    .normalize("NFC")
    .replace(/[≈→★✓]/g, (c) => SWAPS[c])
    .replace(/[^\n\u0020-\u007e\u00a0-\u017f–—‘’“”•…€]/gu, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

const capDate = new Intl.DateTimeFormat("es", { timeZone: "America/New_York", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const capDateWall = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
export const when = (p) => safeFormat(p.taken_at ? capDateWall : capDate, p.taken_at || p.created_at);
export const mapsUrl = (o) => `https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}`;
export const love = (photo) => reactionsOf("photo", photo.id).reduce((n, r) => n + r.count, 0);

const FONT = { normal: ["texto", "normal"], bold: ["texto", "bold"], hand: ["mano", "normal"], italic: ["mano", "normal"], title: ["titulo", "normal"] };

// Frases a mano que se cuelan en los huecos, según de qué va la página.
const WHISPERS = {
  playa: ["arena hasta en los bolsillos", "modo playa: activado", "sal, sol y nosotros"],
  mar: ["que el mar nos espere siempre", "olor a sal", "azul por todos lados"],
  comida: ["¡qué rico estaba!", "barriga llena, corazón contento", "repetiríamos sin pensarlo"],
  ciudad: ["perdernos también era el plan", "una esquina, una foto", "la ciudad para nosotros"],
  naturaleza: ["respirar hondo y seguir", "todo muy verde", "silencio... y foto"],
  magia: ["¡otra vez, otra vez!", "un poquito de magia", "volver a ser peques"],
  noche: ["y la noche recién empezaba", "bajo las luces", "una más y nos vamos"],
  camino: ["¿falta mucho?", "la música, a todo volumen", "el camino también es viaje"],
  arte: ["¡cuánto color!", "para mirar dos veces", "arte por todas partes"],
  navidad: ["la Navidad más distinta", "¡felices fiestas!", "con calor y con arbolito"],
  retro: ["para la colección", "qué tiempos... ¡estos!", "guardar para siempre"],
  acuarela: ["momentos así", "pedacitos de viaje", "para acordarse siempre"],
  cuaderno: ["anotado para no olvidar", "esto pasó de verdad", "nota: repetir"],
  kraft: ["recuerdos pegados con cinta", "postal desde acá", "de puño y letra"],
};
const PAPERS = ["torn", "sticky", "bubble", "torn"];

export class Pages {
  constructor(jsPDF, fonts, images, dpi) {
    this.doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    for (const f of fonts) {
      this.doc.addFileToVFS(f.file, f.base64);
      this.doc.addFont(f.file, f.family, f.style);
    }
    this.images = images;
    this.g = arte.sheet(dpi);
    this.themesUsed = new Map();
    this.whispers = new Set();
    this.theme = "";
  }

  fill(hex) { this.doc.setFillColor(...rgb(hex)); }
  ink(hex) { this.doc.setTextColor(...rgb(hex)); }
  stroke(hex) { this.doc.setDrawColor(...rgb(hex)); }
  font(style = "normal", size) {
    this.doc.setFont(...FONT[style]);
    if (size) this.doc.setFontSize(size);
  }
  get pageNumber() { return this.doc.internal.getCurrentPageInfo().pageNumber; }
  width(str, style, size) {
    this.font(style, size);
    return this.doc.getTextWidth(str);
  }

  // ---------- láminas ----------

  // Empieza una lámina. `on`: página ya creada (portada e índice); si no, se añade una. Se cierra con finish().
  start({ hint = {}, theme, seed, on = 0 }) {
    if (on) this.doc.setPage(on);
    else this.doc.addPage();
    const name = theme || arte.chooseTheme(hint, this.themesUsed, this.theme);
    this.theme = name;
    const r = arte.seeded(`${seed}:${this.pageNumber}`), g = this.g;
    g.save();
    arte.background(g, name, r);
    return { g, r, name, t: arte.THEMES[name], ops: [], busy: [], shapes: new Set() };
  }

  finish(art, { stickers = 7, doodles = 6, whisper = false, foot = true, from = 0 } = {}) {
    const { g } = art;
    if (whisper) this.whisper(art);
    this.decorate(art, stickers, doodles);
    if (foot) {
      g.fillStyle = "rgba(255,255,255,.82)";
      g.beginPath();
      g.roundRect(9, H - 13, W - 18, 9, 4.5);
      g.fill();
    }
    g.restore();
    if (!from) this.doc.addImage(g.canvas.toDataURL("image/jpeg", 0.84), "JPEG", 0, 0, W, H, undefined, "FAST");
    else {
      // Solo la parte de abajo: lo ya escrito arriba no se toca.
      const y = Math.round(from * g.px), strip = Object.assign(document.createElement("canvas"), { width: g.canvas.width, height: g.canvas.height - y });
      strip.getContext("2d").drawImage(g.canvas, 0, -y);
      this.doc.addImage(strip.toDataURL("image/jpeg", 0.84), "JPEG", 0, y / g.px, W, H - y / g.px, undefined, "FAST");
    }
    for (const draw of art.ops) draw();

  }

  // Texto girado y centrado en (x, y); `turn` en grados, a favor de las agujas del reloj como en el canvas.
  spin(str, x, y, turn, { style = "hand", size = 12, color = "#33415c", width = CW, align = "center" } = {}) {
    let value = latin(str).replace(/\n/g, " ");
    const natural = this.width(value, style, size);
    if (natural > width) {
      size = Math.max(size * 0.72, (size * width) / natural);
      if (this.width(value, style, size) > width) {
        while (value.length > 1 && this.width(`${value}…`, style, size) > width) value = value.slice(0, -1).trimEnd();
        value += "…";
      }
    }
    const w = this.width(value, style, size), a = (turn * Math.PI) / 180;
    const back = align === "center" ? w / 2 : align === "right" ? w : 0, down = size * PT * 0.33;
    this.ink(color);
    this.doc.text(value, x - Math.cos(a) * back - Math.sin(a) * down, y - Math.sin(a) * back + Math.cos(a) * down, { angle: -turn });
    return w;
  }

  // Reparte pegatinas y garabatos por los huecos. En las fotos solo pueden asomar por una esquina.
  decorate(art, stickers, doodles) {
    const { g, r, t, busy } = art;
    const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
    const box = (x, y, s) => ({ x0: x - s / 2, y0: y - s / 2, x1: x + s / 2, y1: y + s / 2 });
    const photos = busy.filter((b) => b.photo);
    const spot = (s, corner) => {
      let best = null;
      for (let i = 0; i < 70; i++) {
        const p = corner && photos.length ? r.pick(photos) : null;
        const x = p ? r.pick([p.x0, p.x1]) + r(-3, 3) : r(s * 0.45, W - s * 0.45);
        const y = p ? r.pick([p.y0, p.y1]) + r(-3, 3) : r(s * 0.6, BOTTOM - s * 0.45);
        if (x < s * 0.42 || x > W - s * 0.42 || y < s * 0.5 || y > BOTTOM - s * 0.3) continue;
        const me = box(x, y, s * 1.1);
        let cost = 0;
        for (const b of busy) {
          const o = overlap(me, b);
          if (o && !(b.photo && corner && o < s * s * 0.42 && o < (b.x1 - b.x0) * (b.y1 - b.y0) * 0.05)) { cost = Infinity; break; }
          cost += o;
        }
        if (cost !== Infinity && (!best || cost < best.cost)) best = { x, y, cost, over: cost > 0 };
      }
      return best;
    };
    const list = r.shuffle(t.stickers);
    for (let i = 0; i < stickers; i++) {
      // Primero alguna grande si hay un hueco grande; después, las pequeñas en las esquinas de las fotos y por los márgenes.
      const size = i < 2 ? r(24, 32) : r(9.5, 15), at = spot(size, i > 1 && i % 3 !== 0);
      const s = at ? size : r(9, 12), place = at || spot(s, false);
      if (!place) continue;
      arte.sticker(g, list[i % list.length], place.x, place.y, s, r(-20, 20), place.over ? 0.88 : 1);
      busy.push(box(place.x, place.y, s * 1.15));
    }
    for (let i = 0; i < doodles; i++) {
      const s = r(3, 5.5), at = spot(s * 2.4, false);
      if (!at) continue;
      arte.doodle(g, r.pick(["heart", "star", "spiral", "spark", "swirl"]), at.x, at.y, s, t.dark ? "rgba(255,236,170,.8)" : `${r.pick([t.a, t.c, t.title])}bb`, r(-0.5, 0.5));
      busy.push(box(at.x, at.y, s * 2.2));
    }
  }

  // Una frase escrita a mano en un hueco, si lo hay.
  whisper(art) {
    const { r, t, name, busy } = art;
    const str = r.shuffle(WHISPERS[name] ?? []).find((w) => !this.whispers.has(w));
    if (!str) return;
    const size = 19, w = this.width(str, "hand", size) + 6, h = 13;
    for (let i = 0; i < 160; i++) {
      const x = r(8 + w / 2, W - 8 - w / 2), y = r(TOP + 4, BOTTOM - 10);
      const me = { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 };
      if (me.x0 < 7 || me.x1 > W - 7 || busy.some((b) => me.x0 < b.x1 && me.x1 > b.x0 && me.y0 < b.y1 && me.y1 > b.y0)) continue;
      const turn = r(-4, 4);
      arte.wash(art.g, me.x0 + 3, me.y0 + 3, w - 6, h - 6, name, 0.55);
      busy.push(me);
      this.whispers.add(str);
      art.ops.push(() => this.spin(str, x, y, turn, { size, color: t.title }));
      return;
    }
  }

  // ---------- fotos ----------

  async decode(photos) {
    const out = new Map();
    for (const p of photos) if (!out.has(p.id) && this.images.has(p.id)) out.set(p.id, await createImageBitmap(this.images.get(p.id).blob));
    return out;
  }
  aspect(p) {
    const { w, h } = this.images.get(p.id);
    return w / h;
  }

  // Pega las fotos en sus celdas, cada una con una forma distinta, girada y con su pie.
  paste(art, photos, cells, bitmaps) {
    const { g, r, t, shapes } = art;
    const biggest = cells.reduce((m, c, i) => (c.w * c.h > cells[m].w * cells[m].h ? i : m), 0);
    // Las grandes primero: las pequeñas quedan pegadas encima.
    const order = cells.map((_, i) => i).sort((a, b) => cells[b].w * cells[b].h - cells[a].w * cells[a].h);
    const late = []; // pies y reacciones, cuando ya están todas las fotos: así ninguna los tapa
    for (const i of order) {
      const p = photos[i], cell = cells[i], image = bitmaps.get(p.id);
      if (!image) continue;
      const a = image.width / image.height, small = Math.min(cell.w, cell.h) < 46;
      const options = (i === biggest || photos.length < 3 ? arte.HERO_SHAPES : arte.ALL_SHAPES).filter((s) =>
        s === "arch" ? a < 0.95 : s === "circle" || s === "cloud" ? a > 0.72 && a < 1.45 && !shapes.has("circle") && !shapes.has("cloud") : s === "film" ? a > 1 : s === "polaroid" ? cell.h > 40 : true);
      const fresh = options.filter((s) => !shapes.has(s)), shape = r.pick(fresh.length ? fresh : options);
      shapes.add(shape);
      const polaroid = shape === "polaroid", side = polaroid ? 11 : 9, foot = polaroid ? 20 : 13;
      const turn = r(1.2, small ? 6 : 4) * (r() < 0.5 ? -1 : 1);
      const lean = Math.abs(Math.sin((turn * Math.PI) / 180));
      const w = Math.max(18, cell.w - side - cell.h * lean * 0.55), h = Math.max(18, cell.h - foot - cell.w * lean * 0.55);
      const spec = { x: cell.x + cell.w / 2 + r(-0.8, 0.8), y: cell.y + cell.h / 2 - (foot - side) / 2, w, h, turn, shape, seed: p.id, border: r() < 0.75 ? "#ffffff" : arte.blend(r.pick([t.a, t.b, t.c]), "#ffffff", 0.55) };
      arte.framed(g, image, spec);
      if (r() < 0.2) arte.lightLeak(g, spec, r.pick(["#ffb36b", "#ff8fb0", "#ffe08a"]));
      const rad = (turn * Math.PI) / 180, at = (dx, dy) => [spec.x + Math.cos(rad) * dx - Math.sin(rad) * dy, spec.y + Math.sin(rad) * dx + Math.cos(rad) * dy];
      if (polaroid || shape === "torn" || shape === "print" || (shape === "stamp" && r() < 0.3)) {
        const top = h / 2 + (shape === "print" ? 1.5 : 3);
        if (r() < 0.55) arte.tape(g, ...at(0, -top), r(18, 26), turn + r(-8, 8), arte.blend(r.pick([t.a, t.c, t.b]), "#ffffff", 0.12), r);
        else for (const dir of [-1, 1]) arte.tape(g, ...at(dir * (w / 2 - 1), -h / 2), 14, turn + dir * 42, arte.blend(t.c, "#ffffff", 0.12), r);
      }
      art.busy.push({ photo: true, x0: spec.x - w / 2 - 3, y0: spec.y - h / 2 - 3, x1: spec.x + w / 2 + 3, y1: spec.y + h / 2 + (polaroid ? 15 : 3) });
      if (hasCoords(p)) art.ops.push(() => this.doc.link(spec.x - w / 2, spec.y - h / 2, w, h, { url: mapsUrl(p) }));
      late.push(() => {
        this.caption(art, p, spec, at, polaroid);
        const hearts = reactionsOf("photo", p.id).sort((x, y) => y.count - x.count), total = hearts.reduce((n, x) => n + x.count, 0);
        if (total) {
          const [hx, hy] = at(w / 2 - 2, -h / 2 + 3);
          arte.sticker(g, hearts[0].emoji, hx, hy, 10, turn + 8, 0.95);
          if (total > 1) {
            arte.sticker(g, "⚪", hx + 5, hy + 4, 5.4, 0);
            art.ops.push(() => this.spin(String(total), hx + 5, hy + 4.1, 0, { style: "bold", size: 8.5, color: "#c0446a" }));
          }
          art.busy.push({ x0: hx - 7, y0: hy - 7, x1: hx + 9, y1: hy + 8 });
        }
      });
    }
    for (const draw of late) draw();
  }

  // Pie de foto: en la Polaroid, sobre el marco; en las demás, una tirita de papel que muerde el borde de abajo.
  caption(art, p, { w, h, turn }, at, polaroid) {
    const { g, r } = art, who = p.created_by_name || "", date = when(p);
    const credit = [who, date].filter(Boolean).join(" · "), color = "#3a4256";
    if (polaroid) {
      const main = latin(p.caption) || credit, [x, y] = at(0, h / 2 + 4.8);
      art.ops.push(() => this.spin(main, x, y, turn, { size: 14.5, color, width: w + 1 }));
      if (latin(p.caption)) {
        const [x2, y2] = at(0, h / 2 + 9.8);
        art.ops.push(() => this.spin(credit, x2, y2, turn, { style: "normal", size: 7, color: "#6b7285", width: w }));
      }
    } else {
      const text = latin(p.caption) ? `${latin(p.caption)}${who ? ` — ${who}` : ""}` : credit;
      if (!text) return;
      const strip = Math.min(w * 0.96, this.width(text, "hand", 12.5) + 7), [x, y] = at(r(-1, 1) * Math.max(0, (w - strip) / 2 - 2), h / 2 + 2.6), tilt = turn + r(-1.5, 1.5);
      g.save();
      g.translate(x, y);
      g.rotate((tilt * Math.PI) / 180);
      g.shadowColor = "rgba(40,40,60,.25)";
      g.shadowBlur = 1.2 * g.px;
      g.shadowOffsetY = 0.4 * g.px;
      g.fillStyle = "#fffdf6";
      g.beginPath();
      g.roundRect(-strip / 2, -2.9, strip, 5.8, 0.8);
      g.fill();
      g.restore();
      art.ops.push(() => this.spin(text, x, y, tilt, { size: 12.5, color, width: strip - 4 }));
      art.busy.push({ x0: x - strip / 2, y0: y - 4, x1: x + strip / 2, y1: y + 4 });
    }
  }

  // ---------- papelitos de texto ----------

  // Párrafos medidos a un ancho: [{ text, style, size, color, gap, url, stars }] → renglones con su alto.
  lines(parts, w) {
    const out = [];
    for (const part of parts) {
      const { style = "normal", size = 10, lh = 1.34, gap = 1.4 } = part;
      const step = size * PT * lh;
      if (part.stars) {
        out.push({ ...part, h: 5.4 });
        continue;
      }
      this.font(style, size);
      const rows = this.doc.splitTextToSize(latin(part.text), w).filter((row) => row !== "" || part.text.includes("\n"));
      rows.forEach((row, i) => out.push({ ...part, style, size, text: row, h: step + (i === rows.length - 1 ? gap : 0) }));
    }
    return out;
  }
  // Escribe los renglones a partir de (x, y).
  write(rows, x, y, color) {
    const d = this.doc;
    for (const row of rows) {
      if (row.stars) this.stars(x, y + 2, row.stars, 1.9);
      else {
        this.font(row.style, row.size);
        this.ink(row.color || color);
        d.text(row.text, x, y + row.size * PT * 0.95);
        if (row.url) {
          const w = d.getTextWidth(row.text);
          this.stroke(row.color || color);
          d.setLineWidth(0.2);
          d.line(x, y + row.size * PT * 1.1, x + w, y + row.size * PT * 1.1);
          d.link(x, y, w, row.h, { url: row.url });
        }
      }
      y += row.h;
    }
  }
  // Estrellas dibujadas (las tipografías no llevan ★). Devuelve el ancho ocupado.
  stars(x, cy, n, r = 1.7) {
    const d = this.doc;
    for (let i = 0; i < 5; i++) {
      const cx = x + r + i * (r * 2 + 0.7);
      const pts = Array.from({ length: 10 }, (_, k) => {
        const a = (-90 + k * 36) * (Math.PI / 180), rr = k % 2 ? r * 0.45 : r;
        return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
      });
      this.fill(i < n ? "#eaa21f" : "#dcdfe6");
      d.lines(pts.slice(1).map((p, k) => [p[0] - pts[k][0], p[1] - pts[k][1]]), pts[0][0], pts[0][1], [1, 1], "F", true);
    }
    return 5 * (r * 2 + 0.7);
  }

  card(art, rows, { x, y, w, h }, { badge, emoji, kind } = {}) {
    const { g, r, t } = art;
    const color = r.pick(["#fffdf7", arte.blend(t.dark ? "#ffe29a" : t.b, "#ffffff", 0.66), arte.blend(t.dark ? "#d9c8ff" : t.c, "#ffffff", 0.7)]);
    const paper = kind || r.pick(PAPERS);
    arte.note(g, paper, x, y, w, h, color, r);
    if (paper !== "bubble") arte.tape(g, x + w / 2 + r(-w / 5, w / 5), y, r(20, 30), r(-5, 5), arte.blend(t.dark ? "#c78bd6" : t.a, "#ffffff", 0.18), r);
    art.busy.push({ x0: x - 1, y0: y - 3, x1: x + w + 1, y1: y + h + (paper === "bubble" ? 5 : 1) });
    if (badge) {
      const bx = x + 1, by = y + 2;
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(bx, by, 5.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = t.dark ? "#8a5fd0" : t.title;
      g.beginPath();
      g.arc(bx, by, 4.4, 0, Math.PI * 2);
      g.fill();
      art.ops.push(() => this.spin(String(badge), bx, by, 0, { style: "title", size: 11, color: "#ffffff" }));
      art.busy.push({ x0: bx - 6, y0: by - 6, x1: bx + 6, y1: by + 6 });
    }
    if (emoji) {
      arte.sticker(g, emoji, x + w - 3, y + 2, 11, r(-6, 14));
      art.busy.push({ x0: x + w - 11, y0: y - 6, x1: x + w + 5, y1: y + 10 });
    }
    art.ops.push(() => this.write(rows, x + 7, y + 6.5, "#39435c"));
  }

  // ---------- composición automática ----------

  // Pone las «piezas» ({ parts, photos, badge, emoji, hint }) en tantas láminas como hagan falta. Cada pieza es un papelito con texto y
  // sus fotos. `opener(art)` dibuja la cabecera de la primera lámina y devuelve hasta dónde llega.
  async compose(pieces, { seed, opener, loose = [], hint = {} }) {
    const queue = [];
    for (const piece of pieces) this.slice(piece, queue);
    const spare = [...loose]; // fotos sueltas: rellenan los huecos y, si sobran, forman collages al final
    let first = true, lastSide = "";
    while (queue.length || spare.length || first) {
      const top = first && opener ? opener.height : TOP;
      const batch = [];
      let used = 0, room = BOTTOM - 4 - top;
      while (queue.length && (batch.length < (queue[0].photos.length ? 3 : 6) || !batch.length)) {
        let need = this.least(queue[0]);
        if (used + need > room && room - used > 100) need = this.part(queue, room - used) ?? need;
        if (used + need > room && (batch.length || (first && opener && need > room))) break;
        used += Math.min(need, room);
        batch.push(queue.shift());
        if (batch.filter((p) => p.photos.length).length > 2) break;
      }
      // Sitio de sobra: entran fotos sueltas.
      const slack = room - used;
      if (spare.length && slack > 88) batch.push({ parts: [], photos: spare.splice(0, this.share(spare.length, slack > 190 ? 7 : slack > 130 ? 4 : 2)), min: 88 });
      const own = batch.find((p) => p.photos.length) ?? batch[0];
      const art = this.start({ seed, hint: { ...hint, ...(batch.length ? own.hint : {}) } });
      const shown = [...(first && opener?.photos ? opener.photos : []), ...batch.flatMap((p) => p.photos)];
      const bitmaps = await this.decode(shown);
      let y = top;
      if (first && opener) opener.draw(art, bitmaps);
      const weight = batch.reduce((n, p) => n + Math.sqrt(p.photos.length), 0);
      const free = Math.max(0, room - batch.reduce((n, p) => n + this.least(p), 0));
      for (const piece of batch) {
        const h = this.least(piece) + (weight ? (free * Math.sqrt(piece.photos.length)) / weight : Math.min(free / batch.length, 26));
        lastSide = this.block(art, piece, { x: 11, y, w: W - 22, h: Math.min(h, BOTTOM - 2 - y) }, lastSide, bitmaps);
        y += h;
      }
      this.finish(art, { whisper: true, stickers: 8 });
      for (const b of bitmaps.values()) b.close?.();
      first = false;
    }
  }

  // Si la próxima pieza no entra pero queda buen sitio, se adelantan su texto y las fotos que quepan; el resto pasa a la siguiente lámina.
  part(queue, room) {
    const [piece] = queue, total = piece.photos.length;
    for (let n = Math.min(total - 1, total === 3 ? 1 : total - 2); n > 0; n--) {
      const head = { ...piece, photos: piece.photos.slice(0, n) }, need = this.least(head);
      if (need > room) continue;
      queue.splice(0, 1, head, { ...piece, parts: [], photos: piece.photos.slice(n), badge: 0, emoji: "" });
      return need;
    }
    return null;
  }

  // Cuántas fotos van en este collage para no dejar una sola en el siguiente.
  share(total, max) {
    if (total <= max) return total;
    const groups = Math.ceil(total / max);
    return Math.ceil(total / groups);
  }

  // Una actividad con muchas fotos o mucho texto se reparte en varias piezas.
  slice(piece, queue) {
    const photos = piece.photos.filter((p) => this.images.has(p.id));
    const rows = this.lines(piece.parts, 104);
    const limit = 150, chunks = [[]];
    let h = 0;
    for (const row of rows) {
      if (h + row.h > limit) chunks.push([]), (h = 0);
      chunks.at(-1).push(row);
      h += row.h;
    }
    if (chunks.length > 1) {
      // Texto larguísimo: hojas de texto primero, fotos después.
      chunks.forEach((part, i) => queue.push({ ...piece, parts: part.map((row) => ({ ...row, gap: 0 })), photos: [], badge: i ? 0 : piece.badge, emoji: i ? "" : piece.emoji }));
      if (photos.length) this.slice({ ...piece, parts: [], photos }, queue);
      return;
    }
    const groups = [], max = piece.parts.length ? 5 : 7;
    for (let left = [...photos]; left.length; ) groups.push(left.splice(0, this.share(left.length, max)));
    if (!groups.length) groups.push([]);
    groups.forEach((group, i) => (piece.parts.length || group.length) && queue.push({ ...piece, parts: i ? [] : piece.parts, photos: group, badge: i ? 0 : piece.badge, emoji: i ? "" : piece.emoji }));
  }

  height(rows) { return rows.reduce((n, row) => n + row.h, 0) + 12; }
  least(piece) {
    if (piece.min) return piece.min;
    const n = piece.photos.length;
    if (!n) return this.height(this.lines(piece.parts, 126)) + 9;
    const text = piece.parts.length ? this.height(this.lines(piece.parts, 58)) + 8 : 0;
    return Math.min(250, Math.max(text, [0, 84, 98, 122, 160, 196, 220, 240][n] ?? 240));
  }

  // Coloca una pieza en su caja: prueba el papelito a cada lado de las fotos y se queda con el reparto más lucido.
  block(art, piece, box, lastSide, bitmaps) {
    const { r } = art, { photos } = piece;
    const place = (w) => {
      const rows = this.lines(piece.parts, w - 14);
      return { rows, w: Math.min(w, Math.max(...rows.map((row) => (row.stars ? 26 : this.width(row.text, row.style, row.size))), 40) + 15), h: this.height(rows) };
    };
    if (!photos.length) {
      const { rows, w, h } = place(140), left = lastSide !== "left";
      this.card(art, rows, { x: left ? box.x + r(2, 8) : box.x + box.w - w - r(2, 8), y: box.y + Math.max(3, (box.h - h) / 2), w, h }, piece);
      return left ? "left" : "right";
    }
    const aspects = photos.map((p) => this.aspect(p) * 0.94); // el pie ocupa algo de alto
    if (!piece.parts.length) {
      this.paste(art, photos, arte.collage(aspects, box, r).cells, bitmaps);
      return "";
    }
    let best = null;
    for (const side of ["left", "right", "top", "bottom"]) {
      const across = side === "top" || side === "bottom";
      for (const width of across ? [112, 148] : [66, 76]) {
        const text = place(width), room = across ? { ...box, h: box.h - text.h - 6 } : { ...box, w: box.w - text.w - 3 };
        if (text.h + 5 > box.h || room.h < 52 || room.w < 52) continue;
        if (side === "left") room.x += text.w + 3;
        if (side === "top") room.y += text.h + 6;
        const found = arte.collage(aspects, room, r, 70);
        const score = found.score * (found.area / (box.w * box.h)) ** 0.5 * (side === lastSide ? 0.82 : 1) * r(0.94, 1.06);
        if (!best || score > best.score) best = { side, text, found, score, room };
      }
    }
    if (!best) {
      // No entra junto: el texto arriba y las fotos en lo que quede.
      const text = place(168), h = Math.max(50, box.h - text.h - 6);
      best = { side: "top", text, found: arte.collage(aspects, { ...box, y: box.y + box.h - h, h }, r, 70) };
    }
    const { side, text, found } = best, slackX = Math.max(0, box.w - text.w - 4), slackY = Math.max(0, box.h - text.h - 6);
    this.paste(art, photos, found.cells, bitmaps);
    const x = side === "left" ? box.x + 1 : side === "right" ? box.x + box.w - text.w - 1 : box.x + 2 + r.pick([0, 0.5, 1]) * slackX;
    const y = side === "top" ? box.y + 3 : side === "bottom" ? box.y + box.h - text.h - 2 : box.y + 3 + r.pick([0.08, 0.5, 0.85]) * slackY;
    this.card(art, text.rows, { x, y, w: text.w, h: text.h }, piece);
    return side;
  }
}

