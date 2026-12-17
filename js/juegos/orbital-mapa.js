import { BIOMES, BUILDINGS, emptyFleet } from "./orbital-reglas.js";
import { buildingSummary, facilities, makeSurface } from "./orbital-colonia.js";

const wings = [
  [7.5, 49, "Haven", "Farpoint", "terran"],
  [20, 26, "Cinder", "Solenne", "arid"],
  [21.5, 74, "Nerith", "Kestrel", "oceanic"],
  [36, 51, "Eos", "Astraea", "ice"],
  [33, 15, "Tern", "Pelagos", "volcanic"],
  [34, 87, "Peregrine", "Boreal", "terran"],
  [45, 30, "Brine", "Lumen", "oceanic"],
  [44, 67, "Vesper", "Morrow", "arid"],
];

function randomFrom(seed) {
  let now = seed >>> 0;
  return () => {
    now = (Math.imul(now, 1664525) + 1013904223) >>> 0;
    return now / 4294967296;
  };
}

function allRoutes(nearby) {
  return nearby.map((_, origin) => {
    const spans = Array(nearby.length).fill(Infinity), seen = new Set([origin]);
    spans[origin] = 0;
    for (const point of seen) for (const next of nearby[point]) {
      if (spans[next] !== Infinity) continue;
      spans[next] = spans[point] + 1;
      seen.add(next);
    }
    return spans;
  });
}

export function makeBoard(size, seed) {
  const half = (size - 1) / 2, center = half, random = randomFrom(seed);
  const layout = wings.slice(0, half).map(([x, y, name, opposite, biome], index) => ({
    x, y, name, opposite, biome, radius: index === 0 ? 3 : 2 + Math.floor(random() * 3), surfaceSeed: Math.floor(random() * 0xffffffff),
  }));
  const byPlanet = [...layout, { x: 50, y: 50, name: "Concord", biome: "volcanic", radius: 4, surfaceSeed: seed ^ 3191 },
    ...layout.slice().reverse().map((entry) => ({ ...entry, name: entry.opposite, x: 100 - entry.x, y: 100 - entry.y }))];
  const bases = [0, size - 1];
  const stations = [2, 3, center, size - 3, size - 4];
  const tiles = byPlanet.map(({ name, x, y, biome, radius, surfaceSeed }, id) => {
    const owner = bases.indexOf(id);
    const kind = owner >= 0 ? "base" : stations.includes(id) ? "relay" : id === 1 || id === size - 2 ? "signal" : "colony";
    return { id, code: name, name, x, y, biome, kind, owner, interrupted: 0, guard: emptyFleet(),
      surface: makeSurface(radius, BIOMES[biome], randomFrom(surfaceSeed), owner >= 0) };
  });
  const routes = [], links = new Set();
  const link = (a, b) => {
    if (a === b) return;
    const key = [Math.min(a, b), Math.max(a, b)].join("-");
    if (!links.has(key)) { links.add(key); routes.push([a, b]); }
  };
  const connect = (a, b) => { link(a, b); link(size - 1 - a, size - 1 - b); };
  for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3], [3, center], [1, 4], [2, 5], [4, 6], [5, 7], [3, 6], [3, 7]]) {
    if (a < half && (b < half || a === 3 && b === center)) connect(a, b);
  }
  if (half > 6) connect(6, center);
  if (half > 7) connect(7, center);
  const nearby = tiles.map((tile) => routes.flatMap(([a, b]) => a === tile.id ? [b] : b === tile.id ? [a] : []));
  return { tiles, bases, stations, nearby, routes, spans: allRoutes(nearby), size };
}

export function connectedLand(world, side) {
  const linked = new Set([world.bases[side]]);
  for (const id of linked) for (const neighbor of world.nearby[id]) {
    const next = world.tiles[neighbor];
    if (next.owner === side && next.interrupted <= world.time) linked.add(neighbor);
  }
  return linked;
}

export function observe(world, side, id, detailed = false) {
  const tile = world.tiles[id];
  const previous = world.players[side].intel[id];
  const now = world.time;
  world.players[side].intel[id] = {
    id, kind: tile.kind, biome: tile.biome, owner: tile.owner, seen: now,
    report: detailed ? {
      at: now, guard: { ...tile.guard }, buildings: buildingSummary(tile), bastions: facilities(tile, "bastion").length,
      connected: tile.owner >= 0 && world.links[tile.owner].has(id), interrupted: tile.interrupted > now,
    } : previous?.owner === tile.owner ? previous.report : null,
  };
}

export function refreshIntel(world) {
  for (const [side, player] of world.players.entries()) {
    for (const tile of world.tiles) if (tile.owner === side) {
      observe(world, side, tile.id, true);
      if (!world.links[side].has(tile.id)) continue;
      for (const id of world.nearby[tile.id]) observe(world, side, id);
      for (const { building: radar } of facilities(tile, "radar")) {
        const range = radar.level + player.bonus.radar + radar.mode + radar.systems.output + Number(Boolean(BUILDINGS[radar.type].civ));
        for (const other of world.tiles) if (world.spans[tile.id][other.id] <= range) observe(world, side, other.id, radar.mode === 0);
      }
    }
    for (const [id, until] of player.scans) {
      if (until <= world.time) player.scans.delete(id);
      else observe(world, side, id, true);
    }
  }
}

export function scanArea(world, side, target) {
  const player = world.players[side], freshUntil = world.time + 24 + player.bonus.scan;
  for (const id of [target, ...world.nearby[target]]) {
    player.scans.set(id, freshUntil);
    observe(world, side, id, true);
  }
}
