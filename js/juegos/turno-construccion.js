import { BARRIER_HEIGHT, SIZE, cell, center, clamp, distance, neighbors, wallAt } from "./turno-ciudad.js";
import { STRUCTURES, WALL_SIZES } from "./turno-reglas.js";
import { carAt } from "./turno-trafico.js";
import { streetPropAt } from "./turno-calle.js";
import { furnitureAt } from "./turno-interiores.js";
import { flightAt, onStairs, stairPoint, storyAt, storeyHouse } from "./turno-pisos.js";

export const BUILD_LIMIT = 7;
export const BUILD_MESSAGES = {
  materials: "Faltan materiales",
  passage: "Deja libre el paso",
  occupied: "El espacio está ocupado",
  floor: "Apunta a un suelo libre",
  limit: "Límite de defensas en pie",
  vehicle: "Baja del auto para construir",
};

const upperTile = (tile, storey) => tile + (storey - 1) * SIZE * SIZE;
export const raisedWall = (map, tile, storey = 0) => storey ? map.raisedUpper.get(upperTile(tile, storey)) || 0 : map.raisedWalls[tile];

export const obstacleHeight = (map, tile, storey = 0) =>
  raisedWall(map, tile, storey) || (!storey && map.barriers[tile] ? BARRIER_HEIGHT : 0);

export function setWall(map, wall, height) {
  for (const tile of wall.tiles || [wall.tile]) {
    if (!wall.storey) map.raisedWalls[tile] = height;
    else if (height) map.raisedUpper.set(upperTile(tile, wall.storey), height);
    else map.raisedUpper.delete(upperTile(tile, wall.storey));
  }
}

export function syncWalls(map, structures) {
  map.raisedWalls.fill(0);
  map.raisedUpper.clear();
  for (const s of structures) if (s.kind === "wall") setWall(map, s, s.height || WALL_SIZES[0].height);
}

export function buildSite(map, p, state, kind, size = 0) {
  const reach = clamp(2.65 + p.pitch * 2.9, 1.35, 3.6);
  const dx = Math.cos(p.yaw);
  const dz = Math.sin(p.yaw);
  const tile = cell(p.x + reach * dx, p.z + reach * dz);
  const rule = kind === "wall" ? WALL_SIZES[size] || WALL_SIZES[0] : STRUCTURES[kind];
  const yaw = Math.abs(dx) > Math.abs(dz) ? Math.PI / 2 : 0;
  const tiles = Array.from({ length: rule.length || 1 }, (_, i) => tile + (i - Math.floor((rule.length || 1) / 2)) * (yaw ? SIZE : 1));
  const story = storyAt(map, p);
  const { base: y, floor: storey } = story;
  const site = { tile, ...center(tile), tiles, rule, yaw, kind, y, storey, issue: "" };
  if (story.stairs) return { ...site, issue: "passage" };
  for (let step = .20; step <= reach; step += .20) {
    const x = p.x + step * dx, z = p.z + step * dz, i = cell(x, z);
    if (!map.grid[i] || (storey && map.rooms[i] !== story.room) || raisedWall(map, i, storey)
      || wallAt(map, x, z, .03, y + .72, y + .72) || streetPropAt(map, x, z, .08, y + .18)
      || furnitureAt(map, x, z, .06, y + .18, y + 1.1, storey)) return { ...site, issue: "floor" };
  }
  const walkable = (i) => storey ? map.rooms[i] === story.room : map.walk[i] && !map.low[i] && !map.barriers[i];
  const stairsBlocked = (i) => {
    const pos = center(i);
    const house = storeyHouse(map, pos.x, pos.z);
    const up = flightAt(house, storey), down = flightAt(house, storey - 1);
    return [up, down].some((s) => s && (onStairs(s, pos.x, pos.z, .63) || distance(pos, stairPoint(s, s === up ? -.65 : s.run + .65)) < 1.02));
  };
  if (tiles.some((i) => !walkable(i))) site.issue = "floor";
  else if (tiles.some((i) => stairsBlocked(i) || (!storey && map.protectedTiles[i])) || (kind === "wall" && tiles.some((i) =>
    neighbors(i).filter((n) => walkable(n) && !raisedWall(map, n, storey)).length < 3))) {
    site.issue = "passage";
  } else if (state.structures.some((s) => (s.storey || 0) === storey && (s.tiles || [s.tile]).some((i) => tiles.includes(i)))
    || (!storey && tiles.some((i) => { const p = center(i); return carAt(state.vehicles, p.x, p.z, .58) || streetPropAt(map, p.x, p.z, .55); }))
    || tiles.some((i) => { const p = center(i); return furnitureAt(map, p.x, p.z, .5, y, y + (rule.height || .78), storey); })
    || state.players.some((peer) => !peer.away && Math.abs((peer.y || 0) - y) < 1.7 && tiles.some((i) => distance(center(i), peer) < .92))
    || state.enemies.some((enemy) => enemy.hp > 0 && Math.abs((enemy.y || 0) - y) < 1.7 && tiles.some((i) => distance(center(i), enemy) < .78))
    || state.loot.some((item) => Math.abs((item.y || 0) - y) < .7 && tiles.includes(cell(item.x, item.z)))) {
    site.issue = "occupied";
  } else if (p.parts < rule.cost) site.issue = "materials";
  else if (state.structures.filter((s) => s.owner === p.id).length >= BUILD_LIMIT) site.issue = "limit";
  return site;
}
