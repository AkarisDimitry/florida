// Atlas original. Cada celda tiene 64 × 64 píxeles y se dibuja con bordes sin suavizar.
import { ITEMS, TYPES } from "./turno-reglas.js";
import { FLOOR_LIMIT } from "./turno-ciudad.js";
import { FLOOR_THEMES } from "./turno-interiores.js";

export const TILE = 64;
export const TILES_X = 16;
export const TILES_Y = 16;
export const FRAMES = 6;
const props = TYPES.length * FRAMES;
export const SPRITES = {
  ally: props, palm: props + 4, med: props + 6, ammo: props + 7, upgrade: props + 8, parts: props + 9, xp: props + 10,
  water: props + 11, core: props + 12, weapon: props + 13, bench: props + 14, exit: props + 15,
  exitReady: props + 16, burst: props + 17, roar: props + 18, sign: props + 19, component: props + 27,
  container: props + 28, openContainer: props + 29, alarm: props + 30,
  floorLabel: props + 32, floorNumber: props + 52,
};
export const floorLabels = Object.keys(FLOOR_THEMES);

const SHADOW = "#15182b";
const PALETTES = [
  { skin: "#a0bb81", light: "#cbdb94", shade: "#587f69", hair: "#33484b", coat: "#4bafb4", seam: "#285f75", accent: "#f5a6bd", pants: "#425c69" },
  { skin: "#dbbd85", light: "#f0dc9e", shade: "#a07058", hair: "#5a4046", coat: "#896987", seam: "#4d415d", accent: "#f8d85f", pants: "#526278" },
  { skin: "#bc9c79", light: "#d5bd90", shade: "#765350", hair: "#473e6c", coat: "#a65f53", seam: "#653953", accent: "#ffc86b", pants: "#53405b" },
  { skin: "#a7a4b1", light: "#cbc4c5", shade: "#686584", hair: "#363d5e", coat: "#616f90", seam: "#363e66", accent: "#f89273", pants: "#42486e" },
  { skin: "#9a7c99", light: "#bf9fb7", shade: "#614974", hair: "#32284e", coat: "#7e4864", seam: "#492c52", accent: "#ff526d", pants: "#4d3e67" },
];

function painter(ctx) {
  return {
    box(color, x, y, w, h) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    },
    shape(color, vertices) {
      ctx.fillStyle = color;
      ctx.beginPath();
      vertices.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fill();
    },
  };
}

function zombie(paint, type, frame) {
  const { box, shape } = paint;
  const color = PALETTES[type];
  const attack = frame === 4;
  const fall = frame === 5;
  const step = [0, 3, 0, -3, 0, 2][frame];
  const neckY = fall ? 8 : attack ? -2 : Math.abs(step) > 0 ? -1 : 0;
  const broad = type >= 3 ? 4 : 0;
  const head = type === 4 ? 3 : 0;
  const arms = attack ? -7 : 0;
  const feet = fall ? -5 : 0;
  box("#1a2137", 14, 61, 36, 2);
  // Botas, pantalones y chaqueta con contornos escalonados.
  box(SHADOW, 17 + step, 39, 13, 20 + feet);
  box(SHADOW, 35 - step, 39, 13, 20 + feet);
  box(color.pants, 19 + step, 41, 9, 14 + feet);
  box(color.pants, 37 - step, 41, 9, 14 + feet);
  box(color.seam, 20 + step, 51 + feet, 8, 4);
  box(color.accent, 21 + step, 56 + feet, 6, 1);
  box(SHADOW, 15 + step, 56 + feet, 15, 5);
  box(SHADOW, 34 - step, 56 + feet, 16, 5);
  box("#465069", 36 - step, 58 + feet, 11, 2);
  shape(SHADOW, [[14-broad,22], [49+broad,22], [54+broad,29], [48,43], [43,48], [19,48], [13,42], [10-broad,29]]);
  shape(color.coat, [[16-broad,24], [47+broad,24], [50,31], [45,43], [20,45], [15,38]]);
  box(color.seam, 27, 24, 11, 20);
  box(color.accent, 29, 29, 3, 13);
  box(color.seam, 19, 42, 26, 4);
  box("#9094a1", 27, 42, 9, 2);
  const left = 8 - broad + step;
  const right = 48 + broad - step;
  for (const [x, y] of [[left, 27 + arms - step], [right, 26 + arms + step]]) {
    box(SHADOW, x - 2, y, 11, 19);
    box(color.coat, x, y + 2, 7, 10);
    box(color.shade, x + 1, y + 11, 7, 7);
    box(color.skin, x + 2, y + 12, 5, 4);
    box(color.light, x + 2, y + 12, 2, 2);
  }
  if (type >= 3) {
    box("#343650", 12 - broad, 24, 14, 12);
    box("#343650", 40, 24, 14, 12);
    box(color.accent, 14 - broad, 25, 11, 3);
    box(color.accent, 42, 25, 10, 3);
    box("#7c839b", 22, 32, 21, 3);
  } else {
    box(color.accent, 20, 32, 3, 2);
    box(color.accent, 40, 36, 3, 2);
    box(color.accent, 22, 37, 5, 2);
    box(color.light, 42, 30, 4, 1);
  }
  // Cabeza, ojos de la categoría y expresiones para la animación de ataque.
  const y = neckY;
  shape(SHADOW, [[18-head,7+y], [23,3+y], [41,3+y], [47+head,9+y], [46+head,22+y], [40,28+y], [23,28+y], [17-head,21+y]]);
  shape(color.shade, [[19-head,8+y], [24,5+y], [42,6+y], [45+head,11+y], [44,24+y], [38,27+y], [24,26+y], [19,22+y]]);
  box(color.skin, 21 - head, 9 + y, 21 + head, 12);
  box(color.light, 22, 11 + y, 10, 3);
  box(color.skin, 24, 21 + y, 16, 4);
  box(color.hair, 21 - head, 6 + y, 22 + head, 6);
  box(color.hair, 18 - head, 11 + y, 4, 7);
  box(color.skin, 16 - head, 16 + y, 4, 5);
  box(color.light, 43, 14 + y, 3, 3);
  box(SHADOW, 22, 14 + y, 8, 5);
  box(SHADOW, 34, 14 + y, 9, 5);
  box(TYPES[type].color, 23, 15 + y, 6, 3);
  box(TYPES[type].color, 35, 15 + y, 6, 3);
  box("#ffffe1", 23, 15 + y, 2, 1);
  box("#ffffe1", 36, 15 + y, 1, 1);
  box(color.light, 30, 18 + y, 4, 3);
  box(SHADOW, 26, 22 + y, 13, attack ? 5 : 3);
  box("#e2d6ad", 28, 22 + y, 3, 2);
  box("#e2d6ad", 34, 22 + y, 2, 2);
  if (type === 1) {
    box(color.accent, 19, 7 + y, 26, 4);
    box("#fdf0b8", 20, 7 + y, 9, 1);
  }
  if (type === 2) {
    box(color.hair, 18, 5 + y, 28, 5);
    box(color.coat, 18, 12 + y, 4, 9);
    box(color.coat, 43, 11 + y, 4, 10);
  }
  if (type === 4) {
    shape(color.accent, [[19,4+y], [16,0+y], [23,2+y], [27,6+y]]);
    shape(color.accent, [[38,6+y], [43,1+y], [50,0+y], [46,7+y]]);
    box(color.light, 29, 36, 9, 4);
    box(TYPES[type].color, 31, 37, 7, 2);
  }
}

function crawler({ box, shape }, frame) {
  const step = [0, 4, 0, -4, 6, 0][frame];
  const y = frame === 5 ? 10 : 0;
  const limbs = [[6 + step, 34], [42 - step, 36]];
  for (const [x, z] of limbs) {
    box(SHADOW, x, z + y, 16, 22 - y);
    box("#35576a", x + 3, z + 3 + y, 10, 11);
    box("#a6cf98", x + 1, 54, 14, 7);
    box("#d7ef9d", x + 1, 59, 3, 3);
  }
  shape(SHADOW, [[13,35+y], [25,12+y], [42,10+y], [55,29+y], [48,50+y], [18,54+y]]);
  box("#538383", 20, 29+y, 25, 21);
  box("#96b798", 22, 17+y, 22, 25);
  box("#c8dfa6", 22, 19+y, 12, 6);
  box("#405a51", 22, 27+y, 23, 9);
  box("#edffab", 25, 28+y, 5, 4);
  box("#edffab", 37, 28+y, 5, 4);
  box("#283844", 26, 38+y, 14, 5);
  box("#f4ceac", 30, 38+y, 7, 2);
}

function jumper({ box, shape }, frame) {
  const tucked = frame === 4 ? 9 : frame === 5 ? -8 : frame % 2 ? 3 : 0;
  const head = frame === 5 ? 12 : (frame === 4 ? -4 : 0);
  shape(SHADOW, [[13,25+head], [24,13+head], [43,13+head], [54,25+head], [46,51+head], [17,52+head]]);
  shape("#86538c", [[17,27+head], [25,18+head], [43,17+head], [49,28+head], [43,45+head], [22,47+head]]);
  for (const a of [16, 39]) {
    box(SHADOW, a, 40 - tucked, 13, 20 + tucked);
    box("#586591", a + 2, 44 - tucked, 8, 12);
    box("#f4aff9", a + 3, 46 - tucked, 6, 3);
    box(SHADOW, a - 2, 57, 16, 5);
  }
  box("#c08bbb", 23, 8 + head, 21, 23);
  box("#39334d", 20, 6 + head, 27, 8);
  box("#754f79", 22, 19 + head, 24, 5);
  box("#ffd1f7", 24, 19 + head, 6, 3);
  box("#ffd1f7", 37, 19 + head, 6, 3);
  box("#39334d", 28, 27 + head, 11, 5);
  for (const x of [9, 49]) {
    box(SHADOW, x, 26 - tucked, 8, 21);
    box("#935b98", x + 2, 28 - tucked, 5, 11);
    box("#d69ec5", x + 1, 40 - tucked, 7, 6);
  }
}

function hound({ box, shape }, frame) {
  const stride = [0, 5, 0, -5, 7, 0][frame];
  const down = frame === 5 ? 12 : 0;
  for (const [x, y] of [[17+stride,34], [38-stride,36], [24-stride,41], [46+stride,38]]) {
    box("#241b2d", x, y + down, 7, 17 - down);
    box("#93655f", x + 2, y + down + 4, 4, 9 - down * .5);
    box("#2c2333", x + 1, y + 16, 9, 5);
  }
  shape(SHADOW, [[5,23+down], [18,30+down], [23,20+down], [45,19+down], [55,25+down],
    [59,40+down], [44,47+down], [21,46+down], [13,40+down]]);
  shape("#956962", [[18,32+down], [23,23+down], [41,22+down], [45,41+down], [24,42+down]]);
  box("#bf8c76", 22, 23 + down, 17, 5);
  shape("#573d49", [[40,27+down], [42,8+down], [51,16+down], [55,11+down], [56,27+down]]);
  box("#c1927c", 42, 24 + down, 14, 17);
  box("#794d4b", 51, 32 + down, 12, 9);
  box("#332733", 51, 40 + down, 12, frame === 4 ? 9 : 4);
  box("#f4e2a7", 53, 40 + down, 3, 3);
  box("#ffc27a", 49, 29 + down, 5, 4);
}

function bat({ box, shape }, frame) {
  const tip = [19, 6, 13, 29, 9, 42][frame];
  const wing = [[31,21], [21,19], [10,tip], [0,tip+3], [4,tip+13], [8,tip+10],
    [14,40], [20,32], [26,43], [32,42]];
  for (const side of [-1, 1]) {
    const reflect = (points) => points.map(([x, y]) => [side < 0 ? x : 64 - x, y]);
    shape(SHADOW, reflect(wing));
    shape("#5267a1", reflect([[29,24], [19,22], [6,tip+3], [14,35], [20,29], [26,37]]));
    shape("#8d95c6", reflect([[28,25], [14,tip+9], [19,26], [24,30]]));
  }
  shape(SHADOW, [[24,19], [23,9], [30,17], [36,17], [41,9], [42,31], [37,47], [28,47], [22,31]]);
  box("#7f8cae", 25, 22, 15, 17);
  box("#bdedff", 26, 25, 4, 3);
  box("#bdedff", 35, 25, 4, 3);
  box(SHADOW, 28, 33, 10, 6);
  box("#dbf4ff", 28, 32, 3, 4);
  box("#dbf4ff", 35, 32, 3, 4);
}

function gator({ box, shape }, frame) {
  const step = frame % 2 ? 4 : -1;
  for (const [x, y] of [[18+step,42], [37-step,39], [28-step,46], [44+step,44]]) {
    box(SHADOW, x, y, 8, 12);
    box("#808660", x + 1, y + 2, 6, 7);
    box("#ad9b6a", x, y + 10, 11, 3);
  }
  shape(SHADOW, [[0,27], [15,35], [22,23], [29,20], [46,24], [50,31], [62,37], [63,49], [41,51], [23,48], [10,43]]);
  shape("#5d7959", [[4,31], [16,37], [25,26], [40,25], [47,32], [53,36], [59,39], [58,46], [24,46], [10,41]]);
  for (let x = 18; x < 46; x += 7) box("#a1a66d", x, 25 + Math.abs(30 - x) / 5, 5, 5);
  box("#885e50", 47, 35, 10, 4);
  box("#ffe99e", 48, 34, 5, 3);
  box("#3b342d", 49, 34, 2, 3);
  box("#273037", 46, 44, 15, frame === 4 ? 8 : 4);
  for (const x of [47, 53, 59]) box("#e2d7aa", x, 43, 2, 4);
}

function watchman({ box, shape }, frame) {
  const down = frame === 5 ? 10 : frame % 2 ? -2 : 0;
  for (const x of [18, 37]) {
    box(SHADOW, x, 38, 11, 25);
    box("#677280", x + 2, 42, 6, 17);
  }
  shape(SHADOW, [[13,25+down], [25,17+down], [46,20+down], [54,37+down], [42,51+down], [16,48+down]]);
  shape("#998657", [[17,27+down], [29,21+down], [47,26+down], [42,44+down], [22,44+down]]);
  for (const x of [19, 42]) box("#eed37a", x, 26+down, 3, 15);
  box(SHADOW, 20, 5+down, 27, 23);
  box("#997d70", 24, 9+down, 20, 17);
  box("#fff7b2", 24, 15+down, 19, 3);
  box("#31283a", 29, 22+down, 10, frame === 4 ? 8 : 4);
  box("#f6b96a", 12, 33+down, 7, 5);
}

function veil({ box, shape }, frame) {
  const bob = [0,-2,0,1,-4,11][frame];
  shape(SHADOW, [[30,2+bob], [44,8+bob], [51,30+bob], [57,53], [48,59], [34,55], [22,63], [9,55], [17,31+bob], [20,12+bob]]);
  shape("#65517f", [[28,8+bob], [41,11+bob], [46,30+bob], [52,51], [41,56], [32,52], [19,58], [13,53], [21,26+bob]]);
  shape("#a489c3", [[25,16+bob], [36,12+bob], [42,19+bob], [38,30+bob], [27,31+bob], [22,24+bob]]);
  box("#f5d7ff", 25, 21+bob, 5, 3);
  box("#f5d7ff", 35, 21+bob, 5, 3);
  for (const x of [17, 45]) box("#d8a9ff", x, 33+bob, 4, frame === 4 ? 18 : 13);
  box("#8f7aa7", 24, 42, 16, 4);
}

function rammer({ box, shape }, frame) {
  const step = [0, 4, 0, -4, 1, 0][frame];
  const y = frame === 5 ? 9 : frame === 4 ? 4 : -Math.abs(step) / 2;
  for (const x of [16 + step, 35 - step]) {
    box(SHADOW, x, 38, 15, 24);
    box("#645c68", x + 2, 40, 11, 14);
    box("#bba08d", x + 1, 57, 13, 3);
  }
  shape(SHADOW, [[5,25+y], [13,15+y], [51,15+y], [59,24+y], [54,44+y], [43,51+y], [20,50+y], [9,43+y]]);
  shape("#a96747", [[13,24+y], [27,18+y], [46,19+y], [53,27+y], [48,42+y], [31,46+y], [15,40+y]]);
  box("#efb477", 20, 24 + y, 24, 4);
  box("#733f3c", 22, 38 + y, 20, 5);
  for (const x of [4, 47]) {
    box(SHADOW, x, 24 + y, 13, 19);
    box("#c28a66", x + 2, 27 + y, 9, 11);
    box("#f4c386", x + 2, 28 + y, 7, 2);
  }
  box(SHADOW, 21, 4 + y, 24, 25);
  box("#b49379", 24, 9 + y, 18, 16);
  box("#554352", 23, 7 + y, 20, 6);
  box("#ffcf85", 25, 15 + y, 15, 3);
  box("#783d47", 28, 22 + y, 11, 4);
}

function shade({ box, shape }, frame) {
  const sway = [0, 3, 1, -3, 5, 0][frame];
  const y = frame === 5 ? 11 : frame === 4 ? -2 : 0;
  for (const x of [21 + sway, 40 - sway]) {
    box(SHADOW, x, 36, 8, 26);
    box("#424b62", x + 2, 39, 4, 15);
    box("#708898", x, 58, 9, 2);
  }
  shape(SHADOW, [[27,2+y], [43,8+y], [47,20+y], [59,30+y], [52,49+y], [42,38+y], [32,52+y], [10,47+y], [18,30+y], [17,17+y]]);
  shape("#38566a", [[27,7+y], [40,10+y], [47,24+y], [54,31+y], [43,35+y], [31,47+y], [15,43+y], [23,26+y], [23,13+y]]);
  shape("#183040", [[26,16+y], [33,12+y], [41,17+y], [40,25+y], [28,26+y]]);
  box("#a2f8e1", 28, 18 + y, 4, 2);
  box("#a2f8e1", 36, 18 + y, 4, 2);
  box("#639aa2", 35, 27 + y, 3, 14);
  box("#7bbcb5", 14, 37 + y - sway, 6, 3);
  box("#7bbcb5", 49, 40 + y + sway, 6, 3);
}

function spark({ box, shape }, frame) {
  const lift = frame === 4 ? -6 : frame === 5 ? 8 : frame % 2 ? 2 : 0;
  for (const x of [18 + lift, 36 - lift]) {
    box(SHADOW, x, 39, 10, 23);
    box("#735879", x + 2, 41, 6, 14);
    box("#efd4b6", x, 58, 11, 2);
  }
  shape(SHADOW, [[14,23+lift], [26,16+lift], [43,18+lift], [51,25+lift], [56,41+lift], [39,48+lift], [21,46+lift], [7,38+lift]]);
  shape("#96537f", [[17,25+lift], [25,19+lift], [42,22+lift], [47,27+lift], [41,43+lift], [23,42+lift]]);
  box("#f6a4e9", 29, 24 + lift, 7, 16);
  box("#fff0cb", 31, 29 + lift, 3, 7);
  box(SHADOW, 23, 3 + lift, 24, 19);
  box("#b996ad", 26, 5 + lift, 17, 15);
  box("#fff1be", 26, 11 + lift, 17, 3);
  for (const x of [8, 49]) {
    box("#b996ad", x, 33 + lift, 7, 7);
    if (frame === 4) shape("#ffd3fc", [[x,17], [x+9,14], [x+5,23], [x+13,22], [x+4,34], [x+6,26], [x,26]]);
  }
}

function mosquito({ box, shape }, frame) {
  const tip = [11, 4, 21, 27, 14, 33][frame];
  for (const side of [1, -1]) {
    const points = (points) => points.map(([x, y]) => [32 + side * x, y]);
    shape(SHADOW, points([[3,34], [13,tip], [27,tip+2], [30,tip+9], [21,tip+16], [8,41]]));
    shape("#91bdae", points([[6,32], [15,tip+2], [26,tip+4], [27,tip+9], [19,tip+12], [8,37]]));
    shape("#d7f4ce", points([[12,tip+11], [17,tip+3], [23,tip+5], [20,tip+10]]));
    shape("#51676e", points([[3,37], [15,42], [19,53], [17,57], [12,46], [4,43]]));
  }
  shape(SHADOW, [[30,21], [36,23], [40,40], [34,50], [30,61], [26,46], [25,29]]);
  box("#618775", 27, 28, 11, 16);
  box("#badaab", 28, 30, 10, 3);
  box("#f8e9a2", 28, 26, 3, 4);
  box("#f8e9a2", 35, 26, 3, 4);
  box("#e9c589", 31, 43, 2, frame === 4 ? 16 : 9);
}

function furious({ box, shape }, frame) {
  const stride = [0, 4, 0, -4, 5, 0][frame];
  const bend = frame === 5 ? 9 : frame === 4 ? -3 : Math.abs(stride) / 2;
  for (const x of [14 + stride, 37 - stride]) {
    box(SHADOW, x, 39, 12, 23);
    box("#593945", x + 2, 41, 8, 16);
    box("#c1795e", x, 58, 12, 3);
  }
  shape(SHADOW, [[10,26+bend],[23,16+bend],[42,17+bend],[54,27+bend],[61,43],[39,50],[19,48],[3,40]]);
  shape("#ad4d56", [[14,27+bend],[30,20+bend],[47,24+bend],[51,36],[41,46],[22,46],[13,37]]);
  for (const x of [6, 47]) {
    box("#a46854", x, 26 + bend, 10, 17);
    box("#f2a077", x + 1, 36 + bend, 8, 5);
  }
  box("#47344b", 19, 5 + bend, 27, 22);
  box("#d58666", 23, 7 + bend, 20, 16);
  box("#ffd08f", 24, 13 + bend, 17, 4);
  box("#6d3647", 29, 20 + bend, 11, 4);
}

function nest({ box, shape }, frame) {
  const tilt = [0, -2, 2, -3, -4, 7][frame];
  for (const x of [13 - tilt, 39 + tilt]) {
    box(SHADOW, x, 41, 13, 21);
    box("#715067", x + 2, 45, 9, 13);
  }
  shape(SHADOW, [[6,28],[14,14+tilt],[31,9+tilt],[48,15+tilt],[60,29],[56,48],[35,55],[13,50]]);
  shape("#a9659d", [[9,30],[17,19+tilt],[34,13+tilt],[47,20+tilt],[55,31],[49,45],[33,49],[16,43]]);
  for (const [x, y] of [[16,27],[23,39],[31,25],[41,36],[45,21]]) {
    box("#683e69", x - 2, y - 2 + tilt, 11, 10);
    box("#dda4c9", x, y + tilt, 7, 6);
    box("#ffd0de", x, y + tilt, 3, 3);
  }
  box("#533750", 24, 7 + tilt, 17, 13);
  box("#ffdbad", 27, 11 + tilt, 4, 3);
  box("#ffdbad", 34, 11 + tilt, 4, 3);
}

function guardian({ box, shape }, frame) {
  const wobble = [0, 3, 0, -3, 0, 6][frame];
  for (const x of [15 + wobble, 37 - wobble]) {
    box(SHADOW, x, 40, 14, 22);
    box("#546175", x + 2, 43, 9, 16);
  }
  shape(SHADOW, [[8,24],[16,17],[49,17],[57,24],[51,46],[44,50],[18,50],[11,43]]);
  shape("#456f99", [[11,25],[22,20],[43,20],[54,25],[47,43],[24,48],[15,39]]);
  box("#aaceef", 12, 24, 12, 4);
  box("#aaceef", 43, 24, 11, 4);
  box("#40506f", 20, 5 + wobble, 27, 22);
  box("#9dd4ff", 23, 10 + wobble, 21, 4);
  box("#202a4c", 25, 16 + wobble, 17, 7);
  shape("#203b60", [[22,25],[43,25],[47,33],[43,46],[34,54],[24,48],[18,34]]);
  shape("#7dbde4", [[25,29],[39,29],[43,33],[39,44],[34,48],[27,43],[23,34]]);
  box("#e3faff", 31, 32, 5, frame === 4 ? 11 : 7);
}

function ally({ box }, frame) {
  const step = [0, 3, 0, -3][frame];
  box(SHADOW, 18, 8, 29, 45);
  box("#244961", 20 + step, 42, 11, 18);
  box("#244961", 35 - step, 42, 11, 18);
  box("#132d45", 16 + step, 59, 15, 4);
  box("#132d45", 34 - step, 59, 15, 4);
  box("#4f7d93", 17, 24, 31, 22);
  box("#83afb8", 20, 26, 24, 14);
  box("#3e637d", 13, 27 - step, 7, 15);
  box("#3e637d", 44, 27 + step, 7, 15);
  box("#86b8bf", 22, 6, 21, 17);
  box("#193b56", 21, 12, 24, 8);
  box("#b9fafa", 25, 14, 15, 3);
  box("#d3fbf2", 29, 29, 6, 9);
}

function palm({ shape, box }, variant) {
  shape("#785f50", [[30,61], [39,61], [34,35], [32,14], [28,16], [29,40]]);
  shape("#b59066", [[33,58], [36,58], [31,15], [29,16]]);
  for (let y = 26; y < 59; y += 6) box("#514c47", 30 + Math.floor(y / 31), y, 4, 1);
  const dark = variant ? "#36634f" : "#2d6b60";
  const light = variant ? "#79a578" : "#54b483";
  shape(dark, [[31,17], [16,10], [1,32], [10,28], [18,21], [25,22]]);
  shape(light, [[30,17], [17,3], [2,10], [14,10], [24,19]]);
  shape(light, [[30,17], [38,4], [62,9], [53,12], [41,13], [37,19]]);
  shape(dark, [[31,16], [47,13], [62,31], [51,27], [44,22], [35,23]]);
  shape(light, [[30,17], [31,0], [42,1], [38,8], [34,19]]);
}

function icon(paint, key) {
  const { box, shape } = paint;
  const color = ITEMS[key].color;
  box("#101828", 15, 30, 34, 26);
  box(color, 17, 32, 30, 19);
  box("#293545", 21, 35, 22, 13);
  const signs = {
    med: () => { box(color, 28, 34, 8, 15); box(color, 24, 38, 16, 7); },
    ammo: () => { for (const x of [24, 31, 38]) box(color, x, 36, 4, 10); },
    upgrade: () => shape(color, [[32,34], [40,41], [32,49], [25,41]]),
    parts: () => { box(color, 25, 41, 7, 5); box(color, 32, 36, 8, 5); },
    xp: () => { box(color, 29, 33, 5, 16); box(color, 24, 38, 15, 5); },
    water: () => shape(color, [[32,33], [39,43], [34,48], [28,48], [26,42]]),
    core: () => { box(color, 28, 34, 9, 14); box("#fff", 30, 36, 3, 8); },
    weapon: () => { box(color, 23, 38, 20, 4); box(color, 25, 42, 8, 5); },
    bench: () => { box(color, 22, 38, 20, 3); box(color, 22, 40, 3, 8); box(color, 40, 40, 3, 8); },
    component: () => { box(color, 25, 36, 7, 8); box(color, 35, 38, 6, 8); box("#f0fff2", 28, 36, 2, 2); },
    container: () => { box(color, 22, 38, 20, 3); box(color, 30, 38, 4, 9); box("#fff2b9", 31, 41, 2, 4); },
  };
  signs[key]();
  box(color, 16, 53, 32, 2);
}

function evac({ box, shape }, ready) {
  const color = ready ? "#79f5b9" : "#f7cb71";
  box("#152b42", 8, 18, 47, 35);
  shape("#25495b", [[9,20], [20,9], [46,9], [54,20], [54,38], [9,38]]);
  box(color, 15, 20, 35, 15);
  box("#213e51", 19, 23, 27, 9);
  box(color, 11, 42, 9, 5);
  box(color, 43, 42, 9, 5);
  box(SHADOW, 11, 49, 12, 9);
  box(SHADOW, 42, 49, 12, 9);
  for (const x of [9, 30, 51]) box(color, x, 9, 5, 4);
}

export function makeAtlas() {
  const canvas = Object.assign(document.createElement("canvas"), { width: TILES_X * TILE, height: TILES_Y * TILE });
  const ctx = canvas.getContext("2d");
  const paint = painter(ctx);
  const tile = (i, draw) => {
    ctx.save();
    ctx.translate((i % TILES_X) * TILE, Math.floor(i / TILES_X) * TILE);
    ctx.beginPath();
    ctx.rect(0, 0, TILE, TILE);
    ctx.clip();
    draw();
    ctx.restore();
  };
  const creatures = [crawler, jumper, hound, bat, gator, watchman, veil, rammer, shade, spark, mosquito, furious, nest, guardian];
  TYPES.forEach((_, type) => {
    for (let frame = 0; frame < FRAMES; frame++) tile(type * FRAMES + frame, () => {
      const creature = creatures[type - PALETTES.length];
      if (creature) creature(paint, frame);
      else zombie(paint, type, frame);
    });
  });
  for (let i = 0; i < 4; i++) tile(SPRITES.ally + i, () => ally(paint, i));
  for (let i = 0; i < 2; i++) tile(SPRITES.palm + i, () => palm(paint, i));
  for (const key of Object.keys(ITEMS)) tile(SPRITES[key], () => icon(paint, key));
  tile(SPRITES.openContainer, () => {
    paint.box("#1f2635", 14, 20, 36, 36);
    paint.box("#a78a75", 17, 23, 30, 15);
    paint.box("#493947", 19, 26, 26, 10);
    paint.box("#b39983", 17, 42, 30, 11);
    paint.box("#e0c0a1", 29, 42, 7, 4);
  });
  tile(SPRITES.alarm, () => {
    paint.box("#342334", 16, 14, 32, 41);
    paint.box("#f28085", 19, 17, 26, 35);
    paint.box("#56273d", 22, 23, 20, 25);
    paint.box("#ffddbe", 30, 25, 4, 13);
    paint.box("#ffddbe", 30, 41, 4, 4);
  });
  tile(SPRITES.exit, () => evac(paint, false));
  tile(SPRITES.exitReady, () => evac(paint, true));
  tile(SPRITES.burst, () => {
    paint.shape("#ff9267", [[31,4], [39,20], [57,18], [48,32], [60,48], [39,43], [33,61], [26,45], [8,51], [16,33], [5,18], [24,22]]);
    paint.shape("#ffefd0", [[31,14], [39,30], [49,32], [38,37], [33,49], [28,36], [16,31], [27,27]]);
    for (const [x, y] of [[8,8], [12,53], [47,8], [55,59]]) paint.box("#ffd8ae", x, y, 4, 4);
  });
  tile(SPRITES.roar, () => {
    for (let x = 4; x < 62; x += 9) paint.box("#ff778a", x, 38 + (x % 3) * 4, 6, 7);
    paint.box("#ff5d76", 3, 52, 58, 3);
  });
  tile(SPRITES.sign, () => {
    paint.box("#17253a", 3, 20, 58, 25);
    paint.box("#63e4d4", 3, 20, 58, 2);
    paint.box("#ff8bb8", 3, 43, 58, 2);
    ctx.fillStyle = "#ffedb6";
    ctx.font = "bold 15px monospace";
    ctx.textAlign = "center";
    ctx.fillText("MIAMI", 32, 38);
  });
  floorLabels.forEach((type, i) => tile(SPRITES.floorLabel + i, () => {
    const { label, glow } = FLOOR_THEMES[type];
    const color = `rgb(${glow.map((channel) => Math.round(channel * 255)).join(",")})`;
    paint.box("#182237", 1, 18, 62, 29);
    paint.box(color, 1, 18, 62, 2);
    paint.box(color, 1, 45, 62, 2);
    ctx.fillStyle = "#fff6e2";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    const words = label.toUpperCase().split(" ");
    if (words.length === 1) ctx.fillText(words[0], 32, 36, 57);
    else {
      ctx.fillText(words[0], 32, 30, 57);
      ctx.fillText(words.slice(1).join(" "), 32, 41, 57);
    }
  }));
  for (let level = 0; level < FLOOR_LIMIT; level++) tile(SPRITES.floorNumber + level, () => {
    paint.box("#132b39", 10, 10, 44, 44);
    paint.box("#98e9d4", 10, 10, 44, 2);
    paint.box("#98e9d4", 10, 52, 44, 2);
    ctx.fillStyle = "#cbefe8";
    ctx.textAlign = "center";
    ctx.font = "bold 10px monospace";
    ctx.fillText("PISO", 32, 24);
    ctx.font = "bold 23px monospace";
    ctx.fillText(String(level + 1).padStart(2, "0"), 32, 46);
  });
  return canvas;
}
