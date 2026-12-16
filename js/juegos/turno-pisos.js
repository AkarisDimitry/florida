import { HOUSE_HEIGHT, LOW_HEIGHT, cell, clamp, distance } from "./turno-ciudad.js";

export const storeyHouse = (map, x, z) => map.houses[map.rooms[cell(x, z)] - 1];
export const flightAt = (house, floor) =>
  house?.flights && floor >= 0 && floor < house.floors - 1 ? house.flights[floor % house.flights.length] : null;
export const levelAtHeight = (house, y) => clamp(Math.floor((y + .006) / house.deck), 0, house.floors - 1);
export const floorCap = (house, level) => level === house.floors - 1 ? house.roofY : (level + 1) * house.deck - .14;

export function stairPoint(stairs, along, side = 0) {
  return { x: stairs.x + stairs.dx * along - stairs.dz * side, z: stairs.z + stairs.dz * along + stairs.dx * side };
}

export function stairCoordinates(s, x, z) {
  return [(x - s.x) * s.dx + (z - s.z) * s.dz, (z - s.z) * s.dx - (x - s.x) * s.dz];
}

export function onStairs(s, x, z, padding = 0) {
  const [along, side] = stairCoordinates(s, x, z);
  return along >= -padding && along <= s.run + padding && Math.abs(side) <= s.width / 2 + padding;
}

export function storyAt(map, actor, x = actor.x, z = actor.z) {
  const h = storeyHouse(map, x, z);
  const hatch = map.low[cell(x, z)];
  if (!h) return { base: 0, cap: hatch ? LOW_HEIGHT : Infinity, floor: 0, room: 0 };
  if (!h.flights) return { base: 0, cap: hatch ? LOW_HEIGHT : HOUSE_HEIGHT, floor: 0, room: h.id };
  const floor = h.id === actor.floorRoom ? actor.storey || 0 : 0;
  for (const from of [floor - 1, floor]) {
    const stairs = flightAt(h, from);
    if (!stairs || !onStairs(stairs, x, z)) continue;
    const t = clamp(stairCoordinates(stairs, x, z)[0] / stairs.run, 0, 1);
    return { base: h.deck * (from + t), cap: floorCap(h, from + 1),
      floor: t >= .94 || (floor > from && t > .07) ? from + 1 : from, room: h.id, stairs, t, from };
  }
  return { base: h.deck * floor, cap: hatch && !floor ? LOW_HEIGHT : floorCap(h, floor), floor, room: h.id };
}

export function stepStory(before, after, x, z, y, carry = false) {
  if (before.stairs && before.t > .17 && before.t < .91 && !after.stairs) {
    const [along, side] = stairCoordinates(before.stairs, x, z);
    if (along >= 0 && along <= before.stairs.run && Math.abs(side) > before.stairs.width / 2) return null;
  }
  const difference = after.base - before.base;
  if (carry || (y <= before.base + .12 && Math.abs(difference) <= .32)) return Math.max(after.base, y + difference);
  return y >= after.base - .008 ? y : null;
}

export function storyRay(map, x, z, y) {
  const h = storeyHouse(map, x, z);
  if (!h) return !map.low[cell(x, z)] || y <= LOW_HEIGHT;
  if (map.low[cell(x, z)] && y > LOW_HEIGHT && y < (h.deck || HOUSE_HEIGHT) - .11) return false;
  if (!h.flights) return y <= HOUSE_HEIGHT;
  if (y > h.roofY) return false;
  const slab = Math.floor((y + .14) / h.deck);
  if (slab > 0 && slab < h.floors && y <= slab * h.deck + .035) {
    if (!onStairs(flightAt(h, slab - 1), x, z)) return false;
  }
  const level = levelAtHeight(h, y);
  const flight = flightAt(h, level);
  if (!flight || !onStairs(flight, x, z)) return true;
  const step = level + stairCoordinates(flight, x, z)[0] / flight.run;
  return y >= step * h.deck - .19;
}

export function groundTarget(map, p) {
  const h = storeyHouse(map, p.x, p.z);
  return h?.stairs && (p.storey || (p.y > .45 && onStairs(h.stairs, p.x, p.z))) ? h.entrance : p;
}

export function stairsRoute(map, enemy, target) {
  const house = storeyHouse(map, enemy.x, enemy.z);
  if (!house?.stairs) return null;
  const from = storyAt(map, enemy);
  const to = storyAt(map, target);
  const desired = from.room === to.room ? to.floor : 0;
  if (from.stairs) {
    if (from.room === to.room && from.from === to.from && from.stairs === to.stairs) return { point: target, direct: true, sameFlight: true };
    return { point: stairPoint(from.stairs, desired > from.from ? from.stairs.run + .74 : -.70), direct: true };
  }
  if (desired === from.floor && !(to.stairs && from.room === to.room)) return null;
  const ascending = desired > from.floor || (desired === from.floor && to.from === from.floor);
  const s = flightAt(house, ascending ? from.floor : from.floor - 1);
  if (!s) return null;
  const entry = stairPoint(s, ascending ? -.70 : s.run + .74);
  const [along, side] = stairCoordinates(s, enemy.x, enemy.z);
  const linedUp = Math.abs(side) < s.width / 2 - .24
    && (ascending ? along > -1.06 && along <= .12 : along >= s.run - .12 && along < s.run + 1.06);
  if (!linedUp) return { point: entry, direct: distance(enemy, entry) < 1.05 };
  const sameFlight = from.room === to.room && to.stairs === s && to.from === (ascending ? from.floor : from.floor - 1);
  return { point: sameFlight ? target : stairPoint(s, ascending ? s.run + .74 : -.70), direct: true, sameFlight };
}

// Recorta una abertura rectangular sobre cada triángulo de la losa.
export function floorMesh(triangles, stairs) {
  const a = stairPoint(stairs, 0, -stairs.width / 2);
  const b = stairPoint(stairs, stairs.run, stairs.width / 2);
  const halfPlanes = [[0, Math.min(a.x, b.x), 1], [0, Math.max(a.x, b.x), -1],
    [1, Math.min(a.z, b.z), 1], [1, Math.max(a.z, b.z), -1]];
  const result = [];
  const cut = (vertices, axis, edge, sign) => {
    const inside = [], outside = [];
    for (let i = 0; i < vertices.length; i++) {
      const u = vertices[i], v = vertices[(i + 1) % vertices.length];
      const insideU = (u[axis] - edge) * sign >= 0;
      const insideV = (v[axis] - edge) * sign >= 0;
      (insideU ? inside : outside).push(u);
      if (insideU !== insideV) {
        const mix = (edge - u[axis]) / (v[axis] - u[axis]);
        const intersection = [u[0] + (v[0] - u[0]) * mix, u[1] + (v[1] - u[1]) * mix];
        inside.push(intersection);
        outside.push(intersection);
      }
    }
    return [inside, outside];
  };
  for (const triangle of triangles) {
    let remaining = triangle;
    for (const [axis, edge, sign] of halfPlanes) {
      const [inside, outside] = cut(remaining, axis, edge, sign);
      for (let i = 2; i < outside.length; i++) result.push([outside[0], outside[i - 1], outside[i]]);
      remaining = inside;
      if (remaining.length < 3) break;
    }
  }
  return result;
}
