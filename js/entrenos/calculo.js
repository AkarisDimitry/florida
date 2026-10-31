// Entrenamientos: cálculos puros (sin DOM ni red), para poder probarlos en Node. Un punto de la ruta es
// [lat, lng, altura|null, segundos desde el inicio|null]. Las cifras (distancia, desnivel…) se calculan con TODOS los puntos
// y solo después se simplifica la ruta que se guarda.

export const SPORTS = {
  correr: { label: "Correr", emoji: "🏃", speed: false },
  caminar: { label: "Caminar", emoji: "🚶", speed: false },
  bici: { label: "Bici", emoji: "🚴", speed: true },
  senderismo: { label: "Senderismo", emoji: "🥾", speed: false },
  otro: { label: "Otro", emoji: "💪", speed: false },
};
export const sportOf = (id) => SPORTS[id] ?? SPORTS.otro;

export const MAX_ROUTE_POINTS = 1500; // lo que se guarda de cada ruta (la base de datos admite 3000)
const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;

export const validPoint = (p) =>
  Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;

// Distancia entre dos puntos en metros (haversine).
export function distanceM(a, b) {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const num = (v) => (Number.isFinite(v) ? v : null);

// Cifras de un entrenamiento. Un salto de GPS (más de 45 m/s entre dos puntos) no suma distancia.
export function computeStats(points) {
  const pts = (points ?? []).filter(validPoint);
  let distance = 0;
  let moving = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = distanceM(pts[i - 1], pts[i]);
    const dt = num(pts[i][3]) != null && num(pts[i - 1][3]) != null ? pts[i][3] - pts[i - 1][3] : null;
    if (dt != null && dt > 0 && d / dt > 45) continue;
    distance += d;
    if (dt != null && dt > 0 && dt <= 30 && d / dt >= 0.4) moving += dt;
  }
  const first = num(pts[0]?.[3]);
  const last = num(pts[pts.length - 1]?.[3]);
  const duration = first != null && last != null && last > first ? last - first : 0;
  // Desnivel con histéresis de 3 m: el ruido del GPS no suma metros que no existen.
  let gain = 0;
  let loss = 0;
  let ref = null;
  const eles = [];
  for (const p of pts) {
    const e = num(p[2]);
    if (e == null) continue;
    eles.push(e);
    if (ref == null) ref = e;
    else if (e - ref >= 3) { gain += e - ref; ref = e; }
    else if (ref - e >= 3) { loss += ref - e; ref = e; }
  }
  return {
    distance_m: Math.round(distance),
    duration_s: Math.round(duration),
    moving_s: Math.round(moving),
    elev_gain_m: eles.length ? Math.round(gain) : null,
    elev_loss_m: eles.length ? Math.round(loss) : null,
    max_ele: eles.length ? Math.round(Math.max(...eles)) : null,
    min_ele: eles.length ? Math.round(Math.min(...eles)) : null,
  };
}

// Segundos por kilómetro (null si no hay datos suficientes).
export const paceSecPerKm = (distance_m, secs) => (distance_m >= 50 && secs > 0 ? secs / (distance_m / 1000) : null);
export const speedMps = (distance_m, secs) => (secs > 0 ? distance_m / secs : null);

// ---------- simplificar la ruta (Ramer–Douglas–Peucker) ----------

function rdp(pts, eps) {
  const lat0 = pts[0][0];
  const kx = Math.cos(rad(lat0)) * 111320;
  const ky = 110540;
  const xy = pts.map((p) => [p[1] * kx, p[0] * ky]);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0;
    let at = -1;
    const [ax, ay] = xy[s];
    const [bx, by] = xy[e];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    for (let i = s + 1; i < e; i++) {
      let d;
      if (len2 === 0) d = Math.hypot(xy[i][0] - ax, xy[i][1] - ay);
      else {
        const t = Math.max(0, Math.min(1, ((xy[i][0] - ax) * dx + (xy[i][1] - ay) * dy) / len2));
        d = Math.hypot(xy[i][0] - (ax + t * dx), xy[i][1] - (ay + t * dy));
      }
      if (d > max) { max = d; at = i; }
    }
    if (max > eps && at > 0) {
      keep[at] = 1;
      stack.push([s, at], [at, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// Deja como mucho `max` puntos conservando la forma (y el primero y el último). Redondea para ocupar poco.
export function simplifyRoute(points, max = MAX_ROUTE_POINTS) {
  let pts = (points ?? []).filter(validPoint);
  if (pts.length > max) {
    let eps = 1.5;
    let out = pts;
    while (out.length > max && eps <= 400) {
      out = rdp(pts, eps);
      eps *= 1.8;
    }
    if (out.length > max) {
      const step = (out.length - 1) / (max - 1); // último recurso: reparto uniforme
      out = Array.from({ length: max }, (_, i) => out[Math.round(i * step)]);
    }
    pts = out;
  }
  return pts.map((p) => [
    Math.round(p[0] * 1e5) / 1e5,
    Math.round(p[1] * 1e5) / 1e5,
    num(p[2]) != null ? Math.round(p[2] * 10) / 10 : null,
    num(p[3]) != null ? Math.round(p[3]) : null,
  ]);
}

// ---------- parciales por kilómetro (o milla) ----------

export function splits(points, unitM = 1000) {
  const pts = (points ?? []).filter((p) => validPoint(p) && num(p[3]) != null);
  const out = [];
  let acc = 0;
  let tStart = pts[0]?.[3] ?? 0;
  let next = unitM;
  for (let i = 1; i < pts.length; i++) {
    const seg = distanceM(pts[i - 1], pts[i]);
    const dt = pts[i][3] - pts[i - 1][3];
    if (dt > 0 && seg / dt > 45) continue;
    let covered = 0;
    while (acc + (seg - covered) >= next) {
      const f = seg > 0 ? (next - acc) / seg : 0;
      const t = pts[i - 1][3] + dt * f;
      out.push({ n: out.length + 1, secs: Math.round(t - tStart), meters: unitM, partial: false });
      tStart = t;
      covered = f * seg;
      acc = next;
      next += unitM;
    }
    acc += seg - covered;
  }
  const rest = acc - (next - unitM);
  const tEnd = pts[pts.length - 1]?.[3] ?? tStart;
  if (rest >= 100 && tEnd > tStart) out.push({ n: out.length + 1, secs: Math.round(tEnd - tStart), meters: Math.round(rest), partial: true });
  return out;
}

// ---------- dibujo de la ruta (SVG sin mapa de fondo: no depende de ningún servicio) ----------

export function projectRoute(points, w = 320, h = 200, pad = 14) {
  const pts = (points ?? []).filter(validPoint);
  if (pts.length < 2) return null;
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  for (const p of pts) {
    minLat = Math.min(minLat, p[0]); maxLat = Math.max(maxLat, p[0]);
    minLng = Math.min(minLng, p[1]); maxLng = Math.max(maxLng, p[1]);
  }
  const k = Math.cos(rad((minLat + maxLat) / 2));
  const spanX = Math.max((maxLng - minLng) * k, 1e-6);
  const spanY = Math.max(maxLat - minLat, 1e-6);
  const scale = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY);
  const offX = (w - spanX * scale) / 2;
  const offY = (h - spanY * scale) / 2;
  const xy = pts.map((p) => [offX + (p[1] - minLng) * k * scale, offY + (maxLat - p[0]) * scale]);
  const f = (n) => Math.round(n * 10) / 10;
  return { d: xy.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join(""), start: xy[0].map(f), end: xy[xy.length - 1].map(f) };
}

// Perfil de altura: [{ path, area, min, max }] o null si faltan alturas.
export function elevationProfile(points, w = 320, h = 70) {
  const pts = (points ?? []).filter((p) => validPoint(p) && num(p[2]) != null);
  if (pts.length < 2) return null;
  const dist = [0];
  for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1] + distanceM(pts[i - 1], pts[i]));
  const total = dist[dist.length - 1] || 1;
  const eles = pts.map((p) => p[2]);
  const min = Math.min(...eles);
  const max = Math.max(...eles);
  const span = Math.max(max - min, 10);
  const f = (n) => Math.round(n * 10) / 10;
  const xy = pts.map((p, i) => [f((dist[i] / total) * w), f(h - 4 - ((p[2] - min) / span) * (h - 10))]);
  const path = xy.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
  return { path, area: `${path}L${w} ${h}L0 ${h}Z`, min: Math.round(min), max: Math.round(max) };
}

// ---------- formato (castellano: coma decimal) ----------

const dec = (n, digits) => n.toFixed(digits).replace(".", ",");
export const unitName = (unit) => (unit === "mi" ? "mi" : "km");
export const unitMeters = (unit) => (unit === "mi" ? 1609.344 : 1000);

export function fmtDuration(secs) {
  const s = Math.max(0, Math.round(secs ?? 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
export function fmtDistance(meters, unit = "km") {
  const v = (meters ?? 0) / unitMeters(unit);
  return `${dec(v, v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${unitName(unit)}`;
}
// Ritmo (min por km o por milla). null → «—».
export function fmtPace(secPerKm, unit = "km") {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return "—";
  const per = Math.round(secPerKm * (unitMeters(unit) / 1000));
  if (per >= 3600) return "—";
  return `${Math.floor(per / 60)}:${String(per % 60).padStart(2, "0")}`;
}
export function fmtSpeed(mps, unit = "km") {
  if (!Number.isFinite(mps) || mps < 0) return "—";
  return `${dec((mps * 3.6) / (unitMeters(unit) / 1000), 1)} ${unit === "mi" ? "mph" : "km/h"}`;
}
// Lo principal según el deporte: ritmo para correr y caminar, velocidad para la bici.
export function fmtMain(sport, distance_m, secs, unit = "km") {
  if (sportOf(sport).speed) return { label: "Velocidad media", value: fmtSpeed(speedMps(distance_m, secs), unit) };
  return { label: `Ritmo medio`, value: `${fmtPace(paceSecPerKm(distance_m, secs), unit)} /${unitName(unit)}` };
}
