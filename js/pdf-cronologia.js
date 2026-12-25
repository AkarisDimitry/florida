// Dos láminas del álbum: la cronología (quién llegó y quién se fue, con el tiempo que estuvo cada persona) y el calendario del viaje.
import * as arte from "./pdf-arte.js";
import { H } from "./pdf-paginas.js";
import { utc, formatTemp } from "./util.js";
import { describeWeather } from "./weather.js";

const fmt = (options) => new Intl.DateTimeFormat("es", { timeZone: "UTC", ...options });
const short = fmt({ weekday: "short", day: "numeric", month: "short" }), dayMonth = fmt({ day: "numeric", month: "short" }), monthName = fmt({ month: "long", year: "numeric" });
const upper = (day) => short.format(utc(day)).replace(/[.,]/g, "").toUpperCase();
const COLORS = ["#ff9f8a", "#8fcfc4", "#b9a2f2", "#f6c65b", "#86bdea", "#f29bc1", "#a5cf8a"];
const INK = { in: ["#8fcfc4", "#c9ece4", "#3aa58e"], out: ["#b9a2f2", "#ded3fa", "#8a6fe0"], star: ["#ffd166", "#ffedb8", "#c98a1b"] }; // [nodo, casilla, trazo]
// Estado del tiempo en una o dos palabras: en una casilla del calendario no cabe «Parcialmente nublado».
const SKY = [[1, "Soleado"], [2, "Sol y nubes"], [3, "Nublado"], [48, "Niebla"], [57, "Llovizna"], [67, "Lluvia"], [77, "Nieve"], [82, "Lluvia"], [86, "Nieve"], [99, "Tormenta"]];
const skyName = (code) => (code == null ? "" : SKY.find(([top]) => code <= top)?.[1] ?? "");
const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function before(album) {
  const rows = album.perDay.filter((d) => d.phase === "antes");
  if (!rows.length) return null;
  const photos = rows.reduce((n, d) => n + d.photos, 0), plans = rows.reduce((n, d) => n + d.plans, 0);
  const facts = [photos && count(photos, "foto", "fotos"), plans && count(plans, "plan", "planes")].filter(Boolean).join(" y ");
  return { day: rows[0].day, emoji: "🧳", title: "Modo valija", sub: facts ? `${facts} de la previa` : "la previa también cuenta", when: "ANTES DE DESPEGAR", color: "#f6c65b" };
}

export function timelinePages(book) {
  const { album } = book, { timeline } = album;
  if (!timeline) return;
  const prologue = before(album), { today } = timeline;
  const nodes = timeline.points.map((p) => ({
    day: p.day, emoji: p.emoji, title: p.title, sub: p.route || (p.day > today && p.dir === "in" ? "¡ya falta menos!" : ""), future: p.day > today,
    when: `${upper(p.day)} · ${p.info.phase === "viaje" ? p.info.name : p.info.text}`.toUpperCase(), color: INK[p.dir][0],
  }));
  if (prologue) nodes.unshift(prologue);
  const next = nodes.findIndex((n) => n.future), perPage = Math.ceil(nodes.length / Math.ceil(nodes.length / 10)), now = nodes.findIndex((n) => n.day === today);
  const people = timeline.stays.filter((s) => s.days > 0), needs = 24 + people.length * 8.5;
  for (let from = 0; from < nodes.length; from += perPage) {
    const rows = nodes.slice(from, from + perPage), last = from + perPage >= nodes.length;
    const room = H - 20 - 50, fits = last && people.length && rows.length * 19 + needs <= room;
    const step = Math.min(27, (room - (fits ? needs : 0)) / rows.length);
    const art = book.start({ theme: "camino", seed: `cronologia${from}` }), { g, r, t } = art;
    book.banner(from ? "La cronología, sigue" : "La cronología", "quién llegó, quién se fue y cuándo").draw(art);
    const at = rows.map((_, i) => ({ x: i % 2 ? 114 : 96, y: 52 + step * (i + 0.5) }));
    g.save();
    g.strokeStyle = t.title;
    g.lineWidth = 1.1;
    g.lineCap = "round";
    g.setLineDash([0.2, 3]);
    g.beginPath();
    g.moveTo(at[0].x, at[0].y);
    for (let i = 1; i < at.length; i++) g.bezierCurveTo(at[i - 1].x + (i % 2 ? -16 : 16), at[i - 1].y + step * 0.6, at[i].x + (i % 2 ? 16 : -16), at[i].y - step * 0.6, at[i].x, at[i].y);
    g.stroke();
    g.restore();
    rows.forEach((n, i) => {
      const { x, y } = at[i], left = i % 2 === 0, w = 72, h = Math.min(20, step - 3), cx = left ? 13 : 125, turn = 0;
      arte.note(g, "torn", cx, y - h / 2, w, h, arte.blend(n.color, "#ffffff", n.future ? 0.82 : 0.6), r);
      arte.blot(g, x, y, 8.6, 8.6, n.color, r);
      arte.sticker(g, n.emoji, x, y, 11, r(-6, 6));
      art.busy.push({ x0: cx - 2, y0: y - h / 2 - 2, x1: cx + w + 2, y1: y + h / 2 + 2 }, { x0: x - 11, y0: y - 11, x1: x + 11, y1: y + 11 });
      art.ops.push(() => {
        const lx = cx + 5, k = n.sub ? 1 : 0;
        book.spin(n.when, lx, y - (k ? h * 0.29 : h * 0.2), turn, { style: "bold", size: 7.6, color: t.title, align: "left", width: w - 9 });
        book.spin(n.title, lx, y + (k ? 0 : h * 0.17), turn, { style: "title", size: 13, color: "#22334d", align: "left", width: w - 9 });
        if (k) book.spin(n.sub, lx, y + h * 0.31, turn, { size: 13.5, color: t.ink, align: "left", width: w - 9 });
      });
      // Del otro lado del camino: cuánto pasó desde el punto anterior, o dónde estamos hoy.
      const prev = nodes[from + i - 1], gap = prev && prev !== prologue ? daysBetween(prev.day, n.day) : 0;
      const label = from + i === (now < 0 ? next : now) ? "¡acá estamos!" : gap > 0 ? (gap === 1 ? "al día siguiente" : `${gap} días después`) : "";
      if (label) {
        const sx = left ? 149 : 61;
        art.busy.push({ x0: sx - 22, y0: y - 6, x1: sx + 22, y1: y + 6 });
        arte.wash(g, sx - 17, y - 3, 34, 6, art.name, 0.5);
        art.ops.push(() => book.spin(label, sx, y, left ? 3 : -3, { size: 16, color: label === "¡acá estamos!" ? t.title : t.ink, width: 50 }));
      }
    });
    if (fits) stays(book, art, people, timeline, 52 + step * rows.length + 3);
    book.finish(art, { stickers: 6, doodles: 5 });
    if (last && people.length && !fits) {
      const extra = book.start({ theme: "acuarela", seed: "estancias" });
      book.banner("Cuánto estuvimos", "cada cual, de su llegada a su partida").draw(extra);
      stays(book, extra, people, timeline, 62, 17);
      book.finish(extra, { stickers: 8, doodles: 6, whisper: true });
    }
  }
}

// Una franja por persona sobre los días del viaje.
function stays(book, art, people, { together }, y0, row = 8.5) {
  const { g, r, t } = art, { start, end } = book.album.trip, total = daysBetween(start, end) + 1, x0 = 48, w = 142, bar = row * 0.66, mid = 1 + bar / 2;
  const at = (day) => x0 + (daysBetween(start, day) / total) * w, h = 19 + people.length * row;
  arte.note(g, "torn", 11, y0, 188, h, "#fffdf7", r);
  art.busy.push({ x0: 9, y0: y0 - 2, x1: 201, y1: y0 + h + 2 });
  if (together) {
    g.fillStyle = "rgba(255,209,102,.38)";
    g.beginPath();
    g.roundRect(at(together.from), y0 + 10, (together.days / total) * w, people.length * row + 1, 2);
    g.fill();
  }
  people.forEach((p, i) => {
    const y = y0 + 11 + i * row, color = COLORS[i % COLORS.length], x = at(p.from), wide = (p.days / total) * w;
    g.fillStyle = "rgba(60,70,100,.07)";
    g.beginPath();
    g.roundRect(x0, y + 1, w, bar, bar / 2);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y + 1, wide, bar, bar / 2);
    g.fill();
    art.ops.push(() => {
      book.spin(p.name, 43, y + mid, 0, { style: "title", size: 10.5, color: "#22334d", align: "right", width: 29 });
      book.spin(count(p.days, "día", "días"), x + wide / 2, y + mid, 0, { style: "bold", size: 7.6, color: "#22334d", width: Math.max(12, wide - 2) });
    });
  });
  art.ops.push(() => {
    book.spin(dayMonth.format(utc(start)), x0, y0 + 6, 0, { style: "bold", size: 7.6, color: t.title, align: "left" });
    book.spin(dayMonth.format(utc(end)), x0 + w, y0 + 6, 0, { style: "bold", size: 7.6, color: t.title, align: "right" });
    if (together) book.spin(`todos juntos: ${count(together.days, "día", "días")}`, at(together.from) + ((together.days / total) * w) / 2, y0 + h - 4.4, 0, { size: 14, color: t.title, width: 90 });
  });
}

// El calendario, mes a mes: los días del viaje con su número, las llegadas y partidas, y una foto de cada día.
export async function calendarPages(book) {
  const { album } = book, { start, end } = album.trip, points = album.timeline?.points ?? [];
  if (!start || !end) return;
  const pick = new Map();
  for (const c of album.chapters) {
    const p = [...c.activities.flatMap((a) => a.photos), ...c.loosePhotos].find((x) => book.images.has(x.id));
    if (p) pick.set(c.day, p);
  }
  const months = new Set([start, end, ...album.perDay.map((d) => d.day), ...points.map((p) => p.day)].map((d) => d.slice(0, 7)));
  for (let d = utc(start); d <= utc(end); d = new Date(+d + 864e5)) months.add(d.toISOString().slice(0, 7));
  const list = [...months].sort(), byDay = new Map(album.perDay.map((d) => [d.day, d]));
  for (let i = 0; i < list.length; i += 2) {
    const pair = list.slice(i, i + 2), art = book.start({ theme: "cuaderno", seed: `calendario${i}` }), { g, r, t } = art;
    const bitmaps = await book.decode([...pick].filter(([d]) => pair.includes(d.slice(0, 7))).map(([, p]) => p));
    book.banner(i ? "El calendario, sigue" : "El calendario", "cada día con su clima y lo más importante").draw(art);
    pair.forEach((month, k) => {
      const first = utc(`${month}-01`), lead = (first.getUTCDay() + 6) % 7, size = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      const rows = Math.ceil((lead + size) / 7), top = 51 + k * 113, cw = 26, ch = Math.min(17.6, 90 / rows), x0 = 14;
      arte.note(g, "torn", 10, top, 190, 17 + rows * ch + 3, "#fffdf7", r);
      arte.tape(g, r(50, 150), top, 28, r(-4, 4), arte.blend([t.a, "#ffb3a7"][k], "#ffffff", 0.1), r);
      art.busy.push({ x0: 6, y0: top - 4, x1: 204, y1: top + 21 + rows * ch });
      const guess = [...(album.weather ?? [])].some(([d, x]) => d.startsWith(month) && x?.tmax != null && x.kind !== "observed");
      art.ops.push(() => {
        book.spin(monthName.format(first), 17, top + 7.5, 0, { style: "title", size: 17, color: t.title, align: "left" });
        if (guess) book.spin("clima en gris: previsión o lo habitual en esa fecha", 196, top + 8.5, 0, { style: "normal", size: 7.5, color: "#6b7285", align: "right", width: 90 });
        "LMXJVSD".split("").forEach((l, c) => book.spin(l, x0 + cw * (c + 0.5), top + 14, 0, { style: "bold", size: 7.5, color: "#6b7285" }));
      });
      for (let n = 1; n <= size; n++) {
        const day = `${month}-${String(n).padStart(2, "0")}`, slot = lead + n - 1, x = x0 + (slot % 7) * cw + 0.7, y = top + 17 + Math.floor(slot / 7) * ch + 0.7, w = cw - 1.4, h = ch - 1.4;
        const number = day >= start && day <= end ? daysBetween(start, day) + 1 : 0, photo = bitmaps.get(pick.get(day)?.id), marks = points.filter((p) => p.day === day);
        const early = !number && byDay.has(day), sky = number || early ? album.weather?.get(day) : null, wy = y + Math.min(8.6, h - 7.4);
        g.save();
        g.beginPath();
        g.roundRect(x, y, w, h, 2.4);
        g.fillStyle = marks.length ? (INK[marks[0].dir][1]) : number ? "#e6f0fb" : early ? "#fdeec4" : "#f5f3ec";
        g.fill();
        g.clip();
        if (photo) {
          // La foto va a la derecha: el número, el clima y la marca quedan siempre legibles.
          const pw = w * 0.42, s = Math.max(pw / photo.width, h / photo.height);
          g.beginPath();
          g.rect(x + w - pw, y, pw, h);
          g.clip();
          g.drawImage(photo, x + w - pw / 2 - (photo.width * s) / 2, y + h / 2 - (photo.height * s) / 2, photo.width * s, photo.height * s);
        }
        g.restore();
        if (sky?.tmax != null) arte.sticker(g, describeWeather(sky.code)[0], x + 3.7, wy, 4.3);
        if (marks.length) {
          g.strokeStyle = INK[marks[0].dir][2];
          g.lineWidth = 0.7;
          g.beginPath();
          g.roundRect(x, y, w, h, 2.4);
          g.stroke();
          marks.slice(0, 2).forEach((p, j) => arte.sticker(g, p.emoji, x + w - 4.2 - j * 7, y + 4, 7.5, r(-8, 8)));
        }
        const names = [...new Set(marks.flatMap((p) => (p.names.length ? p.names : [p.title])))].join(", ");
        art.ops.push(() => {
          book.spin(String(n), x + 1.8, y + 3.8, 0, { style: "title", size: 11.5, color: number || early ? "#22334d" : "#a9adb9", align: "left" });
          if (number) book.spin(`día ${number}`, x + 7.6, y + 4, 0, { style: "bold", size: 6, color: "#4c6b8f", align: "left", width: 9 });
          if (early) book.spin(day < start ? "previa" : "yapa", x + 7.6, y + 4, 0, { style: "bold", size: 6, color: "#9a7418", align: "left" });
          if (sky?.tmax == null) return;
          const color = sky.kind === "observed" ? "#22334d" : "#666d80", name = skyName(sky.code), beside = names && !photo;
          book.spin(`${formatTemp(sky.tmax)}/${formatTemp(sky.tmin)}`.replaceAll("F", ""), x + 6.4, wy, 0, { style: "bold", size: 6.4, color, align: "left", width: photo ? 7.6 : 9 });
          // En un punto clave el nombre ocupa el pie: el estado va al lado si no hay foto (con foto, lo dice el icono).
          if (beside) book.spin(name, x + 15, wy, 0, { style: "normal", size: 5.8, color, align: "left", width: w - 15.6 });
          else if (!names) book.spin(name, x + 1.8, y + h - 2.6, 0, { style: "normal", size: 6.2, color, align: "left", width: photo ? 12 : w - 3 });
        });
        if (names) {
          g.fillStyle = "rgba(255,255,255,.88)";
          g.beginPath();
          g.roundRect(x + 0.8, y + h - 5.4, w - 1.6, 4.6, 1.6);
          g.fill();
          art.ops.push(() => book.spin(names, x + w / 2, y + h - 3.1, 0, { style: "bold", size: 6.6, color: "#22334d", width: w - 2.6 }));
        }
        if (byDay.has(day)) book.calendarLinks.push({ day, page: book.pageNumber, x, y, w, h });
      }
    });
    for (const b of bitmaps.values()) b.close?.();
    book.finish(art, { stickers: 5, doodles: 5 });
  }
}

// Un día que solo tiene llegadas o partidas: tarjeta de embarque grande y quiénes estaban en el viaje.
export function boardingPasses(book, art, c) {
  const { g, r, t } = art, { trip, timeline } = book.album, list = c.milestones.slice(0, 2), h = list.length > 1 ? 66 : 84;
  list.forEach((p, i) => {
    const x = 16, y = 62 + i * (h + 9), w = 178, cut = x + 130, color = INK[p.dir][2], stamp = c.number ? `Día ${c.number}` : c.phaseName;
    arte.note(g, "sticky", x, y, w, h, "#fffdf7", r);
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, 15, [2, 2, 0, 0]);
    g.fill();
    g.save();
    g.strokeStyle = "rgba(60,70,100,.35)";
    g.lineWidth = 0.6;
    g.setLineDash([1.6, 1.8]);
    g.beginPath();
    g.moveTo(cut, y + 17);
    g.lineTo(cut, y + h - 2);
    g.stroke();
    g.restore();
    arte.sticker(g, p.emoji, cut + 24, y + 15 + (h - 15) * 0.36, 27, r(-6, 6));
    g.fillStyle = "#2b3350";
    for (let bx = cut + 7; bx < x + w - 7; ) { const bw = r(0.4, 1.5); g.fillRect(bx, y + h - 17, bw, 11); bx += bw + r(0.5, 1.3); }
    art.busy.push({ x0: x - 2, y0: y - 3, x1: x + w + 2, y1: y + h + 3 });
    art.ops.push(() => {
      book.spin(p.dir === "star" ? "FECHA ESPECIAL" : p.dir === "in" ? "TARJETA DE LLEGADA" : "TARJETA DE PARTIDA", x + 8, y + 7.6, 0, { style: "bold", size: 12, color: "#ffffff", align: "left" });
      book.spin(trip.name, x + w - 8, y + 7.6, 0, { style: "title", size: 12, color: "#ffffff", align: "right", width: 60 });
      book.spin(p.title, x + 8, y + 15 + (h - 15) * 0.25, 0, { style: "title", size: 27, color: "#22334d", align: "left", width: 116 });
      if (p.route) book.spin(p.route, x + 8, y + 15 + (h - 15) * 0.48, 0, { size: 21, color: t.dark ? "#5a4a86" : t.title, align: "left", width: 116 });
      [["FECHA", dayMonth.format(utc(p.day))], ["HORA", p.time ? p.time.slice(0, 5) : "la mejor"], ["EN EL VIAJE", stamp]].forEach(([label, value], k) => {
        book.spin(label, x + 8 + k * 40, y + h - 16, 0, { style: "bold", size: 7.5, color: "#6b7285", align: "left" });
        book.spin(value, x + 8 + k * 40, y + h - 9, 0, { style: "title", size: 14, color: "#22334d", align: "left", width: 38 });
      });
    });
  });
  const here = timeline.stays.filter((s) => s.days > 0 && s.from <= c.day && s.to >= c.day), y0 = 62 + list.length * (h + 9) + 12;
  if (!here.length || y0 > 225) return;
  const line = c.day === trip.start ? "¡y así empezó todo!" : c.day === trip.end ? "y colorín colorado..." : here.length === 1 ? "mientras tanto, en el viaje..." : `ese día éramos ${here.length}`;
  arte.wash(g, 55, y0 - 5, 100, 11, art.name, 0.6);
  art.busy.push({ x0: 50, y0: y0 - 7, x1: 160, y1: y0 + 8 });
  art.ops.push(() => book.spin(line, 105, y0, -2, { size: 27, color: t.title, width: 100 }));
  const cols = Math.min(here.length, 5);
  here.slice(0, 10).forEach((s, i) => {
    const row = Math.floor(i / cols), x = 105 + ((i % cols) - (Math.min(cols, here.length - row * cols) - 1) / 2) * 37, y = y0 + 24 + row * 25;
    arte.blot(g, x, y, 16, 11, COLORS[timeline.stays.indexOf(s) % COLORS.length], r);
    art.busy.push({ x0: x - 17, y0: y - 12, x1: x + 17, y1: y + 12 });
    art.ops.push(() => book.spin(s.name, x, y, r(-4, 4), { style: "title", size: 14, color: "#22334d", width: 28 }));
  });
}
