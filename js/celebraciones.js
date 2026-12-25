// Celebraciones automáticas: la primera foto del día, el primer comentario, la foto 100… Se deducen de los datos que ya hay en cada
// móvil (no se escribe nada en la base de datos), así que todo el grupo ve las mismas. Son una familia: la misma medalla con cinta,
// pero cada una con su color, su emoji y su animación. Cada móvil enseña cada celebración una sola vez.
import { state, read, persist } from "./state.js";
import { settings } from "./settings.js";
import { getName } from "./store.js";
import { esc } from "./util.js";
import { localStamp } from "./viaje-auto.js";
import { effectsAllowed } from "./chat-effects.js";
import { reactionsOf, reactionsReady, onReaction } from "./reacciones.js";
import { stage, piece, at, rand, burst, rain, rise } from "./chat-fiesta.js";
import { chatMessages, onChatMessage } from "./chat.js";
import { tripDays } from "./trip.js";
import { keyPoints } from "./hitos.js";

const KEY = "viaje.celebraciones";
const PHOTO_MARKS = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000];
const TALK_MARKS = [10, 25, 50, 100, 200, 500];
const PLACE_MARKS = [5, 10, 20, 30, 50];

// tipo: [emoji, título, color, color de la cinta, animación]
export const TYPES = {
  dia: ["🌅", "", "#ff9a5a", "#ffd36b", "avion"],
  llegada: ["🛬", "", "#2f9e6e", "#c8f2dc", "aterrizaje"],
  partida: ["🛫", "", "#6d7ff0", "#d9deff", "despegue"],
  fiesta: ["🎉", "", "#e0a11b", "#ffedb3", "guirnalda"],
  foto: ["📸", "¡Primera foto del día!", "#4aa8ff", "#a9e1ff", "flash"],
  mensaje: ["☀️", "¡Buen día, grupo!", "#ffb52e", "#fff0a3", "sol"],
  comentario: ["💬", "¡Primer comentario del día!", "#14b8a6", "#a7f3e4", "globitos"],
  corazon: ["❤️", "¡Empezaron los corazones!", "#ff4d7d", "#ffc2d1", "anillo"],
  gasto: ["💸", "¡Primer gasto del día!", "#22a565", "#c4f2cf", "monedas"],
  audio: ["🎙️", "¡Primera nota de voz del día!", "#8b5cf6", "#ddd0ff", "notas"],
  todos: ["🤝", "¡Hoy hay foto de todos!", "#f0568f", "#ffd0e3", "canones"],
  estreno: ["🐣", "¡Se estrenó con las fotos!", "#f7b500", "#ffeeb0", "suelta"],
  estrella: ["🌟", "¡Foto estrella!", "#e8a200", "#fff1b8", "iman"],
  fotos: ["🎞️", "", "#3b82f6", "#cfe0ff", "cinta"],
  charla: ["🗯️", "", "#0ea5b7", "#bdeef5", "letras"],
  lugares: ["📍", "", "#ef4444", "#ffd0cc", "chinchetas"],
  cinco: ["⭐", "¡Cinco estrellas!", "#f59e0b", "#ffe8b0", "podio"],
};
const DAILY = new Set(["dia", "llegada", "partida", "fiesta", "foto", "mensaje", "comentario", "corazon", "gasto", "audio", "todos"]);

const mark = (marks, n) => marks.findLast((m) => n >= m);
const names = (list) => new Set(list.map((x) => x.created_by_name?.trim().toLowerCase()).filter(Boolean));

// Lo que hay para celebrar con estos datos. Pura: los mismos datos dan lo mismo en todos los móviles.
export function detect({ photos = [], comments = [], expenses = [], audios = [], activities = [], messages = null, loves = null, days = [], people = [] }, today) {
  const found = [], add = (type, key, line, title) => found.push({ type, key: `${type}:${key}`, line, title: title || TYPES[type][1] });
  const ofToday = (list) => list.filter((x) => x.created_at && localStamp(x.created_at).startsWith(today)).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  const by = (x) => x?.created_by_name || "alguien del grupo";
  const n = days.indexOf(today) + 1;
  if (n) add("dia", today, n === 1 ? "¡Empieza la aventura!" : n === days.length ? "El último: ¡a exprimirlo!" : n === Math.ceil(days.length / 2) ? "Estamos justo a la mitad" : `Quedan ${days.length - n} por delante`, `¡Día ${n} de ${days.length}!`);
  for (const p of keyPoints(activities)) if (p.day === today) p.dir === "star" ? add("fiesta", p.id, p.route || "¡A festejar en grupo!", `${p.emoji} ¡${p.title}!`) : add(p.dir === "in" ? "llegada" : "partida", p.id, p.route || (p.dir === "in" ? "¡A recibir como se merece!" : "¡Buen viaje y hasta la próxima!"), `¡${p.title}!`);
  if (messages?.length) {
    // «Primero del día» solo si se ve también algo de antes (o casi no hay chat): si no, podría faltar por cargar uno anterior.
    const talk = messages.filter((m) => m.created_at && m.kind !== "sistema" && !m._queued), first = ofToday(talk)[0];
    if (first && (talk.length < 30 || talk.some((m) => localStamp(m.created_at).slice(0, 10) < today))) add("mensaje", today, `${first.name || "Alguien"} abrió la charla de hoy`);
  }
  const photo = ofToday(photos)[0];
  if (photo) add("foto", today, `La sacó ${by(photo)}`);
  const comment = ofToday(comments)[0];
  if (comment) add("comentario", today, `Lo dejó ${by(comment)}`);
  const expense = ofToday(expenses)[0];
  if (expense) add("gasto", today, `${expense.title || "Un gasto"}${expense.paid_by ? `, invitó ${expense.paid_by}` : ""}`);
  const audio = ofToday(audios)[0];
  if (audio) add("audio", today, `De ${by(audio)}: ¡a escuchar!`);
  const authors = names(ofToday(photos)), crew = names(photos);
  if (crew.size > 1 && [...crew].every((name) => authors.has(name))) add("todos", today, "Cada uno subió al menos una");
  for (const name of crew) add("estreno", name, photos.find((p) => p.created_by_name?.trim().toLowerCase() === name).created_by_name);
  const shots = mark(PHOTO_MARKS, photos.length), talk = mark(TALK_MARKS, comments.length), spots = mark(PLACE_MARKS, activities.filter((a) => a.lat != null).length);
  if (shots) add("fotos", shots, "El álbum va tomando color", `¡${shots} fotos del viaje!`);
  if (talk) add("charla", talk, "Este grupo no se calla nada", `¡${talk} comentarios!`);
  if (spots) add("lugares", spots, "El mapa se llena de chinchetas", `¡${spots} lugares en el mapa!`);
  if (loves) {
    const need = Math.max(3, Math.min(5, people.length || crew.size));
    for (const p of photos) if (loves(p.id) >= need) add("estrella", p.id, `${loves(p.id)} reacciones para la de ${by(p)}`);
  }
  for (const a of activities) if (Number(a.rating) === 5) add("cinco", a.id, a.title);
  return found;
}

// ---------- qué falta por enseñar ----------

// De los avances que no son de hoy (la foto 50, los estrenos…) la primera vez solo se toma nota: no se celebra lo viejo.
export function pending(found, memory) {
  const seen = new Set(memory.seen), known = new Set(memory.known), show = [];
  for (const item of found) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    if (DAILY.has(item.type) || known.has(item.type)) show.push(item);
  }
  return { show, seen: [...seen] };
}

const queue = [];
let busy = false, started = false, timer = null;

export function checkCelebrations() {
  if (!started) {
    started = true;
    onChatMessage(() => later());
    onReaction((row) => {
      later();
      if (row.emoji === "❤️") enqueue([{ type: "corazon", key: `corazon:${localStamp(Date.now()).slice(0, 10)}`, title: TYPES.corazon[1], line: `De ${row.name || "alguien"}` }], []);
    });
    document.addEventListener("visibilitychange", next);
  }
  later();
}
const later = () => {
  clearTimeout(timer);
  timer = setTimeout(run, 900); // junta los cambios que llegan seguidos
};

function run() {
  if (settings.celebrations === false || state.member === false) return;
  const messages = chatMessages(), ready = reactionsReady();
  const loves = ready ? (id) => reactionsOf("photo", id).reduce((n, r) => n + r.count, 0) : null;
  const found = detect({ ...state, messages, loves, days: tripDays(), people: state.people }, localStamp(Date.now()).slice(0, 10));
  enqueue(found, ["estreno", "fotos", "charla", "lugares", "cinco", ...(ready ? ["estrella"] : [])]);
}

function enqueue(found, known) {
  if (settings.celebrations === false) return;
  const saved = read(KEY, {}), memory = { seen: saved.seen ?? [], known: saved.known ?? [] };
  const { show, seen } = pending(found, memory);
  persist(KEY, { seen: seen.slice(-400), known: [...new Set([...memory.known, ...known])] });
  queue.push(...show.slice(0, 3)); // si se juntan muchas, bastan tres
  next();
}

function next() {
  if (busy || !queue.length || document.hidden) return;
  // Nunca encima de un diálogo, de la cámara o de una partida: se espera.
  if (document.querySelector("dialog[open], .camara, .fiesta-fx") || document.body.dataset.view === "games" || document.body.classList.contains("typing")) return void setTimeout(next, 2500);
  busy = true;
  celebrate(queue.shift());
  setTimeout(() => {
    busy = false;
    next();
  }, 4600);
}

// ---------- la medalla y sus animaciones ----------

export function celebrate({ type, title, line }) {
  const [emoji, name, color, ribbon, motif] = TYPES[type];
  document.querySelector(".celebra")?.remove();
  const moves = effectsAllowed();
  if (moves) MOTIFS[motif](stage(4200), innerWidth, innerHeight);
  const badge = document.createElement("div");
  badge.className = "celebra";
  badge.dataset.type = type;
  badge.setAttribute("role", "status");
  badge.style.cssText = `--c:${color};--r:${ribbon}`;
  const mine = getName();
  badge.innerHTML = `<span class="celebra-medal" aria-hidden="true">${emoji}</span><strong>${esc(title || name)}</strong><span class="celebra-line">${esc(line || "")}${mine && line?.endsWith(` ${mine}`) ? " (¡tú!)" : ""}</span>`;
  const close = () => badge.remove();
  badge.addEventListener("click", close);
  document.body.append(badge);
  if (moves) {
    badge.animate([{ transform: "translate(-50%,-40px) scale(.4) rotate(-8deg)", opacity: 0 }, { transform: "translate(-50%,0) scale(1.08) rotate(3deg)", opacity: 1, offset: 0.6 }, { transform: "translate(-50%,0) scale(1) rotate(0)", opacity: 1 }], { duration: 620, easing: "cubic-bezier(.3,1.3,.5,1)" });
    setTimeout(() => badge.isConnected && badge.animate([{ opacity: 1 }, { transform: "translate(-50%,-30px) scale(.9)", opacity: 0 }], { duration: 300, fill: "forwards" }), 3900);
  }
  navigator.vibrate?.([30, 50, 30]);
  setTimeout(close, 4200);
}

const pop = (host, emoji, x, y, size, delay, hold = 1500) =>
  piece(host, emoji, x, y, size, [{ transform: at(0, 12, -20, 0), opacity: 0 }, { transform: at(0, 0, 8, 1.25), opacity: 1, offset: 0.2 }, { transform: at(0, 0, 0, 1), opacity: 1, offset: 0.75 }, { transform: at(0, -20, 0, 0.6), opacity: 0 }], hold, delay);
// Cae y rebota.
const drop = (host, emoji, x, floor, size, delay) =>
  piece(host, emoji, x, -60, size, [{ transform: at(0, 0), opacity: 1 }, { transform: at(0, floor), opacity: 1, offset: 0.4 }, { transform: at(6, floor - 70, 20), opacity: 1, offset: 0.55 }, { transform: at(10, floor, 0), opacity: 1, offset: 0.7 }, { transform: at(10, floor), opacity: 1, offset: 0.85 }, { transform: at(10, floor + 20), opacity: 0 }], 2600, delay);

const MOTIFS = {
  flash(host, w, h) {
    const light = piece(host, "", 0, 0, 0, [{ opacity: 0 }, { opacity: 0.85, offset: 0.08 }, { opacity: 0, offset: 0.35 }, { opacity: 0.5, offset: 0.42 }, { opacity: 0 }], 1100, 0, "fiesta-flash");
    light.style.cssText = "inset:0";
    for (let i = 0; i < 9; i++) pop(host, ["📸", "✨", "🖼️"][i % 3], rand(10, w - 60), rand(h * 0.32, h * 0.85), rand(28, 52), 250 + i * 170);
  },
  sol(host, w, h) {
    piece(host, "☀️", w / 2 - 75, h, 150, [{ transform: at(0, 0, 0, 0.6), opacity: 0 }, { transform: at(0, -h * 0.42, 120), opacity: 1, offset: 0.55 }, { transform: at(0, -h * 0.45, 200, 1.05), opacity: 1, offset: 0.85 }, { transform: at(0, -h * 0.5, 240), opacity: 0 }], 3600);
    for (let i = 0; i < 7; i++) piece(host, ["🐦", "🕊️"][i % 2], -40, rand(h * 0.2, h * 0.6), rand(22, 34), [{ transform: at(0, 0), opacity: 1 }, { transform: at(w * 0.5, -40, 8), opacity: 1 }, { transform: at(w + 80, rand(-60, 30)), opacity: 1 }], 2600, 300 + i * 160);
  },
  globitos(host, w, h) {
    for (let i = 0; i < 16; i++) pop(host, ["💬", "💭", "🗨️", "😂", "😮", "🥰"][i % 6], rand(6, w - 56), rand(h * 0.3, h * 0.88), rand(28, 50), i * 130, 1300);
  },
  anillo(host, w, h) {
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14, d = Math.min(w, h) * (0.3 + ring * 0.18);
      piece(host, ["❤️", "💗", "💖"][ring], w / 2 - 14, h * 0.55, 28, [{ transform: at(0, 0, 0, 0), opacity: 0 }, { transform: at(Math.cos(a) * d, Math.sin(a) * d, 0, 1.1), opacity: 1, offset: 0.4 }, { transform: at(Math.cos(a + 0.9) * d, Math.sin(a + 0.9) * d), opacity: 1, offset: 0.8 }, { transform: at(0, 0, 0, 0.2), opacity: 0 }], 2600, ring * 260);
    }
  },
  monedas(host, w, h) {
    for (let i = 0; i < 26; i++) drop(host, ["💰", "💵"][i % 2], rand(4, w - 40), h - rand(0, 120), rand(24, 38), i * 55);
  },
  notas(host, w, h) {
    for (let i = 0; i < 20; i++) {
      const y = h * 0.6 + rand(-90, 90), up = rand(40, 90);
      piece(host, ["🎵", "🎶", "🎤", "🎼"][i % 4], -40, y, rand(24, 40), Array.from({ length: 7 }, (_, k) => ({ transform: at(((w + 90) * k) / 6, k % 2 ? -up : up, k % 2 ? 14 : -14), opacity: 1 })), 2800, i * 70);
    }
  },
  canones(host, w, h) {
    for (const side of [0, 1]) for (let i = 0; i < 26; i++) {
      const reach = rand(0.2, 0.95) * w * (side ? -1 : 1), top = rand(0.4, 0.85) * h;
      piece(host, ["🎉", "🟡", "🔵", "🟣", "🟢", "🎊"][i % 6], side ? w - 20 : 0, h - 20, rand(12, 28), [{ transform: at(0, 0, 0, 0.5), opacity: 1 }, { transform: at(reach * 0.7, -top, 200), opacity: 1, offset: 0.4 }, { transform: at(reach, 40, 500), opacity: 0.9 }], rand(2000, 3000), side * 180 + i * 14);
    }
  },
  suelta(host) {
    rise(host, ["🎈", "🎈", "🐥", "🎀"], 20, [38, 64]);
  },
  iman(host, w, h) {
    for (let i = 0; i < 34; i++) {
      const a = rand(0, Math.PI * 2), d = Math.max(w, h) * 0.7;
      piece(host, ["⭐", "🌟", "✨"][i % 3], w / 2 - 14, h * 0.5, rand(18, 36), [{ transform: at(Math.cos(a) * d, Math.sin(a) * d, 0, 1), opacity: 0 }, { transform: at(Math.cos(a + 1.6) * d * 0.35, Math.sin(a + 1.6) * d * 0.35, 200), opacity: 1, offset: 0.7 }, { transform: at(0, 0, 400, 0.1), opacity: 0 }], 1700, i * 26);
    }
    burst(host, ["🌟", "✨"], w / 2, h * 0.5, 22, w * 0.55, [18, 36], 2100);
  },
  cinta(host, w, h) {
    for (const [row, dir] of [[0.42, 1], [0.66, -1]]) for (let i = 0; i < 9; i++)
      piece(host, ["🎞️", "📷", "🖼️"][i % 3], dir > 0 ? -60 : w, h * row, 46, [{ transform: at(0, 0, -4), opacity: 1 }, { transform: at(dir * (w + 130), 0, 4), opacity: 1 }], 2300, i * 170);
    rain(host, ["🟦", "🟨", "🟪"], 26, [8, 14]);
  },
  letras(host, w, h) {
    [..."¡BLABLABLA!"].forEach((c, i, all) => piece(host, c, (w / (all.length + 1)) * (i + 0.7), h * 0.55, Math.min(54, w / 9), [{ transform: at(0, h * 0.5, rand(-60, 60)), opacity: 0 }, { transform: at(0, -30, 8), opacity: 1, offset: 0.35 }, { transform: at(0, 0, -6), opacity: 1, offset: 0.5 }, { transform: at(0, -14, 5), opacity: 1, offset: 0.8 }, { transform: at(0, -h * 0.5, 40), opacity: 0 }], 2900, i * 80, "celebra-letter"));
  },
  chinchetas(host, w, h) {
    for (let i = 0; i < 18; i++) drop(host, ["📍", "📌", "🚩"][i % 3], rand(8, w - 44), h * rand(0.45, 0.92), rand(30, 48), i * 90);
  },
  podio(host, w, h) {
    for (let i = 0; i < 5; i++) pop(host, "⭐", w / 2 - 165 * Math.min(1, w / 380) + i * 68 * Math.min(1, w / 380), h * 0.52 - (i === 2 ? 34 : i % 2 ? 18 : 0), 56, i * 260, 2900 - i * 150);
    burst(host, ["✨", "🌟"], w / 2, h * 0.5, 20, w * 0.5, [16, 30], 1500);
  },
  aterrizaje(host, w, h) {
    piece(host, "🛬", -100, h * 0.2, 84, [{ transform: at(0, 0, 6), opacity: 1 }, { transform: at(w * 0.5, h * 0.42, 2), opacity: 1, offset: 0.5 }, { transform: at(w * 0.62, h * 0.4, 0), opacity: 1, offset: 0.62 }, { transform: at(w + 200, h * 0.42, 0), opacity: 1 }], 3000);
    for (let i = 0; i < 14; i++) pop(host, ["👋", "🤗", "💐", "🎈"][i % 4], rand(8, w - 60), h * rand(0.66, 0.9), rand(32, 52), 700 + i * 110, 1800);
  },
  despegue(host, w, h) {
    piece(host, "🛫", -100, h * 0.78, 84, [{ transform: at(0, 0, 0), opacity: 1 }, { transform: at(w * 0.45, -8, -4), opacity: 1, offset: 0.45 }, { transform: at(w + 200, -h * 0.75, -14), opacity: 1 }], 3000);
    for (let i = 0; i < 16; i++) piece(host, ["👋", "💌", "🥹", "💙"][i % 4], rand(8, w - 50), h * 0.86, rand(28, 46), [{ transform: at(0, 40, -16), opacity: 0 }, { transform: at(0, 0, 16), opacity: 1, offset: 0.25 }, { transform: at(0, -20, -16), opacity: 1, offset: 0.5 }, { transform: at(0, -40, 16), opacity: 1, offset: 0.75 }, { transform: at(0, -h * 0.3, 0), opacity: 0 }], 2600, 200 + i * 80);
  },
  guirnalda(host, w, h) {
    for (const row of [0, 1]) for (let i = 0; i < 11; i++) piece(host, ["🔴", "🟡", "🟢", "🔵"][(i + row) % 4], (w / 10.5) * i, h * (0.3 + row * 0.42) + Math.sin((i / 10) * Math.PI) * 60, 24, [{ transform: at(0, -90, 0, 0.4), opacity: 0 }, { transform: at(0, 0, 0, 1.2), opacity: 1, offset: 0.2 }, { transform: at(0, 0, 0, 0.85), opacity: 0.55, offset: 0.45 }, { transform: at(0, 0, 0, 1.2), opacity: 1, offset: 0.7 }, { transform: at(0, 0, 0, 0.9), opacity: 0 }], 3200, i * 60 + row * 200);
    burst(host, ["🎉", "🥳", "✨"], w / 2, h * 0.55, 24, w * 0.5, [22, 40], 2200);
  },
  avion(host, w, h) {
    piece(host, "✈️", -90, h * 0.75, 76, [{ transform: at(0, 0, -8), opacity: 1 }, { transform: at(w * 0.45, -h * 0.2, 0), opacity: 1, offset: 0.45 }, { transform: at(w + 180, -h * 0.5, -18), opacity: 1 }], 2800);
    for (let i = 0; i < 12; i++) piece(host, "☁️", (w / 11) * i - 20, h * (0.76 - i * 0.045), rand(26, 40), [{ transform: at(0, 0, 0, 0), opacity: 0 }, { transform: at(0, 0), opacity: 1, offset: 0.25 }, { transform: at(-20, 16, 0, 1.4), opacity: 0 }], 1800, 250 + i * 170);
  },
};
