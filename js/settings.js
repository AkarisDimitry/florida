// Ajustes de cada persona (se guardan en este navegador): unidades, tema, animaciones y opciones del PDF.
import { read, persist } from "./state.js";

const DEFAULTS = {
  home: "chat", // pantalla inicial, solo si no se sigue un enlace directo
  distance: "km", // km | mi
  temperature: "c", // c | f
  theme: "auto", // auto | light | dark
  animations: "auto", // auto (sigue al sistema) | off
  showOnline: true, // aparecer "en línea" para los demás viajeros
  shareBattery: true, // enviar el nivel de batería de este móvil junto con el latido (solo Chrome/Edge lo permiten)
  locatePhotos: true, // poner mi ubicación (la de ahora) a las fotos que no traen GPS
  expenseLocation: "on", // on | off: poner mi ubicación a los gastos nuevos, para verlos en el mapa
  accent: "ocean", // ocean | sunset | forest | grape | rose
  photosToChat: true, // publicar también en el chat las fotos que subo
  celebrations: true, // medallas y animaciones por la primera foto del día, la foto 100…
  offlinePhotos: "all", // all | thumbs | off: qué fotos guardar en el móvil para verlas sin internet
  pdfMaps: true,
  pdfComments: true,
  pdfWiki: true,
  pdfAppendix: true,
  pdfQuality: "normal", // small | normal | high
};

const KEY = "viaje.ajustes";
const saved = read(KEY, {});
// Ahora la app abre en el chat. A quien ya tenía ajustes guardados con el valor de antes (el mapa) se le cambia una sola vez;
// si después elige otra pantalla, incluido el mapa, se respeta.
if (saved.home === "map" && !saved.chatHome) delete saved.home;
export const settings = { ...DEFAULTS, ...saved, chatHome: true };
const listeners = new Set();

export function applyAppearance() {
  const root = document.documentElement;
  if (settings.theme === "auto") root.removeAttribute("data-theme");
  else root.dataset.theme = settings.theme;
  if (settings.accent === "ocean") root.removeAttribute("data-accent");
  else root.dataset.accent = settings.accent;
  if (settings.animations === "off") root.dataset.motion = "off";
  else root.removeAttribute("data-motion");
}

export function setSetting(key, value) {
  settings[key] = value;
  persist(KEY, settings);
  applyAppearance();
  for (const fn of listeners) fn(key, value);
}

export const onSettingChange = (fn) => listeners.add(fn);
applyAppearance();
