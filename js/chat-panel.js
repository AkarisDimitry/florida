// La búsqueda trabaja sobre la conversación cargada. Pedir otra página conserva los filtros.
import { klipyItem } from "./chat-klipy.js";
import { icon } from "./icons.js";
import { esc, toast } from "./util.js";

const filters = [
  ["all", "Todo", () => true],
  ["saved", "Guardados", (m, saved) => saved.has(m.id)],
  ["photo", "Fotos", (m) => m.attached_photo || m.journey?.type==="album"],
  ["video", "Videos", (m) => m.journey?.type==="video"],
  ["art", "Stickers y GIFs", (m) => m.media_id || klipyItem(m.body?.split("\n")[0]) || /^(🎨 Sticker|🎞️ GIF) · /.test(m.body)],
  ["link", "Enlaces", (m) => /https?:\/\//i.test(m.body)],
  ["audio", "Audios", (m) => m.attached_audio],
  ["poll", "Encuestas", (m) => m.kind === "encuesta"],
  ["event", "Invitaciones", (m) => m.kind === "invitacion"],
  ["alert", "Alertas", (m) => m.kind === "alerta"],
];
const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function matchingMessages(messages, saved, filter, query) {
  const test = (filters.find(([id]) => id === filter) || filters[0])[2];
  const terms = fold(query).trim().split(/\s+/);
  return messages.filter((m) => {
    if (!test(m, saved)) return false;
    const source = fold([m.name, m.body, m.social?.place, ...(m.social?.choices ?? [])].join(" "));
    return terms.every((word) => source.includes(word));
  }).reverse();
}

const actions = [
  ["camera", "camera", "Cámara"], ["gallery", "images", "Galería"], ["fun", "sparkle", "Diversión"], ["reel", "play", "Reel o Short"],
  ["location", "pin", "Ubicación"], ["invite", "calendarPlus", "Invitar"], ["poll", "poll", "Encuesta"], ["alert-open", "alert", "Alerta"],
];

export function toolsHtml() {
  return `<div class="chat-tools" id="chat-tools" role="group" aria-label="Compartir en el chat" hidden>
    <div class="chat-shortcuts">${actions.map(([action, graphic, label]) =>
      `<button type="button" class="chat-tool" data-chat="${action}"><span>${icon(graphic, 23)}</span>${label}</button>`).join("")}</div>
    <div class="trip-tools" hidden><button type="button" data-chat="live-share">${icon("locate",19)} En vivo</button>
      <button type="button" data-chat="record-video">${icon("play",18)} Videomensaje</button></div>
    <button type="button" class="look-tool" data-chat="personalize" aria-haspopup="dialog">${icon("sparkle",19)} Personalizar chat ${icon("chevronR",16)}</button>
    <div class="chat-phrases" role="group" aria-label="Frases rápidas">
      ${["Voy en camino", "Ya llegué", "¿Dónde están?"].map((t) => `<button type="button" data-chat="phrase" data-text="${t}">${t}</button>`).join("")}
    </div>
  </div>`;
}

const header = (title) => `<div class="dialog-head"><h2 id="chat-panel-title">${title}</h2>
  <button type="button" class="icon-btn" data-chat="panel-close" aria-label="Cerrar">${icon("x")}</button></div>`;

export function openPanel(panel, title, html) {
  panel.className = "chat-panel";
  panel.innerHTML = header(title) + html;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}

export function messageOptions(panel, m, saved, mine, snippet, reactions, shared = false, art = false) {
  const option = (action, ico, label) => `<button type="button" data-chat="${action}" data-id="${esc(m.id)}">${icon(ico)}${label}</button>`;
  panel.className = "chat-panel";
  panel.innerHTML = `${header("Mensaje")}
    <p class="chat-excerpt"><strong>${esc(mine ? "Tú" : m.name)}</strong> ${esc(snippet)}</p>
    ${reactions}
    <div class="chat-choices">
      ${m.kind === "texto" ? option("reply", "reply", "Responder") : ""}
      ${m.kind==="texto" ? option("reply-meme","images","Responder con meme") : ""}
      ${m.kind==="texto" && m.body && !art && !m.journey ? option("plan-message","calendarPlus","Convertir en plan") : ""}
      ${shared && m.kind === "texto" ? option("pin", "pushpin", m.pinned_at ? "Desfijar para todos" : "Fijar para todos") : ""}
      ${shared && mine && m.kind === "texto" && !art ? option("edit", "edit", "Editar mensaje") : ""}
      ${shared && mine && m.kind === "texto" ? option("reads", "conversation", "Ver lecturas") : ""}
      ${option("save", saved ? "star" : "bookmark", saved ? "Quitar de guardados" : "Guardar en este dispositivo")}
      ${m.body ? option("copy", "copy", "Copiar texto") : ""}
      ${option("copy-link", "share", "Copiar enlace al mensaje")}
      ${mine && m.kind === "texto" ? option("delete", "trash", "Borrar mensaje") : ""}
    </div>`;
  panel.showModal();
}

export function searchChat(panel, { state, label, snippet, loadMore, loadSaved, go }) {
  panel.className = "chat-panel chat-find";
  panel.innerHTML = `${header("Buscar en el chat")}
    <label class="chat-search-field">${icon("search")}<input type="search" autocomplete="off" placeholder="Palabras o persona" aria-label="Palabras o persona" autofocus></label>
    <div class="chat-filters" role="group" aria-label="Filtrar mensajes">${filters.map(([id, name]) =>
      `<button type="button" data-filter="${id}" aria-pressed="${id === "all"}">${id === "saved" ? icon("bookmark", 15) : ""}${name}</button>`).join("")}</div>
    <small role="status"></small><div class="chat-results"></div>`;
  const field = panel.querySelector("input"), results = panel.querySelector(".chat-results");
  const status = panel.querySelector('[role="status"]');
  let mode = "all", busy = false, limit = 40;
  const render = () => {
    const rows = matchingMessages(state.messages, state.saved, mode, field.value);
    status.textContent = busy ? "Buscando…" : rows.length ? `${rows.length} ${rows.length === 1 ? "resultado" : "resultados"}` :
      mode === "saved" && !state.saved.size ? "Tocá ⋯ en un mensaje para guardarlo aquí." : "Sin resultados en los mensajes disponibles.";
    results.innerHTML = rows.slice(0, limit).map((m) => `<button type="button" data-result="${esc(m.id)}">
      <span><strong>${esc(m.name)}</strong><small>${esc(label(m))}</small></span>
      <span>${state.saved.has(m.id) ? icon("star", 14) : ""}${esc(snippet(m))}</span></button>`).join("") +
      (!busy && (rows.length > limit || state.hasMore && mode !== "saved") ? `<button class="chat-more" type="button" data-older>${rows.length > limit ? "Más resultados" : "Buscar en mensajes anteriores"}</button>` : "");
  };
  field.oninput = () => { limit = 40; render(); results.scrollTop = 0; };
  panel.onclick = async (event) => {
    const btn = event.target.closest("button");
    if (!btn || busy) return;
    if (btn.dataset.result) {
      panel.close();
      go(btn.dataset.result);
      return;
    }
    let fetch = null;
    if (btn.dataset.filter) {
      mode = btn.dataset.filter;
      limit = 40;
      results.scrollTop = 0;
      for (const b of panel.querySelectorAll("[data-filter]")) b.setAttribute("aria-pressed", String(b === btn));
      if (mode === "saved") fetch = loadSaved;
    } else if (btn.hasAttribute("data-older")) {
      if (limit >= matchingMessages(state.messages, state.saved, mode, field.value).length) fetch = loadMore;
      limit += 40;
    } else return;
    if (fetch) {
      busy = true;
      render();
      try { await fetch(); }
      catch { toast("No se pudo consultar el historial. Revisá la conexión."); }
      busy = false;
    }
    if (panel.contains(results)) render();
  };
  panel.onclose = () => { panel.onclick = panel.onclose = null; };
  render();
  panel.showModal();
}
