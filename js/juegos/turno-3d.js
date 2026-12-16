// Calles, cubiertas y viviendas en WebGL. Los personajes y objetos son sprites.
import { BARRIER_HEIGHT, BUILDING_TYPES, FLOOR_LIMIT, HOUSE_HEIGHT, LOW_HEIGHT, SIZE, cell, distance } from "./turno-ciudad.js";
import { STREET_MODELS } from "./turno-calle.js";
import { eyeHeight } from "./turno-mundo.js";
import { COMBO_VALUES } from "./turno-mejoras.js";
import { boost, itemInfo } from "./turno-inventario.js";
import { FLOOR_THEMES, FURNITURE, floorLayout, floorTheme } from "./turno-interiores.js";
import { flightAt, floorCap, floorMesh, stairPoint, storeyHouse } from "./turno-pisos.js";
import { eventMarker } from "./turno-misiones.js";
import { CELL_COUNT, EVAC_RADIUS, EVAC_SECONDS, GEAR, STRUCTURES, TYPES, WALL_SIZES } from "./turno-reglas.js";
import { FRAMES, SPRITES, TILES_X, TILES_Y, floorLabels, makeAtlas } from "./turno-arte.js";
import { CARS, PEOPLE } from "./turno-trafico.js";

const FOCAL = 1.22;
const DEPTH_SCALE = 1.00026;
const DEPTH_OFFSET = 0.115;
const VERTEX = `
attribute vec3 a_position;
attribute vec2 a_uv;
attribute vec3 a_color;
attribute float a_material;
uniform vec3 u_eye;
uniform vec4 u_direction;
uniform float u_aspect;
varying vec2 v_uv;
varying vec3 v_color;
varying vec3 v_position;
varying float v_material;
varying float v_depth;
varying vec2 v_lens;
void main() {
  vec3 p = a_position - u_eye;
  float front = dot(p.xz, u_direction.xy);
  float side = dot(p.xz, vec2(-u_direction.y, u_direction.x));
  float up = p.y * u_direction.z - front * u_direction.w;
  float depth = front * u_direction.z + p.y * u_direction.w;
  gl_Position = vec4(side * ${FOCAL} / u_aspect, up * ${FOCAL}, depth * ${DEPTH_SCALE} - ${DEPTH_OFFSET}, depth);
  v_uv = a_uv;
  v_color = a_color;
  v_position = a_position;
  v_material = a_material;
  v_depth = depth;
  v_lens = vec2(side, up);
}`;

const FRAGMENT = `
precision mediump float;
uniform sampler2D u_atlas;
uniform float u_power;
uniform float u_haze;
uniform float u_flash;
varying vec2 v_uv;
varying vec3 v_color;
varying vec3 v_position;
varying float v_material;
varying float v_depth;
varying vec2 v_lens;
void main() {
  vec3 rgb;
  float glow = 0.0;
  if (abs(v_material - 3.0) < 0.25) {
    vec4 sampleColor = texture2D(u_atlas, v_uv);
    if (sampleColor.a < 0.48) discard;
    rgb = sampleColor.rgb * v_color;
    glow = 0.30;
  } else if (v_material > 10.5) {
    float level = fract(v_uv.y);
    float window = step(.31, level) * (1.0 - step(.74, level));
    rgb = mix(v_color * .925, vec3(.20, .32, .39), window);
    glow = .14 * window;
  } else {
    vec2 px = floor(fract(v_uv) * 32.0) / 32.0;
    float grit = fract(sin(dot(px + floor(v_position.xz), vec2(17.31, 51.73))) * 175.13);
    rgb = v_color * (0.85 + grit * 0.19);
    if (v_material < 0.5 || abs(v_material - 5.0) < 0.25) {
      if (px.x < 0.033 || px.y < 0.033) rgb *= 0.83;
      if (v_material > 4.5 && abs(px.y - .5) < 0.021 && px.x > .18 && px.x < .71) rgb = vec3(0.56, 0.43, 0.21);
      if (px.y > .91 && px.x < .65 && px.x > .52) rgb *= 1.32;
    } else if (v_material < 1.5) {
      float floorY = fract(v_position.y * 0.65);
      if (px.x < 0.064 || floorY < .068) rgb *= .72;
      if (v_position.y > 0.75 && floorY > 0.29 && floorY < 0.77 && px.x > .15 && px.x < .83) {
        float on = step(0.47, fract(sin(dot(floor(v_position.xyz * vec3(1.0, .65, 1.0)), vec3(19.12, 37.28, 65.33))) * 31.9));
        rgb = mix(vec3(.088, .127, .205), vec3(.95, .61, .31), on * .63 * u_power);
        if (abs(px.x - .5) < .042 || abs(floorY - .56) < .03) rgb *= .46;
        glow = on * 0.34;
      }
      if (v_position.y > 1.70 && v_position.y < 1.78) {
        rgb = v_color * 1.36 + vec3(.05, .03, .04);
        glow = .42 * u_power;
      }
    } else if (v_material < 2.5) {
      if (px.x < .04 || px.y < .04) rgb *= .50;
      if (px.x > .20 && px.x < .27 && px.y > .20 && px.y < .27) rgb *= 1.42;
    } else if (abs(v_material - 4.0) < 0.25) {
      rgb *= .81 + .25 * step(0.50, fract(v_position.z * 1.55 + px.x * .35));
      glow = .2;
    } else if (abs(v_material - 6.0) < 0.25) {
      rgb *= .65 + grit * .62;
    } else if (abs(v_material - 7.0) < 0.25) {
      if (fract(px.x * 5.0 + px.y * 3.0) > .5) rgb *= .37;
      glow = .15;
    } else if (v_material > 9.5) {
      rgb = v_color * (.77 + .69 * step(.93, fract(v_uv.x * .45 + v_uv.y * .3)));
      glow = .18;
    } else if (v_material > 8.5) {
      rgb = v_color;
      glow = 0.92;
    } else {
      if (px.x < .05 || px.y < .05) rgb *= .61;
      if (v_position.y < .24) rgb = v_color * .53;
      if (abs(v_position.y - 1.48) < .045) {
        rgb = v_color * 1.45;
        glow = .48;
      }
    }
  }
  float frontLight = 0.49 + glow + 0.57 / (1.0 + max(v_depth, 0.0) * 0.11);
  float power = mix(.55, 1.0, u_power);
  if (v_material > 7.5) power = mix(.76, 1.0, u_power);
  float beam = 0.0;
  if (u_flash > 0.0 && v_depth < 28.0) {
    beam = (1.0 - smoothstep(.12, .44, length(v_lens) / max(.13, v_depth))) * (1.0 - smoothstep(7.0, 28.0, v_depth));
  }
  float fog = mix(smoothstep(20.0, 237.0, v_depth) * .89, smoothstep(8.0, 55.0, v_depth) * .97, u_haze);
  vec3 air = mix(vec3(0.044, 0.055, 0.12), vec3(.21, .22, .37), u_power);
  vec3 light = rgb * (frontLight * power + beam * vec3(.63, .55, .45));
  gl_FragColor = vec4(mix(light, mix(air, vec3(.31, .39, .46), u_haze), fog), abs(v_material - 10.0) < .25 ? .53 : 1.0);
}`;

const SKY_VERTEX = `
attribute vec2 a_corner;
varying vec2 v_sky;
void main() {
  gl_Position = vec4(a_corner, 1.0, 1.0);
  v_sky = a_corner * 0.5 + 0.5;
}`;

const SKY_FRAGMENT = `
precision mediump float;
varying vec2 v_sky;
uniform vec2 u_view;
uniform float u_power;
void main() {
  vec2 p = floor(v_sky * 120.0) / 120.0;
  float height = clamp(p.y + u_view.y * .49, 0.0, 1.0);
  vec3 high = vec3(.10, .10, .28);
  vec3 low = vec3(.98, .40, .42);
  vec3 col = mix(low, high, smoothstep(.23, .77, height));
  float moonX = fract(.22 + u_view.x / 6.2831);
  if (distance(vec2((p.x - moonX) * 1.35, height), vec2(0.0, .63)) < .055) col = vec3(1.0, .78, .59);
  float star = fract(sin(dot(p * 120.0, vec2(13.74, 78.61))) * 1861.53);
  if (star > .995 && height > .67) col += vec3(.42, .37, .31) * (.7 + height);
  if (height > .37 && height < .54 && fract(height * 78.0 + smoothstep(.13,.85,p.x) * .6) < .15) {
    col = mix(col, vec3(.96,.37,.45), .2);
  }
  gl_FragColor = vec4(col * mix(.42, 1.0, u_power), 1.0);
}`;

const WHITE = [1, 1, 1];
const STRIDE = 9;
const CITY_CHUNK = 28;
const WINDOW_DETAIL = 72;

function link(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function quad(out, corners, color, material, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
  for (const i of [0, 1, 2, 0, 2, 3]) out.push(...corners[i], ...uv[i], ...color, material);
}

const square = (x, z, elevation, inset = 0) =>
  [[x + inset, elevation, z + inset], [x + 1 - inset, elevation, z + inset],
    [x + 1 - inset, elevation, z + 1 - inset], [x + inset, elevation, z + 1 - inset]];

function boxAt(list, x, z, radius, bottom, top, color, material) {
  const inset = .5 - radius;
  const floor = square(x - .5, z - .5, bottom, inset);
  const roof = square(x - .5, z - .5, top, inset);
  quad(list, roof, color, material);
  for (let a = 0; a < 4; a++) {
    const b = (a + 1) % 4;
    quad(list, [floor[a], floor[b], roof[b], roof[a]], color, material);
  }
}

function objectPoint(p, x, y, z) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return [p.x + c * x - s * z, y, p.z + s * x + c * z];
}

function cuboid(list, p, back, front, left, right, bottom, top, color, material) {
  const corners = [[back,left], [front,left], [front,right], [back,right]];
  const floor = corners.map(([x,z]) => objectPoint(p,x,bottom,z));
  const roof = corners.map(([x,z]) => objectPoint(p,x,top,z));
  quad(list, roof, color, material);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(list, [floor[i], floor[j], roof[j], roof[i]], color.map((v) => v * (i % 2 ? .86 : 1)), material);
  }
}

function carMesh(solids, glass, v, inside, now, steady) {
  const type = CARS[v.kind];
  const length = type.length / 2, width = type.width / 2;
  const hood = type.height > 2 ? 1.06 : .91;
  const freshHit = now - v.hitAt < .18;
  const tint = (freshHit && !steady ? 1.20 : .53 + .47 * v.hp / 100);
  const body = type.color.map((c) => c * tint);
  cuboid(solids, v, -length, length, -width, width, .31, hood, body, 8);
  for (const a of [-.66 * length, .63 * length]) for (const b of [-1, 1]) {
    cuboid(solids, v, a - .28, a + .28, b * width - .14, b * width + .14, .03, .55, [.105,.122,.16], 8);
  }
  for (const b of [-.73 * width, .73 * width]) {
    cuboid(solids, v, length - .08, length + .04, b - .15, b + .15, hood - .21, hood - .05, v.hp ? [.96,.91,.68] : [.30,.29,.27], 9);
    cuboid(solids, v, -length - .03, -length + .08, b - .14, b + .14, hood - .22, hood - .09, v.hp ? [.81,.19,.26] : [.37,.21,.23], 9);
  }
  if (inside) return;
  const back = -.62 * length, front = .39 * length;
  const radius = width * .83;
  cuboid(solids, v, back, front, -radius, radius, type.height - .08, type.height, body, 8);
  for (const a of [back, front]) for (const b of [-radius, radius]) {
    cuboid(solids, v, a - .055, a + .055, b - .045, b + .045, hood, type.height, body, 8);
  }
  if (v.hp < 34) {
    for (let i = 0; i < 4; i++) {
      const drift = (i * .25 + (steady ? 0 : now * .54)) % 1;
      const [x, y, z] = objectPoint(v, length * .71 + drift * .24, hood + .20 + drift * 1.26, drift * .42);
      const color = v.hp ? [.34,.39,.43] : [.22,.24,.29];
      boxAt(solids, x, z, .07 + drift * .14, y, y + .13 + drift * .14, color, 6);
    }
  }
  if (!v.hp) return;
  for (const side of [-1, 1]) {
    const z = side * radius;
    quad(glass, [[back,hood,z], [front,hood,z], [front,type.height - .07,z], [back,type.height - .07,z]].map((p) => objectPoint(v, ...p)), [.38,.62,.74], 10);
  }
  for (const a of [front, back]) {
    quad(glass, [[a,hood,-radius], [a,hood,radius], [a,type.height - .07,radius], [a,type.height - .07,-radius]].map((p) => objectPoint(v, ...p)), [.38,.62,.74], 10);
  }
}

function ring(list, p, radius, color, width = .06, height = .026) {
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI / 10;
    const b = (i + 1) * Math.PI / 10;
    const at = (r, angle) => [p.x + Math.cos(angle) * r, height, p.z + Math.sin(angle) * r];
    quad(list, [at(radius, a), at(radius, b), at(radius - width, b), at(radius - width, a)], color, 9);
  }
}

function groundQuad(vertices, ax, az, bx, bz, width, y, color, material = 0) {
  const length = Math.hypot(bx - ax, bz - az);
  if (length < .02) return;
  const dx = -(bz - az) / length * width / 2, dz = (bx - ax) / length * width / 2;
  quad(vertices, [[ax+dx,y,az+dz], [ax-dx,y,az-dz], [bx-dx,y,bz-dz], [bx+dx,y,bz+dz]], color, material,
    [[0,0], [width,0], [width,length], [0,length]]);
}

function face(vertices, wall, base, top, color, material, offset = 0, storyScale = 1) {
  if (top <= base) return;
  const { ax, az, bx, bz } = wall;
  const length = Math.hypot(bx - ax, bz - az);
  const dx = -(bz - az) / length * offset, dz = (bx - ax) / length * offset;
  quad(vertices, [[ax+dx,base,az+dz], [bx+dx,base,bz+dz], [bx+dx,top,bz+dz], [ax+dx,top,az+dz]], color, material,
    [[0,base * storyScale], [length,base * storyScale], [length,top * storyScale], [0,top * storyScale]]);
}

function fieldDoor(list, h, door) {
  const wall = h.doorWall;
  for (const side of [-1, 1]) {
    if (!door.hp) {
      face(list, wall, .021, .16, [.38,.26,.22], 7, side * .045);
      continue;
    }
    face(list, wall, .022, wall.lintel, door.reinforced ? [.29,.46,.46] : [.55,.33,.28], 7, side * .045);
    for (const y of (door.reinforced ? [.39, .93, 1.46] : [.93])) {
      face(list, wall, y, y + .065, door.reinforced ? [.52,.72,.65] : [.83,.58,.42], 8, side * .065);
    }
  }
}

function flatTriangle(list, triangle, height, color, kind) {
  for (const [x, z] of triangle) list.push(x, height, z, x, z, ...color, kind);
}

function stairMesh(list, s, base) {
  const axis = { ...s, yaw: Math.atan2(s.dz, s.dx) };
  const step = s.run / s.steps;
  for (let i = 0; i < s.steps; i++) {
    const h = base + s.rise * (i + 1) / s.steps;
    const a = i * step;
    cuboid(list, axis, a, a + step, -s.width / 2, s.width / 2, base, h, [.54,.48,.42], 8);
    cuboid(list, axis, a, a + .047, -s.width / 2, s.width / 2, h - .035, h + .003, [.68,.56,.34], 8);
    for (const b of [-s.width / 2, s.width / 2]) {
      if (i % 4 === 0) cuboid(list, axis, a, a + .045, b - .04, b + .04, h, h + .67, [.33,.48,.50], 8);
    }
  }
  for (const b of [-s.width / 2, s.width / 2]) {
    const a = base + .74, end = a + s.rise;
    const rail = (x, y, z) => objectPoint(axis, x, y, z);
    quad(list, [rail(0, a, b - .03), rail(s.run, end, b - .03), rail(s.run, end, b + .03), rail(0, a, b + .03)], [.31,.68,.62], 9);
    quad(list, [rail(0, a - .05, b), rail(s.run, end - .05, b), rail(s.run, end, b), rail(0, a, b)], [.25,.55,.53], 9);
  }
}

const MATERIALS = {
  wood: [.53,.36,.25], dark: [.18,.22,.29], steel: [.43,.51,.57], ceramic: [.77,.76,.68],
  glass: [.26,.45,.52], green: [.22,.49,.34],
};

function furnishMesh(vertices, prop, layout) {
  const spec = FURNITURE[prop.kind];
  const base = layout.y + (layout.storey ? .004 : .043);
  for (const [a, b, c, d, bottom, top, paint] of spec.pieces) {
    const color = layout.info[paint] || MATERIALS[paint];
    cuboid(vertices, prop, a, b, c, d, base + bottom, base + top, color, paint === "glow" ? 9 : 8);
  }
  if (prop.kind === "shelf") {
    for (const h of [.68, 1.20]) for (const side of [-1, 1]) {
      for (let column = 0; column < 7; column++) {
        const x = -.92 + column * .268;
        const tint = column % 3 ? layout.info.accent : layout.info.glow;
        const edge = side * .29;
        cuboid(vertices, prop, x, x + .18, edge - .08, edge + .08, base + h, base + h + .19 + (column % 3) * .038, tint, 8);
      }
    }
  }
  if (prop.kind === "car") for (const side of [-1, 1]) {
    cuboid(vertices, prop, -2.08, 2.08, side * .99 - .023, side * .99 + .023, base, base + .005, layout.info.glow, 9);
    for (const wheel of [-1.23, 1.15]) {
      cuboid(vertices, prop, wheel - .30, wheel + .30, side * .80 - .11, side * .80 + .11, base + .02, base + .55, MATERIALS.dark, 8);
    }
  }
}

function interiorWalls(vertices, house, layout) {
  const { storey, y, info } = layout;
  const top = floorCap(house, storey) + .018;
  const surface = info.floor.map((channel) => channel * .64 + .22);
  let plaque = null;
  for (const w of house.facades) {
    const inset = w.thickness / 2 + .017;
    if (w.glass) {
      face(vertices, w, y, y + w.sill, surface, 8, inset);
      face(vertices, w, storey ? Math.min(y + 2.48, top - .148) : w.lintel, top, surface, 8, inset);
      face(vertices, w, y + w.sill - .045, y + w.sill + .035, info.accent, 8, inset + .025);
      continue;
    }
    const low = w.kind === "door" && !storey ? w.lintel : y;
    face(vertices, w, low, top, surface, 8, inset);
    if (low === y) face(vertices, w, y + .76, y + .85, info.accent, 8, inset + .014);
    const dx = w.bx - w.ax, dz = w.bz - w.az, length = Math.hypot(dx, dz);
    if (w.kind !== "stone" || length < 1.62) continue;
    const at = Math.max(.75, Math.min(length - .75,
      ((layout.access.x - w.ax) * dx + (layout.access.z - w.az) * dz) / length));
    const p = { x: w.ax + (dx * at - dz * (inset + .018)) / length, z: w.az + (dz * at + dx * (inset + .018)) / length };
    const span = distance(layout.access, p);
    if (!plaque || span < plaque.distance) plaque = { ...p, yaw: Math.atan2(-dx, dz), distance: span };
  }
  if (plaque) {
    billboard(vertices, plaque, plaque.yaw, 1.34, .68, SPRITES.floorLabel + floorLabels.indexOf(layout.type), WHITE, y + 1.34);
    if (storey) billboard(vertices, plaque, plaque.yaw, .55, .55, SPRITES.floorNumber + storey, WHITE, y + 1.89);
  }
}

function meshGrid(batches, side, band, detail) {
  const bins = new Map();
  return (x, y, z) => {
    const column = Math.floor(x / side), row = Math.floor(z / side);
    const key = `${column},${Math.floor(y / band)},${row}`;
    let batch = bins.get(key);
    if (!batch) {
      batch = { vertices: [], detail, cx: (column + .5) * side, cz: (row + .5) * side };
      bins.set(key, batch);
      batches.push(batch);
    }
    return batch.vertices;
  };
}

function storeyMesh(h, level) {
  const vertices = [];
  const batches = [{ vertices }];
  const chunk = meshGrid(batches, 7, h.deck);
  const layout = floorLayout(h, level);
  const incoming = flightAt(h, level - 1), outgoing = flightAt(h, level);
  const base = level ? layout.y : .039;
  const holes = incoming ? floorMesh(h.roof, incoming) : h.roof;
  const material = layout.type === "garage" ? 8 : ["office","hotel","studio"].includes(layout.type) ? 6 : 2;
  for (const triangle of holes) {
    flatTriangle(vertices, triangle, base, layout.info.floor, material);
    if (level) flatTriangle(vertices, triangle, base - .14, [.38,.42,.46], 2);
  }
  interiorWalls(vertices, h, layout);
  if (outgoing) stairMesh(vertices, outgoing, base);
  for (const prop of layout.props) furnishMesh(chunk(prop.x, base, prop.z), prop, layout);

  const cap = floorCap(h, level);
  const light = (p, yaw) => {
    cuboid(vertices, { ...p, yaw }, -.47, .47, -.125, .125, cap - .082, cap - .027, layout.info.glow, 9);
  };
  const heading = outgoing || incoming;
  const yaw = heading ? Math.atan2(heading.dz, heading.dx) : 0;
  light(layout.access, yaw);
  for (let i = 2; i < layout.spots.length && i < 30; i += 9) light(layout.spots[i], yaw);
  return batches;
}

function windowBands(h, w, visit) {
  for (let level = 1; level < h.floors; level++) {
    const y = level * h.deck;
    visit(y, y + w.sill, Math.min(y + 2.48, floorCap(h, level) - .13));
  }
}

function city(map) {
  const vertices = [];
  const batches = [{ vertices }];
  const closeWindows = [];
  const distantWindows = [];
  const chunk = meshGrid(batches, CITY_CHUNK, 12);
  const detailed = meshGrid(closeWindows, CITY_CHUNK, 12, "close");
  const skyline = meshGrid(distantWindows, CITY_CHUNK, 12, "distant");
  quad(vertices, [[0,-.018,0], [SIZE,-.018,0], [SIZE,-.018,SIZE], [0,-.018,SIZE]], [.31,.40,.35], 6,
    [[0,0], [SIZE,0], [SIZE,SIZE], [0,SIZE]]);
  for (const triangle of map.waterMesh) flatTriangle(vertices, triangle, -.005, [.21,.44,.57], 4);
  for (const [width, path] of map.roads) for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i];
    const length = Math.hypot(bx - ax, bz - az);
    if (length < .08) continue;
    if (width >= 5) groundQuad(vertices, ax, az, bx, bz, width + 3.1, .006, [.53,.54,.55], 0);
    groundQuad(vertices, ax, az, bx, bz, width, .012, width < 5 ? [.45,.46,.44] : [.28,.31,.36]);
    if (width >= 11) for (let at = 1; at + 1.7 < length; at += 5.4) {
      const dx = (bx - ax) / length, dz = (bz - az) / length;
      groundQuad(vertices, ax + dx * at, az + dz * at, ax + dx * (at + 1.65), az + dz * (at + 1.65), .12, .025, [.76,.65,.40], 8);
    }
  }
  for (const house of map.houses) {
    const shade = BUILDING_TYPES[house.kind].color;
    const roof = house.roofY || house.height;
    for (const triangle of house.roof) {
      const [[x, z]] = triangle;
      flatTriangle(chunk(x, 0, z), triangle, .032, shade, 2);
      flatTriangle(chunk(x, roof, z), triangle, roof, shade.map((v) => v * .79), 8);
    }
    for (const r of [.16, .28]) {
      const x = house.portal.x, z = house.portal.z;
      boxAt(chunk(x, 0, z), x + r, z + r, .05, .08, .48, [.13,.69,.57], 9);
    }
  }
  for (const w of map.facades) {
    const house = map.houses[w.house - 1];
    const color = BUILDING_TYPES[house.kind].color;
    const x = (w.ax + w.bx) / 2, z = (w.az + w.bz) / 2;
    const vertices = chunk(x, 0, z);
    const lower = w.kind === "glass" ? w.sill : w.kind === "door" ? 0 : HOUSE_HEIGHT;
    if (lower) {
      face(vertices, w, 0, lower, color, 8, w.thickness / 2);
      face(vertices, w, 0, lower, color.map((v) => v * .84), 8, -w.thickness / 2);
    }
    const upper = w.kind === "stone" ? HOUSE_HEIGHT : w.lintel;
    face(vertices, w, upper, w.glass ? Math.min(w.height, house.deck) : w.height, color, 1);
    if (w.kind === "door") {
      face(vertices, w, w.lintel - .10, w.lintel, [.23,.79,.68], 9, .08);
      face(vertices, w, w.lintel - .10, w.lintel, [.23,.79,.68], 9, -.08);
    } else if (w.glass) {
      face(vertices, w, w.sill - .04, w.sill + .018, [.29,.38,.46], 8, w.thickness * .55);
      face(vertices, w, w.lintel - .03, w.lintel + .008, [.29,.38,.46], 8, w.thickness * .55);
      let bottom = house.deck;
      windowBands(house, w, (floor, sill, lintel) => {
        const vertices = detailed(x, floor, z);
        face(vertices, w, bottom, sill, color, 8);
        face(vertices, w, sill - .024, sill + .016, [.29,.43,.49], 8, w.thickness * .43);
        bottom = Math.max(sill, lintel);
      });
      face(detailed(x, w.height, z), w, bottom, w.height, color, 8);
      // Las bandas de los pisos lejanos conservan su altura con una sola cara.
      face(skyline(x, 0, z), w, house.deck, w.height, color, 11, 0, 1 / house.deck);
    }
  }
  map.barriers.forEach((value, i) => {
    if (!value) return;
    const x = i % SIZE + .5, z = Math.floor(i / SIZE) + .5;
    boxAt(chunk(x, 0, z), x, z, .48, 0, BARRIER_HEIGHT, [.81,.49,.20], 7);
  });
  for (const p of map.streetProps) {
    const vertices = chunk(p.x, 0, p.z);
    for (const [ax, bx, az, bz, bottom, top, color, material = 8] of STREET_MODELS[p.kind].pieces) {
      cuboid(vertices, p, ax, bx, az, bz, .04 + bottom, .04 + top, color, material);
    }
    if (p.kind === "lamp") {
      const [x, , z] = objectPoint(p, .72, 0, 0);
      const color = [.45,.60,.50];
      const y = .027;
      quad(vertices, [[x-1.55,y,z-.93], [x+1.55,y,z-.93], [x+1.55,y,z+.93], [x-1.55,y,z+.93]], color, 6,
        [[0,0], [3.1,0], [3.1,1.86], [0,1.86]]);
    }
  }
  map.low.forEach((value, i) => {
    if (!value) return;
    const x = i % SIZE + .5, z = Math.floor(i / SIZE) + .5;
    boxAt(chunk(x, 0, z), x, z, .5, LOW_HEIGHT, HOUSE_HEIGHT, [.51,.38,.26], 7);
  });
  return [...batches, ...closeWindows, ...distantWindows];
}

function panes(map, upper = false) {
  const batches = [];
  const chunk = meshGrid(batches, CITY_CHUNK, 12, upper ? "close" : undefined);
  for (const w of map.facades) if (w.glass) {
    const x = (w.ax + w.bx) / 2, z = (w.az + w.bz) / 2;
    if (upper) {
      windowBands(map.houses[w.house - 1], w, (floor, sill, lintel) =>
        face(chunk(x, floor, z), w, sill, lintel, [.28,.55,.68], 10, .01));
    } else if (!map.broken[w.glass]) {
      face(chunk(x, 0, z), w, w.sill, w.lintel, [.33,.67,.78], 10, .013);
    }
  }
  return batches;
}

function uploadMesh(gl, batches, buffer = gl.createBuffer()) {
  const data = new Float32Array(batches.reduce((total, { vertices }) => total + vertices.length, 0));
  const ranges = [];
  let offset = 0;
  for (const { vertices: list, detail, cx, cz } of batches) {
    if (!list.length) continue;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < list.length; i += STRIDE) {
      const x = list[i], y = list[i + 1], z = list[i + 2];
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    data.set(list, offset);
    ranges.push({
      start: offset / STRIDE, end: (offset + list.length) / STRIDE,
      x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2,
      rx: (maxX - minX) / 2, ry: (maxY - minY) / 2, rz: (maxZ - minZ) / 2,
      detail, cx, cz,
    });
    offset += list.length;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return { buffer, ranges };
}

function viewFrustum(player, eye, cy, sy, cp, sp, aspect) {
  // Los planos coinciden con la proyección del shader. Se prueba la esquina
  // más favorable de cada caja para conservar lo que cruza un borde.
  const forward = [cy * cp, sp, sy * cp];
  const side = [-sy, 0, cy];
  const up = [-cy * sp, cp, -sy * sp];
  const edge = (scale, axis, sign) => forward.map((value, i) => scale * value + sign * axis[i]);
  const planes = [
    [...forward, -DEPTH_OFFSET / (DEPTH_SCALE + 1)],
    [...forward.map((n) => -n), DEPTH_OFFSET / (DEPTH_SCALE - 1)],
    [...edge(aspect / FOCAL, side, 1), 0], [...edge(aspect / FOCAL, side, -1), 0],
    [...edge(1 / FOCAL, up, 1), 0], [...edge(1 / FOCAL, up, -1), 0],
  ].map(([x, y, z, d]) => [x, y, z, d, Math.abs(x), Math.abs(y), Math.abs(z)]);
  return (x, y, z, rx, ry, rz) => {
    const dx = x - player.x, dy = y - eye, dz = z - player.z;
    for (const [nx, ny, nz, d, ax, ay, az] of planes) {
      if (nx * dx + ny * dy + nz * dz + d + ax * rx + ay * ry + az * rz < -.035) return false;
    }
    return true;
  };
}

function resolutionScale() {
  const scales = [1, .84, .70, .58];
  let level = 0, previous = 0, samples = 0, total = 0, stable = 0;
  return (now) => {
    const interval = now - previous;
    previous = now;
    if (interval <= 0 || interval > 300) return scales[level];
    samples++;
    total += interval;
    if (samples === 30) {
      const average = total / samples;
      stable = average < 17.8 ? stable + 1 : 0;
      if (average > 22 && level < scales.length - 1) level++;
      if (level && stable >= 12) { level--; stable = 0; }
      samples = total = 0;
    }
    return scales[level];
  };
}

function billboard(list, item, yaw, width, height, tile, color = WHITE, base = 0) {
  if (!Number.isInteger(tile)) return;
  const dx = -Math.sin(yaw) * width / 2;
  const dz = Math.cos(yaw) * width / 2;
  const x = item.x;
  const z = item.z;
  const u = (tile % TILES_X + 0.001) / TILES_X;
  const v = (Math.floor(tile / TILES_X) + 0.001) / TILES_Y;
  const u2 = u + 0.998 / TILES_X;
  const v2 = v + 0.998 / TILES_Y;
  quad(list, [[x-dx,base,z-dz], [x+dx,base,z+dz], [x+dx,base+height,z+dz], [x-dx,base+height,z-dz]],
    color, 3, [[u, v2], [u2, v2], [u2, v], [u, v]]);
}

const rgbOf = (color) => color.match(/[\da-f]{2}/gi).map((part) => parseInt(part, 16) / 255);

function beam(list, trace, color, age) {
  const [x, y, z, toX, toY, toZ] = trace;
  const span = Math.hypot(toX - x, toZ - z);
  if (span < 0.02) return;
  const width = Math.max(0.019, 0.044 - age * 0.1);
  const dx = (z - toZ) / span * width;
  const dz = (toX - x) / span * width;
  const rgb = rgbOf(color);
  quad(list, [[x-dx,y,z-dz], [toX-dx,toY,toZ-dz], [toX+dx,toY,toZ+dz], [x+dx,y,z+dz]], rgb, 9);
  quad(list, [[x,y-width,z], [toX,toY-width,toZ], [toX,toY+width,toZ], [x,y+width,z]], rgb, 9);
}

function drawStructure(list, s) {
  const { x, z, kind } = s;
  const y = s.y || 0;
  const rgb = rgbOf(STRUCTURES[kind].color);
  if (kind === "wall") {
    const model = WALL_SIZES.find((size) => size.length === s.length) || WALL_SIZES[0];
    const half = model.length / 2 - .025;
    const shade = .48 + .30 * s.hp / model.hp;
    cuboid(list, s, -half, half, -.45, .45, y, y + model.height, rgb.map((channel) => channel * shade), 7);
    for (const a of [-half + .14, half - .14]) for (const b of [-.31, .31]) {
      cuboid(list, s, a - .06, a + .06, b - .06, b + .06, y + model.height - .06, y + model.height + .024, rgb, 9);
    }
  } else if (kind === "trap") {
    boxAt(list, x, z, .41, y + .008, y + .048, [.20,.30,.40], 8);
    ring(list, s, .36, rgb, .075, y + .06);
  } else {
    boxAt(list, x, z, .34, y, y + .16, [.22,.40,.32], 8);
    boxAt(list, x, z, .115, y + .16, y + 1.04, rgb, 9);
    ring(list, s, 2.5, [.19,.57,.39], .043, y + .026);
  }
}

export function createView(canvas, map) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: true });
  if (!gl) throw new Error("Este navegador no pudo arrancar el juego en 3D.");
  const program = link(gl, VERTEX, FRAGMENT);
  const sky = link(gl, SKY_VERTEX, SKY_FRAGMENT);
  const solids = uploadMesh(gl, city(map));
  const moving = gl.createBuffer();
  const glazingBuffer = gl.createBuffer();
  const highGlazing = uploadMesh(gl, panes(map, true));
  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const skyCorner = gl.getAttribLocation(sky, "a_corner");
  const skyView = gl.getUniformLocation(sky, "u_view");
  const skyPower = gl.getUniformLocation(sky, "u_power");
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeAtlas());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.enable(gl.DEPTH_TEST);
  const uniforms = Object.fromEntries(["eye", "direction", "aspect", "power", "haze", "flash"].map((name) => [name, gl.getUniformLocation(program, "u_" + name)]));
  const attrs = [["position", 3, 0], ["uv", 2, 3], ["color", 3, 5], ["material", 1, 8]]
    .map(([name, size, offset]) => [gl.getAttribLocation(program, "a_" + name), size, offset]);
  const bind = (buffer) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [loc, size, offset] of attrs) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
    }
  };
  function drawMesh({ buffer, ranges }, inView, player) {
    let first = -1, end = -1;
    let merge = true;
    for (const { start, end: stop, x, y, z, rx, ry, rz, detail, cx, cz } of ranges) {
      if (detail) {
        const close = (cx - player.x) ** 2 + (cz - player.z) ** 2 < WINDOW_DETAIL ** 2;
        if (close !== (detail === "close")) { merge = false; continue; }
      }
      if (!inView(x, y, z, rx, ry, rz)) continue;
      if (first < 0) {
        bind(buffer);
        first = start;
      } else if (start !== end && (!merge || start - end > 480)) {
        gl.drawArrays(gl.TRIANGLES, first, end - first);
        first = start;
      }
      end = stop;
      merge = true;
    }
    if (first >= 0) gl.drawArrays(gl.TRIANGLES, first, end - first);
  }
  let glazing;
  let fractures = -1;
  let activeKey = "", visible = [];
  let size;
  const resize = new ResizeObserver(([entry]) => { size = entry.contentRect; });
  resize.observe(canvas);
  const quality = resolutionScale();
  const interiors = new Map();
  function refreshFloors(player) {
    const house = storeyHouse(map, player.x, player.z);
    const level = player.storey || 0;
    const key = house ? `${house.id}/${level}` : `${Math.floor(player.x / 5)}:${Math.floor(player.z / 5)}`;
    if (activeKey === key) return;
    activeKey = key;
    const desired = [];
    if (house?.flights) {
      for (const i of [level - 1, level, level + 1]) if (i >= 0 && i < house.floors) desired.push([house, i]);
    } else {
      const nearby = map.houses.filter((h) => h.flights && distance(h.entrance, player) < 41)
        .sort((a, b) => distance(a.entrance, player) - distance(b.entrance, player)).slice(0, 4);
      for (const h of nearby) desired.push([h, 0], [h, 1]);
    }
    visible = desired.map(([h, n]) => {
      const id = `${h.id}/${n}`;
      const saved = interiors.get(id);
      if (saved) {
        interiors.delete(id);
        interiors.set(id, saved);
        return saved;
      }
      const result = uploadMesh(gl, storeyMesh(h, n));
      interiors.set(id, result);
      return result;
    });
    while (interiors.size > 20) {
      const [id, entry] = interiors.entries().next().value;
      gl.deleteBuffer(entry.buffer);
      interiors.delete(id);
    }
  }
  return {
    paint(player, frame, now, steady = false, target = null, preview = null) {
      if (!player || gl.isContextLost()) return;
      const w = Math.max(1, size?.width || canvas.clientWidth);
      const h = Math.max(1, size?.height || canvas.clientHeight);
      const scale = Math.min(0.9, 700 / w, 760 / h) * quality(now);
      const width = Math.round(w * scale) || 1;
      const height = Math.round(h * scale) || 1;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      const weather = frame.event?.id;
      const power = weather === "blackout" ? .19 : weather === "rain" ? .77 : 1;
      const aspect = Math.max(.76, width / height);
      const eye = player.cameraY ?? eyeHeight(player);
      const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
      const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
      const inView = viewFrustum(player, eye, cy, sy, cp, sp, aspect);
      const seen = (p, y, radius, height) => inView(p.x, y + height / 2, p.z, radius, height / 2, radius);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform1f(uniforms.power, power);
      gl.uniform1f(uniforms.haze, weather === "fog" ? 1 : weather === "rain" ? .3 : 0);
      gl.uniform1f(uniforms.flash, player.lamp ? 1 : 0);
      gl.uniform1f(uniforms.aspect, aspect);
      gl.uniform3f(uniforms.eye, player.x, eye, player.z);
      gl.uniform4f(uniforms.direction, cy, sy, cp, sp);
      refreshFloors(player);
      for (const mesh of visible) drawMesh(mesh, inView, player);
      drawMesh(solids, inView, player);
      const sprites = [];
      const carGlass = [];
      const yaw = player.yaw;
      for (const p of map.decor) if (distance(p, player) < 150 && seen(p, 0, p.height * .27, p.height)) {
        billboard(sprites, p, yaw, p.height * .53, p.height, SPRITES.palm + p.variant);
      }
      for (const house of map.houses) {
        if (distance(house.door, player) > 65 || distance(house.portal, player) < .62) continue;
        const door = house.portal;
        const sign = { x: door.x * .85 + house.door.x * .15, z: door.z * .85 + house.door.z * .15 };
        if (!seen(sign, 2.19, 1.10, .77)) continue;
        billboard(sprites, sign, Math.atan2(house.entrance.z - house.door.z, house.entrance.x - house.door.x), 2.20, .77,
          SPRITES.floorLabel + floorLabels.indexOf(floorTheme(house, 0)), WHITE, 2.19);
      }
      for (const door of frame.doors) if (door.closed || !door.hp) {
        const h = map.houses[door.id - 1];
        if (h?.doorWall && distance(h.portal, player) < 72 && seen(h.portal, 0, 2.5, h.doorWall.lintel)) fieldDoor(sprites, h, door);
      }
      for (const s of frame.structures) if (seen(s, s.y || 0, Math.max(2.6, (s.length || 0) / 2 + .2), 1.8)) drawStructure(sprites, s);
      for (const v of frame.vehicles) if (distance(v, player) < 160 && seen(v, 0, 3.15, 3)) {
        carMesh(sprites, carGlass, v, v.id === player.vehicle, frame.elapsed, steady);
      }
      for (const npc of frame.npcs) {
        if (!seen(npc, 0, .44, 1.77)) continue;
        const stride = npc.moving && !steady ? Math.floor(now / 160) % 4 : 0;
        billboard(sprites, npc, yaw, .87, 1.77, SPRITES.ally + stride, PEOPLE[npc.kind].tint);
      }
      if (preview) for (const tile of preview.tiles) if (map.grid[tile]) {
        ring(sprites, { x: tile % SIZE + .5, z: Math.floor(tile / SIZE) + .5 }, .49,
          preview.issue ? [1,.29,.33] : [.32,.94,.82], .083, preview.y + .026);
      }
      if (target && distance(target, player) < 24) ring(sprites, target, .65, [.87,.61,.22], .064, (target.y || 0) + .042);
      const eventTarget = eventMarker(map, frame, player);
      if (eventTarget && distance(eventTarget, player) < 60) {
        const alarm = weather === "alarm";
        const pulse = steady ? 0 : Math.sin(now / 156) * .13;
        const base = eventTarget.y || 0;
        ring(sprites, eventTarget, (alarm ? 1.70 : 1.18) + pulse, alarm ? [1,.37,.39] : [.42,.91,.95], .10, base + .042);
        billboard(sprites, eventTarget, yaw, 1.05, 1.05, alarm ? SPRITES.alarm : SPRITES.container, WHITE, base + 1.25 + pulse);
      }
      if (frame.cells === CELL_COUNT) ring(sprites, map.exit, EVAC_RADIUS, frame.evac?.held >= EVAC_SECONDS ? [.23,.74,.48] : [.75,.54,.25], .057);
      billboard(sprites, { x: map.exit.x, z: map.exit.z }, yaw, 1.64, 2.08, frame.cells === CELL_COUNT ? SPRITES.exitReady : SPRITES.exit);
      billboard(sprites, { x: map.exit.x, z: map.exit.z }, yaw, 2.1, 1.05, SPRITES.sign, WHITE, 1.54);
      for (const e of frame.enemies) {
        const type = TYPES[e.type];
        if (Math.abs(e.y - player.y) > 12 || distance(e, player) > 114) continue;
        const width = type.width || type.height * .65;
        if (type.ward && distance(e, player) < 22 && seen(e, e.y, 3.8, .05)) ring(sprites, e, 3.8, [.38,.68,.88], .045, e.y + .037);
        if (!seen(e, e.y, width / 2, type.height)) continue;
        const step = e.attacking || e.leaping ? 4 : steady ? 0 : Math.floor(now / (e.rushing || e.frenzy || type.fly ? 66 : 126) + e.id) % 4;
        const tint = e.hit ? [1.38, .86, .79] : e.slowed ? [.68, 1.1, 1.45]
          : e.veil ? [.73,.68,1.48] : e.frenzy ? [1.48,.83,.62] : WHITE;
        billboard(sprites, e, yaw, width, type.height, e.type * FRAMES + step, tint, e.y);
      }
      for (const p of frame.players) if (p.id !== player.id && !p.away) {
        if (p.hp > 0 && Math.hypot(p.x - player.x, p.z - player.z) < 0.84) continue;
        billboard(sprites, p, yaw, .92, p.hp <= 0 ? .61 : p.crouched ? 1.03 : 1.61,
          SPRITES.ally + (steady ? 0 : Math.floor(now / 130 + p.x) % 4), WHITE, p.y);
      }
      for (const p of frame.players) if (p.trace) {
        beam(sprites, p.trace, p.trace[7] ? "#ffc07a" : GEAR[p.gear].color, Math.max(0, frame.elapsed - p.trace[6]));
      }
      for (const item of frame.loot) {
        if (distance(item, player) > 130 || !seen(item, item.y || 0, .61, 1.24)) continue;
        const isCase = item.type === "container";
        const high = isCase ? 1.1 : item.type === "bench" ? 1.07 : item.type === "core" ? 1.02 : .71;
        const bob = !steady && !isCase && item.type !== "bench" ? (Math.sin(now / 230 + item.id) + 1) * .06 : 0;
        billboard(sprites, item, yaw, high * (isCase ? 1.1 : .85), high,
          item.opened ? SPRITES.openContainer : SPRITES[item.type], WHITE, (item.y || 0) + bob);
      }
      for (const fx of frame.effects) {
        const age = Math.max(0, frame.elapsed - fx.at);
        if (fx.type === "fall") {
          const type = TYPES[fx.tier];
          billboard(sprites, fx, yaw, type.width || Math.max(.64, type.height * .7), Math.max(.26, type.height * (1 - age * 1.7)),
            fx.tier * FRAMES + 5, [.72,.66,.71], Math.max(0, fx.y - age * 2.4));
        } else if (fx.type === "glass") {
          for (let shard = 0; shard < 7; shard++) {
            const y = Math.max(.06, fx.y + (shard % 3 - 1) * .11 - age * age * 4);
            boxAt(sprites, fx.x + Math.cos(shard * 2) * age, fx.z + Math.sin(shard * 2) * age,
              .032, y, y + .052, [.57,.90,1], 9);
          }
        } else if (fx.type === "slam") {
          ring(sprites, fx, Math.min(COMBO_VALUES.landingRadius, .75 + age * 4.2), [.77,.54,1], .13, fx.y + .042);
        } else if (fx.type === "charge" || fx.type === "arc" || fx.type === "horn") {
          const arc = fx.type === "arc";
          const horn = fx.type === "horn";
          const color = horn ? [.60,.89,1] : [1,.62,.96];
          ring(sprites, fx, horn ? 1.3 + age * 6 : 1.22, color, arc ? .18 : .075, fx.y + .04);
          if (arc) billboard(sprites, fx, yaw, .93, .81, SPRITES.burst, color, fx.y + .19);
        } else {
          const size = .95 + age * 1.5;
          const impact = fx.type === "impact" || fx.type === "wreck";
          billboard(sprites, fx, yaw, size, size, impact ? SPRITES.burst : SPRITES[fx.type], [1,.87,.80], fx.y + .15);
        }
      }
      bind(moving);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sprites), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, sprites.length / STRIDE);

      gl.useProgram(sky);
      gl.depthMask(false);
      gl.depthFunc(gl.LEQUAL);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
      gl.enableVertexAttribArray(skyCorner);
      gl.vertexAttribPointer(skyCorner, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(skyView, player.yaw, player.pitch);
      gl.uniform1f(skyPower, power);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthFunc(gl.LESS);
      gl.useProgram(program);
      if (fractures !== (frame.glass?.length || 0)) {
        fractures = frame.glass?.length || 0;
        glazing = uploadMesh(gl, panes(map), glazingBuffer);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      drawMesh(glazing, inView, player);
      drawMesh(highGlazing, inView, player);
      if (carGlass.length) {
        bind(moving);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(carGlass), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, carGlass.length / STRIDE);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
    destroy() {
      resize.disconnect();
      gl.deleteTexture(texture);
      gl.deleteBuffer(solids.buffer);
      gl.deleteBuffer(moving);
      gl.deleteBuffer(glazingBuffer);
      gl.deleteBuffer(highGlazing.buffer);
      gl.deleteBuffer(skyBuffer);
      for (const { buffer } of interiors.values()) gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteProgram(sky);
    },
  };
}

const radarLayers = new WeakMap();
const indoorRadarLayers = new WeakMap();

function indoorRadar(canvas, h, map, player, frame) {
  const ctx = canvas.getContext("2d"), level = player.storey || 0;
  const layout = floorLayout(h, level);
  let saved = indoorRadarLayers.get(canvas);
  if (saved?.layout !== layout) {
    const layer = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
    const pen = layer.getContext("2d");
    const [minX, minZ] = [Math.min(...h.interior.map((p) => p.x)), Math.min(...h.interior.map((p) => p.z))];
    const [maxX, maxZ] = [Math.max(...h.interior.map((p) => p.x)), Math.max(...h.interior.map((p) => p.z))];
    const scale = (canvas.width - 20) / Math.max(maxX - minX + 1, maxZ - minZ + 1);
    const x0 = (minX + maxX) / 2 - canvas.width / (2 * scale);
    const z0 = (minZ + maxZ) / 2 - canvas.height / (2 * scale);
    const point = (p) => [(p.x - x0) * scale, (p.z - z0) * scale];
    pen.fillStyle = "#101c28";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = "#405662";
    for (const p of h.interior) {
      const [x, z] = point(p);
      pen.fillRect(x - scale / 2, z - scale / 2, scale + .1, scale + .1);
    }
    pen.fillStyle = "#a8a197";
    for (const o of layout.props) {
      const [x, z] = point(o);
      pen.fillRect(x - o.hx * scale, z - o.hz * scale, o.hx * 2 * scale, o.hz * 2 * scale);
    }
    pen.font = "bold 16px system-ui";
    pen.textAlign = "center";
    for (const [floor, direction, color] of [[level - 1, "↓", "#f5c574"], [level, "↑", "#91ffdb"]]) {
      const s = flightAt(h, floor);
      if (!s) continue;
      const [x, z] = point(stairPoint(s, s.run / 2));
      pen.fillStyle = "#122b38";
      pen.fillRect(x - 8, z - 9, 16, 18);
      pen.fillStyle = color;
      pen.fillText(direction, x, z + 6);
    }
    saved = { layout, layer, point };
    indoorRadarLayers.set(canvas, saved);
  }
  ctx.drawImage(saved.layer, 0, 0);
  const point = saved.point;
  const [px, pz] = point(player);
  const marker = (where, color, size) => {
    const [x, z] = point(where);
    ctx.fillStyle = color;
    ctx.fillRect(x - size / 2, z - size / 2, size, size);
  };
  for (const item of frame.loot) if ((item.storey || 0) === level && map.rooms[cell(item.x, item.z)] === h.id && !item.opened) {
    marker(item, item.drop ? "#70ffeb" : itemInfo(item).color, item.drop ? 6 : 4);
  }
  for (const e of frame.enemies) if (e.storey === level && e.floorRoom === h.id && distance(e, player) < 8) marker(e, TYPES[e.type].color, 5);
  for (const p of frame.players) if (p.id !== player.id && p.storey === level && p.floorRoom === h.id && !p.away) marker(p, "#92bcf5", 5);
  ctx.strokeStyle = "#d7ffef";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(px, pz);
  ctx.lineTo(px + Math.cos(player.yaw) * 13, pz + Math.sin(player.yaw) * 13);
  ctx.stroke();
  marker(player, "#fff", 6);
}

export function drawRadar(canvas, map, player, frame, target, expanded = false) {
  const inside = storeyHouse(map, player.x, player.z);
  if (inside?.flights && !expanded) { indoorRadar(canvas, inside, map, player, frame); return; }
  const ctx = canvas.getContext("2d");
  const unit = canvas.width / SIZE;
  if (!radarLayers.has(canvas)) {
    const base = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
    const layer = base.getContext("2d");
    const image = layer.createImageData(base.width, base.height);
    const palette = [[17,27,44], [67,82,108], [104,121,144], [48,79,72], [138,102,131]];
    for (let y = 0; y < base.height; y++) for (let x = 0; x < base.width; x++) {
      const tile = cell((x + .5) / unit, (y + .5) / unit);
      const color = map.water[tile] ? [25,52,82] : map.walls[tile] ? [37,46,68] : palette[map.grid[tile]];
      image.data.set(color, (y * base.width + x) * 4);
      image.data[(y * base.width + x) * 4 + 3] = 255;
    }
    layer.putImageData(image, 0, 0);
    radarLayers.set(canvas, base);
  }
  ctx.drawImage(radarLayers.get(canvas), 0, 0);
  if (expanded) {
    ctx.font = "bold 8px system-ui";
    ctx.textAlign = "center";
    for (const h of map.houses) if (h.floors >= 30) {
      const x = h.door.x * unit, z = h.door.z * unit;
      ctx.fillStyle = "#101a2b";
      ctx.fillRect(x - 6, z - 5, 12, 9);
      ctx.fillStyle = h.floors === FLOOR_LIMIT ? "#ffe7a4" : "#d0ffeb";
      ctx.fillText(String(h.floors), x, z + 2.8);
    }
  }
  const dot = (x, z, color, size) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * unit - size / 2, z * unit - size / 2, size, size);
  };
  dot(map.exit.x, map.exit.z, frame.cells === CELL_COUNT ? "#71f6bc" : "#edc581", 7);
  for (const item of frame.loot) {
    if (item.opened) continue;
    if (item.storey && !item.drop && item.storey !== player.storey) continue;
    if (item.type === "core" || item.type === "bench" || item.drop || distance(item, player) < boost(player, "radar", frame.elapsed)) {
      dot(item.x, item.z, item.drop ? "#64e5eb" : itemInfo(item).color, item.type === "core" ? 4 : 2.6);
    }
  }
  for (const car of frame.vehicles) dot(car.x, car.z, car.hp ? "#91c2e0" : "#e98b6e", 2.7);
  for (const npc of frame.npcs) dot(npc.x, npc.z, PEOPLE[npc.kind].color, 3.3);
  for (const s of frame.structures) dot(s.x, s.z, STRUCTURES[s.kind].color, 4);
  for (const e of frame.enemies) if (Math.hypot(e.x - player.x, e.z - player.z) < 8) dot(e.x, e.z, TYPES[e.type].color, 4.5);
  for (const p of frame.players) if (p.id !== player.id && !p.away) dot(p.x, p.z, p.hp > 0 ? "#92bcf5" : "#f47979", 5);
  ctx.strokeStyle = GEAR[player.gear].color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(player.x * unit, player.z * unit);
  ctx.lineTo((player.x + Math.cos(player.yaw) * 2.2) * unit, (player.z + Math.sin(player.yaw) * 2.2) * unit);
  ctx.stroke();
  if (target) {
    ctx.strokeStyle = "#ffe197";
    ctx.beginPath();
    ctx.arc(target.x * unit, target.z * unit, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (frame.event?.target) {
    const e = frame.event.target;
    ctx.strokeStyle = frame.event.id === "alarm" ? "#ff7593" : "#74f0e5";
    ctx.strokeRect(e.x * unit - 3, e.z * unit - 3, 6, 6);
  }
  dot(player.x, player.z, "#fff", 6);
}
