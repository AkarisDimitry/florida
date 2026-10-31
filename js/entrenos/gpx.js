// GPX de entrenamientos: leer un archivo (de un reloj, Strava, Garmin, Apple…) y escribir uno para exportar. Sin DOM: se lee con
// expresiones regulares para que funcione igual en el navegador y en las pruebas de Node.
import { validPoint } from "./calculo.js";

export const MAX_GPX_BYTES = 15 * 1024 * 1024;

const decode = (s) =>
  String(s ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
    .trim();
const attr = (s, name) => {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i").exec(s);
  return m ? Number(m[1]) : NaN;
};
const tag = (s, name) => {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(s);
  return m ? decode(m[1]) : null;
};

export function sportFromType(type) {
  const t = String(type ?? "").toLowerCase();
  if (/run|corr|jog/.test(t)) return "correr";
  if (/bik|cycl|ride|bici|ciclis/.test(t)) return "bici";
  if (/hik|sender|trek/.test(t)) return "senderismo";
  if (/walk|camin/.test(t)) return "caminar";
  return null;
}

// Devuelve { points, name, sport, startedAt } o lanza un Error con un mensaje para la persona.
export function parseGpx(text) {
  if (typeof text !== "string" || !/<gpx[\s>]/i.test(text)) throw new Error("Ese archivo no es un GPX. Tiene que acabar en .gpx.");
  if (text.length > MAX_GPX_BYTES) throw new Error("El archivo es demasiado grande (máximo 15 MB).");
  const raw = [];
  for (const kind of ["trkpt", "rtept"]) {
    const re = new RegExp(`<${kind}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${kind}>)`, "gi");
    let m;
    while ((m = re.exec(text))) {
      const lat = attr(m[1], "lat");
      const lng = attr(m[1], "lon");
      const body = m[2] ?? "";
      const ele = Number(tag(body, "ele"));
      const time = Date.parse(tag(body, "time") ?? "");
      raw.push({ lat, lng, ele: tag(body, "ele") != null && Number.isFinite(ele) ? ele : null, ms: Number.isFinite(time) ? time : null });
    }
    if (raw.length) break; // si hay track no se mezcla con la ruta planificada
  }
  const good = raw.filter((p) => validPoint([p.lat, p.lng]));
  if (good.length < 2) throw new Error("El GPX no trae una ruta con puntos (hace falta al menos 2).");
  const t0 = good[0].ms;
  const points = good.map((p) => [p.lat, p.lng, p.ele, t0 != null && p.ms != null ? Math.max(0, (p.ms - t0) / 1000) : null]);
  const trk = /<trk\b[\s\S]*?<\/trk>/i.exec(text)?.[0] ?? "";
  const meta = /<metadata\b[\s\S]*?<\/metadata>/i.exec(text)?.[0] ?? "";
  const name = tag(trk.replace(/<trkseg[\s\S]*<\/trkseg>/gi, ""), "name") ?? tag(meta, "name");
  const metaTime = Date.parse(tag(meta, "time") ?? "");
  const startedMs = t0 ?? (Number.isFinite(metaTime) ? metaTime : null);
  return {
    points,
    name: name ? name.slice(0, 80) : null,
    sport: sportFromType(tag(trk, "type")) ?? sportFromType(name),
    startedAt: startedMs != null ? new Date(startedMs).toISOString() : null,
  };
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// GPX 1.1 de un entrenamiento guardado ({ title, sport, started_at, route }).
export function buildGpx(w) {
  const start = Date.parse(w.started_at);
  const type = { correr: "running", caminar: "walking", bici: "cycling", senderismo: "hiking" }[w.sport] ?? "other";
  const pts = (w.route ?? []).filter(validPoint).map((p) => {
    const ele = Number.isFinite(p[2]) ? `<ele>${p[2]}</ele>` : "";
    const time = Number.isFinite(p[3]) && Number.isFinite(start) ? `<time>${new Date(start + p[3] * 1000).toISOString()}</time>` : "";
    return `      <trkpt lat="${p[0]}" lon="${p[1]}">${ele}${time}</trkpt>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Nuestro viaje" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(w.title || "Entrenamiento")}</name>${Number.isFinite(start) ? `<time>${new Date(start).toISOString()}</time>` : ""}</metadata>
  <trk>
    <name>${esc(w.title || "Entrenamiento")}</name>
    <type>${type}</type>
    <trkseg>
${pts.join("\n")}
    </trkseg>
  </trk>
</gpx>
`;
}
