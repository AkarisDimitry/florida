// Salas por PostgREST; estado y mandos por Broadcast privado de Supabase.
const FIELDS = "id,code,host_id,duration,seed,started_at,expires_at";
const PLAYERS = "user_id,name,gear,joined_at";
export const noRoomsSql = (error) => ["42P01", "PGRST205"].includes(error?.code);

async function take(result) {
  const { data, error } = await result;
  if (error) throw error;
  return data;
}

export async function listRooms(sb) {
  return take(sb.from("turno_rooms").select(`${FIELDS},turno_players(${PLAYERS})`)
    .order("started_at", { ascending: true, nullsFirst: true }).limit(12));
}

function rpcRoom(sb, func, args) {
  return take(sb.rpc(func, args)).then((data) => Array.isArray(data) ? data[0] : data);
}

export const createRoom = (sb, name, gear, duration) => rpcRoom(sb, "turno_create", { p_name: name, p_gear: gear, p_duration: duration });
export const joinRoom = (sb, code, name, gear) => rpcRoom(sb, "turno_join", { p_code: code, p_name: name, p_gear: gear });
export const startRoom = (sb, room) => rpcRoom(sb, "turno_start", { p_room: room });
export const leaveRoom = (sb, room) => take(sb.rpc("turno_leave", { p_room: room }));

export async function getRoom(sb, id) {
  const data = await take(sb.from("turno_rooms").select(`${FIELDS},turno_players(${PLAYERS})`).eq("id", id).limit(1));
  return data[0] ?? null;
}

export function connectMatch(sb, room, roster, me, { onFrame, onInput }) {
  const host = room.host_id === me;
  const base = `turno:${room.id}`;
  const links = [];
  let closed = false;

  function listen(topic, event, handler) {
    const channel = sb.channel(topic, { config: { private: true, broadcast: { ack: false, self: false } } });
    const link = { channel, ready: false };
    links.push(link);
    if (handler) channel.on("broadcast", { event }, ({ payload }) => {
      if (!closed && payload && typeof payload === "object") handler(payload);
    });
    channel.subscribe((status) => { link.ready = !closed && status === "SUBSCRIBED"; });
    return link;
  }

  const snapshots = listen(base, "frame", host ? null : onFrame);
  const controls = host
    ? null
    : listen(`${base}:${me}`, "input");
  if (host) for (const guest of roster) if (guest.user_id !== me) {
    listen(`${base}:${guest.user_id}`, "input", (input) => onInput(guest.user_id, input));
  }
  const send = (link, event, payload) => {
    if (!closed && link?.ready) Promise.resolve(link.channel.send({ type: "broadcast", event, payload })).catch(() => {});
  };

  return {
    ready: () => !closed && snapshots.ready && (host || controls.ready),
    frame: (value) => send(snapshots, "frame", value),
    input: (value) => send(controls, "input", value),
    close() {
      closed = true;
      for (const { channel } of links) sb.removeChannel(channel);
    },
  };
}
