// Doble toque en cualquier miniatura de foto (Fotos, Plan, Álbum, chat): ❤️. Un toque solo la sigue abriendo, con una espera mínima
// para saber si viene el segundo. Dentro del visor ya lo hace dialogs.js.
import { likeOnce } from "./reacciones.js";
import { effectsAllowed } from "./chat-effects.js";

const PHOTOS = '[data-action="open-photo"], [data-chat="photo"], [data-chat="trip-photo"]';
const WAIT = 260;
let first = null; // { id, el, timer }

export function heartOn(el) {
  navigator.vibrate?.(12);
  if (!effectsAllowed()) return;
  const box = el.getBoundingClientRect(), heart = Object.assign(document.createElement("span"), { className: "heart-pop", textContent: "❤️" });
  heart.setAttribute("aria-hidden", "true");
  // Fuera de la miniatura: las listas se repintan al reaccionar y se llevarían el corazón.
  heart.style.cssText = `position:fixed;z-index:2000;left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px;font-size:${Math.max(40, Math.min(box.width, box.height, 150) * 0.6)}px`;
  document.body.append(heart);
  setTimeout(() => heart.remove(), 820);
}

export function initDoubleTap() {
  document.addEventListener("click", (event) => {
    const el = event.target.closest?.(PHOTOS);
    // detail 0: teclado, lector de pantalla o el clic que se repite más abajo.
    if (!el || !event.detail || !el.dataset.id) return;
    event.preventDefault();
    event.stopPropagation();
    const { id } = el.dataset;
    if (first?.id === id) {
      clearTimeout(first.timer);
      first = null;
      heartOn(el);
      likeOnce("photo", id);
      const message = el.closest("[data-mid]")?.dataset.mid;
      if (message) likeOnce("chat", message); // en el chat, que se vea también bajo el mensaje
      return;
    }
    if (first) clearTimeout(first.timer);
    first = { id, el, timer: setTimeout(() => {
      first = null;
      // Si la lista se repintó mientras tanto, se busca la misma foto de nuevo.
      const now = el.isConnected ? el : document.querySelector(`[data-action="${el.dataset.action || ""}"][data-id="${CSS.escape(id)}"], [data-chat="${el.dataset.chat || ""}"][data-id="${CSS.escape(id)}"]`);
      now?.click();
    }, WAIT) };
  }, true);
}
