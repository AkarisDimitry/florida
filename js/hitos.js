// Puntos clave del viaje. Son planes normales que se reconocen por cómo empieza su título: 🛬 («🛬 Llegan Ana y Leo»), 🛫 («🛫 Se va
// Ana a Madrid») o ⭐ para las fechas especiales («⭐ Navidad»). Viven en la base privada del viaje y cualquiera los cambia desde el
// Plan. La primera llegada es el día 1 y la última partida, el último día. Lo anterior es «Modo valija» y lo posterior, «La yapa».
const DAY = 864e5;
const ms = (day) => Date.parse(`${day}T00:00:00Z`);
const PATTERN = /^(🛬|🛫)\s*(?:(?:se\s+van?|llegan?|llegó|llegaron|vuelven?|salen?)\s+)?(.+?)(?:\s+a\s+(.+))?$/iu;

const SPECIAL = [[/navidad|nochebuena/i, "🎄"], [/año nuevo|fin de año|nochevieja/i, "🎆"], [/cumple/i, "🎂"]];

// Plan → { dir: "in" | "out" | "star", names, to, day, … }, o null si es un plan corriente.
export function keyPoint(a) {
  const star = a?.day && /^⭐\uFE0F?\s*(\S.*)$/u.exec(a.title?.trim() ?? "");
  if (star) return { id: a.id, day: a.day, time: a.start_time ?? "", emoji: SPECIAL.find(([re]) => re.test(star[1]))?.[1] ?? "⭐", dir: "star", names: [], to: "", away: false, title: star[1], route: a.place || a.notes?.slice(0, 60) || "", notes: a.notes?.length > 60 || a.place ? a.notes ?? "" : "" };
  const m = PATTERN.exec(a?.title?.trim() ?? "");
  if (!m || !a.day) return null;
  const names = m[2].split(/\s*,\s*|\s+(?:y|e)\s+/iu).map((n) => n.trim()).filter(Boolean);
  const short = (a.notes ?? "").length <= 60; // una nota breve («Desde Madrid») hace de recorrido si no hay lugar
  const dir = m[1] === "🛬" ? "in" : "out";
  // «🛬 Llega Ana a Madrid»: es un punto clave de Ana, pero en otro sitio; no cambia las fechas del viaje.
  return { id: a.id, day: a.day, time: a.start_time ?? "", emoji: m[1], dir, names, to: m[3] ?? "", away: dir === "in" && Boolean(m[3]), title: a.title.trim().replace(/^\S+\s*/u, ""), route: a.place || (short ? a.notes : "") || "", notes: a.place || !short ? a.notes ?? "" : "" };
}
// Llegada o partida: no es una parada de la ruta ni dice en qué ciudad se pasa el día.
export const isFlight = (a) => ["in", "out"].includes(keyPoint(a)?.dir);
export const keyPoints = (activities) => activities.map(keyPoint).filter(Boolean).sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time) || (a.dir === "in" ? -1 : 1));

// Fechas del viaje según los puntos clave; sin ellos (o si solo hay de un tipo), las de `base` completan lo que falte.
export function tripRange(activities, base) {
  const points = keyPoints(activities).filter((p) => !p.away);
  const start = points.find((p) => p.dir === "in")?.day ?? base.start, end = points.findLast((p) => p.dir === "out")?.day ?? base.end;
  return start && end && start > end ? { ...base } : { start, end };
}

// En qué momento cae un día: número dentro del viaje, cuánto faltaba o cuánto pasó.
export function dayInfo(day, { start, end }) {
  if (!start || !day) return { phase: "viaje", number: null, total: 0 };
  const total = end ? Math.round((ms(end) - ms(start)) / DAY) + 1 : 0, n = Math.round((ms(day) - ms(start)) / DAY);
  if (n < 0) return { phase: "antes", number: null, total, left: -n, name: "Modo valija", text: n === -1 ? "falta 1 día" : `faltan ${-n} días` };
  if (end && day > end) return { phase: "despues", number: null, total, past: n + 1 - total, name: "La yapa", text: n + 1 - total === 1 ? "1 día después" : `${n + 1 - total} días después` };
  return { phase: "viaje", number: n + 1, total, name: `Día ${n + 1}`, text: total ? `día ${n + 1} de ${total}` : "" };
}

// Estancia de cada persona: desde su llegada hasta su partida (o hasta el final). `days` cuenta los dos extremos.
export function stays(points, { start, end }) {
  const people = new Map(), key = (n) => n.toLowerCase();
  for (const p of points) for (const name of p.names) {
    const row = people.get(key(name)) ?? { name, from: null, to: null, away: null };
    if (p.away) row.away = { day: p.day, place: p.to };
    else if (p.dir === "in") row.from ??= p.day;
    else row.to = p.day;
    people.set(key(name), row);
  }
  return [...people.values()].map((r) => {
    if (r.away && !r.from) return { ...r, days: 0 };
    const from = r.from ?? start, to = r.to ?? end;
    return { ...r, from, to, days: Math.round((ms(to) - ms(from)) / DAY) + 1 };
  });
}

// El tramo en que coincidieron todos los que vinieron: { from, to, days }, o null.
export function together(rows) {
  const here = rows.filter((r) => r.days > 0);
  if (here.length < 2) return null;
  const from = here.map((r) => r.from).sort().at(-1), to = here.map((r) => r.to).sort()[0];
  return from <= to ? { from, to, days: Math.round((ms(to) - ms(from)) / DAY) + 1 } : null;
}
