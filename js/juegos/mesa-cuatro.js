// Cuatro en línea: tablero vertical de 7 columnas y 6 filas. Las fichas caen hasta la fila libre más baja.
// Gana quien alinea cuatro en horizontal, vertical o diagonal; con el tablero lleno es empate. Empiezan las rojas (lado 0).
// Casillas 0..41: fila * 7 + columna, fila 0 abajo. Valores: 1 rojas, -1 amarillas, 0 vacía.

const W = 7, H = 6;
const LINES = [];
for (let r = 0; r < H; r++) {
  for (let c = 0; c < W; c++) {
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const cells = [0, 1, 2, 3].map((i) => [c + dc * i, r + dr * i]);
      if (cells.every(([x, y]) => x >= 0 && x < W && y >= 0 && y < H)) LINES.push(cells.map(([x, y]) => y * W + x));
    }
  }
}
const colour = (side) => (side === 0 ? 1 : -1);

function initial() { return { b: Array(W * H).fill(0), turn: 0 }; }

function legal(pos) {
  if (winLine(pos.b)) return [];
  const out = [];
  for (const c of [3, 2, 4, 1, 5, 0, 6]) if (!pos.b[(H - 1) * W + c]) out.push({ c });
  return out;
}

function play(pos, m) {
  const b = pos.b.slice();
  let r = 0;
  while (b[r * W + m.c]) r++;
  b[r * W + m.c] = colour(pos.turn);
  return { b, turn: 1 - pos.turn, last: r * W + m.c };
}

function winLine(b) {
  for (const line of LINES) {
    const v = b[line[0]];
    if (v && line.every((s) => b[s] === v)) return line;
  }
  return null;
}

function result(pos) {
  const line = winLine(pos.b);
  if (line) return { winner: pos.b[line[0]] === 1 ? 0 : 1, reason: "Cuatro en línea", line };
  if (pos.b.every(Boolean)) return { winner: null, reason: "Tablero lleno" };
  return null;
}

// Cada línea de cuatro que solo tiene fichas de un color suma según cuántas tiene; la columna central vale algo más.
function evaluate(pos) {
  let score = 0;
  for (const line of LINES) {
    let red = 0, yellow = 0;
    for (const s of line) { if (pos.b[s] === 1) red++; else if (pos.b[s] === -1) yellow++; }
    if (red && yellow) continue;
    const n = red || yellow, sign = red ? 1 : -1;
    score += sign * (n === 3 ? 50 : n === 2 ? 8 : n === 1 ? 1 : 0);
  }
  for (let r = 0; r < H; r++) score += 3 * pos.b[r * W + 3];
  return score;
}

function view(pos, ui, { legal: moves, interactive, result: res }) {
  const open = new Set(moves.map((m) => m.c));
  const win = new Set(res?.line || []);
  const cols = [];
  for (let c = 0; c < W; c++) {
    const cells = [];
    for (let r = H - 1; r >= 0; r--) {
      const s = r * W + c, v = pos.b[s];
      cells.push(`<span class="mesa-hole${s === pos.last ? " is-last" : ""}${win.has(s) ? " is-win" : ""}">${v ? `<span class="mesa-disc ${v === 1 ? "is-red" : "is-yellow"}"></span>` : ""}</span>`);
    }
    const free = pos.b.filter((v, s) => s % W === c && !v).length;
    cols.push(`<button type="button" class="mesa-col" data-action="mesa-tap" data-cell="${c}" aria-label="Columna ${c + 1}${free ? `, ${free} libres` : ", llena"}"${interactive && open.has(c) ? "" : " disabled"}>${cells.join("")}</button>`);
  }
  return `<div class="mesa-board mesa-cuatro">${cols.join("")}</div>`;
}

function tap(pos, ui, cell, moves) {
  const m = moves.find((o) => o.c === +cell);
  return m ? { ui: {}, move: m } : { ui: {} };
}

export default {
  id: "cuatro", title: "Cuatro en línea", emoji: "🔴", blurb: "Deja caer fichas y alinea cuatro",
  sides: ["Rojas", "Amarillas"],
  rules: [
    "Por turnos, cada uno deja caer una ficha en una columna; la ficha baja hasta la fila libre más baja.",
    "Gana quien consigue cuatro fichas seguidas en horizontal, vertical o diagonal. Si se llena el tablero sin línea, es empate.",
  ],
  init: initial,
  turn: (pos) => pos.turn,
  moves: legal,
  play,
  result,
  key: (m) => String(m.c),
  evaluate,
  levels: [{ depth: 2, noise: 60, ms: 300 }, { depth: 5, noise: 6, ms: 900 }, { depth: 9, noise: 0, ms: 1600 }],
  notation: (pos, m) => `col. ${m.c + 1}`,
  view,
  tap,
};
