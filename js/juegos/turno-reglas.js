export const CELL_COUNT = 3;
export const DURATIONS = [10, 20, 30];
export const WAVE_SECONDS = 42;
export const REST_SECONDS = 8;
export const EVAC_SECONDS = 18;
export const EVAC_RADIUS = 3.3;
export const MAX_LEVEL = 14;
export const STARTING_PARTS = 5;
export const MAX_PARTS = 24;
export const WALL_HEIGHT = 0.52;
export const WALL_SIZES = [
  { label: "Baja", length: 1, height: WALL_HEIGHT, cost: 2, hp: 76 },
  { label: "Ancha", length: 3, height: .88, cost: 4, hp: 155 },
  { label: "Alta", length: 5, height: 1.75, cost: 8, hp: 245 },
];
export const START_GEARS = ["pulse", "scatter", "beam", "frost", "nova", "coil"];

export const STRUCTURES = {
  wall: { key: "Q", label: "Barricada", cost: 2, hp: 76, color: "#ffd282", hint: "Frena a los zombis" },
  trap: { key: "X", label: "Trampa", cost: 3, hp: 4, color: "#68e7f0", hint: "Daña y ralentiza" },
  beacon: { key: "V", label: "Baliza", cost: 4, duration: 22, color: "#7ff3a3", hint: "Cura al equipo cerca" },
};

export const WAVE_ORDERS = [
  { id: "build", label: "Coloca una defensa", target: 1 },
  { id: "supplies", label: "Recoge dos suministros", target: 2 },
  { id: "hunt", label: "Derriba cuatro infectados", target: 4 },
  { id: "explore", label: "Entra en un edificio", target: 1 },
];

export function wavePhase(elapsed) {
  const time = elapsed % WAVE_SECONDS;
  const fight = WAVE_SECONDS - REST_SECONDS;
  return { time, fight, rest: time >= fight, wave: 1 + Math.floor(elapsed / WAVE_SECONDS) };
}

export const GEAR = {
  pulse: {
    label: "Pulso", blurb: "Ráfaga estable", mag: 22, reserve: 92, reload: 0.87,
    gap: 0.19, damage: 24, reach: 33, spread: [0], color: "#66f4d3",
  },
  scatter: {
    label: "Prisma", blurb: "Abanico a corta distancia", mag: 8, reserve: 34, reload: 1.12,
    gap: 0.52, damage: 19, reach: 12, spread: [-0.18, -0.09, 0, 0.09, 0.18], color: "#ffc274",
  },
  beam: {
    label: "Arco", blurb: "Atraviesa enemigos y blindaje", mag: 7, reserve: 32, reload: 1.20,
    gap: 0.63, damage: 67, reach: 61, spread: [0], pierce: true, color: "#bba4ff",
  },
  frost: {
    label: "Escarcha", blurb: "Ralentiza incluso a los corredores", mag: 15, reserve: 62, reload: 0.95,
    gap: 0.26, damage: 20, reach: 31, spread: [0], slow: 1.9, color: "#87e6ff",
  },
  nova: {
    label: "Nova", blurb: "Explosión de energía en área", mag: 5, reserve: 25, reload: 1.17,
    gap: 0.68, damage: 57, reach: 26, spread: [0], burst: 1.75, color: "#ff9687",
  },
  coil: {
    label: "Bobina", blurb: "Arco eléctrico entre dos objetivos", mag: 11, reserve: 48, reload: 1.02,
    gap: 0.31, damage: 30, reach: 28, spread: [0], chain: 2.45, color: "#e5f697",
  },
  echo: {
    label: "Eco", blurb: "Una onda empuja a varios infectados", mag: 8, reserve: 36, reload: 1.02,
    gap: .56, damage: 23, reach: 13, spread: [-.17, 0, .17], shove: .8, color: "#aaf9d5",
  },
  ember: {
    label: "Brasa", blurb: "Deja una marca que sigue drenando vida", mag: 12, reserve: 55, reload: 1.09,
    gap: .37, damage: 23, reach: 24, spread: [0], burn: 3.4, color: "#ffad79",
  },
  anchor: {
    label: "Ancla", blurb: "Frena a los grupos junto al impacto", mag: 6, reserve: 30, reload: 1.24,
    gap: .65, damage: 32, reach: 22, spread: [0], slow: 2.6, burst: 2.25, color: "#84b9ff",
  },
  halo: {
    label: "Halo", blurb: "Gana potencia contra enemigos en el aire", mag: 9, reserve: 46, reload: .96,
    gap: .43, damage: 35, reach: 39, spread: [0], aerial: 1.8, color: "#ffda8e",
  },
};

export { UPGRADES } from "./turno-mejoras.js";

export const TYPES = [
  { label: "Errante", rank: "Bajo",    color: "#a7e68b", hp: 38, speed: 1.36, damage:  9, radius: 0.24, height: 1.62, xp: 1 },
  { label: "Corredor", rank: "Medio",  color: "#f5dc6d", hp: 32, speed: 2.90, damage: 12, radius: 0.22, height: 1.59, xp: 1 },
  { label: "Acechador", rank: "Alto",  color: "#ffb361", hp: 56, speed: 1.92, damage: 17, radius: 0.28, height: 1.63, xp: 2, lunge: true },
  { label: "Blindado", rank: "Severo", color: "#ff8163", hp: 145, speed: 1.14, damage: 25, radius: 0.36, height: 1.94, xp: 3, armor: 0.56 },
  { label: "Alfa", rank: "Crítico",    color: "#ff4d64", hp: 245, speed: 1.60, damage: 30, radius: 0.41, height: 2.12, xp: 5, armor: 0.84, roar: true },
  { label: "Reptante", rank: "Bajo", color: "#b9e7a5", hp: 19, speed: 2.35, damage: 6, radius: .19, height: .56, width: .73, xp: 1, crawl: true },
  { label: "Saltador", rank: "Alto", color: "#f2a4f8", hp: 43, speed: 1.95, damage: 15, radius: .24, height: 1.14, width: .87, xp: 2, leap: true },
  { label: "Sabueso", rank: "Alto", color: "#ffa35f", hp: 35, speed: 3.30, damage: 11, radius: .23, height: .76, width: 1.08, xp: 2, flank: true, lunge: true },
  { label: "Murciélago", rank: "Medio", color: "#91d7ff", hp: 23, speed: 2.48, damage: 9, radius: .27, height: .60, width: 1.24, xp: 2, fly: true },
  { label: "Caimán", rank: "Severo", color: "#e4c984", hp: 109, speed: 1.52, damage: 21, radius: .36, height: .75, width: 1.44, xp: 3, armor: .83, lunge: true },
  { label: "Vigía", rank: "Alto", color: "#ffd17a", hp: 48, speed: 1.65, damage: 12, radius: .24, height: 1.81, xp: 2, call: true },
  { label: "Velo", rank: "Severo", color: "#d3b9ff", hp: 78, speed: 2.27, damage: 16, radius: .26, height: 1.72, xp: 3, veil: true },
  { label: "Arrollador", rank: "Severo", color: "#ffc889", hp: 124, speed: 1.53, damage: 18, radius: .38, height: 2.02, xp: 4, siege: 2.45, detail: "Golpea puertas y autos con más fuerza" },
  { label: "Sombra", rank: "Alto", color: "#a3d9df", hp: 53, speed: 2.93, damage: 14, radius: .24, height: 1.75, xp: 2, dark: true, detail: "Se abalanza en la oscuridad. La linterna la frena" },
  { label: "Chispa", rank: "Alto", color: "#ffb2f8", hp: 64, speed: 1.40, damage: 11, radius: .27, height: 1.68, xp: 3, arc: true, detail: "Marca el suelo antes de soltar una descarga" },
  { label: "Mosquito", rank: "Medio", color: "#a6f4d5", hp: 23, speed: 3.24, damage: 7, radius: .19, height: .48, width: .94, xp: 2, fly: true, dart: true, detail: "Cambia de dirección en vuelo y deja heridas" },
  { label: "Furioso", rank: "Alto", color: "#ffb07b", hp: 74, speed: 2.27, damage: 14, radius: .29, height: 1.80, xp: 3,
    frenzy: true, detail: "Corre y golpea más fuerte cuando le queda poca vida" },
  { label: "Nido", rank: "Severo", color: "#f3a4e8", hp: 88, speed: 1.31, damage: 14, radius: .36, height: 1.74, width: 1.50, xp: 3,
    split: true, detail: "Al caer libera hasta dos Reptantes" },
  { label: "Guardián", rank: "Severo", color: "#9dd4ff", hp: 137, speed: 1.18, damage: 18, radius: .36, height: 2.04, xp: 4,
    ward: true, detail: "Reduce el daño a los infectados de su círculo" },
];

export const WAVE_TYPES = [
  [0, 0, 1, 5, 6, 7, 5, 0, 1, 8],
  [0, 1, 2, 5, 6, 7, 10, 8, 15, 9, 13, 16],
  [1, 2, 3, 12, 5, 6, 10, 11, 14, 9, 15, 16, 17, 18],
  [2, 3, 4, 12, 6, 10, 13, 8, 9, 11, 14, 15, 16, 17, 18, 4],
];

export const ITEMS = {
  med: { label: "Botiquín", color: "#69f1ab", detail: "Recupera hasta 38 de vida al recogerlo." },
  ammo: { label: "Munición", color: "#ffd47a", detail: "Añade munición a la reserva de tu arma." },
  upgrade: { label: "Mejora", color: "#ff8ddb", detail: "Aporta la XP de un nivel completo." },
  parts: { label: "Materiales", color: "#8db8ff", detail: "Se gastan al construir defensas y fabricar equipo." },
  xp: { label: "Experiencia", color: "#d0a0ff", detail: "Da 3 XP para las mejoras de nivel." },
  water: { label: "Agua", color: "#61ebed", detail: "Recupera hasta 49 de hidratación." },
  core: { label: "Celda de evacuación", color: "#fff9b2", detail: "El equipo necesita tres para activar la evacuación." },
  weapon: { label: "Arma", color: "#ff9f7c", detail: "Pulsa E cerca para equiparla." },
  bench: { label: "Banco de trabajo", color: "#8db8ff", detail: "Abre la mochila para fabricar. E repone suministros por 3 materiales." },
  component: { label: "Componente", color: "#acf3f0", detail: "Se guarda en la mochila para fabricar." },
  container: { label: "Contenedor", color: "#f3bd84", detail: "Regístralo con E para buscar comida, vendas o materiales." },
};

export const EVENTS = {
  supplies: { label: "Suministros", action: "Busca las cajas en la calle" },
  blackout: { label: "Apagón", action: "Busca refugio hasta que vuelva la luz" },
  rush: { label: "Horda", action: "Resiste el ataque" },
  rest: { label: "Respiro", action: "Recarga, explora o construye" },
  evac: { label: "Evacuación", action: "Defiende la zona" },
  rain: { label: "Tormenta", action: "El pavimento mojado dificulta los giros y el frenado" },
  alarm: { label: "Sirena de calle", action: "Busca la luz roja y corta la sirena con E" },
  roofdrop: { label: "Alijo en planta alta", action: "Sube por la escalera del edificio marcado" },
  fog: { label: "Niebla cerrada", action: "Acércate para ver suministros y enemigos" },
};
