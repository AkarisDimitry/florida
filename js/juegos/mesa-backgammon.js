// Backgammon (sin cubo de doblaje). Puntas 0..23: la punta i es la i+1 para el lado 0 (blancas), que avanza hacia el 0 y
// saca fichas por debajo; el lado 1 (negras) avanza hacia el 23. pts[i] > 0: fichas del lado 0; < 0: del lado 1.
// Una jugada es el turno completo, { s: [[desde, hasta, dado], ...] }, con "bar" y "off" para la barra y la salida.
// Reglas: hay que usar tantos dados como se pueda (dobles = cuatro movimientos) y, si solo se puede usar uno, el mayor.
// Con fichas en la barra, primero hay que entrarlas. Solo se sacan fichas con todas en casa; con un dado mayor que la
// distancia, solo desde la punta más alejada. Gana quien saca sus 15 fichas: gammon (2) si el rival no sacó ninguna,
// backgammon (3) si además tiene alguna en la barra o en la casa del ganador.
// Los dados salen de una semilla y del número de turno: los dos navegadores de una partida en línea ven la misma tirada.
import { seeded } from "./mesa-ia.js";

const dir = (side) => (side === 0 ? -1 : 1);
const mine = (v, side) => (side === 0 ? v > 0 : v < 0);
const theirs = (v, side) => (side === 0 ? v < 0 : v > 0);
const unit = (side) => (side === 0 ? 1 : -1);
const inHome = (i, side) => (side === 0 ? i <= 5 : i >= 18);

function rollFor(seed, n) {
  const rng = seeded((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0);
  return [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
}

// `opening`: tirada inicial ya decidida (en línea la tira la base de datos); si falta, se tira con la semilla.
export function initial({ seed = Math.floor(Math.random() * 2147483646) + 1, opening = null } = {}) {
  const pts = Array(24).fill(0);
  pts[23] = 2; pts[12] = 5; pts[7] = 3; pts[5] = 5;
  pts[0] = -2; pts[11] = -5; pts[16] = -3; pts[18] = -5;
  // Tirada inicial: cada uno tira un dado; empieza quien saca más y juega esos dos dados. Los empates se repiten.
  let [a, b] = opening && opening[0] !== opening[1] ? opening : [0, 0];
  const rng = seeded(seed >>> 0);
  while (a === b) { a = 1 + Math.floor(rng() * 6); b = 1 + Math.floor(rng() * 6); }
  return { pts, bar: [0, 0], off: [0, 0], turn: a > b ? 0 : 1, dice: [a, b], n: 0, seed, opening: [a, b] };
}

const allHome = (pos, side) => pos.bar[side] === 0 && pos.pts.every((v, i) => !mine(v, side) || inHome(i, side));

// Un movimiento de una ficha con un dado, o null si no es posible.
function step(pos, side, from, die) {
  if (pos.bar[side] > 0 && from !== "bar") return null;
  let to;
  if (from === "bar") {
    if (pos.bar[side] === 0) return null;
    to = side === 0 ? 24 - die : die - 1;
  } else {
    if (!mine(pos.pts[from], side)) return null;
    to = from + dir(side) * die;
    if (to < 0 || to > 23) {
      if (!allHome(pos, side)) return null;
      const exact = side === 0 ? to === -1 : to === 24;
      if (!exact) {
        // Dado mayor que la distancia: solo si no hay fichas propias más lejos de la salida.
        const farther = pos.pts.some((v, i) => mine(v, side) && (side === 0 ? i > from : i < from));
        if (farther) return null;
      }
      return [from, "off", die];
    }
  }
  const v = pos.pts[to];
  if (theirs(v, side) && Math.abs(v) >= 2) return null;
  return [from, to, die];
}

function applyStep(pos, side, [from, to]) {
  const pts = pos.pts.slice(), bar = pos.bar.slice(), off = pos.off.slice();
  if (from === "bar") bar[side]--; else pts[from] -= unit(side);
  if (to === "off") off[side]++;
  else {
    if (theirs(pts[to], side)) { pts[to] = 0; bar[1 - side]++; } // golpe: la ficha suelta rival va a la barra
    pts[to] += unit(side);
  }
  return { ...pos, pts, bar, off };
}

function sequences(pos) {
  const side = pos.turn;
  const [a, b] = pos.dice;
  const dice = a === b ? [a, a, a, a] : [a, b];
  const found = [];
  const walk = (p, left, seq) => {
    let moved = false;
    for (const die of [...new Set(left)]) {
      const sources = p.bar[side] > 0 ? ["bar"] : p.pts.map((v, i) => (mine(v, side) ? i : -1)).filter((i) => i >= 0);
      for (const from of sources) {
        const st = step(p, side, from, die);
        if (!st) continue;
        moved = true;
        const rest = left.slice();
        rest.splice(rest.indexOf(die), 1);
        walk(applyStep(p, side, st), rest, [...seq, st]);
      }
    }
    if (!moved) found.push(seq);
  };
  walk(pos, dice, []);
  const most = Math.max(...found.map((s) => s.length));
  let best = found.filter((s) => s.length === most);
  if (most === 1 && a !== b) {
    const high = Math.max(a, b);
    if (best.some((s) => s[0][2] === high)) best = best.filter((s) => s[0][2] === high);
  }
  const seen = new Set();
  return best.filter((s) => { const k = JSON.stringify(s); if (seen.has(k)) return false; seen.add(k); return true; });
}

function legal(pos) {
  if (winnerOf(pos) !== null) return [];
  return sequences(pos).map((s) => ({ s }));
}

function play(pos, m) {
  let p = pos;
  for (const st of m.s) p = applyStep(p, pos.turn, st);
  const n = pos.n + 1;
  return { ...p, turn: 1 - pos.turn, n, dice: rollFor(pos.seed, n), last: { side: pos.turn, s: m.s } };
}

const winnerOf = (pos) => (pos.off[0] === 15 ? 0 : pos.off[1] === 15 ? 1 : null);

function result(pos) {
  const w = winnerOf(pos);
  if (w === null) return null;
  const loser = 1 - w;
  let points = 1;
  if (pos.off[loser] === 0) {
    points = 2;
    if (pos.bar[loser] > 0 || pos.pts.some((v, i) => mine(v, loser) && inHome(i, w))) points = 3;
  }
  return { winner: w, points, reason: points === 3 ? "Backgammon (vale 3)" : points === 2 ? "Gammon (vale 2)" : "Partida simple" };
}

// ---------- máquina ----------
export function pips(pos, side) {
  let total = pos.bar[side] * 25;
  pos.pts.forEach((v, i) => { if (mine(v, side)) total += Math.abs(v) * (side === 0 ? i + 1 : 24 - i); });
  return total;
}

// Valor de una posición para `side` (más es mejor). Heurística clásica: carrera, fichas sueltas expuestas, puntas hechas,
// bloqueos seguidos y rivales en la barra.
function value(pos, side) {
  const other = 1 - side;
  if (pos.off[side] === 15) return 1e5;
  let score = (pips(pos, other) - pips(pos, side)) * 1.0 + pos.off[side] * 2;
  // ¿Sigue habiendo contacto? Si no, solo cuenta la carrera.
  const myBack = side === 0 ? Math.max(...pos.pts.map((v, i) => (mine(v, side) ? i : -1)), pos.bar[side] ? 24 : -1)
    : Math.min(...pos.pts.map((v, i) => (mine(v, side) ? i : 24)), pos.bar[side] ? -1 : 24);
  const theirBack = other === 0 ? Math.max(...pos.pts.map((v, i) => (mine(v, other) ? i : -1)), pos.bar[other] ? 24 : -1)
    : Math.min(...pos.pts.map((v, i) => (mine(v, other) ? i : 24)), pos.bar[other] ? -1 : 24);
  const contact = side === 0 ? myBack > theirBack : myBack < theirBack;
  if (!contact) return score * 2;
  let run = 0;
  for (let k = 0; k < 24; k++) {
    const i = side === 0 ? 23 - k : k; // de atrás hacia delante en la dirección de `side`
    const v = pos.pts[i];
    if (mine(v, side) && Math.abs(v) >= 2) {
      run++;
      score += 6 + (inHome(i, side) ? 4 : 0) + run * 3;
    } else run = 0;
    if (mine(v, side) && Math.abs(v) === 1) {
      // Disparos directos (a 1-6 puntas) e indirectos (7-12) de fichas rivales que vienen por detrás.
      let direct = 0, indirect = 0;
      for (let d = 1; d <= 12; d++) {
        const j = i - dir(other) * d; // donde estaría una ficha rival que llega a i con d
        const hasShooter = (j >= 0 && j <= 23 && mine(pos.pts[j], other)) || (pos.bar[other] && (other === 0 ? 24 - d : d - 1) === i);
        if (hasShooter) { if (d <= 6) direct++; else indirect++; }
      }
      const progress = side === 0 ? 24 - i : i + 1; // cuánto se perdería si la golpean
      score -= (direct ? 10 + direct * 2 : 0) * (0.5 + progress / 24) + (indirect ? 3 : 0);
    }
  }
  score += pos.bar[other] * 14;
  return score;
}

function ai(pos, level, rng = Math.random) {
  const moves = legal(pos);
  if (moves.length <= 1) return moves[0] ?? null;
  const side = pos.turn;
  const seen = new Map();
  for (const m of moves) {
    let p = pos;
    for (const st of m.s) p = applyStep(p, side, st);
    const k = `${p.pts.join(",")}|${p.bar}|${p.off}`;
    if (!seen.has(k)) seen.set(k, { m, v: value(p, side) - value(p, 1 - side) * 0.35 });
  }
  const noise = [40, 8, 0][level] ?? 0;
  const ranked = [...seen.values()].map(({ m, v }) => ({ m, v: v + (rng() - 0.5) * noise })).sort((a, b) => b.v - a.v);
  return ranked[0].m;
}

// ---------- vista ----------
const PIP_FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

function preview(pos, hops) {
  let p = pos;
  for (const h of hops) p = applyStep(p, pos.turn, h);
  return p;
}

function fittingSeqs(moves, hops) {
  return moves.filter((m) => hops.every((h, i) => m.s[i] && m.s[i][0] === h[0] && m.s[i][1] === h[1]));
}

function view(pos, ui, { legal: moves, interactive, flip, sides }) {
  const hops = ui.hops || [];
  const p = preview(pos, hops);
  const fit = interactive ? fittingSeqs(moves, hops) : [];
  const full = fit.length > 0 && fit[0].s.length === hops.length;
  const nextHops = full ? [] : fit.map((m) => m.s[hops.length]).filter(Boolean);
  const sources = new Set(nextHops.map((h) => String(h[0])));
  const targets = new Set(nextHops.filter((h) => String(h[0]) === String(ui.from)).map((h) => String(h[1])));
  const side = pos.turn;

  const checkers = (count, owner, max = 5) => {
    const n = Math.abs(count);
    if (!n) return "";
    const cls = owner === 0 ? "is-white" : "is-black";
    const shown = Math.min(n, max);
    return Array.from({ length: shown }, (_, k) =>
      `<span class="mesa-disc ${cls}">${k === shown - 1 && n > max ? `<b>${n}</b>` : ""}</span>`).join("");
  };
  const point = (i, top) => {
    const v = p.pts[i];
    const owner = v > 0 ? 0 : 1;
    const id = String(i);
    const cls = ["bg-point", top ? "is-top" : "is-bottom", i % 2 ? "odd" : "even"];
    if (sources.has(id) && ui.from === undefined) cls.push("is-source");
    if (String(ui.from) === id) cls.push("is-sel");
    if (targets.has(id)) cls.push("is-target");
    const num = flip ? 24 - i : i + 1;
    const label = `Punta ${num}${v ? `, ${Math.abs(v)} ${sides[owner].toLowerCase()}` : ""}`;
    const can = interactive && (sources.has(id) || targets.has(id) || ui.from !== undefined);
    return `<button type="button" class="${cls.join(" ")}" data-action="mesa-tap" data-cell="${i}" aria-label="${label}"${can ? "" : " disabled"}>
      <small>${num}</small><span class="bg-stack">${checkers(v, owner)}</span></button>`;
  };
  // Vista del lado 0: arriba 13..24 de izquierda a derecha, abajo 12..1. Girada para el lado 1.
  const order = (list) => (flip ? list.map((i) => 23 - i) : list);
  const topLeft = order([12, 13, 14, 15, 16, 17]), topRight = order([18, 19, 20, 21, 22, 23]);
  const botLeft = order([11, 10, 9, 8, 7, 6]), botRight = order([5, 4, 3, 2, 1, 0]);
  const barCan = interactive && sources.has("bar") && ui.from === undefined;
  const bar = `<button type="button" class="bg-bar${String(ui.from) === "bar" ? " is-sel" : ""}${barCan ? " is-source" : ""}" data-action="mesa-tap" data-cell="bar" aria-label="Barra: ${p.bar[0]} ${sides[0].toLowerCase()}, ${p.bar[1]} ${sides[1].toLowerCase()}"${barCan ? "" : " disabled"}>
      <span class="bg-stack">${checkers(p.bar[flip ? 0 : 1], flip ? 0 : 1, 4)}</span><span class="bg-stack">${checkers(p.bar[flip ? 1 : 0], flip ? 1 : 0, 4)}</span></button>`;
  const offCan = interactive && targets.has("off");
  const tray = `<button type="button" class="bg-off${offCan ? " is-target" : ""}" data-action="mesa-tap" data-cell="off" aria-label="Fuera: ${p.off[0]} ${sides[0].toLowerCase()}, ${p.off[1]} ${sides[1].toLowerCase()}"${offCan ? "" : " disabled"}>
      <span><b>${p.off[flip ? 0 : 1]}</b>${checkers(1, flip ? 0 : 1)}</span><span>${checkers(1, flip ? 1 : 0)}<b>${p.off[flip ? 1 : 0]}</b></span></button>`;
  const diceList = pos.dice[0] === pos.dice[1] ? [pos.dice[0], pos.dice[0], pos.dice[0], pos.dice[0]] : pos.dice.slice();
  // Dados usados según la jugada que encaja con lo elegido (al sacar fichas, el dado no siempre es la distancia).
  const spent = diceList.map(() => false);
  for (const h of fit[0]?.s.slice(0, hops.length) || hops) {
    const k = diceList.findIndex((d, i) => d === h[2] && !spent[i]);
    if (k >= 0) spent[k] = true;
  }
  const diceHtml = `<div class="bg-dice" aria-label="Dados: ${pos.dice.join(" y ")}">${diceList.map((d, k) =>
    `<span class="bg-die ${side === 0 ? "is-white" : "is-black"}${spent[k] ? " is-used" : ""}">${PIP_FACES[d]}</span>`).join("")}</div>`;
  const tools = interactive ? `<div class="mesa-tools">
      ${moves.length === 1 && moves[0].s.length === 0 ? `<p>No hay jugadas posibles con esta tirada.</p><button type="button" class="btn primary" data-action="mesa-tap" data-cell="pass">Pasar turno</button>` : ""}
      ${hops.length ? `<button type="button" class="btn" data-action="mesa-tap" data-cell="undo">Deshacer</button>` : ""}
      ${full && hops.length ? `<button type="button" class="btn primary" data-action="mesa-tap" data-cell="confirm">Terminar turno</button>` : ""}
    </div>` : "";
  return `${diceHtml}
    <div class="mesa-board bg-board">
      <div class="bg-half">${[...topLeft].map((i) => point(i, true)).join("")}</div>
      <div class="bg-half">${[...topRight].map((i) => point(i, true)).join("")}</div>
      ${bar}${tray}
      <div class="bg-half">${[...botLeft].map((i) => point(i, false)).join("")}</div>
      <div class="bg-half">${[...botRight].map((i) => point(i, false)).join("")}</div>
    </div>
    <p class="mesa-score">Recorrido: ${sides[0]} ${pips(p, 0)} · ${sides[1]} ${pips(p, 1)}</p>${tools}`;
}

function tap(pos, ui, cell, moves) {
  const hops = ui.hops || [];
  if (cell === "pass") return { ui: {}, move: moves.find((m) => m.s.length === 0) };
  if (cell === "undo") return { ui: { hops: hops.slice(0, -1) } };
  const fit = fittingSeqs(moves, hops);
  if (cell === "confirm") {
    const done = fit.find((m) => m.s.length === hops.length);
    return done ? { ui: {}, move: done } : { ui };
  }
  const key = cell === "bar" || cell === "off" ? cell : +cell;
  if (ui.from !== undefined) {
    const hop = fit.map((m) => m.s[hops.length]).find((h) => h && String(h[0]) === String(ui.from) && String(h[1]) === String(key));
    if (hop) {
      return { ui: { hops: [...hops, hop] } };
    }
  }
  const starts = new Set(fit.map((m) => m.s[hops.length]).filter(Boolean).map((h) => String(h[0])));
  if (starts.has(String(key)) && String(ui.from) !== String(key)) return { ui: { hops, from: key } };
  return { ui: { hops } };
}

export default {
  id: "backgammon", title: "Backgammon", emoji: "🎲", blurb: "Dados, carrera y golpes; con gammon y backgammon",
  sides: ["Blancas", "Negras"],
  rules: [
    "Cada uno lleva sus 15 fichas a su casa (las seis últimas puntas) y después las saca. Las blancas van del 24 al 1; las negras, al revés.",
    "Cada dado mueve una ficha ese número de puntas; con dobles se mueve cuatro veces. Hay que usar todos los dados que se pueda y, si solo cabe uno, el mayor.",
    "No se puede caer en una punta con dos o más fichas rivales. Una ficha rival sola es golpeada y va a la barra; quien tenga fichas en la barra debe entrarlas antes de mover otras.",
    "Para sacar fichas hay que tenerlas todas en casa. Con un dado mayor que la distancia solo se saca desde la punta más alejada. Gana quien saca las 15: doble (gammon) si el rival no sacó ninguna y triple (backgammon) si además le queda una en la barra o en tu casa.",
  ],
  init: initial,
  turn: (pos) => pos.turn,
  moves: legal,
  play,
  result,
  key: (m) => JSON.stringify(m.s),
  ai,
  levels: [0, 1, 2],
  notation: (pos, m) => `${pos.dice.join("-")}: ${m.s.length ? m.s.map(([f, t]) => {
    const num = (x) => (x === "bar" ? "barra" : x === "off" ? "fuera" : String(pos.turn === 0 ? x + 1 : 24 - x));
    return `${num(f)}/${num(t)}`;
  }).join(" ") : "sin jugada"}`,
  view,
  tap,
};
