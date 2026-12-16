import { cell, center, distance, inBounds, shuffle, wallAt } from "./turno-ciudad.js";
import { streetPropAt } from "./turno-calle.js";
import { obstacleHeight } from "./turno-construccion.js";
import { floorLayout, furnitureAt } from "./turno-interiores.js";
import { storeyHouse, storyAt } from "./turno-pisos.js";
import { TYPES } from "./turno-reglas.js";
import { carAt } from "./turno-trafico.js";

const TAU = Math.PI * 2;
const OPENING_TYPES = [0, 0, 0, 1, 5, 6];
const RESIDENT_TYPES = [0, 1, 2, 5, 6, 10, 13, 16, 17, 18];

export function hordeLimit(wave, party) {
  return Math.min(84 + 16 * party, 30 + wave * 13 + (party - 1) * 10);
}

const activeCount = (world) => world.enemies.reduce((n, e) => n + Number(e.hp > 0), 0);

function inRange(e, p, horizontal, vertical) {
  return Math.abs((e.y || 0) - (p.y || 0)) <= vertical && distance(e, p) <= horizontal;
}

function freeSpot(world, spot, type, living, gap) {
  if (!inBounds(spot.x, spot.z)) return false;
  const { map } = world;
  const index = cell(spot.x, spot.z);
  const y = spot.y || 0;
  if (!map.grid[index] || (map.rooms[index] || 0) !== (spot.floorRoom || 0)
    || obstacleHeight(map, index, spot.storey || 0) || wallAt(map, spot.x, spot.z, .34, y, y + type.height)
    || (!spot.floorRoom && (streetPropAt(map, spot.x, spot.z, .44, y) || carAt(world.vehicles, spot.x, spot.z, .38)))
    || (spot.floorRoom && furnitureAt(map, spot.x, spot.z, .35, y, y + type.height, spot.storey))) return false;
  return living.every((p) => !inRange(spot, p, gap, 1.75))
    && world.enemies.every((e) => e.hp <= 0 || !inRange(spot, e, .96, .94));
}

function spawnEnemy(world, place, type, resident = false) {
  const hp = TYPES[type].hp * (1 + Math.min(.92, (world.wave - 1) * .052));
  world.enemies.push({ ...place, id: ++world.serial, type, hp, maxHp: hp, resident,
    y: (place.y || 0) + (TYPES[type].fly ? 1.48 : 0), farSince: null,
    next: 0, attackAt: 0, hit: -5, slowTo: 0, rushTo: 0, dashAt: 0,
    leapAt: 0, leapUntil: 0, leapYaw: 0, heading: world.rng() * TAU });
}

function floorSites(house, floor, pivot, min, max) {
  const layout = floorLayout(house, floor);
  const places = layout.spots.length > 5 ? layout.spots : [...layout.paths].map(center);
  const close = places.filter((p) => {
    const d = distance(p, pivot);
    return d >= min && d <= max;
  });
  return (close.length ? close : places)
    .map((p) => ({ ...p, y: layout.y, storey: floor, floorRoom: house.id }));
}

function reserveResidentFloor(world, living, house, floor, pivot) {
  const key = `${house.id}/${floor}`;
  if (world.populatedFloors.has(key)) return;
  const capacity = hordeLimit(world.wave, living.length) - activeCount(world);
  if (capacity <= 0) return;
  const layout = floorLayout(house, floor);
  const budget = Math.min(capacity, 13, 2 + Math.floor(Math.sqrt(layout.paths.size) / 5.8) + Math.floor(floor / 11));
  const sites = floorSites(house, floor, pivot, 3.8, 26);
  const roster = floor || world.wave > 1 ? RESIDENT_TYPES : OPENING_TYPES;
  let spawned = 0;
  for (const place of shuffle(sites, world.rng)) {
    const type = roster[(spawned + house.id + floor) % roster.length];
    const gap = layout.paths.size < 38 ? 2.15 : 4.8;
    if (!freeSpot(world, place, TYPES[type], living, gap)) continue;
    spawnEnemy(world, place, type, true);
    if (++spawned >= budget) break;
  }
  if (spawned) world.populatedFloors.add(key);
}

export function populateCity(world, living) {
  if (world.nextSpawn === Infinity || world.elapsed < world.nextResidents) return;
  world.nextResidents = world.elapsed + .72;
  world.enemies = world.enemies.filter((e) => {
    if (e.hp <= 0 || living.some((p) => inRange(e, p, 71, 12))) {
      e.farSince = null;
      return true;
    }
    e.farSince ??= world.elapsed;
    if (world.elapsed - e.farSince < 13) return true;
    if (e.resident) world.sleepingEnemies.set(e.id, e);
    return false;
  });

  let room = hordeLimit(world.wave, living.length) - activeCount(world);
  for (const [id, e] of world.sleepingEnemies) {
    if (room <= 0) break;
    if (!living.some((p) => inRange(e, p, 62, 6.9))) continue;
    e.farSince = null;
    e.attackAt = 0;
    world.enemies.push(e);
    world.sleepingEnemies.delete(id);
    room--;
  }
  if (world.elapsed < .85 || world.opening) return;
  for (const p of living) {
    const home = storeyHouse(world.map, p.x, p.z);
    if (home?.floors) {
      reserveResidentFloor(world, living, home, p.storey, p);
      if (p.storey + 1 < home.floors) {
        const layout = floorLayout(home, p.storey + 1);
        if (distance(layout.access, p) < 10) reserveResidentFloor(world, living, home, p.storey + 1, layout.access);
      }
      continue;
    }
    for (const house of world.map.houses) if (house.floors && distance(house.door, p) < 18) {
      reserveResidentFloor(world, living, house, 0, house.entrance);
    }
  }
}

function exteriorPack(world, living, count) {
  const targets = living.filter((p) => (p.storey || 0) <= 2);
  if (!targets.length) return [];
  const alarm = world.event?.id === "alarm" && world.event.target;
  const labeled = world.map.centers.filter((point) => world.map.walk[cell(point.x, point.z)] && (alarm
    ? distance(point, alarm) < 15 : targets.some((p) => inRange(point, p, 33, 9) && distance(point, p) > 9.7)));
  const sites = shuffle(labeled, world.rng);
  const base = sites.find((point) => freeSpot(world, point, TYPES[0], living, 7.6));
  if (!base) return sites;
  const points = [base];
  const angle = world.rng() * TAU;
  for (let i = 1; i < count * 3; i++) {
    const yaw = angle + i * 2.399963;
    const span = 1.22 + .36 * i;
    points.push({ x: base.x + Math.cos(yaw) * span, z: base.z + Math.sin(yaw) * span });
  }
  return points;
}

export function spawnWave(world, living, force = null) {
  const maximum = hordeLimit(world.wave, living.length);
  const opening = world.opening && force === null;
  if (opening) {
    const sites = [world.map.approach, ...exteriorPack(world, living, 1)];
    const place = sites.find((point) => freeSpot(world, point, TYPES[0], living, 4.05));
    if (place) spawnEnemy(world, place, 0);
    world.opening = false;
    return;
  }
  const pressure = ["rush", "alarm", "evac"].includes(world.event?.id);
  const count = force === null ? Math.min(8, 2 + Math.floor(world.wave / 2) + living.length - 1 + Number(pressure)) : 3;
  const limit = force === null ? maximum - 7 : maximum;
  if (activeCount(world) >= limit) return;
  let sites = exteriorPack(world, living, count);
  const oughtToEnter = !sites.length || (world.spawnIndex % 3 === 0 && world.event?.id !== "alarm");
  if (oughtToEnter && force === null) {
    const inside = living.filter((p) => storeyHouse(world.map, p.x, p.z));
    const p = inside[world.spawnIndex % inside.length];
    const h = p && storeyHouse(world.map, p.x, p.z);
    if (h && (!sites.length || p.storey || world.wave > 2)) sites = shuffle(floorSites(h, p.storey, p, 7.2, 22), world.rng);
  }
  let spawned = 0;
  for (const place of sites) {
    const type = force !== null && !spawned ? force : world.waveTypes[world.spawnIndex % world.waveTypes.length];
    if (!freeSpot(world, place, TYPES[type], living, 6.8)) continue;
    spawnEnemy(world, place, type);
    world.spawnIndex++;
    if (++spawned >= count || activeCount(world) >= limit) break;
  }
}

export function splitEnemy(world, enemy) {
  const living = world.players.filter((p) => p.hp > 0 && !p.away);
  const story = storyAt(world.map, enemy);
  const angle = Number.isFinite(enemy.heading) ? enemy.heading : 0;
  for (const turn of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
    if (activeCount(world) >= hordeLimit(world.wave, living.length)) return;
    const yaw = angle + turn;
    const place = { x: enemy.x + Math.cos(yaw) * 1.12, z: enemy.z + Math.sin(yaw) * 1.12,
      y: story.base, storey: story.floor, floorRoom: story.room };
    if (!freeSpot(world, place, TYPES[5], living, .66)) continue;
    spawnEnemy(world, place, 5, enemy.resident);
    enemy.released = (enemy.released || 0) + 1;
    if (enemy.released >= 2) return;
  }
}
