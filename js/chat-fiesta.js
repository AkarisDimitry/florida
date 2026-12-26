// Interacciones del grupo: efectos a pantalla completa, zumbido, lanzar cosas a alguien, dado, moneda, ruleta, cuenta atrás,
// «¡Foto ya!» y foto sorpresa. Todo va al chat general como un mensaje normal cuya primera línea dice qué es: no hace falta tocar
// la base de datos y un móvil sin actualizar lo lee como texto.
import { esc } from "./util.js";
import { icon } from "./icons.js";
import { effectsAllowed, motionLevel } from "./chat-effects.js";

export const SCREEN_FX = [
  ["fuegos", "Fuegos artificiales", "🎆"], ["confeti", "Confeti", "🎉"], ["corazones", "Corazones", "💖"], ["globos", "Globos", "🎈"],
  ["nieve", "Nieve", "❄️"], ["disco", "Discoteca", "🪩"], ["avion", "¡Despegamos!", "✈️"], ["playa", "A la playa", "🏖️"],
  ["estrellas", "Estrellas fugaces", "🌠"], ["burbujas", "Burbujas", "🫧"], ["flamencos", "Desfile de flamencos", "🦩"], ["delfines", "Delfines", "🐬"],
  ["arcoiris", "Arcoíris", "🌈"], ["cohete", "Cohete", "🚀"], ["navidad", "Navidad", "🎄"], ["brindis", "3, 2, 1… ¡brindis!", "🥂"],
  ["cocodrilo", "¡Cocodrilo!", "🐊"], ["ola", "La ola", "🙌"], ["entreno", "¡Vamos a entrenar!", "💪"],
];
export const THROWS = [
  ["beso", "Beso", "💋"], ["abrazo", "Abrazo", "🤗"], ["agua", "Globo de agua", "💦"],
  ["tomate", "Tomatazo", "🍅"], ["rosa", "Rosa", "🌹"], ["choca", "Choca esos cinco", "🙌"],
];
const DIE = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
export const SURPRISE = "🎁 Foto sorpresa";

// ---------- texto <-> interacción ----------

export const effectBody = (id) => {
  const fx = SCREEN_FX.find((f) => f[0] === id);
  return `${fx[2]} Efecto · ${fx[1]}`;
};
export const throwBody = (id, who) => {
  const t = THROWS.find((f) => f[0] === id);
  return `${t[2]} ${t[1]} para ${who}`;
};
export const fiveAskBody = () => "🖐️ ¿Quién choca esos cinco?";
export const fiveBody = (one, two) => `🙌 ¡Choca esos cinco! ${one} y ${two}`;
export const buzzBody = () => "📳 ¡Zumbido!";
export const dieBody = (random = Math.random()) => `🎲 Dado: ${1 + Math.floor(random * 6)}`;
export const coinBody = (random = Math.random()) => `🪙 Moneda: ${random < 0.5 ? "cara" : "cruz"}`;
export const rouletteBody = (names, question = "", random = Math.random()) =>
  `🎡 Ruleta: ${names[Math.floor(random * names.length)]} (entre ${names.join(", ")})${question.trim() ? `\n${question.trim()}` : ""}`;
export const countdownBody = (minutes, label = "") => `⏳ Cuenta atrás de ${minutes} min${label.trim() ? `: ${label.trim()}` : ""}`;
export const photoCallBody = (challenge) => `📸 ¡Foto ya! ${challenge}`;

export function interaction(body) {
  const [first = "", ...rest] = String(body ?? "").split("\n");
  const note = rest.join("\n").trim();
  let m;
  const fx = SCREEN_FX.find((f) => first === `${f[2]} Efecto · ${f[1]}`);
  if (fx) return { type: "effect", id: fx[0], name: fx[1], emoji: fx[2], note };
  const t = THROWS.find((f) => first.startsWith(`${f[2]} ${f[1]} para `));
  if (t) return { type: "throw", id: t[0], name: t[1], emoji: t[2], to: first.slice(`${t[2]} ${t[1]} para `.length), note };
  if (first === buzzBody()) return { type: "buzz", emoji: "📳", note };
  if (first === fiveAskBody()) return { type: "five-ask", emoji: "🖐️", note };
  if ((m = /^🙌 ¡Choca esos cinco! (.+ y .+)$/u.exec(first))) return { type: "five", emoji: "🙌", names: m[1], note };
  if ((m = /^🎲 Dado: ([1-6])$/u.exec(first))) return { type: "die", value: Number(m[1]), note };
  if ((m = /^🪙 Moneda: (cara|cruz)$/u.exec(first))) return { type: "coin", value: m[1], note };
  if ((m = /^🎡 Ruleta: (.+?) \(entre (.+)\)$/u.exec(first))) return { type: "roulette", winner: m[1], names: m[2], note };
  if ((m = /^⏳ Cuenta atrás de (\d{1,3}) min(?:: (.+))?$/u.exec(first))) return { type: "countdown", minutes: Number(m[1]), label: m[2] ?? "", note };
  if ((m = /^📸 ¡Foto ya! (.+)$/u.exec(first))) return { type: "photo-call", challenge: m[1], note };
  if (first === SURPRISE) return { type: "surprise", note };
  return null;
}

// Las que se ven solas en pantalla al llegar.
export const plays = (item) => Boolean(item) && ["effect", "throw", "buzz", "five"].includes(item.type);

const sameName = (a, b) => Boolean(a && b) && a.trim().toLowerCase() === b.trim().toLowerCase();
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

export function cardHtml(item, m, myName, mine = false) {
  const id = esc(m.id);
  const replay = `<button type="button" class="fiesta-again" data-chat="fx-replay" data-id="${id}">${icon("play", 13)} Ver otra vez</button>`;
  const card = (kind, content) => `<div class="fiesta-card ${kind}">${content}</div>`;
  switch (item.type) {
    case "effect":
      return card("is-effect", `<span class="fiesta-big" aria-hidden="true">${item.emoji}</span><strong>${esc(item.name)}</strong>${replay}`);
    case "throw":
      return card("is-throw", `<span class="fiesta-big" aria-hidden="true">${item.emoji}</span><strong>${esc(item.name)} para ${sameName(item.to, myName) ? "ti" : esc(item.to)}</strong>${replay}`);
    case "buzz":
      return card("is-buzz", `<span class="fiesta-big" aria-hidden="true">📳</span><strong>¡Zumbido!</strong>${replay}`);
    case "five":
      return card("is-five", `<span class="fiesta-big" aria-hidden="true">🙌</span><strong>¡${esc(item.names)} chocaron los cinco!</strong>${replay}`);
    case "five-ask":
      return card("is-five-ask", `<span class="fiesta-big" aria-hidden="true">🖐️</span><strong>${mine ? "Tienes la mano arriba" : `${esc(m.name || "Alguien")} tiene la mano arriba`}</strong>
        <small>Agiten el móvil los dos a la vez</small>${mine ? "" : `<button type="button" class="btn small primary" data-chat="fx-five-join" data-id="${id}">¡Chocar!</button>`}`);
    case "die":
      return card("is-die", `<span class="fiesta-huge" aria-hidden="true">${DIE[item.value - 1]}</span><strong>Ha salido un ${item.value}</strong>`);
    case "coin":
      return card("is-coin", `<span class="fiesta-big" aria-hidden="true">🪙</span><strong>${item.value === "cara" ? "Cara" : "Cruz"}</strong>`);
    case "roulette":
      return card("is-roulette", `<span class="fiesta-big" aria-hidden="true">🎡</span>${item.note ? `<span>${esc(item.note)}</span>` : ""}<strong class="fiesta-winner">${sameName(item.winner, myName) ? "¡Te toca a ti!" : `Le toca a ${esc(item.winner)}`}</strong><small>Entre ${esc(item.names)}</small>`);
    case "countdown": {
      const end = Date.parse(m.created_at) + item.minutes * 60000;
      const left = end - Date.now();
      return card("is-countdown", `<span class="fiesta-big" aria-hidden="true">⏳</span><strong>${esc(item.label || "Cuenta atrás")}</strong>
        <time class="fiesta-clock" data-countdown="${end}">${left > 0 ? clock(left) : "¡Ya!"}</time>`);
    }
    case "photo-call":
      return card("is-call", `<span class="fiesta-big" aria-hidden="true">📸</span><strong>¡Foto ya!</strong><span>${esc(item.challenge)}</span>
        <button type="button" class="btn small primary" data-chat="camera">Abrir la cámara</button>`);
    default:
      return "";
  }
}

// Un solo reloj para todas las cuentas atrás a la vista; se para cuando no queda ninguna.
let ticking = null;
export function tickCountdowns(root) {
  if (ticking || !root?.querySelector("[data-countdown]")) return;
  ticking = setInterval(() => {
    let live = 0;
    for (const node of root.querySelectorAll("[data-countdown]")) {
      const left = Number(node.dataset.countdown) - Date.now();
      node.textContent = left > 0 ? clock(left) : "¡Ya!";
      if (left > 0) live++;
      else node.removeAttribute("data-countdown");
    }
    if (!live) {
      clearInterval(ticking);
      ticking = null;
    }
  }, 500);
}

// ---------- animaciones ----------

let forced = false; // se está mostrando algo que la persona pidió a mano
const allowed = () => forced || effectsAllowed();

export const rand = (a, b) => a + Math.random() * (b - a);
let layer = null;
let clear = null;

export function stopScreen() {
  clearTimeout(clear);
  layer?.remove();
  layer = null;
}

// Capa a pantalla completa para una animación; se quita sola.
export function stage(life = 3400) {
  stopScreen();
  layer = document.createElement("div");
  layer.className = "fiesta-fx";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  clear = setTimeout(stopScreen, life);
  return layer;
}

// Con el estilo «Pixel art» los emojis de las animaciones se dibujan pequeños (18 o 30 píxeles) y se amplían sin suavizar.
const pixelStyle = () => document.documentElement.dataset.style === "pixel";
const sprites = new Map();
function pixelEmoji(text, size) {
  if (!/^\p{Extended_Pictographic}/u.test(text) || text.length > 14) return null;
  const PX = size > 90 ? 30 : 18, key = PX + text;
  if (!sprites.has(key)) {
    const canvas = Object.assign(document.createElement("canvas"), { width: PX, height: PX }), g = canvas.getContext("2d");
    if (!g) return null;
    g.font = `${PX - 3}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, PX / 2, PX / 2 + 1);
    const data = g.getImageData(0, 0, PX, PX);
    for (let i = 3; i < data.data.length; i += 4) data.data[i] = data.data[i] > 105 ? 255 : 0; // bordes duros
    g.putImageData(data, 0, 0);
    sprites.set(key, canvas.toDataURL());
  }
  const image = new Image();
  image.className = "fiesta-pixel";
  image.alt = "";
  image.src = sprites.get(key);
  return image;
}

// El navegador solo anima transform y opacity: sin bucle propio y sin gasto cuando termina.
export function piece(host, content, x, y, size, frames, duration, delay = 0, cls = "", easing = "cubic-bezier(.3,.6,.4,1)") {
  const node = document.createElement("i");
  const pixels = pixelStyle() && pixelEmoji(content, size);
  if (pixels) node.append(pixels);
  else node.textContent = content;
  if (cls) node.className = cls;
  node.style.cssText = `left:${x}px;top:${y}px;font-size:${size}px`;
  host.append(node);
  node.animate(frames, { duration, delay, fill: "both", easing });
  return node;
}
export const at = (x, y, turn = 0, scale = 1) => `translate3d(${x}px,${y}px,0) rotate(${turn}deg) scale(${scale})`;

export function rain(host, emojis, count, size = [20, 38]) {
  const w = innerWidth, h = innerHeight;
  for (let i = 0; i < count; i++) {
    const drift = rand(-60, 60);
    piece(host, emojis[i % emojis.length], rand(0, w - 20), -50, rand(...size),
      [{ transform: at(0, 0), opacity: 1 }, { transform: at(drift, h * 0.6, drift * 3), opacity: 1, offset: 0.6 }, { transform: at(-drift, h + 80, drift * 6), opacity: 0 }],
      rand(1700, 2700), rand(0, 600));
  }
}

export function rise(host, emojis, count, size = [26, 48]) {
  const w = innerWidth, h = innerHeight;
  for (let i = 0; i < count; i++) {
    const drift = rand(-50, 50);
    piece(host, emojis[i % emojis.length], rand(0, w - 30), h, rand(...size),
      [{ transform: at(0, 0, 0, 0.5), opacity: 0 }, { transform: at(drift, -h * 0.5, drift / 3), opacity: 1, offset: 0.45 }, { transform: at(-drift, -h - 80, -drift / 2), opacity: 0 }],
      rand(1900, 2800), rand(0, 500));
  }
}

export function burst(host, emojis, x, y, count, reach, size = [16, 30], delay = 0) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + rand(-0.2, 0.2), d = reach * rand(0.55, 1);
    piece(host, emojis[i % emojis.length], x, y, rand(...size),
      [{ transform: at(0, 0, 0, 0.2), opacity: 0 }, { transform: at(Math.cos(angle) * d * 0.7, Math.sin(angle) * d * 0.7), opacity: 1, offset: 0.25 }, { transform: at(Math.cos(angle) * d, Math.sin(angle) * d + 90, rand(-200, 200), 0.6), opacity: 0 }],
      rand(1000, 1600), delay);
  }
}

export function playEffect(id) {
  if (!allowed() || document.hidden) return;
  const host = stage(id === "entreno" ? 4000 : undefined), w = innerWidth, h = innerHeight;
  if (id === "fuegos") {
    for (let k = 0; k < 4; k++) burst(host, [["✨", "💥"], ["⭐", "✨"], ["🌟", "✨"], ["💫", "✨"]][k], rand(w * 0.15, w * 0.85), rand(h * 0.15, h * 0.55), 18, Math.min(w, h) * 0.32, [14, 26], k * 420);
  } else if (id === "confeti") {
    rain(host, ["🟥", "🟨", "🟦", "🟩", "🟪", "🎊"], 70, [9, 18]);
    burst(host, ["🎉", "🎊"], w / 2, h * 0.45, 16, w * 0.45, [20, 34]);
  } else if (id === "corazones") rise(host, ["❤️", "💖", "💗", "💘", "💞"], 34);
  else if (id === "globos") rise(host, ["🎈", "🎈", "🎈", "🎀"], 22, [40, 66]);
  else if (id === "nieve") rain(host, ["❄️", "❅", "❆"], 55, [12, 28]);
  else if (id === "disco") {
    host.classList.add("is-disco");
    piece(host, "🪩", w / 2 - 45, -100, 90, [{ transform: at(0, 0), opacity: 1 }, { transform: at(0, h * 0.3, 360), opacity: 1, offset: 0.3 }, { transform: at(0, h * 0.3, 900), opacity: 1, offset: 0.85 }, { transform: at(0, -60, 1080), opacity: 0 }], 3200);
    rise(host, ["🎵", "🎶", "✨", "🕺", "💃"], 22);
  } else if (id === "avion") {
    for (let i = 0; i < 3; i++) piece(host, "✈️", -90, h * (0.65 - i * 0.14), 68 - i * 14, [{ transform: at(0, 0, -6), opacity: 1 }, { transform: at(w + 200, -h * 0.32, -10), opacity: 1 }], 2200, i * 260);
    rise(host, ["☁️", "☁️", "🧳"], 14);
  } else if (id === "playa") {
    piece(host, "☀️", w - 110, 70, 80, [{ transform: at(0, 40, 0, 0.3), opacity: 0 }, { transform: at(0, 0, 120), opacity: 1, offset: 0.4 }, { transform: at(0, 0, 240), opacity: 0 }], 3000);
    rise(host, ["🌊", "🐚", "🦩", "🌴", "🍹", "🏖️"], 26);
  } else MORE_FX[id]?.(host, w, h);
}

const steps = (n, frame) => Array.from({ length: n + 1 }, (_, i) => frame(i / n, i));
const MORE_FX = {
  // Tres repeticiones contadas, pesas que suben y bajan, y todos corriendo, en bici y nadando por abajo.
  entreno(host, w, h) {
    navigator.vibrate?.([70, 530, 70, 530, 70, 530, 240]);
    host.classList.add("is-gym");
    const size = Math.min(190, w * 0.46), x = w / 2 - size / 2, y = h * 0.34;
    const rep = [[0, 0], [0.1, -1], [0.2, 0], [0.3, -1], [0.4, 0], [0.5, -1], [0.58, 0], [0.9, 0]];
    piece(host, "🏋️", x, y, size, [{ transform: at(0, 60, 0, 0.3), opacity: 0 }, ...rep.map(([t, up]) => ({ transform: `translate3d(0,${up * 26}px,0) scale(${up ? 1.06 : 1.1},${up ? 1.12 : 0.98})`, opacity: 1, offset: 0.08 + t * 0.92 })), { transform: at(0, -30, 0, 1.3), opacity: 0 }], 3500);
    for (const dir of [-1, 1]) piece(host, "💪", w / 2 - 34 + dir * w * 0.34, y + size * 0.4, 68, [{ transform: `scale(${-dir * 0.2},.2)`, opacity: 0 }, ...rep.map(([t, up]) => ({ transform: `scale(${-dir * (up ? 1.45 : 1)},${up ? 1.45 : 1}) rotate(${up ? -14 : 4}deg)`, opacity: 1, offset: 0.08 + t * 0.92 })), { transform: `scale(${-dir * 2},2)`, opacity: 0 }], 3500);
    ["1", "2", "3"].forEach((n, i) => piece(host, n, w / 2 - 50, y - 165, 130, [{ transform: at(0, 20, -12, 2), opacity: 0 }, { transform: at(0, 0, 0, 1), opacity: 1, offset: 0.3 }, { transform: at(0, 0, 0, 1), opacity: 1, offset: 0.7 }, { transform: at(0, -20, 0, 0.7), opacity: 0 }], 600, 480 + i * 640, "fiesta-number"));
    for (let i = 0; i < 3; i++) burst(host, ["💦", "💧"], w / 2, y + 20, 7, w * 0.3, [16, 26], 620 + i * 640);
    ["🏃‍♀️", "🏃", "🚴‍♀️", "🏊", "🏃‍♂️", "🚴", "⛹️"].forEach((who, i) => piece(host, who, w + 10, h - 150 + (i % 2) * 34, 54, steps(14, (u, k) => ({ transform: at(-u * (w + 110), k % 2 ? -14 : 0, k % 2 ? -5 : 4), opacity: 1 })), 1900, 150 + i * 210, "", "linear"));
    burst(host, ["🔥", "⚡", "⭐", "💥"], w / 2, y + size / 2, 26, w * 0.6, [22, 40], 2350);
    piece(host, "¡Vamos a entrenar!", 0, y + size * 1.3, Math.min(38, w / 11), [{ transform: at(0, 24, -3, 0.4), opacity: 0 }, { transform: at(0, 0, 1, 1.12), opacity: 1, offset: 0.12 }, { transform: at(0, 0), opacity: 1, offset: 0.2 }, { transform: at(0, 0), opacity: 1, offset: 0.88 }, { transform: at(0, -20), opacity: 0 }], 2900, 500, "fiesta-caption");
  },
  estrellas(host, w, h) {
    host.classList.add("is-night");
    for (let i = 0; i < 26; i++) piece(host, "✦", rand(0, w), rand(0, h * 0.8), rand(8, 18), [{ opacity: 0 }, { opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }, { opacity: 0 }], 3000, rand(0, 300), "fiesta-star");
    for (let i = 0; i < 11; i++) {
      const node = piece(host, "", rand(w * 0.2, w * 1.2), rand(-60, h * 0.35), 0, [{ transform: `${at(0, 0, -35)} scaleX(.2)`, opacity: 0 }, { transform: at(-w * 0.3, w * 0.21, -35), opacity: 1, offset: 0.3 }, { transform: at(-w * 0.95, w * 0.665, -35), opacity: 0 }], rand(800, 1300), i * 210, "fiesta-comet");
      node.style.width = `${rand(90, 170)}px`;
    }
  },
  burbujas(host, w, h) {
    for (let i = 0; i < 38; i++) {
      const size = rand(18, 86), sway = rand(20, 70);
      const node = piece(host, "", rand(-10, w - 20), h + 10, 0, steps(6, (u, k) => ({ transform: at(k % 2 ? sway : -sway, -u * (h + 140), 0, 0.6 + u * 0.5), opacity: k === 0 ? 0 : k === 6 ? 0 : 1 })), rand(2100, 3200), rand(0, 500), "fiesta-bubble");
      node.style.width = node.style.height = `${size}px`;
    }
  },
  flamencos(host, w, h) {
    for (let i = 0; i < 8; i++) piece(host, "🦩", w, h - rand(100, 150), i === 3 ? 96 : 70, steps(12, (u, k) => ({ transform: at(-u * (w + 160), k % 2 ? -34 : 0, k % 2 ? -9 : 7), opacity: 1 })), 2500, i * 95);
    rain(host, ["🌸", "🌺", "💗"], 24, [14, 26]);
  },
  delfines(host, w, h) {
    for (let i = 0; i < 12; i++) piece(host, "🌊", (w / 10) * i - 20, h - 62, 64, steps(8, (u, k) => ({ transform: at(k % 2 ? 14 : -14, k % 2 ? -8 : 8), opacity: k === 0 || k === 8 ? 0 : 1 })), 3300);
    for (let i = 0; i < 4; i++) {
      const from = w * (0.95 - i * 0.12), reach = w * 0.55, high = h * rand(0.35, 0.6);
      piece(host, "🐬", from, h - 40, 74 - i * 8, steps(10, (u) => ({ transform: at(-reach * u, -Math.sin(Math.PI * u) * high, 55 - 110 * u), opacity: u === 0 || u === 1 ? 0 : 1 })), 1500, i * 480);
      burst(host, ["💧", "💦"], from - reach, h - 50, 9, 120, [14, 26], i * 480 + 1350);
    }
  },
  arcoiris(host, w, h) {
    const size = Math.min(w * 1.15, h), node = piece(host, "", w / 2 - size / 2, h * 0.5 - size * 0.32, 0, [{ transform: at(0, 0, -180), opacity: 0 }, { transform: at(0, 0, -90), opacity: 1, offset: 0.2 }, { transform: at(0, 0, 0), opacity: 1, offset: 0.45 }, { transform: at(0, 0, 0), opacity: 1, offset: 0.85 }, { transform: at(0, 0, 0), opacity: 0 }], 3300, 0, "fiesta-rainbow");
    node.style.width = node.style.height = `${size}px`;
    for (const x of [0.06, 0.74]) piece(host, "☁️", w * x, h * 0.52, 86, [{ transform: at(0, 30, 0, 0), opacity: 0 }, { transform: at(0, 0), opacity: 1, offset: 0.3 }, { transform: at(0, 0, 0, 1.06), opacity: 1, offset: 0.85 }, { transform: at(0, -10), opacity: 0 }], 3300);
    rain(host, ["💛", "💚", "💙", "💜", "🧡"], 26, [14, 24]);
  },
  cohete(host, w, h) {
    piece(host, "🚀", w / 2 - 50, h - 130, 100, [{ transform: at(0, 0, -45), opacity: 1 }, ...steps(5, (u, k) => ({ transform: at(k % 2 ? 5 : -5, 0, -45), opacity: 1, offset: 0.02 + u * 0.3 })), { transform: at(0, -h - 160, -45, 0.8), opacity: 1 }], 2800, 0, "", "ease-in");
    for (let i = 0; i < 26; i++) piece(host, i % 3 ? "💨" : "🔥", w / 2 - 20, h - 50, rand(26, 52), [{ transform: at(0, 0, 0, 0.2), opacity: 0 }, { transform: at(rand(-60, 60), 10, 0, 1), opacity: 1, offset: 0.3 }, { transform: at(rand(-w * 0.5, w * 0.5), rand(-30, 40), rand(-90, 90), 1.7), opacity: 0 }], 1300, i * 50);
    burst(host, ["🌟", "✨", "🪐", "⭐"], w / 2, h * 0.22, 26, w * 0.55, [18, 34], 2300);
  },
  navidad(host, w, h) {
    piece(host, "🛷", w, h * 0.3, 74, steps(8, (u, k) => ({ transform: at(-u * (w + 320), k % 2 ? -16 : 10, k % 2 ? 5 : -4), opacity: 1 })), 3000, 230, "", "linear");
    piece(host, "🎅", w + 14, h * 0.3 - 40, 48, steps(8, (u, k) => ({ transform: at(-u * (w + 320), k % 2 ? -16 : 10), opacity: 1 })), 3000, 230, "", "linear");
    for (let i = 0; i < 3; i++) piece(host, "🦌", w, h * 0.3 + 8, 52, steps(8, (u, k) => ({ transform: at(-u * (w + 320), k % 2 ? 12 : -14), opacity: 1 })), 3000, 130 - i * 65, "", "linear");
    for (let i = 0; i < 9; i++) piece(host, ["🎁", "🎄", "🔔"][i % 3], w * (0.88 - i * 0.1), h * 0.34, 34, [{ transform: at(0, 0, 0, 0.3), opacity: 0 }, { transform: at(0, 30, 40), opacity: 1, offset: 0.15 }, { transform: at(rand(-30, 30), h * 0.6, 260), opacity: 1, offset: 0.85 }, { transform: at(0, h * 0.62), opacity: 0 }], 1700, 520 + i * 200);
    rain(host, ["❄️", "❅", "❆"], 34, [10, 22]);
  },
  brindis(host, w, h) {
    ["3", "2", "1"].forEach((n, i) => piece(host, n, w / 2 - 50, h * 0.32, 170, [{ transform: at(0, 0, -20, 2.4), opacity: 0 }, { transform: at(0, 0, 0, 1), opacity: 1, offset: 0.35 }, { transform: at(0, 0, 6, 0.5), opacity: 0 }], 520, i * 480, "fiesta-number"));
    piece(host, "🥂", w / 2 - 90, h * 0.3, 180, [{ transform: at(0, 220, -30, 0.3), opacity: 0 }, { transform: at(0, 0, 14, 1.2), opacity: 1, offset: 0.3 }, { transform: at(0, 0, -8, 1), opacity: 1, offset: 0.45 }, { transform: at(0, 0, 6, 1.05), opacity: 1, offset: 0.75 }, { transform: at(0, 40, 0, 0.8), opacity: 0 }], 1950, 1440);
    burst(host, ["🍾", "✨", "🎉", "🫧"], w / 2, h * 0.42, 34, w * 0.65, [18, 36], 2060);
    for (const x of [0.2, 0.8]) burst(host, ["🎆", "✨", "💫"], w * x, h * 0.22, 14, w * 0.3, [16, 28], 2300);
  },
  cocodrilo(host, w, h) {
    const size = Math.min(260, w * 0.62);
    for (let i = 0; i < 9; i++) piece(host, ["🐟", "🐠", "🦆"][i % 3], w * 0.75, h * 0.5 + rand(-70, 60), 32, steps(8, (u, k) => ({ transform: at(-u * w * 1.1, k % 2 ? -14 : 14), opacity: 1 })), 1500, i * 70);
    piece(host, "🐊", w, h * 0.46 - size * 0.3, size, [{ transform: at(0, 0), opacity: 1 }, { transform: at(-w * 0.45, 0, -4), opacity: 1, offset: 0.3 }, { transform: at(-w * 0.62, 0, 16, 1.25), opacity: 1, offset: 0.4 }, { transform: at(-w * 0.62, 0, -8, 1.1), opacity: 1, offset: 0.47 }, { transform: at(-w * 0.7, 0, 16, 1.25), opacity: 1, offset: 0.55 }, { transform: at(-w * 0.72, 0, -4, 1.1), opacity: 1, offset: 0.62 }, { transform: at(-w - size * 1.3, 0), opacity: 1 }], 3000, 350);
    burst(host, ["💥", "🦴", "💦"], w * 0.4, h * 0.5, 18, w * 0.42, [20, 38], 1650);
  },
  ola(host, w, h) {
    const cols = Math.max(7, Math.round(w / 52));
    for (let row = 0; row < 3; row++) for (let i = 0; i < cols; i++) piece(host, ["🙌", "🙌🏽", "🙌🏿", "🙌🏻"][(i + row) % 4], (w / cols) * i, h - 70 - row * 62, 42, [{ transform: at(0, 160), opacity: 0 }, { transform: at(0, 20), opacity: 1, offset: 0.2 }, { transform: at(0, -90, 0, 1.35), opacity: 1, offset: 0.36 }, { transform: at(0, 20), opacity: 1, offset: 0.52 }, { transform: at(0, -70, 0, 1.25), opacity: 1, offset: 0.68 }, { transform: at(0, 20), opacity: 1, offset: 0.84 }, { transform: at(0, 160), opacity: 0 }], 2500, i * (700 / cols) + row * 60);
  },
};

// Dos manos que llegan de los lados, chocan y estallan.
export function playFive(names = "") {
  navigator.vibrate?.([0, 420, 120, 60, 40]);
  if (!allowed() || document.hidden) return;
  const host = stage(), w = innerWidth, h = innerHeight, size = Math.min(170, w * 0.4), y = h * 0.4 - size / 2;
  for (const dir of [-1, 1]) {
    const hand = (x, turn, scale) => `translate3d(${x}px,0,0) rotate(${turn}deg) scale(${dir * scale},${scale})`;
    piece(host, "✋", w / 2 - size / 2, y, size, [{ transform: hand(dir * w * 0.8, dir * 50, 0.8), opacity: 0 }, { transform: hand(dir * w * 0.45, dir * 40, 1), opacity: 1, offset: 0.12 }, { transform: hand(dir * size * 0.28, dir * -14, 1.05), opacity: 1, offset: 0.24 }, { transform: hand(dir * size * 0.5, dir * 8, 1), opacity: 1, offset: 0.36 }, { transform: hand(dir * size * 0.42, 0, 1), opacity: 1, offset: 0.82 }, { transform: hand(dir * size, dir * 30, 0.7), opacity: 0 }], 2600);
  }
  const wave = piece(host, "", w / 2 - 60, y + size / 2 - 60, 0, [{ transform: at(0, 0, 0, 0.1), opacity: 0 }, { transform: at(0, 0, 0, 0.4), opacity: 1, offset: 0.1 }, { transform: at(0, 0, 0, 7), opacity: 0 }], 900, 600, "fiesta-wave");
  wave.style.width = wave.style.height = "120px";
  burst(host, ["💥", "⭐", "✨", "👏"], w / 2, y + size / 2, 34, Math.min(w, h) * 0.6, [20, 42], 600);
  if (names) piece(host, names, 0, y + size * 1.25, Math.min(34, w / 13), [{ transform: at(0, 30, 0, 0.6), opacity: 0 }, { transform: at(0, 0, 0, 1.06), opacity: 1, offset: 0.15 }, { transform: at(0, 0), opacity: 1, offset: 0.85 }, { transform: at(0, -16), opacity: 0 }], 2300, 700, "fiesta-caption");
}

export function playThrow(id, forMe) {
  const t = THROWS.find((f) => f[0] === id);
  if (!t || !allowed() || document.hidden) return;
  const host = stage(), w = innerWidth, h = innerHeight, size = forMe ? Math.min(w * 0.5, 210) : 120;
  piece(host, t[2], w / 2 - size / 2, h * 0.4 - size / 2, size, [
    { transform: at(-w * 0.55, h * 0.45, -200, 0.25), opacity: 0 },
    { transform: at(0, 0, 0, 1.25), opacity: 1, offset: 0.28 },
    { transform: at(0, 0, 0, 1), opacity: 1, offset: 0.4 },
    { transform: at(0, 24, 8, 1.05), opacity: 1, offset: 0.78 },
    { transform: at(0, 90, 14, 0.85), opacity: 0 },
  ], 2300);
  const splash = { beso: ["💋", "💕"], abrazo: ["💛", "🫶"], agua: ["💧", "💦"], tomate: ["🔴", "🍅"], rosa: ["🌹", "🌸"], choca: ["✨", "👏"] }[id];
  burst(host, splash, w / 2, h * 0.4, forMe ? 30 : 16, w * (forMe ? 0.6 : 0.35), [18, 38], 560);
}

export function buzz(target) {
  navigator.vibrate?.([220, 80, 220, 80, 320]);
  if (!allowed() || !target?.animate || document.hidden) return;
  const frames = [0, -14, 13, -12, 11, -9, 8, -6, 4, -2, 0].map((x, i) => ({ transform: at(x, i % 2 ? 3 : -3, x / 8) }));
  target.animate(frames, { duration: 750, iterations: 2 });
}

// Estallido de un emoji concreto (tocar un mensaje de solo emojis, o una reacción que llega).
export function popEmoji(emoji, rect, count = 16) {
  if (!effectsAllowed() || document.hidden || !rect) return;
  burst(stage(), [emoji], rect.left + rect.width / 2 - 12, rect.top + rect.height / 2 - 14, count, Math.min(innerWidth, 420) * 0.4, [18, 34]);
}

export function floatEmoji(emoji, rect) {
  if (!effectsAllowed() || document.hidden || !rect) return;
  const node = document.createElement("i");
  node.className = "fiesta-float";
  node.textContent = emoji;
  node.style.cssText = `left:${Math.min(innerWidth - 40, rect.left + rand(10, Math.max(20, rect.width - 40)))}px;top:${rect.bottom - 34}px`;
  document.body.append(node);
  node.animate([{ transform: at(0, 0, 0, 0.4), opacity: 0 }, { transform: at(rand(-18, 18), -70, rand(-14, 14), 1.5), opacity: 1, offset: 0.35 }, { transform: at(rand(-30, 30), -190, rand(-20, 20), 1), opacity: 0 }],
    { duration: 1600, easing: "ease-out" }).finished.finally(() => node.remove());
}

// Versión sin movimiento, para cuando el teléfono reduce las animaciones: el emoji grande aparece y se va.
function playCalm(item) {
  if (document.hidden) return;
  const host = stage(2900), h = innerHeight, size = Math.min(190, innerWidth * 0.46);
  host.classList.add("is-calm");
  const fade = [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }];
  piece(host, item.emoji, innerWidth / 2 - size / 2, h * 0.36 - size / 2, size, fade, 2800);
  const text = item.type === "throw" ? `${item.name} para ${item.to}` : item.type === "five" ? item.names : item.type === "buzz" ? "¡Zumbido!" : item.name;
  piece(host, text, 0, h * 0.36 + size * 0.75, Math.min(34, innerWidth / 13), fade, 2800, 0, "fiesta-caption");
}

// Devuelve cómo se vio: "full", "calm" (el sistema reduce el movimiento) u "off" (apagadas en Ajustes).
// `asked`: lo pidió la propia persona al mandarlo o con «Ver otra vez», así que se ve entero aunque el sistema lo reduzca.
export function playInteraction(item, { myName, shakeTarget, asked = false } = {}) {
  const level = motionLevel();
  if (level === "calm" && !asked) {
    if (item.type === "buzz") navigator.vibrate?.([220, 80, 220, 80, 320]);
    if (item.type === "five") navigator.vibrate?.([0, 420, 120, 60, 40]);
    playCalm(item);
    return level;
  }
  forced = level === "calm";
  try {
    play(item, myName, shakeTarget);
  } finally {
    forced = false;
  }
  return level;
}

function play(item, myName, shakeTarget) {
  if (item.type === "effect") playEffect(item.id);
  else if (item.type === "throw") playThrow(item.id, sameName(item.to, myName));
  else if (item.type === "five") playFive(item.names);
  else if (item.type === "buzz") {
    buzz(shakeTarget);
    if (allowed()) burst(stage(), ["📳", "⚡"], innerWidth / 2 - 14, innerHeight * 0.4, 14, innerWidth * 0.4);
  }
}

// ---------- panel «Diversión» ----------

const button = (fx, value, emoji, label) => `<button type="button" data-chat="${fx}" data-id="${value}"><span aria-hidden="true">${emoji}</span>${esc(label)}</button>`;

export function funPanelHtml(people) {
  return `<div class="fiesta-panel">
    <h3>Efecto para todos</h3>
    <div class="fiesta-grid">${SCREEN_FX.map(([id, name, emoji]) => button("fx-send", id, emoji, name)).join("")}${button("fx-buzz", "", "📳", "Zumbido")}</div>
    <h3>Entre dos</h3>
    <button type="button" class="fiesta-five" data-chat="fx-five"><span aria-hidden="true">🖐️</span><strong>¡Choca esos cinco!</strong><small>Levanta la mano y agiten el móvil a la vez</small></button>
    <h3>Lanzar a alguien</h3>
    ${people.length
      ? `<div class="fiesta-people" role="radiogroup" aria-label="A quién">${people.map((name, i) => `<label><input type="radio" name="fiesta-to" value="${esc(name)}" ${i ? "" : "checked"}><span>${esc(name)}</span></label>`).join("")}</div>
    <div class="fiesta-grid">${THROWS.map(([id, name, emoji]) => button("fx-throw", id, emoji, name)).join("")}</div>`
      : `<p class="hint">Cuando alguien más escriba o esté conectado podrás lanzarle algo.</p>`}
    <h3>Decidir entre todos</h3>
    <div class="fiesta-grid">${button("fx-die", "", "🎲", "Dado")}${button("fx-coin", "", "🪙", "Moneda")}${people.length ? button("fx-roulette", "", "🎡", "¿A quién le toca?") : ""}${button("fx-photo-call", "", "📸", "¡Foto ya!")}</div>
    <h3>Cuenta atrás</h3>
    <input type="text" id="fiesta-label" maxlength="60" placeholder="¿Para qué? (salimos, cena…)" aria-label="Motivo de la cuenta atrás o pregunta de la ruleta">
    <div class="fiesta-times">${[5, 10, 15, 30, 60].map((n) => `<button type="button" data-chat="fx-countdown" data-id="${n}">${n} min</button>`).join("")}</div>
  </div>`;
}
