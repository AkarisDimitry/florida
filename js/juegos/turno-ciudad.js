import { FOOTPRINTS, METERS, ORIGIN, ROADS, STREET_NAMES, WATER, WATER_MESH } from "./turno-miami-datos.js";
import { streetScenery } from "./turno-calle.js";

export const SIZE = METERS;
export const ASPHALT = 1;
export const AVENUE = 2;
export const PARK = 3;
export const HOUSE = 4;
export const BARRIER_HEIGHT = .48;
export const LOW_HEIGHT = 1.03;
export const HOUSE_HEIGHT = 3.2;
export const FLOOR_LIMIT = 50;
const STANDARD_RISE = 3.35;
export const BUILDING_TYPES = [
  { label: "Mercado", color: [.60,.43,.46], loot: "parts" },
  { label: "Hotel", color: [.38,.49,.69], loot: "water" },
  { label: "Taller", color: [.52,.55,.39], loot: "parts" },
  { label: "Clínica", color: [.40,.64,.61], loot: "med" },
  { label: "Cafetería", color: [.58,.48,.38], loot: "water" },
  { label: "Almacén", color: [.54,.43,.60], loot: "ammo" },
];
export const MIAMI = {
  district: "Downtown Miami",
  maps: "https://www.google.com/maps/search/?api=1&query=25.7756%2C-80.1901",
  attribution: "https://www.openstreetmap.org/copyright",
  origin: ORIGIN,
  meters: METERS,
};

export const point = (x, z) => ({ x, z });
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const cell = (x, z) => Math.floor(z) * SIZE + Math.floor(x);
export const center = (i) => point(i % SIZE + .5, Math.floor(i / SIZE) + .5);
export const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
export const neighbors = (i) => [i - 1, i + 1, i - SIZE, i + SIZE];
export const inBounds = (x, z) => x >= 1 && z >= 1 && x < SIZE - 1 && z < SIZE - 1;

export function randomFrom(seed) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let mixed = Math.imul(n ^ (n >>> 15), n | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const queue = new Int32Array(SIZE * SIZE);

export function distances(grid, start, limit = 32760) {
  const result = new Int16Array(grid.length).fill(-1);
  if (start < 0 || start >= grid.length) return result;
  queue[0] = start;
  result[start] = 0;
  let length = 1;
  for (let i = 0; i < length; i++) {
    const tile = queue[i];
    const count = result[tile] + 1;
    if (count > limit) continue;
    for (const next of [tile - 1, tile + 1, tile - SIZE, tile + SIZE]) if (grid[next] && result[next] < 0) {
      result[next] = count;
      queue[length++] = next;
    }
  }
  return result;
}

function bounds(ring) {
  return [
    Math.min(...ring.map(([x]) => x)), Math.min(...ring.map(([, z]) => z)),
    Math.max(...ring.map(([x]) => x)), Math.max(...ring.map(([, z]) => z)),
  ];
}

function insideRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

function rasterPolygon(rings, write) {
  const [a, b, c, d] = bounds(rings[0]);
  for (let z = Math.max(1, Math.floor(b)); z < Math.min(SIZE - 1, d); z++) {
    for (let x = Math.max(1, Math.floor(a)); x < Math.min(SIZE - 1, c); x++) {
      if (insideRing(x + .5, z + .5, rings[0]) && !rings.slice(1).some((r) => insideRing(x + .5, z + .5, r))) write(cell(x, z));
    }
  }
}

export function segmentDistance(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const n = dx * dx + dz * dz;
  const t = n ? clamp(((x - ax) * dx + (z - az) * dz) / n, 0, 1) : 0;
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2;
}

function paintLine(ax, az, bx, bz, radius, write) {
  for (let z = Math.max(1, Math.floor(Math.min(az, bz) - radius)); z < Math.min(SIZE - 1, Math.max(az, bz) + radius); z++) {
    for (let x = Math.max(1, Math.floor(Math.min(ax, bx) - radius)); x < Math.min(SIZE - 1, Math.max(ax, bx) + radius); x++) {
      if (segmentDistance(x + .5, z + .5, ax, az, bx, bz) <= radius * radius) write(cell(x, z));
    }
  }
}

function eachSegment(line, visit) {
  for (let i = 1; i < line.length; i++) visit(...line[i - 1], ...line[i]);
}

function nearest(list, p, eligible = () => true) {
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of list) {
    const span = distance(p, candidate);
    if (span < bestDistance && eligible(candidate)) { best = candidate; bestDistance = span; }
  }
  return best;
}

function pickDoor(house, rooms, streets, water) {
  const ring = house.rings[0];
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 3.3) continue;
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    const width = Math.min(3, len - .9);
    for (let step = width / 2 + .28; step < len - width / 2 - .2; step += Math.max(1.2, len / 14)) {
      const x = ax + dx * step, z = az + dz * step;
      const door = point(x + dz * 1.48, z - dx * 1.48);
      const entry = point(x - dz * 1.58, z + dx * 1.58);
      if (!inBounds(door.x, door.z) || rooms[cell(entry.x, entry.z)] !== house.id) continue;
      if (rooms[cell(door.x, door.z)] || water[cell(door.x, door.z)]) continue;
      let clear = true;
      for (const offset of [-.66, 0, .66]) {
        for (const d of [.5, 1.25, 2]) {
          if (rooms[cell(x + d * dz + offset * dx, z - d * dx + offset * dz)]) clear = false;
          if (rooms[cell(x - d * dz + offset * dx, z + d * dx + offset * dz)] !== house.id) clear = false;
        }
      }
      if (!clear) continue;
      const road = nearest(streets, door);
      const score = -distance(door, road) + Math.min(len, 24) * .11 - Math.abs(step / len - .5);
      if (score > bestScore) {
        best = { edge: i, width, from: step - width / 2, to: step + width / 2, x, z, door, entry };
        bestScore = score;
      }
    }
  }
  return best;
}

const BUCKET = 7;
const CHUNKS = Math.ceil(SIZE / BUCKET);

function makeWalls(houses) {
  const facades = [];
  const chunks = Array.from({ length: CHUNKS * CHUNKS }, () => []);
  let windows = 0;
  for (const house of houses) for (const [r, ring] of house.rings.entries()) {
    for (let edge = 0; edge < ring.length; edge++) {
      const [ax, az] = ring[edge], [bx, bz] = ring[(edge + 1) % ring.length];
      const length = Math.hypot(bx - ax, bz - az);
      if (length < .12) continue;
      const dx = (bx - ax) / length, dz = (bz - az) / length;
      const door = r === 0 && edge === house.portal.edge ? house.portal : null;
      const sections = door ? [[0, door.from], [door.to, length]] : [[0, length]];
      const thickness = clamp(.22 + house.height * .004, .22, .52);
      const append = (from, to, kind) => {
        if (to - from < .02) return;
        const wall = { ax: ax + dx * from, az: az + dz * from, bx: ax + dx * to, bz: az + dz * to,
          house: house.id, kind, thickness, height: house.height, glass: kind === "glass" ? ++windows : 0,
          sill: kind === "glass" ? .96 + (edge % 3) * .12 : 0, lintel: kind === "door" ? 2.5 : 2.55 };
        facades.push(wall);
        if (kind === "door") house.doorWall = wall;
        for (let z = Math.floor(Math.min(wall.az, wall.bz) / BUCKET); z <= Math.floor(Math.max(wall.az, wall.bz) / BUCKET); z++) {
          for (let x = Math.floor(Math.min(wall.ax, wall.bx) / BUCKET); x <= Math.floor(Math.max(wall.ax, wall.bx) / BUCKET); x++) {
            chunks[z * CHUNKS + x]?.push(wall);
          }
        }
      };
      if (door) append(door.from, door.to, "door");
      for (const [from, to] of sections) {
        const amount = Math.floor((to - from - 1.1) / (3.8 + (edge % 3) * .49));
        if (amount <= 0) { append(from, to, "stone"); continue; }
        const spacing = (to - from) / amount;
        let last = from;
        for (let i = 0; i < amount; i++) {
          const gap = 1.55 + ((i + house.id) % 4) * .29;
          const left = from + (i + .5) * spacing - gap / 2;
          append(last, left, "stone");
          append(left, left + gap, "glass");
          last = left + gap;
        }
        append(last, to, "stone");
      }
    }
  }
  return { facades, chunks, windows };
}

export function wallAt(map, x, z, radius, bottom, top) {
  if (!map.chunks) return null;
  const pad = radius + .27;
  for (let row = Math.floor((z - pad) / BUCKET); row <= Math.floor((z + pad) / BUCKET); row++) {
    for (let col = Math.floor((x - pad) / BUCKET); col <= Math.floor((x + pad) / BUCKET); col++) {
      for (const w of map.chunks[row * CHUNKS + col] || []) {
        if (bottom >= w.height || (w.kind === "door" && top < w.lintel && !map.doors?.get(w.house)?.closed)) continue;
        if (w.glass && map.broken[w.glass] && bottom > w.sill && top < w.lintel) continue;
        const spread = radius + (w.glass && bottom > w.sill && top < w.lintel ? .06 : w.thickness / 2);
        if (segmentDistance(x, z, w.ax, w.az, w.bx, w.bz) <= spread * spread) return w;
      }
    }
  }
  return null;
}

let city;

function placeStairs(house, positions, rooms, map) {
  const candidates = positions.slice().sort((a, b) => distance(a, house.entrance) - distance(b, house.entrance));
  const compact = candidates.flatMap((p) => [p, point(p.x, p.z - .28), point(p.x - .28, p.z)]);
  const floors = clamp(Math.floor(house.height / STANDARD_RISE), 2, FLOOR_LIMIT);
  const rise = house.height >= STANDARD_RISE * 2 ? STANDARD_RISE : Math.min(2.72, (house.height - .08) * .51);
  const valid = (x, z, margin = .18) => rooms[cell(x, z)] === house.id && !wallAt(map, x, z, margin, 0, 1.76);
  const flight = (base, dx, dz, run, width) => ({ ...base, dx, dz, run, width, rise, steps: Math.ceil(rise / .19) });
  const fits = (s, clearance) => {
    for (let along = -.76; along <= s.run + .90; along += .28) {
      const x = s.x + s.dx * along, z = s.z + s.dz * along;
      if (along > -.3 && along < s.run + .1 && distance(house.entrance, { x, z }) < clearance) return false;
      for (const side of [-s.width / 2 - .22, 0, s.width / 2 + .22]) {
        if (!valid(x - s.dz * side, z + s.dx * side)) return false;
      }
    }
    return true;
  };
  function returnFlight(s) {
    for (const side of [s.width + .35, -s.width - .35]) {
      const reverse = flight(point(s.x + s.dx * s.run - s.dz * side, s.z + s.dz * s.run + s.dx * side),
        -s.dx, -s.dz, s.run, s.width);
      if (!fits(reverse, 0)) continue;
      let joined = true;
      for (const along of [-.65, s.run + .65]) {
        for (let t = 0; t <= 1; t += .125) {
          const x = s.x + s.dx * along - s.dz * side * t;
          const z = s.z + s.dz * along + s.dx * side * t;
          if (!valid(x, z, .36)) joined = false;
        }
      }
      if (joined) return reverse;
    }
    return null;
  }
  let single = null;
  function finish(stairs, opposite) {
    const { x, z, dx, dz, run, width } = stairs;
    const landing = point(x + dx * (run + .82), z + dz * (run + .82));
    const stash = nearest(candidates, { x: landing.x + dx * 2.7, z: landing.z + dz * 2.7 },
      (p) => (p.x - x) * dx + (p.z - z) * dz > run + .47) || landing;
    const count = opposite ? floors : 2;
    return { stairs, flights: opposite ? [stairs, opposite] : [stairs], landing, deck: rise, floors: count,
      stash: { ...stash, y: rise, storey: 1 },
      roofY: Math.min(house.height - .02, rise * count + (count === 2 ? 0 : 1.2)),
    };
  }
  for (const [run, width, clearance] of [[5.6, 1.8, 1], [4.6, 1.65, .9], [3.75, 1.45, .75], [3.2, 1.25, .55]]) {
    for (const base of width < 1.3 ? compact : candidates) for (const [dx, dz] of [[1,0], [0,1], [-1,0], [0,-1]]) {
      const stairs = flight(base, dx, dz, run, width);
      if (!fits(stairs, clearance)) continue;
      if (floors === 2) return finish(stairs, null);
      single ||= stairs;
      const opposite = returnFlight(stairs);
      if (opposite) return finish(stairs, opposite);
    }
  }
  return single && finish(single, null);
}

function compileCity() {
  const water = new Uint8Array(SIZE * SIZE);
  WATER.forEach((rings) => rasterPolygon(rings, (i) => { water[i] = 1; }));
  const grid = new Uint8Array(water.length);
  for (let z = 1; z < SIZE - 1; z++) for (let x = 1; x < SIZE - 1; x++) {
    const i = cell(x, z);
    if (!water[i]) grid[i] = PARK;
  }
  const streets = [];
  for (const [width, line] of ROADS) eachSegment(line, (ax, az, bx, bz) => {
    paintLine(ax, az, bx, bz, width / 2, (i) => { if (grid[i]) grid[i] = Math.max(grid[i] === PARK ? 0 : grid[i], width >= 12 ? AVENUE : ASPHALT); });
    const length = Math.hypot(bx - ax, bz - az);
    if (width >= 5) for (let t = 0; t <= length; t += 5) streets.push(point(ax + (bx - ax) * t / length, az + (bz - az) * t / length));
  });
  const labels = Array(grid.length).fill("");
  for (const [name, line] of STREET_NAMES) eachSegment(line, (ax, az, bx, bz) => {
    paintLine(ax, az, bx, bz, 6.5, (i) => { if (grid[i]) labels[i] ||= name; });
  });

  const rooms = new Uint16Array(grid.length);
  let houses = FOOTPRINTS.map(([height, estimated, rings, roof], i) => ({
    id: i + 1, height, estimated: Boolean(estimated), rings, roof, kind: i % BUILDING_TYPES.length,
  }));
  for (const house of houses) rasterPolygon(house.rings, (i) => { rooms[i] = house.id; });
  houses = houses.filter((house) => {
    house.portal = pickDoor(house, rooms, streets, water);
    return Boolean(house.portal);
  });

  rooms.fill(0);
  for (let i = 0; i < houses.length; i++) {
    const house = houses[i];
    house.id = i + 1;
    house.door = house.portal.door;
    house.entrance = house.portal.entry;
    house.facades = [];
    rasterPolygon(house.rings, (tile) => { rooms[tile] = house.id; grid[tile] = HOUSE; });
  }
  const walls = new Uint16Array(grid.length);
  const { facades, chunks, windows } = makeWalls(houses);
  for (const w of facades) if (w.kind !== "door") {
    paintLine(w.ax, w.az, w.bx, w.bz, .55 + w.thickness / 2, (i) => { walls[i] = w.house; });
  }
  const nav = grid.map((value, i) => walls[i] ? 0 : value);
  const start = nearest(streets, point(479, 315), (p) => inBounds(p.x, p.z) && grid[cell(p.x, p.z)] !== HOUSE && nav[cell(p.x, p.z)]);
  const connected = distances(nav, cell(start.x, start.z));
  for (const house of houses) {
    const publicInterior = [];
    rasterPolygon(house.rings, (tile) => { if (rooms[tile] === house.id && connected[tile] >= 0) publicInterior.push(center(tile)); });
    house.interior = publicInterior;
    house.interiorTiles = new Set(publicInterior.map((p) => cell(p.x, p.z)));
    Object.assign(house, placeStairs(house, publicInterior, rooms, { chunks, broken: [] }));
    const s = house.stairs;
    const shelves = s ? publicInterior.filter((p) => {
      const x = p.x - s.x, z = p.z - s.z;
      const along = x * s.dx + z * s.dz;
      return along < -.5 || along > s.run + .5 || Math.abs(z * s.dx - x * s.dz) > s.width / 2 + .55;
    }) : publicInterior;
    house.workbench = nearest(shelves, house.entrance, (p) => distance(p, house.entrance) > 3) || nearest(shelves, house.entrance);
    house.closet = nearest(shelves, house.workbench, (p) => distance(p, house.workbench) >= 3) || house.entrance;
  }
  for (const w of facades) {
    const h = houses[w.house - 1];
    h.facades.push(w);
    w.height = h.roofY || h.height;
    if (w.glass) w.lintel = Math.min(w.lintel, (h.deck || HOUSE_HEIGHT) - .15);
  }
  const ground = [];
  for (let z = 4; z < SIZE - 4; z += 5) for (let x = 4; x < SIZE - 4; x += 5) {
    const tile = cell(x, z);
    if (connected[tile] >= 0 && !rooms[tile]) ground.push(point(x + .5, z + .5));
  }
  return { grid, nav, rooms, walls, labels, water, houses, chunks, facades, windows, roads: ROADS, waterMesh: WATER_MESH, ground, start };
}

function spaced(points, limit, rng, gap) {
  const selected = [];
  for (const p of shuffle([...points], rng)) {
    if (selected.every((prev) => distance(prev, p) >= gap)) selected.push(p);
    if (selected.length >= limit) break;
  }
  return selected;
}

function streetRoutes(walk, origin, stops) {
  const steps = distances(walk, cell(origin.x, origin.z));
  const lanes = new Uint8Array(walk.length);
  for (const p of stops) {
    let tile = cell(p.x, p.z);
    while (steps[tile] > 0 && !lanes[tile]) {
      lanes[tile] = 1;
      tile = neighbors(tile).find((i) => steps[i] === steps[tile] - 1);
    }
  }
  return lanes;
}

export function buildMap(seed) {
  city ||= compileCity();
  const rng = randomFrom(seed);
  const { grid, nav, ground, start } = city;
  const approach = nearest(ground, point(start.x - 9, start.z), (p) => distance(p, start) > 6 && distance(p, start) < 16
    && !wallAt({ chunks: city.chunks, broken: [] }, (start.x + p.x) / 2, (start.z + p.z) / 2, 1, 0, 1.8));
  const formation = [point(start.x, start.z), point(start.x + 1.1, start.z + 1.1),
    point(start.x + 1.1, start.z - 1.1), point(start.x + 2.2, start.z)];
  const exit = nearest(ground, point(481, 488), (p) => distance(start, p) > 105);
  const viable = city.houses.filter((h) => h.workbench && distance(start, h.door) > 32 && distance(exit, h.door) > 28);
  const anchors = [point(382, 209), point(146, 211), point(187, 448)];
  const selected = new Set();
  const cores = anchors.map((mark) => {
    const house = viable.reduce((best, here) => !selected.has(here.id) && (!best || distance(here.door, mark) < distance(best.door, mark)) ? here : best, null);
    selected.add(house.id);
    return house.workbench;
  });
  const starter = nearest(ground, point(start.x - 2, start.z - 7), (p) => distance(start, p) > 4);
  const supplies = [starter, ...spaced(ground.filter((p) => distance(p, start) > 9), 100, rng, 14)];
  const campBench = point(start.x + .4, start.z - 1.86);
  const protectedTiles = new Uint8Array(grid.length);
  for (const p of [...formation, ...cores, exit, ...supplies, ...city.houses.flatMap((h) => [h.door, h.entrance, h.workbench].filter(Boolean))]) {
    paintLine(p.x, p.z, p.x, p.z, 1.5, (i) => { protectedTiles[i] = 1; });
  }
  for (const h of city.houses) paintLine(h.door.x, h.door.z, h.entrance.x, h.entrance.z, 1.65, (i) => { protectedTiles[i] = 1; });
  const barriers = new Uint8Array(grid.length);
  for (const p of spaced(ground.filter((p) => grid[cell(p.x, p.z)] === PARK && distance(p, start) > 30
    && !protectedTiles[cell(p.x, p.z)]), 22, rng, 20)) barriers[cell(p.x, p.z)] = 1;
  const low = new Uint8Array(grid.length);
  for (const h of city.houses) {
    const site = h.closet;
    if (h.workbench && site && h.kind === 2 && distance(site, h.entrance) > 4) low[cell(site.x, site.z)] = 1;
  }
  const walkWithoutScenery = nav.map((value, i) => barriers[i] || low[i] ? 0 : value);
  const lanes = streetRoutes(walkWithoutScenery, start, [
    approach, exit, campBench, ...supplies, ...city.houses.map((h) => h.workbench).filter(Boolean),
  ]);
  const streets = streetScenery(city, { rng: randomFrom(seed ^ 0x271c86), barriers, protectedTiles, lanes, approach, exit });
  const walk = walkWithoutScenery.map((value, i) => streets.streetBlocked[i] ? 0 : value);
  const crawl = nav.map((value, i) => barriers[i] || streets.streetBlocked[i] ? 0 : value);
  const air = nav.map((value, i) => low[i] || streets.streetBlocked[i] ? 0 : value);
  const decor = spaced(ground.filter((p) => grid[cell(p.x, p.z)] === PARK && !protectedTiles[cell(p.x, p.z)]
    && !streets.streetByTile.has(cell(p.x, p.z))), 125, rng, 13)
    .map((p, i) => ({ ...p, variant: i % 2, height: 4.2 + rng() * 4.5 }));
  const benches = [campBench, ...city.houses.filter((h) => h.workbench && (h.kind === 2 || h.id % 8 === 0))
    .map((h) => h.workbench)].filter((p) => cores.every((core) => distance(core, p) > 1));
  return { ...city, ...streets, start, approach, formation, exit, cores, supplies, benches, decor, walk, crawl, air, low, barriers, protectedTiles,
    raisedWalls: new Float32Array(grid.length), raisedUpper: new Map(), broken: new Uint8Array(city.windows + 1), doors: new Map(), centers: ground };
}
