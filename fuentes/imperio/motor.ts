// Motor de «Imperio» (AssemblyScript → WebAssembly). Lo compila docs/compilar_imperio.sh en js/juegos/imperio-motor.wasm.
// Aquí vive lo que se hace por unidad y por paso: movimiento por campos de flujo, colisiones, búsqueda de objetivos,
// combate, recolección, construcción, huida/refugio, disparos de edificios y niebla de guerra. Las reglas de alto nivel
// (producción, investigaciones, eras, cartas, IA) están en JavaScript (imperio-mundo.js) y leen y escriben estas tablas
// directamente en la memoria a través de los punteros que exporta `ptrs()`.
// Todo es determinista: mismas órdenes ⇒ misma partida en cualquier dispositivo (operaciones IEEE de f32/f64, sin
// funciones trigonométricas ni azar fuera del generador propio).

// ---------- tamaños ----------
const MAXP: i32 = 8;          // jugadores
const MAXU: i32 = 8192;       // unidades vivas a la vez
const MAXB: i32 = 4096;       // edificios
const NUT: i32 = 41;          // tipos de unidad
const NBT: i32 = 24;          // tipos de edificio
const SF: i32 = 28;           // campos de estadística por tipo de unidad
const BF: i32 = 16;           // campos de estadística por tipo de edificio
const NEV: i32 = 4096;        // eventos por paso
const EVW: i32 = 8;           // f32 por evento
const CELL: i32 = 2;          // lado de celda de la rejilla espacial, en casillas
const DT: f32 = 0.1;          // segundos por paso
const UNREACH: i32 = 65535;

// ---------- terreno ----------
const T_GRASS: u8 = 0;
const T_WATER: u8 = 1;
const T_WOOD: u8 = 2;
const T_GOLD: u8 = 3;
const T_STONE: u8 = 4;
const T_BERRY: u8 = 5;
const T_HERD: u8 = 6;
const T_SAND: u8 = 7;
const T_SHORE: u8 = 8;
const T_FISH: u8 = 9;

// ---------- estadísticas de unidad (índices) ----------
const S_HP: i32 = 0;
const S_SPEED: i32 = 1;
const S_ATKM: i32 = 2;
const S_ATKP: i32 = 3;
const S_ARMM: i32 = 4;
const S_ARMP: i32 = 5;
const S_RANGE: i32 = 6;
const S_MINR: i32 = 7;
const S_RELOAD: i32 = 8;
const S_LOS: i32 = 9;
const S_ACC: i32 = 10;
const S_AREA: i32 = 11;
const S_RAD: i32 = 12;
const S_BONUS: i32 = 13; // 13..19: contra infantería, arqueros, caballería, asedio, lanceros, edificios, aldeanos
const S_CLASS: i32 = 20;
const S_FLAGS: i32 = 21;
const S_REGEN: i32 = 22;
const S_BLDMUL: i32 = 23;
const S_DMGMUL: i32 = 24;
const S_CARRY: i32 = 25;

const C_INF: i32 = 1;
const C_ARCH: i32 = 2;
const C_CAV: i32 = 4;
const C_SIEGE: i32 = 8;
const C_SPEAR: i32 = 16;
const C_VILL: i32 = 32;

const F_RANGED: i32 = 1;
const F_BLDONLY: i32 = 2;   // ariete: solo edificios
const F_VILL: i32 = 4;
const F_NOREGEN: i32 = 8;
const F_NAVAL: i32 = 16;
const F_FISH: i32 = 32;
const F_HEALER: i32 = 128;
const F_TRANSPORT: i32 = 64;

// ---------- estadísticas de edificio ----------
const B_HP: i32 = 0;
const B_ARMM: i32 = 1;
const B_ARMP: i32 = 2;
const B_ATK: i32 = 3;
const B_RANGE: i32 = 4;
const B_RELOAD: i32 = 5;
const B_LOS: i32 = 6;
const B_SIZE: i32 = 7;
const B_FLAGS: i32 = 8;
const B_ARROWS: i32 = 9;
const B_BUILD: i32 = 10;   // segundos de construcción
const B_GARR: i32 = 11;    // refugio máximo
const B_FOOD: i32 = 12;    // comida de una granja
const B_BONUSP: i32 = 13;  // daño extra por flecha contra unidades

const BF_DFOOD: i32 = 1;
const BF_DWOOD: i32 = 2;
const BF_DMINE: i32 = 4;
const BF_PASS: i32 = 8;     // granja: se puede pisar
const BF_FARM: i32 = 16;
const BF_HOME: i32 = 32;    // centro urbano / castillo: refugio
const BF_GATE: i32 = 64;
const BF_DOCK: i32 = 128;

// ---------- estados de unidad ----------
const ST_IDLE: u8 = 0;
const ST_GORES: u8 = 1;
const ST_GATHER: u8 = 2;
const ST_RETURN: u8 = 3;
const ST_GOBUILD: u8 = 4;
const ST_BUILD: u8 = 5;
const ST_GOFARM: u8 = 6;
const ST_FARM: u8 = 7;
const ST_FLEE: u8 = 8;
const ST_GARRISON: u8 = 9;
const ST_AMOVE: u8 = 10;
const ST_GUARD: u8 = 11;
const ST_ATTACK: u8 = 12;
const ST_MOVE: u8 = 13;
const ST_EMBARKED: u8 = 14;
const ST_FISH: u8 = 15;

// ---------- eventos ----------
const E_SHOT: i32 = 1;
const E_DEATH: i32 = 2;
const E_BDEAD: i32 = 3;
const E_BDONE: i32 = 4;
const E_TILE: i32 = 5;
const E_HURT: i32 = 6;
const E_FARM: i32 = 7;
const E_STUCK: i32 = 8;
const E_SPLASH: i32 = 9;
const E_MELEE: i32 = 10;

// ---------- estado global ----------
let W: i32 = 0;
let H: i32 = 0;
let N: i32 = 0;
let NP: i32 = 0;
let tickNo: i32 = 0;
let rng: u32 = 1;
let nfields: i32 = 0;
let baseFields: i32 = 0;
const EXTRA_ORDERS: i32 = 6;
const LAND_NEW: i32 = 2;
let landNew: i32 = LAND_NEW;
let preciseBuild: bool = false;
const NAVAL_ORDERS: i32 = 14;
let navalBase: i32 = 0;
let expanded: bool = false;
let hexMap: bool = false;
let hasWater: bool = false;
let navalFieldCount:i32=NAVAL_ORDERS;
let batchBuildings: bool = false;
let fogInterval: i32 = 2;
let viewMask: i32 = 0;
let fieldBudget: i32 = 1;

// punteros
let pElevation: usize = 0;
let pFogStamp: usize = 0;
let pTerr: usize = 0;   // u8[N]
let pRes: usize = 0;    // f32[N] recurso que queda en la casilla
let pOcc: usize = 0;    // i16[N] edificio + 1
let pPass: usize = 0;   // u8[N] 1 si la casilla se puede pisar (terreno libre y sin edificio, o una granja)
let pVis: usize = 0;    // u8[N] niebla del espectador: 0 sin explorar, 1 explorado, 2 visible
let pField: usize = 0;  // u16[nfields * N]
let pFMeta: usize = 0;  // i32[nfields * 8]: tipo, dirty, x, y, r, b, version, -
let pQ: usize = 0;      // i32[4 * N] colas de Dial
let pCellHead: usize = 0;
let pCellNext: usize = 0;
let ncx: i32 = 0;
let ncy: i32 = 0;

// unidades (SoA)
let pUX: usize = 0; let pUY: usize = 0; let pUHP: usize = 0; let pUCool: usize = 0; let pUCarry: usize = 0;
let pUAng: usize = 0; let pUGX: usize = 0; let pUGY: usize = 0;
let pUType: usize = 0; let pUOwn: usize = 0; let pUState: usize = 0; let pUCarryT: usize = 0; let pUAnim: usize = 0;
let pUTask: usize = 0; let pUTgt: usize = 0; let pUTile: usize = 0; let pUField: usize = 0; let pUTimer: usize = 0;
let pUPrev: usize = 0; let pUPrevTask: usize = 0; let pUStuck: usize = 0; let pUSeek: usize = 0; let pUKills: usize = 0;
let pULastX: usize = 0; let pULastY: usize = 0; let pUIgnore: usize = 0;
let pUTraffic: usize = 0;
let pFree: usize = 0; let nfree: i32 = 0; let uhi: i32 = 0;

// edificios
let pBX: usize = 0; let pBY: usize = 0; let pBType: usize = 0; let pBOwn: usize = 0; let pBHP: usize = 0; let pBProg: usize = 0;
let pBCool: usize = 0; let pBFood: usize = 0; let pBGarr: usize = 0; let pBSeen: usize = 0; let pBAlive: usize = 0;
let bhi: i32 = 0;

// jugadores
let pPRes: usize = 0;    // f64[MAXP*4] comida, madera, oro, piedra
let pPGat: usize = 0;    // f32[MAXP*8] ritmos: bayas, caza, granja, madera, oro, piedra, construir, -
let pPTeam: usize = 0;   // i32[MAXP]
let pPPop: usize = 0;    // i32[MAXP]
let pPStat: usize = 0;   // i32[MAXP*8]: bajas causadas, unidades perdidas, edificios destruidos, edificios perdidos, recolectado
let pUS: usize = 0;      // f32[MAXP*NUT*SF]
let pBS: usize = 0;      // f32[MAXP*NBT*BF]
let pEv: usize = 0;      // f32[NEV*EVW]
let nev: i32 = 0;
let pDisc: usize = 0;    // offsets de círculos de visión
let pDiscStart: usize = 0;

// ---------- ayudas ----------
@inline function rf32(p: usize, i: i32): f32 { return load<f32>(p + (<usize>i << 2)); }
@inline function wf32(p: usize, i: i32, v: f32): void { store<f32>(p + (<usize>i << 2), v); }
@inline function ri32(p: usize, i: i32): i32 { return load<i32>(p + (<usize>i << 2)); }
@inline function wi32(p: usize, i: i32, v: i32): void { store<i32>(p + (<usize>i << 2), v); }
@inline function ru8(p: usize, i: i32): i32 { return <i32>load<u8>(p + <usize>i); }
@inline function wu8(p: usize, i: i32, v: i32): void { store<u8>(p + <usize>i, <u8>v); }
@inline function ru16(p: usize, i: i32): i32 { return <i32>load<u16>(p + (<usize>i << 1)); }
@inline function wu16(p: usize, i: i32, v: i32): void { store<u16>(p + (<usize>i << 1), <u16>v); }
@inline function ri16(p: usize, i: i32): i32 { return <i32>load<i16>(p + (<usize>i << 1)); }
@inline function wi16(p: usize, i: i32, v: i32): void { store<i16>(p + (<usize>i << 1), <i16>v); }

@inline function us(p: i32, t: i32, k: i32): f32 { return rf32(pUS, (p * NUT + t) * SF + k); }
@inline function bs(p: i32, t: i32, k: i32): f32 { return rf32(pBS, (p * NBT + t) * BF + k); }
@inline function bflags(b: i32): i32 { return <i32>bs(ru8(pBOwn, b), ru8(pBType, b), B_FLAGS); }
@inline function bsize(b: i32): i32 { return <i32>bs(ru8(pBOwn, b), ru8(pBType, b), B_SIZE); }

function alloc(bytes: i32): usize {
  const p = heap.alloc(<usize>bytes);
  memory.fill(p, 0, <usize>bytes);
  return p;
}

function rand(): u32 {
  let x = rng;
  x ^= x << 13; x ^= x >> 17; x ^= x << 5;
  rng = x;
  return x;
}
@inline function randf(): f32 { return <f32>(rand() >> 8) / 16777216.0; }

function ev(kind: i32, a: f32, b: f32, c: f32, d: f32, e: f32, f: f32, g: f32): void {
  if (nev >= NEV) return;
  const o = nev * EVW;
  wf32(pEv, o, <f32>kind); wf32(pEv, o + 1, a); wf32(pEv, o + 2, b); wf32(pEv, o + 3, c);
  wf32(pEv, o + 4, d); wf32(pEv, o + 5, e); wf32(pEv, o + 6, f); wf32(pEv, o + 7, g);
  nev++;
}

@inline function enemies(a: i32, b: i32): bool { return ri32(pPTeam, a) != ri32(pPTeam, b); }

// ---------- inicio ----------
export function init(w: i32, h: i32, players: i32, seed: u32, naval: i32, hex: i32, revision: i32): void {
  preciseBuild = revision >= 7;
  landNew = preciseBuild ? 7 : LAND_NEW;
  hexMap = hex != 0;
  W = w; H = h; N = w * h; NP = players; rng = seed == 0 ? 1 : seed; tickNo = 0;
  baseFields = 5 + NP * 6;
  navalBase = baseFields + NP * (EXTRA_ORDERS + landNew);
  hasWater = naval != 0;
  navalFieldCount=hexMap?6:NAVAL_ORDERS;
  nfields=navalBase+(hasWater?NP*navalFieldCount:0);
  pTerr = alloc(N);
  pElevation = alloc(N);
  pFogStamp = hexMap ? alloc(N) : 0;
  pRes = alloc(N * 4);
  pOcc = alloc(N * 2);
  pVis = alloc(N);
  pPass = alloc(N);
  pField = alloc(nfields * N * 2);
  memory.fill(pField, 0xff, <usize>(nfields * N * 2));
  pFMeta = alloc(nfields * 8 * 4);
  pQ = alloc((hexMap ? 1 : 4) * N * 4);
  ncx = (W + CELL - 1) / CELL; ncy = (H + CELL - 1) / CELL;
  pCellHead = alloc(ncx * ncy * 4);
  pCellNext = alloc(MAXU * 4);
  pUX = alloc(MAXU * 4); pUY = alloc(MAXU * 4); pUHP = alloc(MAXU * 4); pUCool = alloc(MAXU * 4); pUCarry = alloc(MAXU * 4);
  pUAng = alloc(MAXU * 4); pUGX = alloc(MAXU * 4); pUGY = alloc(MAXU * 4); pULastX = alloc(MAXU * 4); pULastY = alloc(MAXU * 4);
  pUType = alloc(MAXU); pUOwn = alloc(MAXU); pUState = alloc(MAXU); pUCarryT = alloc(MAXU); pUAnim = alloc(MAXU); pUPrev = alloc(MAXU);
  pUTask = alloc(MAXU * 4); pUTgt = alloc(MAXU * 4); pUTile = alloc(MAXU * 4); pUField = alloc(MAXU * 4); pUTimer = alloc(MAXU * 4);
  pUPrevTask = alloc(MAXU * 4); pUStuck = alloc(MAXU * 4); pUSeek = alloc(MAXU * 4); pUKills = alloc(MAXU * 4); pUIgnore = alloc(MAXU * 4);
  pUTraffic = alloc(MAXU);
  pFree = alloc(MAXU * 4);
  for (let i = 0; i < MAXU; i++) wu8(pUOwn, i, 255);
  nfree = 0; uhi = 0;
  pBX = alloc(MAXB * 4); pBY = alloc(MAXB * 4); pBType = alloc(MAXB); pBOwn = alloc(MAXB); pBHP = alloc(MAXB * 4); pBProg = alloc(MAXB * 4);
  pBCool = alloc(MAXB * 4); pBFood = alloc(MAXB * 4); pBGarr = alloc(MAXB * 4); pBSeen = alloc(MAXB); pBAlive = alloc(MAXB);
  bhi = 0;
  pPRes = alloc(MAXP * 4 * 8); pPGat = alloc(MAXP * 8 * 4); pPTeam = alloc(MAXP * 4); pPPop = alloc(MAXP * 4); pPStat = alloc(MAXP * 8 * 4);
  pUS = alloc(MAXP * NUT * SF * 4);
  pBS = alloc(MAXP * NBT * BF * 4);
  pEv = alloc(NEV * EVW * 4);
  // círculos de visión de radio 0..20
  pDiscStart = alloc(22 * 4);
  let total = 0;
  for (let r = 0; r <= 20; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx*dx+dy*dy + (hexMap?dx*dy:0) <= r*r+r) total++;
  }
  pDisc = alloc(total * 4);
  let k = 0;
  for (let r = 0; r <= 20; r++) {
    wi32(pDiscStart, r, k);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx*dx+dy*dy + (hexMap?dx*dy:0) <= r*r+r) {
      store<i16>(pDisc + (<usize>k << 2), <i16>dx); store<i16>(pDisc + (<usize>k << 2) + 2, <i16>dy); k++;
    }
  }
  wi32(pDiscStart, 21, k);
  for (let f = 0; f < nfields; f++) wi32(pFMeta, f * 8 + 1, 1);
}

// Punteros para que JavaScript cree vistas sobre la memoria.
export function ptrs(out: usize): void {
  wi32(out, 0, <i32>pTerr); wi32(out, 1, <i32>pRes); wi32(out, 2, <i32>pOcc); wi32(out, 3, <i32>pVis);
  wi32(out, 4, <i32>pUX); wi32(out, 5, <i32>pUY); wi32(out, 6, <i32>pUHP); wi32(out, 7, <i32>pUType); wi32(out, 8, <i32>pUOwn);
  wi32(out, 9, <i32>pUState); wi32(out, 10, <i32>pUTask); wi32(out, 11, <i32>pUTgt); wi32(out, 12, <i32>pUCarry); wi32(out, 13, <i32>pUCarryT);
  wi32(out, 14, <i32>pUAng); wi32(out, 15, <i32>pUAnim); wi32(out, 16, <i32>pBX); wi32(out, 17, <i32>pBY); wi32(out, 18, <i32>pBType);
  wi32(out, 19, <i32>pBOwn); wi32(out, 20, <i32>pBHP); wi32(out, 21, <i32>pBProg); wi32(out, 22, <i32>pBFood); wi32(out, 23, <i32>pBGarr);
  wi32(out, 24, <i32>pBSeen); wi32(out, 25, <i32>pBAlive); wi32(out, 26, <i32>pPRes); wi32(out, 27, <i32>pPGat); wi32(out, 28, <i32>pPTeam);
  wi32(out, 29, <i32>pPPop); wi32(out, 30, <i32>pUS); wi32(out, 31, <i32>pBS); wi32(out, 32, <i32>pEv); wi32(out, 33, <i32>pPStat);
  wi32(out, 34, <i32>pUField); wi32(out, 35, <i32>pUGX); wi32(out, 36, <i32>pUGY); wi32(out, 37, <i32>pUTimer); wi32(out, 38, <i32>pUKills);
  wi32(out, 39, <i32>pField); wi32(out, 40, <i32>pFMeta); wi32(out, 41, <i32>pElevation);
}
export function scratch(bytes: i32): usize { return alloc(bytes); }
export function consts(out: usize): void {
  wi32(out, 0, MAXP); wi32(out, 1, MAXU); wi32(out, 2, MAXB); wi32(out, 3, NUT); wi32(out, 4, NBT); wi32(out, 5, SF); wi32(out, 6, BF);
  wi32(out, 7, NEV); wi32(out, 8, EVW); wi32(out, 9, nfields);
}
export function events(): i32 { return nev; }
export function unitHigh(): i32 { return uhi; }
export function buildingHigh(): i32 { return bhi; }
export function currentTick(): i32 { return tickNo; }
export function setView(mask: i32): void { viewMask = mask; }
export function setFieldBudget(n: i32): void { fieldBudget = n; }
export function setFogInterval(n: i32): void { fogInterval = max(2, n); }
export function setExpansion(on: bool): void { expanded = on; }
export function setBatchBuildings(on: bool): void { batchBuildings = on; }

// Axial hexes, with cell centers at (q+.5,r+.5). The logical coordinates
// are also used by the continuous simulation and projected by the renderer.
@inline function metric2(dx: f32, dy: f32): f32 {
  return dx * dx + dy * dy + (hexMap ? dx * dy : 0);
}
@inline function hexDistance(dx: i32, dy: i32): i32 {
  return max(max(abs(dx), abs(dy)), abs(dx + dy));
}
@inline function neighbourCount(): i32 { return hexMap ? 6 : 8; }
@inline function ndx(k: i32): i32 {
  if (k < 4) return k == 0 ? 1 : k == 1 ? -1 : 0;
  if (hexMap) return k == 4 ? 1 : -1;
  return k == 4 || k == 6 ? 1 : -1;
}
@inline function ndy(k: i32): i32 {
  if (k < 4) return k == 2 ? 1 : k == 3 ? -1 : 0;
  if (hexMap) return k == 4 ? -1 : 1;
  return k == 4 || k == 5 ? 1 : -1;
}
function tileAt(x: f32, y: f32): i32 {
  let q = <i32>Mathf.floor(x), r = <i32>Mathf.floor(y);
  if (hexMap) {
    const aq = x - 0.5, ar = y - 0.5, az = -aq - ar;
    const z = <i32>Mathf.floor(az + 0.5);
    const dq = abs<f32>(<f32>q-aq), dr = abs<f32>(<f32>r-ar), dz = abs<f32>(<f32>z-az);
    if (dq > dr && dq > dz) q = -r-z;
    else if (dr > dz) r = -q-z;
  }
  return q >= 0 && r >= 0 && q < W && r < H ? r * W + q : -1;
}
@inline function unitTile(u:i32):i32 { return tileAt(rf32(pUX,u),rf32(pUY,u)); }
@inline function footprintCount(size:i32):i32 { return hexMap ? size : size*size; }
@inline function footprintX(size:i32,k:i32):i32 { return hexMap ? k&1 : k%size; }
@inline function footprintY(size:i32,k:i32):i32 { return hexMap ? k>>1 : k/size; }
@inline function centerShiftX(size:i32):f32 {
  return !hexMap ? <f32>size*.5 : size==1 ? .5 : size==3 ? .8333333333 : 1;
}
@inline function centerShiftY(size:i32):f32 {
  return !hexMap ? <f32>size*.5 : size<=2 ? .5 : size==3 ? .8333333333 : 1;
}
@inline function bcx(b:i32):f32 { return <f32>ri32(pBX,b)+centerShiftX(bsize(b)); }
@inline function bcy(b:i32):f32 { return <f32>ri32(pBY,b)+centerShiftY(bsize(b)); }
@inline function insideFoot(x:i32,y:i32,size:i32):bool {
  return hexMap ? x>=0&&y>=0&&x<2&&y<2&&y*2+x<size : x>=0&&y>=0&&x<size&&y<size;
}
@inline function pointPass(p:i32,naval:bool,x:f32,y:f32):bool {
  const t=tileAt(x,y);
  return t>=0 && canStep(p,naval,t%W,t/W);
}
@inline function groundHeight(x:f32,y:f32):i32 {
  const t=tileAt(x,y); return t<0?0:ru8(pElevation,t);
}
@inline function heightBonus(x:f32,y:f32,tx:f32,ty:f32):f32 {
  if(!hexMap)return 1;
  const difference=groundHeight(x,y)-groundHeight(tx,ty);
  return difference>=2?1.15:difference<=-2?.9:1;
}

// ---------- casillas ----------
@inline function tileFree(t: i32): bool {
  const tr = load<u8>(pTerr + <usize>t);
  return tr == T_GRASS || tr == T_SAND || tr == T_SHORE;
}
@inline function passable(t: i32): bool { return load<u8>(pPass + <usize>t) != 0; }
@inline function waterPassable(t: i32): bool {
  const tr = load<u8>(pTerr + <usize>t);
  return (tr == T_WATER || tr == T_FISH) && t >= W && t < N - W && t % W != 0 && t % W != W - 1;
}
@inline function fieldPass(f: i32, t: i32): bool { return f >= navalBase ? waterPassable(t) : passable(t); }
export function isWaterPassable(x: i32, y: i32): bool {
  return x > 0 && y > 0 && x < W - 1 && y < H - 1 && waterPassable(y * W + x);
}
@inline function unitNaval(u: i32): bool { return (<i32>us(ru8(pUOwn, u), ru8(pUType, u), S_FLAGS) & F_NAVAL) != 0; }
@inline function canStep(p: i32, naval: bool, x: i32, y: i32): bool {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const t = y * W + x;
  if (naval) return waterPassable(t);
  if (!passable(t)) return false;
  if (expanded) {
    const b = ri16(pOcc, t) - 1;
    if (b >= 0 && (bflags(b) & BF_GATE) != 0 && enemies(p, ru8(pBOwn, b))) return false;
  }
  return true;
}
@inline function unitCanStep(u: i32, x: i32, y: i32): bool { return canStep(ru8(pUOwn,u),unitNaval(u),x,y); }
function updatePass(t: i32): void {
  let ok = tileFree(t);
  if (ok) { const o = ri16(pOcc, t); if (o != 0) ok = (bflags(o - 1) & BF_PASS) != 0; }
  store<u8>(pPass + <usize>t, ok ? 1 : 0);
}
// Tras generar el mapa (lo escribe JavaScript) hay que calcular qué casillas se pisan.
export function rebuildPass(): void { for (let t = 0; t < N; t++) updatePass(t); }
export function isPassable(x: i32, y: i32): bool {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  return passable(y * W + x);
}
@inline function resKind(tr: u8): i32 {
  if (tr == T_BERRY) return 0;
  if (tr == T_HERD) return 1;
  if (tr == T_WOOD) return 2;
  if (tr == T_GOLD) return 3;
  if (tr == T_STONE) return 4;
  return -1;
}
// Tipo de depósito según el recurso: 0 comida, 1 madera, 2 minas.
@inline function dropKind(kind: i32): i32 { return kind <= 1 || kind == 5 ? 0 : (kind == 2 ? 1 : 2); }

export function markAllDirty(): void { for (let f = 0; f < nfields; f++) wi32(pFMeta, f * 8 + 1, 1); }
export function markResDirty(kind: i32): void { wi32(pFMeta, kind * 8 + 1, 1); }
function markDropDirty(p: i32): void { for (let d = 0; d < 3; d++) wi32(pFMeta, (5 + p * 3 + d) * 8 + 1, 1); }
@inline function dropSlot(p: i32, d: i32): i32 { return 5 + p * 3 + d; }
export function orderSlot(p: i32, k: i32): i32 {
  if (k < 2) return 5 + NP * 3 + p * 2 + k;
  if (k < 2 + EXTRA_ORDERS) return baseFields + p * EXTRA_ORDERS + k - 2;
  return baseFields + NP * EXTRA_ORDERS + p * landNew + k - 2 - EXTRA_ORDERS;
}
// Selection/fleet manual routes (7,8) and expedition/fishing/port/war
// (10..13) are the only naval orders used by hex games. Preserve the public
// order numbers, allocating storage for six real fields instead of fourteen.
export function navalSlot(p:i32,k:i32):i32 {
  const slot=hexMap?(k==7?0:k==8?1:k>=10&&k<=13?k-8:-1):k;
  return slot<0||slot>=navalFieldCount?-1:navalBase+p*navalFieldCount+slot;
}
@inline function buildSlot(p: i32): i32 { return 5 + NP * 5 + p; }
function markBuildDirty(p: i32): void { wi32(pFMeta, buildSlot(p) * 8 + 1, 1); }

function depleteTile(t: i32): void {
  const kind = resKind(load<u8>(pTerr + <usize>t));
  store<u8>(pTerr + <usize>t, T_GRASS);
  updatePass(t);
  wf32(pRes, t, 0);
  ev(E_TILE, <f32>t, 0, 0, 0, 0, 0, 0);
  if (kind >= 0) markResDirty(kind);
  // talar un árbol abre un hueco: los demás campos lo aprovechan cuando se recalculen por otro motivo
}

// Un edificio que aparece o desaparece en (x0, y0) solo cambia de verdad los campos cuyos caminos pasan cerca de su
// origen; los lejanos siguen sirviendo (las unidades esquivan las casillas ocupadas) y se recalculan cuando toque.
const NEAR_FIELD: i32 = 120;   // 60 casillas de camino
function markNear(x0: i32, y0: i32, size: i32): void {
  if(hexMap)size=min(size,2);
  for (let f = 0; f < nfields; f++) {
    if (f >= baseFields && ri32(pFMeta, f * 8) == 0) continue;
    if (f >= navalBase) continue;  // los muelles se construyen en tierra
    if (ri32(pFMeta, f * 8 + 1) != 0) continue;
    const base = pField + (<usize>f * <usize>N << 1);
    let near = false;
    for (let y = max(0, y0 - 1); y <= min(H - 1, y0 + size) && !near; y++) for (let x = max(0, x0 - 1); x <= min(W - 1, x0 + size); x++) {
      if (<i32>load<u16>(base + (<usize>(y * W + x) << 1)) < NEAR_FIELD) { near = true; break; }
    }
    if (near) wi32(pFMeta, f * 8 + 1, 1);
  }
}

// ---------- campos de flujo (algoritmo de Dial con costes 2 recto / 3 diagonal) ----------
const qHead = new StaticArray<i32>(4);
const qTail = new StaticArray<i32>(4);

@inline function qpush(bucket: i32, t: i32): void {
  const b = bucket & 3;
  const tail = unchecked(qTail[b]);
  if (tail >= N) return;   // no pasa: la cola se vacía en cada vuelta y nunca guarda tantas casillas
  wi32(pQ, b * N + tail, t);
  unchecked(qTail[b] = tail + 1);
}

function fieldSeed(f: i32, t: i32): void {
  const base = pField + (<usize>f * <usize>N << 1);
  if (load<u16>(base + (<usize>t << 1)) != 0) {
    store<u16>(base + (<usize>t << 1), 0);
    qpush(0, t);
  }
}

function seedAround(f: i32, x0: i32, y0: i32, size: i32): void {
  if (hexMap) {
    for(let j=0;j<size;j++)for(let k=0;k<6;k++){
      const x=x0+footprintX(size,j)+ndx(k), y=y0+footprintY(size,j)+ndy(k);
      if(x<0||y<0||x>=W||y>=H||insideFoot(x-x0,y-y0,size))continue;
      const t=y*W+x;
      if(fieldPass(f,t))fieldSeed(f,t);
    }
    return;
  }
  for (let y = y0 - 1; y <= y0 + size; y++) for (let x = x0 - 1; x <= x0 + size; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    if (x >= x0 && x < x0 + size && y >= y0 && y < y0 + size) continue;
    const t = y * W + x;
    if (fieldPass(f, t)) fieldSeed(f, t);
  }
}

function computeField(f: i32): void {
  const base = pField + (<usize>f * <usize>N << 1);
  memory.fill(base, 0xff, <usize>N << 1);
  for (let b = 0; b < 4; b++) { unchecked(qHead[b] = 0); unchecked(qTail[b] = 0); }
  const m = f * 8;
  const kind = ri32(pFMeta, m);
  wi32(pFMeta, m + 7, tickNo);
  if (f < 5) {
    // todas las casillas libres junto a un recurso de este tipo
    for (let t = 0; t < N; t++) {
      const tr = load<u8>(pTerr + <usize>t);
      if (resKind(tr) != f) continue;
      const x=t%W,y=t/W;
      if(hexMap){
        for(let k=0;k<6;k++){
          const nx=x+ndx(k),ny=y+ndy(k);
          if(nx<0||ny<0||nx>=W||ny>=H)continue;
          const nt=ny*W+nx;if(passable(nt))fieldSeed(f,nt);
        }
        continue;
      }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nt = ny * W + nx;
        if (passable(nt)) fieldSeed(f, nt);
      }
    }
  } else if (f < 5 + NP * 3) {
    const p = (f - 5) / 3, d = (f - 5) % 3;
    const need = d == 0 ? BF_DFOOD : (d == 1 ? BF_DWOOD : BF_DMINE);
    for (let b = 0; b < bhi; b++) {
      if (ru8(pBAlive, b) == 0 || ru8(pBOwn, b) != p || rf32(pBProg, b) < 1) continue;
      if ((bflags(b) & need) == 0) continue;
      seedAround(f, ri32(pBX, b), ri32(pBY, b), bsize(b));
    }
  } else if (f >= 5 + NP * 5 && f < baseFields) {
    // obras pendientes del jugador
    const p = f - 5 - NP * 5;
    for (let b = 0; b < bhi; b++) {
      if (ru8(pBAlive, b) == 0 || ru8(pBOwn, b) != p || rf32(pBProg, b) >= 1) continue;
      const x0 = ri32(pBX, b), y0 = ri32(pBY, b), sz = bsize(b);
      if (bflags(b) & BF_PASS) {
        for (let j=0;j<footprintCount(sz);j++) fieldSeed(f,(y0+footprintY(sz,j))*W+x0+footprintX(sz,j));
      } else seedAround(f, x0, y0, sz);
    }
  } else {
    // órdenes: punto (kind 1) o edificio (kind 2)
    if (kind == 2) {
      const b = ri32(pFMeta, m + 5);
      if (b >= 0 && b < bhi && ru8(pBAlive, b) != 0) seedAround(f, ri32(pBX, b), ri32(pBY, b), bsize(b));
      else wi32(pFMeta, m, 1);
    }
    if (ri32(pFMeta, m) == 1) {
      const cx = ri32(pFMeta, m + 2), cy = ri32(pFMeta, m + 3), r = ri32(pFMeta, m + 4);
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        if ((hexMap ? hexDistance(x-cx,y-cy)>r : (x-cx)*(x-cx)+(y-cy)*(y-cy)>r*r+r)) continue;
        const t = y * W + x;
        if (fieldPass(f, t)) fieldSeed(f, t);
      }
    }
  }
  // Dial. El campo de obras solo hace falta cerca de la base: se corta a 120 casillas de camino (mucho más barato en
  // mapas grandes, y se recalcula cada vez que se coloca un edificio).
  const limit = f >= 5 + NP * 5 && f < baseFields ? 240 : UNREACH;
  if(hexMap){
    // Uniform six-neighbor edges allow a FIFO BFS; each tile enters once.
    // Reuse the existing scratch queue and avoid Dial buckets on new maps.
    let head=0,tail=unchecked(qTail[0]);
    while(head<tail){
      const t=ri32(pQ,head++),distance=<i32>load<u16>(base+(<usize>t<<1))+2;
      if(distance>=limit)continue;
      const x=t%W,y=t/W;
      for(let k=0;k<6;k++){
        const nx=x+ndx(k),ny=y+ndy(k);
        if(nx<0||ny<0||nx>=W||ny>=H)continue;
        const nt=ny*W+nx,off=base+(<usize>nt<<1);
        if(load<u16>(off)!=65535||!fieldPass(f,nt))continue;
        store<u16>(off,<u16>distance);wi32(pQ,tail++,nt);
      }
    }
    wi32(pFMeta,m+1,0);wi32(pFMeta,m+6,ri32(pFMeta,m+6)+1);return;
  }
  let d = 0;
  let empty = 0;
  while (empty < 4) {
    const b = d & 3;
    let h = unchecked(qHead[b]);
    const tl = unchecked(qTail[b]);
    if (h == tl) { empty++; d++; continue; }
    empty = 0;
    while (h < unchecked(qTail[b])) {
      const t = ri32(pQ, b * N + h);
      h++;
      const cur = <i32>load<u16>(base + (<usize>t << 1));
      if (cur != d) continue;
      const x = t % W, y = t / W;
      for (let k = 0; k < neighbourCount(); k++) {
        const dx=ndx(k),dy=ndy(k);
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nt = ny * W + nx;
        if (!fieldPass(f, nt)) continue;
        let cost = 2;
        if (!hexMap && k >= 4) {
          if (!fieldPass(f, y * W + nx) || !fieldPass(f, ny * W + x)) continue;
          cost = 3;
        }
        const nd = d + cost;
        if (nd >= limit) continue;
        if (nd < <i32>load<u16>(base + (<usize>nt << 1))) {
          store<u16>(base + (<usize>nt << 1), <u16>nd);
          qpush(nd, nt);
        }
      }
    }
    // cubo vacío: se vuelve a empezar desde el principio (sin módulo en cada paso)
    unchecked(qHead[b] = 0);
    unchecked(qTail[b] = 0);
    d++;
  }
  wi32(pFMeta, m + 1, 0);
  wi32(pFMeta, m + 6, ri32(pFMeta, m + 6) + 1);
}

export function setOrderPoint(p: i32, k: i32, x: i32, y: i32, r: i32): i32 {
  return setPointField(orderSlot(p, k), x, y, r);
}
export function setNavalPoint(p: i32, k: i32, x: i32, y: i32, r: i32): i32 {
  const field=navalSlot(p,k);
  if(!hasWater||field<0)return -1;
  return setPointField(field,x,y,r);
}
function setPointField(f: i32, x: i32, y: i32, r: i32): i32 {
  const m = f * 8;
  wi32(pFMeta, m, 1); wi32(pFMeta, m + 2, x); wi32(pFMeta, m + 3, y); wi32(pFMeta, m + 4, r); wi32(pFMeta, m + 5, -1);
  wi32(pFMeta, m + 1, 1);
  computeField(f);
  return f;
}
export function setOrderBuilding(p: i32, k: i32, b: i32): i32 {
  const f = orderSlot(p, k), m = f * 8;
  wi32(pFMeta, m, 2); wi32(pFMeta, m + 5, b);
  const tile=tileAt(bcx(b),bcy(b));
  wi32(pFMeta,m+2,tile%W);wi32(pFMeta,m+3,tile/W); wi32(pFMeta, m + 4, 2);
  computeField(f);
  return f;
}
export function clearOrder(p: i32, k: i32): void {
  clearField(orderSlot(p, k));
}
export function clearNaval(p:i32,k:i32):void {const f=navalSlot(p,k);if(hasWater&&f>=0)clearField(f);}
function clearField(f: i32): void {
  const m = f * 8;
  wi32(pFMeta, m, 0);
  wi32(pFMeta, m + 1, 0);
  memory.fill(pField + (<usize>f * <usize>N << 1), 0xff, <usize>N << 1);
}
export function fieldDist(f: i32, x: i32, y: i32): i32 {
  if (x < 0 || y < 0 || x >= W || y >= H) return UNREACH;
  return <i32>load<u16>(pField + (<usize>f * <usize>N << 1) + (<usize>(y * W + x) << 1));
}
export function resFieldSlot(kind: i32): i32 { return kind; }
export function dropFieldSlot(p: i32, d: i32): i32 { return dropSlot(p, d); }
export function refreshField(f: i32): void {
  if (f < baseFields || ri32(pFMeta, f * 8) != 0) computeField(f);
}

function updateFields(): void {
  let budget = fieldBudget;
  const resourcePeriod = expanded && N >= 200000 ? 60 : expanded && N >= 100000 ? 45 : 30;
  // primero los campos de recursos y depósitos sucios; rotando para que todos avancen
  for (let i = 0; i < baseFields && budget > 0; i++) {
    const f = (tickNo + i) % baseFields;
    if (ri32(pFMeta, f * 8 + 1) != 0) {
      if (f >= 5 + NP * 3 && f < 5 + NP * 5 && ri32(pFMeta, f * 8) == 0) { wi32(pFMeta, f * 8 + 1, 0); continue; }
      // los recursos se agotan sin parar: como mucho un recálculo cada 3 s por tipo
      if (f < 5 && tickNo - ri32(pFMeta, f * 8 + 7) < resourcePeriod) continue;
      computeField(f);
      budget--;
    }
  }
  // Los seis campos tácticos de cada imperio se mantienen aparte, sin cambiar el calendario
  // de recolectar, construir y dirigir oleadas de las partidas anteriores.
  const extra = expanded ? nfields - baseFields : NP * EXTRA_ORDERS;
  for (let i = 0; i < extra; i++) {
    const f = baseFields + (tickNo + i) % extra;
    if (ri32(pFMeta, f * 8) != 0 && ri32(pFMeta, f * 8 + 1) != 0) {
      computeField(f);
      break;
    }
  }
}

// ---------- rejilla espacial ----------
function rebuildGrid(): void {
  memory.fill(pCellHead, 0xff, <usize>(ncx * ncy) << 2);
  for (let u = 0; u < uhi; u++) {
    if (ru8(pUOwn, u) == 255) continue;
    const st = load<u8>(pUState + <usize>u);
    if (st == ST_GARRISON || st == ST_EMBARKED) continue;
    const cx = <i32>rf32(pUX, u) / CELL, cy = <i32>rf32(pUY, u) / CELL;
    const c = cy * ncx + cx;
    wi32(pCellNext, u, ri32(pCellHead, c));
    wi32(pCellHead, c, u);
  }
}

// ---------- unidades ----------
export function spawnUnit(p: i32, type: i32, x: f32, y: f32): i32 {
  const naval = (<i32>us(p, type, S_FLAGS) & F_NAVAL) != 0;
  if (naval) {
    const tile=tileAt(x,y); let tx=tile>=0?tile%W:<i32>x,ty=tile>=0?tile/W:<i32>y;
    let found = isWaterPassable(tx, ty);
    if (!found) for (let r = 1; r <= 12 && !found; r++) {
      for (let dy = -r; dy <= r && !found; dy++) for (let dx = -r; dx <= r && !found; dx++) {
        if (abs<i32>(dx) != r && abs<i32>(dy) != r) continue;
        if (isWaterPassable(tx + dx, ty + dy)) { tx += dx; ty += dy; found = true; }
      }
    }
    if (!found) return -1;
    x = <f32>tx + 0.5; y = <f32>ty + 0.5;
  }
  let u = -1;
  if (nfree > 0) { nfree--; u = ri32(pFree, nfree); }
  else if (uhi < MAXU) { u = uhi; uhi++; }
  if (u < 0) return -1;
  // si cae dentro de algo, busca la casilla libre más cercana
  const tile=tileAt(x,y); let tx=tile>=0?tile%W:<i32>x,ty=tile>=0?tile/W:<i32>y;
  if (!naval && !isPassable(tx, ty)) {
    let found = false;
    for (let r = 1; r < 12 && !found; r++) {
      for (let dy = -r; dy <= r && !found; dy++) for (let dx = -r; dx <= r && !found; dx++) {
        if (abs<i32>(dx) != r && abs<i32>(dy) != r) continue;
        if (isPassable(tx + dx, ty + dy)) { tx += dx; ty += dy; found = true; }
      }
    }
    x = <f32>tx + 0.5; y = <f32>ty + 0.5;
  }
  wf32(pUX, u, x); wf32(pUY, u, y); wf32(pULastX, u, x); wf32(pULastY, u, y);
  wu8(pUType, u, type); wu8(pUOwn, u, p);
  wf32(pUHP, u, us(p, type, S_HP));
  wf32(pUCool, u, 0); wf32(pUCarry, u, 0); wu8(pUCarryT, u, 0); wf32(pUAng, u, 0);
  wu8(pUState, u, ST_IDLE); wu8(pUAnim, u, 0); wu8(pUPrev, u, ST_IDLE);
  wi32(pUTask, u, -1); wi32(pUTgt, u, 0); wi32(pUTile, u, -1); wi32(pUField, u, -1); wi32(pUTimer, u, 0);
  wi32(pUPrevTask, u, -1); wi32(pUStuck, u, 0); wi32(pUSeek, u, u & 7); wi32(pUKills, u, 0); wi32(pUIgnore, u, 0);
  wu8(pUTraffic,u,0);
  wf32(pUGX, u, x); wf32(pUGY, u, y);
  wi32(pPPop, p, ri32(pPPop, p) + 1);
  return u;
}

function killUnit(u: i32, killer: i32): void {
  const p = ru8(pUOwn, u);
  if (p == 255) return;
  if ((<i32>us(p, ru8(pUType, u), S_FLAGS) & F_TRANSPORT) != 0) {
    for (let v = 0; v < uhi; v++) if (ru8(pUOwn, v) != 255 && ru8(pUState, v) == ST_EMBARKED && ri32(pUTask, v) == u) killUnit(v, killer);
  }
  if (load<u8>(pUState + <usize>u) == ST_GARRISON) {
    const b = ri32(pUTask, u);
    if (b >= 0) wi32(pBGarr, b, max(0, ri32(pBGarr, b) - 1));
  }
  ev(E_DEATH, <f32>u, <f32>p, <f32>ru8(pUType, u), rf32(pUX, u), rf32(pUY, u), <f32>killer, 0);
  wu8(pUOwn, u, 255);
  wi32(pPPop, p, ri32(pPPop, p) - 1);
  wi32(pPStat, p * 8 + 1, ri32(pPStat, p * 8 + 1) + 1);
  if (killer >= 0 && killer < MAXP) wi32(pPStat, killer * 8, ri32(pPStat, killer * 8) + 1);
  wi32(pFree, nfree, u); nfree++;
}
export function removeUnit(u: i32): void { killUnit(u, -1); }

export function orderIdle(u: i32): void { wu8(pUState, u, ST_IDLE); wi32(pUTgt, u, 0); wi32(pUTask, u, -1); }
export function orderGather(u: i32, kind: i32): void {
  if (ru8(pUCarryT, u) != kind && rf32(pUCarry, u) > 0) wf32(pUCarry, u, 0);
  wu8(pUCarryT, u, kind);
  wi32(pUTask, u, kind); wu8(pUState, u, ST_GORES); wi32(pUTile, u, -1); wi32(pUStuck, u, 0); wi32(pUTgt, u, 0);
}
export function orderFarm(u: i32, b: i32): void {
  if (ru8(pUCarryT, u) != 5 && rf32(pUCarry, u) > 0) wf32(pUCarry, u, 0);
  wu8(pUCarryT, u, 5);
  wi32(pUTask, u, b); wu8(pUState, u, ST_GOFARM); wi32(pUStuck, u, 0); wi32(pUTgt, u, 0);
}
export function orderBuild(u: i32, b: i32): void {
  wi32(pUTask, u, b); wu8(pUState, u, ST_GOBUILD); wi32(pUStuck, u, 0); wi32(pUTgt, u, 0);
  if (preciseBuild) wi32(pUField, u, -1);
}
export function orderBuildAt(u:i32,b:i32,f:i32):void {
  orderBuild(u,b);
  if(preciseBuild)wi32(pUField,u,f);
}
// Movimiento con ataque siguiendo un campo de órdenes; al llegar se queda de guardia.
export function orderAttackMove(u: i32, f: i32): void {
  wi32(pUField, u, f); wu8(pUState, u, ST_AMOVE); wi32(pUTgt, u, 0); wi32(pUStuck, u, 0);
}
export function orderMove(u: i32, f: i32): void {
  wi32(pUField, u, f); wu8(pUState, u, ST_MOVE); wi32(pUTgt, u, 0); wi32(pUStuck, u, 0);
}
export function orderGuard(u: i32, x: f32, y: f32): void {
  wf32(pUGX, u, x); wf32(pUGY, u, y); wu8(pUState, u, ST_GUARD); wi32(pUTgt, u, 0);
}
export function embark(u: i32, ship: i32): bool {
  if (u < 0 || u >= uhi || ship < 0 || ship >= uhi || u == ship) return false;
  const p = ru8(pUOwn, u);
  if (p == 255 || ru8(pUOwn, ship) != p || unitNaval(u)) return false;
  if ((<i32>us(p, ru8(pUType, ship), S_FLAGS) & F_TRANSPORT) == 0 || ru8(pUState, u) == ST_EMBARKED || ru8(pUState, u) == ST_GARRISON) return false;
  const dx = rf32(pUX, u) - rf32(pUX, ship), dy = rf32(pUY, u) - rf32(pUY, ship);
  if (metric2(dx,dy) > 25) return false;
  let cargo = 0;
  for (let v = 0; v < uhi; v++) if (ru8(pUOwn, v) == p && ru8(pUState, v) == ST_EMBARKED && ri32(pUTask, v) == ship) cargo++;
  if (cargo >= 12) return false;
  wu8(pUState, u, ST_EMBARKED); wi32(pUTask, u, ship); wi32(pUTgt, u, 0);
  return true;
}
export function disembark(ship: i32, x: i32, y: i32): i32 {
  if (ship < 0 || ship >= uhi || ru8(pUOwn, ship) == 255 || !isPassable(x, y)) return 0;
  const dx = rf32(pUX, ship) - <f32>x, dy = rf32(pUY, ship) - <f32>y;
  if (metric2(dx,dy) > 25) return 0;
  let n = 0;
  for (let u = 0; u < uhi; u++) if (ru8(pUOwn, u) == ru8(pUOwn, ship) && ru8(pUState, u) == ST_EMBARKED && ri32(pUTask, u) == ship) {
    let landed = false;
    for (let r = 0; r <= 3 && !landed; r++) for (let dy2 = -r; dy2 <= r && !landed; dy2++) for (let dx2 = -r; dx2 <= r && !landed; dx2++) {
      if (abs<i32>(dx2) != r && abs<i32>(dy2) != r) continue;
      const nx = x + dx2, ny = y + dy2;
      if (!unitCanStep(u, nx, ny)) continue;
      const px = <f32>nx + 0.5, py = <f32>ny + 0.5;
      if (n > 0 && ((nx + ny + u) & 3) != 0 && r < 3) continue;
      wf32(pUX, u, px); wf32(pUY, u, py);
      wi32(pUTask, u, -1);
      if ((<i32>us(ru8(pUOwn, u), ru8(pUType, u), S_FLAGS) & F_VILL) != 0) orderIdle(u);
      else orderGuard(u, px, py);
      landed = true; n++;
    }
  }
  return n;
}
export function orderFish(u: i32, tile: i32): void {
  if (u < 0 || u >= uhi || tile < 0 || tile >= N || ru8(pUOwn, u) == 255) return;
  if ((<i32>us(ru8(pUOwn, u), ru8(pUType, u), S_FLAGS) & F_FISH) == 0) return;
  wu8(pUState, u, ST_FISH); wi32(pUTask, u, tile); wi32(pUTgt, u, 0);
}
function updateFishing(u: i32): void {
  if (ru8(pUState, u) != ST_FISH) { updateMilitary(u); return; }
  const tile = ri32(pUTask, u), p = ru8(pUOwn, u), t = ru8(pUType, u);
  if (tile < 0 || tile >= N || load<u8>(pTerr + <usize>tile) != T_FISH) { orderGuard(u, rf32(pUX, u), rf32(pUY, u)); return; }
  const room = us(p, t, S_CARRY) - rf32(pUCarry, u);
  if (room <= 0) { orderGuard(u, rf32(pUX, u), rf32(pUY, u)); return; }
  const amount = min<f32>(room, min<f32>(rf32(pRes, tile), 0.095));
  wf32(pRes, tile, rf32(pRes, tile) - amount);
  wf32(pUCarry, u, rf32(pUCarry, u) + amount);
  wu8(pUCarryT, u, 0); wu8(pUAnim, u, 2);
  if (rf32(pRes, tile) <= 0.01) {
    store<u8>(pTerr + <usize>tile, T_WATER); wf32(pRes, tile, 0);
    ev(E_TILE, <f32>tile, 0, 0, 0, 0, 0, 0);
  }
}
export function orderGarrison(u: i32, b: i32): void {
  wi32(pUTask, u, b); wu8(pUState, u, ST_FLEE); wi32(pUTimer, u, 150);
}

// ---------- edificios ----------
export function canPlace(type: i32, p: i32, x: i32, y: i32, margin: i32): bool {
  const size = <i32>bs(p, type, B_SIZE);
  if (hexMap) {
    const dock=(<i32>bs(p,type,B_FLAGS)&BF_DOCK)!=0;
    let nearWater=false;
    for(let k=0;k<size;k++){
      const xx=x+footprintX(size,k),yy=y+footprintY(size,k);
      if(xx<1||yy<1||xx>=W-1||yy>=H-1)return false;
      const t=yy*W+xx;
      if(!tileFree(t)||ri16(pOcc,t)!=0)return false;
      if(margin>0)for(let d=0;d<6;d++){
        const nx=xx+ndx(d),ny=yy+ndy(d);
        if(nx<0||ny<0||nx>=W||ny>=H)return false;
        const o=ri16(pOcc,ny*W+nx);
        if(o!=0&&(bflags(o-1)&BF_PASS)==0)return false;
      }
      if(dock)for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)
        if(hexDistance(dx,dy)<=2&&isWaterPassable(xx+dx,yy+dy))nearWater=true;
    }
    return !dock||hasWater&&nearWater;
  }
  if (x < 1 || y < 1 || x + size >= W - 1 || y + size >= H - 1) return false;
  if ((<i32>bs(p, type, B_FLAGS) & BF_DOCK) != 0) {
    if (!hasWater) return false;
    let nearWater = false;
    for (let yy = y - 2; yy <= y + size + 1; yy++) for (let xx = x - 2; xx <= x + size + 1; xx++) if (isWaterPassable(xx, yy)) nearWater = true;
    if (!nearWater) return false;
  }
  for (let yy = y - margin; yy < y + size + margin; yy++) for (let xx = x - margin; xx < x + size + margin; xx++) {
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false;
    const t = yy * W + xx;
    const inside = xx >= x && xx < x + size && yy >= y && yy < y + size;
    if (inside) {
      if (!tileFree(t) || ri16(pOcc, t) != 0) return false;
    } else {
      // el margen tiene que poder pisarse (no tapar caminos con otros edificios)
      const o = ri16(pOcc, t);
      if (o != 0 && (bflags(o - 1) & BF_PASS) == 0) return false;
    }
  }
  return true;
}

export function placeBuilding(p: i32, type: i32, x: i32, y: i32, done: bool): i32 {
  if(hexMap&&!canPlace(type,p,x,y,0))return -1;
  let b = -1;
  for (let i = 0; i < bhi; i++) if (ru8(pBAlive, i) == 0) { b = i; break; }
  if (b < 0) { if (bhi >= MAXB) return -1; b = bhi; bhi++; }
  const size = <i32>bs(p, type, B_SIZE);
  wi32(pBX, b, x); wi32(pBY, b, y); wu8(pBType, b, type); wu8(pBOwn, b, p); wu8(pBAlive, b, 1);
  wf32(pBProg, b, done ? 1 : 0);
  wf32(pBHP, b, done ? bs(p, type, B_HP) : 1);
  wf32(pBCool, b, 0); wi32(pBGarr, b, 0); wu8(pBSeen, b, 0);
  wf32(pBFood, b, bs(p, type, B_FOOD));
  for (let k=0;k<footprintCount(size);k++) {
    const tile=(y+footprintY(size,k))*W+x+footprintX(size,k);
    wi16(pOcc,tile,b+1);updatePass(tile);
  }
  // las unidades que queden dentro salen a un lado
  if ((<i32>bs(p, type, B_FLAGS) & BF_PASS) == 0) {
    for (let u = 0; u < uhi; u++) {
      if (ru8(pUOwn, u) == 255) continue;
      const tile=unitTile(u), ux=tile%W, uy=tile/W;
      if (hexMap&&tile>=0&&insideFoot(ux-x,uy-y,size)) {
        let found=false;
        for(let r=1;r<=6&&!found;r++)for(let dy=-r;dy<=r&&!found;dy++)for(let dx=-r;dx<=r&&!found;dx++)
          if(hexDistance(dx,dy)==r&&unitCanStep(u,ux+dx,uy+dy)){
            wf32(pUX,u,<f32>(ux+dx)+.5);wf32(pUY,u,<f32>(uy+dy)+.5);found=true;
          }
      } else if (!hexMap && ux >= x && ux < x + size && uy >= y && uy < y + size) {
        const left = ux - x + 1, right = x + size - ux, top = uy - y + 1, bottom = y + size - uy;
        let nx = <f32>(x - 1) + 0.5, ny = rf32(pUY, u);
        if (right < left && right <= top && right <= bottom) { nx = <f32>(x + size) + 0.5; }
        else if (top < left && top <= bottom) { nx = rf32(pUX, u); ny = <f32>(y - 1) + 0.5; }
        else if (bottom < left) { nx = rf32(pUX, u); ny = <f32>(y + size) + 0.5; }
        wf32(pUX, u, nx); wf32(pUY, u, ny);
      }
    }
    markNear(x, y, size);
  }
  if (done) markDropDirty(p); else { markBuildDirty(p); if (!batchBuildings) computeField(buildSlot(p)); }
  return b;
}

function destroyBuilding(b: i32, killer: i32): void {
  if (ru8(pBAlive, b) == 0) return;
  const p = ru8(pBOwn, b);
  const size = bsize(b);
  const x = ri32(pBX, b), y = ri32(pBY, b);
  for(let k=0;k<footprintCount(size);k++){
    const tile=(y+footprintY(size,k))*W+x+footprintX(size,k);
    wi16(pOcc,tile,0);updatePass(tile);
  }
  wu8(pBAlive, b, 0);
  markBuildDirty(p);
  // refugiados salen
  for (let u = 0; u < uhi; u++) {
    if (ru8(pUOwn, u) == 255) continue;
    const st = load<u8>(pUState + <usize>u);
    if (st == ST_GARRISON && ri32(pUTask, u) == b) { wu8(pUState, u, ST_IDLE); wi32(pUTask, u, -1); }
    else if ((st == ST_GOBUILD || st == ST_BUILD || st == ST_GOFARM || st == ST_FARM) && ri32(pUTask, u) == b) {
      wu8(pUState, u, ST_IDLE); wi32(pUTask, u, -1);
    }
  }
  ev(E_BDEAD, <f32>b, <f32>p, <f32>ru8(pBType, b), <f32>x + centerShiftX(size), <f32>y + centerShiftY(size), <f32>killer, <f32>size);
  if (killer >= 0 && killer < MAXP) {
    wi32(pPStat, killer * 8 + 2, ri32(pPStat, killer * 8 + 2) + 1);
    wi32(pPStat, p * 8 + 3, ri32(pPStat, p * 8 + 3) + 1);
  }
  // si era un depósito, los de su dueño cambian; las órdenes que apuntaban a él, también
  if ((bflags(b) & (BF_DFOOD | BF_DWOOD | BF_DMINE)) != 0) markDropDirty(p);
  for (let q = 0; q < NP; q++) for (let k = 0; k < 2; k++) {
    const f = orderSlot(q, k);
    if (ri32(pFMeta, f * 8) == 2 && ri32(pFMeta, f * 8 + 5) == b) wi32(pFMeta, f * 8 + 1, 1);
  }
  if ((bflags(b) & BF_PASS) == 0) markNear(x, y, size);
}
export function removeBuilding(b: i32): void { destroyBuilding(b, -1); }

// ---------- daño ----------
function damageVs(p: i32, t: i32, classes: i32, armM: f32, armP: f32, building: bool): f32 {
  const atkM = us(p, t, S_ATKM), atkP = us(p, t, S_ATKP);
  let d: f32 = 0;
  if (atkM > 0) d += max<f32>(0, atkM - armM);
  if (atkP > 0) d += max<f32>(0, atkP - armP);
  if (building) d += us(p, t, S_BONUS + 5);
  else {
    if (classes & C_INF) d += us(p, t, S_BONUS);
    if (classes & C_ARCH) d += us(p, t, S_BONUS + 1);
    if (classes & C_CAV) d += us(p, t, S_BONUS + 2);
    if (classes & C_SIEGE) d += us(p, t, S_BONUS + 3);
    if (classes & C_SPEAR) d += us(p, t, S_BONUS + 4);
    if (classes & C_VILL) d += us(p, t, S_BONUS + 6);
  }
  d *= us(p, t, S_DMGMUL);
  if (building) d *= us(p, t, S_BLDMUL);
  return max<f32>(1, d);
}

function hurtUnit(v: i32, dmg: f32, attackerOwner: i32, ax: f32, ay: f32): void {
  const hp = rf32(pUHP, v) - dmg;
  wf32(pUHP, v, hp);
  if (hp <= 0) { killUnit(v, attackerOwner); return; }
  const vp = ru8(pUOwn, v);
  const vt = ru8(pUType, v);
  const flags = <i32>us(vp, vt, S_FLAGS);
  if (flags & F_VILL) {
    const st = load<u8>(pUState + <usize>v);
    if (st != ST_FLEE && st != ST_GARRISON) {
      wu8(pUPrev, v, st); wi32(pUPrevTask, v, ri32(pUTask, v));
      wu8(pUState, v, ST_FLEE); wi32(pUTimer, v, 120); wi32(pUTask, v, -1);
    }
    ev(E_HURT, <f32>vp, rf32(pUX, v), rf32(pUY, v), 1, 0, 0, 0);
  } else {
    // un militar atacado sin objetivo responde
    if (ri32(pUTgt, v) == 0) ev(E_HURT, <f32>vp, rf32(pUX, v), rf32(pUY, v), 0, 0, 0, 0);
  }
}

function hurtBuilding(b: i32, dmg: f32, attackerOwner: i32): void {
  const hp = rf32(pBHP, b) - dmg;
  wf32(pBHP, b, hp);
  if (hp <= 0) destroyBuilding(b, attackerOwner);
  else ev(E_HURT, <f32>ru8(pBOwn, b), <f32>ri32(pBX, b), <f32>ri32(pBY, b), 2, 0, 0, 0);
}

// Distancia de un punto al rectángulo de un edificio.
function distToBuilding(x: f32, y: f32, b: i32): f32 {
  if(hexMap){
    const size=bsize(b),bx=ri32(pBX,b),by=ri32(pBY,b); let best:f32=1e9;
    for(let k=0;k<size;k++){
      const dx=<f32>(bx+footprintX(size,k))+.5-x,dy=<f32>(by+footprintY(size,k))+.5-y;
      best=min(best,metric2(dx,dy));
    }
    return max<f32>(0,Mathf.sqrt(best)-.577350269);
  }
  const bx = <f32>ri32(pBX, b), by = <f32>ri32(pBY, b), s = <f32>bsize(b);
  const dx = max<f32>(max<f32>(bx - x, 0), x - (bx + s));
  const dy = max<f32>(max<f32>(by - y, 0), y - (by + s));
  return Mathf.sqrt(metric2(dx,dy));
}

// ---------- búsqueda de objetivos ----------
// Devuelve unidad+1 (positivo), -(edificio+1) (negativo) o 0.
function seekTarget(u: i32, radius: f32, wantBuildings: bool): i32 {
  const p = ru8(pUOwn, u), t = ru8(pUType, u);
  const flags = <i32>us(p, t, S_FLAGS);
  const x = rf32(pUX, u), y = rf32(pUY, u);
  const r2 = radius * radius, extent=hexMap?radius*1.155:radius;
  let best = 0;
  let bestD: f32 = 1e9;
  const ignore = ri32(pUIgnore, u);
  if ((flags & F_BLDONLY) == 0) {
    const c0x = max(0, <i32>(x - extent) / CELL), c1x = min(ncx - 1, <i32>(x + extent) / CELL);
    const c0y = max(0, <i32>(y - extent) / CELL), c1y = min(ncy - 1, <i32>(y + extent) / CELL);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      let v = ri32(pCellHead, cy * ncx + cx);
      while (v >= 0) {
        const vp = ru8(pUOwn, v);
        if (vp != 255 && enemies(p, vp) && v + 1 != ignore) {
          const dx = rf32(pUX, v) - x, dy = rf32(pUY, v) - y;
          let d = metric2(dx,dy);
          if (d <= r2) {
            // prefiere unidades militares a aldeanos y asedio
            const vc = <i32>us(vp, ru8(pUType, v), S_CLASS);
            if (vc & C_VILL) d += 4;
            if (d < bestD) { bestD = d; best = v + 1; }
          }
        }
        v = ri32(pCellNext, v);
      }
    }
  }
  if (best != 0 || !wantBuildings) return best;
  // edificios en el radio
  const x0 = max(0, <i32>(x - extent)), x1 = min(W - 1, <i32>(x + extent));
  const y0 = max(0, <i32>(y - extent)), y1 = min(H - 1, <i32>(y + extent));
  for (let yy = y0; yy <= y1; yy += 1) for (let xx = x0; xx <= x1; xx += 1) {
    const o = ri16(pOcc, yy * W + xx);
    if (o == 0) continue;
    const b = o - 1;
    if (!enemies(p, ru8(pBOwn, b))) continue;
    if (-(b + 1) == ignore) continue;
    const dx = <f32>xx + 0.5 - x, dy = <f32>yy + 0.5 - y;
    let d = metric2(dx,dy);
    // las granjas y casas, al final
    if (bflags(b) & BF_FARM) d += 50;
    if (d < bestD && d <= r2) { bestD = d; best = -(b + 1); }
  }
  return best;
}

// ---------- movimiento ----------
function moveHex(u:i32,dx:f32,dy:f32,speed:f32):void {
  const len=Mathf.sqrt(metric2(dx,dy));if(len<.0001)return;
  const step=speed*DT;
  const mx=dx/len*min(step,len),my=dy/len*min(step,len);
  const x=rf32(pUX,u),y=rf32(pUY,u),p=ru8(pUOwn,u),naval=unitNaval(u);
  let nx=x+mx,ny=y+my;
  if(!pointPass(p,naval,nx,ny)){
    if(pointPass(p,naval,x+mx,y)){ny=y;}
    else if(pointPass(p,naval,x,y+my)){nx=x;}
    else {nx=x;ny=y;}
  }
  if(!collisionFree(u,x,y,nx,ny)){
    // Perpendicular in world space, transformed back to axial coordinates.
    const px=-(mx*.577350269+my*1.154700538),py=mx*1.154700538+my*.577350269;
    const dir:f32=(u&1)==0?1:-1;
    let sx=x+mx*.5+dir*px*.8,sy=y+my*.5+dir*py*.8;
    if(!pointPass(p,naval,sx,sy)||!collisionFree(u,x,y,sx,sy)){
      sx=x+mx*.5-dir*px*.8;sy=y+my*.5-dir*py*.8;
    }
    if(pointPass(p,naval,sx,sy)&&collisionFree(u,x,y,sx,sy)){nx=sx;ny=sy;}
    else if(ru8(pUTraffic,u)<18){nx=x;ny=y;}
  }
  const progress=metric2(nx-x,ny-y);
  if(progress<step*step*.20)wu8(pUTraffic,u,min(40,ru8(pUTraffic,u)+1));
  else wu8(pUTraffic,u,max(0,ru8(pUTraffic,u)-2));
  wf32(pUX,u,nx);wf32(pUY,u,ny);
  wf32(pUAng,u,angleOf(mx+.5*my,my*.866025404));
}
function moveStep(u: i32, dx: f32, dy: f32, speed: f32): void {
  if(hexMap){moveHex(u,dx,dy,speed);return;}
  const len = Mathf.sqrt(metric2(dx,dy));
  if (len < 0.0001) return;
  const step = speed * DT;
  let mx = dx / len * step, my = dy / len * step;
  const x = rf32(pUX, u), y = rf32(pUY, u);
  const owner=ru8(pUOwn,u), type=ru8(pUType,u);
  const naval=expanded && (<i32>us(owner,type,S_FLAGS)&F_NAVAL)!=0;
  const rad: f32 = expanded ? min<f32>(0.45, us(owner,type,S_RAD)) : 0.3;
  // eje X
  let nx = x + mx;
  const ex = <i32>(nx + (mx > 0 ? rad : -rad));
  if (expanded ? !canStep(owner,naval,ex,<i32>y) : !isPassable(ex, <i32>y)) nx = x;
  // eje Y
  let ny = y + my;
  const ey = <i32>(ny + (my > 0 ? rad : -rad));
  if (expanded ? !canStep(owner,naval,<i32>nx,ey) : !isPassable(<i32>nx, ey)) ny = y;
  nx = min<f32>(max<f32>(nx, 0.5), <f32>W - 0.5);
  ny = min<f32>(max<f32>(ny, 0.5), <f32>H - 0.5);
  if (expanded ? !canStep(owner,naval,<i32>nx,<i32>ny) : !isPassable(<i32>nx, <i32>ny)) { nx = x; ny = y; }
  if (expanded && !collisionFree(u, x, y, nx, ny)) {
    // Deslizarse de lado si un soldado ocupa la ruta. Los empujes pueden separar
    // unidades ya solapadas, pero no pueden aumentar el solapamiento.
    const direction: f32 = (u & 1) == 0 ? 1 : -1;
    let tx = x + mx * 0.5 - my * direction * 0.8, ty = y + my * 0.5 + mx * direction * 0.8;
    if (!canStep(owner,naval,<i32>tx,<i32>ty) || !collisionFree(u, x, y, tx, ty)) {
      tx = x + mx * 0.5 + my * direction * 0.8; ty = y + my * 0.5 - mx * direction * 0.8;
    }
    if (canStep(owner,naval,<i32>tx,<i32>ty) && collisionFree(u, x, y, tx, ty)) { nx = tx; ny = ty; }
    else if (ru8(pUTraffic,u) < 18) { nx = x; ny = y; }
  }
  if (expanded) {
    // La separación normal conserva la distancia. En un corredor de una casilla
    // se reduce temporalmente el radio de tráfico para que las dos filas avancen.
    const forward = (nx-x)*mx + (ny-y)*my;
    if (forward < step*step*0.24) wu8(pUTraffic,u,min(40,ru8(pUTraffic,u)+1));
    else wu8(pUTraffic,u,max(0,ru8(pUTraffic,u)-2));
  }
  wf32(pUX, u, nx); wf32(pUY, u, ny);
  wf32(pUAng, u, angleOf(mx, my));
}
function collisionFree(u: i32, x: f32, y: f32, nx: f32, ny: f32): bool {
  if(nx==x&&ny==y)return true;
  const p = ru8(pUOwn, u), t = ru8(pUType, u);
  const rad = us(p, t, S_RAD), naval = unitNaval(u);
  const reduced: f32=ru8(pUTraffic,u)>=12?0.36:0.58;
  const reach: f32=(rad+0.55)*reduced;
  const search=reach+0.22;
  const cx0=max(0,<i32>(nx-search)/CELL),cx1=min(ncx-1,<i32>(nx+search)/CELL);
  const cy0=max(0,<i32>(ny-search)/CELL),cy1=min(ncy-1,<i32>(ny+search)/CELL);
  let checked = 0;
  for (let yy=cy0;yy<=cy1;yy++)for(let xx=cx0;xx<=cx1;xx++){
    let v = ri32(pCellHead, yy * ncx + xx);
    while (v >= 0 && checked < 28) {
      const vp = ru8(pUOwn, v);
      if (v != u && vp != 255) {
        const vx = rf32(pUX, v), vy = rf32(pUY, v);
        const dx = nx - vx, dy = ny - vy;
        const dest = metric2(dx,dy);
        if (dest < reach*reach && unitNaval(v)==naval) {
          const r = (rad + us(vp, ru8(pUType, v), S_RAD)) * reduced;
          const ox = x - vx, oy = y - vy;
          if (dest < r*r && dest + 0.0001 < metric2(ox,oy)) return false;
        }
        checked++;
      }
      v = ri32(pCellNext, v);
    }
  }
  return true;
}

// Ángulo aproximado en 16 sectores (sin trigonometría, determinista).
function angleOf(dx: f32, dy: f32): f32 {
  const ax = abs<f32>(dx), ay = abs<f32>(dy);
  let a: f32 = ax > ay ? ay / ax * 0.785398 : 1.570796 - ax / max<f32>(ay, 0.0001) * 0.785398;
  if (dx < 0) a = 3.141593 - a;
  if (dy < 0) a = -a;
  return a;
}

// Dirección por el campo: la vecina con menor distancia.
function fieldDir(f:i32,tile:i32):i32 {
  if(tile<0)return -2;
  const x=tile%W,y=tile/W;
  const base = pField + (<usize>f * <usize>N << 1);
  const t = y * W + x;
  const here = <i32>load<u16>(base + (<usize>t << 1));
  if (here == 0) return -1;     // llegó
  let best = here, bk = -2;
  for (let k = 0; k < neighbourCount(); k++) {
    const dx=ndx(k),dy=ndy(k);
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const d = <i32>load<u16>(base + (<usize>(ny * W + nx) << 1));
    if (d < best) {
      // un campo viejo puede llevar a través de un edificio nuevo: solo casillas libres
      if (!fieldPass(f, ny * W + nx)) continue;
      if (!hexMap && k >= 4 && (!fieldPass(f, y * W + nx) || !fieldPass(f, ny * W + x))) continue;
      best = d; bk = k;
    }
  }
  return bk;  // -2: sin camino (o casilla aislada)
}

function followField(u: i32, f: i32, speed: f32): i32 {
  const tile=unitTile(u),k=fieldDir(f,tile);
  if(k<0)return k;
  const tx=<f32>(tile%W+ndx(k))+.5,ty=<f32>(tile/W+ndy(k))+.5;
  let sx = tx - rf32(pUX, u), sy = ty - rf32(pUY, u);
  separate(u);
  if (expanded) {
    let factor: f32 = ru8(pUTraffic,u) >= 12 ? 0.1 : 0.75;
    const forward = sx*sx+sy*sy;
    if ((sx+sepX*factor)*sx+(sy+sepY*factor)*sy < forward*0.2) factor *= 0.18;
    sx += sepX*factor; sy += sepY*factor;
  } else { sx += sepX; sy += sepY; }
  moveStep(u, sx, sy, speed);
  return k;
}

let sepX: f32 = 0;
let sepY: f32 = 0;
function separate(u: i32): void {
  sepX = 0; sepY = 0;
  if(expanded){separateTraffic(u);return;}
  const x = rf32(pUX, u), y = rf32(pUY, u);
  const cx = <i32>x / CELL, cy = <i32>y / CELL;
  let n = 0;
  for (let yy = max(0, cy - 1); yy <= min(ncy - 1, cy + 1); yy++) for (let xx = max(0, cx - 1); xx <= min(ncx - 1, cx + 1); xx++) {
    let v = ri32(pCellHead, yy * ncx + xx);
    while (v >= 0 && n < 10) {
      if (v != u) {
        const dx = x - rf32(pUX, v), dy = y - rf32(pUY, v);
        const d2 = metric2(dx,dy);
        if (d2 < 0.36 && d2 > 0.000001) {
          const d = Mathf.sqrt(d2);
          const push: f32 = (<f32>0.6 - d) / d * <f32>0.8;
          sepX += dx * push; sepY += dy * push;
          n++;
        } else if (d2 <= 0.000001) {
          // encima: empuje determinista según el índice
          sepX += <f32>((u & 3) - 1) * 0.1; sepY += <f32>(((u >> 2) & 3) - 1) * 0.1;
          n++;
        }
      }
      v = ri32(pCellNext, v);
    }
  }
}
function separateTraffic(u:i32):void{
  const p=ru8(pUOwn,u),t=ru8(pUType,u),rad=us(p,t,S_RAD),naval=unitNaval(u);
  const x=rf32(pUX,u),y=rf32(pUY,u),reach=rad+0.55,search=reach+0.22;
  const x0=max(0,<i32>(x-search)/CELL),x1=min(ncx-1,<i32>(x+search)/CELL);
  const y0=max(0,<i32>(y-search)/CELL),y1=min(ncy-1,<i32>(y+search)/CELL);
  let n=0;
  for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++){
    let v=ri32(pCellHead,yy*ncx+xx);
    while(v>=0&&n<10){
      const owner=ru8(pUOwn,v);
      if(v!=u&&owner!=255){
        const dx=x-rf32(pUX,v),dy=y-rf32(pUY,v),d2=metric2(dx,dy);
        if(d2<reach*reach&&unitNaval(v)==naval){
          const radius=rad+us(owner,ru8(pUType,v),S_RAD);
          if(d2<radius*radius&&d2>0.000001){
            const d=Mathf.sqrt(d2),push=(radius-d)/d*0.8;
            sepX+=dx*push;sepY+=dy*push;n++;
          }else if(d2<=0.000001){
            sepX+=<f32>((u&3)-1)*0.1;sepY+=<f32>(((u>>2)&3)-1)*0.1;n++;
          }
        }
      }
      v=ri32(pCellNext,v);
    }
  }
}

function steerTo(u: i32, tx: f32, ty: f32, speed: f32): void {
  separate(u);
  moveStep(u, tx - rf32(pUX, u) + sepX * 0.5, ty - rf32(pUY, u) + sepY * 0.5, speed);
}

// Atasco: si en 3 s no se ha movido medio paso, devuelve true.
function stuckCheck(u: i32): bool {
  const t = ri32(pUStuck, u) + 1;
  if (t >= 30) {
    const dx = rf32(pUX, u) - rf32(pULastX, u), dy = rf32(pUY, u) - rf32(pULastY, u);
    wf32(pULastX, u, rf32(pUX, u)); wf32(pULastY, u, rf32(pUY, u));
    wi32(pUStuck, u, 0);
    return metric2(dx,dy) < 0.25;
  }
  wi32(pUStuck, u, t);
  return false;
}

// ---------- recolección ----------
function adjacentResource(u: i32, kind: i32): i32 {
  const tile=unitTile(u);if(tile<0)return -1;
  const x=tile%W,y=tile/W;
  for (let k = 0; k < 9; k++) {
    const dx = k % 3 - 1, dy = k / 3 - 1;
    if(hexMap&&hexDistance(dx,dy)>1)continue;
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const t = ny * W + nx;
    if (resKind(load<u8>(pTerr + <usize>t)) == kind && rf32(pRes, t) > 0) return t;
  }
  return -1;
}

function gatherRate(p: i32, kind: i32): f32 {
  // ritmos: 0 bayas, 1 caza, 2 granja (kind 5), 3 madera, 4 oro, 5 piedra
  const idx = kind == 5 ? 2 : (kind >= 2 ? kind + 1 : kind);
  return rf32(pPGat, p * 8 + idx);
}

function deposit(u: i32): void {
  const p = ru8(pUOwn, u);
  const kind = ru8(pUCarryT, u);
  const r = kind <= 1 || kind == 5 ? 0 : kind - 1;  // comida, madera, oro, piedra
  const amt = rf32(pUCarry, u);
  const off = pPRes + (<usize>(p * 4 + r) << 3);
  store<f64>(off, load<f64>(off) + <f64>amt);
  wi32(pPStat, p * 8 + 4, ri32(pPStat, p * 8 + 4) + <i32>amt);
  wf32(pUCarry, u, 0);
}

function nearDrop(u: i32, d: i32): bool {
  const tile=unitTile(u);return tile>=0&&fieldDist(dropSlot(ru8(pUOwn,u),d),tile%W,tile/W)==0;
}

function updateVillager(u: i32): void {
  const p = ru8(pUOwn, u), t = ru8(pUType, u);
  const speed = us(p, t, S_SPEED);
  const st = load<u8>(pUState + <usize>u);
  const cap = us(p, t, S_CARRY);
  wu8(pUAnim, u, 0);
  if (st == ST_GORES) {
    const kind = ri32(pUTask, u);
    if (rf32(pUCarry, u) >= cap) { wu8(pUState, u, ST_RETURN); return; }
    const tile = adjacentResource(u, kind);
    if (tile >= 0) { wi32(pUTile, u, tile); wu8(pUState, u, ST_GATHER); return; }
    const k = followField(u, kind, speed);
    wu8(pUAnim, u, 1);
    if (k == -1) {
      // el campo dice que hay recurso aquí pero ya no: recalcular
      markResDirty(kind);
      if (stuckCheck(u)) wu8(pUState, u, ST_IDLE);
    } else if (k == -2) {
      wu8(pUState, u, ST_IDLE);
      ev(E_STUCK, <f32>u, <f32>p, <f32>kind, 0, 0, 0, 0);
    } else if (stuckCheck(u)) {
      // empujado por otros: seguir intentándolo
    }
  } else if (st == ST_GATHER) {
    const tile = ri32(pUTile, u);
    const kind = ri32(pUTask, u);
    if (tile < 0 || resKind(load<u8>(pTerr + <usize>tile)) != kind || rf32(pRes, tile) <= 0) { wu8(pUState, u, ST_GORES); return; }
    const rate = gatherRate(p, kind) * DT;
    let left = rf32(pRes, tile);
    const take = min<f32>(rate, left);
    wf32(pUCarry, u, rf32(pUCarry, u) + take);
    left -= take;
    wf32(pRes, tile, left);
    wu8(pUAnim, u, 2);
    wf32(pUAng, u, angleOf(<f32>(tile % W) + 0.5 - rf32(pUX, u), <f32>(tile / W) + 0.5 - rf32(pUY, u)));
    if (left <= 0) depleteTile(tile);
    if (rf32(pUCarry, u) >= cap) wu8(pUState, u, ST_RETURN);
  } else if (st == ST_RETURN) {
    const kind = ru8(pUCarryT, u);
    const d = dropKind(kind);
    if (nearDrop(u, d)) {
      deposit(u);
      const tk = ri32(pUTask, u);
      if (kind == 5) wu8(pUState, u, ST_GOFARM);
      else if (tk >= 0 && tk < 5) wu8(pUState, u, ST_GORES);
      else { wu8(pUState, u, ST_IDLE); wi32(pUTask, u, -1); }
      return;
    }
    const k = followField(u, dropSlot(p, d), speed);
    wu8(pUAnim, u, 1);
    if (k == -2) { wu8(pUState, u, ST_IDLE); ev(E_STUCK, <f32>u, <f32>p, <f32>(d + 10), 0, 0, 0, 0); }
  } else if (st == ST_GOFARM) {
    const b = ri32(pUTask, u);
    if (b < 0 || ru8(pBAlive, b) == 0 || rf32(pBProg, b) < 1) { wu8(pUState, u, ST_IDLE); return; }
    if (rf32(pUCarry, u) >= cap) { wu8(pUState, u, ST_RETURN); return; }
    const offset:f32=hexMap?.22:.6;
    const cx=bcx(b)+<f32>((u%3)-1)*offset,cy=bcy(b)+<f32>(((u/3)%3)-1)*offset;
    const dx = cx - rf32(pUX, u), dy = cy - rf32(pUY, u);
    if (metric2(dx,dy) < 0.2) {
      // lo que llevara de otro recurso se pierde (como al cambiar de tarea)
      if (ru8(pUCarryT, u) != 5) { wf32(pUCarry, u, 0); wu8(pUCarryT, u, 5); }
      wu8(pUState, u, ST_FARM); return;
    }
    steerTo(u, cx, cy, speed);
    wu8(pUAnim, u, 1);
    if (stuckCheck(u)) { wu8(pUState, u, ST_IDLE); ev(E_STUCK, <f32>u, <f32>p, 20, <f32>b, 0, 0, 0); }
  } else if (st == ST_FARM) {
    const b = ri32(pUTask, u);
    if (b < 0 || ru8(pBAlive, b) == 0) { wu8(pUState, u, rf32(pUCarry, u) > 0 ? ST_RETURN : ST_IDLE); return; }
    const rate = gatherRate(p, 5) * DT;
    let left = rf32(pBFood, b);
    const take = min<f32>(rate, left);
    wf32(pUCarry, u, rf32(pUCarry, u) + take);
    left -= take;
    wf32(pBFood, b, left);
    wu8(pUAnim, u, 2);
    if (left <= 0) {
      ev(E_FARM, <f32>b, <f32>p, <f32>u, 0, 0, 0, 0);
      destroyBuilding(b, -1);
      wu8(pUState, u, ST_RETURN);
      return;
    }
    if (rf32(pUCarry, u) >= cap) wu8(pUState, u, ST_RETURN);
  } else if (st == ST_GOBUILD) {
    let b = ri32(pUTask, u);
    if (b < 0 || ru8(pBAlive, b) == 0 || rf32(pBProg, b) >= 1) { wu8(pUState, u, ST_IDLE); return; }
    const d = distToBuilding(rf32(pUX, u), rf32(pUY, u), b);
    if (d < 1.2) { wu8(pUState, u, ST_BUILD); return; }
    // por el campo de obras (lleva a la casilla libre junto a la obra pendiente más cercana)
    const dedicated=preciseBuild&&ri32(pUField,u)>=0;
    const field=dedicated?ri32(pUField,u):buildSlot(p);
    const k = followField(u, field, speed);
    if (k == -1 && dedicated) {
      steerTo(u,bcx(b),bcy(b),speed);
    } else if (k == -1) {
      // junto a una obra: si no es la suya, ayuda en esa
      const nb = adjacentSite(u, p);
      if (nb >= 0) { wi32(pUTask, u, nb); wu8(pUState, u, ST_BUILD); return; }
      markBuildDirty(p);
    } else if (k == -2) {
      wu8(pUState, u, ST_IDLE); ev(E_STUCK, <f32>u, <f32>p, 30, <f32>b, 0, 0, 0); return;
    }
    wu8(pUAnim, u, 1);
    if (stuckCheck(u)) {
      const c = ri32(pUTimer, u) + 1;
      wi32(pUTimer, u, c);
      if (c > 4) { wi32(pUTimer, u, 0); wu8(pUState, u, ST_IDLE); ev(E_STUCK, <f32>u, <f32>p, 30, <f32>b, 0, 0, 0); }
    }
  } else if (st == ST_BUILD) {
    const b = ri32(pUTask, u);
    if (b < 0 || ru8(pBAlive, b) == 0) { wu8(pUState, u, ST_IDLE); return; }
    const bt = ru8(pBType, b);
    const total = bs(p, bt, B_BUILD) / max<f32>(rf32(pPGat, p * 8 + 6), 0.1);
    let prog = rf32(pBProg, b);
    if (prog >= 1) { wu8(pUState, u, ST_IDLE); return; }
    const inc = DT / max<f32>(total, 1);
    prog = min<f32>(1, prog + inc);
    wf32(pBProg, b, prog);
    wf32(pBHP, b, min<f32>(bs(p, bt, B_HP), rf32(pBHP, b) + bs(p, bt, B_HP) * inc));
    wu8(pUAnim, u, 3);
    if (prog >= 1) {
      wf32(pBFood, b, bs(p, bt, B_FOOD));
      ev(E_BDONE, <f32>b, <f32>p, <f32>bt, 0, 0, 0, 0);
      markDropDirty(p);
      markBuildDirty(p);
      wu8(pUState, u, ST_IDLE);
    }
  } else if (st == ST_FLEE) {
    // corre al centro urbano o castillo más cercano y se refugia
    let timer = ri32(pUTimer, u) - 1;
    wi32(pUTimer, u, timer);
    const home = nearestHome(u);
    if (home >= 0) {
      const d = distToBuilding(rf32(pUX, u), rf32(pUY, u), home);
      if (d < 0.9 && ri32(pBGarr, home) < <i32>bs(p, ru8(pBType, home), B_GARR)) {
        wu8(pUState, u, ST_GARRISON); wi32(pUTask, u, home); wi32(pUTimer, u, 200);
        wi32(pBGarr, home, ri32(pBGarr, home) + 1);
        return;
      }
      steerTo(u,bcx(home),bcy(home),speed*1.1);
    } else {
      followField(u, dropSlot(p, 0), speed);
    }
    wu8(pUAnim, u, 1);
    if (timer <= 0) resumeVillager(u);
  } else if (st == ST_GARRISON) {
    let timer = ri32(pUTimer, u) - 1;
    wi32(pUTimer, u, timer);
    if (timer <= 0) {
      const b = ri32(pUTask, u);
      if (b >= 0) wi32(pBGarr, b, max(0, ri32(pBGarr, b) - 1));
      resumeVillager(u);
    }
  }
}

// Obra pendiente del jugador pegada a la unidad (o bajo ella, si es una granja).
function adjacentSite(u: i32, p: i32): i32 {
  const tile=unitTile(u);if(tile<0)return -1;
  const x=tile%W,y=tile/W;
  for (let k = 0; k < 9; k++) {
    const dx=k%3-1,dy=k/3-1; if(hexMap&&hexDistance(dx,dy)>1)continue;
    const nx=x+dx,ny=y+dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const o = ri16(pOcc, ny * W + nx);
    if (o == 0) continue;
    const b = o - 1;
    if (ru8(pBOwn, b) == p && rf32(pBProg, b) < 1) return b;
  }
  return -1;
}

function resumeVillager(u: i32): void {
  const prev = load<u8>(pUPrev + <usize>u);
  const task = ri32(pUPrevTask, u);
  wu8(pUState, u, ST_IDLE);
  wi32(pUTask, u, -1);
  if ((prev == ST_GORES || prev == ST_GATHER) && task >= 0) { wi32(pUTask, u, task); wu8(pUState, u, ST_GORES); }
  else if ((prev == ST_GOFARM || prev == ST_FARM) && task >= 0) { wi32(pUTask, u, task); wu8(pUState, u, ST_GOFARM); }
  else if ((prev == ST_GOBUILD || prev == ST_BUILD) && task >= 0) { wi32(pUTask, u, task); wu8(pUState, u, ST_GOBUILD); }
  else if (prev == ST_RETURN) wu8(pUState, u, ST_RETURN);
  wu8(pUPrev, u, ST_IDLE);
}

function nearestHome(u: i32): i32 {
  const p = ru8(pUOwn, u);
  const x = rf32(pUX, u), y = rf32(pUY, u);
  let best = -1;
  let bd: f32 = 30 * 30;
  for (let b = 0; b < bhi; b++) {
    if (ru8(pBAlive, b) == 0 || ru8(pBOwn, b) != p || rf32(pBProg, b) < 1) continue;
    if ((bflags(b) & BF_HOME) == 0) continue;
    const dx=bcx(b)-x,dy=bcy(b)-y;
    const d = metric2(dx,dy);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

// ---------- militares ----------
function attackTarget(u: i32): void {
  const p = ru8(pUOwn, u), t = ru8(pUType, u);
  const tg = ri32(pUTgt, u);
  const speed = us(p, t, S_SPEED);
  const range = us(p, t, S_RANGE);
  const minr = us(p, t, S_MINR);
  const flags = <i32>us(p, t, S_FLAGS);
  const x = rf32(pUX, u), y = rf32(pUY, u);
  let tx: f32 = 0, ty: f32 = 0, dist: f32 = 0;
  let alive = false;
  if (tg > 0) {
    const v = tg - 1;
    if (ru8(pUOwn, v) != 255 && load<u8>(pUState + <usize>v) != ST_GARRISON && load<u8>(pUState + <usize>v) != ST_EMBARKED) {
      alive = true; tx = rf32(pUX, v); ty = rf32(pUY, v);
      const dx = tx - x, dy = ty - y;
      dist = Mathf.sqrt(metric2(dx,dy)) - 0.3;
    }
  } else if (tg < 0) {
    const b = -tg - 1;
    if (ru8(pBAlive, b) != 0) {
      alive = true;
      tx=bcx(b);ty=bcy(b);
      dist = distToBuilding(x, y, b);
    }
  }
  if (!alive) { endAttack(u); return; }
  // correa: los de guardia no persiguen lejos
  const prev = load<u8>(pUPrev + <usize>u);
  if (prev == ST_GUARD) {
    const gx = rf32(pUGX, u) - x, gy = rf32(pUGY, u) - y;
    if (metric2(gx,gy)>18*18) { wi32(pUIgnore, u, tg); endAttack(u); return; }
  }
  const reach: f32 = (flags & F_RANGED) != 0 ? range : max<f32>(range, 0.45);
  const cool = rf32(pUCool, u) - DT;
  wf32(pUCool, u, cool);
  if (dist <= reach && dist >= minr) {
    wu8(pUAnim, u, 4);
    wf32(pUAng,u,angleOf(tx-x+(hexMap?.5*(ty-y):0), (ty-y)*(hexMap?.866025404:1)));
    if (cool <= 0) {
      wf32(pUCool, u, us(p, t, S_RELOAD));
      fire(u, tg, tx, ty);
    }
    wi32(pUStuck, u, 0); wf32(pULastX, u, x); wf32(pULastY, u, y);
  } else if (dist < minr) {
    // demasiado cerca (mangonel): retroceder
    steerTo(u, x - (tx - x), y - (ty - y), speed);
    wu8(pUAnim, u, 1);
  } else {
    steerTo(u, tx, ty, speed);
    wu8(pUAnim, u, 1);
    if (stuckCheck(u)) { wi32(pUIgnore, u, tg); endAttack(u); }
  }
}

function endAttack(u: i32): void {
  wi32(pUTgt, u, 0);
  const prev = load<u8>(pUPrev + <usize>u);
  wu8(pUState, u, prev == ST_GUARD ? ST_GUARD : (prev == ST_AMOVE ? ST_AMOVE : ST_IDLE));
}

function fire(u: i32, tg: i32, tx: f32, ty: f32): void {
  const p = ru8(pUOwn, u), t = ru8(pUType, u);
  const flags = <i32>us(p, t, S_FLAGS);
  const x = rf32(pUX, u), y = rf32(pUY, u);
  const area = us(p, t, S_AREA);
  const ranged = (flags & F_RANGED) != 0;
  if (ranged) ev(E_SHOT, x, y, tx, ty, <f32>t, <f32>p, area);
  else ev(E_MELEE, x, y, tx, ty, <f32>t, <f32>p, 0);
  if (tg < 0) {
    const b = -tg - 1;
    const bt = ru8(pBType, b), bp = ru8(pBOwn, b);
    let d = damageVs(p, t, 0, bs(bp, bt, B_ARMM), bs(bp, bt, B_ARMP), true);
    if (rf32(pBProg, b) < 1) d *= 1.5;
    hurtBuilding(b,d*heightBonus(x,y,tx,ty),p);
    return;
  }
  const v = tg - 1;
  if (area > 0) {
    splash(p, t, tx, ty, area);
    return;
  }
  if (ranged && randf() > us(p, t, S_ACC)) {
    // fallo: la flecha cae cerca y puede dar a otro
    return;
  }
  const vp = ru8(pUOwn, v), vt = ru8(pUType, v);
  const dmg = damageVs(p, t, <i32>us(vp, vt, S_CLASS), us(vp, vt, S_ARMM), us(vp, vt, S_ARMP), false);
  const killedBefore = ru8(pUOwn, v);
  hurtUnit(v,dmg*heightBonus(x,y,tx,ty),p,x,y);
  if (ru8(pUOwn, v) == 255 && killedBefore != 255) wi32(pUKills, u, ri32(pUKills, u) + 1);
  // el atacado responde si es militar y está libre
  if (ru8(pUOwn, v) != 255) {
    const vst = load<u8>(pUState + <usize>v);
    const vflags = <i32>us(vp, vt, S_FLAGS);
    if ((vflags & (F_VILL | F_FISH | F_TRANSPORT | F_HEALER)) == 0 && (vst == ST_GUARD || vst == ST_AMOVE || vst == ST_IDLE)) {
      if ((vflags & F_BLDONLY) == 0) { wu8(pUPrev, v, vst); wi32(pUTgt, v, u + 1); wu8(pUState, v, ST_ATTACK); }
    }
  }
}

function splash(p: i32, t: i32, x: f32, y: f32, area: f32): void {
  ev(E_SPLASH, x, y, area, 0, 0, 0, 0);
  const r2 = area * area;
  const c0x = max(0, <i32>(x - area) / CELL), c1x = min(ncx - 1, <i32>(x + area) / CELL);
  const c0y = max(0, <i32>(y - area) / CELL), c1y = min(ncy - 1, <i32>(y + area) / CELL);
  for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
    let v = ri32(pCellHead, cy * ncx + cx);
    while (v >= 0) {
      const nextV = ri32(pCellNext, v);
      const vp = ru8(pUOwn, v);
      if (vp != 255 && enemies(p, vp)) {
        const dx = rf32(pUX, v) - x, dy = rf32(pUY, v) - y;
        const d2 = metric2(dx,dy);
        if (d2 <= r2) {
          const vt = ru8(pUType, v);
          let dmg = damageVs(p, t, <i32>us(vp, vt, S_CLASS), us(vp, vt, S_ARMM), us(vp, vt, S_ARMP), false);
          if (d2 > r2 * 0.25) dmg *= 0.5;
          hurtUnit(v, dmg, p, x, y);
        }
      }
      v = nextV;
    }
  }
}

// A support unit heals the most wounded ally within four tiles each second.
function healAlly(u: i32, p: i32): void {
  const x = rf32(pUX, u), y = rf32(pUY, u);
  let best: i32 = -1, missing: f32 = 0;
  const cx = <i32>x / CELL, cy = <i32>y / CELL;
  for (let yy = max<i32>(0, cy - 2); yy <= min<i32>(ncy - 1, cy + 2); yy++) {
    for (let xx = max<i32>(0, cx - 2); xx <= min<i32>(ncx - 1, cx + 2); xx++) {
      let v = ri32(pCellHead, yy * ncx + xx);
      while (v >= 0) {
        const owner = ru8(pUOwn, v);
        if (v != u && owner != 255 && !enemies(p, owner) && ru8(pUState, v) != ST_GARRISON) {
          const dx = rf32(pUX, v) - x, dy = rf32(pUY, v) - y;
          const hp = rf32(pUHP, v), gap = us(owner, ru8(pUType, v), S_HP) - hp;
          if (hp > 0 && metric2(dx,dy) <= 16 && gap > missing) { best = v; missing = gap; }
        }
        v = ri32(pCellNext, v);
      }
    }
  }
  if (best >= 0) wf32(pUHP, best, rf32(pUHP, best) + min<f32>(missing, 8));
}

function updateMilitary(u: i32): void {
  const p = ru8(pUOwn, u), t = ru8(pUType, u);
  const speed = us(p, t, S_SPEED);
  const st = load<u8>(pUState + <usize>u);
  const flags = <i32>us(p, t, S_FLAGS);
  const los = us(p, t, S_LOS);
  wu8(pUAnim, u, 0);
  // regeneración lenta fuera de combate (si la tienen)
  const regen = us(p, t, S_REGEN);
  if (regen > 0 && st != ST_ATTACK) wf32(pUHP, u, min<f32>(us(p, t, S_HP), rf32(pUHP, u) + regen * DT));
  if ((flags & F_HEALER) != 0) {
    if ((tickNo + u) % 10 == 0) healAlly(u, p);
    if (st == ST_ATTACK) { orderGuard(u, rf32(pUX, u), rf32(pUY, u)); return; }
  }
  if (st == ST_ATTACK) { attackTarget(u); return; }
  if ((flags & (F_FISH | F_TRANSPORT | F_HEALER)) == 0 && (st == ST_AMOVE || st == ST_GUARD || st == ST_IDLE)) {
    let seek = ri32(pUSeek, u) - 1;
    if (seek <= 0) {
      seek = 6;
      if (ri32(pUIgnore, u) != 0 && (tickNo & 63) == 0) wi32(pUIgnore, u, 0);
      const radius = st == ST_AMOVE ? los + 1 : los + 2;
      const tg = seekTarget(u, radius, st == ST_AMOVE || (flags & F_BLDONLY) != 0);
      if (tg != 0) {
        wu8(pUPrev, u, st); wi32(pUTgt, u, tg); wu8(pUState, u, ST_ATTACK);
        wi32(pUSeek, u, seek);
        attackTarget(u);
        return;
      }
    }
    wi32(pUSeek, u, seek);
  }
  if (st == ST_AMOVE || st == ST_MOVE) {
    const f = ri32(pUField, u);
    if (f < 0) { wu8(pUState, u, ST_IDLE); return; }
    const k = followField(u, f, speed);
    wu8(pUAnim, u, 1);
    if (k < 0) {
      // llegó (o no hay camino): guardia en el sitio
      wf32(pUGX, u, rf32(pUX, u)); wf32(pUGY, u, rf32(pUY, u));
      wu8(pUState, u, ST_GUARD);
    }
  } else if (st == ST_GUARD) {
    const gx = rf32(pUGX, u), gy = rf32(pUGY, u);
    const dx = gx - rf32(pUX, u), dy = gy - rf32(pUY, u);
    if (metric2(dx,dy) > 2.5) { steerTo(u, gx, gy, speed); wu8(pUAnim, u, 1); }
    else {
      separate(u);
      if (sepX * sepX + sepY * sepY > 0.01) moveStep(u, sepX, sepY, speed * 0.5);
    }
  }
}

// ---------- edificios que disparan ----------
function updateBuildings(): void {
  for (let b = 0; b < bhi; b++) {
    if (ru8(pBAlive, b) == 0 || rf32(pBProg, b) < 1) continue;
    const p = ru8(pBOwn, b), bt = ru8(pBType, b);
    const atk = bs(p, bt, B_ATK);
    if (atk <= 0) continue;
    let cool = rf32(pBCool, b) - DT;
    if (cool > 0) { wf32(pBCool, b, cool); continue; }
    const range = bs(p, bt, B_RANGE);
    const s = <f32>bsize(b);
    const cx=bcx(b),cy=bcy(b);
    const r=range+(hexMap?s*.29:s*.5);
    const r2 = r * r;
    let best = -1;
    let bd: f32 = 1e9;
    const c0x = max(0, <i32>(cx - r) / CELL), c1x = min(ncx - 1, <i32>(cx + r) / CELL);
    const c0y = max(0, <i32>(cy - r) / CELL), c1y = min(ncy - 1, <i32>(cy + r) / CELL);
    for (let yy = c0y; yy <= c1y; yy++) for (let xx = c0x; xx <= c1x; xx++) {
      let v = ri32(pCellHead, yy * ncx + xx);
      while (v >= 0) {
        const vp = ru8(pUOwn, v);
        if (vp != 255 && enemies(p, vp)) {
          const dx = rf32(pUX, v) - cx, dy = rf32(pUY, v) - cy;
          const d = metric2(dx,dy);
          if (d < bd && d <= r2) { bd = d; best = v; }
        }
        v = ri32(pCellNext, v);
      }
    }
    if (best < 0) { wf32(pBCool, b, 0); continue; }
    wf32(pBCool, b, bs(p, bt, B_RELOAD));
    const arrows = <i32>bs(p, bt, B_ARROWS) + min(ri32(pBGarr, b), 10);
    const vp = ru8(pUOwn, best), vt = ru8(pUType, best);
    const vx = rf32(pUX, best), vy = rf32(pUY, best);
    ev(E_SHOT, cx, cy, vx, vy, -1, <f32>p, <f32>arrows);
    let dmg = max<f32>(1, atk - us(vp, vt, S_ARMP)) + bs(p, bt, B_BONUSP);
    if ((<i32>us(vp, vt, S_CLASS) & C_SIEGE) != 0) dmg = max<f32>(1, dmg * 0.25);
    hurtUnit(best,dmg*<f32>arrows*heightBonus(cx,cy,vx,vy),p,cx,cy);
  }
}

// ---------- niebla del espectador ----------
function stamp(cx: i32, cy: i32, r: i32): void {
  const rr = min(r, 20);
  const s = ri32(pDiscStart, rr), e = ri32(pDiscStart, rr + 1);
  for (let k = s; k < e; k++) {
    const x = cx + <i32>load<i16>(pDisc + (<usize>k << 2)), y = cy + <i32>load<i16>(pDisc + (<usize>k << 2) + 2);
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const t = y * W + x;
    store<u8>(pVis + <usize>t, 2);
    const o = ri16(pOcc, t);
    if (o != 0) wu8(pBSeen, o - 1, 1);
  }
}

@inline function queueVision(tile:i32,radius:i32,tail:i32):i32{
  if(tile<0||tile>=N)return tail;
  const old=ru8(pFogStamp,tile),value=min(20,max(0,radius))+1;
  if(old>=value)return tail;
  if(old==0)wi32(pQ,tail++,tile);
  wu8(pFogStamp,tile,value);
  return tail;
}
function stampHexFog():void{
  memory.fill(pFogStamp,0,<usize>N);
  let tail=0;
  for(let u=0;u<uhi;u++){
    const p=ru8(pUOwn,u);
    if(p==255||((viewMask>>p)&1)==0||ru8(pUState,u)==ST_GARRISON||ru8(pUState,u)==ST_EMBARKED)continue;
    tail=queueVision(unitTile(u),<i32>us(p,ru8(pUType,u),S_LOS),tail);
  }
  for(let b=0;b<bhi;b++){
    if(ru8(pBAlive,b)==0)continue;
    const p=ru8(pBOwn,b);
    if(((viewMask>>p)&1)==0)continue;
    tail=queueVision(tileAt(bcx(b),bcy(b)),<i32>bs(p,ru8(pBType,b),B_LOS)+1,tail);
  }
  for(let k=0;k<tail;k++){
    const t=ri32(pQ,k);stamp(t%W,t/W,ru8(pFogStamp,t)-1);
  }
}
export function updateFog(): void {
  if (viewMask == 0) return;
  for (let t = 0; t < N; t++) if (load<u8>(pVis + <usize>t) == 2) store<u8>(pVis + <usize>t, 1);
  if(hexMap){stampHexFog();return;}
  for (let u = 0; u < uhi; u++) {
    const p = ru8(pUOwn, u);
    if (p == 255 || ((viewMask >> p) & 1) == 0) continue;
    if (load<u8>(pUState + <usize>u) == ST_GARRISON || load<u8>(pUState + <usize>u) == ST_EMBARKED) continue;
    const tile=unitTile(u);if(tile>=0)stamp(tile%W,tile/W,<i32>us(p,ru8(pUType,u),S_LOS));
  }
  for (let b = 0; b < bhi; b++) {
    if (ru8(pBAlive, b) == 0) continue;
    const p = ru8(pBOwn, b);
    if (((viewMask >> p) & 1) == 0) continue;
    const s = bsize(b);
    const tile=tileAt(bcx(b),bcy(b));if(tile>=0)stamp(tile%W,tile/W,<i32>bs(p,ru8(pBType,b),B_LOS)+(hexMap?1:s/2));
  }
}
export function revealAll(): void {
  for (let t = 0; t < N; t++) store<u8>(pVis + <usize>t, 2);
  for (let b = 0; b < bhi; b++) if (ru8(pBAlive, b) != 0) wu8(pBSeen, b, 1);
}

// ---------- paso ----------
export function tick(): void {
  nev = 0;
  tickNo++;
  updateFields();
  rebuildGrid();
  for (let u = 0; u < uhi; u++) {
    const p = ru8(pUOwn, u);
    if (p == 255) continue;
    if (ru8(pUState, u) == ST_EMBARKED) {
      const ship = ri32(pUTask, u);
      if (ship >= 0 && ship < uhi && ru8(pUOwn, ship) == p) { wf32(pUX, u, rf32(pUX, ship)); wf32(pUY, u, rf32(pUY, ship)); }
      continue;
    }
    const flags = <i32>us(p, ru8(pUType, u), S_FLAGS);
    if (flags & F_VILL) {
      // un aldeano con orden militar (ataque) se comporta como soldado
      const st = load<u8>(pUState + <usize>u);
      if (st >= ST_AMOVE) updateMilitary(u); else updateVillager(u);
    } else if ((flags & F_FISH) != 0) updateFishing(u);
    else updateMilitary(u);
  }
  updateBuildings();
  if (tickNo % fogInterval == 0) updateFog();
}

// Huella de la partida para detectar desincronizaciones en línea.
export function hash(): u32 {
  let h: u32 = 2166136261;
  for (let u = 0; u < uhi; u++) {
    if (ru8(pUOwn, u) == 255) continue;
    h = (h ^ <u32>u) * 16777619;
    h = (h ^ load<u32>(pUX + (<usize>u << 2))) * 16777619;
    h = (h ^ load<u32>(pUY + (<usize>u << 2))) * 16777619;
    h = (h ^ load<u32>(pUHP + (<usize>u << 2))) * 16777619;
  }
  for (let b = 0; b < bhi; b++) {
    if (ru8(pBAlive, b) == 0) continue;
    h = (h ^ load<u32>(pBHP + (<usize>b << 2))) * 16777619;
  }
  for (let i = 0; i < NP * 4; i++) {
    const v = load<u64>(pPRes + (<usize>i << 3));
    h = (h ^ <u32>v) * 16777619;
    h = (h ^ <u32>(v >> 32)) * 16777619;
  }
  return h;
}

export function rngState(): u32 { return rng; }
