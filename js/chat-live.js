// Funciones compartidas de la parte chat_comunidad. El chat básico sigue funcionando sin ella.
import { esc, toast } from "./util.js";
import { icon } from "./icons.js";

const dialogHead = (title) => `<div class="dialog-head"><h2 id="chat-extra-title">${esc(title)}</h2>
  <button type="button" class="icon-btn" data-extra-close aria-label="Cerrar">${icon("x")}</button></div>`;

const cleanups = new WeakMap();
export function showExtra(dialog, title, html, close) {
  cleanups.get(dialog)?.();
  cleanups.set(dialog, close);
  dialog.innerHTML = dialogHead(title) + html;
  dialog.querySelector("[data-extra-close]").onclick = () => dialog.close();
  dialog.onclose = () => {
    // Un cierre pendiente de la vista anterior no debe desmontar la historia siguiente.
    if (dialog.open) return;
    cleanups.get(dialog)?.();
    cleanups.delete(dialog);
    dialog.replaceChildren();
  };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

export function mentionText(body, linkify) {
  return linkify(esc(body).replace(/(^|[\s(])(@[\p{L}\p{N}_]+)/gu, "$1<mark>$2</mark>"));
}

export function liveChat({ state, db, q, current, offline, update, media, afterInput, stick }) {
  const local = state.local;
  const mine = local.owner;
  const active = () => current(local);
  const visible = () => active() && state.visible && !document.hidden;
  const dialog = q("#chat-extra");
  const field = q("#chat-input");
  const menu = q("#chat-mentions");
  const pins = new Map(), receipts = new Map(), activity = new Map();
  const received = new Set(), seen = new Set(), waiting = new Set();
  let people = [], channel, observer, mutations, timer, sendTimer, readTimer, idle, online, syncing;
  let action = "", lastAction = 0, lastSync = 0, lastNames = 0;
  const name = (id) => people.find((p) => p.id === id)?.name || "Viajero";
  const label = (m) => `${m.name} · ${m.body || (m.attached_photo ? "Foto" : "Audio")}`;
  const requireOnline = () => {
    if (online && !offline()) return true;
    toast(offline() ? "Esta acción necesita conexión." : "Falta activar Chat de la familia en Supabase.");
    return false;
  };
  function suggest() {
    const match = field.value.slice(0, field.selectionStart).match(/(?:^|[\s(])@([\p{L}\p{N}_]*)$/u);
    const candidates = match && online && document.activeElement === field ?
      people.filter((p) => p.id !== mine && p.handle.startsWith(match[1].toLowerCase())) : [];
    menu.hidden = !candidates.length;
    menu.innerHTML = candidates.map((p) => `<button type="button" data-chat="mention" data-id="${esc(p.id)}">
      <strong>${esc(p.name)}</strong> @${esc(p.handle)}</button>`).join("");
  }
  function choose(id) {
    const p = people.find((item) => item.id === id);
    const end = field.selectionStart, start = field.value.lastIndexOf("@", end - 1);
    if (!p || start < 0) return;
    if (field.value.length - end + start + p.handle.length + 2 > field.maxLength) return toast("El texto es demasiado largo.");
    field.setRangeText("@" + p.handle + " ", start, end, "end");
    field.focus();
    afterInput();
    suggest();
  }
  function typing(next) {
    if (next && (!visible() || !online || offline())) return;
    if (next === action && (!next || Date.now() - lastAction < 2600)) return;
    action = next;
    lastAction = Date.now();
    if (active() && online && !offline()) db.rpc("chat_activity_set", { p_action: action }).then(() => {});
  }
  function input() {
    suggest();
    typing(field.value.trim() ? "escribe" : "");
    clearTimeout(idle);
    idle = setTimeout(() => typing(""), 4000);
  }
  function stop() {
    clearTimeout(idle);
    menu.hidden = true;
    typing("");
  }
  function paintActivity() {
    const lines = [];
    for (const [id, row] of activity) {
      if (!row.action || Date.parse(row.updated_at) + 7000 < Date.now()) activity.delete(id);
      else if (id !== mine) lines.push(name(id) + (row.action === "graba" ? " está grabando un audio…" : " está escribiendo…"));
    }
    const box = q("#chat-typing"), text = lines.join(" · ");
    if (text !== box.textContent) stick(() => { box.hidden = !text; box.textContent = text; });
  }

  function paintPins() {
    const area = q("#chat-pins");
    const items = [...pins.values()].sort((a,b) => Date.parse(b.pinned_at) - Date.parse(a.pinned_at));
    stick(() => {
      area.hidden = !items.length;
      area.innerHTML = items.map((m, i) => `<button type="button" data-chat="pin-open" data-id="${esc(m.id)}">
        ${icon("pushpin",16)}<b>Fijado${items.length>1 ? " "+(i+1)+"/"+items.length : ""}</b><span>${esc(label(m))}</span></button>`).join("");
    });
  }
  function trackPin(m) {
    if (m.pinned_at) pins.set(m.id,m);
    else if (!pins.delete(m.id)) return;
    paintPins();
  }
  async function pin(m) {
    if (!requireOnline()) return;
    const {data,error} = await db.rpc("chat_pin",{p_id:m.id,p_pin:!m.pinned_at});
    if (!active()) return;
    if (error) return toast("No se pudo cambiar el mensaje fijado.");
    update(data);
  }
  function edit(m) {
    if (!requireOnline() || m.user_id !== mine) return;
    const previous = m.edited_at ?? null;
    showExtra(dialog, "Editar mensaje", `<textarea rows="4" maxlength="1000" aria-label="Texto corregido" autofocus>${esc(m.body)}</textarea>
      <small role="status"></small><button class="btn primary" type="button" data-apply>Guardar cambios</button>`);
    const button = dialog.querySelector("[data-apply]"), text = dialog.querySelector("textarea");
    text.setSelectionRange(text.value.length,text.value.length);
    button.onclick = async () => {
      if (!text.value.trim()) return text.focus();
      button.disabled = true;
      const {data,error} = await db.rpc("chat_edit",{p_id:m.id,p_body:text.value.trim(),p_previous:previous});
      if (!active()) return;
      button.disabled = false;
      if (!error) update(data);
      if (!dialog.contains(button)) return;
      if (error) dialog.querySelector('[role="status"]').textContent = error.code==="P0001" ? error.message : "No se pudo guardar. Volvé a intentarlo.";
      else dialog.close();
    };
  }

  // El autor recibe el detalle. El lector solo informa filas visibles y sin diálogos encima.
  function receipt(row) {
    if (row.author_id !== mine) return;
    if (!receipts.has(row.message_id)) receipts.set(row.message_id,new Map());
    const previous = receipts.get(row.message_id).get(row.user_id);
    if (previous && (previous.read_at || !row.read_at)) return;
    receipts.get(row.message_id).set(row.user_id,row);
    const button = q(`[data-receipt="${CSS.escape(row.message_id)}"]`);
    if (button) button.outerHTML = receiptHtml(row.message_id);
  }
  function receiptHtml(id) {
    if (!online) return "";
    const all = [...(receipts.get(id)?.values() ?? [])];
    const count = all.filter((r) => r.read_at).length;
    const title = count ? "Leído por "+count : all.length ? "Recibido por "+all.length : "Enviado";
    return `<button type="button" data-chat="reads" data-id="${esc(id)}" data-receipt="${esc(id)}" aria-label="${title}" title="${title}" class="chat-check${count?" read":""}">${all.length?"✓✓":"✓"}${count ? " "+count : ""}</button>`;
  }
  async function details(id) {
    if (!requireOnline()) return;
    const { data, error } = await db.from("chat_receipts").select("*").eq("message_id",id);
    if (!active() || !state.visible || dialog.open) return;
    if (error) return toast("No se pudieron consultar las lecturas.");
    data.forEach(receipt);
    const time = (iso) => new Date(iso).toLocaleString("es",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
    showExtra(dialog,"Información del mensaje",data.length ? data.map((r) => `<div class="chat-excerpt"><strong>${esc(name(r.user_id))}</strong>
      Recibido · ${time(r.received_at)}${r.read_at ? "<br>Leído · "+time(r.read_at) : ""}</div>`).join("") : "<p>Enviado. Todavía no hay confirmaciones.</p>");
  }
  async function flush() {
    sendTimer = null;
    if (!active() || !online || offline()) return;
    for (const read of [true,false]) {
      const ids = [...waiting].filter((id) => seen.has(id) === read).slice(0,200);
      if (!ids.length) continue;
      ids.forEach((id) => waiting.delete(id));
      const {error} = await db.rpc("chat_receive",{p_ids:ids,p_read:read});
      if (!active()) return;
      if (error) { ids.forEach((id) => waiting.add(id)); return; }
    }
    if (waiting.size) schedule();
  }
  function schedule() {
    if (!sendTimer && waiting.size) sendTimer = setTimeout(flush,240);
  }
  function delivered() {
    if (!online || offline() || state.loading || state.failed) return;
    for (const row of state.messages) {
      if (row.kind !== "texto" || row.user_id === mine || received.has(row.id)) continue;
      received.add(row.id);
      waiting.add(row.id);
    }
    schedule();
  }
  const exposed = new Set();
  function checkRead() {
    clearTimeout(readTimer);
    if (!visible() || !online || offline() || !exposed.size || document.querySelector("dialog[open]")) return;
    readTimer = setTimeout(() => {
      if (!visible() || document.querySelector("dialog[open]")) return;
      for (const node of exposed) {
        if (!node.isConnected || !received.has(node.dataset.mid)) continue;
        const id = node.dataset.mid;
        observer.unobserve(node);
        exposed.delete(node);
        seen.add(id);
        waiting.add(id);
      }
      schedule();
    },600);
  }
  function watch(node) {
    if (!node.matches?.(".cmsg:not(.mine)") || seen.has(node.dataset.mid)) return;
    observer?.observe(node);
  }
  function observe() {
    if (!window.IntersectionObserver) return;
    observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting && e.intersectionRect.height >= .5 * Math.min(e.boundingClientRect.height,e.rootBounds?.height || Infinity)) exposed.add(e.target);
        else exposed.delete(e.target);
      }
      checkRead();
    },{root:q("#chat-list"),threshold:[0,.1,.25,.5,.75]});
    mutations = new MutationObserver((changes) => {
      for (const change of changes) {
        for (const node of change.removedNodes) if (node.nodeType===1) { observer.unobserve(node); exposed.delete(node); }
        change.addedNodes.forEach(watch);
      }
      delivered();
    });
    mutations.observe(q("#chat-list"),{childList:true});
    q("#chat-list").querySelectorAll(".cmsg").forEach(watch);
    document.addEventListener("close",checkRead,true);
  }

  function subscribe() {
    channel = db.channel("viaje-comunidad");
    for (const table of ["chat_receipts","chat_activity","chat_media"]) {
      channel.on("postgres_changes",{event:"*",schema:"public",table},(e) => {
        if (!active()) return;
        if (table === "chat_media") media.change(e.new,e.old);
        else if (table === "chat_receipts") receipt(e.new);
        else if (e.new?.user_id) { activity.set(e.new.user_id,e.new); paintActivity(); }
      });
    }
    channel.subscribe();
    observe();
    timer = setInterval(() => {
      if (!visible()) return;
      paintActivity();
      media.expire();
      if (state.recording) typing("graba");
    },1000);
  }
  async function sync(force=false) {
    if (offline() && !online && !state.loading) {
      for (const m of state.messages) if (m.pinned_at) pins.set(m.id,m);
      paintPins();
    }
    if (!active() || syncing || state.loading || offline()) return;
    syncing = true;
    try {
      if (!online || Date.now()-lastNames>120000) {
        if (online === false && Date.now()-lastNames<120000) return;
        const result = await db.rpc("chat_handles");
        if (!active()) return;
        lastNames = Date.now();
        if (result.error) {
          if (result.error.code === "PGRST202") online = false;
          return;
        }
        people = result.data || [];
        if (!online) {
          online = true;
          subscribe();
          media.enable();
          if (!state.visible) state.dirty = true;
          if (state.visible) for (const el of q("#chat-list").querySelectorAll(".mine.cmsg .cmeta time")) {
            el.insertAdjacentHTML("afterend",receiptHtml(el.closest("[data-mid]").dataset.mid));
          }
        }
      }
      delivered();
      checkRead();
      if (!visible() || (!force && Date.now()-lastSync<60000)) return;
      lastSync = Date.now();
      const [fixed, notices, actors] = await Promise.all([
        db.from("chat_messages").select("*").not("pinned_at","is",null).order("pinned_at",{ascending:false}).limit(100),
        db.from("chat_receipts").select("*").eq("author_id",mine).order("received_at",{ascending:false}).limit(500),
        db.from("chat_activity").select("*").gt("updated_at",new Date(Date.now()-7000).toISOString()),
        media.refresh(),
      ]);
      if (!active()) return;
      if (fixed.data) {
        pins.clear();
        for (const row of fixed.data) if (row.pinned_at) {
          pins.set(row.id,row);
          update(row);
        }
        for (const m of state.messages) if (m.kind==="texto") m.pinned_at = pins.get(m.id)?.pinned_at || null;
        paintPins();
      }
      notices.data?.forEach(receipt);
      for (const row of actors.data || []) activity.set(row.user_id,row);
      paintActivity();
    } finally { syncing = false; }
  }
  return {
    get enabled() { return !!online; },sync,input,typing,stop,suggest,choose,trackPin,delivered,edit,pin,receiptHtml,details,checkRead,
    destroy() {
      if (channel) db.removeChannel(channel);
      online = false;
      clearTimeout(idle);
      clearTimeout(sendTimer);
      clearTimeout(readTimer);
      clearInterval(timer);
      observer?.disconnect();
      mutations?.disconnect();
      document.removeEventListener("close",checkRead,true);
      dialog.close();
      for (const box of [menu,q("#chat-pins"),q("#chat-typing")]) { box.hidden = true; box.replaceChildren(); }
    },
  };
}
