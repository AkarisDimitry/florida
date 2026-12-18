// Ajedrez: reglas completas de la FIDE salvo el reloj. Enroque, captura al paso, coronación a elección, jaque mate, ahogado
// y tablas por 50 jugadas, triple repetición y material insuficiente (las tablas se aplican solas, sin reclamarlas).
// Casillas 0..63: índice = fila * 8 + columna; la fila 0 es la 1 de las blancas (a1 = 0, h8 = 63).
// Piezas: letras inglesas, mayúscula = blancas (lado 0), minúscula = negras (lado 1). Notación de la partida en español.

const FILES = "abcdefgh";
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const SPANISH = { n: "C", b: "A", r: "T", q: "D", k: "R" };

const colorOf = (c) => (c ? (c < "a" ? 0 : 1) : -1);
const lower = (c) => c.toLowerCase();
const fileOf = (s) => s & 7;
const rankOf = (s) => s >> 3;
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
export const squareName = (s) => FILES[fileOf(s)] + (rankOf(s) + 1);

export function fromFen(fen) {
  const [placement, side, castle, ep, half, full] = fen.trim().split(/\s+/);
  const b = Array(64).fill("");
  placement.split("/").forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += +ch;
      else b[(7 - i) * 8 + f++] = ch;
    }
  });
  const pos = {
    b, turn: side === "b" ? 1 : 0, castle: castle === "-" ? "" : castle,
    ep: ep && ep !== "-" ? FILES.indexOf(ep[0]) + (+ep[1] - 1) * 8 : -1,
    half: +(half ?? 0), full: +(full ?? 1), hist: [],
  };
  pos.hist = [positionKey(pos)];
  return pos;
}

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// ¿Ataca el lado `by` la casilla s?
function attacked(b, s, by) {
  const f = fileOf(s), r = rankOf(s);
  const pawn = by === 0 ? "P" : "p";
  const dr = by === 0 ? -1 : 1; // un peón blanco en la fila r-1 ataca la fila r
  for (const df of [-1, 1]) {
    const t = at(f + df, r + dr);
    if (t >= 0 && b[t] === pawn) return true;
  }
  const knight = by === 0 ? "N" : "n", king = by === 0 ? "K" : "k";
  for (const [df, dr2] of KNIGHT) { const t = at(f + df, r + dr2); if (t >= 0 && b[t] === knight) return true; }
  for (const [df, dr2] of KING) { const t = at(f + df, r + dr2); if (t >= 0 && b[t] === king) return true; }
  const slide = (dirs, kinds) => {
    for (const [df, dr2] of dirs) {
      let x = f + df, y = r + dr2;
      while (x >= 0 && x < 8 && y >= 0 && y < 8) {
        const c = b[y * 8 + x];
        if (c) {
          if (colorOf(c) === by && kinds.includes(lower(c))) return true;
          break;
        }
        x += df; y += dr2;
      }
    }
    return false;
  };
  return slide(ROOK, "rq") || slide(BISHOP, "bq");
}

const kingSquare = (b, side) => b.indexOf(side === 0 ? "K" : "k");
export const inCheck = (pos, side = pos.turn) => attacked(pos.b, kingSquare(pos.b, side), 1 - side);

function pseudo(pos) {
  const { b, turn } = pos;
  const out = [];
  const add = (f, t) => out.push({ f, t });
  for (let s = 0; s < 64; s++) {
    const c = b[s];
    if (!c || colorOf(c) !== turn) continue;
    const p = lower(c), x = fileOf(s), y = rankOf(s);
    if (p === "p") {
      const dir = turn === 0 ? 1 : -1, last = turn === 0 ? 7 : 0, home = turn === 0 ? 1 : 6;
      const push = (f, t) => {
        if (rankOf(t) === last) for (const q of "qrbn") out.push({ f, t, p: q });
        else add(f, t);
      };
      const one = at(x, y + dir);
      if (one >= 0 && !b[one]) {
        push(s, one);
        const two = at(x, y + 2 * dir);
        if (y === home && !b[two]) add(s, two);
      }
      for (const df of [-1, 1]) {
        const t = at(x + df, y + dir);
        if (t < 0) continue;
        if ((b[t] && colorOf(b[t]) !== turn) || t === pos.ep) push(s, t);
      }
    } else if (p === "n" || p === "k") {
      for (const [df, dr] of p === "n" ? KNIGHT : KING) {
        const t = at(x + df, y + dr);
        if (t >= 0 && colorOf(b[t]) !== turn) add(s, t);
      }
      if (p === "k") castles(pos, s, out);
    } else {
      const dirs = p === "r" ? ROOK : p === "b" ? BISHOP : [...ROOK, ...BISHOP];
      for (const [df, dr] of dirs) {
        let xx = x + df, yy = y + dr;
        while (xx >= 0 && xx < 8 && yy >= 0 && yy < 8) {
          const t = yy * 8 + xx;
          if (b[t]) { if (colorOf(b[t]) !== turn) add(s, t); break; }
          add(s, t);
          xx += df; yy += dr;
        }
      }
    }
  }
  return out;
}

function castles(pos, s, out) {
  const { b, turn, castle } = pos;
  const home = turn === 0 ? 4 : 60;
  if (s !== home || attacked(b, home, 1 - turn)) return;
  const [kSide, qSide, rook] = turn === 0 ? ["K", "Q", "R"] : ["k", "q", "r"];
  if (castle.includes(kSide) && b[home + 3] === rook && !b[home + 1] && !b[home + 2]
    && !attacked(b, home + 1, 1 - turn) && !attacked(b, home + 2, 1 - turn)) out.push({ f: home, t: home + 2 });
  if (castle.includes(qSide) && b[home - 4] === rook && !b[home - 1] && !b[home - 2] && !b[home - 3]
    && !attacked(b, home - 1, 1 - turn) && !attacked(b, home - 2, 1 - turn)) out.push({ f: home, t: home - 2 });
}

// Aplica la jugada sin comprobarla ni guardar historial (la usa la búsqueda).
function make(pos, m) {
  const b = pos.b.slice();
  const c = b[m.f], p = lower(c), turn = pos.turn;
  const captured = b[m.t];
  b[m.t] = m.p ? (turn === 0 ? m.p.toUpperCase() : m.p) : c;
  b[m.f] = "";
  let ep = -1;
  if (p === "p") {
    if (m.t === pos.ep) b[m.t + (turn === 0 ? -8 : 8)] = ""; // captura al paso
    if (Math.abs(m.t - m.f) === 16) ep = (m.t + m.f) / 2;
  }
  if (p === "k" && Math.abs(m.t - m.f) === 2) { // enroque: mover también la torre
    if (m.t > m.f) { b[m.f + 1] = b[m.f + 3]; b[m.f + 3] = ""; } else { b[m.f - 1] = b[m.f - 4]; b[m.f - 4] = ""; }
  }
  let castle = pos.castle;
  if (castle) {
    const drop = (chars) => { for (const ch of chars) castle = castle.replace(ch, ""); };
    if (c === "K") drop("KQ");
    if (c === "k") drop("kq");
    for (const s of [m.f, m.t]) {
      if (s === 0) drop("Q");
      if (s === 7) drop("K");
      if (s === 56) drop("q");
      if (s === 63) drop("k");
    }
  }
  return {
    b, turn: 1 - turn, castle, ep, half: p === "p" || captured || m.t === pos.ep && p === "p" ? 0 : pos.half + 1,
    full: pos.full + (turn === 1 ? 1 : 0), hist: pos.hist,
  };
}

export function legal(pos) {
  return pseudo(pos).filter((m) => {
    const next = make(pos, m);
    return !attacked(next.b, kingSquare(next.b, pos.turn), 1 - pos.turn);
  });
}

// La captura al paso solo cuenta para la repetición si de verdad se puede hacer.
function positionKey(pos) {
  let ep = "-";
  if (pos.ep >= 0) {
    const pawn = pos.turn === 0 ? "P" : "p";
    const from = pos.ep + (pos.turn === 0 ? -8 : 8);
    const can = [-1, 1].some((df) => {
      const s = at(fileOf(from) + df, rankOf(from));
      if (s < 0 || pos.b[s] !== pawn) return false;
      const next = make(pos, { f: s, t: pos.ep });
      return !attacked(next.b, kingSquare(next.b, pos.turn), 1 - pos.turn);
    });
    if (can) ep = pos.ep;
  }
  return `${pos.b.map((c) => c || ".").join("")} ${pos.turn} ${pos.castle} ${ep}`;
}

function insufficient(b) {
  const rest = [];
  b.forEach((c, s) => { if (c && lower(c) !== "k") rest.push([lower(c), s]); });
  if (rest.length === 0) return true;
  if (rest.length === 1 && "nb".includes(rest[0][0])) return true;
  // Solo alfiles, todos en casillas del mismo color: nadie puede dar mate.
  if (rest.every(([p]) => p === "b")) {
    const shade = (s) => (fileOf(s) + rankOf(s)) % 2;
    return rest.every(([, s]) => shade(s) === shade(rest[0][1]));
  }
  return false;
}

function notation(pos, m, all) {
  const c = pos.b[m.f], p = lower(c);
  let san;
  if (p === "k" && Math.abs(m.t - m.f) === 2) san = m.t > m.f ? "O-O" : "O-O-O";
  else {
    const capture = Boolean(pos.b[m.t]) || (p === "p" && m.t === pos.ep);
    if (p === "p") san = (capture ? `${FILES[fileOf(m.f)]}x` : "") + squareName(m.t) + (m.p ? `=${SPANISH[m.p]}` : "");
    else {
      const rivals = all.filter((o) => o.t === m.t && o.f !== m.f && pos.b[o.f] === c);
      let from = "";
      if (rivals.length) {
        if (!rivals.some((o) => fileOf(o.f) === fileOf(m.f))) from = FILES[fileOf(m.f)];
        else if (!rivals.some((o) => rankOf(o.f) === rankOf(m.f))) from = String(rankOf(m.f) + 1);
        else from = squareName(m.f);
      }
      san = SPANISH[p] + from + (capture ? "x" : "") + squareName(m.t);
    }
  }
  const next = make(pos, m);
  if (inCheck(next)) san += legal(next).length ? "+" : "#";
  return san;
}

// Tablas de casillas (desde el lado blanco, fila 8 arriba en el texto): valores clásicos y sencillos.
const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  kEnd: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
};
// Índice en la tabla: las tablas están escritas con la fila 8 primero.
const pstIndex = (s, side) => (side === 0 ? (7 - rankOf(s)) * 8 + fileOf(s) : rankOf(s) * 8 + fileOf(s));

export function evaluate(pos) {
  let score = 0, heavy = 0;
  for (const c of pos.b) if (c && "qrbnQRBN".includes(c)) heavy += VALUE[lower(c)];
  const endgame = heavy <= 1800;
  pos.b.forEach((c, s) => {
    if (!c) return;
    const side = colorOf(c), p = lower(c);
    const table = p === "k" && endgame ? PST.kEnd : PST[p];
    score += (side === 0 ? 1 : -1) * (VALUE[p] + table[pstIndex(s, side)]);
  });
  return score;
}

const victimValue = (pos, m) => (pos.b[m.t] ? VALUE[lower(pos.b[m.t])] : m.t === pos.ep && lower(pos.b[m.f]) === "p" ? 100 : 0);

function initial() { return fromFen(START); }

// `fast`: llamada desde la búsqueda; no guarda historial ni comprueba repeticiones.
function play(pos, m, fast) {
  const next = make(pos, m);
  if (fast) return next;
  next.hist = [...pos.hist, positionKey(next)];
  next.last = { f: m.f, t: m.t };
  return next;
}

function result(pos, fast) {
  const moves = legal(pos);
  if (!moves.length) {
    return inCheck(pos) ? { winner: 1 - pos.turn, reason: "Jaque mate" } : { winner: null, reason: "Rey ahogado" };
  }
  if (pos.half >= 100) return { winner: null, reason: "50 jugadas sin capturas ni movimientos de peón" };
  if (insufficient(pos.b)) return { winner: null, reason: "Material insuficiente para dar mate" };
  if (!fast) {
    const key = pos.hist[pos.hist.length - 1];
    if (pos.hist.filter((k) => k === key).length >= 3) return { winner: null, reason: "Triple repetición" };
  }
  return null;
}

// ---------- vista ----------
const GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
const NAMES = { k: "rey", q: "dama", r: "torre", b: "alfil", n: "caballo", p: "peón" };
const piece = (c) => `<span class="mesa-piece mesa-chess ${colorOf(c) === 0 ? "is-white" : "is-black"}" aria-hidden="true">${GLYPH[lower(c)]}&#xFE0E;</span>`;

function view(pos, ui, { legal: moves, interactive, flip }) {
  const targets = new Set(ui.sel === null || ui.sel === undefined ? [] : moves.filter((m) => m.f === ui.sel).map((m) => m.t));
  const movable = new Set(moves.map((m) => m.f));
  const checked = inCheck(pos) ? kingSquare(pos.b, pos.turn) : -1;
  const cells = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const r = flip ? row : 7 - row, f = flip ? 7 - col : col, s = r * 8 + f;
      const c = pos.b[s];
      const cls = ["mesa-sq", (f + r) % 2 ? "light" : "dark"];
      if (ui.sel === s) cls.push("is-sel");
      if (targets.has(s)) cls.push(c ? "is-capture" : "is-target");
      if (pos.last && (pos.last.f === s || pos.last.t === s)) cls.push("is-last");
      if (s === checked) cls.push("is-check");
      const label = `${squareName(s)}${c ? `, ${NAMES[lower(c)]} ${colorOf(c) === 0 ? "blanco" : "negro"}` : ""}`;
      const can = interactive && (movable.has(s) || targets.has(s) || ui.sel !== null && ui.sel !== undefined);
      const coord = (col === 0 ? `<i class="mesa-rank">${r + 1}</i>` : "") + (row === 7 ? `<i class="mesa-file">${FILES[f]}</i>` : "");
      cells.push(`<button type="button" class="${cls.join(" ")}" data-action="mesa-tap" data-cell="${s}" aria-label="${label}"${can ? "" : " disabled"}>${c ? piece(c) : ""}${coord}</button>`);
    }
  }
  const promo = ui.promo
    ? `<div class="mesa-promo" role="group" aria-label="Coronar el peón">${"qrbn".split("").map((q) =>
      `<button type="button" class="btn" data-action="mesa-tap" data-cell="promo:${q}" aria-label="Coronar ${NAMES[q]}">${piece(pos.turn === 0 ? q.toUpperCase() : q)}</button>`).join("")}</div>`
    : "";
  return `<div class="mesa-board mesa-board-8">${cells.join("")}</div>${promo}`;
}

function tap(pos, ui, cell, moves) {
  if (cell.startsWith("promo:")) {
    const m = ui.promo && moves.find((o) => o.f === ui.promo.f && o.t === ui.promo.t && o.p === cell.slice(6));
    return m ? { ui: {}, move: m } : { ui: {} };
  }
  const s = +cell;
  if (ui.sel !== undefined && ui.sel !== null) {
    const options = moves.filter((m) => m.f === ui.sel && m.t === s);
    if (options.length === 1) return { ui: {}, move: options[0] };
    if (options.length > 1) return { ui: { sel: ui.sel, promo: { f: ui.sel, t: s } } };
  }
  if (moves.some((m) => m.f === s)) return { ui: { sel: ui.sel === s ? null : s } };
  return { ui: {} };
}

export default {
  id: "ajedrez", title: "Ajedrez", emoji: "♟️", blurb: "Reglas completas: enroque, al paso, coronación y tablas",
  sides: ["Blancas", "Negras"],
  rules: [
    "Gana quien da jaque mate. Si quien juega no tiene jugadas y no está en jaque, es tablas por rey ahogado.",
    "Enroque si el rey y la torre no se movieron, no hay piezas entre ellos y el rey no está en jaque ni cruza o llega a una casilla atacada.",
    "Captura al paso justo después de que un peón rival avance dos casillas. El peón que llega al final corona: eliges la pieza.",
    "Tablas automáticas por 50 jugadas de cada uno sin capturas ni movimientos de peón, por triple repetición y por falta de material para dar mate.",
  ],
  init: initial,
  turn: (pos) => pos.turn,
  moves: legal,
  play,
  result,
  key: (m) => `${m.f}-${m.t}${m.p || ""}`,
  evaluate,
  order: (pos, moves) => moves
    .map((m) => [victimValue(pos, m) * 10 - (victimValue(pos, m) ? VALUE[lower(pos.b[m.f])] / 10 : 0) + (m.p === "q" ? 800 : 0), m])
    .sort((a, b) => b[0] - a[0]).map(([, m]) => m),
  tactical: (pos) => legal(pos).filter((m) => victimValue(pos, m) || m.p === "q")
    .sort((a, b) => victimValue(pos, b) - victimValue(pos, a)),
  levels: [{ depth: 1, noise: 220, ms: 400 }, { depth: 2, noise: 30, ms: 900 }, { depth: 4, noise: 0, ms: 1600 }],
  notation: (pos, m) => notation(pos, m, legal(pos)),
  view,
  tap,
};
