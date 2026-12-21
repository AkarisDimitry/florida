// Datos de «Imperio»: unidades, edificios, investigaciones, eras, civilizaciones y cartas.
// Las cifras (costes, tiempos, vida, ataque, armaduras, alcances, bonus y ritmos de recolección) siguen las magnitudes del
// género (estrategia en tiempo real medieval clásica), para que el equilibrio sea el conocido: piedra-papel-tijera entre
// infantería, arqueros, caballería y asedio. Los nombres, civilizaciones, bonus y cartas son propios.
// Tiempos en segundos de juego; velocidades en casillas por segundo; costes [comida, madera, oro, piedra].

export const RES = ["food", "wood", "gold", "stone"];
export const RES_ICON = ["🍖", "🪵", "🪙", "🪨"];

// Clases (deben coincidir con motor.ts)
export const C = { INF: 1, ARCH: 2, CAV: 4, SIEGE: 8, SPEAR: 16, VILL: 32 };
export const UF = { RANGED: 1, BLDONLY: 2, VILL: 4, NAVAL: 16, FISH: 32, TRANSPORT: 64, HEALER: 128 };
export const BFL = { DFOOD: 1, DWOOD: 2, DMINE: 4, PASS: 8, FARM: 16, HOME: 32, GATE: 64, DOCK: 128 };
export const BASE_UNITS = 32, BASE_BUILDINGS = 15;
export const SPEEDS = [1, 2, 4, 8, 16, 32];
export const unitSprite = type => type === 40 ? 107 : type < BASE_UNITS ? type : 64 + type - BASE_UNITS;
export const buildingSprite = type => type === 19 ? 108 : type < BASE_BUILDINGS ? BASE_UNITS + type : 72 + type - BASE_BUILDINGS;
// The state and task values are supplied by the simulation. Resource IDs are
// independent of the carry flag, so a worker displays their job on the way there.
export const VILLAGER_JOBS = [
  { icon: "💤", name: "Idle", color: [.7,.76,.81] }, { icon: "🫐", name: "Foraging", color: [.79,.56,.92] },
  { icon: "🍖", name: "Hunting", color: [.93,.52,.41] }, { icon: "🪓", name: "Woodcutting", color: [.52,.81,.43] },
  { icon: "🪙", name: "Gold mining", color: [1,.83,.31] }, { icon: "⛏️", name: "Stone mining", color: [.75,.81,.91] },
  { icon: "🌾", name: "Farming", color: [.9,.77,.35] }, { icon: "🔨", name: "Building", color: [.32,.78,1] },
  { icon: "🛡️", name: "Seeking shelter", color: [1,.36,.28] }, { icon: "👣", name: "Moving", color: [.67,.88,.97] },
  { icon: "⚔️", name: "Fighting", color: [1,.42,.32] },
];
export function villagerJob(state, task, carry) {
  if (state === 1 || state === 2) return task >= 0 && task <= 4 ? task + 1 : 0;
  if (state === 3) return carry >= 0 && carry <= 5 ? carry + 1 : 0;
  if (state === 4 || state === 5) return 7;
  if (state === 6 || state === 7) return 6;
  if (state === 8 || state === 9 || state === 14) return 8;
  if (state === 12) return 10;
  if (state === 10 || state === 11 || state === 13) return 9;
  return 0;
}


export const AGES = [
  { name: "Village Age", short: "Village" },
  { name: "Feudal Age", short: "Feudal", cost: [500, 0, 0, 0], time: 130, need: 2, from: ["cuartel", "molino", "aserradero", "campamento"] },
  { name: "Kingdom Age", short: "Kingdom", cost: [800, 0, 200, 0], time: 160, need: 2, from: ["galeria", "establo", "herreria", "mercado"] },
  { name: "Imperial Age", short: "Imperial", cost: [1000, 0, 800, 0], time: 190, need: 2, from: ["taller", "universidad", "castillo"], castleCounts: 2 },
];

// bonus: { inf, arch, cav, siege, spear, build, vill }
const u = (o) => ({ minr: 0, acc: 1, area: 0, rad: 0.3, bonus: {}, flags: 0, carry: 0, regen: 0, armM: 0, armP: 0, atkM: 0, atkP: 0, range: 0, reload: 2, ...o });

export const UNITS = [
  u({ key: "aldeano", name: "Villager", icon: "🧑‍🌾", bld: "centro", age: 0, cost: [50, 0, 0, 0], time: 25, hp: 25, speed: 0.8, atkM: 3, los: 4, cls: C.VILL, flags: UF.VILL, carry: 10 }),
  u({ key: "milicia", name: "Militia", icon: "🗡️", line: "espada", cat: "inf", bld: "cuartel", age: 0, cost: [50, 0, 20, 0], time: 21, hp: 40, speed: 0.9, atkM: 4, armP: 1, los: 4, cls: C.INF }),
  u({ key: "hombre_armas", name: "Man-at-Arms", icon: "🗡️", line: "espada", cat: "inf", bld: "cuartel", age: 1, cost: [50, 0, 20, 0], time: 21, hp: 45, speed: 0.96, atkM: 6, armP: 1, los: 4, cls: C.INF }),
  u({ key: "espadachin", name: "Swordsman", icon: "⚔️", line: "espada", cat: "inf", bld: "cuartel", age: 2, cost: [50, 0, 20, 0], time: 21, hp: 60, speed: 0.96, atkM: 9, armM: 1, armP: 1, los: 5, cls: C.INF }),
  u({ key: "campeon", name: "Champion", icon: "⚔️", line: "espada", cat: "inf", bld: "cuartel", age: 3, cost: [50, 0, 20, 0], time: 21, hp: 70, speed: 0.96, atkM: 14, armM: 1, armP: 1, los: 5, cls: C.INF }),
  u({ key: "lancero", name: "Spearman", icon: "🔱", line: "lanza", cat: "inf", bld: "cuartel", age: 1, cost: [35, 25, 0, 0], time: 22, hp: 45, speed: 1.0, atkM: 3, reload: 3, los: 4, cls: C.INF | C.SPEAR, bonus: { cav: 15, siege: 0 } }),
  u({ key: "piquero", name: "Pikeman", icon: "🔱", line: "lanza", cat: "inf", bld: "cuartel", age: 2, cost: [35, 25, 0, 0], time: 22, hp: 55, speed: 1.0, atkM: 4, reload: 3, los: 4, cls: C.INF | C.SPEAR, bonus: { cav: 22 } }),
  u({ key: "alabardero", name: "Halberdier", icon: "🔱", line: "lanza", cat: "inf", bld: "cuartel", age: 3, cost: [35, 25, 0, 0], time: 22, hp: 60, speed: 1.0, atkM: 6, reload: 3, los: 4, cls: C.INF | C.SPEAR, bonus: { cav: 32 } }),
  u({ key: "arquero", name: "Archer", icon: "🏹", line: "arco", cat: "arch", bld: "galeria", age: 1, cost: [0, 25, 45, 0], time: 35, hp: 30, speed: 0.96, atkP: 4, range: 4, los: 6, acc: 0.8, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "ballestero", name: "Crossbowman", icon: "🏹", line: "arco", cat: "arch", bld: "galeria", age: 2, cost: [0, 25, 45, 0], time: 27, hp: 35, speed: 0.96, atkP: 5, range: 5, los: 7, acc: 0.85, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "arbalestero", name: "Arbalester", icon: "🏹", line: "arco", cat: "arch", bld: "galeria", age: 3, cost: [0, 25, 45, 0], time: 27, hp: 40, speed: 0.96, atkP: 6, range: 5, los: 7, acc: 0.9, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "hostigador", name: "Skirmisher", icon: "🎯", line: "hostig", cat: "arch", bld: "galeria", age: 1, cost: [25, 35, 0, 0], time: 26, hp: 30, speed: 0.96, atkP: 2, armP: 3, range: 4, reload: 3, los: 6, acc: 0.9, cls: C.ARCH, flags: UF.RANGED, bonus: { arch: 3, spear: 3 } }),
  u({ key: "hostigador_elite", name: "Elite Skirmisher", icon: "🎯", line: "hostig", cat: "arch", bld: "galeria", age: 2, cost: [25, 35, 0, 0], time: 22, hp: 35, speed: 0.96, atkP: 3, armP: 4, range: 5, reload: 3, los: 7, acc: 0.9, cls: C.ARCH, flags: UF.RANGED, bonus: { arch: 4, spear: 3 } }),
  u({ key: "explorador", name: "Scout Cavalry", icon: "🐎", line: "ligera", cat: "cav", bld: "establo", age: 1, cost: [80, 0, 0, 0], time: 30, hp: 45, speed: 1.2, atkM: 3, armP: 2, los: 6, cls: C.CAV }),
  u({ key: "cab_ligera", name: "Light Cavalry", icon: "🐎", line: "ligera", cat: "cav", bld: "establo", age: 2, cost: [80, 0, 0, 0], time: 30, hp: 60, speed: 1.5, atkM: 7, armP: 2, los: 8, cls: C.CAV }),
  u({ key: "caballero", name: "Knight", icon: "🛡️", line: "pesada", cat: "cav", bld: "establo", age: 2, cost: [60, 0, 75, 0], time: 30, hp: 100, speed: 1.35, atkM: 10, armM: 2, armP: 2, reload: 1.8, los: 4, cls: C.CAV }),
  u({ key: "caballero_pesado", name: "Heavy Knight", icon: "🛡️", line: "pesada", cat: "cav", bld: "establo", age: 3, cost: [60, 0, 75, 0], time: 30, hp: 120, speed: 1.35, atkM: 12, armM: 2, armP: 2, reload: 1.8, los: 4, cls: C.CAV }),
  u({ key: "arquero_caballo", mounted: true, name: "Mounted Archer", icon: "🏇", line: "jinete", cat: "arch", bld: "galeria", age: 2, cost: [0, 40, 60, 0], time: 37, hp: 50, speed: 1.4, atkP: 6, range: 4, los: 5, acc: 0.5, cls: C.ARCH, flags: UF.RANGED }),
  u({ key: "ariete", name: "Battering Ram", icon: "🪵", line: "ariete", cat: "siege", bld: "taller", age: 2, cost: [0, 160, 75, 0], time: 36, hp: 175, speed: 0.6, atkM: 2, armP: 180, reload: 5, los: 3, rad: 0.45, cls: C.SIEGE, flags: UF.BLDONLY, bonus: { build: 150 } }),
  u({ key: "mangonel", name: "Mangonel", icon: "☄️", line: "mangonel", cat: "siege", bld: "taller", age: 2, cost: [0, 160, 135, 0], time: 46, hp: 50, speed: 0.6, atkM: 40, armP: 6, range: 7, minr: 3, reload: 6, los: 9, area: 1, rad: 0.45, cls: C.SIEGE, flags: UF.RANGED, bonus: { build: 35 } }),
  u({ key: "onagro", name: "Onager", icon: "☄️", line: "mangonel", cat: "siege", bld: "taller", age: 3, cost: [0, 160, 135, 0], time: 46, hp: 60, speed: 0.6, atkM: 55, armP: 8, range: 8, minr: 3, reload: 6, los: 10, area: 1.2, rad: 0.45, cls: C.SIEGE, flags: UF.RANGED, bonus: { build: 45 } }),
  u({ key: "escorpion", name: "Scorpion", icon: "🎯", line: "escorpion", cat: "siege", bld: "taller", age: 2, cost: [0, 75, 75, 0], time: 30, hp: 40, speed: 0.65, atkP: 11, armP: 7, range: 7, minr: 2, reload: 3.6, los: 9, rad: 0.4, cls: C.SIEGE, flags: UF.RANGED, bonus: { inf: 2 } }),
  // únicas (se entrenan en el castillo)
  u({ key: "tejo", name: "Yew Archer", icon: "🏹", line: "unica", cat: "arch", bld: "castillo", age: 2, cost: [0, 35, 40, 0], time: 19, hp: 35, speed: 0.96, atkP: 6, range: 5, los: 7, acc: 0.85, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "tejo_e", name: "Elite Yew Archer", icon: "🏹", line: "unica", cat: "arch", bld: "castillo", age: 3, cost: [0, 35, 40, 0], time: 19, hp: 40, speed: 0.96, atkP: 7, range: 6, los: 8, acc: 0.9, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "estepa", mounted: true, name: "Steppe Rider", icon: "🏇", line: "unica", cat: "arch", bld: "castillo", age: 2, cost: [0, 55, 65, 0], time: 26, hp: 60, speed: 1.45, atkP: 6, range: 4, reload: 2.1, los: 6, acc: 0.95, cls: C.ARCH, flags: UF.RANGED, bonus: { siege: 3 } }),
  u({ key: "estepa_e", mounted: true, name: "Elite Steppe Rider", icon: "🏇", line: "unica", cat: "arch", bld: "castillo", age: 3, cost: [0, 55, 65, 0], time: 26, hp: 60, speed: 1.45, atkP: 8, armP: 1, range: 4, reload: 2.1, los: 6, acc: 0.95, cls: C.ARCH, flags: UF.RANGED, bonus: { siege: 5 } }),
  u({ key: "rompe", name: "Shieldbreaker", icon: "🪓", line: "unica", cat: "inf", bld: "castillo", age: 2, cost: [52, 0, 26, 0], time: 16, hp: 60, speed: 1.05, atkM: 10, armP: 6, los: 3, cls: C.INF, bonus: { arch: 6, build: 2 } }),
  u({ key: "rompe_e", name: "Elite Shieldbreaker", icon: "🪓", line: "unica", cat: "inf", bld: "castillo", age: 3, cost: [52, 0, 26, 0], time: 16, hp: 70, speed: 1.05, atkM: 12, armP: 8, los: 5, cls: C.INF, bonus: { arch: 10, build: 3 } }),
  u({ key: "solar", name: "Sun Guard", icon: "🌞", line: "unica", cat: "cav", bld: "castillo", age: 2, cost: [70, 0, 75, 0], time: 30, hp: 100, speed: 1.35, atkM: 11, armM: 2, armP: 2, reload: 1.9, los: 4, cls: C.CAV, bonus: { inf: 4 } }),
  u({ key: "solar_e", name: "Elite Sun Guard", icon: "🌞", line: "unica", cat: "cav", bld: "castillo", age: 3, cost: [70, 0, 75, 0], time: 30, hp: 120, speed: 1.35, atkM: 13, armM: 3, armP: 2, reload: 1.9, los: 5, cls: C.CAV, bonus: { inf: 6 } }),
  u({ key: "jade", name: "Jade Guard", icon: "🟢", line: "unica", cat: "inf", bld: "castillo", age: 2, cost: [60, 0, 40, 0], time: 18, hp: 80, speed: 0.95, atkM: 8, armM: 2, armP: 2, los: 4, cls: C.INF | C.SPEAR, bonus: { cav: 12, build: 3 } }),
  u({ key: "jade_e", name: "Elite Jade Guard", icon: "🟢", line: "unica", cat: "inf", bld: "castillo", age: 3, cost: [60, 0, 40, 0], time: 18, hp: 95, speed: 0.95, atkM: 10, armM: 3, armP: 3, los: 5, cls: C.INF | C.SPEAR, bonus: { cav: 18, build: 4 } }),
  u({ key: "hondero", name: "Slinger", icon: "🪨", cat: "arch", bld: "cuartel", age: 0, cost: [35, 15, 0, 0], time: 23, hp: 27, speed: 1.06, atkP: 3, range: 3.8, los: 6, reload: 2.4, cls: C.ARCH, flags: UF.RANGED, bonus: { inf: 3 } }),
  u({ key: "camello", name: "Camel Rider", icon: "🐪", cat: "cav", bld: "establo", age: 2, cost: [50, 0, 60, 0], time: 27, hp: 105, speed: 1.48, atkM: 6, los: 6, armP: 1, cls: C.CAV, bonus: { cav: 11 } }),
  u({ key: "trebuchet", name: "Trebuchet", icon: "⚒", cat: "siege", bld: "castillo", age: 3, cost: [0, 180, 150, 0], time: 46, hp: 145, speed: .48, atkM: 8, range: 14, minr: 4, los: 12, reload: 8, rad: .48, cls: C.SIEGE, flags: UF.RANGED | UF.BLDONLY, bonus: { build: 210 } }),
  u({ key: "pesquero", name: "Fishing Ship", icon: "🎣", cat: "naval", bld: "muelle", age: 0, cost: [0, 65, 0, 0], time: 27, hp: 55, speed: 1.35, los: 6, rad: .42, cls: 0, flags: UF.NAVAL | UF.FISH, carry: 24 }),
  u({ key: "galera", name: "Galley", icon: "⛵", line: "galera", cat: "naval", bld: "muelle", age: 1, cost: [0, 85, 35, 0], time: 32, hp: 95, speed: 1.62, atkP: 8, range: 5, los: 8, reload: 2.7, rad: .45, cls: C.ARCH, flags: UF.NAVAL | UF.RANGED }),
  u({ key: "galera_guerra", name: "War Galley", icon: "⛵", line: "galera", cat: "naval", bld: "muelle", age: 2, cost: [0, 85, 35, 0], time: 32, hp: 145, speed: 1.65, atkP: 12, range: 6, los: 9, reload: 2.6, rad: .48, cls: C.ARCH, flags: UF.NAVAL | UF.RANGED }),
  u({ key: "transporte", name: "Transport Ship", icon: "🚢", cat: "naval", bld: "muelle", age: 1, cost: [0, 100, 0, 0], time: 35, hp: 140, speed: 1.37, los: 8, rad: .5, cls: 0, flags: UF.NAVAL | UF.TRANSPORT, capacity: 12 }),
  u({ key: "bombardero", name: "Bombard Ship", icon: "💣", cat: "naval", bld: "muelle", age: 3, cost: [0, 180, 120, 0], time: 50, hp: 170, speed: 1.2, atkP: 28, range: 10, minr: 2, los: 11, reload: 6, rad: .55, cls: C.SIEGE, flags: UF.NAVAL | UF.RANGED, bonus: { build: 65 } }),
  u({ key: "monje", name: "Monk", icon: "✝️", cat: "siege", bld: "monasterio", age: 2, cost: [0, 0, 100, 0], time: 30, hp: 38, speed: .85, los: 7, range: 4, cls: 0, flags: UF.HEALER }),
];
export const UT = Object.fromEntries(UNITS.map((x, i) => [x.key, i]));

// Edificios. size en casillas; pop = población que aloja.
const b = (o) => ({ armM: 0, armP: 0, atk: 0, range: 0, reload: 2, flags: 0, arrows: 0, garr: 0, food: 0, pop: 0, age: 0, bonusP: 0, ...o });
export const BUILDINGS = [
  b({ key: "centro", name: "Town Center", icon: "🏛️", size: 4, hp: 2400, armM: 3, armP: 5, cost: [0, 275, 0, 100], time: 100, atk: 5, range: 6, los: 8, arrows: 1, garr: 15, pop: 5,
    flags: BFL.DFOOD | BFL.DWOOD | BFL.DMINE | BFL.HOME }),
  b({ key: "casa", name: "House", icon: "🏠", size: 2, hp: 550, armP: 7, cost: [0, 25, 0, 0], time: 25, los: 2, pop: 5 }),
  b({ key: "molino", name: "Mill", icon: "🌾", size: 2, hp: 600, armP: 7, cost: [0, 100, 0, 0], time: 35, los: 5, flags: BFL.DFOOD }),
  b({ key: "aserradero", name: "Lumber Camp", icon: "🪓", size: 2, hp: 600, armP: 7, cost: [0, 100, 0, 0], time: 35, los: 5, flags: BFL.DWOOD }),
  b({ key: "campamento", name: "Mining Camp", icon: "⛏️", size: 2, hp: 600, armP: 7, cost: [0, 100, 0, 0], time: 35, los: 5, flags: BFL.DMINE }),
  b({ key: "granja", name: "Farm", icon: "🟫", size: 3, hp: 480, cost: [0, 60, 0, 0], time: 15, los: 1, food: 175, flags: BFL.PASS | BFL.FARM }),
  b({ key: "cuartel", name: "Barracks", icon: "⚔️", size: 3, hp: 1200, armP: 7, cost: [0, 175, 0, 0], time: 50, los: 5 }),
  b({ key: "galeria", name: "Archery Range", icon: "🏹", size: 3, hp: 1500, armM: 1, armP: 8, cost: [0, 175, 0, 0], time: 50, los: 5, age: 1 }),
  b({ key: "establo", name: "Stable", icon: "🐎", size: 3, hp: 1500, armM: 1, armP: 8, cost: [0, 175, 0, 0], time: 50, los: 5, age: 1 }),
  b({ key: "herreria", name: "Blacksmith", icon: "🔨", size: 3, hp: 1800, armP: 7, cost: [0, 150, 0, 0], time: 40, los: 5, age: 1 }),
  b({ key: "mercado", name: "Market", icon: "⚖️", size: 4, hp: 1800, armM: 1, armP: 8, cost: [0, 175, 0, 0], time: 60, los: 5, age: 1 }),
  b({ key: "torre", name: "Watchtower", icon: "🗼", size: 1, hp: 850, armM: 1, armP: 7, cost: [0, 35, 0, 125], time: 80, atk: 5, range: 8, los: 10, arrows: 1, age: 1 }),
  b({ key: "taller", name: "Siege Workshop", icon: "🛠️", size: 4, hp: 1500, armM: 1, armP: 8, cost: [0, 200, 0, 0], time: 40, los: 5, age: 2 }),
  b({ key: "universidad", name: "University", icon: "🎓", size: 4, hp: 2100, armM: 2, armP: 9, cost: [0, 200, 0, 0], time: 60, los: 5, age: 2 }),
  b({ key: "castillo", name: "Castle", icon: "🏰", size: 4, hp: 4800, armM: 8, armP: 11, cost: [0, 0, 0, 650], time: 200, atk: 11, range: 8, los: 11, arrows: 4, garr: 10, flags: BFL.HOME, age: 2 }),
  b({ key: "empalizada", name: "Palisade", icon: "🪵", size: 1, hp: 190, armP: 3, cost: [0, 3, 0, 0], time: 7, los: 1, wall: true }),
  b({ key: "muralla", name: "Stone Wall", icon: "🧱", size: 1, hp: 1050, armM: 3, armP: 9, cost: [0, 0, 0, 5], time: 11, los: 1, age: 1, wall: true }),
  b({ key: "puerta", name: "Fortified Gate", icon: "🚪", size: 1, hp: 680, armM: 2, armP: 6, cost: [0, 20, 0, 0], time: 17, los: 3, flags: BFL.PASS | BFL.GATE, wall: true }),
  b({ key: "muelle", name: "Dock", icon: "⚓", size: 2, hp: 1100, armP: 5, cost: [0, 130, 0, 0], time: 40, los: 7, flags: BFL.DOCK }),
  b({ key: "monasterio", name: "Monastery", icon: "⛪", size: 3, hp: 1400, armP: 7, cost: [0, 175, 0, 0], time: 45, los: 6, age: 2 }),
];
export const BT = Object.fromEntries(BUILDINGS.map((x, i) => [x.key, i]));

// Ritmos de recolección por segundo: bayas, caza, granja, madera, oro, piedra; y construir (multiplicador). Es el orden
// de m.gather(i) en tecnologías, civilizaciones y cartas (el motor traduce sus tipos de recurso en gatherRate).
export const GATHER = [0.31, 0.41, 0.32, 0.39, 0.38, 0.36, 1];
// Recurso por casilla: árbol, oro, piedra, arbusto de bayas, ganado.
export const ANIMAL_NAMES = ["Sheep","Deer","Boar","Cattle","Goat","Rabbit","Turkey","Fox"];
export const TREE_NAMES = ["Oak","Pine","Birch","Willow","Cypress","Palm","Maple","Spruce","Olive"];
export const ANIMAL_FOOD = [160, 220, 360, 480, 200, 95, 120, 140];
export function resourceVariant(seed, index, count) {
  let n = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
  return ((n ^ (n >>> 13)) >>> 0) % count;
}
export const TILE_RES = { wood: 100, gold: 800, stone: 350, berry: 125, herd: 100, hunt: 140 };

// Modificadores que usan las investigaciones, las civilizaciones y las cartas (los aplica imperio-mundo.js):
//   m.unit(filtro, stat, suma, multiplica)   filtro: clase (número), lista de claves o función(def)
//   m.bld(filtro, stat, suma, multiplica)    filtro: lista de claves o "all"
//   m.gather(i, multiplica) · m.carry(suma) · m.farm(suma) · m.cost(filtro, mult) · m.work(edificios, mult)
const INFCAV = (d) => (d.cls & (C.INF | C.CAV)) && !(d.cls & C.VILL);
const FOOT_ARCH = (d) => (d.cls & C.ARCH) && d.line !== "jinete" && d.key !== "estepa" && d.key !== "estepa_e";
const MOUNTED_ARCH = ["arquero_caballo", "estepa", "estepa_e"];
const MIL = (d) => !(d.cls & C.VILL);

export const TECHS = [
  // economía
  { key: "telar", name: "Loom", bld: "centro", age: 0, cost: [0, 0, 50, 0], time: 25, desc: "Villagers: +15 HP and +1/+2 armor", fx: (m) => { m.unit(C.VILL, "hp", 15); m.unit(C.VILL, "armM", 1); m.unit(C.VILL, "armP", 2); } },
  { key: "carretilla", name: "Wheelbarrow", bld: "centro", age: 1, cost: [175, 50, 0, 0], time: 75, desc: "Villagers: +10% speed and +25% capacity", fx: (m) => { m.unit(C.VILL, "speed", 0, 1.1); m.carry(3); } },
  { key: "carro", name: "Hand Cart", bld: "centro", age: 2, cost: [300, 200, 0, 0], time: 55, need: "carretilla", desc: "Villagers: +10% speed and +50% capacity", fx: (m) => { m.unit(C.VILL, "speed", 0, 1.1); m.carry(5); } },
  { key: "vigia", name: "Watch", bld: "centro", age: 1, cost: [75, 0, 0, 0], time: 25, desc: "Buildings see 4 more tiles", fx: (m) => m.bld("all", "los", 4) },
  { key: "hacha", name: "Improved Axes", bld: "aserradero", age: 1, cost: [100, 50, 0, 0], time: 25, desc: "Woodcutters: +20%", fx: (m) => m.gather(3, 1.2) },
  { key: "sierra", name: "Bow Saw", bld: "aserradero", age: 2, cost: [150, 100, 0, 0], time: 50, need: "hacha", desc: "Woodcutters: +20%", fx: (m) => m.gather(3, 1.2) },
  { key: "sierra2", name: "Two-Man Saw", bld: "aserradero", age: 3, cost: [300, 200, 0, 0], time: 100, need: "sierra", desc: "Woodcutters: +10%", fx: (m) => m.gather(3, 1.1) },
  { key: "collera", name: "Horse Collar", bld: "molino", age: 1, cost: [75, 75, 0, 0], time: 20, desc: "Farms: +75 food", fx: (m) => m.farm(75) },
  { key: "arado", name: "Heavy Plow", bld: "molino", age: 2, cost: [125, 125, 0, 0], time: 40, need: "collera", desc: "Farms: +125 food and +5% rate", fx: (m) => { m.farm(125); m.gather(2, 1.05); } },
  { key: "rotacion", name: "Crop Rotation", bld: "molino", age: 3, cost: [250, 250, 0, 0], time: 70, need: "arado", desc: "Farms: +175 food", fx: (m) => m.farm(175) },
  { key: "oro1", name: "Gold Veins", bld: "campamento", age: 1, cost: [100, 75, 0, 0], time: 30, desc: "Gold miners: +15%", fx: (m) => m.gather(4, 1.15) },
  { key: "oro2", name: "Gold Shaft Mining", bld: "campamento", age: 2, cost: [175, 75, 0, 0], time: 75, need: "oro1", desc: "Gold miners: +15%", fx: (m) => m.gather(4, 1.15) },
  { key: "piedra1", name: "Stonecutting", bld: "campamento", age: 1, cost: [100, 75, 0, 0], time: 30, desc: "Stone miners: +15%", fx: (m) => m.gather(5, 1.15) },
  { key: "piedra2", name: "Deep Quarrying", bld: "campamento", age: 2, cost: [175, 75, 0, 0], time: 75, need: "piedra1", desc: "Stone miners: +15%", fx: (m) => m.gather(5, 1.15) },
  // herrería
  { key: "forja1", name: "Forging", bld: "herreria", age: 1, cost: [150, 0, 0, 0], time: 50, mil: "melee", desc: "Infantry and cavalry: +1 attack", fx: (m) => m.unit(INFCAV, "atkM", 1) },
  { key: "forja2", name: "Iron Casting", bld: "herreria", age: 2, cost: [220, 0, 120, 0], time: 75, need: "forja1", mil: "melee", desc: "Infantry and cavalry: +1 attack", fx: (m) => m.unit(INFCAV, "atkM", 1) },
  { key: "forja3", name: "Blast Furnace", bld: "herreria", age: 3, cost: [275, 0, 225, 0], time: 100, need: "forja2", mil: "melee", desc: "Infantry and cavalry: +2 attack", fx: (m) => m.unit(INFCAV, "atkM", 2) },
  { key: "flecha1", name: "Fletching", bld: "herreria", age: 1, cost: [100, 0, 50, 0], time: 30, mil: "arch", desc: "Archers, towers and town centers: +1 attack and range", fx: (m) => { m.unit(C.ARCH, "atkP", 1); m.unit(C.ARCH, "range", 1); m.unit(C.ARCH, "los", 1); m.bld(["torre", "centro", "castillo"], "atk", 1); m.bld(["torre", "centro", "castillo"], "range", 1); } },
  { key: "flecha2", name: "Bodkin Arrow", bld: "herreria", age: 2, cost: [200, 0, 100, 0], time: 35, need: "flecha1", mil: "arch", desc: "Archers and towers: +1 attack and range", fx: (m) => { m.unit(C.ARCH, "atkP", 1); m.unit(C.ARCH, "range", 1); m.unit(C.ARCH, "los", 1); m.bld(["torre", "centro", "castillo"], "atk", 1); m.bld(["torre", "centro", "castillo"], "range", 1); } },
  { key: "flecha3", name: "Bracer", bld: "herreria", age: 3, cost: [300, 0, 200, 0], time: 40, need: "flecha2", mil: "arch", desc: "Archers and towers: +1 attack and range", fx: (m) => { m.unit(C.ARCH, "atkP", 1); m.unit(C.ARCH, "range", 1); m.unit(C.ARCH, "los", 1); m.bld(["torre", "centro", "castillo"], "atk", 1); m.bld(["torre", "centro", "castillo"], "range", 1); } },
  { key: "ainf1", name: "Infantry Scale Armor", bld: "herreria", age: 1, cost: [100, 0, 0, 0], time: 40, mil: "inf", desc: "Infantry: +1/+1 armor", fx: (m) => { m.unit(C.INF, "armM", 1); m.unit(C.INF, "armP", 1); } },
  { key: "ainf2", name: "Infantry Chain Armor", bld: "herreria", age: 2, cost: [200, 0, 100, 0], time: 55, need: "ainf1", mil: "inf", desc: "Infantry: +1/+1 armor", fx: (m) => { m.unit(C.INF, "armM", 1); m.unit(C.INF, "armP", 1); } },
  { key: "ainf3", name: "Infantry Plate Armor", bld: "herreria", age: 3, cost: [300, 0, 150, 0], time: 70, need: "ainf2", mil: "inf", desc: "Infantry: +1/+2 armor", fx: (m) => { m.unit(C.INF, "armM", 1); m.unit(C.INF, "armP", 2); } },
  { key: "acab1", name: "Scale Barding", bld: "herreria", age: 1, cost: [150, 0, 0, 0], time: 45, mil: "cav", desc: "Cavalry: +1/+1 armor", fx: (m) => { m.unit(C.CAV, "armM", 1); m.unit(C.CAV, "armP", 1); } },
  { key: "acab2", name: "Chain Barding", bld: "herreria", age: 2, cost: [250, 0, 150, 0], time: 60, need: "acab1", mil: "cav", desc: "Cavalry: +1/+1 armor", fx: (m) => { m.unit(C.CAV, "armM", 1); m.unit(C.CAV, "armP", 1); } },
  { key: "acab3", name: "Plate Barding", bld: "herreria", age: 3, cost: [350, 0, 200, 0], time: 75, need: "acab2", mil: "cav", desc: "Cavalry: +1/+2 armor", fx: (m) => { m.unit(C.CAV, "armM", 1); m.unit(C.CAV, "armP", 2); } },
  { key: "aarc1", name: "Padded Archer Armor", bld: "herreria", age: 1, cost: [100, 0, 0, 0], time: 40, mil: "arch", desc: "Archers: +1/+1 armor", fx: (m) => { m.unit(C.ARCH, "armM", 1); m.unit(C.ARCH, "armP", 1); } },
  { key: "aarc2", name: "Leather Archer Armor", bld: "herreria", age: 2, cost: [150, 0, 150, 0], time: 55, need: "aarc1", mil: "arch", desc: "Archers: +1/+1 armor", fx: (m) => { m.unit(C.ARCH, "armM", 1); m.unit(C.ARCH, "armP", 1); } },
  { key: "aarc3", name: "Ring Archer Armor", bld: "herreria", age: 3, cost: [250, 0, 250, 0], time: 70, need: "aarc2", mil: "arch", desc: "Archers: +1/+2 armor", fx: (m) => { m.unit(C.ARCH, "armM", 1); m.unit(C.ARCH, "armP", 2); } },
  // mejoras de línea (convierten las unidades que ya existen)
  { key: "up_armas", name: "Man-at-Arms", bld: "cuartel", age: 1, cost: [100, 0, 40, 0], time: 40, line: ["milicia", "hombre_armas"], mil: "inf" },
  { key: "up_espada", name: "Swordsman", bld: "cuartel", age: 2, cost: [150, 0, 65, 0], time: 40, need: "up_armas", line: ["hombre_armas", "espadachin"], mil: "inf" },
  { key: "up_campeon", name: "Champion", bld: "cuartel", age: 3, cost: [850, 0, 450, 0], time: 115, need: "up_espada", line: ["espadachin", "campeon"], mil: "inf" },
  { key: "up_pica", name: "Pikeman", bld: "cuartel", age: 2, cost: [160, 0, 90, 0], time: 35, line: ["lancero", "piquero"], mil: "inf" },
  { key: "up_alab", name: "Halberdier", bld: "cuartel", age: 3, cost: [300, 0, 600, 0], time: 50, need: "up_pica", line: ["piquero", "alabardero"], mil: "inf" },
  { key: "up_balle", name: "Crossbowman", bld: "galeria", age: 2, cost: [175, 0, 100, 0], time: 35, line: ["arquero", "ballestero"], mil: "arch" },
  { key: "up_arba", name: "Arbalester", bld: "galeria", age: 3, cost: [450, 0, 350, 0], time: 50, need: "up_balle", line: ["ballestero", "arbalestero"], mil: "arch" },
  { key: "up_hostig", name: "Elite Skirmisher", bld: "galeria", age: 2, cost: [0, 230, 130, 0], time: 50, line: ["hostigador", "hostigador_elite"], mil: "arch" },
  { key: "up_ligera", name: "Light Cavalry", bld: "establo", age: 2, cost: [150, 0, 50, 0], time: 45, line: ["explorador", "cab_ligera"], mil: "cav" },
  { key: "up_pesada", name: "Heavy Knight", bld: "establo", age: 3, cost: [300, 0, 300, 0], time: 80, line: ["caballero", "caballero_pesado"], mil: "cav" },
  { key: "up_onagro", name: "Onager", bld: "taller", age: 3, cost: [800, 0, 500, 0], time: 75, line: ["mangonel", "onagro"], mil: "siege" },
  { key: "up_unica", name: "Elite Unique Unit", bld: "castillo", age: 3, cost: [900, 0, 600, 0], time: 60, unique: true, mil: "unique" },
  // otras
  { key: "linajes", name: "Bloodlines", bld: "establo", age: 2, cost: [150, 0, 100, 0], time: 50, mil: "cav", desc: "Cavalry: +20 HP", fx: (m) => m.unit(C.CAV, "hp", 20) },
  { key: "ganaderia", name: "Horse Breeding", bld: "establo", age: 2, cost: [150, 0, 0, 0], time: 40, mil: "cav", desc: "Cavalry: +10% speed", fx: (m) => m.unit(C.CAV, "speed", 0, 1.1) },
  { key: "anillo", name: "Thumb Ring", bld: "galeria", age: 2, cost: [300, 250, 0, 0], time: 45, mil: "arch", desc: "Archers fire 15% faster with perfect accuracy", fx: (m) => { m.unit(C.ARCH, "reload", 0, 0.85); m.unit(C.ARCH, "acc", 1); } },
  { key: "balistica", name: "Ballistics", bld: "universidad", age: 2, cost: [0, 300, 175, 0], time: 60, mil: "arch", desc: "Archers: +10% accuracy", fx: (m) => m.unit(C.ARCH, "acc", 0.1) },
  { key: "mamposteria", name: "Masonry", bld: "universidad", age: 2, cost: [150, 175, 0, 0], time: 50, def: true, desc: "Buildings: +10% HP and +1/+1 armor", fx: (m) => { m.bld("all", "hp", 0, 1.1); m.bld("all", "armM", 1); m.bld("all", "armP", 1); } },
  { key: "torres2", name: "Guard Towers", bld: "universidad", age: 2, cost: [100, 250, 0, 0], time: 30, def: true, desc: "Towers: +50% HP and +2 attack", fx: (m) => { m.bld(["torre"], "hp", 0, 1.5); m.bld(["torre"], "atk", 2); } },
  { key: "arquitectura", name: "Architecture", bld: "universidad", age: 3, cost: [300, 200, 0, 0], time: 70, need: "mamposteria", def: true, desc: "Buildings: +10% HP and +1/+1 armor", fx: (m) => { m.bld("all", "hp", 0, 1.1); m.bld("all", "armM", 1); m.bld("all", "armP", 1); } },
  { key: "conscripcion", name: "Conscription", bld: "castillo", age: 3, cost: [150, 0, 150, 0], time: 60, mil: "any", desc: "Barracks, ranges, stables and castles: +33% work rate", fx: (m) => m.work(["cuartel", "galeria", "establo", "castillo"], 1.33) },
  { key: "unica", name: "Unique Technology", bld: "castillo", age: 2, cost: [400, 0, 300, 0], time: 60, uniqueTech: true, mil: "unique" },
  { key: "galera_guerra", name: "War Galley", bld: "muelle", age: 2, cost: [200, 100, 100, 0], time: 45, line: ["galera", "galera_guerra"], mil: "naval", expanded: true },
  { key: "velas", name: "Reinforced Sails", bld: "muelle", age: 1, cost: [0, 100, 50, 0], time: 30, mil: "naval", expanded: true, desc: "Ships: +15% speed", fx: m => m.unit(d => Boolean(d.flags & UF.NAVAL), "speed", 0, 1.15) },
  { key: "blindaje_naval", name: "Reinforced Hull", bld: "muelle", age: 2, cost: [0, 150, 100, 0], time: 40, mil: "naval", expanded: true, desc: "Ships: +20% HP", fx: m => m.unit(d => Boolean(d.flags & UF.NAVAL), "hp", 0, 1.2) },
];
export const TECH = Object.fromEntries(TECHS.map((t) => [t.key, t]));

// ---------- civilizaciones ----------
export const CIVS = [
  {
    key: "silvanos", balanceV6:{footHp:1.045,footReload:.97}, name: "Sylvans", color: "#3f8f4a", emblem: "🌲", unique: "tejo", style: "arch",
    blurb: "Long-range archers and swift woodcutters.",
    bonuses: ["Foot archers: +4.5% health, 3% faster reload", "Woodcutters: +20%", "Archery ranges work 20% faster", "Foot archers: +1 range in Kingdom Age and another +1 in Imperial Age"],
    techName: "Double Bowstring", techDesc: "Foot archers: +1 attack",
    start: (m) => { m.gather(3, 1.2); m.work(["galeria"], 1.2); },
    age: (m, age) => { if (age >= 2) m.unit(FOOT_ARCH, "range", 1); },
    tech: (m) => m.unit(FOOT_ARCH, "atkP", 1),
    pref: { inf: 20, arch: 55, cav: 15, siege: 10 },
  },
  {
    key: "estepa", name: "Steppe Riders", color: "#c8892f", emblem: "🐎", unique: "estepa", style: "cav",
    blurb: "Fast mounted archers and plentiful hunting.",
    bonuses: ["Hunting and livestock: +10%", "Mounted archers and riders reload 2% faster", "Light cavalry: +22% HP"],
    balanceV4: { hunt: 1.25 / 1.4, lightHp: 1.22 / 1.3, mountedReload: .94/.8 },
    balanceV5: { hunt: 1.10 / 1.4, lightHp: 1.22 / 1.3, mountedReload: .98/.8 },
    techName: "Composite Bow", techDesc: "Riders and mounted archers: +1 range and attack",
    start: (m) => { m.gather(1, 1.4); m.unit(MOUNTED_ARCH, "reload", 0, 0.8); m.unit(["explorador", "cab_ligera"], "hp", 0, 1.3); },
    age: () => {},
    tech: (m) => { m.unit(MOUNTED_ARCH, "range", 1); m.unit(MOUNTED_ARCH, "atkP", 1); },
    pref: { inf: 10, arch: 45, cav: 35, siege: 10 },
  },
  {
    key: "hierro", name: "Iron Clans", color: "#7d8796", emblem: "🪓", unique: "rompe", style: "inf",
    blurb: "Cheap, numerous infantry that tear down walls.",
    balanceV6:{infHp:1.055,infSpeed:1.035},
    bonuses: ["Infantry: +5.5% health, +3.5% speed", "Infantry costs 25% less from Feudal Age", "Gold miners: +15%", "Barracks work 25% faster", "Infantry: +1 damage to buildings per age", "Infantry: +1 pierce armor in Kingdom Age"],
    techName: "Siege Hammers", techDesc: "Infantry: +50% damage to buildings",
    start: (m) => { m.work(["cuartel"], 1.25); m.gather(4, 1.15); },
    age: (m, age) => { if (age === 1) m.cost((d) => d.cls & C.INF, 0.75); m.unit((d) => (d.cls & C.INF) && !(d.cls & C.VILL), "bonus.build", 1); if (age === 2) m.unit((d) => (d.cls & C.INF) && !(d.cls & C.VILL), "armP", 1); },
    tech: (m) => m.unit((d) => (d.cls & C.INF) && !(d.cls & C.VILL), "bldMul", 0, 1.5),
    pref: { inf: 45, arch: 20, cav: 15, siege: 20 },
  },
  {
    key: "sol", name: "Sun Kingdom", color: "#d6b13a", emblem: "🌞", unique: "solar", style: "cav",
    blurb: "Heavy cavalry and prosperous farms.",
    bonuses: ["Stables work 20% faster", "Food gatherers: +9%", "Mill upgrades cost 25% less", "Scouts and light cavalry see 2 more tiles"],
    balanceV5: { food: 1.09 },
    techName: "Dawn Charge", techDesc: "Cavalry: +1 melee armor",
    start: (m) => { m.work(["establo"], 1.2); m.techCost(["collera", "arado", "rotacion"], 0.75); m.unit(["explorador", "cab_ligera"], "los", 2); },
    age: () => {},
    tech: (m) => { m.unit(C.CAV, "armM", 1); },
    pref: { inf: 15, arch: 20, cav: 55, siege: 10 },
  },
  {
    key: "jade", name: "Jade Empire", color: "#2f9a8f", emblem: "🐉", unique: "jade", style: "eco",
    blurb: "Powerful economy, cheap research and firm defenses.",
    balanceV5: { food: 1.04 },
    bonuses: ["Food gatherers: +4%", "Starts with 3 extra villagers, but 200 less food and 50 less wood", "Research costs 10 / 15 / 20% less in Feudal, Kingdom and Imperial Ages", "Town centers support 10 population; towers +20% HP"],
    techName: "Great Wall", techDesc: "Towers and castles: +20% HP and +1 attack",
    start: (m) => { m.bld(["centro"], "pop", 5); m.bld(["torre"], "hp", 0, 1.2); m.startVill(3); m.startRes(0, -200); m.startRes(1, -50); },
    age: (m, age) => { if (age >= 1) m.techDiscount(0.05 + 0.05 * age); },
    tech: (m) => { m.bld(["torre", "castillo"], "hp", 0, 1.2); m.bld(["torre", "castillo"], "atk", 1); },
    pref: { inf: 35, arch: 35, cav: 15, siege: 15 },
  },
];
export const CIV = Object.fromEntries(CIVS.map((c) => [c.key, c]));

// ---------- cartas ----------
// age: era mínima. weight: probabilidad relativa. ai: valor para la máquina (para elegir). civ: solo esa civilización.
// fx(g, p) recibe el mundo y el jugador; puede devolver un efecto temporal { secs, end(g, p) }.
export const CARDS = [
  { key: "cosecha", name: "Golden Harvest", icon: "🌾", age: 0, weight: 3, ai: 5, desc: "+300 food", fx: (g, p) => g.give(p, [300, 0, 0, 0]) },
  { key: "lena", name: "Dry Timber", icon: "🪵", age: 0, weight: 3, ai: 5, desc: "+300 wood", fx: (g, p) => g.give(p, [0, 300, 0, 0]) },
  { key: "caravana", name: "Gold Caravan", icon: "🪙", age: 0, weight: 3, ai: 6, desc: "+250 gold", fx: (g, p) => g.give(p, [0, 0, 250, 0]) },
  { key: "cantera", name: "Open Quarry", icon: "🪨", age: 0, weight: 2, ai: 4, desc: "+250 stone", fx: (g, p) => g.give(p, [0, 0, 0, 250]) },
  { key: "peregrinos", name: "Pilgrims", icon: "🧑‍🌾", age: 0, weight: 3, ai: 7, desc: "4 free villagers at your town center", fx: (g, p) => g.freeUnits(p, "aldeano", 4) },
  { key: "abundancia", name: "Abundance", icon: "✨", age: 0, weight: 2, ai: 8, desc: "All gathering +8% permanently", fx: (g, p) => g.mod(p, (m) => { for (let i = 0; i < 6; i++) m.gather(i, 1.08); }) },
  { key: "carpinteros", name: "Carpenters", icon: "🔨", age: 0, weight: 2, ai: 5, desc: "Villagers build 30% faster", fx: (g, p) => g.mod(p, (m) => m.gather(6, 1.3)) },
  { key: "exploradores", name: "Cartographer’s Map", icon: "🗺️", age: 0, weight: 1, ai: 2, desc: "Reveal the entire map for 60s", fx: (g, p) => { g.reveal(p, 60); } },
  { key: "mercenarios", name: "Mercenaries", icon: "🗡️", age: 1, weight: 3, ai: 8, desc: "6 soldiers of your best infantry line", fx: (g, p) => g.freeUnits(p, g.bestOfCat(p, "inf"), 6) },
  { key: "arqueria", name: "Archery School", icon: "🏹", age: 1, weight: 2, ai: 6, desc: "Archers: +1 range permanently", fx: (g, p) => g.mod(p, (m) => m.unit(C.ARCH, "range", 1)) },
  { key: "escudos", name: "Reinforced Shields", icon: "🛡️", age: 1, weight: 2, ai: 6, desc: "Infantry: +1/+1 armor permanently", fx: (g, p) => g.mod(p, (m) => { m.unit(C.INF, "armM", 1); m.unit(C.INF, "armP", 1); }) },
  { key: "doma", name: "Swift Taming", icon: "🐎", age: 1, weight: 2, ai: 5, desc: "Cavalry: +12% speed permanently", fx: (g, p) => g.mod(p, (m) => m.unit(C.CAV, "speed", 0, 1.12)) },
  { key: "herreros", name: "Travelling Smiths", icon: "⚒️", age: 1, weight: 2, ai: 6, desc: "Your next 2 technologies are free", fx: (g, p) => { g.P[p].freeTechs += 2; } },
  { key: "bandera", name: "Raised Banner", icon: "🚩", age: 1, weight: 2, ai: 6, desc: "All military units deal +25% damage for 90s", fx: (g, p) => g.tempDamage(p, 1.25, 90) },
  { key: "mensajeros", name: "Swift Messengers", icon: "📯", age: 1, weight: 2, ai: 5, desc: "All production +30% for 120s", fx: (g, p) => g.tempWork(p, 1.3, 120) },
  { key: "torres", name: "Watch Towers", icon: "🗼", age: 1, weight: 2, ai: 4, desc: "Towers and town centers: +2 range permanently", fx: (g, p) => g.mod(p, (m) => { m.bld(["torre", "centro", "castillo"], "range", 2); m.bld(["torre", "centro", "castillo"], "los", 2); }) },
  { key: "medicos", name: "Field Medics", icon: "⛑️", age: 1, weight: 2, ai: 6, desc: "Soldiers heal 0.5 HP/s outside combat", fx: (g, p) => g.mod(p, (m) => m.unit(MIL, "regen", 0.5)) },
  { key: "avance", name: "Court Scholars", icon: "📜", age: 1, weight: 2, ai: 5, desc: "Your next age advance takes 40% less time", fx: (g, p) => { g.P[p].ageSpeed = 1.67; } },
  { key: "ingenieros", name: "Engineers", icon: "🛠️", age: 2, weight: 2, ai: 6, desc: "Siege: +25% damage to buildings", fx: (g, p) => g.mod(p, (m) => m.unit(C.SIEGE, "bldMul", 0, 1.25)) },
  { key: "mamp", name: "Carved Stone", icon: "🧱", age: 2, weight: 2, ai: 5, desc: "Buildings: +15% HP", fx: (g, p) => g.mod(p, (m) => m.bld("all", "hp", 0, 1.15)) },
  { key: "saqueo", name: "War Spoils", icon: "💰", age: 2, weight: 2, ai: 5, desc: "Gain 6 gold per enemy killed for 5 minutes", fx: (g, p) => g.tempLoot(p, 6, 300) },
  { key: "leva", name: "General Levy", icon: "🎺", age: 2, weight: 2, ai: 7, desc: "+20 maximum population", fx: (g, p) => { g.P[p].popBonus += 20; } },
  { key: "veteranos", name: "Veterans", icon: "🎖️", age: 2, weight: 2, ai: 7, desc: "All military units: +10% HP permanently", fx: (g, p) => g.mod(p, (m) => m.unit(MIL, "hp", 0, 1.1)) },
  { key: "refuerzos", name: "Reinforcements", icon: "🐴", age: 2, weight: 2, ai: 8, desc: "5 riders of your best cavalry line", fx: (g, p) => g.freeUnits(p, g.bestOfCat(p, "cav"), 5) },
  { key: "tesoro", name: "Royal Treasury", icon: "👑", age: 3, weight: 2, ai: 7, desc: "+500 gold and +500 food", fx: (g, p) => g.give(p, [500, 0, 500, 0]) },
  { key: "conquista", name: "Spirit of Conquest", icon: "⚔️", age: 3, weight: 2, ai: 6, desc: "All military units: +15% damage to buildings", fx: (g, p) => g.mod(p, (m) => m.unit(MIL, "bldMul", 0, 1.15)) },
  // de civilización
  { key: "bosque", civ: "silvanos", name: "Sacred Forest", icon: "🌳", age: 0, weight: 3, ai: 7, desc: "+400 wood and woodcutters +10%", fx: (g, p) => { g.give(p, [0, 400, 0, 0]); g.mod(p, (m) => m.gather(3, 1.1)); } },
  { key: "lluvia", civ: "silvanos", name: "Rain of Arrows", icon: "🌧️", age: 1, weight: 3, ai: 7, desc: "Archers fire 30% faster for 90s", fx: (g, p) => g.tempMod(p, (m) => m.unit(C.ARCH, "reload", 0, 1 / 1.3), (m) => m.unit(C.ARCH, "reload", 0, 1.3), 90) },
  { key: "horda", weightV4: 2, civ: "estepa", name: "The Horde", icon: "🐎", age: 1, weight: 3, ai: 8, desc: "8 riders of your best light cavalry line", fx: (g, p) => g.freeUnits(p, g.P[p].age >= 2 && g.P[p].techs.has("up_ligera") ? "cab_ligera" : "explorador", 8) },
  { key: "pillaje", weightV4: 2, civ: "estepa", name: "Pillage", icon: "💰", age: 1, weight: 3, ai: 6, desc: "Gain 10 gold per enemy killed for 5 minutes", fx: (g, p) => g.tempLoot(p, 10, 300) },
  { key: "muro", civ: "hierro", name: "Shield Wall", icon: "🛡️", age: 1, weight: 3, ai: 7, desc: "Infantry: +2 pierce armor", fx: (g, p) => g.mod(p, (m) => m.unit(C.INF, "armP", 2)) },
  { key: "martillo", civ: "hierro", name: "War Hammer", icon: "🔨", age: 1, weight: 3, ai: 6, desc: "Infantry: +3 attack for 90s", fx: (g, p) => g.tempMod(p, (m) => m.unit(C.INF, "atkM", 3), (m) => m.unit(C.INF, "atkM", -3), 90) },
  { key: "amanecer", civ: "sol", name: "Dawn Charge", icon: "🌅", age: 1, weight: 3, ai: 7, desc: "Cavalry: +2 attack and +20% speed for 60s", fx: (g, p) => g.tempMod(p, (m) => { m.unit(C.CAV, "atkM", 2); m.unit(C.CAV, "speed", 0, 1.2); }, (m) => { m.unit(C.CAV, "atkM", -2); m.unit(C.CAV, "speed", 0, 1 / 1.2); }, 60) },
  { key: "graneros", civ: "sol", name: "Full Granaries", icon: "🍞", age: 0, weight: 3, ai: 7, desc: "+400 food", fx: (g, p) => g.give(p, [400, 0, 0, 0]) },
  { key: "reformas", weightV4: 5, civ: "jade", name: "Reforms", icon: "📜", age: 0, weight: 3, ai: 7, desc: "Your next 3 technologies are free", fx: (g, p) => { g.P[p].freeTechs += 3; } },
  { key: "canal", weightV4: 5, civ: "jade", name: "Grand Canal", icon: "🌊", age: 1, weight: 3, ai: 6, desc: "All gathering +20% for 4 minutes", fx: (g, p) => g.tempMod(p, (m) => { for (let i = 0; i < 6; i++) m.gather(i, 1.2); }, (m) => { for (let i = 0; i < 6; i++) m.gather(i, 1 / 1.2); }, 240) },
  // Revision 4: 20 additional, independent cards. Permanent bonuses are offered once.
  { key: "supply_train", name: "Supply Train", icon: "🛒", age: 0, weight: 2, ai: 6, category: "economy", desc: "+200 food and +200 wood", fx: (g,p) => g.give(p,[200,200,0,0]) },
  { key: "stoneworks", name: "Stoneworks", icon: "⛏️", age: 0, weight: 2, ai: 5, category: "city", desc: "+150 wood and +200 stone", fx: (g,p) => g.give(p,[0,150,0,200]) },
  { key: "guild_charter", name: "Guild Charter", icon: "⚖️", age: 0, weight: 2, ai: 5, category: "economy", desc: "+200 gold and +150 wood", fx: (g,p) => g.give(p,[0,150,200,0]) },
  { key: "field_tools", name: "Field Tools", icon: "🛠️", age: 0, weight: 2, ai: 6, category: "economy", permanent: true, desc: "Villagers carry +3 resources permanently", fx: (g,p) => g.mod(p,m => m.carry(3)) },
  { key: "deep_mines", name: "Deep Mines", icon: "💎", age: 1, weight: 2, ai: 5, category: "economy", permanent: true, desc: "Gold and stone gathering +12%", fx: (g,p) => g.mod(p,m => { m.gather(4,1.12); m.gather(5,1.12); }) },
  { key: "irrigation", name: "Irrigation", icon: "💧", age: 1, weight: 2, ai: 6, category: "economy", permanent: true, desc: "Farms gain +75 food and +8% gathering speed", fx: (g,p) => g.mod(p,m => { m.farm(75); m.gather(2,1.08); }) },
  { key: "settlers", name: "New Settlers", icon: "🧑‍🌾", age: 0, weight: 2, ai: 7, category: "economy", desc: "3 free villagers and +100 wood", fx: (g,p) => { g.freeUnits(p,"aldeano",3); g.give(p,[0,100,0,0]); } },
  { key: "rapid_muster", name: "Rapid Muster", icon: "🥁", age: 1, weight: 2, ai: 6, category: "military", permanent: true, desc: "Barracks, ranges and stables work +15% faster", fx: (g,p) => g.mod(p,m => m.work(["cuartel","galeria","establo"],1.15)) },
  { key: "spear_wall", name: "Spear Wall", icon: "🔱", age: 1, weight: 2, ai: 5, category: "military", permanent: true, desc: "Spearmen deal +4 damage against cavalry", fx: (g,p) => g.mod(p,m => m.unit(C.SPEAR,"bonus.cav",4)) },
  { key: "fletcher", name: "Master Fletcher", icon: "🏹", age: 1, weight: 2, ai: 5, category: "military", permanent: true, desc: "Archers gain +8 percentage points of accuracy", fx: (g,p) => g.mod(p,m => m.unit(C.ARCH,"acc",.08)) },
  { key: "shock_cavalry", name: "Shock Cavalry", icon: "🐎", age: 2, weight: 2, ai: 5, category: "military", permanent: true, desc: "Cavalry deal +3 damage against archers", fx: (g,p) => g.mod(p,m => m.unit(C.CAV,"bonus.arch",3)) },
  { key: "siege_armor", name: "Reinforced Siege", icon: "🛡️", age: 2, weight: 2, ai: 6, category: "military", permanent: true, desc: "Siege engines gain +18% HP", fx: (g,p) => g.mod(p,m => m.unit(C.SIEGE,"hp",0,1.18)) },
  { key: "siege_train", name: "Siege Train", icon: "🪵", age: 2, weight: 2, ai: 7, category: "military", desc: "2 free battering rams", fx: (g,p) => g.freeUnits(p,"ariete",2) },
  { key: "reserve_guard", name: "Reserve Guard", icon: "🎯", age: 1, weight: 2, ai: 6, category: "military", desc: "4 free archers of your best archer line", fx: (g,p) => g.freeUnits(p,g.bestOfCat(p,"arch"),4) },
  { key: "fortified_roofs", name: "Fortified Roofs", icon: "🏰", age: 1, weight: 2, ai: 5, category: "city", permanent: true, desc: "Buildings gain +2 pierce armor", fx: (g,p) => g.mod(p,m => m.bld("all","armP",2)) },
  { key: "town_charter", name: "Town Charter", icon: "📜", age: 1, weight: 2, ai: 6, category: "city", permanent: true, desc: "Town centers gain +5 population capacity and +15% HP", fx: (g,p) => g.mod(p,m => {m.bld(["centro"],"pop",5);m.bld(["centro"],"hp",0,1.15);}) },
  { key: "road_network", name: "Road Network", icon: "🛤️", age: 0, weight: 2, ai: 6, category: "economy", permanent: true, desc: "Villagers move 12% faster", fx: (g,p) => g.mod(p,m => m.unit(C.VILL,"speed",0,1.12)) },
  { key: "academy", name: "Royal Academy", icon: "📚", age: 1, weight: 2, ai: 6, category: "technology", desc: "Next technology is free and +200 gold", fx: (g,p) => {g.P[p].freeTechs++;g.give(p,[0,0,200,0]);} },
  { key: "royal_arsenal", name: "Royal Arsenal", icon: "⚒️", age: 2, weight: 2, ai: 6, category: "technology", desc: "+300 gold and +200 stone", fx: (g,p) => g.give(p,[0,0,300,200]) },
  { key: "last_stand", name: "Last Stand", icon: "🚩", age: 3, weight: 2, ai: 7, category: "military", desc: "Army +15% damage and all production +20% for 60s", fx: (g,p) => {g.tempDamage(p,1.15,60);g.tempWork(p,1.2,60);} },
];
export const BASE_CARDS = 36;
export const CARD_CHOICE_SECONDS = 4;
export const CARD_ART = Object.fromEntries(CARDS.map((c,i)=>[c.key,i]));
export const CARD_CATEGORY = card => card.category || (card.civ ? "civilization" : ["cosecha","lena","caravana","cantera","peregrinos","abundancia","carpinteros"].includes(card.key) ? "economy" : ["herreros","avance","mensajeros","exploradores"].includes(card.key) ? "technology" : ["torres","mamp","leva"].includes(card.key) ? "city" : "military");
export const CARD = Object.fromEntries(CARDS.map((c) => [c.key, c]));
export const CARD_EVERY = 240;    // segundos entre cartas (además de una al subir de era)

// ---------- mapa ----------
export const MAP_SIZES = [
  { key: "pequeno", name: "Small", size: 144, players: 2 },
  { key: "mediano", name: "Medium", size: 192, players: 4 },
  { key: "grande", name: "Large", size: 256, players: 6 },
  { key: "enorme", name: "Huge", size: 384, players: 8 },
  { key: "gigante", name: "Giant", size: 512, players: 8 },
];
export const MAP_TYPES = [
  { key: "arabia", name: "Arabia", desc: "Open desert, oases and attack routes" },
  { key: "arena", name: "Arena", desc: "Fortified towns from the start" },
  { key: "migraciones", name: "Migrations", desc: "Home islands and a continent to settle", naval: true },
  { key: "selva_negra", name: "Black Forest", desc: "Dense forest, clearings and narrow passes" },
  { key: "costas", name: "Ocean Coast", desc: "Land battles and naval routes", naval: true },
  { key: "pradera", name: "Meadow", desc: "Open fields with small groves" },
  { key: "bosque", name: "Deep Forest", desc: "Abundant timber and narrow paths" },
  { key: "lagos", name: "Lakes", desc: "Lakes force armies around them", naval: true },
];
export const POP_LIMITS = [150, 200, 300, 500];
export const TIME_LIMITS = [0, 30, 45, 60];   // minutos; 0 = sin límite
export const LEVELS = [
  { key: "facil", name: "Easy", eco: 0.8, think: 3, attackAt: 1020 },
  { key: "normal", name: "Normal", eco: 1, think: 2, attackAt: 780 },
  { key: "dificil", name: "Hard", eco: 1.15, think: 1, attackAt: 660 },
];
export const PLAYER_COLORS = ["#2f6fe0", "#d83a35", "#2fa84f", "#e0b52a", "#17b5c4", "#9b4fd8", "#9a9a9a", "#e2792a"];
export const PLAYER_COLOR_NAMES = ["blue", "red", "green", "yellow", "cyan", "purple", "gray", "orange"];

// Decisiones por defecto del mayordomo (la «IA» que ejecuta lo que decides).
export const DEFAULT_DECISIONS = {
  eco: { f: 45, w: 35, g: 15, s: 5 },
  vill: 80,
  posture: "crecer",
  army: { inf: 30, arch: 30, cav: 30, siege: 10 },
  focus: "eco",
  target: null,
  autoAge: false,
};
