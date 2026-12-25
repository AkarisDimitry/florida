// Los juegos pesan más de medio mega: se cargan al entrar en Juegos o en el álbum, no al abrir la app.
// Este módulo ofrece a app.js y album.js lo mismo que juegos/index.js, esté ya cargado o no.
import { ctx } from "../state.js";

let hub = null;
let loading = null;
let failed = false;

export const gamesLoaded = () => Boolean(hub);

export function loadGames() {
  if (hub) return Promise.resolve(hub);
  loading ??= import("./index.js").then(
    (module) => ((failed = false), (hub = module)),
    (err) => {
      loading = null;
      failed = true;
      throw err;
    },
  );
  return loading;
}

const loadAndRender = () => loadGames().then(() => ctx.actions.render(), (err) => (console.warn("Juegos:", err.message || err), ctx.actions.render()));

export function renderJuegos() {
  if (hub) return hub.renderJuegos();
  if (failed) return `<div class="notice"><p>No se pudieron cargar los juegos. <button type="button" class="btn small" data-action="retry-games">Reintentar</button></p></div>`;
  loadAndRender();
  return `<div class="page-head"><div><h2>Juegos</h2><p class="page-sub">Cargando…</p></div></div>`;
}

export const syncGames = () => hub?.syncGames();
export const gameEvent = async (kind, event) => (hub ? hub.gameEvent(kind, event) : false);
export const gameSummaries = () => hub?.gameSummaries() ?? [];
export const gameAction = (name) =>
  name === "retry-games" ? () => ((failed = false), ctx.actions.render()) : hub?.gameActions[name];
