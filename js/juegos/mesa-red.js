// Juegos de mesa en línea: partidas por PostgREST y funciones de juego_mesa.sql. Sin Realtime: se consulta la partida
// abierta cada pocos segundos (una fila pequeña) y la lista de partidas mientras está a la vista.
const LIST = "id,game,variant,mode,level,host_side,first_side,seat0,seat0_name,seat1,seat1_name,status,turn_seat,draw_offer,result,version,created_at,updated_at";
const FULL = `${LIST},seed,opening,moves`;
export const missingTable = (error) => ["42P01", "PGRST205", "PGRST202", "42883"].includes(error?.code);

async function take(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
const one = (data) => (Array.isArray(data) ? data[0] : data);

// Partidas recientes: las que esperan rival, las que están en juego y las terminadas de la última semana.
export function listMatches(sb) {
  const week = new Date(Date.now() - 7 * 864e5).toISOString();
  return take(sb.from("board_matches").select(LIST).or(`status.neq.finished,updated_at.gt."${week}"`)
    .order("updated_at", { ascending: false }).limit(40));
}

export async function getMatch(sb, id) {
  return one(await take(sb.from("board_matches").select(FULL).eq("id", id).limit(1))) ?? null;
}

export async function createMatch(sb, { game, mode, variant, side, level, name }) {
  return one(await take(sb.rpc("board_create", {
    p_game: game, p_mode: mode, p_variant: variant || "", p_side: side, p_level: mode === "coop" ? level : null, p_name: name,
  })));
}
export const joinMatch = async (sb, id, name) => one(await take(sb.rpc("board_join", { p_id: id, p_name: name })));
export const sendMoves = async (sb, id, version, moves, result) =>
  one(await take(sb.rpc("board_move", { p_id: id, p_version: version, p_moves: moves, p_result: result ?? null })));
export const resign = async (sb, id) => one(await take(sb.rpc("board_resign", { p_id: id })));
export const draw = async (sb, id, action) => one(await take(sb.rpc("board_draw", { p_id: id, p_action: action })));
export const cancelMatch = (sb, id) => take(sb.rpc("board_cancel", { p_id: id }));
