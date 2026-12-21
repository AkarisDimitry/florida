// Datos de un viajero en este navegador. Los mensajes pendientes se guardan de uno en uno
// para que dos pestañas no puedan sobrescribirse la cola al enviar a la vez.
export function localChat(owner) {
  const prefix = `viaje.chat.${owner}.`;
  const keys = (part) => {
    try {
      return Object.keys(localStorage).filter((key) => key.startsWith(prefix + part));
    } catch { return []; }
  };
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback; }
    catch { return fallback; }
  };
  const write = (key, value) => {
    try {
      if (value === null) localStorage.removeItem(prefix + key);
      else localStorage.setItem(prefix + key, JSON.stringify(value));
      return true;
    } catch { return false; }
  };
  return {
    owner,
    read, write,
    enqueue(m) {
      const { id, user_id, name, body, created_at, reply_to, media_id } = m;
      return write("envio." + id, { id, user_id, name, body, created_at, reply_to, media_id, kind: "texto" });
    },
    queued: (id) => Boolean(read("envio." + id, null)),
    discard: (id) => write("envio." + id, null),
    pending: () => keys("envio.").map((k) => read(k.slice(prefix.length), null))
      .filter((m) => m && m.user_id === owner && m.kind === "texto" && m.body && m.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    snapshot(messages, acks, limit) {
      // Nunca serializar el borrador de un adjunto, enlaces firmados u objetos blob.
      const rows = messages.filter((m) => !m._queued && !m._pending && !m._failed).slice(-limit)
        .map(({ id, name, user_id, kind, body, created_at, reply_to, to_users, social, journey, media_id, edited_at, pinned_at, mention_ids, attached_photo, attached_audio }) =>
          ({ id, name, user_id, kind, body, created_at, reply_to, to_users, social, journey, media_id, edited_at, pinned_at, mention_ids, attached_photo, attached_audio }));
      const confirmations = rows.flatMap((m) => acks.get(m.id) ?? []);
      return write("recientes", { rows, confirmations });
    },
    clear() {
      for (const key of keys("")) write(key.slice(prefix.length), null);
    },
  };
}
