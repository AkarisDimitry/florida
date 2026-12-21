// Pantalla de «Imperio» con WebGL2. El terreno es un solo rectángulo: el sombreador lee el tipo de cada casilla de una
// textura y combina recursos ilustrados y texturas de terreno. La niebla es otra textura (0 sin explorar,
// 1 explorado, 2 a la vista) con filtrado lineal para que los bordes sean suaves, como en los juegos del género.
// Unidades, edificios, barras y efectos van en un único dibujo instanciado. Las posiciones se interpolan entre fotos del
// hilo de simulación, así que se mueve suave aunque la simulación vaya a 10 pasos por segundo.
import {HEX_DIRECTIONS,HEX_Y,project,unproject,tileAt,hexDist2,footprint,buildingCenter,buildingAnchor} from "./imperio-hex.js";
import { UNITS, BUILDINGS, UF, unitSprite, buildingSprite, VILLAGER_JOBS, resourceVariant } from "./imperio-datos.js";

const T = { GRASS: 0, WATER: 1, WOOD: 2, GOLD: 3, STONE: 4, BERRY: 5, HERD: 6, SAND: 7, SHORE: 8, FISH: 9 };
const MAXU = 8192;
const FLOATS = 12;              // por instancia
const CELL = 128;               // píxeles por ilustración en el atlas
const COLS = 16;
const ART_ROWS = 10;
const ROWS = 10;
const JOB_START = 80, VILLAGER_START = 96, ANIMAL_START = 109, TREE_START = 117;
const EV = { SHOT: 1, DEATH: 2, BDEAD: 3, BDONE: 4, SPLASH: 9, MELEE: 10 };
const CARRY_COLORS = [[0.85, 0.2, 0.25], [0.85, 0.2, 0.25], [0.55, 0.36, 0.16], [0.95, 0.8, 0.2], [0.7, 0.7, 0.72], [0.85, 0.2, 0.25]];

export const hexRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

// Color base de cada tipo de casilla (para el suelo y el minimapa).
function groundColor(t, h) {
  const j = (h - 0.5) * 0.06;
  switch (t) {
    case T.WATER: case T.FISH: return [0.17, 0.4 + j, 0.62 + j];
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
uniform sampler2D uArt, uPaint;
uniform bool uArtReady, uHex;
uniform vec2 uCam, uView, uSize;
uniform float uZoom, uTime, uRatio;
out vec4 outColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
vec2 toAxial(vec2 p) { return vec2(p.x-p.y*.577350269,p.y*1.154700538); }
vec2 hexRound(vec2 w) {
  vec2 qr=w-.5;
  vec3 cube=vec3(qr,-qr.x-qr.y);
  vec3 tile=floor(cube+.5), error=abs(tile-cube);
  if(error.x>error.y&&error.x>error.z)tile.x=-tile.y-tile.z;
  else if(error.y>error.z)tile.y=-tile.x-tile.z;
  return tile.xy;
}
float disc(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(r - 0.04, r + 0.04, length(p - c)); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y) / uRatio;
  vec2 physical=uCam+(px-uView/uRatio*.5)/uZoom;
  vec2 w=uHex?toAxial(physical):physical;
  vec2 cell=uHex?hexRound(w):floor(w);
  if(cell.x<0.0||cell.y<0.0||cell.x>=uSize.x||cell.y>=uSize.y){outColor=vec4(0.0,0.0,0.0,1.0);return;}
  ivec2 tc=ivec2(cell);
  vec4 tt = texelFetch(uTerr, tc, 0);
  int t = int(tt.r * 255.0 + 0.5);
  float h = tt.g;
  vec2 local=w-cell-.5;
  if(uHex)local=vec2(local.x+.5*local.y,local.y*.866025404);
  vec2 f=local+.5;
  vec4 groundSample = texture(uGround, w / uSize);
  vec3 col = groundSample.rgb;
  if (uArtReady) {
    float ground = t == 1 || t == 9 ? 4.0 : t >= 7 ? 2.0 : t == 2 ? 1.0 : t == 3 || t == 4 ? 3.0 : 0.0;
    vec2 cell = vec2(mod(ground, 3.0), floor(ground / 3.0));
    vec2 uv = 1.0 - abs(fract(w / 8.0) * 2.0 - 1.0);
    if (t == 1 || t == 9) uv += vec2(sin(w.y * 0.7 + uTime) * 0.018, 0.0);
    uv = clamp(uv, 0.008, 0.992);
    vec3 paint = texture(uPaint, (cell + uv) / vec2(3.0, 2.0)).rgb;
    if (t != 1 && t != 9) {
      vec3 grass = texture(uPaint, uv / vec2(3.0, 2.0)).rgb;
      vec3 sand = texture(uPaint, (vec2(2.0,0.0)+uv)/vec2(3.0,2.0)).rgb;
      float dry = smoothstep(0.05, 0.95, groundSample.a + (hash(floor(w*3.0))-.5)*.085);
      vec3 soil = mix(grass,sand,dry);
      paint = t >= 2 && t <= 4 ? mix(soil,paint,.23) : soil;
    }
    col = mix(col, paint, 0.8);
    if (t == 9 || t >= 2 && t <= 6 && (t != 2 && (!uHex||t!=6) || uZoom < 12.0)) {
      float icon = t == 9 ? 78.0 : t == 6 || t == 2 ? floor(tt.b * 255.0 + .5) : float(t + 50);
      vec2 spriteCell = vec2(mod(icon, ${COLS}.0), floor(icon / ${COLS}.0));
      vec2 sf = (f - 0.5) * (1.0 + h * 0.16) + 0.5;
      if (h > 0.5) sf.x = 1.0 - sf.x;
      vec4 art = texture(uArt, (spriteCell + clamp(sf, 0.005, 0.995)) / vec2(${COLS}.0,${ROWS}.0));
      col = mix(col, art.rgb, art.a * (t == 9 ? .82 : 1.0));
    }
  } else {
  float n = noise(w * 3.0) * 0.08 + noise(w * 0.4) * 0.08 - 0.08;
  col += n;
  if (t == 1 || t == 9) {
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
  }
  if(uHex&&t!=1&&t!=9){
    float elevation=tt.a*255.0;
    float slope=(texelFetch(uTerr,clamp(tc+ivec2(0,-1),ivec2(0),ivec2(uSize)-1),0).a-tt.a)*255.0;
    col*=.85+.045*elevation+.035*clamp(slope,-2.0,2.0);
  }
  if(uHex&&uZoom>7.0){
    float edge=max(abs(local.x),abs(local.x)*.5+abs(local.y)*.866025404);
    col=mix(col,col*.64,smoothstep(.475,.505,edge)*clamp((uZoom-7.0)/10.0,0.0,1.0));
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
uniform bool uPainted,uHex;
in vec2 vUV;
in vec4 vB;
in vec4 vC;
in vec2 vWorld;
in vec2 vSize;
out vec4 outColor;
vec4 glyph(float cell, vec2 uv) {
  vec2 c = vec2(mod(cell, ${COLS}.0), floor(cell / ${COLS}.0));
  return texture(uAtlas, (c + clamp(uv, 0.005, 0.995)) / vec2(${COLS}.0,${ROWS}.0));
}
void main() {
  int mode = int(vB.y + 0.5);
  float alpha = vB.z;
  vec3 team = vC.rgb;
  vec2 p = vUV - 0.5;
  vec4 col = vec4(0.0);
  if (mode == 0 && uPainted) {
    float d = length((vUV - vec2(0.5, 0.86)) * vec2(1.0, 3.0));
    float a = 1.0 - smoothstep(0.31, 0.35, d);
    vec3 base = mix(vec3(0.07, 0.07, 0.045), team, smoothstep(0.23, 0.30, d));
    vec2 uv = vUV;
    if (vC.a < 0.0) uv.x = 1.0 - uv.x;
    float anim = abs(vC.a) - 1.0;
    if (anim < 1.5) uv.x += vB.w * 0.075 * smoothstep(0.48, 0.96, uv.y) * sin(uv.x * 12.0);
    else {
      // Inclinar el torso y la herramienta durante la recolección, construcción y golpe.
      float swing = vB.w * (anim > 3.5 ? .14 : .10);
      uv.x += swing * (0.9 - uv.y);
      uv.y += abs(swing) * (uv.x - .5);
    }
    vec4 art = glyph(vB.x, uv);
    float opacity = art.a + a * (1.0 - art.a);
    col = vec4((art.rgb * art.a + base * a * (1.0 - art.a)) / max(opacity, 0.001), opacity);
  } else if (mode == 0) {
    // unidad: disco con borde del color del equipo y el icono encima
    float d = length(p);
    if (d > 0.5) discard;
    float ring = smoothstep(0.34, 0.38, d);
    vec3 base = mix(vec3(0.97, 0.95, 0.9), team, ring);
    base = mix(base, vec3(0.05), smoothstep(0.46, 0.5, d));
    vec4 g = glyph(vB.x, (vUV - 0.5) / 0.66 + 0.5);
    col = vec4(mix(base, g.rgb, g.a * step(d, 0.34)), 1.0);
  } else if (mode == 1 && uPainted) {
    vec2 q = abs(vUV - vec2(0.5, 0.67)) - vec2(0.43, 0.23);
    float inside = 1.0 - smoothstep(-0.015, 0.015, max(q.x, q.y));
    float border = inside * smoothstep(-0.05, -0.015, max(q.x, q.y));
    vec4 art = glyph(vB.x, vUV);
    float a = max(border * 0.9, inside * 0.18);
    vec3 base = mix(vec3(0.09, 0.07, 0.04), team, border);
    float opacity = art.a + a * (1.0 - art.a);
    col = vec4((art.rgb * art.a + base * a * (1.0 - art.a)) / max(opacity, 0.001), opacity);
    if (vB.w < 1.0) alpha *= 0.45 + vB.w * 0.45;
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
  } else if (mode == 2 && uPainted) {
    col = glyph(vB.x, vUV);
    col.rgb = mix(col.rgb * vec3(0.72, 0.57, 0.41), col.rgb, vB.w);
    if (vC.a < 1.0) alpha *= 0.6;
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
  } else if (mode == 10) {
    // An exact pointy-top hex, used as a visible building footprint.
    vec2 q=abs(p*vSize);
    float d=max(q.x,q.x*.5+q.y*.866025404);
    if(d>.5)discard;
    float edge=smoothstep(.44,.485,d);
    col=vec4(mix(team*.42,team,edge),mix(.24,.94,edge));
  } else if (mode==11) {
    // Art over the hex footprint, with no rectangular background plate.
    col=glyph(vB.x,vUV);
    if(vB.w<1.0)alpha*=.45+.55*vB.w;
  } else if(mode==12){
    // Subtle animated flora and animal motion within their actual tile.
    vec2 uv=vUV;uv.x+=sin(uTime*1.8+vB.w)*.033*(1.0-uv.y);
    if(vC.a<0.0)uv.x=1.0-uv.x;
    col=glyph(vB.x,uv);
  } else if (mode == 3) {
    col = vec4(team, 1.0);
  } else if (mode == 4) {
    float d = length(p);
    if (d > 0.5) discard;
    col = vec4(team, 1.0 - smoothstep(0.35, 0.5, d));
  } else if (mode == 5 || mode == 8) {
    vec2 uv = vUV;
    if (vC.a < 0.0) uv.x = 1.0 - uv.x;
    col = glyph(vB.x, uv);
    if (col.a < 0.02) discard;
  } else if (mode == 9) {
    float d = length(p);
    if (d > .5) discard;
    vec3 base = mix(vec3(.065,.09,.105), team, smoothstep(.38,.46,d));
    vec2 uv = (vUV-.5)/.78+.5;
    vec4 art = glyph(vB.x, uv);
    col = vec4(mix(base,art.rgb,art.a),1.0-smoothstep(.47,.5,d));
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
  vec2 mapPoint=uHex?vec2(vWorld.x-vWorld.y*.577350269,vWorld.y*1.154700538):vWorld;
  float fog=texture(uFog,mapPoint/uSize).r;
  float light = mode >= 3 && mode != 7 && mode != 8 && mode != 10 && mode != 11 && mode != 12 ? 1.0 : (fog < 0.5 ? 0.35 : 0.5 + (fog - 0.5));
  outColor = vec4(col.rgb * light, col.a * alpha);
  if (outColor.a < 0.01) discard;
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "Shader compilation error");
  return s;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "Shader program error");
  return p;
}

// Atlas de iconos (emoji dibujados una vez en un lienzo).
const GLYPHS = new Array(COLS * ROWS).fill("");
UNITS.forEach((u, t) => { GLYPHS[unitSprite(t)] = u.icon; });
BUILDINGS.forEach((b,t) => { GLYPHS[buildingSprite(t)] = b.icon; });
const G_FLAG = 47;
["🚩","💀","🛡️","⭐","🔥"].forEach((icon,i) => { GLYPHS[G_FLAG+i]=icon; });
const G_SKULL = G_FLAG + 1;
const G_SHIELD = G_FLAG + 2;
VILLAGER_JOBS.forEach((job,i) => { GLYPHS[JOB_START+i]=job.icon; });
// Pictograms use bold, high-contrast geometry at the small in-game size.
function drawJobGlyph(ctx, job, cx, cy) {
  ctx.save(); ctx.translate(cx,cy); ctx.scale(CELL/100,CELL/100);
  ctx.lineWidth=8; ctx.lineCap="round"; ctx.lineJoin="round";
  const line=(points,color,width=8)=>{ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();};
  const shape=(points,color)=>{ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();};
  const circle=(x,y,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
  const light="#fff4cf", gold="#ffcd50", green="#a5df81", blue="#a8e4ff", red="#ff906b";
  switch(job){
    case 0: line([[-25,-22],[14,-22],[-20,17],[18,17]],light,9); line([[16,-36],[34,-36],[19,-12],[37,-12]],blue,6); break;
    case 1: circle(-17,-10,16,"#cd9cf5");circle(16,-9,16,"#a77de8");circle(0,17,17,"#e1b0ff");shape([[-4,-24],[0,-37],[22,-34],[10,-20]],green);break;
    case 2: circle(-10,-4,23,red);circle(2,-10,16,"#fbb18b");line([[8,11],[29,30]],light,10);circle(30,24,9,light);circle(24,31,9,light);break;
    case 3: line([[-24,29],[23,-25]],"#e3b577",12);shape([[7,-27],[26,-39],[39,-26],[33,-5],[12,-12]],light);break;
    case 4: circle(-15,13,23,"#bc8829");circle(-15,4,22,gold);circle(15,-9,22,"#d8a039");circle(15,-15,21,"#ffe49a");line([[15,-28],[15,-3]],"#ca961f",6);break;
    case 5: shape([[-32,22],[-24,-4],[-7,-20],[16,-16],[33,5],[29,23]],"#c3d5e4");line([[-29,-27],[8,-30],[32,-13]],light,9);line([[3,-28],[-8,16]],"#d8ab77",9);break;
    case 6: line([[0,30],[0,-30]],gold,7);for(let i=0;i<3;i++){const y=-22+i*16;line([[0,y+5],[-18,y-5]],gold,9);line([[0,y+5],[18,y-5]],light,9);}break;
    case 7: line([[-19,30],[15,-16]],"#e9b56f",12);shape([[-15,-33],[15,-38],[36,-22],[27,-6],[-4,-12]],blue);break;
    case 8: shape([[-30,-29],[0,-37],[30,-29],[25,10],[0,35],[-25,10]],red);shape([[-18,-19],[0,-25],[18,-19],[15,7],[0,21],[-15,7]],light);break;
    case 9: line([[-30,0],[26,0]],blue,12);line([[8,-20],[29,0],[8,20]],light,10);break;
    case 10: line([[-26,-27],[24,25]],light,10);line([[26,-27],[-24,25]],light,10);line([[-30,11],[-10,32]],gold,8);line([[30,11],[10,32]],gold,8);break;
  }
  ctx.restore();
}
function makeAtlas() {
  const c = document.createElement("canvas");
  c.width = CELL * COLS;
  c.height = CELL * ROWS;
  const x = c.getContext("2d");
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = `${Math.round(CELL * 0.72)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  GLYPHS.forEach((g, i) => {
    if (!g) return;
    const cx = (i % COLS) * CELL + CELL / 2, cy = Math.floor(i / COLS) * CELL + CELL / 2 + CELL * 0.04;
    if (i >= JOB_START && i < JOB_START + VILLAGER_JOBS.length) drawJobGlyph(x,i-JOB_START,cx,cy-CELL*.04);
    else x.fillText(g, cx, cy);
  });
  return c;
}

export function createView(canvas, mini, info, handlers = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("This browser does not support WebGL2");
  const W=info.W,H=info.H,N=W*H,hex=Boolean(info.hex);
  const world=(x,y)=>hex?project(x,y):[x,y], logical=(x,y)=>hex?unproject(x,y):[x,y];
  const species=(i,n)=>info.variants?info.variants[i]:resourceVariant(info.seed||1,i,n);
  const cellsOf=(x,y,size)=>footprint(size,hex).map(([dx,dy])=>[x+dx,y+dy]);
  const center=(x,y,size)=>buildingCenter(x,y,size,hex);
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
    terr[i * 4] = t; terr[i * 4 + 1] = Math.round(hashes[i] * 255); terr[i * 4 + 2] = t === T.WOOD ? TREE_START + species(i,9) : t === T.HERD ? ANIMAL_START + species(i,8) : 0; terr[i * 4 + 3] = info.elevation?.[i]??255;
    const c = groundColor(t, hashes[i]);
    let dry = t === T.SAND || t === T.SHORE ? 1 : 0;
    if(t>=T.WOOD&&t<=T.HERD){
      const x=i%W,y=Math.floor(i/W);
      let sand=0,land=0;
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        if(x+dx<0||x+dx>=W||y+dy<0||y+dy>=H)continue;
        const near=terrain[(y+dy)*W+x+dx];
        if(near===T.SAND||near===T.SHORE){sand++;land++;}
        else if(near===T.GRASS)land++;
      }
      dry=land?sand/land:0;
    }
    const sandColor=groundColor(T.SAND,hashes[i]);
    ground[i * 4] = (c[0]*(1-dry)+sandColor[0]*dry) * 255; ground[i * 4 + 1] = (c[1]*(1-dry)+sandColor[1]*dry) * 255; ground[i * 4 + 2] = (c[2]*(1-dry)+sandColor[2]*dry) * 255; ground[i * 4 + 3] = Math.round(dry*255);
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
  const tPaint = tex(gl.LINEAR, gl.RGBA, gl.RGBA8, 1, 1, new Uint8Array([110, 128, 70, 255]));
  let painted = false, groundReady = false;
  const loadPaint = (path, texture, ready, atlas = false) => {
    const img = new Image();
    img.onload = () => {
      if (destroyed) return;
      if (atlas) {
        const ctx = atlasCanvas.getContext("2d");
        // Conserva los cinco símbolos de efectos en sus celdas reservadas.
        for (let i = 0; i < COLS * ART_ROWS; i++) if ((i < G_FLAG || i >= G_FLAG + 5) && (i < JOB_START || i >= JOB_START + VILLAGER_JOBS.length)) {
          const x = i % COLS * CELL, y = Math.floor(i / COLS) * CELL;
          ctx.clearRect(x, y, CELL, CELL);
          ctx.drawImage(img, x, y, CELL, CELL, x, y, CELL, CELL);
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas ? atlasCanvas : img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      ready();
    };
    img.src = new URL("../../img/" + path, import.meta.url).href;
  };
  loadPaint("imperio-sprites-v6.webp", tAtlas, () => { painted = true; }, true);
  loadPaint("imperio-terreno.webp", tPaint, () => { groundReady = true; });

  // ---------- programas ----------
  const pT = program(gl, VS_TERRAIN, FS_TERRAIN);
  const pS = program(gl, VS_SPRITE, FS_SPRITE);
  const uniforms = (program) => {
    const cache = new Map();
    return (name) => { if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name)); return cache.get(name); };
  };
  const uT = uniforms(pT), uS = uniforms(pS);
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
  let wallTiles = new Map(), occupied=new Set();
  let effects = [];       // { k, x, y, tx, ty, t0, dur, owner, size }
  let markers = [];       // { x, y, kind }
  let selection = { group: null, ids: new Set(), building: null };
  let placement = null, pointer = null;
  let speed = 1;
  let destroyed = false;

  function resize() {
    ratio = Math.min(1.6, window.devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    vw = Math.max(1, Math.round(r.width * ratio));
    vh = Math.max(1, Math.round(r.height * ratio));
    if (canvas.width !== vw || canvas.height !== vh) { canvas.width = vw; canvas.height = vh; }
    clampCam();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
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
    wallTiles=new Map();occupied=new Set();
    for(let i=0;i<nb;i++){
      const o=i*8,def=BUILDINGS[blds[o+3]],x=blds[o+1],y=blds[o+2];
      if(def.wall)wallTiles.set(y*W+x,o);
      for(const [q,r] of cellsOf(x,y,def.size))occupied.add(r*W+q);
    }
    if (m.fog) {
      for (let i = 0; i < N; i++) fogBytes[i] = m.fog[i] === 2 ? 255 : m.fog[i] === 1 ? 128 : 0;
      gl.bindTexture(gl.TEXTURE_2D, tFog);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RED, gl.UNSIGNED_BYTE, fogBytes);
      miniDirty = true;
    }
    if (m.tiles) {
      for (let k = 0; k < m.tiles.length; k += 2) terrain[m.tiles[k]] = m.tiles[k+1];
      // A new ruleset can add thousands of deposits at once. Upload the whole
      // texture in two calls, instead of thousands of single-pixel transfers.
      if (m.tiles.length > 256) {
        for (let i=0;i<N;i++) { writeTile(i); miniBase(i); }
        gl.bindTexture(gl.TEXTURE_2D,tTerr);
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,terr);
        gl.bindTexture(gl.TEXTURE_2D,tGround);
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,ground);
      } else for (let k = 0; k < m.tiles.length; k += 2) {
        const i=m.tiles[k], x=i%W,y=Math.floor(i/W);
        writeTile(i);
        gl.bindTexture(gl.TEXTURE_2D,tTerr);
        gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,terr,i*4);
        gl.bindTexture(gl.TEXTURE_2D,tGround);
        gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,ground,i*4);
        miniBase(i);
      }
    }
    const e = m.effects;
    for (let k = 0; k + 7 < e.length; k += 8) {
      const kind = e[k];
      if (kind === EV.SHOT) effects.push({ k: kind, x: e[k + 1], y: e[k + 2], tx: e[k + 3], ty: e[k + 4], t0: now, dur: Math.max(200,320 / speed), owner: e[k + 6], size: e[k + 7] });
      else if (kind === EV.MELEE) effects.push({ k: kind, x: e[k + 3], y: e[k + 4], t0: now, dur: Math.max(180,220 / speed) });
      else if (kind === EV.SPLASH) effects.push({ k: kind, x: e[k + 1], y: e[k + 2], size: e[k + 3], t0: now, dur: Math.max(300,450 / speed) });
      else if (kind === EV.DEATH) effects.push({ k:kind,x:e[k+4],y:e[k+5],type:e[k+3],t0:now,dur:hex?14000:4000 });
      else if (kind === EV.BDEAD) effects.push({ k: kind, x: e[k + 4], y: e[k + 5], size: e[k + 7], t0: now, dur: 9000 });
      else if (kind === EV.BDONE) effects.push({ k: kind, x: e[k+1], y: e[k+2], size: e[k+3], t0: now, dur: 900 });
    }
    if (effects.length > 1500) effects.splice(0, effects.length - 1500);
    if(hex&&effects.length>240){
      let corpses=0;const kept=[];
      for(let j=effects.length-1;j>=0&&kept.length<1800;j--){
        const effect=effects[j];if(effect.k===EV.DEATH&&++corpses>220)continue;kept.push(effect);
      }
      effects=kept.reverse();
    }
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
    data[o] = hex?x+.5*y:x; data[o + 1] = hex?y*HEX_Y:y; data[o + 2] = w; data[o + 3] = h;
    data[o + 4] = cell; data[o + 5] = mode; data[o + 6] = alpha; data[o + 7] = extra;
    data[o + 8] = r; data[o + 9] = g; data[o + 10] = b; data[o + 11] = extra2;
    n++;
  };

  function frame(now) {
    if (destroyed) return;
    if (ratio !== Math.min(1.6, window.devicePixelRatio || 1)) resize();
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
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tAtlas);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tPaint);
    gl.uniform1i(uT("uTerr"), 0); gl.uniform1i(uT("uGround"), 1); gl.uniform1i(uT("uFog"), 2);
    gl.uniform1i(uT("uArt"), 3); gl.uniform1i(uT("uPaint"), 4); gl.uniform1i(uT("uArtReady"), painted && groundReady ? 1 : 0);
    gl.uniform1i(uT("uHex"),hex?1:0);gl.uniform2f(uT("uCam"),...world(cam.x,cam.y)); gl.uniform2f(uT("uView"), vw, vh); gl.uniform2f(uT("uSize"), W, H);
    gl.uniform1f(uT("uZoom"), cam.zoom); gl.uniform1f(uT("uTime"), time); gl.uniform1f(uT("uRatio"), ratio);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // instancias
    n = 0;
    const halfW=vw/ratio/cam.zoom/2+3,halfH=vh/ratio/cam.zoom/2+3;
    const vis=(x,y)=>Math.abs(x-cam.x+(hex?.5*(y-cam.y):0))<halfW&&Math.abs((y-cam.y)*(hex?HEX_Y:1))<halfH;
    if(painted&&groundReady&&cam.zoom>=12){
      const r=hex?halfH/HEX_Y:halfH,q=halfW+(hex?.5*r:0);
      const x0=Math.max(0,Math.floor(cam.x-q)),x1=Math.min(W-1,Math.ceil(cam.x+q));
      const y0=Math.max(0,Math.floor(cam.y-r)),y1=Math.min(H-1,Math.ceil(cam.y+r));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const k=y*W+x,t=terrain[k],h=hashes[k];
        if(!fogBytes[k]||!vis(x+.5,y+.5))continue;
        if(t===T.WOOD){
          const size=1.6+h*.29;
          put(x+.5+(h-.5)*.18,y+.12,size,size,TREE_START+species(k,9),8,1,0,1,1,1,h>.5?-1:1);
        }else if(hex&&t===T.HERD){
          const step=Math.sin(time*1.4+h*17),bob=Math.sin(time*2.2+k)*.036;
          put(x+.5+step*.075,y+.46+bob,.94,.94,ANIMAL_START+species(k,8),12,1,h*11,1,1,1,h>.5?-1:1);
        }else if(hex&&cam.zoom>=18&&(t===T.GRASS||t===T.SAND)&&!occupied.has(k)&&h<.055){
          put(x+.5,y+.48,.57,.57,145+(k%3),12,.78,h*100,1,1,1);
        }
      }
    }
    // ruinas y marcas de muerte (debajo de todo)
    const keep = [];
    for (const f of effects) {
      const age = (now - f.t0) / f.dur;
      if (age >= 1) continue;
      keep.push(f);
      if(f.k===EV.BDEAD&&vis(f.x,f.y))put(f.x,f.y,hex?Math.sqrt(f.size)+.5:f.size,hex?Math.sqrt(f.size)+.5:f.size,hex?142:0,hex?8:7,(1-age)*.9,0,0,0,0);
      else if(f.k===EV.DEATH&&vis(f.x,f.y)){
        const fallen=hex?(UNITS[f.type]?.cat==="cav"||UNITS[f.type]?.mounted?144:143):G_SKULL;
        put(f.x,f.y,hex?1.25:.7,hex?1.05:.7,fallen,5,hex?Math.min(.9,(1-age)*2):(1-age)*.7,0,1,1,1);
      }
    }
    effects = keep;
    // granjas primero (se pisan)
    const bars = [], badges = [], ownership = [];
    if(hex)for(let i=0;i<nb;i++){
      const o=i*8,t=blds[o+3],def=BUILDINGS[t],x=blds[o+1],y=blds[o+2],c=colors[blds[o+4]]||[1,1,1];
      const [cx,cy]=center(x,y,def.size);
      if(!vis(cx,cy))continue;
      const shade=blds[o]===selection.building?[1,.90,.42]:c;
      for(const [q,r] of cellsOf(x,y,def.size))put(q+.5,r+.5,1.01,1.17,0,10,1,0,...shade);
    }

    for (let i = 0; i < nb; i++) {
      const o = i * 8;
      const t = blds[o + 3];
      const d = BUILDINGS[t];
      const s = d.size;
      const [x,y]=center(blds[o+1],blds[o+2],s);
      if (!vis(x, y)) continue;
      const c = colors[blds[o + 4]] || [1, 1, 1];
      const prog = blds[o + 6];
      if (d.key === "granja") put(x, y, hex?2.15:s, hex?1.8:s, buildingSprite(t), 2, 1, Math.min(1, blds[o + 5]), c[0], c[1], c[2], prog);
      if (d.key === "granja") ownership.push([x,y+s*.39,s*.6,c]);
      if (d.key === "granja" && blds[o] === selection.building) put(x, y, s * 1.2, s * 1.2, 0, 6, 1, 0, 1, 0.9, 0.35);
    }
    if(hex)for(const [key,o] of wallTiles){
      const q=key%W,r=Math.floor(key/W),owner=blds[o+4],def=BUILDINGS[blds[o+3]],c=colors[owner]||[1,1,1];
      if(!vis(q+.5,r+.5))continue;
      let connections=0,mask=0;
      for(let k=0;k<6;k++){
        const [dx,dy]=HEX_DIRECTIONS[k],next=wallTiles.get((r+dy)*W+q+dx);
        if(next===undefined||blds[next+4]!==owner)continue;
        connections++;mask|=1<<k;
        if(k>=3)continue;
        const wood=def.key==="empalizada"&&BUILDINGS[blds[next+3]].key==="empalizada";
        const cell=(wood?138:133)+[0,2,1][k];
        const prog=Math.min(blds[o+6],blds[next+6]);
        put(q+.5+dx*.5,r+.5+dy*.5-.12,k===0?1.22:1.08,k===0?.83:1.23,cell,11,1,prog,...c);
      }
      const cell=def.key==="puerta"?137:def.key==="empalizada"?141:136;
      if(def.key==="puerta"||connections!==2||![9,18,36].includes(mask))put(q+.5,r+.36,def.key==="puerta"?1.2:.70,1.1,cell,11,1,blds[o+6],...c);
    }
    for (let i = 0; i < nb; i++) {
      const o = i * 8;
      const t = blds[o + 3];
      const d = BUILDINGS[t];
      if (d.key === "granja") continue;
      const s = d.size;
      const [x,y]=center(blds[o+1],blds[o+2],s);
      if (!vis(x, y)) continue;
      const c = colors[blds[o + 4]] || [1, 1, 1];
      const prog = blds[o + 6], hp = blds[o + 5];
      if (blds[o] === selection.building) put(x, y, s * 1.35, s * 1.35, 0, 6, 1, 0, 1, 0.9, 0.35);
      const wallSize=d.wall?1.2:hex?Math.sqrt(s)*1.14:s, tile=blds[o+1]+blds[o+2]*W;
      const vertical = d.wall && (wallTiles.has(tile-W) || wallTiles.has(tile+W)) && !wallTiles.has(tile-1) && !wallTiles.has(tile+1);
      const cell=vertical && d.key==="empalizada"?76:vertical && d.key==="muralla"?77:buildingSprite(t);
      if(!hex||!d.wall)put(x,y-(d.wall?.15:hex?.16:0),hex&&s===2?2.05:wallSize,hex&&s===2?1.6:wallSize,cell,hex?11:1,1,prog,...c);
      const extent=hex?Math.sqrt(s):s;
      if(!hex||!d.wall)ownership.push([x,y+extent*.31,Math.max(.52,extent*.64),c]);
      if (prog < 1) bars.push([x, y + extent / 2 - 0.15, extent * 0.8, prog, [0.95, 0.8, 0.3]]);
      else if (hp < 0.999) bars.push([x, y + extent / 2 - 0.15, extent * 0.8, hp, hp > 0.5 ? [0.3, 0.85, 0.3] : [0.9, 0.3, 0.2]]);
      if (cam.zoom >= 12 && (prog < 1 || hp < .45)) {
        const smoke = prog >= 1;
        for (let j=0;j<3;j++) {
          const phase = (time * (smoke ? .48 : .9) + j/3 + blds[o]*.17)%1;
          const r = smoke ? .28 + phase*.35 : .13+phase*.22;
          put(x + Math.sin(j*2.4+phase*3)*s*.24, y-s*.12-phase*s*.6, r,r,0,4,(1-phase)*.4,0,smoke ? .33 : .81,smoke ? .31 : .66,smoke ? .28 : .45);
        }
      }
      if (blds[o + 7] > 0) put(x + extent / 2 - 0.25, y - extent / 2 + 0.25, 0.45, 0.45, G_SHIELD, 5, 1, 0, 1, 1, 1);
    }
    // unidades (interpoladas)
    const a = Math.max(0, Math.min(1, (now - snapAt) / snapGap));
    for (let i = 0; i < nu; i++) {
      const o = i * 8;
      const id = units[o];
      let x = ux0[id] + (ux1[id] - ux0[id]) * a;
      let y = uy0[id] + (uy1[id] - uy0[id]) * a;
      if (!vis(x, y)) continue;
      const t = units[o + 3];
      const c = colors[units[o + 4]] || [1, 1, 1];
      const bits = units[o + 7];
      const job = Math.floor(bits / 8192);
      const state = (bits >> 4) & 31;
      const anim = bits & 15;
      const cadence=anim===1?12:anim===2?7:anim===3?10:14;
      const stride = anim === 0 ? 0 : Math.sin(time * cadence + id);
      const facing = Math.cos(units[o + 6]);
      const naval = Boolean(UNITS[t].flags & UF.NAVAL);
      const big = naval ? 1.72 : UNITS[t].cat === "siege" ? 1.5 : UNITS[t].cat === "cav" || t === 17 ? 1.27 : 1.12;
      if (units[o + 4] === me && (selection.ids.has(id) || (t !== 0 && (selection.group === "todos" && !(UNITS[t].flags & UF.NAVAL) || selection.group === UNITS[t].cat)))) {
        put(x, y + 0.31, big * 0.95, big * 0.55, 0, 6, 0.95, 0, 1, 0.93, 0.3);
      }
      if (anim === 1) y -= Math.abs(stride) * (naval ? .04 : .09);
      else if (anim === 4) { x += facing * Math.max(0,stride) * .15; y -= Math.max(0,stride)*.07; }
      else if (anim >= 2) { x += facing * stride * 0.055; y -= Math.abs(stride) * 0.04; }
      if (naval && anim === 1) put(x - facing * .48, y + .24, .8, .25, 0, 4, .34, 0, .8, .94, 1);
      put(x, y - 0.19, big * (1 + stride * 0.025), big, painted && t === 0 ? VILLAGER_START + Math.min(job,10) : unitSprite(t), 0, 1, stride, c[0], c[1], c[2], (1+anim) * (facing < 0 ? -1 : 1));
      ownership.push([x,y+.29,big*.62,c]);
      if (anim === 2 || anim === 3) {
        const phase = (time * 3 + id * .17) % 1;
        put(x + facing * (.25 + phase * .25), y - phase * .32, .12 * (1-phase) + .05, .12, 0, 4, (1-phase) * .65, 0, .78, .7, .45);
      }
      const carry = ((bits >> 9) & 15) - 1;
      if (carry >= 0) { const cc = CARRY_COLORS[carry] || [1, 1, 1]; put(x + 0.3, y - 0.3, 0.24, 0.24, 0, 4, 1, 0, cc[0], cc[1], cc[2]); }
      if (t === 0 && cam.zoom >= 10 && info.players[units[o+4]]?.team === myTeam) {
        const action = VILLAGER_JOBS[job] || VILLAGER_JOBS[0];
        const badgeSize = Math.min(1.45,Math.max(.78,22/cam.zoom));
        badges.push([x,y-big*.72-.14,badgeSize,JOB_START+job,action.color,state===3]);
      }
      const hp = units[o + 5];
      if (hp < 0.999 && hp > 0) bars.push([x, y - big / 2 - 0.12, 0.7, hp, hp > 0.5 ? [0.3, 0.85, 0.3] : [0.9, 0.3, 0.2]]);
    }
    // Owner colors remain visible against the artwork and terrain at any zoom.
    for (const [x,y,w,c] of ownership) {
      const thick=Math.max(.13,2.5/cam.zoom);
      put(x,y,w+.07,thick+.055,0,3,.92,0,.06,.07,.07);
      put(x,y,w,thick,0,3,1,0,...c);
    }
    // barras de vida y obra
    for (const [x, y, w, f, c] of bars) {
      put(x, y, w + 0.06, 0.13, 0, 3, 0.85, 0, 0.05, 0.05, 0.05);
      put(x - (w * (1 - f)) / 2, y, w * f, 0.09, 0, 3, 1, 0, c[0], c[1], c[2]);
    }
    // Task badges are drawn in the same GPU batch, above health bars and units.
    for (const [x,y,s,cell,color,returning] of badges) {
      put(x,y,s,s,cell,9,.96,0,...color);
      if (returning) put(x+s*.29,y+s*.32,.16,.16,0,4,.92,0,.95,.95,.92);
    }
    // proyectiles y golpes
    for (const f of effects) {
      const age = (now - f.t0) / f.dur;
      if (f.k === EV.SHOT) {
        const x = f.x + (f.tx - f.x) * age, y = f.y + (f.ty - f.y) * age - Math.sin(age * Math.PI) * 0.6;
        if (!vis(x, y)) continue;
        const big = f.size > 0 && f.owner >= 0 ? 0.32 : 0.16;
        put(x, y, big, big, 0, 4, 1, 0, 0.12, 0.1, 0.08);
        const dx=f.tx-f.x,dy=f.ty-f.y;
        for(let j=1;j<=2;j++) put(x-dx*.018*j,y-dy*.018*j,big*(1-j*.22),big*.65,0,4,.7-j*.19,0,.94,.74,.31);
      } else if (f.k === EV.MELEE) {
        if (vis(f.x, f.y)) {
          put(f.x,f.y,.65+age*.45,.65+age*.45,0,6,1-age,0,1,.9,.55);
          for(let j=0;j<4;j++){const ang=j*1.57+f.t0*.01,r=.15+.43*age;put(f.x+Math.cos(ang)*r,f.y+Math.sin(ang)*r,.10,.10,0,4,1-age,0,1,.88,.4);}
        }
      } else if (f.k === EV.BDONE) {
        if (vis(f.x,f.y)) { const r=f.size*(.85+age*.7);put(f.x,f.y,r,r,0,6,1-age,0,.5,1,.72); for(let j=0;j<6;j++){const ang=j*1.047;put(f.x+Math.cos(ang)*r*.35,f.y+Math.sin(ang)*r*.35-age*.5,.19,.19,0,4,1-age,0,.98,.83,.43);} }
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
    if (placement !== null && pointer) {
      const [wx,wy]=screenToWorld(...pointer),size=BUILDINGS[placement].size;
      const [x,y]=hex?buildingAnchor(wx,wy,size):buildingAnchor(Math.floor(wx),Math.floor(wy),size,false),cells=cellsOf(x,y,size);
      let free=cells.every(([q,r])=>q>=1&&r>=1&&q<W-1&&r<H-1&&fogBytes[r*W+q]&&[T.GRASS,T.SAND,T.SHORE].includes(terrain[r*W+q])&&!occupied.has(r*W+q));
      if(free&&BUILDINGS[placement].key==="muelle"){
        free=cells.some(([q,r])=>{
          for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
            if(hex&&Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dx+dy))>2)continue;
            if(q+dx>=1&&r+dy>=1&&q+dx<W-1&&r+dy<H-1&&[T.WATER,T.FISH].includes(terrain[(r+dy)*W+q+dx]))return true;
          }
          return false;
        });
      }
      const color=free?[.35,.92,.58]:[1,.27,.16],[cx,cy]=center(x,y,size);
      if(hex)for(const [q,r] of cells)put(q+.5,r+.5,1.01,1.17,0,10,.85,0,...color);
      else put(cx,cy,size,size,0,3,.24,0,...color);
      const extent=hex?Math.sqrt(size)*1.14:size;
      put(cx,cy,hex&&size===2?2.05:extent,extent,buildingSprite(placement),hex?11:1,.72,.8,...color);
    }
    gl.useProgram(pS);
    gl.bindVertexArray(vaoS);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * FLOATS);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tAtlas);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tFog);
    gl.uniform1i(uS("uAtlas"), 0); gl.uniform1i(uS("uFog"), 1);
    gl.uniform1i(uS("uPainted"), painted ? 1 : 0);
    gl.uniform1i(uS("uHex"),hex?1:0);gl.uniform2f(uS("uCam"),...world(cam.x,cam.y)); gl.uniform2f(uS("uView"), vw, vh); gl.uniform2f(uS("uSize"), W, H);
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
    const sx=mw/(hex?W+.5*H:W),sy=mh/(hex?H*HEX_Y:H),miniXY=(x,y)=>{const [px,py]=world(x,y);return [px*sx,py*sy];};
    mctx.imageSmoothingEnabled=false;
    mctx.clearRect(0,0,mw,mh);
    if(hex){
      mctx.setTransform(sx,0,sx*.5,sy*HEX_Y,0,0);mctx.drawImage(miniCanvas,0,0,W,H);mctx.resetTransform();
    }else mctx.drawImage(miniCanvas,0,0,mw,mh);
    for (let i = 0; i < nb; i++) {
      const o = i * 8;
      const s = BUILDINGS[blds[o + 3]].size;
      const c = info.players[blds[o + 4]]?.color || "#fff";
      mctx.fillStyle = c;
      if(hex){for(const [q,r] of cellsOf(blds[o+1],blds[o+2],s)){const [px,py]=miniXY(q+.5,r+.5);mctx.fillRect(px-1,py-1,Math.max(2,sx),Math.max(2,sy));}}
      else mctx.fillRect(blds[o+1]*sx,blds[o+2]*sy,Math.max(2,s*sx),Math.max(2,s*sy));
    }
    const dot = Math.max(1.5, 1.2 * sx);
    for (let i = 0; i < nu; i++) {
      const o = i * 8;
      mctx.fillStyle = info.players[units[o + 4]]?.color || "#fff";
      const [px,py]=miniXY(units[o+1],units[o+2]);mctx.fillRect(px-dot/2,py-dot/2,dot,dot);
    }
    for (const m of markers) {
      mctx.strokeStyle = "#fff"; mctx.lineWidth = 2 * ratio;
      const [px,py]=miniXY(m.x,m.y);mctx.beginPath();mctx.arc(px,py,5*ratio,0,Math.PI*2); mctx.stroke();
    }
    const hw = vw / ratio / cam.zoom / 2, hh = vh / ratio / cam.zoom / 2;
    mctx.strokeStyle = "rgba(255,255,255,0.9)"; mctx.lineWidth = 1.5 * ratio;
    const [px,py]=miniXY(cam.x,cam.y);mctx.strokeRect(px-hw*sx,py-hh*sy,hw*2*sx,hh*2*sy);
  }

  // ---------- entrada: arrastrar, rueda, pellizco, toques ----------
  const pointers = new Map();
  let drag = null, pinch = null, moved = 0;
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function screenToWorld(px, py) {
    const [dx,dy]=logical((px-vw/ratio/2)/cam.zoom,(py-vh/ratio/2)/cam.zoom);
    return [cam.x+dx,cam.y+dy];
  }
  function entity(kind, id) {
    const list = kind === "unit" ? units : blds;
    const count = kind === "unit" ? nu : nb;
    for (let i = 0; i < count; i++) {
      const o = i * 8;
      if (list[o] === id) return { kind, id, x: list[o + 1], y: list[o + 2], type: list[o + 3], owner: list[o + 4], hp: list[o + 5], progress: list[o + 6], job: kind === "unit" && list[o+3] === 0 ? Math.floor(list[o+7]/8192) : null };
    }
    return null;
  }
  function pick(x, y) {
    let closest = -1, distance = Math.max(0.6, 10 / cam.zoom);
    const a = Math.max(0, Math.min(1, (performance.now() - snapAt) / snapGap));
    for (let i = 0; i < nu; i++) {
      const o = i * 8, id = units[o];
      const dx=ux0[id]+(ux1[id]-ux0[id])*a-x,dy=uy0[id]+(uy1[id]-uy0[id])*a-.16-y;
      const d=Math.sqrt(hex?hexDist2(dx,dy):dx*dx+dy*dy);
      if (d < distance) { distance = d; closest = id; }
    }
    if (closest >= 0) return entity("unit", closest);
    const [q,r]=tileAt(hex,x,y);
    for(let i=nb-1;i>=0;i--){
      const o=i*8,s=BUILDINGS[blds[o+3]].size;
      if(cellsOf(blds[o+1],blds[o+2],s).some(([a,b])=>a===q&&b===r))return entity("building",blds[o]);
    }
    if(q<0||r<0||q>=W||r>=H)return null;
    const tile=r*W+q;
    return fogBytes[tile]?{kind:"terrain",type:terrain[tile],x:q+.5,y:r+.5,variant:species(tile,terrain[tile]===T.WOOD?9:8),elevation:info.elevation?.[tile]}:null;
  }
  const onDown = (e) => {
    if (e.button !== 0) return;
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
    pointer = local(e);
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, local(e));
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      cam.zoom = pinch.zoom * d / Math.max(10, pinch.d);
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const [dx,dy]=logical((mid[0]-pinch.mid[0])/cam.zoom,(mid[1]-pinch.mid[1])/cam.zoom);
      cam.x=pinch.cx-dx;cam.y=pinch.cy-dy;
      moved = 99;
      clampCam();
    } else if (drag) {
      const p = local(e);
      const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1];
      moved = Math.max(moved, Math.hypot(dx, dy));
      const [qx,ry]=logical(dx/cam.zoom,dy/cam.zoom);
      cam.x=drag.cx-qx;cam.y=drag.cy-ry;
      clampCam();
    }
  };
  const onUp = (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (p && moved < 6 && drag && e.type === "pointerup") handlers.onTap?.(...screenToWorld(p[0],p[1]),e.shiftKey,p);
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
    const [dx,dy]=logical((p[0]-vw/ratio/2)/cam.zoom,(p[1]-vh/ratio/2)/cam.zoom);
    cam.x=wx-dx;cam.y=wy-dy;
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
    if(keys.has("ArrowUp")||keys.has("w")){const [dx,dy]=logical(0,-s);cam.x+=dx;cam.y+=dy;}
    if(keys.has("ArrowDown")||keys.has("s")){const [dx,dy]=logical(0,s);cam.x+=dx;cam.y+=dy;}
    if (keys.has("+")) cam.zoom *= 1.04;
    if (keys.has("-")) cam.zoom /= 1.04;
    if (keys.size) clampCam();
  }, 1000 / 60);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  const onContext = (e) => { e.preventDefault(); handlers.onCommand?.(...screenToWorld(...local(e))); };
  canvas.addEventListener("contextmenu", onContext);
  const onLeave = () => { pointer = null; };
  canvas.addEventListener("pointerleave", onLeave);
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  // minimapa: tocar o arrastrar mueve la cámara (o elige objetivo, si la pantalla lo pide)
  let miniDrag = false;
  const miniPoint = (e) => {
    const r = mini.getBoundingClientRect();
    return logical((e.clientX-r.left)/r.width*(hex?W+.5*H:W),(e.clientY-r.top)/r.height*(hex?H*HEX_Y:H));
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
    pick, entity,
    setSelection(group, ids, building) { selection = { group, ids: new Set(ids), building }; },
    setPlacement(type) { placement = type; },
    centerOn(x, y, zoom) { cam.x = x; cam.y = y; if (zoom) cam.zoom = zoom; clampCam(); },
    zoomBy(f) { cam.zoom *= f; clampCam(); },
    camera: () => ({ ...cam }),
    setMarkers(list) { markers = list.map((m) => ({ ...m, color: m.color || [1, 0.3, 0.2] })); },
    myTeam,
    destroy() {
      destroyed = true;
      resizeObserver.disconnect();
      clearInterval(keyTimer);
      keyTimer = null;
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContext);
      canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      if (mini) {
        mini.removeEventListener("pointerdown", onMiniDown);
        mini.removeEventListener("pointermove", onMiniMove);
        mini.removeEventListener("pointerup", onMiniUp);
        mini.removeEventListener("pointercancel", onMiniUp);
      }
      for (const t of [tTerr, tGround, tFog, tAtlas, tPaint]) gl.deleteTexture(t);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
