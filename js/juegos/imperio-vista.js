// Pantalla de «Imperio» con WebGL2. El terreno es un solo rectángulo: el sombreador lee el tipo de cada casilla de una
// textura y dibuja árboles, oro, piedra, bayas, ganado y agua sin imágenes. La niebla es otra textura (0 sin explorar,
// 1 explorado, 2 a la vista) con filtrado lineal para que los bordes sean suaves, como en los juegos del género.
// Unidades, edificios, barras y efectos van en un único dibujo instanciado. Las posiciones se interpolan entre fotos del
// hilo de simulación, así que se mueve suave aunque la simulación vaya a 10 pasos por segundo.
import { UNITS, BUILDINGS } from "./imperio-datos.js";

const T = { GRASS: 0, WATER: 1, WOOD: 2, GOLD: 3, STONE: 4, BERRY: 5, HERD: 6, SAND: 7, SHORE: 8 };
const MAXU = 8192;
const FLOATS = 12;              // por instancia
const CELL = 64;                // píxeles por icono en el atlas
const COLS = 16;
const EV = { SHOT: 1, DEATH: 2, BDEAD: 3, SPLASH: 9, MELEE: 10 };
const CARRY_COLORS = [[0.85, 0.2, 0.25], [0.85, 0.2, 0.25], [0.55, 0.36, 0.16], [0.95, 0.8, 0.2], [0.7, 0.7, 0.72], [0.85, 0.2, 0.25]];

export const hexRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

// Color base de cada tipo de casilla (para el suelo y el minimapa).
function groundColor(t, h) {
  const j = (h - 0.5) * 0.06;
  switch (t) {
    case T.WATER: return [0.17, 0.4 + j, 0.62 + j];
    case T.SAND: return [0.84 + j, 0.76 + j, 0.53];
    case T.SHORE: return [0.78 + j, 0.7 + j, 0.48];
    case T.WOOD: return [0.24, 0.36 + j, 0.15];
    case T.GOLD: case T.STONE: return [0.5 + j, 0.55 + j, 0.32];
    default: return [0.42 + j, 0.58 + j, 0.27 + j * 0.5];
  }
}
function miniColor(t, h) {
  switch (t) {
    case T.WOOD: return [0.12, 0.33, 0.12];
    case T.GOLD: return [0.95, 0.8, 0.2];
    case T.STONE: return [0.62, 0.62, 0.62];
    case T.BERRY: return [0.75, 0.25, 0.35];
    case T.HERD: return [0.95, 0.95, 0.92];
    default: return groundColor(t, h);
  }
}
const tileHash = (i) => {
  let x = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d);
  x ^= x >>> 15;
  return ((x >>> 0) % 1000) / 1000;
};

const VS_TERRAIN = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS_TERRAIN = `#version 300 es
precision highp float;
uniform sampler2D uTerr;    // R: tipo, G: azar de la casilla
uniform sampler2D uGround;  // color de suelo (lineal)
uniform sampler2D uFog;     // 0 / 0.5 / 1 (lineal)
uniform vec2 uCam, uView, uSize;
uniform float uZoom, uTime, uRatio;
out vec4 outColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float disc(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(r - 0.04, r + 0.04, length(p - c)); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y) / uRatio;
  vec2 w = uCam + (px - uView / uRatio * 0.5) / uZoom;
  if (w.x < 0.0 || w.y < 0.0 || w.x >= uSize.x || w.y >= uSize.y) { outColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  ivec2 tc = ivec2(floor(w));
  vec4 tt = texelFetch(uTerr, tc, 0);
  int t = int(tt.r * 255.0 + 0.5);
  float h = tt.g;
  vec2 f = fract(w);
  vec3 col = texture(uGround, w / uSize).rgb;
  float n = noise(w * 3.0) * 0.08 + noise(w * 0.4) * 0.08 - 0.08;
  col += n;
  if (t == 1) {
    float wave = sin(w.x * 2.1 + uTime * 1.3 + noise(w * 0.7) * 6.0) * sin(w.y * 1.7 - uTime * 0.9);
    col += vec3(0.05, 0.07, 0.08) * smoothstep(0.6, 1.0, wave);
  } else if (t == 2) {
    // árbol: copa con luz arriba a la izquierda, sobre suelo de bosque
    vec2 c = vec2(0.5 + (h - 0.5) * 0.3, 0.5 + (fract(h * 7.3) - 0.5) * 0.3);
    float r = 0.5 + fract(h * 3.1) * 0.12;
    float d = length(f - c);
    float a = 1.0 - smoothstep(r - 0.05, r + 0.03, d);
    vec3 leaf = mix(vec3(0.1, 0.3, 0.1), vec3(0.22, 0.48, 0.18), fract(h * 11.0) * 0.6 + 0.2);
    leaf += (0.5 - length(f - c + vec2(0.15, 0.15)) ) * 0.25;
    leaf += (noise(w * 9.0) - 0.5) * 0.12;
    col = mix(col * 0.8, leaf, a);
  } else if (t == 3 || t == 4) {
    vec3 rock = t == 3 ? vec3(0.93, 0.76, 0.2) : vec3(0.66, 0.66, 0.68);
    float a = max(max(disc(f, vec2(0.32, 0.35), 0.24), disc(f, vec2(0.68, 0.45), 0.22)), disc(f, vec2(0.45, 0.72), 0.2));
    float shade = 0.8 + 0.3 * (1.0 - f.y) + (noise(w * 12.0) - 0.5) * 0.2;
    col = mix(col, rock * shade, a);
  } else if (t == 5) {
    float a = disc(f, vec2(0.5), 0.42);
    vec3 bush = vec3(0.16, 0.42, 0.14) + (noise(w * 10.0) - 0.5) * 0.1;
    col = mix(col, bush, a);
    float b = max(max(disc(f, vec2(0.38, 0.4), 0.07), disc(f, vec2(0.6, 0.35), 0.07)), max(disc(f, vec2(0.55, 0.62), 0.07), disc(f, vec2(0.35, 0.62), 0.06)));
    col = mix(col, vec3(0.85, 0.15, 0.3), b * a);
  } else if (t == 6) {
    vec2 c = vec2(0.5 + (h - 0.5) * 0.3, 0.5);
    float body = 1.0 - smoothstep(0.24, 0.28, length((f - c) * vec2(0.8, 1.2)));
    float head = disc(f, c + vec2(0.27, -0.05), 0.09);
    col = mix(col, vec3(0.95, 0.94, 0.9), body);
    col = mix(col, vec3(0.2, 0.18, 0.16), head);
  }
  // niebla: sin explorar negro; explorado oscuro y apagado; a la vista con su color
  float fog = texture(uFog, w / uSize).r;
  float light = fog < 0.5 ? fog * 2.0 * 0.5 : 0.5 + (fog - 0.5) * 2.0 * 0.5;
  float gray = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(vec3(gray), col, smoothstep(0.45, 0.9, light));
  outColor = vec4(col * light, 1.0);
}`;

const VS_SPRITE = `#version 300 es
in vec2 aCorner;
in vec4 iA;   // x, y, ancho, alto (casillas)
in vec4 iB;   // icono, modo, alfa, extra
in vec4 iC;   // r, g, b, extra2
uniform vec2 uCam, uView;
uniform float uZoom, uRatio;
out vec2 vUV;
out vec4 vB;
out vec4 vC;
out vec2 vWorld;
out vec2 vSize;
void main() {
  vec2 world = iA.xy + aCorner * iA.zw;
  vec2 px = (world - uCam) * uZoom;
  vec2 clip = px / (uView / uRatio * 0.5);
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  vUV = aCorner + 0.5;
  vB = iB; vC = iC; vWorld = world; vSize = iA.zw;
}`;

const FS_SPRITE = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform sampler2D uFog;
uniform vec2 uSize;
uniform float uTime;
in vec2 vUV;
in vec4 vB;
in vec4 vC;
in vec2 vWorld;
in vec2 vSize;
out vec4 outColor;
vec4 glyph(float cell, vec2 uv) {
  vec2 c = vec2(mod(cell, ${COLS}.0), floor(cell / ${COLS}.0));
  return texture(uAtlas, (c + clamp(uv, 0.0, 1.0)) / ${COLS}.0);
}
void main() {
  int mode = int(vB.y + 0.5);
  float alpha = vB.z;
  vec3 team = vC.rgb;
  vec2 p = vUV - 0.5;
  vec4 col = vec4(0.0);
  if (mode == 0) {
    // unidad: disco con borde del color del equipo y el icono encima
    float d = length(p);
    if (d > 0.5) discard;
    float ring = smoothstep(0.34, 0.38, d);
    vec3 base = mix(vec3(0.97, 0.95, 0.9), team, ring);
    base = mix(base, vec3(0.05), smoothstep(0.46, 0.5, d));
    vec4 g = glyph(vB.x, (vUV - 0.5) / 0.66 + 0.5);
    col = vec4(mix(base, g.rgb, g.a * step(d, 0.34)), 1.0);
  } else if (mode == 1) {
    // edificio: placa redondeada, borde del equipo, icono
    vec2 q = abs(p) - 0.42;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.06;
    if (d > 0.0) discard;
    float border = smoothstep(-0.1, -0.08, d);
    vec3 base = mix(vec3(0.86, 0.79, 0.62), team, border);
    base = mix(base, vec3(0.1), smoothstep(-0.012, 0.0, d));
    base *= 0.92 + 0.12 * (1.0 - vUV.y);
    vec4 g = glyph(vB.x, (vUV - 0.5) / 0.7 + 0.5);
    col = vec4(mix(base, g.rgb, g.a), 1.0);
    if (vB.w < 1.0) {
      // en obra: andamio a rayas y medio transparente
      float stripe = step(0.5, fract((vUV.x + vUV.y) * 6.0));
      col.rgb = mix(col.rgb, vec3(0.55, 0.42, 0.25), 0.35 * stripe);
      alpha *= 0.65;
    }
  } else if (mode == 2) {
    // granja: surcos y cultivo según lo que le queda
    vec2 q = abs(p) - 0.46;
    if (max(q.x, q.y) > 0.0) discard;
    float furrow = 0.5 + 0.5 * sin(vUV.y * 40.0);
    vec3 soil = mix(vec3(0.42, 0.3, 0.17), vec3(0.5, 0.37, 0.2), furrow);
    vec3 crop = mix(vec3(0.75, 0.68, 0.3), vec3(0.45, 0.62, 0.22), vB.w);
    col = vec4(mix(soil, crop, step(0.55, furrow) * clamp(vB.w * 1.5, 0.0, 1.0) * 0.8), 1.0);
    float edge = smoothstep(-0.03, -0.01, max(q.x, q.y));
    col.rgb = mix(col.rgb, team, edge);
    if (vC.a < 1.0) alpha *= 0.6;
  } else if (mode == 3) {
    col = vec4(team, 1.0);
  } else if (mode == 4) {
    float d = length(p);
    if (d > 0.5) discard;
    col = vec4(team, 1.0 - smoothstep(0.35, 0.5, d));
  } else if (mode == 5) {
    col = glyph(vB.x, vUV);
    if (col.a < 0.02) discard;
  } else if (mode == 6) {
    float d = length(p);
    float ring = smoothstep(0.38, 0.43, d) * (1.0 - smoothstep(0.45, 0.5, d));
    if (ring < 0.01) discard;
    col = vec4(team, ring);
  } else if (mode == 7) {
    // ruinas
    vec2 q = abs(p) - 0.45;
    if (max(q.x, q.y) > 0.0) discard;
    float n = fract(sin(dot(floor(vUV * 6.0), vec2(12.9898, 78.233))) * 43758.5453);
    col = vec4(vec3(0.25 + n * 0.15), 0.8);
  }
  // los edificios enemigos que solo se recuerdan se ven en penumbra
  float fog = texture(uFog, vWorld / uSize).r;
  float light = mode >= 3 && mode != 7 ? 1.0 : (fog < 0.5 ? 0.35 : 0.5 + (fog - 0.5));
  outColor = vec4(col.rgb * light, col.a * alpha);
  if (outColor.a < 0.01) discard;
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "Error del sombreador");
  return s;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "Error del programa");
  return p;
}

// Atlas de iconos (emoji dibujados una vez en un lienzo).
const GLYPHS = [...UNITS.map((u) => u.icon), ...BUILDINGS.map((b) => b.icon), "🚩", "💀", "🛡️", "⭐", "🔥"];
export const G_UNIT = 0;
export const G_BLD = UNITS.length;
const G_FLAG = UNITS.length + BUILDINGS.length;
const G_SKULL = G_FLAG + 1;
const G_SHIELD = G_FLAG + 2;
function makeAtlas() {
  const rows = Math.ceil(GLYPHS.length / COLS);
  const c = document.createElement("canvas");
  c.width = CELL * COLS;
  c.height = CELL * COLS;
  const x = c.getContext("2d");
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = `${Math.round(CELL * 0.72)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  GLYPHS.forEach((g, i) => {
    const cx = (i % COLS) * CELL + CELL / 2, cy = Math.floor(i / COLS) * CELL + CELL / 2 + CELL * 0.04;
    x.fillText(g, cx, cy);
  });
  void rows;
  return c;
}

export function createView(canvas, mini, info, handlers = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("Este navegador no tiene WebGL2");
  const W = info.W, H = info.H, N = W * H;
  const colors = info.players.map((P) => hexRgb(P.color));
  const me = info.me;
  const myTeam = info.players[me]?.team;

  // ---------- texturas ----------
  const terr = new Uint8Array(N * 4);
  const ground = new Uint8Array(N * 4);
  const hashes = new Float32Array(N);
  const terrain = info.terr.slice();
  for (let i = 0; i < N; i++) hashes[i] = tileHash(i);
  const writeTile = (i) => {
    const t = terrain[i];
    terr[i * 4] = t; terr[i * 4 + 1] = Math.round(hashes[i] * 255); terr[i * 4 + 3] = 255;
    const c = groundColor(t, hashes[i]);
    ground[i * 4] = c[0] * 255; ground[i * 4 + 1] = c[1] * 255; ground[i * 4 + 2] = c[2] * 255; ground[i * 4 + 3] = 255;
  };
  for (let i = 0; i < N; i++) writeTile(i);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const tex = (filter, fmt, ifmt, w, h, data) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const tTerr = tex(gl.NEAREST, gl.RGBA, gl.RGBA8, W, H, terr);
  const tGround = tex(gl.LINEAR, gl.RGBA, gl.RGBA8, W, H, ground);
  const fogBytes = new Uint8Array(N);
  const tFog = tex(gl.LINEAR, gl.RED, gl.R8, W, H, fogBytes);
  const atlasCanvas = makeAtlas();
  const tAtlas = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tAtlas);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  // ---------- programas ----------
  const pT = program(gl, VS_TERRAIN, FS_TERRAIN);
  const pS = program(gl, VS_SPRITE, FS_SPRITE);
  const uT = (n) => gl.getUniformLocation(pT, n);
  const uS = (n) => gl.getUniformLocation(pS, n);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const vaoT = gl.createVertexArray();
  gl.bindVertexArray(vaoT);
  const aPos = gl.getAttribLocation(pT, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  const vaoS = gl.createVertexArray();
  gl.bindVertexArray(vaoS);
  const aCorner = gl.getAttribLocation(pS, "aCorner");
  gl.enableVertexAttribArray(aCorner);
  gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);
  const inst = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  let cap = 4096;
  let data = new Float32Array(cap * FLOATS);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  ["iA", "iB", "iC"].forEach((name, k) => {
    const loc = gl.getAttribLocation(pS, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, FLOATS * 4, k * 16);
    gl.vertexAttribDivisor(loc, 1);
  });
  gl.bindVertexArray(null);

  // ---------- estado ----------
  const cam = { x: info.players[me]?.startX ?? W / 2, y: info.players[me]?.startY ?? H / 2, zoom: 22 };
  let ratio = Math.min(2, window.devicePixelRatio || 1);
  let vw = 1, vh = 1;
  const ux0 = new Float32Array(MAXU), uy0 = new Float32Array(MAXU), ux1 = new Float32Array(MAXU), uy1 = new Float32Array(MAXU);
  const useen = new Int32Array(MAXU).fill(-1);
  let snapN = 0, snapAt = 0, snapGap = 100;
  let units = new Float32Array(0), nu = 0;
  let blds = new Float32Array(0), nb = 0;
  let effects = [];       // { k, x, y, tx, ty, t0, dur, owner, size }
  let markers = [];       // { x, y, kind }
  let speed = 1;
  let destroyed = false;

  function resize() {
    ratio = Math.min(2, window.devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    vw = Math.max(1, Math.round(r.width * ratio));
    vh = Math.max(1, Math.round(r.height * ratio));
    if (canvas.width !== vw || canvas.height !== vh) { canvas.width = vw; canvas.height = vh; }
    clampCam();
  }
  const minZoom = () => Math.max(3, Math.min(vw, vh) / ratio / Math.max(W, H) * 0.9);
  function clampCam() {
    cam.zoom = Math.max(minZoom(), Math.min(56, cam.zoom));
    cam.x = Math.max(0, Math.min(W, cam.x));
    cam.y = Math.max(0, Math.min(H, cam.y));
  }

  // ---------- fotos del hilo de simulación ----------
  function snapshot(m) {
    const now = performance.now();
    if (snapN > 0) snapGap = Math.max(16, Math.min(400, now - snapAt)) * 0.3 + snapGap * 0.7;
    snapAt = now;
    snapN++;
    speed = m.speed || 1;
    // posiciones: la foto anterior pasa a ser el origen de la interpolación
    for (let i = 0; i < m.nu; i++) {
      const o = i * 8;
      const id = m.units[o];
      if (useen[id] === snapN - 1) { ux0[id] = ux1[id]; uy0[id] = uy1[id]; }
      else { ux0[id] = m.units[o + 1]; uy0[id] = m.units[o + 2]; }
      ux1[id] = m.units[o + 1]; uy1[id] = m.units[o + 2];
      useen[id] = snapN;
    }
    units = m.units; nu = m.nu;
    blds = m.blds; nb = m.nb;
    if (m.fog) {
      for (let i = 0; i < N; i++) fogBytes[i] = m.fog[i] === 2 ? 255 : m.fog[i] === 1 ? 128 : 0;
      gl.bindTexture(gl.TEXTURE_2D, tFog);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RED, gl.UNSIGNED_BYTE, fogBytes);
      miniDirty = true;
    }
    if (m.tiles) {
      for (let k = 0; k < m.tiles.length; k += 2) {
        const i = m.tiles[k];
        terrain[i] = m.tiles[k + 1];
        writeTile(i);
        const x = i % W, y = (i / W) | 0;
        gl.bindTexture(gl.TEXTURE_2D, tTerr);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, terr, i * 4);
        gl.bindTexture(gl.TEXTURE_2D, tGround);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, ground, i * 4);
        miniBase(i);
      }
    }
    const e = m.effects;
    for (let k = 0; k + 7 < e.length; k += 8) {
      const kind = e[k];
      if (kind === EV.SHOT) effects.push({ k: kind, x: e[k + 1], y: e[k + 2], tx: e[k + 3], ty: e[k + 4], t0: now, dur: 320 / speed, owner: e[k + 6], size: e[k + 7] });
      else if (kind === EV.MELEE) effects.push({ k: kind, x: e[k + 3], y: e[k + 4], t0: now, dur: 220 / speed });
      else if (kind === EV.SPLASH) effects.push({ k: kind, x: e[k + 1], y: e[k + 2], size: e[k + 3], t0: now, dur: 450 / speed });
      else if (kind === EV.DEATH) effects.push({ k: kind, x: e[k + 4], y: e[k + 5], t0: now, dur: 4000 });
      else if (kind === EV.BDEAD) effects.push({ k: kind, x: e[k + 4], y: e[k + 5], size: e[k + 7], t0: now, dur: 9000 });
    }
    if (effects.length > 1500) effects.splice(0, effects.length - 1500);
  }

  // ---------- dibujo ----------
  let n = 0;
  const put = (x, y, w, h, cell, mode, alpha, extra, r, g, b, extra2 = 1) => {
    if (n >= cap) {
      cap *= 2;
      const d2 = new Float32Array(cap * FLOATS);
      d2.set(data);
      data = d2;
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    }
    const o = n * FLOATS;
    data[o] = x; data[o + 1] = y; data[o + 2] = w; data[o + 3] = h;
    data[o + 4] = cell; data[o + 5] = mode; data[o + 6] = alpha; data[o + 7] = extra;
    data[o + 8] = r; data[o + 9] = g; data[o + 10] = b; data[o + 11] = extra2;
    n++;
  };

  function frame(now) {
    if (destroyed) return;
    resize();
    gl.viewport(0, 0, vw, vh);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const time = now / 1000;
    // terreno
    gl.useProgram(pT);
    gl.bindVertexArray(vaoT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tTerr);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tGround);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tFog);
    gl.uniform1i(uT("uTerr"), 0); gl.uniform1i(uT("uGround"), 1); gl.uniform1i(uT("uFog"), 2);
    gl.uniform2f(uT("uCam"), cam.x, cam.y); gl.uniform2f(uT("uView"), vw, vh); gl.uniform2f(uT("uSize"), W, H);
    gl.uniform1f(uT("uZoom"), cam.zoom); gl.uniform1f(uT("uTime"), time); gl.uniform1f(uT("uRatio"), ratio);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // instancias
    n = 0;
    const halfW = vw / ratio / cam.zoom / 2 + 3, halfH = vh / ratio / cam.zoom / 2 + 3;
    const vis = (x, y) => Math.abs(x - cam.x) < halfW && Math.abs(y - cam.y) < halfH;
    // ruinas y marcas de muerte (debajo de todo)
    const keep = [];
    for (const f of effects) {
      const age = (now - f.t0) / f.dur;
      if (age >= 1) continue;
      keep.push(f);
      if (f.k === EV.BDEAD && vis(f.x, f.y)) put(f.x, f.y, f.size, f.size, 0, 7, (1 - age) * 0.9, 0, 0, 0, 0);
      else if (f.k === EV.DEATH && vis(f.x, f.y)) put(f.x, f.y, 0.7, 0.7, G_SKULL, 5, (1 - age) * 0.7, 0, 1, 1, 1);
    }
    effects = keep;
    // granjas primero (se pisan)
    const bars = [];
    for (let i = 0; i < nb; i++) {
      const o = i * 8;
      const t = blds[o + 3];
      const d = BUILDINGS[t];
      const s = d.size;
      const x = blds[o + 1] + s / 2, y = blds[o + 2] + s / 2;
      if (!vis(x, y)) continue;
      const c = colors[blds[o + 4]] || [1, 1, 1];
      const prog = blds[o + 6];
      if (d.key === "granja") put(x, y, s, s, 0, 2, 1, Math.min(1, blds[o + 5]), c[0], c[1], c[2], prog);
    }
    for (let i = 0; i < nb; i++) {
      const o = i * 8;
      const t = blds[o + 3];
      const d = BUILDINGS[t];
      if (d.key === "granja") continue;
      const s = d.size;
      const x = blds[o + 1] + s / 2, y = blds[o + 2] + s / 2;
      if (!vis(x, y)) continue;
      const c = colors[blds[o + 4]] || [1, 1, 1];
      const prog = blds[o + 6], hp = blds[o + 5];
      put(x, y, s, s, G_BLD + t, 1, 1, prog, c[0], c[1], c[2]);
      if (prog < 1) bars.push([x, y + s / 2 - 0.15, s * 0.8, prog, [0.95, 0.8, 0.3]]);
      else if (hp < 0.999) bars.push([x, y + s / 2 - 0.15, s * 0.8, hp, hp > 0.5 ? [0.3, 0.85, 0.3] : [0.9, 0.3, 0.2]]);
      if (blds[o + 7] > 0) put(x + s / 2 - 0.25, y - s / 2 + 0.25, 0.45, 0.45, G_SHIELD, 5, 1, 0, 1, 1, 1);
    }
    // unidades (interpoladas)
    const a = Math.max(0, Math.min(1, (now - snapAt) / snapGap));
    for (let i = 0; i < nu; i++) {
      const o = i * 8;
      const id = units[o];
      const x = ux0[id] + (ux1[id] - ux0[id]) * a;
      let y = uy0[id] + (uy1[id] - uy0[id]) * a;
      if (!vis(x, y)) continue;
      const t = units[o + 3];
      const c = colors[units[o + 4]] || [1, 1, 1];
      const bits = units[o + 7];
      const anim = bits & 15;
      if (anim === 1) y -= Math.abs(Math.sin(time * 9 + id)) * 0.06;
      const big = UNITS[t].cat === "siege" ? 1.05 : UNITS[t].cat === "cav" || t === 17 ? 0.92 : 0.8;
      put(x, y, big, big, G_UNIT + t, 0, 1, 0, c[0], c[1], c[2]);
      const carry = bits >= 512 ? Math.floor(bits / 512) - 1 : -1;
      if (carry >= 0) { const cc = CARRY_COLORS[carry] || [1, 1, 1]; put(x + 0.3, y - 0.3, 0.24, 0.24, 0, 4, 1, 0, cc[0], cc[1], cc[2]); }
      const hp = units[o + 5];
      if (hp < 0.999 && hp > 0) bars.push([x, y - big / 2 - 0.12, 0.7, hp, hp > 0.5 ? [0.3, 0.85, 0.3] : [0.9, 0.3, 0.2]]);
    }
    // barras de vida y obra
    for (const [x, y, w, f, c] of bars) {
      put(x, y, w + 0.06, 0.13, 0, 3, 0.85, 0, 0.05, 0.05, 0.05);
      put(x - (w * (1 - f)) / 2, y, w * f, 0.09, 0, 3, 1, 0, c[0], c[1], c[2]);
    }
    // proyectiles y golpes
    for (const f of effects) {
      const age = (now - f.t0) / f.dur;
      if (f.k === EV.SHOT) {
        const x = f.x + (f.tx - f.x) * age, y = f.y + (f.ty - f.y) * age - Math.sin(age * Math.PI) * 0.6;
        if (!vis(x, y)) continue;
        const big = f.size > 0 && f.owner >= 0 ? 0.32 : 0.16;
        put(x, y, big, big, 0, 4, 1, 0, 0.12, 0.1, 0.08);
      } else if (f.k === EV.MELEE) {
        if (vis(f.x, f.y)) put(f.x, f.y, 0.4 * (1 - age) + 0.1, 0.4 * (1 - age) + 0.1, 0, 4, 1 - age, 0, 1, 0.95, 0.7);
      } else if (f.k === EV.SPLASH) {
        if (vis(f.x, f.y)) { const r = (f.size || 1) * 2 * (0.4 + age); put(f.x, f.y, r, r, 0, 6, 1 - age, 0, 1, 0.6, 0.2); }
      }
    }
    // marcas: objetivo de ataque, punto de reunión
    for (const m of markers) {
      const pulse = 1 + Math.sin(time * 4) * 0.08;
      put(m.x, m.y, 3 * pulse, 3 * pulse, 0, 6, 0.9, 0, m.color[0], m.color[1], m.color[2]);
      put(m.x, m.y - 0.6, 1.3, 1.3, G_FLAG, 5, 1, 0, 1, 1, 1);
    }
    gl.useProgram(pS);
    gl.bindVertexArray(vaoS);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * FLOATS);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tAtlas);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tFog);
    gl.uniform1i(uS("uAtlas"), 0); gl.uniform1i(uS("uFog"), 1);
    gl.uniform2f(uS("uCam"), cam.x, cam.y); gl.uniform2f(uS("uView"), vw, vh); gl.uniform2f(uS("uSize"), W, H);
    gl.uniform1f(uS("uZoom"), cam.zoom); gl.uniform1f(uS("uRatio"), ratio); gl.uniform1f(uS("uTime"), time);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);

    if (now - miniAt > 350) drawMini(now);
  }

  // ---------- minimapa ----------
  const mctx = mini?.getContext("2d");
  const base = new Uint8ClampedArray(N * 4);
  const miniBase = (i) => {
    const c = miniColor(terrain[i], hashes[i]);
    base[i * 4] = c[0] * 255; base[i * 4 + 1] = c[1] * 255; base[i * 4 + 2] = c[2] * 255; base[i * 4 + 3] = 255;
  };
  for (let i = 0; i < N; i++) miniBase(i);
  const miniImg = mctx ? mctx.createImageData(W, H) : null;
  const miniCanvas = document.createElement("canvas");
  miniCanvas.width = W; miniCanvas.height = H;
  const mc = miniCanvas.getContext("2d");
  let miniAt = 0, miniDirty = true;
  function drawMini(now) {
    if (!mctx) return;
    miniAt = now;
    if (miniDirty) {
      const d = miniImg.data;
      for (let i = 0; i < N; i++) {
        const f = fogBytes[i];
        const k = f === 255 ? 1 : f === 128 ? 0.55 : 0;
        const o = i * 4;
        d[o] = base[o] * k; d[o + 1] = base[o + 1] * k; d[o + 2] = base[o + 2] * k; d[o + 3] = 255;
      }
      mc.putImageData(miniImg, 0, 0);
      miniDirty = false;
    }
    const r = mini.getBoundingClientRect();
    const mw = Math.max(1, Math.round(r.width * ratio)), mh = Math.max(1, Math.round(r.height * ratio));
    if (mini.width !== mw || mini.height !== mh) { mini.width = mw; mini.height = mh; }
    const sx = mw / W, sy = mh / H;
    mctx.imageSmoothingEnabled = false;
    mctx.drawImage(miniCanvas, 0, 0, mw, mh);
    for (let i = 0; i < nb; i++) {
      const o = i * 8;
      const s = BUILDINGS[blds[o + 3]].size;
      const c = info.players[blds[o + 4]]?.color || "#fff";
      mctx.fillStyle = c;
      mctx.fillRect(blds[o + 1] * sx, blds[o + 2] * sy, Math.max(2, s * sx), Math.max(2, s * sy));
    }
    const dot = Math.max(1.5, 1.2 * sx);
    for (let i = 0; i < nu; i++) {
      const o = i * 8;
      mctx.fillStyle = info.players[units[o + 4]]?.color || "#fff";
      mctx.fillRect(units[o + 1] * sx - dot / 2, units[o + 2] * sy - dot / 2, dot, dot);
    }
    for (const m of markers) {
      mctx.strokeStyle = "#fff"; mctx.lineWidth = 2 * ratio;
      mctx.beginPath(); mctx.arc(m.x * sx, m.y * sy, 5 * ratio, 0, Math.PI * 2); mctx.stroke();
    }
    const hw = vw / ratio / cam.zoom / 2, hh = vh / ratio / cam.zoom / 2;
    mctx.strokeStyle = "rgba(255,255,255,0.9)"; mctx.lineWidth = 1.5 * ratio;
    mctx.strokeRect((cam.x - hw) * sx, (cam.y - hh) * sy, hw * 2 * sx, hh * 2 * sy);
  }

  // ---------- entrada: arrastrar, rueda, pellizco, toques ----------
  const pointers = new Map();
  let drag = null, pinch = null, moved = 0;
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function screenToWorld(px, py) {
    return [cam.x + (px - vw / ratio / 2) / cam.zoom, cam.y + (py - vh / ratio / 2) / cam.zoom];
  }
  const onDown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, local(e));
    moved = 0;
    if (pointers.size === 1) drag = { p: local(e), cx: cam.x, cy: cam.y };
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: cam.zoom, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cx: cam.x, cy: cam.y };
      drag = null;
    }
  };
  const onMove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, local(e));
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      cam.zoom = pinch.zoom * d / Math.max(10, pinch.d);
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      cam.x = pinch.cx - (mid[0] - pinch.mid[0]) / cam.zoom;
      cam.y = pinch.cy - (mid[1] - pinch.mid[1]) / cam.zoom;
      moved = 99;
      clampCam();
    } else if (drag) {
      const p = local(e);
      const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1];
      moved = Math.max(moved, Math.hypot(dx, dy));
      cam.x = drag.cx - dx / cam.zoom;
      cam.y = drag.cy - dy / cam.zoom;
      clampCam();
    }
  };
  const onUp = (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (p && moved < 6 && drag) handlers.onTap?.(...screenToWorld(p[0], p[1]));
      drag = null;
    } else if (pointers.size === 1) {
      const [q] = [...pointers.values()];
      drag = { p: q, cx: cam.x, cy: cam.y };
    }
  };
  const onWheel = (e) => {
    e.preventDefault();
    const p = local(e);
    const [wx, wy] = screenToWorld(p[0], p[1]);
    cam.zoom *= Math.exp(-e.deltaY * 0.0015);
    clampCam();
    // el punto bajo el ratón no se mueve
    cam.x = wx - (p[0] - vw / ratio / 2) / cam.zoom;
    cam.y = wy - (p[1] - vh / ratio / 2) / cam.zoom;
    clampCam();
  };
  const keys = new Set();
  const onKey = (e) => {
    if (e.target?.closest?.("input,textarea,select")) return;
    if (e.type === "keydown") keys.add(e.key); else keys.delete(e.key);
  };
  let keyTimer = setInterval(() => {
    const s = 14 / cam.zoom * 2;
    if (keys.has("ArrowLeft") || keys.has("a")) cam.x -= s;
    if (keys.has("ArrowRight") || keys.has("d")) cam.x += s;
    if (keys.has("ArrowUp") || keys.has("w")) cam.y -= s;
    if (keys.has("ArrowDown") || keys.has("s")) cam.y += s;
    if (keys.has("+")) cam.zoom *= 1.04;
    if (keys.has("-")) cam.zoom /= 1.04;
    if (keys.size) clampCam();
  }, 1000 / 60);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  // minimapa: tocar o arrastrar mueve la cámara (o elige objetivo, si la pantalla lo pide)
  let miniDrag = false;
  const miniPoint = (e) => {
    const r = mini.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
  };
  const onMiniDown = (e) => {
    e.preventDefault();
    const [x, y] = miniPoint(e);
    if (handlers.onMiniTap?.(x, y)) return;
    miniDrag = true;
    mini.setPointerCapture?.(e.pointerId);
    cam.x = x; cam.y = y; clampCam();
  };
  const onMiniMove = (e) => { if (miniDrag) { const [x, y] = miniPoint(e); cam.x = x; cam.y = y; clampCam(); } };
  const onMiniUp = () => { miniDrag = false; };
  if (mini) {
    mini.addEventListener("pointerdown", onMiniDown);
    mini.addEventListener("pointermove", onMiniMove);
    mini.addEventListener("pointerup", onMiniUp);
    mini.addEventListener("pointercancel", onMiniUp);
  }

  resize();
  return {
    snapshot,
    frame,
    screenToWorld,
    centerOn(x, y, zoom) { cam.x = x; cam.y = y; if (zoom) cam.zoom = zoom; clampCam(); },
    zoomBy(f) { cam.zoom *= f; clampCam(); },
    camera: () => ({ ...cam }),
    setMarkers(list) { markers = list.map((m) => ({ ...m, color: m.color || [1, 0.3, 0.2] })); },
    myTeam,
    destroy() {
      destroyed = true;
      clearInterval(keyTimer);
      keyTimer = null;
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      if (mini) {
        mini.removeEventListener("pointerdown", onMiniDown);
        mini.removeEventListener("pointermove", onMiniMove);
        mini.removeEventListener("pointerup", onMiniUp);
        mini.removeEventListener("pointercancel", onMiniUp);
      }
      for (const t of [tTerr, tGround, tFog, tAtlas]) gl.deleteTexture(t);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
