import { state, ctx } from "./state.js";
import { esc, toast } from "./util.js";
import { getName } from "./store.js";

export const SOCIAL_GAMES = { batalla: "Batalla de fotos", bolsa: "Bolsa de valores", bingo: "Bingo del viaje", dibujos: "Álbum de dibujos", turno: "Turno Cero" };
export const isSocial = (message) => ["encuesta", "invitacion"].includes(message.kind) && Boolean(message.social);
const sb = () => ctx.store?.sb;
const me = () => ctx.store?.user?.id;
export const socialAvailable = () => Boolean(sb() && me() && state.member && !state.offline);

const fmtDay = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const fmtTime = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function eventLine(social) {
  if (social.game) return [SOCIAL_GAMES[social.game], social.room && "Sala cooperativa"].filter(Boolean).join(" · ");
  const date = new Date(social.day ? `${social.day}T12:00Z` : social.time);
  const when = Number.isNaN(date.getTime()) ? "" : social.day
    ? fmtDay.format(date) + (social.hour ? ` · ${social.hour.slice(0, 5)}` : "") : fmtTime.format(date);
  return [when, social.place].filter(Boolean).join(" · ");
}

export function socialHtml(message, time, options = "") {
  const mine = message.user_id === me(), data = message.social;
  const isPoll = message.kind === "encuesta";
  const answers = Object.values(data.answers || {});
  const picked = data.answers?.[me()]?.choice;
  const voters = isPoll || message.to_users?.includes(me());
  const closed = Boolean(data.closed_at);
  const pending = mine && !isPoll ? Object.entries(data.people).filter(([id]) => !data.answers[id]).map(([, name]) => name) : [];
  const id = esc(message.id);
  const summary = isPoll ? `${answers.length} ${answers.length === 1 ? "voto" : "votos"}`
    : `Respuestas ${answers.length}/${Object.keys(data.people).length}`;
  const context = eventLine(data);
  return `<article class="chat-social ${isPoll ? "poll" : "invite"}" data-mid="${id}" tabindex="-1">
    <header>${options}<small>${isPoll ? "Encuesta" : "Invitación"} · ${mine ? "Tú" : esc(message.name)}</small>
      <strong>${esc(message.body)}</strong>${context ? `<p>${esc(context)}</p>` : ""}</header>
    <div class="chat-social-options">${data.choices.map((label, choice) => {
      const votes = answers.filter((answer) => answer.choice === choice);
      const pct = answers.length ? Math.round(votes.length * 100 / answers.length) : 0;
      const contents = `<span>${esc(label)}</span><b>${votes.length}${isPoll && answers.length ? ` · ${pct}%` : ""}</b>`;
      return `<div class="chat-social-option" style="--vote:${isPoll ? pct : votes.length / Object.keys(data.people).length * 100}%">
        ${voters && !closed ? `<button type="button" data-chat="social-answer" data-id="${id}" data-choice="${choice}" aria-pressed="${picked === choice}">${contents}</button>` : `<div>${contents}</div>`}
        ${votes.length && (mine || !isPoll) ? `<small>${esc(votes.map((a) => a.name).join(", "))}</small>` : ""}</div>`;
    }).join("")}</div>
    <footer><span>${esc(summary)}${closed ? " · Cerrada" : ""} · ${esc(time)}</span>
      ${picked !== undefined ? `<small>Tu respuesta · ${esc(data.choices[picked])}</small>` : ""}
      ${pending.length ? `<small>Pendientes · ${esc(pending.join(", "))}</small>` : ""}
      <div class="chat-social-actions">
        ${data.activity || data.game ? `<button type="button" class="btn small" data-chat="social-link" data-id="${id}">${data.activity ? "Ver plan" : data.room ? "Entrar en la sala" : "Abrir juego"}</button>` : ""}
        ${mine && !closed ? `<button type="button" class="link-btn" data-chat="social-close" data-id="${id}">${isPoll ? "Cerrar encuesta" : "Cerrar confirmaciones"}</button>` : ""}
        ${mine ? `<button type="button" class="link-btn" data-chat="delete" data-id="${id}">Borrar</button>` : ""}
      </div></footer>
  </article>`;
}

const missing = (error) => ["42883", "PGRST202", "PGRST205"].includes(error?.code);
async function rpc(name, args = {}) {
  if (!socialAvailable()) throw new Error("Inicia sesión como viajero y comprueba la conexión.");
  const { data, error } = await sb().rpc(name, args);
  if (error) throw missing(error) ? new Error("Falta activar «Invitaciones y encuestas» en Supabase. Está en Ajustes → Estado de la base de datos.") : error;
  return name === "chat_social_people" || !Array.isArray(data) ? data : data[0];
}

export async function socialAction(action, message, choice) {
  if (action === "social-link") {
    if (message.social.activity) return ctx.actions.openChatPlan(message.social.activity);
    return ctx.actions.openChatGame(message.social.game, message.social.room);
  }
  if (action === "social-close") {
    if (!confirm(message.kind === "encuesta" ? "¿Cerrar la encuesta?" : "¿Cerrar las confirmaciones?")) return;
    return rpc("chat_social_close", { p_id: message.id });
  }
  return rpc("chat_social_answer", { p_id: message.id, p_choice: Number(choice), p_name: getName() || "Viajero" });
}

const field = (name, label, attributes = "") => `<label>${label}<input name="${name}" ${attributes}></label>`;
const option = (value, label, selected = false) => `<option value="${esc(value)}" ${selected ? "selected" : ""}>${esc(label)}</option>`;
const modes = { event: "Evento nuevo", plan: "Plan del itinerario", game: "Juego" };

export function openSocial({ kind = "invitacion", activity, game, room } = {}) {
  if (!socialAvailable()) return toast("Inicia sesión como viajero y comprueba la conexión.");
  if (document.querySelector(".chat-social-dialog[open]")) return;
  const isPoll = kind === "encuesta", fixed = Boolean(activity || game);
  const title = isPoll ? "Nueva encuesta" : "Invitar a viajeros";
  const activities = [...state.activities].sort((a, b) => a.day.localeCompare(b.day) || (a.start_time || "").localeCompare(b.start_time || ""));
  const selectedPlan = activities.find((a) => a.id === activity);
  if (activity && !selectedPlan) return toast("Ese plan ya no está en el itinerario.");
  const dialog = Object.assign(document.createElement("dialog"), { className: "chat-social-dialog" });
  dialog.setAttribute("aria-label", title);
  dialog.innerHTML = `<form autocomplete="off">
    <header><h2>${title}</h2><button type="button" class="icon-btn" data-social="close" aria-label="Cerrar">×</button></header>
    ${isPoll ? `${field("title", "Pregunta", 'maxlength="120" required placeholder="¿Dónde cenamos?"')}
      <fieldset><legend>Opciones</legend><div data-options></div><button type="button" class="link-btn" data-social="option">+ Añadir opción</button></fieldset>
      <p class="hint">Todos los viajeros pueden votar y cambiar su voto. Los votos son visibles.</p>`
      : `${fixed ? `<p class="social-target">${esc(selectedPlan?.title || SOCIAL_GAMES[game])}${room ? " · Sala cooperativa" : ""}</p>` :
        `<label>Invitar a<select name="mode">${Object.entries(modes).map(([id, label]) => option(id, label)).join("")}</select></label>
        <fieldset data-mode="event">${field("title", "Evento", 'maxlength="120" required placeholder="Paseo por la playa"')}
          ${field("time", "Fecha y hora", 'type="datetime-local" required')}${field("place", "Lugar (opcional)", 'maxlength="120"')}</fieldset>
        <fieldset data-mode="plan" hidden disabled><label>Plan<select name="activity" required>
          ${option("", "Elige un plan")}${activities.map((a) => option(a.id, `${a.day} · ${a.title}`)).join("")}</select></label></fieldset>
        <fieldset data-mode="game" hidden disabled><label>Juego<select name="game">${Object.entries(SOCIAL_GAMES).map(([id, label]) => option(id, label)).join("")}</select></label></fieldset>`}
        <fieldset><legend>Viajeros</legend><div data-people><p class="hint">Cargando viajeros…</p></div></fieldset>`}
    <p class="social-error" role="alert" hidden></p>
    <footer><button type="button" class="btn" data-social="close">Cancelar</button>
      <button class="btn primary" type="submit" ${isPoll ? "" : "disabled"}>${isPoll ? "Publicar encuesta" : "Enviar invitación"}</button></footer>
  </form>`;
  const request = crypto.randomUUID();
  const form = dialog.querySelector("form"), send = form.querySelector('[type="submit"]'), error = form.querySelector(".social-error");
  const options = form.querySelector("[data-options]");
  const selected = () => [...form.querySelectorAll('input[name="traveller"]:checked')].map((node) => node.value);
  function addOption() {
    const count = options.childElementCount + 1;
    options.insertAdjacentHTML("beforeend", field("choice", `Opción ${count}`, `maxlength="80"${count <= 2 ? " required" : ""}`));
    if (count === 8) form.querySelector('[data-social="option"]').hidden = true;
  }
  if (isPoll) { addOption(); addOption(); }
  let busy = false;
  const showError = (message) => {
    error.textContent = message || "No se pudo guardar. Inténtalo de nuevo.";
    error.hidden = false;
  };

  form.addEventListener("click", (event) => {
    const action = event.target.closest("[data-social]")?.dataset.social;
    if (action === "close" && !busy) dialog.close();
    if (action === "option") { addOption(); options.lastElementChild.querySelector("input").focus(); }
  });
  form.addEventListener("change", (event) => {
    if (event.target.name === "mode") {
      for (const section of form.querySelectorAll("[data-mode]")) {
        section.disabled = section.hidden = event.target.value !== section.dataset.mode;
      }
    }
    if (!isPoll) send.disabled = busy || !selected().length;
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || (!isPoll && !selected().length)) return;
    busy = send.disabled = true;
    const user = me();
    error.hidden = true;
    try {
      const values = new FormData(form);
      let details = {};
      if (!isPoll) {
        if (activity || values.get("mode") === "plan") details = { activity: activity || values.get("activity") };
        else if (game || values.get("mode") === "game") details = { game: game || values.get("game"), ...(room ? { room } : {}) };
        else details = { time: new Date(values.get("time")).toISOString(), place: values.get("place") };
      }
      const row = await rpc("chat_social_create", { p_id: request, p_kind: kind,
        p_title: values.get("title") || SOCIAL_GAMES[details.game] || "", p_name: getName() || "Viajero",
        p_options: isPoll ? values.getAll("choice").map((choice) => choice.trim()).filter(Boolean) : null,
        p_to: isPoll ? null : selected(), p_details: details });
      dialog.close();
      if (user === me()) ctx.actions.postChatSocial(row);
    } catch (err) {
      showError(err.message);
    } finally {
      busy = false;
      send.disabled = !isPoll && !selected().length;
    }
  });
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  if (!isPoll) {
    rpc("chat_social_people").then((people) => {
      if (!dialog.open) return;
      const others = people.filter((person) => person.id !== me());
      form.querySelector("[data-people]").innerHTML = others.length
        ? others.map((person) => `<label><input type="checkbox" name="traveller" value="${esc(person.id)}"><span>${esc(person.name)}</span></label>`).join("")
        : '<p class="hint">Todavía no hay otros viajeros con una sesión registrada.</p>';
    }).catch((err) => {
      form.querySelector("[data-people]").innerHTML = "";
      showError(err.message);
    });
  }
}
