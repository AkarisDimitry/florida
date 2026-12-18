// Damas en tablero de 8×8, dos reglamentos:
//  · «internacional» (reglas de la FIDE de damas en 8×8, como las brasileñas): los peones capturan también hacia atrás,
//    la dama vuela (mueve y captura a distancia) y es obligatorio tomar la secuencia que captura más piezas. Las piezas
//    capturadas se retiran al terminar la jugada y no se pueden saltar dos veces. Un peón que pasa por la última fila
//    capturando y debe seguir no corona. Empiezan las blancas.
//  · «inglesa» (checkers): los peones solo capturan hacia delante, la dama mueve una casilla, se puede elegir cualquier
//    captura (sin mayoría), y un peón que corona durante una captura termina ahí su jugada. Empiezan las negras.
// Casillas 0..63 (fila * 8 + columna), solo las oscuras: (fila + columna) par, a1 es oscura. El lado 0 empieza abajo.
// Valores: 1 peón del lado 0, 2 dama del lado 0, -1 y -2 del lado 1, 0 vacía.

const DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
const sideOf = (v) => (v > 0 ? 0 : v < 0 ? 1 : -1);
const isKing = (v) => Math.abs(v) === 2;
const forward = (side) => (side === 0 ? 1 : -1);
const FILES = "abcdefgh";
const name = (s) => FILES[s & 7] + ((s >> 3) + 1);

export const VARIANTS = {
  internacional: { label: "Internacionales 8×8", flying: true, backCapture: true, majority: true, stopOnCrown: false, quiet: 50, sides: ["Blancas", "Negras"] },
  inglesa: { label: "Inglesas (checkers)", flying: false, backCapture: false, majority: false, stopOnCrown: true, quiet: 80, sides: ["Negras", "Blancas"] },
};

export function initial({ variant = "internacional" } = {}) {
  const b = Array(64).fill(0);
  for (let s = 0; s < 64; s++) {
    const r = s >> 3, f = s & 7;
    if ((r + f) % 2) continue;
    if (r <= 2) b[s] = 1;
    if (r >= 5) b[s] = -1;
  }
  const pos = { variant: VARIANTS[variant] ? variant : "internacional", b, turn: 0, quiet: 0, hist: [] };
  pos.hist = [keyOf(pos)];
  return pos;
}

const keyOf = (pos) => `${pos.b.join(",")}|${pos.turn}`;
const rules = (pos) => VARIANTS[pos.variant];

// Todas las capturas desde s (búsqueda en profundidad). `taken`: casillas ya capturadas en esta jugada (siguen en el
// tablero y bloquean). Devuelve caminos completos { path, cap }.
function captures(pos, s, piece, path, taken, out) {
  const R = rules(pos), b = pos.b, side = sideOf(piece);
  const x = s & 7, y = s >> 3;
  let extended = false;
  for (const [dx, dy] of DIRS) {
    if (!isKing(piece) && !R.backCapture && dy !== forward(side)) continue;
    let cx = x + dx, cy = y + dy;
    if (isKing(piece) && R.flying) { // la dama se desliza hasta la primera pieza (su casilla de origen cuenta como vacía)
      for (let c = at(cx, cy); c >= 0 && (b[c] === 0 || c === path[0]); c = at(cx, cy)) { cx += dx; cy += dy; }
    }
    const mid = at(cx, cy);
    if (mid < 0 || taken.includes(mid) || sideOf(b[mid]) !== 1 - side) continue;
    let lx = cx + dx, ly = cy + dy;
    while (true) {
      const land = at(lx, ly);
      // El origen está vacío durante la jugada: la pieza puede pasar por él o volver a él.
      if (land < 0 || (b[land] !== 0 && land !== path[0])) break;
      extended = true;
      const nextTaken = [...taken, mid];
      const nextPath = [...path, land];
      const lastRow = side === 0 ? 7 : 0;
      if (!isKing(piece) && (land >> 3) === lastRow && R.stopOnCrown) out.push({ path: nextPath, cap: nextTaken });
      else captures(pos, land, piece, nextPath, nextTaken, out);
      if (!(isKing(piece) && R.flying)) break; // el peón y la dama corta aterrizan justo detrás
      lx += dx; ly += dy;
    }
  }
  if (!extended && taken.length) out.push({ path, cap: taken });
}

export function legal(pos) {
  const R = rules(pos), b = pos.b, side = pos.turn;
  let caps = [];
  for (let s = 0; s < 64; s++) if (sideOf(b[s]) === side) captures(pos, s, b[s], [s], [], caps);
  if (caps.length) {
    if (R.majority) {
      const most = Math.max(...caps.map((m) => m.cap.length));
      caps = caps.filter((m) => m.cap.length === most);
    }
    // Quitar duplicados exactos (mismo camino y mismas piezas).
    const seen = new Set();
    return caps.filter((m) => { const k = keyOf2(m); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  const out = [];
  for (let s = 0; s < 64; s++) {
    const v = b[s];
    if (sideOf(v) !== side) continue;
    const x = s & 7, y = s >> 3;
    for (const [dx, dy] of DIRS) {
      if (!isKing(v) && dy !== forward(side)) continue;
      let nx = x + dx, ny = y + dy;
      while (at(nx, ny) >= 0 && b[at(nx, ny)] === 0) {
        out.push({ path: [s, at(nx, ny)], cap: [] });
        if (!(isKing(v) && R.flying)) break;
        nx += dx; ny += dy;
      }
    }
  }
  return out;
}

const keyOf2 = (m) => `${m.path.join("-")}${m.cap.length ? `x${[...m.cap].sort((a, c) => a - c).join(".")}` : ""}`;

function play(pos, m, fast) {
  const b = pos.b.slice();
  const from = m.path[0], to = m.path[m.path.length - 1];
  let v = b[from];
  b[from] = 0;
  for (const c of m.cap) b[c] = 0;
  const side = sideOf(v);
  const crowned = !isKing(v) && (to >> 3) === (side === 0 ? 7 : 0);
  if (crowned) v *= 2;
  b[to] = v;
  const quietMove = !m.cap.length && isKing(pos.b[from]);
  const next = { variant: pos.variant, b, turn: 1 - pos.turn, quiet: quietMove ? pos.quiet + 1 : 0, hist: pos.hist };
  if (!fast) {
    next.hist = [...pos.hist, keyOf(next)];
    next.last = { path: m.path, cap: m.cap };
  }
  return next;
}

function result(pos, fast) {
  if (!legal(pos).length) {
    const left = pos.b.some((v) => sideOf(v) === pos.turn);
    return { winner: 1 - pos.turn, reason: left ? "Sin jugadas posibles" : "Sin piezas" };
  }
  const R = rules(pos);
  if (pos.quiet >= R.quiet) return { winner: null, reason: `${R.quiet / 2} jugadas de cada uno solo con damas y sin capturas` };
  if (!fast) {
    const key = pos.hist[pos.hist.length - 1];
    if (pos.hist.filter((k) => k === key).length >= 3) return { winner: null, reason: "Triple repetición" };
  }
  return null;
}

function evaluate(pos) {
  const R = rules(pos);
  let score = 0;
  pos.b.forEach((v, s) => {
    if (!v) return;
    const side = sideOf(v), sign = side === 0 ? 1 : -1;
    const row = s >> 3, col = s & 7;
    if (isKing(v)) score += sign * (R.flying ? 320 : 250);
    else {
      const advance = side === 0 ? row : 7 - row;
      score += sign * (100 + advance * 6 + (col >= 2 && col <= 5 ? 4 : 0) + (advance === 0 ? 6 : 0)); // la fila de atrás defiende la coronación
    }
  });
  return score;
}

// ---------- vista ----------
function view(pos, ui, { legal: moves, interactive, flip }) {
  const R = rules(pos);
  const partial = ui.path || [];
  const fitting = partial.length ? moves.filter((m) => partial.every((s, i) => m.path[i] === s)) : [];
  const next = new Set(fitting.map((m) => m.path[partial.length]).filter((s) => s !== undefined));
  const starts = new Set(moves.map((m) => m.path[0]));
  const dead = new Set(pos.last?.cap || []);
  const pending = new Set(fitting.length ? fitting[0].cap.slice(0, partial.length - 1) : []);
  const cells = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const r = flip ? row : 7 - row, f = flip ? 7 - col : col, s = r * 8 + f;
      const dark = (r + f) % 2 === 0;
      let v = pos.b[s];
      if (partial.length && s === partial[0]) v = 0;
      if (partial.length && s === partial[partial.length - 1]) v = pos.b[partial[0]];
      const cls = ["mesa-sq", dark ? "dark" : "light"];
      if (partial.length && s === partial[partial.length - 1]) cls.push("is-sel");
      if (next.has(s)) cls.push("is-target");
      if (pos.last && (pos.last.path[0] === s || pos.last.path[pos.last.path.length - 1] === s)) cls.push("is-last");
      if (dead.has(s)) cls.push("is-taken");
      if (pending.has(s)) cls.push("is-capture");
      const pieceClass = v ? `mesa-disc ${sideOf(v) === 0 === (R.sides[0] === "Blancas") ? "is-white" : "is-black"}${isKing(v) ? " is-king" : ""}` : "";
      const can = interactive && dark && (starts.has(s) || next.has(s) || partial.length > 0);
      const label = `${name(s)}${v ? `, ${isKing(v) ? "dama" : "peón"} ${R.sides[sideOf(v)].toLowerCase()}` : ""}`;
      cells.push(`<button type="button" class="${cls.join(" ")}" data-action="mesa-tap" data-cell="${s}" aria-label="${label}"${can ? "" : " disabled"}>${v ? `<span class="${pieceClass}" aria-hidden="true">${isKing(v) ? "♛&#xFE0E;" : ""}</span>` : ""}</button>`);
    }
  }
  return `<div class="mesa-board mesa-board-8 mesa-draughts">${cells.join("")}</div>`;
}

// Selección paso a paso: primero la pieza y después cada casilla de aterrizaje. Cuando el camino elegido coincide con una
// jugada completa (y ninguna otra lo continúa), se juega.
function tap(pos, ui, cell, moves) {
  const s = +cell;
  const partial = ui.path || [];
  if (partial.length) {
    const extended = [...partial, s];
    const fitting = moves.filter((m) => extended.every((c, i) => m.path[i] === c));
    if (fitting.length) {
      const done = fitting.filter((m) => m.path.length === extended.length);
      if (done.length && fitting.length === done.length) return { ui: {}, move: done[0] };
      return { ui: { path: extended } };
    }
  }
  if (moves.some((m) => m.path[0] === s)) return { ui: partial.length === 1 && partial[0] === s ? {} : { path: [s] } };
  return { ui: {} };
}

function notation(pos, m) {
  return m.path.map(name).join(m.cap.length ? "×" : "-");
}

export default {
  id: "damas", title: "Damas", emoji: "⛀", blurb: "Internacionales 8×8 o inglesas, con capturas obligatorias",
  sides: ["Blancas", "Negras"],
  sidesOf: (pos) => rules(pos).sides,
  variants: Object.entries(VARIANTS).map(([id, v]) => ({ id, label: v.label })),
  rules: [
    "Las piezas se mueven en diagonal por las casillas oscuras. Capturar es obligatorio y una captura sigue mientras se pueda saltar otra pieza.",
    "Internacionales: el peón captura hacia delante y hacia atrás, la dama vuela por la diagonal y hay que tomar la secuencia que captura más piezas. Empiezan las blancas.",
    "Inglesas: el peón solo captura hacia delante, la dama avanza una casilla en cualquier diagonal y se elige libremente entre las capturas. Empiezan las negras.",
    "Pierde quien no puede mover. Tablas por triple repetición o por muchas jugadas seguidas solo con damas y sin capturas (25 de cada uno en internacionales, 40 en inglesas).",
  ],
  init: initial,
  turn: (pos) => pos.turn,
  moves: legal,
  play,
  result,
  key: keyOf2,
  evaluate,
  order: (pos, moves) => moves.slice().sort((a, b) => b.cap.length - a.cap.length),
  levels: [{ depth: 2, noise: 160, ms: 400 }, { depth: 4, noise: 20, ms: 900 }, { depth: 8, noise: 0, ms: 1600 }],
  notation,
  view,
  tap,
};
