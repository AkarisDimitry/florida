// Datos de «Imperio»: unidades, edificios, investigaciones, eras, civilizaciones y cartas.
// Las cifras (costes, tiempos, vida, ataque, armaduras, alcances, bonus y ritmos de recolección) siguen las magnitudes del
// género (estrategia en tiempo real medieval clásica), para que el equilibrio sea el conocido: piedra-papel-tijera entre
// infantería, arqueros, caballería y asedio. Los nombres, civilizaciones, bonus y cartas son propios.
// Tiempos en segundos de juego; velocidades en casillas por segundo; costes [comida, madera, oro, piedra].

export const RES = ["comida", "madera", "oro", "piedra"];
export const RES_ICON = ["🍖", "🪵", "🪙", "🪨"];

// Clases (deben coincidir con motor.ts)
export const C = { INF: 1, ARCH: 2, CAV: 4, SIEGE: 8, SPEAR: 16, VILL: 32 };
export const UF = { RANGED: 1, BLDONLY: 2, VILL: 4 };
export const BFL = { DFOOD: 1, DWOOD: 2, DMINE: 4, PASS: 8, FARM: 16, HOME: 32 };

export const AGES = [
  { name: "Era de la Aldea", short: "Aldea" },
  { name: "Era Feudal", short: "Feudal", cost: [500, 0, 0, 0], time: 130, need: 2, from: ["cuartel", "molino", "aserradero", "campamento"] },
  { name: "Era de los Reinos", short: "Reinos", cost: [800, 0, 200, 0], time: 160, need: 2, from: ["galeria", "establo", "herreria", "mercado"] },
  { name: "Era Imperial", short: "Imperial", cost: [1000, 0, 800, 0], time: 190, need: 2, from: ["taller", "universidad", "castillo"], castleCounts: 2 },
];

// bonus: { inf, arch, cav, siege, spear, build, vill }
const u = (o) => ({ minr: 0, acc: 1, area: 0, rad: 0.3, bonus: {}, flags: 0, carry: 0, regen: 0, armM: 0, armP: 0, atkM: 0, atkP: 0, range: 0, reload: 2, ...o });

export const UNITS = [
  u({ key: "aldeano", name: "Aldeano", icon: "🧑‍🌾", bld: "centro", age: 0, cost: [50, 0, 0, 0], time: 25, hp: 25, speed: 0.8, atkM: 3, los: 4, cls: C.VILL, flags: UF.VILL, carry: 10 }),
  u({ key: "milicia", name: "Milicia", icon: "🗡️", line: "espada", cat: "inf", bld: "cuartel", age: 0, cost: [50, 0, 20, 0], time: 21, hp: 40, speed: 0.9, atkM: 4, armP: 1, los: 4, cls: C.INF }),
  u({ key: "hombre_armas", name: "Hombre de armas", icon: "🗡️", line: "espada", cat: "inf", bld: "cuartel", age: 1, cost: [50, 0, 20, 0], time: 21, hp: 45, speed: 0.96, atkM: 6, armP: 1, los: 4, cls: C.INF }),
  u({ key: "espadachin", name: "Espadachín", icon: "⚔️", line: "espada", cat: "inf", bld: "cuartel", age: 2, cost: [50, 0, 20, 0], time: 21, hp: 60, speed: 0.96, atkM: 9, armM: 1, armP: 1, los: 5, cls: C.INF }),
  u({ key: "campeon", name: "Campeón", icon: "⚔️", line: "espada", cat: "inf", bld: "cuartel", age: 3, cost: [50, 0, 20, 0], time: 21, hp: 70, speed: 0.96, atkM: 14, armM: 1, armP: 1, los: 5, cls: C.INF }),
  u({ key: "lancero", name: "Lancero", icon: "🔱", line: "lanza", cat: "inf", bld: "cuartel", age: 1, cost: [35, 25, 0, 0], time: 22, hp: 45, speed: 1.0, atkM: 3, reload: 3, los: 4, cls: C.INF | C.SPEAR, bonus: { cav: 15, siege: 0 } }),
  u({ key: "piquero", name: "Piquero", icon: "🔱", line: "lanza", cat: "inf", bld: "cuartel", age: 2, cost: [35, 25, 0, 0], time: 22, hp: 55, speed: 1.0, atkM: 4, reload: 3, los: 4, cls: C.INF | C.SPEAR, bonus: { cav: 22 } }),
  u({ key: "alabardero", name: "Alabardero", icon: "🔱", line: "lanza", cat: "inf", bld: "cuartel", age: 3, cost: [35, 25, 0, 0], time: 22, hp: 60, speed: 1.0, atkM: 6, reload: 3, los: 4, cls: C.INF | C.SPEAR, bonus: { cav: 32 } }),
  u({ key: "arquero", name: "Arquero", icon: "🏹", line: "arco", cat: "arch", bld: "galeria", age: 1, cost: [0, 25, 45, 0], time: 35, hp: 30, speed: 0.96, atkP: 4, range: 4, los: 6, acc: 0.8, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "ballestero", name: "Ballestero", icon: "🏹", line: "arco", cat: "arch", bld: "galeria", age: 2, cost: [0, 25, 45, 0], time: 27, hp: 35, speed: 0.96, atkP: 5, range: 5, los: 7, acc: 0.85, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "arbalestero", name: "Arbalestero", icon: "🏹", line: "arco", cat: "arch", bld: "galeria", age: 3, cost: [0, 25, 45, 0], time: 27, hp: 40, speed: 0.96, atkP: 6, range: 5, los: 7, acc: 0.9, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "hostigador", name: "Hostigador", icon: "🎯", line: "hostig", cat: "arch", bld: "galeria", age: 1, cost: [25, 35, 0, 0], time: 26, hp: 30, speed: 0.96, atkP: 2, armP: 3, range: 4, reload: 3, los: 6, acc: 0.9, cls: C.ARCH, flags: UF.RANGED, bonus: { arch: 3, spear: 3 } }),
  u({ key: "hostigador_elite", name: "Hostigador de élite", icon: "🎯", line: "hostig", cat: "arch", bld: "galeria", age: 2, cost: [25, 35, 0, 0], time: 22, hp: 35, speed: 0.96, atkP: 3, armP: 4, range: 5, reload: 3, los: 7, acc: 0.9, cls: C.ARCH, flags: UF.RANGED, bonus: { arch: 4, spear: 3 } }),
  u({ key: "explorador", name: "Explorador", icon: "🐎", line: "ligera", cat: "cav", bld: "establo", age: 1, cost: [80, 0, 0, 0], time: 30, hp: 45, speed: 1.2, atkM: 3, armP: 2, los: 6, cls: C.CAV }),
  u({ key: "cab_ligera", name: "Caballería ligera", icon: "🐎", line: "ligera", cat: "cav", bld: "establo", age: 2, cost: [80, 0, 0, 0], time: 30, hp: 60, speed: 1.5, atkM: 7, armP: 2, los: 8, cls: C.CAV }),
  u({ key: "caballero", name: "Caballero", icon: "🛡️", line: "pesada", cat: "cav", bld: "establo", age: 2, cost: [60, 0, 75, 0], time: 30, hp: 100, speed: 1.35, atkM: 10, armM: 2, armP: 2, reload: 1.8, los: 4, cls: C.CAV }),
  u({ key: "caballero_pesado", name: "Caballero pesado", icon: "🛡️", line: "pesada", cat: "cav", bld: "establo", age: 3, cost: [60, 0, 75, 0], time: 30, hp: 120, speed: 1.35, atkM: 12, armM: 2, armP: 2, reload: 1.8, los: 4, cls: C.CAV }),
  u({ key: "arquero_caballo", name: "Arquero a caballo", icon: "🏇", line: "jinete", cat: "arch", bld: "galeria", age: 2, cost: [0, 40, 60, 0], time: 37, hp: 50, speed: 1.4, atkP: 6, range: 4, los: 5, acc: 0.5, cls: C.ARCH, flags: UF.RANGED }),
  u({ key: "ariete", name: "Ariete", icon: "🪵", line: "ariete", cat: "siege", bld: "taller", age: 2, cost: [0, 160, 75, 0], time: 36, hp: 175, speed: 0.6, atkM: 2, armP: 180, reload: 5, los: 3, rad: 0.45, cls: C.SIEGE, flags: UF.BLDONLY, bonus: { build: 150 } }),
  u({ key: "mangonel", name: "Mangonel", icon: "☄️", line: "mangonel", cat: "siege", bld: "taller", age: 2, cost: [0, 160, 135, 0], time: 46, hp: 50, speed: 0.6, atkM: 40, armP: 6, range: 7, minr: 3, reload: 6, los: 9, area: 1, rad: 0.45, cls: C.SIEGE, flags: UF.RANGED, bonus: { build: 35 } }),
  u({ key: "onagro", name: "Onagro", icon: "☄️", line: "mangonel", cat: "siege", bld: "taller", age: 3, cost: [0, 160, 135, 0], time: 46, hp: 60, speed: 0.6, atkM: 55, armP: 8, range: 8, minr: 3, reload: 6, los: 10, area: 1.2, rad: 0.45, cls: C.SIEGE, flags: UF.RANGED, bonus: { build: 45 } }),
  u({ key: "escorpion", name: "Escorpión", icon: "🎯", line: "escorpion", cat: "siege", bld: "taller", age: 2, cost: [0, 75, 75, 0], time: 30, hp: 40, speed: 0.65, atkP: 11, armP: 7, range: 7, minr: 2, reload: 3.6, los: 9, rad: 0.4, cls: C.SIEGE, flags: UF.RANGED, bonus: { inf: 2 } }),
  // únicas (se entrenan en el castillo)
  u({ key: "tejo", name: "Arquero de tejo", icon: "🏹", line: "unica", cat: "arch", bld: "castillo", age: 2, cost: [0, 35, 40, 0], time: 19, hp: 35, speed: 0.96, atkP: 6, range: 5, los: 7, acc: 0.85, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "tejo_e", name: "Arquero de tejo de élite", icon: "🏹", line: "unica", cat: "arch", bld: "castillo", age: 3, cost: [0, 35, 40, 0], time: 19, hp: 40, speed: 0.96, atkP: 7, range: 6, los: 8, acc: 0.9, cls: C.ARCH, flags: UF.RANGED, bonus: { spear: 3 } }),
  u({ key: "estepa", name: "Jinete de la estepa", icon: "🏇", line: "unica", cat: "arch", bld: "castillo", age: 2, cost: [0, 55, 65, 0], time: 26, hp: 60, speed: 1.45, atkP: 6, range: 4, reload: 2.1, los: 6, acc: 0.95, cls: C.ARCH, flags: UF.RANGED, bonus: { siege: 3 } }),
  u({ key: "estepa_e", name: "Jinete de la estepa de élite", icon: "🏇", line: "unica", cat: "arch", bld: "castillo", age: 3, cost: [0, 55, 65, 0], time: 26, hp: 60, speed: 1.45, atkP: 8, armP: 1, range: 4, reload: 2.1, los: 6, acc: 0.95, cls: C.ARCH, flags: UF.RANGED, bonus: { siege: 5 } }),
  u({ key: "rompe", name: "Rompeescudos", icon: "🪓", line: "unica", cat: "inf", bld: "castillo", age: 2, cost: [52, 0, 26, 0], time: 16, hp: 60, speed: 1.05, atkM: 10, armP: 6, los: 3, cls: C.INF, bonus: { arch: 6, build: 2 } }),
  u({ key: "rompe_e", name: "Rompeescudos de élite", icon: "🪓", line: "unica", cat: "inf", bld: "castillo", age: 3, cost: [52, 0, 26, 0], time: 16, hp: 70, speed: 1.05, atkM: 12, armP: 8, los: 5, cls: C.INF, bonus: { arch: 10, build: 3 } }),
  u({ key: "solar", name: "Guardia solar", icon: "🌞", line: "unica", cat: "cav", bld: "castillo", age: 2, cost: [70, 0, 75, 0], time: 30, hp: 100, speed: 1.35, atkM: 11, armM: 2, armP: 2, reload: 1.9, los: 4, cls: C.CAV, bonus: { inf: 4 } }),
  u({ key: "solar_e", name: "Guardia solar de élite", icon: "🌞", line: "unica", cat: "cav", bld: "castillo", age: 3, cost: [70, 0, 75, 0], time: 30, hp: 120, speed: 1.35, atkM: 13, armM: 3, armP: 2, reload: 1.9, los: 5, cls: C.CAV, bonus: { inf: 6 } }),
  u({ key: "jade", name: "Guardia de jade", icon: "🟢", line: "unica", cat: "inf", bld: "castillo", age: 2, cost: [60, 0, 40, 0], time: 18, hp: 80, speed: 0.95, atkM: 8, armM: 2, armP: 2, los: 4, cls: C.INF | C.SPEAR, bonus: { cav: 12, build: 3 } }),
  u({ key: "jade_e", name: "Guardia de jade de élite", icon: "🟢", line: "unica", cat: "inf", bld: "castillo", age: 3, cost: [60, 0, 40, 0], time: 18, hp: 95, speed: 0.95, atkM: 10, armM: 3, armP: 3, los: 5, cls: C.INF | C.SPEAR, bonus: { cav: 18, build: 4 } }),
];
export const UT = Object.fromEntries(UNITS.map((x, i) => [x.key, i]));

// Edificios. size en casillas; pop = población que aloja.
const b = (o) => ({ armM: 0, armP: 0, atk: 0, range: 0, reload: 2, flags: 0, arrows: 0, garr: 0, food: 0, pop: 0, age: 0, bonusP: 0, ...o });
export const BUILDINGS = [
  b({ key: "centro", name: "Centro urbano", icon: "🏛️", size: 4, hp: 2400, armM: 3, armP: 5, cost: [0, 275, 0, 100], time: 100, atk: 5, range: 6, los: 8, arrows: 1, garr: 15, pop: 5,
    flags: BFL.DFOOD | BFL.DWOOD | BFL.DMINE | BFL.HOME }),
  b({ key: "casa", name: "Casa", icon: "🏠", size: 2, hp: 550, armP: 7, cost: [0, 25, 0, 0], time: 25, los: 2, pop: 5 }),
  b({ key: "molino", name: "Molino", icon: "🌾", size: 2, hp: 600, armP: 7, cost: [0, 100, 0, 0], time: 35, los: 5, flags: BFL.DFOOD }),
  b({ key: "aserradero", name: "Aserradero", icon: "🪓", size: 2, hp: 600, armP: 7, cost: [0, 100, 0, 0], time: 35, los: 5, flags: BFL.DWOOD }),
  b({ key: "campamento", name: "Campamento minero", icon: "⛏️", size: 2, hp: 600, armP: 7, cost: [0, 100, 0, 0], time: 35, los: 5, flags: BFL.DMINE }),
  b({ key: "granja", name: "Granja", icon: "🟫", size: 3, hp: 480, cost: [0, 60, 0, 0], time: 15, los: 1, food: 175, flags: BFL.PASS | BFL.FARM }),
  b({ key: "cuartel", name: "Cuartel", icon: "⚔️", size: 3, hp: 1200, armP: 7, cost: [0, 175, 0, 0], time: 50, los: 5 }),
  b({ key: "galeria", name: "Galería de tiro", icon: "🏹", size: 3, hp: 1500, armM: 1, armP: 8, cost: [0, 175, 0, 0], time: 50, los: 5, age: 1 }),
  b({ key: "establo", name: "Establo", icon: "🐎", size: 3, hp: 1500, armM: 1, armP: 8, cost: [0, 175, 0, 0], time: 50, los: 5, age: 1 }),
  b({ key: "herreria", name: "Herrería", icon: "🔨", size: 3, hp: 1800, armP: 7, cost: [0, 150, 0, 0], time: 40, los: 5, age: 1 }),
  b({ key: "mercado", name: "Mercado", icon: "⚖️", size: 4, hp: 1800, armM: 1, armP: 8, cost: [0, 175, 0, 0], time: 60, los: 5, age: 1 }),
  b({ key: "torre", name: "Torre", icon: "🗼", size: 1, hp: 850, armM: 1, armP: 7, cost: [0, 35, 0, 125], time: 80, atk: 5, range: 8, los: 10, arrows: 1, age: 1 }),
  b({ key: "taller", name: "Taller de asedio", icon: "🛠️", size: 4, hp: 1500, armM: 1, armP: 8, cost: [0, 200, 0, 0], time: 40, los: 5, age: 2 }),
  b({ key: "universidad", name: "Universidad", icon: "🎓", size: 4, hp: 2100, armM: 2, armP: 9, cost: [0, 200, 0, 0], time: 60, los: 5, age: 2 }),
  b({ key: "castillo", name: "Castillo", icon: "🏰", size: 4, hp: 4800, armM: 8, armP: 11, cost: [0, 0, 0, 650], time: 200, atk: 11, range: 8, los: 11, arrows: 4, garr: 10, flags: BFL.HOME, age: 2 }),
];
export const BT = Object.fromEntries(BUILDINGS.map((x, i) => [x.key, i]));

// Ritmos de recolección por segundo: bayas, caza, granja, madera, oro, piedra; y construir (multiplicador). Es el orden
// de m.gather(i) en tecnologías, civilizaciones y cartas (el motor traduce sus tipos de recurso en gatherRate).
export const GATHER = [0.31, 0.41, 0.32, 0.39, 0.38, 0.36, 1];
// Recurso por casilla: árbol, oro, piedra, arbusto de bayas, ganado.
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
  { key: "telar", name: "Telar", bld: "centro", age: 0, cost: [0, 0, 50, 0], time: 25, desc: "Aldeanos +15 vida y +1/+2 de armadura", fx: (m) => { m.unit(C.VILL, "hp", 15); m.unit(C.VILL, "armM", 1); m.unit(C.VILL, "armP", 2); } },
  { key: "carretilla", name: "Carretilla", bld: "centro", age: 1, cost: [175, 50, 0, 0], time: 75, desc: "Aldeanos +10 % velocidad y +25 % de carga", fx: (m) => { m.unit(C.VILL, "speed", 0, 1.1); m.carry(3); } },
  { key: "carro", name: "Carro de mano", bld: "centro", age: 2, cost: [300, 200, 0, 0], time: 55, need: "carretilla", desc: "Aldeanos +10 % velocidad y +50 % de carga", fx: (m) => { m.unit(C.VILL, "speed", 0, 1.1); m.carry(5); } },
  { key: "vigia", name: "Vigía", bld: "centro", age: 1, cost: [75, 0, 0, 0], time: 25, desc: "Edificios ven 4 casillas más", fx: (m) => m.bld("all", "los", 4) },
  { key: "hacha", name: "Hachas mejoradas", bld: "aserradero", age: 1, cost: [100, 50, 0, 0], time: 25, desc: "Leñadores +20 %", fx: (m) => m.gather(3, 1.2) },
  { key: "sierra", name: "Sierra de arco", bld: "aserradero", age: 2, cost: [150, 100, 0, 0], time: 50, need: "hacha", desc: "Leñadores +20 %", fx: (m) => m.gather(3, 1.2) },
  { key: "sierra2", name: "Sierra de dos mangos", bld: "aserradero", age: 3, cost: [300, 200, 0, 0], time: 100, need: "sierra", desc: "Leñadores +10 %", fx: (m) => m.gather(3, 1.1) },
  { key: "collera", name: "Collera", bld: "molino", age: 1, cost: [75, 75, 0, 0], time: 20, desc: "Granjas +75 de comida", fx: (m) => m.farm(75) },
  { key: "arado", name: "Arado pesado", bld: "molino", age: 2, cost: [125, 125, 0, 0], time: 40, need: "collera", desc: "Granjas +125 de comida y +5 % de ritmo", fx: (m) => { m.farm(125); m.gather(2, 1.05); } },
  { key: "rotacion", name: "Rotación de cultivos", bld: "molino", age: 3, cost: [250, 250, 0, 0], time: 70, need: "arado", desc: "Granjas +175 de comida", fx: (m) => m.farm(175) },
  { key: "oro1", name: "Vetas de oro", bld: "campamento", age: 1, cost: [100, 75, 0, 0], time: 30, desc: "Mineros de oro +15 %", fx: (m) => m.gather(4, 1.15) },
  { key: "oro2", name: "Pozos de oro", bld: "campamento", age: 2, cost: [175, 75, 0, 0], time: 75, need: "oro1", desc: "Mineros de oro +15 %", fx: (m) => m.gather(4, 1.15) },
  { key: "piedra1", name: "Cantería", bld: "campamento", age: 1, cost: [100, 75, 0, 0], time: 30, desc: "Canteros +15 %", fx: (m) => m.gather(5, 1.15) },
  { key: "piedra2", name: "Cantería profunda", bld: "campamento", age: 2, cost: [175, 75, 0, 0], time: 75, need: "piedra1", desc: "Canteros +15 %", fx: (m) => m.gather(5, 1.15) },
  // herrería
  { key: "forja1", name: "Forja", bld: "herreria", age: 1, cost: [150, 0, 0, 0], time: 50, mil: "melee", desc: "Infantería y caballería +1 ataque", fx: (m) => m.unit(INFCAV, "atkM", 1) },
  { key: "forja2", name: "Fundición", bld: "herreria", age: 2, cost: [220, 0, 120, 0], time: 75, need: "forja1", mil: "melee", desc: "Infantería y caballería +1 ataque", fx: (m) => m.unit(INFCAV, "atkM", 1) },
  { key: "forja3", name: "Alto horno", bld: "herreria", age: 3, cost: [275, 0, 225, 0], time: 100, need: "forja2", mil: "melee", desc: "Infantería y caballería +2 ataque", fx: (m) => m.unit(INFCAV, "atkM", 2) },
  { key: "flecha1", name: "Emplumado", bld: "herreria", age: 1, cost: [100, 0, 50, 0], time: 30, mil: "arch", desc: "Arqueros, torres y centros +1 ataque y +1 alcance", fx: (m) => { m.unit(C.ARCH, "atkP", 1); m.unit(C.ARCH, "range", 1); m.unit(C.ARCH, "los", 1); m.bld(["torre", "centro", "castillo"], "atk", 1); m.bld(["torre", "centro", "castillo"], "range", 1); } },
  { key: "flecha2", name: "Puntas de punzón", bld: "herreria", age: 2, cost: [200, 0, 100, 0], time: 35, need: "flecha1", mil: "arch", desc: "Arqueros y torres +1 ataque y +1 alcance", fx: (m) => { m.unit(C.ARCH, "atkP", 1); m.unit(C.ARCH, "range", 1); m.unit(C.ARCH, "los", 1); m.bld(["torre", "centro", "castillo"], "atk", 1); m.bld(["torre", "centro", "castillo"], "range", 1); } },
  { key: "flecha3", name: "Brazal", bld: "herreria", age: 3, cost: [300, 0, 200, 0], time: 40, need: "flecha2", mil: "arch", desc: "Arqueros y torres +1 ataque y +1 alcance", fx: (m) => { m.unit(C.ARCH, "atkP", 1); m.unit(C.ARCH, "range", 1); m.unit(C.ARCH, "los", 1); m.bld(["torre", "centro", "castillo"], "atk", 1); m.bld(["torre", "centro", "castillo"], "range", 1); } },
  { key: "ainf1", name: "Escamas de infantería", bld: "herreria", age: 1, cost: [100, 0, 0, 0], time: 40, mil: "inf", desc: "Infantería +1/+1 de armadura", fx: (m) => { m.unit(C.INF, "armM", 1); m.unit(C.INF, "armP", 1); } },
  { key: "ainf2", name: "Malla de infantería", bld: "herreria", age: 2, cost: [200, 0, 100, 0], time: 55, need: "ainf1", mil: "inf", desc: "Infantería +1/+1 de armadura", fx: (m) => { m.unit(C.INF, "armM", 1); m.unit(C.INF, "armP", 1); } },
  { key: "ainf3", name: "Placas de infantería", bld: "herreria", age: 3, cost: [300, 0, 150, 0], time: 70, need: "ainf2", mil: "inf", desc: "Infantería +1/+2 de armadura", fx: (m) => { m.unit(C.INF, "armM", 1); m.unit(C.INF, "armP", 2); } },
  { key: "acab1", name: "Barda de escamas", bld: "herreria", age: 1, cost: [150, 0, 0, 0], time: 45, mil: "cav", desc: "Caballería +1/+1 de armadura", fx: (m) => { m.unit(C.CAV, "armM", 1); m.unit(C.CAV, "armP", 1); } },
  { key: "acab2", name: "Barda de malla", bld: "herreria", age: 2, cost: [250, 0, 150, 0], time: 60, need: "acab1", mil: "cav", desc: "Caballería +1/+1 de armadura", fx: (m) => { m.unit(C.CAV, "armM", 1); m.unit(C.CAV, "armP", 1); } },
  { key: "acab3", name: "Barda de placas", bld: "herreria", age: 3, cost: [350, 0, 200, 0], time: 75, need: "acab2", mil: "cav", desc: "Caballería +1/+2 de armadura", fx: (m) => { m.unit(C.CAV, "armM", 1); m.unit(C.CAV, "armP", 2); } },
  { key: "aarc1", name: "Acolchado de arquero", bld: "herreria", age: 1, cost: [100, 0, 0, 0], time: 40, mil: "arch", desc: "Arqueros +1/+1 de armadura", fx: (m) => { m.unit(C.ARCH, "armM", 1); m.unit(C.ARCH, "armP", 1); } },
  { key: "aarc2", name: "Cuero de arquero", bld: "herreria", age: 2, cost: [150, 0, 150, 0], time: 55, need: "aarc1", mil: "arch", desc: "Arqueros +1/+1 de armadura", fx: (m) => { m.unit(C.ARCH, "armM", 1); m.unit(C.ARCH, "armP", 1); } },
  { key: "aarc3", name: "Anillas de arquero", bld: "herreria", age: 3, cost: [250, 0, 250, 0], time: 70, need: "aarc2", mil: "arch", desc: "Arqueros +1/+2 de armadura", fx: (m) => { m.unit(C.ARCH, "armM", 1); m.unit(C.ARCH, "armP", 2); } },
  // mejoras de línea (convierten las unidades que ya existen)
  { key: "up_armas", name: "Hombre de armas", bld: "cuartel", age: 1, cost: [100, 0, 40, 0], time: 40, line: ["milicia", "hombre_armas"], mil: "inf" },
  { key: "up_espada", name: "Espadachín", bld: "cuartel", age: 2, cost: [150, 0, 65, 0], time: 40, need: "up_armas", line: ["hombre_armas", "espadachin"], mil: "inf" },
  { key: "up_campeon", name: "Campeón", bld: "cuartel", age: 3, cost: [850, 0, 450, 0], time: 115, need: "up_espada", line: ["espadachin", "campeon"], mil: "inf" },
  { key: "up_pica", name: "Piquero", bld: "cuartel", age: 2, cost: [160, 0, 90, 0], time: 35, line: ["lancero", "piquero"], mil: "inf" },
  { key: "up_alab", name: "Alabardero", bld: "cuartel", age: 3, cost: [300, 0, 600, 0], time: 50, need: "up_pica", line: ["piquero", "alabardero"], mil: "inf" },
  { key: "up_balle", name: "Ballestero", bld: "galeria", age: 2, cost: [175, 0, 100, 0], time: 35, line: ["arquero", "ballestero"], mil: "arch" },
  { key: "up_arba", name: "Arbalestero", bld: "galeria", age: 3, cost: [450, 0, 350, 0], time: 50, need: "up_balle", line: ["ballestero", "arbalestero"], mil: "arch" },
  { key: "up_hostig", name: "Hostigador de élite", bld: "galeria", age: 2, cost: [0, 230, 130, 0], time: 50, line: ["hostigador", "hostigador_elite"], mil: "arch" },
  { key: "up_ligera", name: "Caballería ligera", bld: "establo", age: 2, cost: [150, 0, 50, 0], time: 45, line: ["explorador", "cab_ligera"], mil: "cav" },
  { key: "up_pesada", name: "Caballero pesado", bld: "establo", age: 3, cost: [300, 0, 300, 0], time: 80, line: ["caballero", "caballero_pesado"], mil: "cav" },
  { key: "up_onagro", name: "Onagro", bld: "taller", age: 3, cost: [800, 0, 500, 0], time: 75, line: ["mangonel", "onagro"], mil: "siege" },
  { key: "up_unica", name: "Unidad única de élite", bld: "castillo", age: 3, cost: [900, 0, 600, 0], time: 60, unique: true, mil: "unique" },
  // otras
  { key: "linajes", name: "Linajes", bld: "establo", age: 2, cost: [150, 0, 100, 0], time: 50, mil: "cav", desc: "Caballería +20 vida", fx: (m) => m.unit(C.CAV, "hp", 20) },
  { key: "ganaderia", name: "Cría de caballos", bld: "establo", age: 2, cost: [150, 0, 0, 0], time: 40, mil: "cav", desc: "Caballería +10 % velocidad", fx: (m) => m.unit(C.CAV, "speed", 0, 1.1) },
  { key: "anillo", name: "Anillo de pulgar", bld: "galeria", age: 2, cost: [300, 250, 0, 0], time: 45, mil: "arch", desc: "Arqueros disparan un 15 % más rápido y con precisión total", fx: (m) => { m.unit(C.ARCH, "reload", 0, 0.85); m.unit(C.ARCH, "acc", 1); } },
  { key: "balistica", name: "Balística", bld: "universidad", age: 2, cost: [0, 300, 175, 0], time: 60, mil: "arch", desc: "Arqueros +10 % de precisión", fx: (m) => m.unit(C.ARCH, "acc", 0.1) },
  { key: "mamposteria", name: "Mampostería", bld: "universidad", age: 2, cost: [150, 175, 0, 0], time: 50, def: true, desc: "Edificios +10 % vida y +1/+1 de armadura", fx: (m) => { m.bld("all", "hp", 0, 1.1); m.bld("all", "armM", 1); m.bld("all", "armP", 1); } },
  { key: "torres2", name: "Torres de guardia", bld: "universidad", age: 2, cost: [100, 250, 0, 0], time: 30, def: true, desc: "Torres +50 % vida y +2 ataque", fx: (m) => { m.bld(["torre"], "hp", 0, 1.5); m.bld(["torre"], "atk", 2); } },
  { key: "arquitectura", name: "Arquitectura", bld: "universidad", age: 3, cost: [300, 200, 0, 0], time: 70, need: "mamposteria", def: true, desc: "Edificios +10 % vida y +1/+1 de armadura", fx: (m) => { m.bld("all", "hp", 0, 1.1); m.bld("all", "armM", 1); m.bld("all", "armP", 1); } },
  { key: "conscripcion", name: "Conscripción", bld: "castillo", age: 3, cost: [150, 0, 150, 0], time: 60, mil: "any", desc: "Cuarteles, galerías, establos y castillos +33 % más rápidos", fx: (m) => m.work(["cuartel", "galeria", "establo", "castillo"], 1.33) },
  { key: "unica", name: "Técnica única", bld: "castillo", age: 2, cost: [400, 0, 300, 0], time: 60, uniqueTech: true, mil: "unique" },
];
export const TECH = Object.fromEntries(TECHS.map((t) => [t.key, t]));

// ---------- civilizaciones ----------
export const CIVS = [
  {
    key: "silvanos", name: "Silvanos", color: "#3f8f4a", emblem: "🌲", unique: "tejo", style: "arch",
    blurb: "Arqueros de largo alcance y leñadores rápidos.",
    bonuses: ["Leñadores +20 %", "Galerías de tiro trabajan un 20 % más rápido", "Arqueros de a pie +1 alcance en la Era de los Reinos y otro +1 en la Imperial"],
    techName: "Cuerda doble", techDesc: "Arqueros de a pie +1 ataque",
    start: (m) => { m.gather(3, 1.2); m.work(["galeria"], 1.2); },
    age: (m, age) => { if (age >= 2) m.unit(FOOT_ARCH, "range", 1); },
    tech: (m) => m.unit(FOOT_ARCH, "atkP", 1),
    pref: { inf: 20, arch: 55, cav: 15, siege: 10 },
  },
  {
    key: "estepa", name: "Jinetes de la Estepa", color: "#c8892f", emblem: "🐎", unique: "estepa", style: "cav",
    blurb: "Caballería arquera veloz y caza abundante.",
    bonuses: ["Caza y ganado +40 %", "Arqueros a caballo y jinetes disparan un 20 % más rápido", "Caballería ligera +30 % vida"],
    techName: "Arco compuesto", techDesc: "Jinetes y arqueros a caballo +1 alcance y +1 ataque",
    start: (m) => { m.gather(1, 1.4); m.unit(MOUNTED_ARCH, "reload", 0, 0.8); m.unit(["explorador", "cab_ligera"], "hp", 0, 1.3); },
    age: () => {},
    tech: (m) => { m.unit(MOUNTED_ARCH, "range", 1); m.unit(MOUNTED_ARCH, "atkP", 1); },
    pref: { inf: 10, arch: 45, cav: 35, siege: 10 },
  },
  {
    key: "hierro", name: "Clanes de Hierro", color: "#7d8796", emblem: "🪓", unique: "rompe", style: "inf",
    blurb: "Infantería barata y numerosa que derriba murallas.",
    bonuses: ["Infantería un 25 % más barata desde la Era Feudal", "Mineros de oro +15 %", "Cuarteles trabajan un 25 % más rápido", "Infantería +1 de daño contra edificios por era", "Infantería +1 de armadura a distancia en la Era de los Reinos"],
    techName: "Martillos de asedio", techDesc: "Infantería +50 % de daño contra edificios",
    start: (m) => { m.work(["cuartel"], 1.25); m.gather(4, 1.15); },
    age: (m, age) => { if (age === 1) m.cost((d) => d.cls & C.INF, 0.75); m.unit((d) => (d.cls & C.INF) && !(d.cls & C.VILL), "bonus.build", 1); if (age === 2) m.unit((d) => (d.cls & C.INF) && !(d.cls & C.VILL), "armP", 1); },
    tech: (m) => m.unit((d) => (d.cls & C.INF) && !(d.cls & C.VILL), "bldMul", 0, 1.5),
    pref: { inf: 45, arch: 20, cav: 15, siege: 20 },
  },
  {
    key: "sol", name: "Reino del Sol", color: "#d6b13a", emblem: "🌞", unique: "solar", style: "cav",
    blurb: "Caballería pesada y granjas prósperas.",
    bonuses: ["Establos trabajan un 20 % más rápido", "Las mejoras del molino un 25 % más baratas", "Exploradores y caballería ligera ven 2 casillas más"],
    techName: "Carga del amanecer", techDesc: "Caballería +1 armadura cuerpo a cuerpo",
    start: (m) => { m.work(["establo"], 1.2); m.techCost(["collera", "arado", "rotacion"], 0.75); m.unit(["explorador", "cab_ligera"], "los", 2); },
    age: () => {},
    tech: (m) => { m.unit(C.CAV, "armM", 1); },
    pref: { inf: 15, arch: 20, cav: 55, siege: 10 },
  },
  {
    key: "jade", name: "Imperio de Jade", color: "#2f9a8f", emblem: "🐉", unique: "jade", style: "eco",
    blurb: "Economía potente, investigaciones baratas y defensas firmes.",
    bonuses: ["Empieza con 3 aldeanos más pero 200 de comida y 50 de madera menos", "Investigaciones un 10 / 15 / 20 % más baratas en las eras Feudal, de los Reinos e Imperial", "Centros urbanos alojan 10 de población y torres +20 % vida"],
    techName: "Gran muralla", techDesc: "Torres y castillos +20 % vida y +1 ataque",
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
  { key: "cosecha", name: "Cosecha dorada", icon: "🌾", age: 0, weight: 3, ai: 5, desc: "+300 de comida", fx: (g, p) => g.give(p, [300, 0, 0, 0]) },
  { key: "lena", name: "Leña seca", icon: "🪵", age: 0, weight: 3, ai: 5, desc: "+300 de madera", fx: (g, p) => g.give(p, [0, 300, 0, 0]) },
  { key: "caravana", name: "Caravana de oro", icon: "🪙", age: 0, weight: 3, ai: 6, desc: "+250 de oro", fx: (g, p) => g.give(p, [0, 0, 250, 0]) },
  { key: "cantera", name: "Cantera abierta", icon: "🪨", age: 0, weight: 2, ai: 4, desc: "+250 de piedra", fx: (g, p) => g.give(p, [0, 0, 0, 250]) },
  { key: "peregrinos", name: "Peregrinos", icon: "🧑‍🌾", age: 0, weight: 3, ai: 7, desc: "4 aldeanos gratis en tu centro urbano", fx: (g, p) => g.freeUnits(p, "aldeano", 4) },
  { key: "abundancia", name: "Abundancia", icon: "✨", age: 0, weight: 2, ai: 8, desc: "Toda la recolección +8 % para siempre", fx: (g, p) => g.mod(p, (m) => { for (let i = 0; i < 6; i++) m.gather(i, 1.08); }) },
  { key: "carpinteros", name: "Carpinteros", icon: "🔨", age: 0, weight: 2, ai: 5, desc: "Los aldeanos construyen un 30 % más rápido", fx: (g, p) => g.mod(p, (m) => m.gather(6, 1.3)) },
  { key: "exploradores", name: "Mapa del cartógrafo", icon: "🗺️", age: 0, weight: 1, ai: 2, desc: "Ves todo el mapa durante 60 s", fx: (g, p) => { g.reveal(p, 60); } },
  { key: "mercenarios", name: "Mercenarios", icon: "🗡️", age: 1, weight: 3, ai: 8, desc: "6 soldados de tu mejor línea de infantería", fx: (g, p) => g.freeUnits(p, g.bestOfCat(p, "inf"), 6) },
  { key: "arqueria", name: "Escuela de arqueros", icon: "🏹", age: 1, weight: 2, ai: 6, desc: "Arqueros +1 alcance para siempre", fx: (g, p) => g.mod(p, (m) => m.unit(C.ARCH, "range", 1)) },
  { key: "escudos", name: "Escudos reforzados", icon: "🛡️", age: 1, weight: 2, ai: 6, desc: "Infantería +1/+1 de armadura para siempre", fx: (g, p) => g.mod(p, (m) => { m.unit(C.INF, "armM", 1); m.unit(C.INF, "armP", 1); }) },
  { key: "doma", name: "Doma veloz", icon: "🐎", age: 1, weight: 2, ai: 5, desc: "Caballería +12 % velocidad para siempre", fx: (g, p) => g.mod(p, (m) => m.unit(C.CAV, "speed", 0, 1.12)) },
  { key: "herreros", name: "Herreros itinerantes", icon: "⚒️", age: 1, weight: 2, ai: 6, desc: "Tus dos siguientes investigaciones son gratis", fx: (g, p) => { g.P[p].freeTechs += 2; } },
  { key: "bandera", name: "Bandera alzada", icon: "🚩", age: 1, weight: 2, ai: 6, desc: "Todo tu ejército +25 % de daño durante 90 s", fx: (g, p) => g.tempDamage(p, 1.25, 90) },
  { key: "mensajeros", name: "Mensajeros veloces", icon: "📯", age: 1, weight: 2, ai: 5, desc: "Toda la producción +30 % durante 120 s", fx: (g, p) => g.tempWork(p, 1.3, 120) },
  { key: "torres", name: "Torres vigía", icon: "🗼", age: 1, weight: 2, ai: 4, desc: "Torres y centros +2 alcance para siempre", fx: (g, p) => g.mod(p, (m) => { m.bld(["torre", "centro", "castillo"], "range", 2); m.bld(["torre", "centro", "castillo"], "los", 2); }) },
  { key: "medicos", name: "Médicos de campaña", icon: "⛑️", age: 1, weight: 2, ai: 6, desc: "Tus soldados se curan 0,5 de vida por segundo fuera del combate", fx: (g, p) => g.mod(p, (m) => m.unit(MIL, "regen", 0.5)) },
  { key: "avance", name: "Sabios de la corte", icon: "📜", age: 1, weight: 2, ai: 5, desc: "La siguiente subida de era tarda un 40 % menos", fx: (g, p) => { g.P[p].ageSpeed = 1.67; } },
  { key: "ingenieros", name: "Ingenieros", icon: "🛠️", age: 2, weight: 2, ai: 6, desc: "Asedio +25 % de daño contra edificios", fx: (g, p) => g.mod(p, (m) => m.unit(C.SIEGE, "bldMul", 0, 1.25)) },
  { key: "mamp", name: "Piedra tallada", icon: "🧱", age: 2, weight: 2, ai: 5, desc: "Edificios +15 % de vida", fx: (g, p) => g.mod(p, (m) => m.bld("all", "hp", 0, 1.15)) },
  { key: "saqueo", name: "Botín de guerra", icon: "💰", age: 2, weight: 2, ai: 5, desc: "Cada enemigo que caiga te da 6 de oro durante 5 min", fx: (g, p) => g.tempLoot(p, 6, 300) },
  { key: "leva", name: "Leva general", icon: "🎺", age: 2, weight: 2, ai: 7, desc: "+20 de población máxima", fx: (g, p) => { g.P[p].popBonus += 20; } },
  { key: "veteranos", name: "Veteranos", icon: "🎖️", age: 2, weight: 2, ai: 7, desc: "Todo tu ejército +10 % de vida para siempre", fx: (g, p) => g.mod(p, (m) => m.unit(MIL, "hp", 0, 1.1)) },
  { key: "refuerzos", name: "Refuerzos", icon: "🐴", age: 2, weight: 2, ai: 8, desc: "5 jinetes de tu mejor caballería", fx: (g, p) => g.freeUnits(p, g.bestOfCat(p, "cav"), 5) },
  { key: "tesoro", name: "Tesoro real", icon: "👑", age: 3, weight: 2, ai: 7, desc: "+500 de oro y +500 de comida", fx: (g, p) => g.give(p, [500, 0, 500, 0]) },
  { key: "conquista", name: "Espíritu de conquista", icon: "⚔️", age: 3, weight: 2, ai: 6, desc: "Todo tu ejército +15 % de daño contra edificios", fx: (g, p) => g.mod(p, (m) => m.unit(MIL, "bldMul", 0, 1.15)) },
  // de civilización
  { key: "bosque", civ: "silvanos", name: "Bosque sagrado", icon: "🌳", age: 0, weight: 3, ai: 7, desc: "+400 de madera y leñadores +10 %", fx: (g, p) => { g.give(p, [0, 400, 0, 0]); g.mod(p, (m) => m.gather(3, 1.1)); } },
  { key: "lluvia", civ: "silvanos", name: "Lluvia de flechas", icon: "🌧️", age: 1, weight: 3, ai: 7, desc: "Arqueros disparan un 30 % más rápido durante 90 s", fx: (g, p) => g.tempMod(p, (m) => m.unit(C.ARCH, "reload", 0, 1 / 1.3), (m) => m.unit(C.ARCH, "reload", 0, 1.3), 90) },
  { key: "horda", civ: "estepa", name: "La horda", icon: "🐎", age: 1, weight: 3, ai: 8, desc: "8 jinetes de tu mejor caballería ligera", fx: (g, p) => g.freeUnits(p, g.P[p].age >= 2 && g.P[p].techs.has("up_ligera") ? "cab_ligera" : "explorador", 8) },
  { key: "pillaje", civ: "estepa", name: "Pillaje", icon: "💰", age: 1, weight: 3, ai: 6, desc: "Cada enemigo que caiga te da 10 de oro durante 5 min", fx: (g, p) => g.tempLoot(p, 10, 300) },
  { key: "muro", civ: "hierro", name: "Muro de escudos", icon: "🛡️", age: 1, weight: 3, ai: 7, desc: "Infantería +2 de armadura contra proyectiles", fx: (g, p) => g.mod(p, (m) => m.unit(C.INF, "armP", 2)) },
  { key: "martillo", civ: "hierro", name: "Martillo de guerra", icon: "🔨", age: 1, weight: 3, ai: 6, desc: "Infantería +3 de ataque durante 90 s", fx: (g, p) => g.tempMod(p, (m) => m.unit(C.INF, "atkM", 3), (m) => m.unit(C.INF, "atkM", -3), 90) },
  { key: "amanecer", civ: "sol", name: "Carga al amanecer", icon: "🌅", age: 1, weight: 3, ai: 7, desc: "Caballería +2 ataque y +20 % velocidad durante 60 s", fx: (g, p) => g.tempMod(p, (m) => { m.unit(C.CAV, "atkM", 2); m.unit(C.CAV, "speed", 0, 1.2); }, (m) => { m.unit(C.CAV, "atkM", -2); m.unit(C.CAV, "speed", 0, 1 / 1.2); }, 60) },
  { key: "graneros", civ: "sol", name: "Graneros llenos", icon: "🍞", age: 0, weight: 3, ai: 7, desc: "+400 de comida", fx: (g, p) => g.give(p, [400, 0, 0, 0]) },
  { key: "reformas", civ: "jade", name: "Reformas", icon: "📜", age: 0, weight: 3, ai: 7, desc: "Tus tres siguientes investigaciones son gratis", fx: (g, p) => { g.P[p].freeTechs += 3; } },
  { key: "canal", civ: "jade", name: "Gran canal", icon: "🌊", age: 1, weight: 3, ai: 6, desc: "Toda la recolección +20 % durante 4 min", fx: (g, p) => g.tempMod(p, (m) => { for (let i = 0; i < 6; i++) m.gather(i, 1.2); }, (m) => { for (let i = 0; i < 6; i++) m.gather(i, 1 / 1.2); }, 240) },
];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.key, c]));
export const CARD_EVERY = 240;    // segundos entre cartas (además de una al subir de era)

// ---------- mapa ----------
export const MAP_SIZES = [
  { key: "pequeno", name: "Pequeño", size: 144, players: 2 },
  { key: "mediano", name: "Mediano", size: 192, players: 4 },
  { key: "grande", name: "Grande", size: 256, players: 6 },
  { key: "enorme", name: "Enorme", size: 384, players: 8 },
  { key: "gigante", name: "Gigante", size: 512, players: 8 },
];
export const MAP_TYPES = [
  { key: "pradera", name: "Pradera", desc: "Campo abierto con bosquecillos" },
  { key: "bosque", name: "Bosque profundo", desc: "Mucha madera y caminos estrechos" },
  { key: "lagos", name: "Lagos", desc: "Lagos que obligan a rodear" },
];
export const POP_LIMITS = [150, 200, 300, 500];
export const TIME_LIMITS = [0, 30, 45, 60];   // minutos; 0 = sin límite
export const LEVELS = [
  { key: "facil", name: "Fácil", eco: 0.8, think: 3, attackAt: 1020 },
  { key: "normal", name: "Normal", eco: 1, think: 2, attackAt: 780 },
  { key: "dificil", name: "Difícil", eco: 1.15, think: 1, attackAt: 660 },
];
export const PLAYER_COLORS = ["#2f6fe0", "#d83a35", "#2fa84f", "#e0b52a", "#17b5c4", "#9b4fd8", "#9a9a9a", "#e2792a"];
export const PLAYER_COLOR_NAMES = ["azul", "rojo", "verde", "amarillo", "cian", "morado", "gris", "naranja"];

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
