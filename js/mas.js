// Pestaña «Más»: lo que no cabe en la barra de abajo (entrenos, juegos, álbum). Mantiene la barra simple: cinco pestañas.
import { icon } from "./icons.js";

const ITEMS = [
  ["train", "pulse", "Entrenos", "Guarda tus salidas, sube rutas GPX y síguelas en vivo"],
  ["games", "gamepad", "Juegos", "Retos y competiciones del viaje"],
  ["album", "book", "Álbum", "El recuerdo del viaje, en PDF"],
];

export function renderMas() {
  return `<div class="page-head"><div><h2>Más</h2><p class="page-sub">Todo lo demás del viaje</p></div></div>
    <div class="mas-grid">${ITEMS.map(
      ([view, ico, title, blurb]) => `<button type="button" class="mas-card" data-action="go-view" data-view="${view}">
        <span class="mas-ico">${icon(ico, 26)}</span>
        <span class="mas-text"><strong>${title}</strong><small>${blurb}</small></span>${icon("chevronR", 18)}</button>`,
    ).join("")}</div>`;
}
