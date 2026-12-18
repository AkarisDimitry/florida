// Juegos de mesa: búsqueda de la máquina, común a todos los juegos de información completa.
// Negamax con poda alfa-beta y profundización iterativa con límite de tiempo. Cada juego aporta:
//   turn(s), moves(s), play(s, m), result(s) y evaluate(s) (ventaja del lado 0, en centésimas de peón o similar)
//   y, si quiere, order(s, moves) (mejores primero) y tactical(s) (jugadas para la búsqueda de quietud).
// El signo se decide por el turno de cada posición (no se supone que los turnos alternen), así sirve también con pases.

const WIN = 1e6;

// Valor de una posición terminal desde el punto de vista de quien tendría el turno.
function terminal(game, s, res, ply) {
  if (res.winner === null || res.winner === undefined) return 0;
  return res.winner === game.turn(s) ? WIN - ply : -WIN + ply;
}

const perspective = (game, s) => (game.turn(s) === 0 ? 1 : -1) * game.evaluate(s);

class Timeout extends Error {}

function quiesce(game, s, alpha, beta, ply, clock, qdepth) {
  clock.tick();
  const res = game.result(s, true);
  if (res) return terminal(game, s, res, ply);
  const stand = perspective(game, s);
  if (qdepth <= 0 || !game.tactical) return stand;
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  for (const m of game.tactical(s)) {
    const child = game.play(s, m, true);
    const sign = game.turn(child) === game.turn(s) ? 1 : -1;
    const v = sign * quiesce(game, child, sign === 1 ? alpha : -beta, sign === 1 ? beta : -alpha, ply + 1, clock, qdepth - 1);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

function negamax(game, s, depth, alpha, beta, ply, clock) {
  clock.tick();
  const res = game.result(s, true);
  if (res) return terminal(game, s, res, ply);
  if (depth <= 0) return game.tactical ? quiesce(game, s, alpha, beta, ply, clock, 6) : perspective(game, s);
  let moves = game.moves(s);
  if (game.order) moves = game.order(s, moves);
  let best = -Infinity;
  for (const m of moves) {
    const child = game.play(s, m, true);
    const sign = game.turn(child) === game.turn(s) ? 1 : -1;
    const v = sign * negamax(game, child, depth - 1, sign === 1 ? alpha : -beta, sign === 1 ? beta : -alpha, ply + 1, clock);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

// Elige una jugada. `depth`: profundidad máxima; `ms`: tiempo máximo aproximado; `noise`: aleatoriedad (nivel fácil);
// `rng`: generador de números en [0, 1). Devuelve siempre una jugada legal si hay alguna.
export function think(game, s, { depth = 3, ms = 1200, noise = 0, rng = Math.random } = {}) {
  let moves = game.moves(s);
  if (moves.length <= 1) return moves[0] ?? null;
  // Barajar antes de ordenar (el orden es estable): entre jugadas equivalentes la máquina no elige siempre la misma.
  moves = moves.map((m) => [rng(), m]).sort((a, b) => a[0] - b[0]).map(([, m]) => m);
  if (game.order) moves = game.order(s, moves);
  const start = Date.now();
  let nodes = 0;
  const clock = { tick() { if ((++nodes & 1023) === 0 && Date.now() - start > ms) throw new Timeout(); } };
  let scored = moves.map((m) => ({ m, v: 0 }));
  for (let d = 1; d <= depth; d++) {
    try {
      const round = [];
      let alpha = -Infinity;
      for (const { m } of scored) {
        const child = game.play(s, m, true);
        const sign = game.turn(child) === game.turn(s) ? 1 : -1;
        // Ventana completa para cada jugada de la raíz: se necesitan sus valores para el ruido del nivel fácil.
        const v = noise ? sign * negamax(game, child, d - 1, -Infinity, Infinity, 1, clock)
          : sign * negamax(game, child, d - 1, sign === 1 ? alpha : -Infinity, sign === 1 ? Infinity : -alpha, 1, clock);
        round.push({ m, v });
        if (v > alpha) alpha = v;
      }
      round.sort((a, b) => b.v - a.v);
      scored = round;
      if (scored[0].v >= WIN - 1000) break; // mate encontrado: no hace falta mirar más hondo
    } catch (err) {
      if (!(err instanceof Timeout)) throw err;
      break; // se queda con la última profundidad completa
    }
  }
  if (noise) {
    const jittered = scored.map(({ m, v }) => ({ m, v: Math.abs(v) >= WIN - 1000 ? v : v + (rng() - 0.5) * noise }));
    jittered.sort((a, b) => b.v - a.v);
    return jittered[0].m;
  }
  // Con poda, las demás jugadas solo tienen una cota (≤ la mejor); la ordenación estable deja primero la que subió alfa.
  return scored[0].m;
}

// Generador pseudoaleatorio reproducible (mulberry32) a partir de un entero. Lo usan los dados del backgammon:
// los dos navegadores de una partida en línea obtienen la misma tirada sin comunicarse.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
