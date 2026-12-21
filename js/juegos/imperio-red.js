// Imperio en línea: salas por PostgREST y funciones de juego_imperio.sql; órdenes por un canal privado de Broadcast.
// Cada mensaje lleva las órdenes de los últimos turnos del jugador (por si se pierde alguno) y, mientras la partida
// espera, se repite cada segundo. Los turnos con órdenes se guardan además en imperio_turns: con ellos se rehace la
// partida al volver a entrar, y de ahí se sacan los que falten si el canal pierde varios mensajes seguidos.
const MATCH = "id,host_id,code,status,size,map_type,pop_limit,time_limit,speed,seed,version,result,created_at,updated_at,started_at";
const SEATS = "seat,kind,user_id,name,civ,team,level";
export const missingTable = (error) => ["42P01", "PGRST205", "PGRST202", "42883"].includes(error?.code);

// The installed RPCs use Spanish error messages. Localize them for the game
// while preserving the database error code used to detect optional migrations.
const ERROR_MESSAGES = {
  "Elige una civilización.": "Choose a civilization.",
  "En línea hacen falta al menos dos viajeros (contra la máquina sola se juega sin conexión).": "Online matches require at least two human players. Play against AI offline.",
  "Esa partida ya empezó o no existe.": "That match has started or no longer exists.",
  "Ese puesto es de la máquina.": "That seat belongs to the AI.",
  "Ese puesto no existe.": "That seat does not exist.",
  "Ese puesto ya está ocupado.": "That seat is already taken.",
  "Faltan los puestos.": "Player seats are missing.",
  "Hace falta al menos dos equipos.": "At least two teams are required.",
  "No juegas en esa partida.": "You are not in that match.",
  "Quedan puestos libres: espera a que se sienten o dáselos a la máquina.": "Fill every open seat with a player or AI.",
  "Solo el anfitrión cambia una partida que no ha empezado.": "Only the host can edit a match that has not started.",
  "Solo el anfitrión puede empezar la partida.": "Only the host can start the match.",
  "Solo los viajeros pueden crear partidas.": "Only members can create matches.",
  "Solo los viajeros pueden jugar.": "Only members can play.",
  "Solo los viajeros pueden unirse.": "Only members can join.",
  "Tipo de puesto no válido.": "Invalid seat type.",
  "Una partida es de 2 a 8 jugadores.": "Matches support 2–8 players.",
};
async function take(query) {
  const { data, error } = await query;
  if (error) throw { ...error, message: ERROR_MESSAGES[error.message] || error.message };
  return data;
}
const one = (data) => (Array.isArray(data) ? data[0] : data);
const sortSeats = (row) => { if (row?.imperio_seats) row.imperio_seats.sort((a, b) => a.seat - b.seat); return row; };

export async function listMatches(sb) {
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const rows = await take(sb.from("imperio_matches").select(`${MATCH},imperio_seats(${SEATS})`)
    .gt("updated_at", since).order("updated_at", { ascending: false }).limit(30));
  return rows.map(sortSeats);
}
export async function expandedMaps(sb) {
  const { error } = await sb.from("imperio_matches").select("ruleset").limit(1);
  if (!error) return true;
  if (["42703","PGRST204"].includes(error.code) || /ruleset/i.test(error.message || "")) return false;
  throw error;
}
export async function getMatch(sb, id) {
  return sortSeats(one(await take(sb.from("imperio_matches").select(`${MATCH},imperio_seats(${SEATS})`).eq("id", id).limit(1))) ?? null);
}
const cfgArgs = (c) => ({ p_size: c.size, p_map: c.mapType, p_pop: c.popLimit, p_time: c.timeLimit, p_speed: c.speed || 1 });
export const createMatch = async (sb, cfg, seats, name) => one(await take(sb.rpc("imperio_create", { ...cfgArgs(cfg), p_seats: seats, p_name: name })));
export const updateMatch = async (sb, id, cfg, seats, name) => one(await take(sb.rpc("imperio_update", { p_match: id, ...cfgArgs(cfg), p_seats: seats, p_name: name })));
export const joinMatch = async (sb, id, seat, name, civ) => one(await take(sb.rpc("imperio_join", { p_match: id, p_seat: seat, p_name: name, p_civ: civ })));
export const leaveMatch = (sb, id) => take(sb.rpc("imperio_leave", { p_match: id }));
export const startMatch = async (sb, id) => one(await take(sb.rpc("imperio_start", { p_match: id })));
export const finishMatch = (sb, id, result) => take(sb.rpc("imperio_finish", { p_match: id, p_result: result }));

// Órdenes guardadas (para volver a entrar). Vienen de 1000 en 1000.
export async function history(sb, id, fromTurn = 0, toTurn = 2147483647) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = await take(sb.from("imperio_turns").select("turn,seat,cmds").eq("match_id", id)
      .gte("turn", fromTurn).lte("turn", toTurn).order("turn").order("seat").range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out.map((r) => ({ p: r.seat, turn: r.turn, cmds: r.cmds }));
}

// Canal de la partida. seat: el puesto propio (= número de jugador en la simulación).
export function connect(sb, match, seat, { host }) {
  const topic = `imperio:${match.id}`;
  const channel = sb.channel(topic, { config: { private: true, broadcast: { ack: false, self: false } } });
  const listeners = [];
  const recent = [];            // últimos turnos propios: [turno, órdenes, huella]
  const latest = new Map();     // puesto -> turno más alto recibido
  let ready = false;
  let closed = false;
  let lastSend = 0;
  const deliver = (m) => { for (const fn of listeners) fn(m); };

  channel.on("broadcast", { event: "t" }, ({ payload }) => {
    if (closed || !payload || !Number.isInteger(payload.p) || !Array.isArray(payload.b)) return;
    for (const item of payload.b.slice(0, 8)) {
      if (!Array.isArray(item) || !Number.isInteger(item[0])) continue;
      const [turn, cmds, h] = item;
      if (turn > (latest.get(payload.p) ?? -1)) latest.set(payload.p, turn);
      deliver({ p: payload.p, turn, cmds: Array.isArray(cmds) ? cmds : [], h: Array.isArray(h) ? h : null });
    }
  });
  channel.on("broadcast", { event: "a" }, ({ payload }) => {
    if (!closed && payload?.cmd && typeof payload.cmd === "object") deliver({ ask: payload.cmd, p: payload.p });
  });
  channel.subscribe((status) => { ready = !closed && status === "SUBSCRIBED"; });

  const broadcast = (event, payload) => {
    if (closed || !ready) return;
    Promise.resolve(channel.send({ type: "broadcast", event, payload })).catch(() => {});
  };
  const flush = () => {
    if (!recent.length) return;
    lastSend = Date.now();
    broadcast("t", { p: seat, b: recent.slice(-4) });
  };
  // mientras la partida espera, se repite el último paquete (y así quien vuelve sabe por qué turno vamos)
  const beat = setInterval(() => { if (Date.now() - lastSend > 900) flush(); }, 1000);

  return {
    isHost: host,
    history: null,
    historyUntil: -1,
    latest,
    ready: () => ready,
    onMessage(fn) { listeners.push(fn); },
    send(turn, cmds, h) {
      recent.push([turn, cmds, h || null]);
      if (recent.length > 8) recent.shift();
      flush();
      if (cmds.length) {
        const save = () => sb.rpc("imperio_send", { p_match: match.id, p_turn: turn, p_cmds: cmds });
        Promise.resolve(save()).then((r) => r?.error && setTimeout(() => save(), 1500)).catch(() => setTimeout(() => save(), 1500));
      }
    },
    ask(cmd) { broadcast("a", { p: seat, cmd }); },
    // Relleno desde la base de datos de los turnos que faltan de un jugador que ya va por delante.
    async fill(p, fromTurn, toTurn) {
      const rows = await history(sb, match.id, fromTurn, toTurn);
      const got = new Set(rows.filter((r) => r.p === p).map((r) => r.turn));
      for (const r of rows) if (r.p === p) deliver(r);
      for (let t = fromTurn; t <= toTurn; t++) if (!got.has(t)) deliver({ p, turn: t, cmds: [], h: null });
    },
    close() {
      closed = true;
      clearInterval(beat);
      sb.removeChannel(channel);
    },
  };
}

// Configuración de la simulación a partir de una sala.
export function settingsOf(row) {
  let ai = 0;
  return {
    seed: row.seed, size: row.size, mapType: row.map_type, popLimit: row.pop_limit, timeLimit: row.time_limit, speed: row.speed || 1,
    hostSeat: row.imperio_seats.find(s => s.user_id === row.host_id)?.seat ?? 0,
    players: row.imperio_seats.map((s) => ({
      name: s.kind === "human" ? s.name || "Player" : `AI ${++ai}`, civ: s.civ, team: s.team,
      kind: s.kind === "human" ? "human" : "ai", level: s.level || "normal",
    })),
  };
}
