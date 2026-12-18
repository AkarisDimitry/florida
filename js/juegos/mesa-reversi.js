// Reversi en 8×8. Empiezan las negras (lado 0) con la posición cruzada clásica (d5 y e4 negras, d4 y e5 blancas).
// Una ficha se coloca solo si encierra al menos una fila de fichas rivales, que se voltean. Quien no puede colocar pasa
// (el pase es una jugada explícita: así los turnos alternan siempre, también en línea). Termina cuando nadie puede
// colocar y gana quien tiene más fichas.
// Casillas 0..63 (fila * 8 + columna), fila 0 arriba. Valores: 1 negras, -1 blancas, 0 vacía.

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
const colour = (side) => (side === 0 ? 1 : -1);
const name = (s) => "abcdefgh"[s & 7] + ((s >> 3) + 1);

function initial() {
  const b = Array(64).fill(0);
  b[at(3, 3)] = -1; b[at(4, 4)] = -1; b[at(3, 4)] = 1; b[at(4, 3)] = 1;
  return { b, turn: 0, passes: 0 };
}

function flips(b, s, side) {
  if (b[s]) return [];
  const me = colour(side), out = [];
  const x = s & 7, y = s >> 3;
  for (const [dx, dy] of DIRS) {
    const line = [];
    let cx = x + dx, cy = y + dy;
    while (at(cx, cy) >= 0 && b[at(cx, cy)] === -me) { line.push(at(cx, cy)); cx += dx; cy += dy; }
    if (line.length && at(cx, cy) >= 0 && b[at(cx, cy)] === me) out.push(...line);
  }
  return out;
}

const places = (b, side) => {
  const out = [];
  for (let s = 0; s < 64; s++) if (!b[s] && flips(b, s, side).length) out.push({ s });
  return out;
};

function legal(pos) {
  const out = places(pos.b, pos.turn);
  if (out.length) return out;
  return places(pos.b, 1 - pos.turn).length ? [{ pass: true }] : [];
}

function play(pos, m) {
  if (m.pass) return { b: pos.b, turn: 1 - pos.turn, passes: pos.passes + 1, last: null };
  const b = pos.b.slice();
  const turned = flips(b, m.s, pos.turn);
  b[m.s] = colour(pos.turn);
  for (const t of turned) b[t] = colour(pos.turn);
  return { b, turn: 1 - pos.turn, passes: 0, last: { s: m.s, turned } };
}

const count = (b) => ({ black: b.filter((v) => v === 1).length, white: b.filter((v) => v === -1).length });

function result(pos) {
  if (places(pos.b, pos.turn).length || places(pos.b, 1 - pos.turn).length) return null;
  const { black, white } = count(pos.b);
  return { winner: black > white ? 0 : white > black ? 1 : null, reason: `Negras ${black} · Blancas ${white}` };
}

const WEIGHTS = [
  120, -20, 20, 5, 5, 20, -20, 120, -20, -40, -5, -5, -5, -5, -40, -20, 20, -5, 15, 3, 3, 15, -5, 20, 5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5, 20, -5, 15, 3, 3, 15, -5, 20, -20, -40, -5, -5, -5, -5, -40, -20, 120, -20, 20, 5, 5, 20, -20, 120,
];
const CORNERS = [[0, 1, 8, 9], [7, 6, 15, 14], [56, 57, 48, 49], [63, 62, 55, 54]];

function evaluate(pos) {
  const b = pos.b;
  const empty = b.filter((v) => !v).length;
  if (empty <= 10) { const { black, white } = count(b); return (black - white) * 10; } // al final solo cuentan las fichas
  let score = 0;
  b.forEach((v, s) => { score += v * WEIGHTS[s]; });
  // Las casillas junto a una esquina ya ocupada dejan de ser peligrosas.
  for (const [corner, ...near] of CORNERS) if (b[corner]) for (const n of near) score -= b[n] * WEIGHTS[n];
  score += 8 * (places(b, 0).length - places(b, 1).length); // movilidad
  return score;
}

function view(pos, ui, { legal: moves, interactive }) {
  const can = new Set(moves.filter((m) => !m.pass).map((m) => m.s));
  const turned = new Set(pos.last?.turned || []);
  const cells = [];
  for (let s = 0; s < 64; s++) {
    const v = pos.b[s];
    const cls = ["mesa-sq", "felt"];
    if (interactive && can.has(s)) cls.push("is-target");
    if (pos.last?.s === s) cls.push("is-last");
    const disc = v ? `<span class="mesa-disc ${v === 1 ? "is-black" : "is-white"}${turned.has(s) ? " is-flip" : ""}" aria-hidden="true"></span>` : "";
    const label = `${name(s)}${v ? `, ${v === 1 ? "negra" : "blanca"}` : interactive && can.has(s) ? ", se puede colocar" : ""}`;
    cells.push(`<button type="button" class="${cls.join(" ")}" data-action="mesa-tap" data-cell="${s}" aria-label="${label}"${interactive && can.has(s) ? "" : " disabled"}>${disc}</button>`);
  }
  const { black, white } = count(pos.b);
  const pass = interactive && moves.length === 1 && moves[0].pass
    ? `<div class="mesa-promo"><p>No puedes colocar ninguna ficha.</p><button type="button" class="btn primary" data-action="mesa-tap" data-cell="pass">Pasar turno</button></div>` : "";
  return `<p class="mesa-score"><span class="mesa-disc is-black" aria-hidden="true"></span> ${black} · <span class="mesa-disc is-white" aria-hidden="true"></span> ${white}</p>
    <div class="mesa-board mesa-board-8 mesa-reversi">${cells.join("")}</div>${pass}`;
}

function tap(pos, ui, cell, moves) {
  if (cell === "pass") return { ui: {}, move: moves.find((m) => m.pass) };
  const m = moves.find((o) => o.s === +cell);
  return m ? { ui: {}, move: m } : { ui: {} };
}

export default {
  id: "reversi", title: "Reversi", emoji: "⚫", blurb: "Encierra y voltea las fichas rivales",
  sides: ["Negras", "Blancas"],
  rules: [
    "Empiezan las negras. Cada ficha nueva debe encerrar en línea recta (horizontal, vertical o diagonal) una o más fichas rivales, que pasan a ser tuyas.",
    "Si no puedes colocar ninguna ficha, pasas el turno. La partida termina cuando ninguno de los dos puede colocar.",
    "Gana quien tiene más fichas al final. Las esquinas no se pueden voltear nunca.",
  ],
  init: initial,
  turn: (pos) => pos.turn,
  moves: legal,
  play,
  result,
  key: (m) => (m.pass ? "pasa" : String(m.s)),
  evaluate,
  order: (pos, moves) => moves.slice().sort((a, b) => (b.pass ? -999 : WEIGHTS[b.s]) - (a.pass ? -999 : WEIGHTS[a.s])),
  levels: [{ depth: 1, noise: 120, ms: 300 }, { depth: 3, noise: 15, ms: 900 }, { depth: 6, noise: 0, ms: 1600 }],
  notation: (pos, m) => (m.pass ? "pasa" : name(m.s)),
  view,
  tap,
};
