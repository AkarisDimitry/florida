// Arte del álbum en PDF: fondos temáticos, formas para las fotos, marcos, cinta, pegatinas y garabatos, todo sobre <canvas>.
// Se trabaja en milímetros de página (A4) y con azar sembrado: el mismo álbum sale siempre igual, pero no hay dos páginas iguales.
// Quién va en cada página y dónde lo decide pdf.js; aquí solo se pinta.
export const W = 210;
export const H = 297;

export function seeded(text) {
  let h = 1779033703;
  for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 3432918353), h = (h << 13) | (h >>> 19);
  const next = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = (a = 0, b = 1) => a + next() * (b - a);
  r.pick = (list) => list[Math.floor(next() * list.length)];
  r.shuffle = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return r;
}

const TAU = Math.PI * 2;
const alpha = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;

// Página en blanco lista para pintar en milímetros.
export function sheet(dpi) {
  const scale = dpi / 25.4;
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(W * scale), height: Math.round(H * scale) });
  const g = canvas.getContext("2d");
  g.scale(scale, scale);
  g.px = scale;
  return g;
}

// ---------- temas ----------

// base: fondo · a, b, c: colores · ink: texto · title: titulares · stickers: pegatinas · paint: dibujo de fondo
export const THEMES = {
  playa: { base: "#fff6e3", a: "#8fd9dc", b: "#ffd08a", c: "#ff9f8a", ink: "#21506b", title: "#d9654f", stickers: ["🐚", "🌴", "☀️", "🦀", "⛱️", "🩴", "🍹"], paint: beach },
  mar: { base: "#eef8fb", a: "#5fb4d6", b: "#cfeaf5", c: "#ffb59e", ink: "#1f4a6b", title: "#1f6f9c", stickers: ["🐬", "⚓", "⛵", "🐠", "🌊", "🐙", "🐟"], paint: sea },
  comida: { base: "#fff9ef", a: "#f28b82", b: "#ffe0a3", c: "#a8d5a2", ink: "#5b3a33", title: "#c8493f", stickers: ["🍋", "🍓", "🍕", "🥑", "🍤", "🧁", "🍉"], paint: table },
  ciudad: { base: "#fdf1f4", a: "#b79ae0", b: "#ffc3d8", c: "#7fd6d2", ink: "#3f3566", title: "#8a4fb8", stickers: ["🕶️", "🚕", "🌇", "🛼", "📸", "🦩", "🍸"], paint: skyline },
  naturaleza: { base: "#f4faec", a: "#8cc084", b: "#d6ebc4", c: "#f6c177", ink: "#2f5139", title: "#3f7d4c", stickers: ["🐊", "🦋", "🌿", "🌺", "🦜", "🐢", "🍃"], paint: jungle },
  magia: { base: "#f7f1ff", a: "#b9a2f2", b: "#ffd1ec", c: "#ffe08f", ink: "#453a72", title: "#8a53d6", stickers: ["🎢", "🏰", "🎡", "✨", "🍭", "🎠", "🪄"], paint: fair },
  noche: { base: "#1f2a52", a: "#3d4c8a", b: "#f7dd8b", c: "#c78bd6", ink: "#eef1ff", title: "#ffe29a", dark: true, stickers: ["🌙", "⭐", "🌃", "✨", "🦉", "🎆", "🥂"], paint: night },
  camino: { base: "#f1f7fb", a: "#9cc7e6", b: "#ffe3a0", c: "#f7a98f", ink: "#2f4a61", title: "#d2713b", stickers: ["✈️", "🚗", "🧳", "🗺️", "⛽", "☁️", "🧭"], paint: road },
  arte: { base: "#fffdf8", a: "#ff8fa3", b: "#7cc6fe", c: "#ffd166", ink: "#3a3550", title: "#e0527a", stickers: ["🎨", "🖌️", "🌈", "🖼️", "💥", "🧡", "🫧"], paint: splashes },
  navidad: { base: "#fbf4ec", a: "#c8453f", b: "#4f8f63", c: "#f1c75b", ink: "#4b2f2b", title: "#b23a36", stickers: ["🎄", "🎁", "🎅", "⭐", "🍪", "🦌", "🔔"], paint: garland },
  retro: { base: "#fff3da", a: "#f4a259", b: "#f6d186", c: "#bc6c4b", ink: "#54382b", title: "#b8562f", stickers: ["🌼", "🪩", "📼", "✌️", "🌞", "🛼", "🍊"], paint: sunrays },
  acuarela: { base: "#fffafb", a: "#f7b9c9", b: "#bfe3dc", c: "#fbdfa6", ink: "#504862", title: "#c25b84", stickers: ["🌸", "🦋", "💐", "🫶", "🍑", "🕊️", "💕"], paint: watercolor },
  cuaderno: { base: "#fffef9", a: "#a9c8ea", b: "#ffd9b8", c: "#c9e4b4", ink: "#354259", title: "#3d74b8", stickers: ["✏️", "📌", "💛", "⭐", "📎", "🍀", "💌"], paint: notebook },
  kraft: { base: "#ecd9bd", a: "#c99f6d", b: "#fff6e6", c: "#8fb5a3", ink: "#4d3826", title: "#8c4f2b", stickers: ["📮", "✉️", "🎞️", "📌", "🌻", "🗝️", "🎟️"], paint: kraft },
};
export const NEUTRAL = ["acuarela", "cuaderno", "retro", "kraft", "arte"];
const WORDS = [
  ["navidad", /navidad|nochebuena|papa noel|santa|reyes|christmas/],
  ["mar", /barco|bote|lancha|muelle|puerto|crucero|snorkel|buce|delfin|pesca|kayak|ferry|acuario|cayo|key\b|bahia|marina/],
  ["playa", /playa|beach|arena|ocean|costa|surf|orilla|\bmar\b/],
  ["comida", /cen(?:a|ar|amos)\b|almuerzo|comid|comer|desayun|brunch|restaurant|pizza|taco|hambur|helado|cafe|bar\b|mercado/],
  ["magia", /disney|universal|parque tematico|magic|feria|circo|legoland|show|concierto|fuegos/],
  ["naturaleza", /parque|lago|everglades|jardin|bosque|reserva|zoo|sendero|isla|spring|caiman|manati|naturaleza/],
  ["camino", /aeropuerto|vuelo|avion|auto\b|coche|ruta|viaje a|traslado|tren|check.?in|hotel|alquiler/],
  ["arte", /mural|museo|galeria|arte|wynwood|taller|expo/],
  ["ciudad", /downtown|centro|calle|avenida|barrio|havana|habana|mall|tienda|compras|outlet|rooftop|brickell/],
];
const BY_CATEGORY = { comida: "comida", transporte: "camino", alojamiento: "camino", naturaleza: "naturaleza", compras: "ciudad", ocio: "magia" };
const fold = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Tema según de qué va la página, sin repetir el de la anterior. `used` cuenta lo ya usado para repartir los neutros.
export function chooseTheme({ text = "", category = "", day = "", hour = null }, used, last) {
  const plain = fold(text);
  const options = [];
  if (/-12-2[45]$/.test(day)) options.push("navidad");
  for (const [name, pattern] of WORDS) if (pattern.test(plain)) options.push(name);
  if (BY_CATEGORY[category]) options.push(BY_CATEGORY[category]);
  if (hour != null && (hour >= 20 || hour < 6)) options.unshift("noche");
  const fresh = [...new Set(options)].filter((n) => n !== last).sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0));
  const name = fresh[0] && (used.get(fresh[0]) ?? 0) < 3 ? fresh[0] : [...NEUTRAL].filter((n) => n !== last).sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0))[0];
  used.set(name, (used.get(name) ?? 0) + 1);
  return name;
}

export function background(g, name, r) {
  const t = THEMES[name];
  g.fillStyle = t.base;
  g.fillRect(0, 0, W, H);
  t.paint(g, t, r);
}

// ---------- pinceles ----------

function blobPath(g, cx, cy, rx, ry, r, wobble = 0.14, points = 9) {
  const pts = Array.from({ length: points }, (_, i) => {
    const a = (TAU * i) / points, k = 1 + r(-wobble, wobble);
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  g.beginPath();
  pts.forEach((p, i) => {
    const n = pts[(i + 1) % points], mid = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2];
    if (!i) {
      const l = pts[points - 1];
      g.moveTo((l[0] + p[0]) / 2, (l[1] + p[1]) / 2);
    }
    g.quadraticCurveTo(p[0], p[1], mid[0], mid[1]);
  });
  g.closePath();
}

// Mancha de acuarela: varias capas casi transparentes que se superponen.
function wet(g, cx, cy, rx, ry, color, r, strength = 0.09) {
  g.fillStyle = alpha(color, strength);
  for (let i = 0; i < 7; i++) {
    blobPath(g, cx + r(-4, 4), cy + r(-4, 4), rx * r(0.72, 1.06), ry * r(0.72, 1.06), r, 0.2, 11);
    g.fill();
  }
}
const dot = (g, x, y, rad, color) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, rad, 0, TAU);
  g.fill();
};
function confettiDots(g, colors, n, r) {
  for (let i = 0; i < n; i++) dot(g, r(0, W), r(0, H), r(0.5, 1.6), alpha(r.pick(colors), 0.55));
}
function wave(g, y, amp, len, color, phase) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, H);
  g.lineTo(0, y);
  for (let x = 0; x <= W; x += 3) g.lineTo(x, y + Math.sin(x / len + phase) * amp);
  g.lineTo(W, H);
  g.fill();
}
function star(g, x, y, rad, color, turn = 0, points = 5) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn - Math.PI / 2 + (Math.PI * i) / points, k = i % 2 ? rad * 0.45 : rad;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath();
  g.fill();
}
function cloud(g, x, y, s, color) {
  g.fillStyle = color;
  g.beginPath();
  for (const [dx, dy, rad] of [[-1, 0.1, 0.55], [-0.35, -0.3, 0.7], [0.4, -0.15, 0.6], [1, 0.15, 0.5], [0, 0.25, 0.7]]) {
    g.moveTo(x + dx * s + rad * s, y + dy * s);
    g.arc(x + dx * s, y + dy * s, rad * s, 0, TAU);
  }
  g.fill();
}
function leaf(g, x, y, len, turn, color) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0);
  g.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,.5)";
  g.lineWidth = 0.4;
  g.beginPath();
  g.moveTo(len * 0.08, 0);
  g.lineTo(len * 0.9, 0);
  g.stroke();
  g.restore();
}
function palm(g, x, y, height, lean, trunk, green) {
  g.strokeStyle = trunk;
  g.lineWidth = height * 0.045;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + lean * 0.2, y - height * 0.6, x + lean, y - height);
  g.stroke();
  for (let i = 0; i < 7; i++) leaf(g, x + lean, y - height, height * 0.46, Math.PI * (0.92 + i * 0.195), green);
}

// ---------- fondos ----------

function beach(g, t, r) {
  const side = r() < 0.5, sunX = side ? 32 : W - 32;
  for (let i = 5; i > 0; i--) dot(g, sunX, 30, 9 + i * 7, alpha(t.b, 0.13));
  dot(g, sunX, 30, 13, alpha(t.b, 0.9));
  cloud(g, side ? 150 : 55, 20, 9, "rgba(255,255,255,.9)");
  cloud(g, side ? 180 : 28, 62, 6, "rgba(255,255,255,.8)");
  const phase = r(0, 6), y = H - r(44, 62);
  wave(g, y, 4, 17, alpha(t.a, 0.4), phase);
  wave(g, y + 10, 4, 21, alpha(t.a, 0.55), phase + 2);
  wave(g, y + 21, 3, 15, "rgba(255,255,255,.75)", phase + 1);
  wave(g, y + 23, 3, 15, alpha(t.b, 0.65), phase + 1);
  palm(g, side ? W - 14 : 14, H + 2, 82, side ? -14 : 14, alpha("#a9764a", 0.55), alpha("#4fa58a", 0.5));
  confettiDots(g, [t.c, t.b], 26, r);
}
function sea(g, t, r) {
  g.fillStyle = alpha(t.a, 0.1);
  for (let x = 0; x < W; x += 14) g.fillRect(x, 0, 7, H);
  const phase = r(0, 6);
  for (let i = 0; i < 5; i++) wave(g, H - 62 + i * 12, 3.4, 13 + i * 3, alpha(i % 2 ? t.b : t.a, i % 2 ? 0.8 : 0.34), phase + i * 1.7);
  g.strokeStyle = alpha(t.a, 0.55);
  g.lineWidth = 0.8;
  for (let i = 0; i < 22; i++) {
    g.beginPath();
    g.arc(r(6, W - 6), r(20, H - 70), r(1, 4), 0, TAU);
    g.stroke();
  }
  // cabo de barco en el borde
  g.strokeStyle = alpha("#c79a62", 0.75);
  g.lineWidth = 1.6;
  g.setLineDash([3.2, 1.3]);
  g.strokeRect(5, 5, W - 10, H - 10);
  g.setLineDash([]);
}
function table(g, t, r) {
  const size = 11, color = r.pick([t.a, "#7fb3a6", "#e8a13a"]);
  // mantel de cuadros en dos bandas; el centro queda limpio para leer
  const band = (y0, y1) => {
    for (let y = y0; y < y1; y += size) for (let x = 0; x < W; x += size) {
      const i = Math.round(x / size) % 2, j = Math.round((y - y0) / size) % 2;
      const k = i && j ? 0.5 : i || j ? 0.26 : 0;
      if (k) {
        g.fillStyle = alpha(color, k);
        g.fillRect(x, y, size, size);
      }
    }
  };
  band(0, 33);
  band(H - 55, H);
  for (const [y, dir] of [[33, 1], [H - 55, -1]]) {
    g.fillStyle = t.base;
    for (let x = 0; x <= W; x += 10) {
      g.beginPath();
      g.arc(x, y, 5.6, 0, TAU);
      g.fill();
    }
    g.fillStyle = alpha(color, 0.5);
    for (let x = 0; x <= W; x += 10) dot(g, x, y + dir * 2.6, 0.9, alpha(color, 0.6));
  }
  wet(g, r(30, 180), r(110, 190), 60, 42, t.b, r, 0.05);
}
function skyline(g, t, r) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, alpha(t.b, 0.5));
  sky.addColorStop(0.6, alpha("#fff3d6", 0.6));
  sky.addColorStop(1, alpha(t.a, 0.25));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  dot(g, r(50, 160), H - 78, 36, alpha("#ffcf87", 0.65));
  for (const [k, op] of [[1.25, 0.28], [0.8, 0.55]]) {
    for (let x = -4; x < W; ) {
      const w = r(10, 21), h = r(22, 62) * k;
      g.fillStyle = alpha(t.a, op);
      g.fillRect(x, H - h, w, h);
      if (k < 1) {
        g.fillStyle = alpha("#fff2b8", 0.85);
        for (let wy = H - h + 4; wy < H - 5; wy += 6) for (let wx = x + 2.5; wx < x + w - 3; wx += 4.6) if (r() < 0.6) g.fillRect(wx, wy, 1.9, 2.6);
      }
      x += w + r(0, 2);
    }
  }
  for (let i = 0; i < 3; i++) cloud(g, r(10, 200), r(12, 70), r(5, 9), "rgba(255,255,255,.7)");
}
function jungle(g, t, r) {
  wet(g, 105, 150, 95, 110, t.b, r, 0.05);
  const greens = ["#6fae72", "#94c48a", "#4f9268", "#b4d59b"];
  for (const [x, y, from, to] of [[0, 0, 0, 1.6], [W, 0, 1.57, 3.2], [0, H, -1.6, 0], [W, H, 3.1, 4.75]]) {
    for (let i = 0; i < 11; i++) leaf(g, x + r(-4, 4), y + r(-4, 4), r(24, 52), r(from, to), alpha(r.pick(greens), r(0.35, 0.7)));
  }
  for (let i = 0; i < 9; i++) {
    const x = r.pick([r(4, 22), r(W - 22, W - 4)]), y = r(60, 240);
    for (let k = 0; k < 5; k++) dot(g, x + Math.cos((TAU * k) / 5) * 1.9, y + Math.sin((TAU * k) / 5) * 1.9, 1.5, alpha(t.c, 0.7));
    dot(g, x, y, 1.1, "#fff");
  }
}
function fair(g, t, r) {
  for (let i = 0; i < 9; i++) wet(g, r(0, W), r(0, H), r(24, 48), r(20, 40), r.pick([t.a, t.b, t.c]), r, 0.045);
  // castillo al pie
  g.fillStyle = alpha(t.a, 0.5);
  const cx = r.pick([42, 105, 168]);
  for (const [dx, w, h] of [[-30, 14, 34], [-13, 26, 27], [16, 14, 40], [-4, 9, 56]]) {
    g.fillRect(cx + dx, H - h, w, h);
    g.beginPath();
    g.moveTo(cx + dx - 2, H - h);
    g.lineTo(cx + dx + w / 2, H - h - w * 1.1);
    g.lineTo(cx + dx + w + 2, H - h);
    g.fill();
  }
  for (let i = 0; i < 34; i++) star(g, r(4, W - 4), r(4, H - 40), r(0.9, 3), alpha(r.pick([t.a, t.b, "#ffd45e"]), 0.75), r(0, 1));
  fireworks(g, r(25, 60), r(26, 44), 17, [t.a, "#ff9ccb", "#ffd45e"], 0.6);
  fireworks(g, r(150, 186), r(30, 58), 13, ["#ff9ccb", t.a, "#ffd45e"], 0.55);
}
function fireworks(g, x, y, rad, colors, op) {
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16;
    g.strokeStyle = alpha(colors[i % colors.length], op);
    g.lineWidth = 0.8;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x + Math.cos(a) * rad * 0.35, y + Math.sin(a) * rad * 0.35);
    g.lineTo(x + Math.cos(a) * rad * (i % 2 ? 0.8 : 1), y + Math.sin(a) * rad * (i % 2 ? 0.8 : 1));
    g.stroke();
    dot(g, x + Math.cos(a) * rad * 1.1, y + Math.sin(a) * rad * 1.1, 0.8, alpha(colors[(i + 1) % colors.length], op));
  }
}
function night(g, t, r) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#18204a");
  sky.addColorStop(0.65, "#38417f");
  sky.addColorStop(1, "#6b4f8f");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 130; i++) dot(g, r(0, W), r(0, H), r(0.2, 0.75), `rgba(255,255,255,${r(0.35, 0.95)})`);
  for (let i = 0; i < 12; i++) star(g, r(5, W - 5), r(5, H - 30), r(1.2, 2.8), alpha(t.b, 0.85), r(0, 1), 4);
  const x = r.pick([30, W - 30]);
  dot(g, x, 32, 15, alpha(t.b, 0.95));
  dot(g, x + 6, 28, 13, "#202a58");
  for (let i = 5; i > 0; i--) dot(g, x, 32, 15 + i * 6, alpha(t.b, 0.035));
  wave(g, H - 26, 6, 26, "rgba(20,26,60,.55)", r(0, 6));
  wave(g, H - 14, 4, 19, "rgba(20,26,60,.8)", r(0, 6));
}
function road(g, t, r) {
  for (let i = 0; i < 6; i++) cloud(g, r(5, 205), r(10, 130), r(6, 13), "rgba(255,255,255,.95)");
  wave(g, H - 54, 9, 38, alpha("#a9d6a0", 0.55), r(0, 6));
  wave(g, H - 36, 7, 30, alpha("#8cc491", 0.6), r(0, 6));
  // carretera que serpentea por la página
  const flip = r() < 0.5 ? 1 : -1, x = (v) => (flip > 0 ? v : W - v);
  const path = () => {
    g.beginPath();
    g.moveTo(x(-8), 262);
    g.bezierCurveTo(x(80), 236, x(26), 292, x(112), 282);
    g.bezierCurveTo(x(176), 274, x(150), 240, x(218), 246);
  };
  g.lineCap = "round";
  g.strokeStyle = "rgba(74,86,104,.65)";
  g.lineWidth = 13;
  path();
  g.stroke();
  g.strokeStyle = "rgba(255,246,206,.95)";
  g.lineWidth = 1;
  g.setLineDash([5, 4.5]);
  path();
  g.stroke();
  flight(g, x(10), 96, x(196), 28, alpha(t.a, 0.95), flip);
}
// Estela de puntos con un bucle.
export function flight(g, x0, y0, x1, y1, color, bend = 1) {
  g.strokeStyle = color;
  g.lineWidth = 0.9;
  g.lineCap = "round";
  g.setLineDash([0.2, 3]);
  g.beginPath();
  g.moveTo(x0, y0);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  g.bezierCurveTo(x0 + (x1 - x0) * 0.3, y0 - 26, mx + 22 * bend, my + 26, mx, my);
  g.bezierCurveTo(mx - 20 * bend, my - 22, x1 - (x1 - x0) * 0.3, y1 + 20, x1, y1);
  g.stroke();
  g.setLineDash([]);
}
function splashes(g, t, r) {
  const colors = [t.a, t.b, t.c, "#9be0a8", "#c6a4f5"];
  for (let i = 0; i < 13; i++) {
    const edge = r() < 0.75, x = edge ? r.pick([r(-6, 28), r(W - 28, W + 6)]) : r(20, 190), y = r(-4, H + 4), color = r.pick(colors), s = r(7, 20);
    g.fillStyle = alpha(color, edge ? 0.5 : 0.16);
    blobPath(g, x, y, s, s * r(0.7, 1.1), r, 0.34, 12);
    g.fill();
    for (let k = 0; k < 7; k++) {
      const a = r(0, TAU), d = s * r(1.1, 1.9);
      dot(g, x + Math.cos(a) * d, y + Math.sin(a) * d, r(0.5, 2), alpha(color, 0.5));
    }
  }
  g.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = alpha(r.pick(colors), 0.32);
    g.lineWidth = r(5, 10);
    const y = r(20, H - 20);
    g.beginPath();
    g.moveTo(-8, y);
    g.bezierCurveTo(60, y + r(-26, 26), 140, y + r(-26, 26), W + 8, y + r(-18, 18));
    g.stroke();
  }
}
function garland(g, t, r) {
  for (let i = 0; i < 46; i++) dot(g, r(0, W), r(0, H), r(0.6, 1.8), "rgba(255,255,255,.95)");
  g.fillStyle = alpha(t.b, 0.13);
  for (let x = -H; x < W; x += 17) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 6, 0);
    g.lineTo(x + H + 6, H);
    g.lineTo(x + H, H);
    g.fill();
  }
  const bulbs = ["#e4574f", "#f1c75b", "#5da676", "#5aa9d6", "#e88bb1"];
  for (const [y, sag] of [[5, 13], [H - 25, 12]]) {
    g.strokeStyle = "#3f6b4d";
    g.lineWidth = 0.8;
    for (let k = 0; k < 3; k++) {
      const x0 = k * 70, at = (u) => [x0 + u * 70, y + Math.sin(Math.PI * u) * sag];
      g.beginPath();
      for (let u = 0; u <= 1.001; u += 0.1) g.lineTo(...at(u));
      g.stroke();
      for (let i = 1; i < 7; i++) {
        const [x, by] = at(i / 7), color = bulbs[(i + k) % bulbs.length];
        dot(g, x, by + 3, 4.4, alpha(color, 0.2));
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(x, by + 3, 1.7, 2.5, 0, 0, TAU);
        g.fill();
        g.fillStyle = "#3f6b4d";
        g.fillRect(x - 0.8, by - 0.4, 1.6, 1.4);
      }
    }
  }
  wave(g, H - 9, 2.5, 20, "rgba(255,255,255,.95)", r(0, 6));
}
function sunrays(g, t, r) {
  const cx = r.pick([0, W / 2, W]), cy = r.pick([H + 6, H - 18]), n = 26;
  for (let i = 0; i < n; i++) {
    g.fillStyle = alpha(i % 2 ? t.a : t.b, i % 2 ? 0.16 : 0.3);
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, 420, (TAU * i) / n, (TAU * (i + 1)) / n);
    g.fill();
  }
  for (const [i, color] of ["#bc6c4b", "#e07a3f", "#f4a259", "#f6d186"].entries()) dot(g, cx, cy, 52 - i * 11, alpha(color, 0.75));
  for (let i = 0; i < 9; i++) flower(g, r.pick([r(6, 24), r(W - 24, W - 6)]), r(12, H - 60), r(3, 6), r.pick(["#fff", t.a, "#e58e6b"]), "#f2b632");
}
function flower(g, x, y, s, petal, heart) {
  for (let k = 0; k < 6; k++) dot(g, x + Math.cos((TAU * k) / 6) * s * 0.62, y + Math.sin((TAU * k) / 6) * s * 0.62, s * 0.42, alpha(petal === "#fff" ? "#ffffff" : petal, 0.85));
  dot(g, x, y, s * 0.36, heart);
}
function watercolor(g, t, r) {
  const spots = r.shuffle([[24, 30], [186, 40], [20, 160], [190, 170], [40, 268], [170, 262], [105, 20]]);
  spots.slice(0, 6).forEach(([x, y], i) => wet(g, x, y, r(34, 56), r(28, 48), [t.a, t.b, t.c][i % 3], r, 0.085));
  for (let i = 0; i < 6; i++) {
    const x = r.pick([r(5, 26), r(W - 26, W - 5)]), y = r(20, H - 20), turn = r(-0.6, 0.6);
    for (let k = -2; k < 3; k++) leaf(g, x, y, r(9, 15), -Math.PI / 2 + turn + k * 0.42, alpha(r.pick(["#9cc9a4", "#b7d9b0", t.a]), 0.55));
  }
  confettiDots(g, [t.a, t.b, t.c], 40, r);
}
function notebook(g, t, r) {
  const grid = r() < 0.5;
  g.strokeStyle = alpha(t.a, grid ? 0.34 : 0.5);
  g.lineWidth = 0.22;
  g.beginPath();
  for (let y = 8; y < H; y += grid ? 6 : 8.5) g.moveTo(0, y), g.lineTo(W, y);
  if (grid) for (let x = 6; x < W; x += 6) g.moveTo(x, 0), g.lineTo(x, H);
  g.stroke();
  const left = r() < 0.5;
  g.strokeStyle = "rgba(235,110,120,.5)";
  g.lineWidth = 0.4;
  g.beginPath();
  g.moveTo(left ? 11 : W - 11, 0);
  g.lineTo(left ? 11 : W - 11, H);
  g.stroke();
  for (let i = 0; i < 4; i++) wet(g, r.pick([18, W - 18]), r(20, H - 20), r(18, 34), r(16, 30), r.pick([t.b, t.c, t.a]), r, 0.075);
  g.lineCap = g.lineJoin = "round";
  for (let i = 0; i < 12; i++) doodle(g, r.pick(["heart", "star", "spiral", "spark", "swirl"]), r.pick([r(5, 20), r(W - 20, W - 5)]), r(12, H - 16), r(3, 6), alpha(r.pick(["#5f8fcb", "#e88b72", "#7fb069", "#d9a13b"]), 0.65), r(-0.5, 0.5));
}
function kraft(g, t, r) {
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(120,84,46,.13)" : "rgba(255,248,232,.26)";
    g.fillRect(r(0, W), r(0, H), r(0.3, 1.6), r(0.2, 0.5));
  }
  // papel blanco rasgado y sobre de correo aéreo
  g.fillStyle = "rgba(255,250,240,.55)";
  tornRect(g, 9, 14, W - 18, H - 32, r, 1.6);
  g.fill();
  for (let x = -6; x < W + 6; x += 12) for (const y of [0, H - 5]) {
    g.fillStyle = Math.round(x / 12) % 2 ? "rgba(205,83,72,.7)" : "rgba(74,120,168,.7)";
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 7, y);
    g.lineTo(x + 4, y + 5);
    g.lineTo(x - 3, y + 5);
    g.fill();
  }
}
function tornRect(g, x, y, w, h, r, rough) {
  g.beginPath();
  const step = 3.4;
  for (let i = 0; i <= w; i += step) g.lineTo(x + i, y + r(-rough, rough) * 0.5);
  for (let i = 0; i <= h; i += step) g.lineTo(x + w + r(-rough, rough) * 0.5, y + i);
  for (let i = w; i >= 0; i -= step) g.lineTo(x + i, y + h + r(-rough, rough) * 0.5);
  for (let i = h; i >= 0; i -= step) g.lineTo(x + r(-rough, rough) * 0.5, y + i);
  g.closePath();
}

// ---------- garabatos y pegatinas ----------

export function doodle(g, kind, x, y, s, color, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.strokeStyle = color;
  g.lineWidth = Math.max(0.45, s * 0.11);
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  if (kind === "heart") {
    g.moveTo(0, s * 0.8);
    g.bezierCurveTo(-s * 1.3, -s * 0.1, -s * 0.6, -s, 0, -s * 0.35);
    g.bezierCurveTo(s * 0.6, -s, s * 1.3, -s * 0.1, 0, s * 0.8);
  } else if (kind === "star") {
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (TAU * 2 * i) / 5;
      g.lineTo(Math.cos(a) * s, Math.sin(a) * s);
    }
  } else if (kind === "spiral") {
    for (let a = 0; a < TAU * 2.4; a += 0.25) g.lineTo(Math.cos(a) * s * (a / 15), Math.sin(a) * s * (a / 15));
  } else if (kind === "spark") {
    for (let i = 0; i < 8; i++) {
      const a = (TAU * i) / 8;
      g.moveTo(Math.cos(a) * s * 0.4, Math.sin(a) * s * 0.4);
      g.lineTo(Math.cos(a) * s * (i % 2 ? 0.75 : 1), Math.sin(a) * s * (i % 2 ? 0.75 : 1));
    }
  } else if (kind === "arrow") {
    g.moveTo(-s, s * 0.5);
    g.quadraticCurveTo(-s * 0.1, -s, s, 0);
    g.moveTo(s * 0.5, -s * 0.42);
    g.lineTo(s, 0);
    g.lineTo(s * 0.42, s * 0.36);
  } else {
    g.moveTo(-s, 0);
    for (let i = 0; i < 4; i++) g.quadraticCurveTo(-s + (i + 0.5) * s * 0.5, i % 2 ? s * 0.45 : -s * 0.45, -s + (i + 1) * s * 0.5, 0);
  }
  g.stroke();
  g.restore();
}

const stickers = new Map();
// Emoji troquelado, con su borde blanco de pegatina.
function stickerImage(emoji, px) {
  const key = `${emoji}${px}`;
  if (stickers.has(key)) return stickers.get(key);
  const side = Math.round(px * 1.5), edge = px * 0.07;
  const glyph = Object.assign(document.createElement("canvas"), { width: side, height: side });
  const d = glyph.getContext("2d");
  d.font = `${px}px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",serif`;
  d.textAlign = "center";
  d.textBaseline = "middle";
  d.fillText(emoji, side / 2, side / 2 + px * 0.05);
  const out = Object.assign(document.createElement("canvas"), { width: side, height: side });
  const o = out.getContext("2d");
  for (let i = 0; i < 20; i++) o.drawImage(glyph, Math.cos((TAU * i) / 20) * edge, Math.sin((TAU * i) / 20) * edge);
  o.globalCompositeOperation = "source-in";
  o.fillStyle = "#fff";
  o.fillRect(0, 0, side, side);
  o.globalCompositeOperation = "source-over";
  o.drawImage(glyph, 0, 0);
  if (stickers.size > 60) stickers.delete(stickers.keys().next().value);
  stickers.set(key, out);
  return out;
}
export function sticker(g, emoji, x, y, s, turn = 0, op = 1) {
  const image = stickerImage(emoji, Math.round(s * g.px));
  const side = s * 1.5;
  g.save();
  g.globalAlpha = op;
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.shadowColor = "rgba(40,40,60,.3)";
  g.shadowBlur = 1.2 * g.px;
  g.shadowOffsetY = 0.5 * g.px;
  g.drawImage(image, -side / 2, -side / 2, side, side);
  g.restore();
}

// Cinta adhesiva decorada, algo transparente.
export function tape(g, x, y, w, turn, color, r) {
  const h = 6.4, style = r.pick(["stripes", "dots", "plain", "check"]);
  g.save();
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.globalAlpha = 0.8;
  g.fillStyle = color;
  g.beginPath();
  const teeth = 5;
  for (let i = 0; i <= teeth; i++) g.lineTo(-w / 2 + (i % 2 ? 0.9 : 0), -h / 2 + (h * i) / teeth);
  for (let i = teeth; i >= 0; i--) g.lineTo(w / 2 - (i % 2 ? 0.9 : 0), -h / 2 + (h * i) / teeth);
  g.closePath();
  g.fill();
  g.clip();
  g.fillStyle = g.strokeStyle = "rgba(255,255,255,.55)";
  if (style === "stripes") {
    g.lineWidth = 1.2;
    for (let i = -w; i < w; i += 3.4) g.beginPath(), g.moveTo(i, h), g.lineTo(i + h * 1.6, -h), g.stroke();
  } else if (style === "dots") for (let i = -w / 2 + 2; i < w / 2; i += 3.4) dot(g, i, (Math.round(i) % 2 ? 1 : -1) * 1.2, 0.75, "rgba(255,255,255,.7)");
  else if (style === "check") for (let i = -w / 2; i < w / 2; i += 2.6) g.fillRect(i, Math.round(i / 2.6) % 2 ? -h / 2 : 0, 1.3, h / 2);
  g.restore();
}

// Matasellos con el sitio y la fecha (texto redondeado).
export function postmark(g, x, y, rad, top, bottom, color, turn = -12) {
  g.save();
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.globalAlpha = 0.78;
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = 0.7;
  for (const k of [1, 0.68]) {
    g.beginPath();
    g.arc(0, 0, rad * k, 0, TAU);
    g.stroke();
  }
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    for (let u = 0; u <= rad * 1.5; u += 1) g.lineTo(rad * 1.05 + u, -rad * 0.55 + i * rad * 0.36 + Math.sin(u / 2.4) * 0.9);
    g.stroke();
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  const curve = (text, from, dir) => {
    g.font = `600 ${rad * 0.24}px AlbumTitulo, sans-serif`;
    const letters = [...text.toUpperCase()].slice(0, 20), step = Math.min(0.27, 2.5 / letters.length);
    letters.forEach((c, i) => {
      const a = from + dir * (i - (letters.length - 1) / 2) * step;
      g.save();
      g.rotate(a);
      g.translate(0, (dir > 0 ? -1 : 1) * rad * 0.84);
      g.fillText(c, 0, 0);
      g.restore();
    });
  };
  curve(top, 0, 1);
  curve("viaje", 0, -1);
  g.font = `600 ${rad * 0.36}px AlbumTitulo, sans-serif`;
  const [d, m] = bottom;
  g.fillText(d, 0, -rad * 0.12);
  g.font = `600 ${rad * 0.24}px AlbumTitulo, sans-serif`;
  g.fillText(m.toUpperCase(), 0, rad * 0.24);
  g.restore();
}

// Claro difuminado detrás de un texto.
export function wash(g, x, y, w, h, theme, strength = 0.75) {
  const color = THEMES[theme].dark ? "24,32,74" : "255,255,255";
  g.save();
  g.filter = "none";
  g.shadowColor = `rgba(${color},${strength})`;
  g.shadowBlur = 7 * g.px;
  g.fillStyle = `rgba(${color},${strength * 0.7})`;
  g.beginPath();
  g.roundRect(x, y, w, h, 6);
  g.fill();
  g.restore();
}

// Trazo de rotulador bajo un título.
export function marker(g, x, y, w, color, r) {
  g.strokeStyle = alpha(color, 0.5);
  g.lineWidth = 4;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y + r(-0.6, 0.6));
  g.bezierCurveTo(x + w * 0.3, y + r(-1.8, 0.4), x + w * 0.6, y + r(-0.4, 1.8), x + w, y + r(-1, 1));
  g.stroke();
}

// Nota: papelito adhesivo, bocadillo o etiqueta. El texto lo escribe pdf.js encima.
export function note(g, kind, x, y, w, h, color, r) {
  g.save();
  g.shadowColor = "rgba(50,40,60,.22)";
  g.shadowBlur = 1.8 * g.px;
  g.shadowOffsetY = 0.7 * g.px;
  g.fillStyle = color;
  g.beginPath();
  if (kind === "bubble") {
    const left = r() < 0.5;
    g.roundRect(x, y, w, h, Math.min(5, h / 2));
    g.moveTo(x + (left ? 8 : w - 8), y + h - 0.4);
    g.lineTo(x + (left ? 5 : w - 5), y + h + 4);
    g.lineTo(x + (left ? 15 : w - 15), y + h - 0.4);
  } else if (kind === "torn") tornRect(g, x, y, w, h, r, 1.5);
  else {
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w, y + h - 5);
    g.lineTo(x + w - 5, y + h);
    g.lineTo(x, y + h);
    g.closePath();
  }
  g.fill();
  g.restore();
  if (kind === "sticky") {
    g.fillStyle = "rgba(0,0,0,.09)";
    g.beginPath();
    g.moveTo(x + w, y + h - 5);
    g.lineTo(x + w - 5, y + h - 5);
    g.lineTo(x + w - 5, y + h);
    g.fill();
  }
}

// ---------- formas para las fotos ----------

// Cada una traza su contorno centrado en (0,0). Las de `soft` recortan poco: sirven para la foto principal.
const SHAPES = {
  tile: { path: (g, w, h) => g.roundRect(-w / 2, -h / 2, w, h, 0.8) }, // azulejo del corazón final
  polaroid: { soft: true, path: (g, w, h) => g.rect(-w / 2, -h / 2, w, h) },
  print: { soft: true, path: (g, w, h) => g.roundRect(-w / 2, -h / 2, w, h, 3) },
  stamp: { soft: true, path: (g, w, h) => g.rect(-w / 2, -h / 2, w, h) },
  torn: { soft: true, path: (g, w, h) => g.rect(-w / 2, -h / 2, w, h) },
  film: { soft: true, path: (g, w, h) => g.roundRect(-w / 2, -h / 2, w, h, 1.5) },
  leaf: { soft: true, path: (g, w, h) => g.roundRect(-w / 2, -h / 2, w, h, [Math.min(w, h) * 0.42, 5, Math.min(w, h) * 0.42, 5]) },
  scallop: {
    soft: true,
    path(g, w, h) {
      const nx = Math.max(4, Math.round(w / 11)), ny = Math.max(4, Math.round(h / 11)), sx = w / nx, sy = h / ny, k = 0.3;
      g.moveTo(-w / 2, -h / 2);
      for (let i = 0; i < nx; i++) g.quadraticCurveTo(-w / 2 + (i + 0.5) * sx, -h / 2 - sy * k * 2, -w / 2 + (i + 1) * sx, -h / 2);
      for (let i = 0; i < ny; i++) g.quadraticCurveTo(w / 2 + sx * k * 2, -h / 2 + (i + 0.5) * sy, w / 2, -h / 2 + (i + 1) * sy);
      for (let i = nx; i > 0; i--) g.quadraticCurveTo(-w / 2 + (i - 0.5) * sx, h / 2 + sy * k * 2, -w / 2 + (i - 1) * sx, h / 2);
      for (let i = ny; i > 0; i--) g.quadraticCurveTo(-w / 2 - sx * k * 2, -h / 2 + (i - 0.5) * sy, -w / 2, -h / 2 + (i - 1) * sy);
      g.closePath();
    },
  },
  blob: { soft: true, path: (g, w, h, seed) => squircle(g, w, h, seed) },
  circle: { path: (g, w, h) => g.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU) },
  arch: { path: (g, w, h) => g.roundRect(-w / 2, -h / 2, w, h, [w / 2, w / 2, 3, 3]) },
  cloud: {
    path(g, w, h) {
      for (const [x, y, k] of [[-0.27, -0.1, 0.23], [-0.05, -0.2, 0.3], [0.24, -0.1, 0.26], [0.27, 0.17, 0.23], [0, 0.18, 0.3], [-0.27, 0.17, 0.23]]) {
        g.moveTo(x * w + k * w, y * h);
        g.ellipse(x * w, y * h, k * w, k * h * 1.08, 0, 0, TAU);
      }
    },
  },
  ticket: {
    soft: true,
    path(g, w, h) {
      const n = Math.min(w, h) * 0.09, c = 4;
      g.moveTo(-w / 2 + c, -h / 2);
      g.lineTo(w / 2 - c, -h / 2);
      g.arc(w / 2, -h / 2, c, Math.PI, Math.PI / 2, true);
      g.lineTo(w / 2, -n);
      g.arc(w / 2, 0, n, -Math.PI / 2, Math.PI / 2, true);
      g.lineTo(w / 2, h / 2 - c);
      g.arc(w / 2, h / 2, c, -Math.PI / 2, Math.PI, true);
      g.lineTo(-w / 2 + c, h / 2);
      g.arc(-w / 2, h / 2, c, 0, -Math.PI / 2, true);
      g.lineTo(-w / 2, n);
      g.arc(-w / 2, 0, n, Math.PI / 2, -Math.PI / 2, true);
      g.lineTo(-w / 2, -h / 2 + c);
      g.arc(-w / 2, -h / 2, c, Math.PI / 2, 0, true);
      g.closePath();
    },
  },
};
export const HERO_SHAPES = Object.keys(SHAPES).filter((k) => SHAPES[k].soft);
export const ALL_SHAPES = Object.keys(SHAPES).filter((k) => k !== "tile");

// Cuadrado blando y algo irregular: parece una mancha pero conserva casi toda la foto.
function squircle(g, w, h, seed) {
  const r = seeded(seed), n = 140, a1 = r(0, TAU), a2 = r(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n, c = Math.cos(a), s = Math.sin(a);
    const k = 1 + 0.035 * Math.sin(3 * a + a1) + 0.025 * Math.sin(5 * a + a2);
    g.lineTo(Math.sign(c) * Math.abs(c) ** 0.52 * (w / 2) * k * 0.97, Math.sign(s) * Math.abs(s) ** 0.52 * (h / 2) * k * 0.97);
  }
  g.closePath();
}

function cover(g, image, w, h) {
  const iw = image.width, ih = image.height, scale = Math.max(w / iw, h / ih);
  const sw = w / scale, sh = h / scale;
  // En las verticales se conserva más la parte de arriba: suele ser donde están las caras.
  g.drawImage(image, (iw - sw) / 2, (ih - sh) * (ih > iw ? 0.36 : 0.5), sw, sh, -w / 2, -h / 2, w, h);
}

// Una foto con su forma, borde y sombra. Devuelve cuánto sobresale el marco por abajo (ahí va el pie en la Polaroid).
export function framed(g, image, { x, y, w, h, turn = 0, shape = "print", seed = "", border = "#ffffff" }) {
  const r = seeded(seed + shape);
  const path = () => {
    g.beginPath();
    SHAPES[shape].path(g, w, h, seed); // cada forma cierra la suya: un closePath() tras roundRect dejaría un punto suelto en la esquina
  };
  g.save();
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.save();
  g.shadowColor = "rgba(35,35,60,.34)";
  g.shadowBlur = 3.4 * g.px;
  g.shadowOffsetX = 0.5 * g.px;
  g.shadowOffsetY = 1.3 * g.px;
  g.fillStyle = border;
  let foot = 2;
  if (shape === "polaroid") {
    foot = 13;
    g.beginPath();
    g.roundRect(-w / 2 - 3.4, -h / 2 - 3.4, w + 6.8, h + 3.4 + foot, 1);
    g.fill();
  } else if (shape === "stamp") {
    foot = 4;
    perforated(g, w + 7, h + 7);
    g.fill();
  } else if (shape === "torn") {
    foot = 3.4;
    tornRect(g, -w / 2 - 3, -h / 2 - 3, w + 6, h + 6, r, 1.9);
    g.fill();
  } else if (shape === "film") {
    foot = 6;
    g.fillStyle = "#26283a";
    g.beginPath();
    g.roundRect(-w / 2 - 1.6, -h / 2 - 6, w + 3.2, h + 12, 1.6);
    g.fill();
    g.shadowColor = "transparent";
    g.fillStyle = "rgba(255,255,255,.88)";
    for (let i = -w / 2 + 2; i < w / 2 - 2; i += 6) for (const py of [-h / 2 - 4.6, h / 2 + 1.8]) {
      g.beginPath();
      g.roundRect(i, py, 3.2, 2.6, 0.6);
      g.fill();
    }
  } else {
    g.lineJoin = "round";
    g.strokeStyle = border;
    g.lineWidth = shape === "tile" ? 1.3 : 4.2;
    path();
    g.stroke();
  }
  g.restore();
  g.save();
  path();
  g.clip();
  cover(g, image, w * (shape === "scallop" ? 1.09 : 1.02), h * (shape === "scallop" ? 1.09 : 1.02));
  g.restore();
  g.restore();
  return foot;
}
function perforated(g, w, h) {
  const step = 3.6, bite = 1.05;
  const nx = Math.round(w / step), ny = Math.round(h / step), sx = w / nx, sy = h / ny;
  g.beginPath();
  g.moveTo(-w / 2, -h / 2);
  for (let i = 0; i < nx; i++) g.arc(-w / 2 + (i + 0.5) * sx, -h / 2, bite, Math.PI, 0, true);
  g.lineTo(w / 2, -h / 2);
  for (let i = 0; i < ny; i++) g.arc(w / 2, -h / 2 + (i + 0.5) * sy, bite, -Math.PI / 2, Math.PI / 2, true);
  g.lineTo(w / 2, h / 2);
  for (let i = nx - 1; i >= 0; i--) g.arc(-w / 2 + (i + 0.5) * sx, h / 2, bite, 0, Math.PI, true);
  g.lineTo(-w / 2, h / 2);
  for (let i = ny - 1; i >= 0; i--) g.arc(-w / 2, -h / 2 + (i + 0.5) * sy, bite, Math.PI / 2, -Math.PI / 2, true);
  g.closePath();
}

// Velo de luz muy suave en una esquina de la foto, como el de una cámara antigua.
export function lightLeak(g, { x, y, w, h, turn = 0, shape = "print", seed = "" }, color) {
  g.save();
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.beginPath();
  SHAPES[shape].path(g, w, h, seed);
  g.clip();
  const glow = g.createRadialGradient(-w / 2, -h / 2, 0, -w / 2, -h / 2, Math.hypot(w, h) * 0.62);
  glow.addColorStop(0, alpha(color, 0.42));
  glow.addColorStop(1, alpha(color, 0));
  g.fillStyle = glow;
  g.fillRect(-w, -h, w * 2, h * 2);
  g.restore();
}

// Plato: la foto de la comida servida en redondo.
export function plate(g, image, x, y, rad, color) {
  g.save();
  g.shadowColor = "rgba(60,40,30,.32)";
  g.shadowBlur = 3.5 * g.px;
  g.shadowOffsetY = 1.4 * g.px;
  dot(g, x, y, rad, "#ffffff");
  g.restore();
  g.strokeStyle = alpha(color, 0.7);
  g.lineWidth = 0.9;
  g.beginPath();
  g.arc(x, y, rad * 0.94, 0, TAU);
  g.stroke();
  for (let i = 0; i < 28; i++) dot(g, x + Math.cos((TAU * i) / 28) * rad * 0.885, y + Math.sin((TAU * i) / 28) * rad * 0.885, 0.42, alpha(color, 0.8));
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.arc(0, 0, rad * 0.82, 0, TAU);
  g.clip();
  if (image) cover(g, image, rad * 1.66, rad * 1.66);
  g.restore();
}

// Medalla con cinta para los premios.
export function medal(g, x, y, rad, color, emoji) {
  g.save();
  g.fillStyle = color;
  for (const dir of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + dir * rad * 0.15, y + rad * 0.5);
    g.lineTo(x + dir * rad * 0.95, y + rad * 1.95);
    g.lineTo(x + dir * rad * 0.42, y + rad * 1.75);
    g.lineTo(x + dir * rad * 0.1, y + rad * 2.1);
    g.fill();
  }
  g.shadowColor = "rgba(50,40,60,.28)";
  g.shadowBlur = 2 * g.px;
  g.shadowOffsetY = 0.8 * g.px;
  star(g, x, y, rad * 1.16, color, 0, 16);
  dot(g, x, y, rad * 0.98, color);
  g.restore();
  dot(g, x, y, rad * 0.78, "#fffdf6");
  sticker(g, emoji, x, y, rad * 0.95);
}

// Puntos de una rejilla que llenan un corazón, para el mosaico final con todas las fotos.
export function heartCells(n, cx, cy, size) {
  const inside = (u, v) => (u * u + v * v - 0.42) ** 3 - u * u * v ** 3 < 0;
  for (let cols = 5; cols < 60; cols++) {
    const cell = 2 / cols, cells = [];
    for (let row = 0; row < cols; row++) {
      const line = [];
      for (let col = 0; col < cols; col++) {
        const u = -1 + (col + 0.5) * cell, v = 1 - (row + 0.5) * cell;
        if (inside(u * 0.92, v * 0.92)) line.push([cx + (u * size) / 2, cy - (v * size) / 2]);
      }
      if (cells.length || line.length > 2) cells.push(...line); // sin azulejos sueltos arriba
    }
    if (cells.length >= Math.max(70, n)) return { cells, cell: (cell * size) / 2 };
  }
  return { cells: [], cell: 0 };
}

export const blend = (hex, other, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(other.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("")}`;

export function blot(g, x, y, rx, ry, color, r) {
  g.save();
  g.shadowColor = "rgba(50,40,60,.18)";
  g.shadowBlur = 2.4 * g.px;
  g.shadowOffsetY = 0.8 * g.px;
  g.fillStyle = color;
  blobPath(g, x, y, rx, ry, r, 0.1, 10);
  g.fill();
  g.restore();
}

// ---------- composición ----------

// Reparte fotos de proporciones distintas en una caja, partiéndola al azar muchas veces y quedándose con el reparto que mejor la llena.
// Devuelve una celda {x, y, w, h} por foto (en el mismo orden) con su proporción casi intacta: no hace falta recortarlas.
export function collage(aspects, box, r, tries = 160) {
  const build = (ids) => {
    if (ids.length === 1) return { id: ids[0], a: aspects[ids[0]] };
    const cut = 1 + Math.floor(r(0, ids.length - 1)), row = r() < 0.5;
    const one = build(ids.slice(0, cut)), two = build(ids.slice(cut));
    return { row, one, two, a: row ? one.a + two.a : 1 / (1 / one.a + 1 / two.a) };
  };
  const place = (node, x, y, w, h, out) => {
    if (!node.one) out[node.id] = { x, y, w, h };
    else if (node.row) {
      const k = (w * node.one.a) / node.a;
      place(node.one, x, y, k, h, out);
      place(node.two, x + k, y, w - k, h, out);
    } else {
      const k = h * (node.a / node.one.a);
      place(node.one, x, y, w, k, out);
      place(node.two, x, y + k, w, h - k, out);
    }
    return out;
  };
  const ideal = box.w / box.h;
  let best = null;
  for (let i = 0; i < tries; i++) {
    const tree = build(r.shuffle(aspects.map((_, k) => k)));
    // Se permite estirar un poco la caja (se compensa recortando un borde fino de cada foto).
    const stretch = Math.min(1.2, Math.max(1 / 1.2, ideal / tree.a)), a = tree.a * stretch;
    const w = Math.min(box.w, box.h * a), h = w / a;
    const cells = place(tree, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h, []);
    const smallest = Math.min(...cells.map((c) => Math.min(c.w, c.h)));
    const score = (w * h) / (box.w * box.h) + Math.min(1, smallest / 48) * 0.7 + r(0, 0.08);
    if (!best || score > best.score) best = { cells, score, area: w * h };
  }
  return best;
}
