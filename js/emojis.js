// Los emojis de reacción siguen el catálogo de Supabase. El selector de texto tiene su propio catálogo.
import { esc } from "./util.js";

export const REACTION_EMOJIS = ["❤️", "👍", "😂", "😮", "😢", "🔥", "🙏", "👏", "🎉", "😍", "🤔", "👎"];

const GROUPS = [
  ["Caras", [
    ["😀", "Sonrisa"], ["😁", "Sonrisa grande"], ["😂", "Risa con lágrimas"], ["🤣", "Muerto de risa"], ["😊", "Feliz"],
    ["😍", "Enamorada"], ["😘", "Beso"], ["😎", "Gafas de sol"], ["🤩", "Estrellas"], ["🥳", "Fiesta"],
    ["😅", "Risa nerviosa"], ["😉", "Guiño"], ["🙂", "Sonrisa leve"], ["🙃", "Boca abajo"], ["😋", "Sabroso"],
    ["😜", "Broma"], ["🤔", "Pensando"], ["😴", "Sueño"], ["😮", "Sorpresa"], ["😢", "Triste"],
    ["😭", "Llanto"], ["😡", "Enfado"], ["🥶", "Frío"], ["🥵", "Calor"], ["🥹", "Emoción"], ["🫠", "Derritiéndose"],
    ["🤯", "Alucinar"], ["😱", "Susto"], ["🤫", "Silencio"], ["🙄", "Poner los ojos en blanco"],
  ]],
  ["Gestos", [
    ["👍", "Me gusta pulgar arriba"], ["👎", "Pulgar abajo"], ["👏", "Aplauso"], ["🙌", "Celebración manos arriba"],
    ["🙏", "Gracias por favor"], ["💪", "Fuerza"], ["👌", "Bien perfecto"], ["✌️", "Paz victoria"],
    ["🤞", "Suerte dedos cruzados"], ["🤝", "Acuerdo"], ["👋", "Hola adiós"], ["🫶", "Manos corazón"],
    ["🤗", "Abrazo"], ["🫡", "Saludo"], ["🤷", "No sé"], ["🙋", "Yo mano levantada"], ["👀", "Ojos mirar"],
  ]],
  ["Corazones y fiesta", [
    ["❤️", "Amor corazón rojo"], ["🧡", "Corazón naranja"], ["💛", "Corazón amarillo"], ["💚", "Corazón verde"],
    ["💙", "Corazón azul"], ["💜", "Corazón morado"], ["🖤", "Corazón negro"], ["🤍", "Corazón blanco"], ["💕", "Dos corazones"],
    ["💖", "Corazón brillante"], ["💯", "Cien perfecto"], ["✨", "Brillo"], ["🔥", "Fuego"], ["🎉", "Fiesta confeti"],
    ["🎊", "Celebración"], ["🎂", "Tarta cumpleaños"], ["🎁", "Regalo"], ["🎈", "Globo"],
  ]],
  ["Viaje", [
    ["☀️", "Sol"], ["🌴", "Palmera"], ["🏖️", "Playa"], ["🌊", "Ola mar"], ["🌅", "Amanecer"], ["🌈", "Arcoíris"],
    ["🚗", "Coche auto"], ["✈️", "Avión vuelo"], ["🧳", "Maleta equipaje"], ["🗺️", "Mapa"], ["📍", "Ubicación pin"],
    ["📸", "Foto cámara"], ["🏨", "Hotel"], ["⛽", "Combustible gasolinera"], ["🎢", "Montaña rusa"], ["🏰", "Castillo"],
    ["🚆", "Tren"], ["🚲", "Bicicleta"], ["🥾", "Bota senderismo"], ["⛺", "Camping tienda"], ["🛟", "Salvavidas"],
    ["🌧️", "Lluvia"], ["⛈️", "Tormenta"], ["🧭", "Brújula"], ["🛣️", "Autopista ruta"],
  ]],
  ["Comida", [
    ["🍕", "Pizza"], ["🍔", "Hamburguesa"], ["🌮", "Taco"], ["🍟", "Patatas papas fritas"], ["🍦", "Helado"],
    ["🍩", "Dona rosquilla"], ["🍺", "Cerveza"], ["🍹", "Cóctel"], ["☕", "Café"], ["🥗", "Ensalada"],
    ["🍓", "Fresa"], ["🍉", "Sandía"], ["🥐", "Cruasán"], ["🍿", "Palomitas pochoclo"], ["🥤", "Refresco"],
    ["🧉", "Mate"], ["🍜", "Fideos ramen"], ["🍣", "Sushi"], ["🍫", "Chocolate"], ["💧", "Agua"],
  ]],
  ["Animales y aficiones", [
    ["🐊", "Cocodrilo caimán"], ["🦩", "Flamenco"], ["🐶", "Perro"], ["🐱", "Gato"], ["🐬", "Delfín"],
    ["🐢", "Tortuga"], ["🦋", "Mariposa"], ["🙈", "Mono"], ["🐚", "Concha"], ["🎮", "Juego mando"],
    ["🏆", "Trofeo"], ["🥇", "Medalla"], ["🏃", "Correr entrenar"], ["⚽", "Fútbol"], ["🎨", "Pintar dibujo"],
    ["🎧", "Auriculares música"], ["🎵", "Nota musical"], ["🧟", "Zombi zombie"], ["👻", "Fantasma"],
  ]],
];
const labels = new Map(GROUPS.flatMap(([, emojis]) => emojis));
const normalize = (value) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

const RECENT_KEY = "viaje.emojisRecientes";
const MAX_RECENT = 12;

export function recentEmojis() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(list) ? list.filter((e) => labels.has(e)).slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function rememberEmoji(emoji) {
  if (!labels.has(emoji)) return;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...recentEmojis().filter((e) => e !== emoji)].slice(0, MAX_RECENT)));
  } catch {
    /* sin almacenamiento: solo se pierde la lista de recientes */
  }
}

const btn = (emoji, extra) => {
  const label = esc(labels.get(emoji));
  return `<button type="button" class="emoji-btn" data-emoji-pick="${emoji}" ${extra} title="${label}" aria-label="${label} ${emoji}">${emoji}</button>`;
};
const group = (name, emojis, extra) => `<p class="emoji-title">${name}</p><div class="emoji-grid">${emojis.map((e) => btn(e, extra)).join("")}</div>`;

// Panel con los emojis recientes y todos los grupos. `extra` son atributos que se copian a cada botón (por ejemplo data-key="…").
export function emojiPanelHtml(extra = "", query = "") {
  const recent = recentEmojis();
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const filtered = words.length ? [...labels].filter(
    ([emoji, label]) => words.every((w) => normalize(label).includes(w) || emoji.includes(w)),
  ).map(([emoji]) => emoji) : null;
  return `<div class="emoji-panel" role="group" aria-label="Elegir un emoji">
    ${filtered
      ? filtered.length ? group("Resultados", filtered, extra) : '<p class="emoji-title">No encontramos ese emoji.</p>'
      : (recent.length ? group("Recientes", recent, extra) : "") + GROUPS.map(([name, list]) => group(name, list.map(([e]) => e), extra)).join("")}
  </div>`;
}

export function shortEmojiMessage(text) {
  return /^(?:(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*|\p{Regional_Indicator}{2})\s*){1,3}$/u.test(text.trim());
}

// Mete `text` en un campo de texto donde está el cursor (o al final) y deja el cursor detrás. Devuelve el texto nuevo.
export function insertAtCursor(input, text) {
  const value = input.value ?? "";
  const max = Number(input.maxLength);
  const start = Number.isInteger(input.selectionStart) ? input.selectionStart : value.length;
  const end = Number.isInteger(input.selectionEnd) ? input.selectionEnd : value.length;
  let next = value.slice(0, start) + text + value.slice(end);
  if (Number.isFinite(max) && max > 0 && next.length > max) next = value; // no cabe: se deja como estaba
  if (next === value) return value;
  input.value = next;
  const caret = start + text.length;
  try {
    input.setSelectionRange(caret, caret);
  } catch {
    /* campos sin selección */
  }
  return next;
}
