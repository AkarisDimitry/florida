// Interacciones del grupo: efectos a pantalla completa, zumbido, lanzar cosas a alguien, dado, moneda, ruleta, cuenta atrás,
// «¡Foto ya!» y foto sorpresa. Todo va al chat general como un mensaje normal cuya primera línea dice qué es: no hace falta tocar
// la base de datos y un móvil sin actualizar lo lee como texto.
import { esc } from "./util.js";
import { icon } from "./icons.js";
import { effectsAllowed } from "./chat-effects.js";

export const SCREEN_FX = [
  ["fuegos", "Fuegos artificiales", "🎆"], ["confeti", "Confeti", "🎉"], ["corazones", "Corazones", "💖"], ["globos", "Globos", "🎈"],
  ["nieve", "Nieve", "❄️"], ["disco", "Discoteca", "🪩"], ["avion", "¡Despegamos!", "✈️"], ["playa", "A la playa", "🏖️"],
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
  if ((m = /^🎲 Dado: ([1-6])$/u.exec(first))) return { type: "die", value: Number(m[1]), note };
  if ((m = /^🪙 Moneda: (cara|cruz)$/u.exec(first))) return { type: "coin", value: m[1], note };
  if ((m = /^🎡 Ruleta: (.+?) \(entre (.+)\)$/u.exec(first))) return { type: "roulette", winner: m[1], names: m[2], note };
  if ((m = /^⏳ Cuenta atrás de (\d{1,3}) min(?:: (.+))?$/u.exec(first))) return { type: "countdown", minutes: Number(m[1]), label: m[2] ?? "", note };
  if ((m = /^📸 ¡Foto ya! (.+)$/u.exec(first))) return { type: "photo-call", challenge: m[1], note };
  if (first === SURPRISE) return { type: "surprise", note };
  return null;
}

// Las que se ven solas en pantalla al llegar.
export const plays = (item) => Boolean(item) && ["effect", "throw", "buzz"].includes(item.type);

const sameName = (a, b) => Boolean(a && b) && a.trim().toLowerCase() === b.trim().toLowerCase();
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

export function cardHtml(item, m, myName) {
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

const rand = (a, b) => a + Math.random() * (b - a);
let layer = null;
let clear = null;

export function stopScreen() {
  clearTimeout(clear);
  layer?.remove();
  layer = null;
}

function stage() {
  stopScreen();
  layer = document.createElement("div");
  layer.className = "fiesta-fx";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  clear = setTimeout(stopScreen, 3400);
  return layer;
}

// El navegador solo anima transform y opacity: sin bucle propio y sin gasto cuando termina.
function piece(host, content, x, y, size, frames, duration, delay = 0, cls = "") {
  const node = document.createElement("i");
  node.textContent = content;
  if (cls) node.className = cls;
  node.style.cssText = `left:${x}px;top:${y}px;font-size:${size}px`;
  host.append(node);
  node.animate(frames, { duration, delay, fill: "both", easing: "cubic-bezier(.3,.6,.4,1)" });
  return node;
}
const at = (x, y, turn = 0, scale = 1) => `translate3d(${x}px,${y}px,0) rotate(${turn}deg) scale(${scale})`;

function rain(host, emojis, count, size = [20, 38]) {
  const w = innerWidth, h = innerHeight;
  for (let i = 0; i < count; i++) {
    const drift = rand(-60, 60);
    piece(host, emojis[i % emojis.length], rand(0, w - 20), -50, rand(...size),
      [{ transform: at(0, 0), opacity: 1 }, { transform: at(drift, h * 0.6, drift * 3), opacity: 1, offset: 0.6 }, { transform: at(-drift, h + 80, drift * 6), opacity: 0 }],
      rand(1700, 2700), rand(0, 600));
  }
}

function rise(host, emojis, count, size = [26, 48]) {
  const w = innerWidth, h = innerHeight;
  for (let i = 0; i < count; i++) {
    const drift = rand(-50, 50);
    piece(host, emojis[i % emojis.length], rand(0, w - 30), h, rand(...size),
      [{ transform: at(0, 0, 0, 0.5), opacity: 0 }, { transform: at(drift, -h * 0.5, drift / 3), opacity: 1, offset: 0.45 }, { transform: at(-drift, -h - 80, -drift / 2), opacity: 0 }],
      rand(1900, 2800), rand(0, 500));
  }
}

function burst(host, emojis, x, y, count, reach, size = [16, 30], delay = 0) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + rand(-0.2, 0.2), d = reach * rand(0.55, 1);
    piece(host, emojis[i % emojis.length], x, y, rand(...size),
      [{ transform: at(0, 0, 0, 0.2), opacity: 0 }, { transform: at(Math.cos(angle) * d * 0.7, Math.sin(angle) * d * 0.7), opacity: 1, offset: 0.25 }, { transform: at(Math.cos(angle) * d, Math.sin(angle) * d + 90, rand(-200, 200), 0.6), opacity: 0 }],
      rand(1000, 1600), delay);
  }
}

export function playEffect(id) {
  if (!effectsAllowed() || document.hidden) return;
  const host = stage(), w = innerWidth, h = innerHeight;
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
  }
}

export function playThrow(id, forMe) {
  const t = THROWS.find((f) => f[0] === id);
  if (!t || !effectsAllowed() || document.hidden) return;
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
  if (!effectsAllowed() || !target?.animate || document.hidden) return;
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

export function playInteraction(item, { myName, shakeTarget } = {}) {
  if (item.type === "effect") playEffect(item.id);
  else if (item.type === "throw") playThrow(item.id, sameName(item.to, myName));
  else if (item.type === "buzz") {
    buzz(shakeTarget);
    if (effectsAllowed()) burst(stage(), ["📳", "⚡"], innerWidth / 2 - 14, innerHeight * 0.4, 14, innerWidth * 0.4);
  }
}

// ---------- panel «Diversión» ----------

const button = (fx, value, emoji, label) => `<button type="button" data-chat="${fx}" data-id="${value}"><span aria-hidden="true">${emoji}</span>${esc(label)}</button>`;

export function funPanelHtml(people) {
  return `<div class="fiesta-panel">
    <h3>Efecto para todos</h3>
    <div class="fiesta-grid">${SCREEN_FX.map(([id, name, emoji]) => button("fx-send", id, emoji, name)).join("")}${button("fx-buzz", "", "📳", "Zumbido")}</div>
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
