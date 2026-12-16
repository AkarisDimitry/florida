// Simulación compartida de Turno Cero. El anfitrión aplica los mandos de todos.
import {
  BUILDING_TYPES, SIZE, buildMap, cell, center, clamp, distance,
  distances, neighbors, randomFrom, shuffle, wallAt,
} from "./turno-ciudad.js";
import { buildSite, obstacleHeight, raisedWall, setWall, syncWalls } from "./turno-construccion.js";
import { streetPropAt, streetSupport } from "./turno-calle.js";
import { FIELD, changeDoor, fieldAction, hitDoor, initialSurvival, isInside, nearbyContainer, nearbyDoor, openCase, survivalTick } from "./turno-acciones.js";
import { COMPONENTS, boost, craftItem, gather, grantParts, itemInfo, newInventory, recipe, tell, useItem } from "./turno-inventario.js";
import { floorLayout, furnitureAt, furnitureSupport, interiorDistances } from "./turno-interiores.js";
import { populateCity, spawnWave, splitEnemy } from "./turno-hordas.js";
import {
  BASE_SPEED, CHARGED_SHOTS, COMBO_VALUES, SHIELD_MAX, SHIELD_PER_KILL, SHIELD_SECONDS, SPRINT_MULTIPLIER, SYNERGIES,
  comboWith, completed, hasCombo, magazine, perkRank,
} from "./turno-mejoras.js";
import { groundTarget, levelAtHeight, stairCoordinates, stairsRoute, stepStory, storeyHouse, storyAt, storyRay } from "./turno-pisos.js";
import { board, carAt, drive, exitCar, harmCar, movePeople, streetLife, talk } from "./turno-trafico.js";
import {
  CELL_COUNT, DURATIONS, EVAC_RADIUS, EVAC_SECONDS, GEAR, MAX_LEVEL, MAX_PARTS, STARTING_PARTS, STRUCTURES,
  TYPES, UPGRADES, WALL_SIZES, WAVE_ORDERS, WAVE_TYPES, wavePhase,
} from "./turno-reglas.js";

export { CELL_COUNT, DURATIONS, GEAR, SIZE, TYPES, UPGRADES, buildMap };
export const REVISION = 8;
export const still = {
  forward: 0, side: 0, yaw: 0, pitch: 0, fire: false, use: false, reload: false, crouch: false, sprint: false, jump: 0, choice: null, builds: [], actions: [],
};
const PLAYER_RADIUS = 0.23;
const FEET = 1.76;
const CROUCH = .84;
const TAU = Math.PI * 2;
export const STREAK_SECONDS = 7;

function open(grid, x, z) {
  return x >= 1 && z >= 1 && x < SIZE - 1 && z < SIZE - 1 && Boolean(grid[cell(x, z)]);
}

function corners(x, z, radius) {
  return [[x - radius, z - radius], [x + radius, z - radius], [x - radius, z + radius], [x + radius, z + radius]];
}

function standable(map, x, z, radius, y, height, story) {
  if (y < story.base - .008 || y + height > story.cap + .001) return false;
  if (wallAt(map, x, z, radius, y, y + height) || (y < 1.8 && carAt(map.vehicles, x, z, radius))) return false;
  if (!story.room && streetPropAt(map, x, z, radius, y)) return false;
  if (story.room && !story.stairs && furnitureAt(map, x, z, radius, y, y + height, story.floor)) return false;
  return corners(x, z, radius).every(([a, b]) => {
    const i = cell(a, b);
    return open(map.grid, a, b)
      && y >= (story.floor ? story.base : 0) + obstacleHeight(map, i, story.floor) - .001;
  });
}

function floorUnder(map, p, radius = PLAYER_RADIUS) {
  const story = storyAt(map, p);
  const obstacle = Math.max(...corners(p.x, p.z, radius).map(([x, z]) => obstacleHeight(map, cell(x, z), story.floor)));
  const propTop = story.room ? (story.stairs ? 0 : furnitureSupport(map, p, radius, story.floor)) : streetSupport(map, p, radius);
  return Math.max(propTop, story.floor ? story.base + obstacle : Math.max(story.base, obstacle));
}

function moveAxis(map, actor, x, z, radius, height, carry = false) {
  const before = storyAt(map, actor);
  let after = storyAt(map, actor, x, z);
  if (before.floor && after.room !== before.room) return false;
  if (before.stairs && !after.stairs && after.room === before.room) {
    const [along, side] = stairCoordinates(before.stairs, x, z);
    if (Math.abs(side) <= before.stairs.width / 2 && (along >= before.stairs.run || along < 0)) {
      after = storyAt(map, { storey: before.from + Number(along >= before.stairs.run), floorRoom: after.room }, x, z);
    }
  }
  const y = stepStory(before, after, x, z, actor.y || 0, carry);
  if (y === null || !standable(map, x, z, radius, y, height, after)) return false;
  actor.x = x;
  actor.z = z;
  actor.y = y;
  actor.storey = after.floor;
  actor.floorRoom = after.room;
  return true;
}

export const eyeHeight = (p) => (p.y || 0) + (p.hp <= 0 ? .42 : p.crouched ? .72 : 1.56);

export function movePlayer(map, p, input, dt, vertical = true, elapsed = 0) {
  if (p.hp <= 0 || p.away) return;
  p.yaw = input.yaw;
  p.pitch = input.pitch;
  const story = storyAt(map, p);
  if (vertical) {
    const floor = floorUnder(map, p);
    p.crouched = input.crouch || !standable(map, p.x, p.z, PLAYER_RADIUS, p.y, FEET, story);
    if (input.jump && input.jump !== p.jumpId) {
      p.jumpId = input.jump;
      if (!p.crouched && !story.stairs && p.y <= floor + .015 && p.vy <= 0 && standable(map, p.x, p.z, PLAYER_RADIUS, p.y + .01, FEET, story)) {
        p.vy = p.jumpPower * (1 + boost(p, "jump", elapsed));
        p.jumped = true;
      }
    }
    p.vy -= dt * 17;
    p.y += p.vy * dt;
    if (p.y <= floor && p.vy <= 0) {
      p.y = floor;
      p.vy = 0;
      p.landed = p.jumped;
      p.jumped = false;
    }
    const ceiling = story.cap;
    const room = Math.max(floor, ceiling - (p.crouched ? CROUCH : FEET));
    if (p.y > room) { p.y = room; p.vy = Math.min(0, p.vy); }
  }
  const posture = p.crouched ? CROUCH : FEET;
  const thirst = p.water < 18 ? 0.78 : 1;
  const gait = p.crouched ? .51 : story.stairs ? (input.sprint ? .84 : .68) : input.sprint ? SPRINT_MULTIPLIER : 1;
  const speed = p.speed * (1 + boost(p, "speed", elapsed)) * thirst * gait
    * dt / Math.max(1, Math.hypot(input.forward, input.side));
  const c = Math.cos(input.yaw);
  const s = Math.sin(input.yaw);
  const dx = (input.forward * c - input.side * s) * speed;
  const dz = (input.forward * s + input.side * c) * speed;
  const steps = Math.ceil(Math.hypot(dx, dz) / .16);
  for (let i = 0; i < steps; i++) {
    if (dx) moveAxis(map, p, p.x + dx / steps, p.z, PLAYER_RADIUS, posture);
    if (dz) moveAxis(map, p, p.x, p.z + dz / steps, PLAYER_RADIUS, posture);
  }
}

function raySpace(map, x, z, y) {
  const tile = cell(x, z);
  if (!open(map.grid, x, z)) return false;
  const house = storeyHouse(map, x, z);
  const floor = house?.deck && y >= house.deck ? levelAtHeight(house, y) : 0;
  const obstacle = obstacleHeight(map, tile, floor);
  return (!obstacle || y >= (floor ? house.deck * floor : 0) + obstacle) && storyRay(map, x, z, y)
    && (house ? !furnitureAt(map, x, z, .025, y, y, floor) : !streetPropAt(map, x, z, .025, y));
}

const rayPasses = (map, x, z, y) => raySpace(map, x, z, y) && !wallAt(map, x, z, .035, y, y);

export function clearLine(map, from, to, fromY = 0.9, toY = 0.9) {
  const parts = Math.ceil(Math.hypot(distance(from, to), toY - fromY) * 10);
  for (let i = 1; i < parts; i++) {
    const t = i / parts;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    const y = fromY + (toY - fromY) * t;
    if (!rayPasses(map, x, z, y)) return false;
  }
  return true;
}

export function cleanInput(raw = {}, fallback = still) {
  raw ||= {};
  const num = (x, limit) => Number.isFinite(x) ? clamp(x, -limit, limit) : 0;
  const builds = Array.isArray(raw.builds) ? raw.builds.slice(0, 6)
    .filter((b) => Number.isSafeInteger(b?.seq) && b.seq > 0 && Object.hasOwn(STRUCTURES, b.kind)
      && Number.isFinite(b.yaw) && Number.isFinite(b.pitch))
    .map(({ seq, kind, yaw, pitch, size }) => ({ seq, kind, yaw: yaw % TAU, pitch: num(pitch, .65), size: Number.isInteger(size) && WALL_SIZES[size] ? size : 0 }))
    .sort((a, b) => a.seq - b.seq) : [];
  const actions = Array.isArray(raw.actions) ? raw.actions.slice(0, 6)
    .filter((a) => Number.isSafeInteger(a?.seq) && a.seq > 0 && (
      a.kind === "field" ? Object.hasOwn(FIELD, a.key) : ["craft", "consume"].includes(a.kind) && recipe(a.key)
    ))
    .map(({ seq, kind, key }) => ({ seq, kind, key })).sort((a, b) => a.seq - b.seq) : [];
  return {
    forward: num(raw.forward, 1), side: num(raw.side, 1),
    yaw: Number.isFinite(raw.yaw) ? raw.yaw % TAU : fallback.yaw,
    pitch: num(raw.pitch, 0.65), fire: raw.fire === true, use: raw.use === true, reload: raw.reload === true,
    crouch: raw.crouch === true, sprint: raw.sprint === true, jump: Number.isSafeInteger(raw.jump) && raw.jump > 0 ? raw.jump : 0,
    choice: Number.isInteger(raw.choice?.level) && Number.isInteger(raw.choice?.index) ? { level: raw.choice.level, index: raw.choice.index } : null,
    builds, actions,
  };
}

export function createWorld(seed, roster, started, deadline) {
  const map = buildMap(seed);
  const rng = randomFrom(seed ^ 0xa084c2);
  const traffic = streetLife(map, seed);
  map.vehicles = traffic.cars;
  const world = {
    map, rng, players: [], started, deadline, elapsed: 0, enemies: [], loot: [], effects: [], structures: [], glass: [], flow: new Map(), flowAt: -1,
    interiorFlow: new Map(), stockedFloors: new Map(), populatedFloors: new Set(), sleepingEnemies: new Map(), nextResidents: 0,
    nextSpawn: 0.85, opening: true, waveTypes: shuffle([...WAVE_TYPES[0]], rng), spawnIndex: 0,
    cells: 0, totalKills: 0, wave: 1, eventWave: 0, event: null, rest: false,
    order: { ...WAVE_ORDERS[0], count: 0 }, evac: null, result: null, serial: 0,
    vehicles: traffic.cars, npcs: traffic.npcs,
  };
  for (const [i, { user_id, gear }] of roster.entries()) {
    const chosen = Object.hasOwn(GEAR, gear) ? gear : "pulse";
    const start = map.formation[i];
    world.players.push({
      ...start, id: user_id, gear: chosen, yaw: Math.atan2(map.approach.z - start.z, map.approach.x - start.x), pitch: 0, speed: BASE_SPEED,
      y: 0, vy: 0, jumpId: 0, jumpPower: 5.25, crouched: false, quiet: 1, away: false,
      hp: 100, water: 100, hydration: 1, parts: STARTING_PARTS, xp: 0, totalXp: 0, level: 0, offer: [],
      ammo: GEAR[chosen].mag, reserve: Math.round(GEAR[chosen].reserve * 0.73),
      extraReserve: 0, reloadTo: 0, reloadSpeed: 1, cooldown: 0, using: false, noiseTo: 0,
      armor: 1, damage: 1, siphon: 0, shot: 0, hit: 0, damageTaken: 0, damageDone: 0, hits: 0,
      perks: UPGRADES.map(() => 0), synergies: {}, chargedShots: 0, chargeFlash: 0, shield: 0, shieldTo: 0, shieldHit: 0,
      slamTo: 0, running: false,
      kills: 0, classes: TYPES.map(() => 0), collected: 0, crafted: 0, revives: 0, revive: 0,
      streak: 0, streakAt: -STREAK_SECONDS, trace: null,
      building: 0, visited: new Set(), built: 0, buildAck: 0, buildResult: null,
      ...newInventory(), ...initialSurvival(),
      vehicle: 0, contacts: {}, storey: 0, floorRoom: 0,
    });
  }
  for (const p of map.cores) lootAt(world, p, "core");
  const stock = ["parts", "ammo", "water", "med", "xp", "ammo", "water", "upgrade"];
  for (const [i, p] of map.supplies.entries()) lootAt(world, p, stock[i % stock.length]);
  for (const p of map.streetCaches) lootAt(world, p, "container", { caseKind: p.caseKind, caseLabel: p.caseLabel, opened: false });
  const weapons = shuffle(Object.keys(GEAR), rng);
  const materials = Object.keys(COMPONENTS);
  for (const p of map.benches) lootAt(world, p, "bench");
  for (const [i, house] of map.houses.entries()) {
    const supplies = BUILDING_TYPES[house.kind].loot;
    const freeBench = map.cores.every((p) => distance(p, house.workbench) >= .7);
    if (freeBench && house.workbench && i < weapons.length && !map.benches.includes(house.workbench)) lootAt(world, house.workbench, supplies);
    if (i < weapons.length) lootAt(world, house.closet, "weapon", { gear: weapons[i] });
    else lootAt(world, house.closet, supplies);
    if (house.workbench && i % 2 === 0) lootAt(world, house.workbench, "component", { material: materials[(i / 2) % materials.length] });
  }
  for (const [i, bench] of map.benches.entries()) lootAt(world, bench, "component", { material: materials[i % materials.length] });
  return world;
}

function lootAt(world, { x, z, y = 0, storey = 0 }, type, extra = {}) {
  world.loot.push({ x, z, y, storey, type, id: ++world.serial, ...extra });
}

const CASE_LABELS = { market: "Cajón del mercado", hotel: "Suministros del hotel", repair: "Caja de herramientas",
  clinic: "Armario médico", dining: "Despensa", stock: "Caja del depósito", office: "Cajonera",
  studio: "Material del estudio", garage: "Suministros del estacionamiento", mall: "Caja del puesto",
  pharmacy: "Armario de farmacia", retail: "Caja del local", terrace: "Despensa del restaurante" };

function stockFloor(world, p, house) {
  if (!house?.flights) return;
  let stocked = world.stockedFloors.get(house.id);
  if (!stocked) world.stockedFloors.set(house.id, stocked = new Set());
  if (stocked.has(p.storey)) return;
  stocked.add(p.storey);
  const layout = floorLayout(house, p.storey);
  const [first, ...others] = layout.spots.slice().sort((a, b) => distance(a, layout.access) - distance(b, layout.access));
  const location = (spot) => ({ ...spot, y: layout.y, storey: layout.storey });
  const stash = p.storey === 1 ? house.stash : location(first || layout.access);
  lootAt(world, stash, "container", { caseLabel: CASE_LABELS[layout.type], caseKind: layout.info.caseKind, opened: false });
  const limit = Math.min(3, Math.floor(layout.paths.size / 360));
  const caches = [stash];
  for (const spot of layout.spots) {
    if (caches.length > limit) break;
    if (caches.some((item) => distance(spot, item) < 10)) continue;
    lootAt(world, location(spot), "container", { caseLabel: CASE_LABELS[layout.type], caseKind: layout.info.caseKind, opened: false });
    caches.push(spot);
  }
  const other = others.find((spot) => distance(spot, stash) > 2.9);
  if (!other) return;
  const loot = layout.info.loot;
  const materials = Object.keys(COMPONENTS);
  lootAt(world, location(other), loot, { material: loot === "component" ? materials[(house.id + p.storey) % materials.length] : undefined });
  if (!p.storey || layout.type !== "repair") return;
  const bench = others.find((spot) => distance(spot, stash) > 1.4 && distance(spot, other) > 1.2);
  if (bench) lootAt(world, location(bench), "bench");
}

function effect(world, target, type) {
  world.effects.push({ id: ++world.serial, type, x: target.x, z: target.z, y: target.y || 0, tier: target.type, at: world.elapsed });
  if (world.effects.length > 22) world.effects.shift();
}

const reserveCap = (p) => GEAR[p.gear].reserve + p.extraReserve;

function damagePlayer(player, amount, elapsed, useShield = true) {
  const impact = amount * player.armor * (1 - boost(player, "armor", elapsed));
  const blocked = useShield && elapsed < player.shieldTo ? Math.min(player.shield, impact) : 0;
  const damage = Math.min(player.hp, impact - blocked);
  if (blocked > 0) {
    player.shield -= blocked;
    player.shieldHit = elapsed + .26;
  }
  if (damage <= 0 && !blocked) return 0;
  player.hp -= damage;
  player.resting = false;
  player.damageTaken += damage;
  player.hit++;
  return damage;
}

function vehicleImpact(world, owner, car, foe, amount, broken) {
  if (foe) {
    woundEnemy(world, owner, foe, amount, { pierce: true, slow: 1.45 });
    const dx = foe.x - car.x, dz = foe.z - car.z;
    const span = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < 4; i++) walkEnemy(world.map, foe, dx / span * .18, dz / span * .18);
  }
  effect(world, foe || car, broken ? "wreck" : "impact");
  if (broken) tell(owner, "Auto averiado", "El chasis llegó a cero. Baja o repara el auto.", "#ffb18c");
}

function addXp(player, amount) {
  player.xp += amount;
  player.totalXp += amount;
}

function progressOrder(world, id) {
  const order = world.order;
  if (order.id !== id || order.count >= order.target) return;
  order.count++;
  if (order.count < order.target) return;
  for (const p of world.players) if (p.hp > 0 && !p.away) {
    p.parts = Math.min(MAX_PARTS, p.parts + 1);
    addXp(p, 2);
  }
}

function attendBuild(world, p, orders) {
  for (const order of orders || []) {
    if (order.seq <= p.buildAck) continue;
    const site = buildSite(world.map, { ...p, yaw: order.yaw, pitch: order.pitch }, world, order.kind, order.size);
    const rule = site.rule;
    p.buildAck = order.seq;
    p.buildResult = { kind: order.kind, issue: p.vehicle ? "vehicle" : site.issue };
    if (p.buildResult.issue) continue;
    p.parts -= rule.cost;
    p.built++;
    const structure = {
      id: ++world.serial, owner: p.id, tile: site.tile, tiles: site.tiles, x: site.x, z: site.z, kind: order.kind,
      hp: rule.hp ?? 1, length: rule.length, height: rule.height, yaw: site.yaw, y: site.y, storey: site.storey,
      until: rule.duration ? world.elapsed + rule.duration : 0, next: 0,
    };
    world.structures.push(structure);
    if (order.kind === "wall") setWall(world.map, structure, rule.height);
    progressOrder(world, "build");
  }
}

const hasVeil = (enemy, elapsed) => Boolean(TYPES[enemy.type].veil && (elapsed + enemy.id * .38) % 5 < 2.05);
const frenzied = (e) => Boolean(TYPES[e.type].frenzy && e.hp < (e.maxHp || TYPES[e.type].hp) * .45);
const nearLevel = (a, b, radius) => Math.abs((a.y || 0) - (b.y || 0)) < 1.33 && distance(a, b) < radius;
const enemyLine = (map, a, b) => clearLine(map, a, b, (a.y || 0) + .45, (b.y || 0) + .38);

function woundEnemy(world, p, enemy, amount, gear) {
  if (enemy.hp <= 0) return;
  const type = TYPES[enemy.type];
  const veil = hasVeil(enemy, world.elapsed) && !gear.pierce && !gear.slow ? .38 : 1;
  const protectedByWard = !type.ward && world.enemies.some((e) => TYPES[e.type].ward && e.hp > 0
    && nearLevel(enemy, e, 3.8) && enemyLine(world.map, enemy, e));
  const damage = Math.min(enemy.hp, amount * veil * p.damage * (1 + boost(p, "damage", world.elapsed))
    * (gear.pierce ? 1 : type.armor ?? 1) * (protectedByWard ? .72 : 1));
  enemy.hp -= damage;
  p.damageDone += damage;
  if (gear.slow) enemy.slowTo = world.elapsed + gear.slow;
  enemy.hit = world.elapsed;
  if (enemy.hp > 0) return;
  effect(world, enemy, "fall");
  p.kills++;
  p.classes[enemy.type]++;
  world.totalKills++;
  progressOrder(world, "hunt");
  p.streak = world.elapsed - p.streakAt <= STREAK_SECONDS ? p.streak + 1 : 1;
  p.streakAt = world.elapsed;
  addXp(p, type.xp + (p.streak % 3 === 0 ? 2 : 0));
  if (p.hp > 0) p.hp = Math.min(100, p.hp + p.siphon);
  if (p.hp > 0 && hasCombo(p, "shield")) {
    p.shield = Math.min(SHIELD_MAX, (p.shieldTo > world.elapsed ? p.shield : 0) + SHIELD_PER_KILL);
    p.shieldTo = world.elapsed + SHIELD_SECONDS;
  }
  if (type.split) splitEnemy(world, enemy);
  if (world.rng() < 0.69 && world.loot.filter((item) => item.until).length < 36) {
    const pick = world.rng();
    const material = Object.keys(COMPONENTS)[Math.floor(world.rng() * Object.keys(COMPONENTS).length)];
    lootAt(world, enemy, pick < .21 ? "ammo" : pick < .45 ? "parts" : pick < .64 ? "component" : pick < .80 ? "water" : pick < .94 ? "med" : "xp",
      { until: world.elapsed + 70, material });
  }
}

function shotTrace(world, p, eye, reach) {
  const vx = Math.cos(p.yaw);
  const vz = Math.sin(p.yaw);
  const slope = Math.tan(p.pitch);
  let end = 0;
  for (let step = 0.22; step <= reach; step += 0.22) {
    if (!rayPasses(world.map, p.x + step * vx, p.z + step * vz, eye + step * slope)) break;
    end = step;
  }
  if (end < 0.75) return null;
  return [
    round(p.x + 0.62 * vx - 0.21 * vz), round(eye - 0.16), round(p.z + 0.62 * vz + 0.21 * vx),
    round(p.x + end * vx), round(eye + end * slope), round(p.z + end * vz), round(world.elapsed),
  ];
}

function openGlazing(world, p, yaw, eye, reach) {
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const slope = Math.tan(p.pitch);
  for (let step = .10; step <= reach; step += .09) {
    const x = p.x + dx * step, z = p.z + dz * step, y = eye + slope * step;
    if (!raySpace(world.map, x, z, y)) return;
    const wall = wallAt(world.map, x, z, .034, y, y);
    if (!wall) continue;
    if (!wall.glass || y <= wall.sill || y >= wall.lintel || world.map.broken[wall.glass]) return;
    world.map.broken[wall.glass] = 1;
    world.glass.push(wall.glass);
    effect(world, { x, y, z }, "glass");
  }
}

function shoot(world, p) {
  const gear = GEAR[p.gear];
  if (p.cooldown > 0 || p.reloadTo || p.ammo <= 0) return;
  p.ammo--;
  const charged = p.chargedShots > 0;
  if (charged) {
    p.chargedShots--;
    p.chargeFlash = world.elapsed + .15;
  }
  const strength = gear.damage * (charged ? COMBO_VALUES.charge : 1)
    * (p.crouched && hasCombo(p, "ambush") ? COMBO_VALUES.ambush : 1);
  p.cooldown = gear.gap;
  p.noiseTo = world.elapsed + 2.4;
  p.shot++;
  let landed = false;
  const eye = eyeHeight(p);
  let traceReach = gear.reach;
  for (const offset of gear.spread) {
    const yaw = p.yaw + offset;
    const vx = Math.cos(yaw);
    const vz = Math.sin(yaw);
    const targets = [];
    for (const enemy of world.enemies) {
      if (enemy.hp <= 0) continue;
      const dx = enemy.x - p.x;
      const dz = enemy.z - p.z;
      const ahead = dx * vx + dz * vz;
      const y = eye + Math.tan(p.pitch) * ahead;
      const type = TYPES[enemy.type];
      const base = enemy.y || 0;
      if (ahead <= 0 || ahead > gear.reach || y < base + .04 || y > base + type.height) continue;
      if (Math.abs(dx * vz - dz * vx) <= type.radius + 0.09) targets.push([ahead, enemy, y]);
    }
    targets.sort((a, b) => a[0] - b[0]);
    for (const [ahead, enemy, y] of targets) {
      openGlazing(world, p, yaw, eye, ahead);
      if (!clearLine(world.map, p, enemy, eye, y)) continue;
      if (!offset && !gear.pierce) traceReach = ahead;
      landed = true;
      const airborne = enemy.y - storyAt(world.map, enemy).base > .65;
      woundEnemy(world, p, enemy, strength * (airborne ? gear.aerial || 1 : 1), gear);
      if (gear.burn && enemy.hp > 0) enemy.burning = { owner: p.id, until: world.elapsed + gear.burn };
      if (gear.shove && enemy.hp > 0) {
        for (let i = 0; i < 4; i++) walkEnemy(world.map, enemy, vx * gear.shove / 4, vz * gear.shove / 4);
      }
      if (gear.burst) {
        effect(world, enemy, "burst");
        for (const splash of world.enemies) if (splash !== enemy && nearLevel(enemy, splash, gear.burst) && enemyLine(world.map, enemy, splash)) {
          woundEnemy(world, p, splash, strength * 0.63, gear);
        }
      }
      if (gear.chain) {
        const link = world.enemies.find((e) => e !== enemy && e.hp > 0 && nearLevel(enemy, e, gear.chain) && enemyLine(world.map, enemy, e));
        if (link) woundEnemy(world, p, link, strength * 0.74, gear);
      }
      if (!gear.pierce) break;
    }
    if (!targets.length || gear.pierce) openGlazing(world, p, yaw, eye, gear.reach);
  }
  p.trace = shotTrace(world, p, eye, traceReach);
  if (charged && p.trace) p.trace.push(true);
  if (landed) p.hits++;
}

function reload(world, p, input) {
  const gear = GEAR[p.gear];
  const capacity = magazine(p, gear);
  if (p.reloadTo && p.reloadTo <= world.elapsed) {
    const moved = Math.max(0, Math.min(capacity - p.ammo, p.reserve));
    p.ammo += moved;
    p.reserve -= moved;
    p.reloadTo = 0;
    if (moved && hasCombo(p, "charge")) p.chargedShots = CHARGED_SHOTS;
  }
  if (!p.reloadTo && p.reserve > 0 && p.ammo < capacity && (input.reload || (input.fire && !p.ammo))) {
    p.reloadTo = world.elapsed + gear.reload * p.reloadSpeed * (1 - boost(p, "reload", world.elapsed) * .7);
  }
}

export const xpForLevel = (level) => 4 + level * 3;

function upgrade(world, p, pick) {
  if (pick?.level === p.level && p.offer.includes(pick.index)) {
    const mod = UPGRADES[pick.index];
    p.perks[pick.index]++;
    mod.apply(p, GEAR[p.gear]);
    tell(p, mod.label, mod.detail, mod.color);
    for (const recipe of SYNERGIES) if (!hasCombo(p, recipe.key) && completed(p, recipe)) {
      p.synergies[recipe.key] = true;
      tell(p, `Sinergia · ${recipe.label}`, recipe.detail, recipe.color);
    }
    p.offer = [];
  }
  const needed = xpForLevel(p.level);
  if (p.offer.length || p.xp < needed || p.level >= MAX_LEVEL) return;
  p.xp -= needed;
  p.level++;
  const available = shuffle(UPGRADES.map((_, i) => i).filter((i) => perkRank(p, i) < UPGRADES[i].limit), world.rng);
  const partner = available.find((i) => comboWith(p, i));
  if (partner !== undefined) available.unshift(...available.splice(available.indexOf(partner), 1));
  p.offer = available.slice(0, 3);
}

function takeLoot(world, p) {
  world.loot = world.loot.filter((item) => {
    if (distance(item, p) > .59 || Math.abs((item.y || 0) - p.y) > .76 || item.type === "weapon" || item.type === "bench") return true;
    if (!clearLine(world.map, p, item, p.y + .53, (item.y || 0) + .35)) return true;
    const before = { hp: p.hp, xp: p.totalXp, water: p.water, parts: p.parts, reserve: p.reserve };
    let detail = "";
    switch (item.type) {
      case "core": world.cells++; addXp(p, 2); break;
      case "xp": addXp(p, 3); break;
      case "upgrade": addXp(p, xpForLevel(p.level)); break;
      case "med":
        if (p.hp >= 99) return true;
        p.hp = Math.min(100, p.hp + 38);
        break;
      case "water":
        if (p.water >= 99) return true;
        p.water = Math.min(100, p.water + 49);
        break;
      case "parts":
        if (p.parts >= MAX_PARTS) return true;
        grantParts(p, 2);
        break;
      case "component": {
        const amount = gather(p, item.material, 2);
        if (!amount) return true;
        detail = `+${amount} en la mochila`;
        break;
      }
      case "ammo":
        if (p.reserve >= reserveCap(p)) return true;
        p.reserve = Math.min(reserveCap(p), p.reserve + Math.max(8, magazine(p, GEAR[p.gear]) * 2));
        break;
      default: return true;
    }
    p.collected++;
    const properties = [["hp", "vida"], ["xp", "XP"], ["water", "agua"], ["parts", "materiales"], ["reserve", "munición"]];
    const changes = properties.filter(([key]) => p[key] !== before[key]).map(([key, label]) => `+${Math.ceil(p[key] - before[key])} ${label}`);
    const info = itemInfo(item);
    tell(p, info.label, [detail, ...changes, item.type === "core" ? `${world.cells}/${CELL_COUNT}` : ""].filter(Boolean).join(" · "), info.color);
    if (item.type !== "core") progressOrder(world, "supplies");
    return false;
  });
}

function equip(p, gear) {
  const previous = GEAR[p.gear];
  const next = GEAR[gear];
  const capacity = magazine(p, next);
  p.gear = gear;
  p.ammo = capacity;
  p.reserve = Math.min(reserveCap(p), Math.round(p.reserve / magazine(p, previous) * capacity) + capacity);
  p.reloadTo = 0;
  p.chargedShots = 0;
}

export function benchInReach(map, loot, p) {
  return [...map.benches, ...loot.filter((item) => item.type === "bench" && item.storey)]
    .some((b) => distance(b, p) < 2.25 && Math.abs((b.y || 0) - p.y) < .9
      && clearLine(map, p, b, p.y + .9, (b.y || 0) + .9));
}

function attendInventory(world, p, orders) {
  for (const action of orders || []) {
    if (action.seq <= p.actionAck) continue;
    p.actionAck = action.seq;
    const picked = recipe(action.key);
    if (action.kind === "field") {
      const shove = (owner) => {
        const dx = Math.cos(owner.yaw), dz = Math.sin(owner.yaw);
        const foe = world.enemies.find((enemy) => enemy.hp > 0 && Math.abs(enemy.y - owner.y) < .98
          && distance(owner, enemy) < 1.64 && (enemy.x - owner.x) * dx + (enemy.z - owner.z) * dz > .27
          && clearLine(world.map, owner, enemy, eyeHeight(owner), enemy.y + .42));
        if (!foe) return false;
        for (let i = 0; i < 5; i++) walkEnemy(world.map, foe, dx * .18, dz * .18);
        foe.slowTo = world.elapsed + 1.1;
        foe.attackAt = 0;
        effect(world, foe, "impact");
        return true;
      };
      p.actionResult = fieldAction(world, p, action.key, {
        shove,
        effect: (target, kind) => effect(world, target, kind),
        reachable: (item) => clearLine(world.map, p, item, p.y + .67, (item.y || 0) + .64),
      });
    } else if (action.kind === "craft") {
      const bench = benchInReach(world.map, world.loot, p);
      p.actionResult = bench ? craftItem(p, picked) : "Acércate a un banco de trabajo";
    } else p.actionResult = useItem(p, picked, world, world.vehicles?.find((v) => distance(v, p) < 3.5), equip);
  }
}

export function interactionAt(players, loot, p, props = {}, map = null) {
  if (p.hp <= 0) return null;
  if (p.vehicle) return { type: "vehicle", target: props.vehicles?.find((v) => v.id === p.vehicle) };
  const ally = players.find((other) => other.id !== p.id && other.hp <= 0 && !other.away
    && Math.abs(other.y - p.y) < .91 && distance(other, p) < 1.38);
  if (ally) return { type: "revive", ally };
  const visible = (item) => Math.abs(p.y - (item.y || 0)) < 1.2
    && (!map || clearLine(map, p, item, p.y + .9, (item.y || 0) + .85));
  const item = loot.find((item) => (item.type === "bench" || item.type === "weapon") && distance(item, p) < 1.12 && visible(item));
  const person = props.npcs?.find((npc) => distance(npc, p) < 2.1 && visible(npc));
  const car = props.vehicles?.find((v) => distance(v, p) < 3.05 && visible(v));
  const door = map && nearbyDoor(map, p);
  const box = nearbyContainer(loot, p, visible);
  const alarm = props.event?.id === "alarm" && props.event.target && distance(p, props.event.target) < 1.85
    && visible(props.event.target) ? props.event.target : null;
  const options = [
    item && { type: item.type, item, target: item }, person && { type: "npc", target: person },
    car && { type: "vehicle", target: car }, door && { type: "door", target: door.portal, house: door },
    box && { type: "container", target: box }, alarm && { type: "alarm", target: alarm },
  ].filter(Boolean).sort((a, b) => distance(a.target, p) - distance(b.target, p));
  return options[0]?.item || options[0] || null;
}

function attend(world, p, input) {
  const press = input.use && !p.using;
  p.using = input.use;
  if (!press) return;
  const item = interactionAt(world.players, world.loot, p, world, world.map);
  if (!item) return;
  if (item.type === "vehicle" && item.target) { board(world, p, item.target); return; }
  if (item.type === "npc") { talk(world, p, item.target); return; }
  if (item.type === "container") { openCase(world, p, item.target); return; }
  if (item.type === "door") {
    const message = changeDoor(world, p, item.house);
    if (message) tell(p, "Puerta", message);
    return;
  }
  if (item.type === "alarm") {
    world.event = null;
    addXp(p, 3);
    grantParts(p, 2);
    tell(p, "Sirena cortada", "+3 XP · +2 materiales");
    return;
  }
  if (item.type === "bench" && p.parts >= 3) {
    if (p.hp > 96 && p.water > 96 && p.reserve >= reserveCap(p)) return;
    p.parts -= 3;
    p.hp = Math.min(100, p.hp + 28);
    p.water = Math.min(100, p.water + 32);
    p.reserve = Math.min(reserveCap(p), p.reserve + magazine(p, GEAR[p.gear]) * 2);
    p.crafted++;
  } else if (item.type === "weapon") {
    equip(p, item.gear);
    tell(p, GEAR[p.gear].label, "Arma equipada", GEAR[p.gear].color);
    p.collected++;
    world.loot = world.loot.filter((entry) => entry.id !== item.id);
  }
}

function walkEnemy(map, e, dx, dz) {
  const type = TYPES[e.type];
  if (dx) moveAxis(map, e, e.x + dx, e.z, type.radius * .72, type.height, type.fly);
  if (dz) moveAxis(map, e, e.x, e.z + dz, type.radius * .72, type.height, type.fly);
}

const crowdKey = (x, z) => Math.floor(x / 2) + Math.floor(z / 2) * SIZE;

function separation(e, crowd, dt) {
  let dx = 0;
  let dz = 0;
  for (const x of [-2, 0, 2]) for (const z of [-2, 0, 2]) {
    for (const other of crowd.get(crowdKey(e.x + x, e.z + z)) || []) {
      if (e === other || other.hp <= 0 || Math.abs((e.y || 0) - (other.y || 0)) > 1.15) continue;
      const side = e.x - other.x, row = e.z - other.z;
      const span = Math.hypot(side, row);
      const contact = TYPES[e.type].radius + TYPES[other.type].radius + .07;
      if (span <= .01 || span >= contact) continue;
      dx += side / span * (contact - span);
      dz += row / span * (contact - span);
    }
  }
  return [clamp(dx * dt * 4, -.075, .075), clamp(dz * dt * 4, -.075, .075)];
}

function attack(world, enemy, target, living, range) {
  const type = TYPES[enemy.type];
  if (!enemy.attackAt || world.elapsed < enemy.attackAt) return;
  enemy.attackAt = 0;
  enemy.next = world.elapsed + (type.roar ? 1.55 : .78);
  const base = enemy.y || 0;
  const fromY = base + Math.min(.70, type.height * .67);
  for (const p of type.roar ? living : [target]) {
    const car = world.vehicles.find((v) => v.id === p.vehicle);
    if (p.y < base + (type.roar ? .78 : .48) && fromY < p.y + 1.6
      && distance(enemy, p) < range + (car ? 1.25 : .28) && clearLine(world.map, enemy, p, fromY, eyeHeight(p))) {
      if (car?.hp > 0) {
        if (harmCar(car, type.damage * .61 * (type.siege || 1), world.elapsed)) vehicleImpact(world, p, car, null, 0, true);
      } else {
        const hit = damagePlayer(p, type.damage * (frenzied(enemy) ? 1.24 : 1), world.elapsed);
        if (hit && (type.dart || type.damage >= 16)) p.bleed = Math.min(65, (p.bleed || 0) + (type.dart ? 19 : 13));
      }
    }
  }
  if (type.roar) effect(world, enemy, "roar");
}

function followRoutes(world, living) {
  if (world.elapsed < world.flowAt) return;
  const map = world.map;
  const { walk, crawl, air } = map;
  world.interiorFlow.clear();
  world.flow = new Map(living.map((p) => {
    const anchor = groundTarget(map, p);
    const start = cell(anchor.x, anchor.z);
    return [p.id, {
      anchor, ground: [distances(walk, start, 57), distances(crawl, start, 57), distances(air, start, 57)],
    }];
  }));
  world.flowAt = world.elapsed + .53;
}

function enemyAltitude(world, e, type, span, dt) {
  const story = storyAt(world.map, e);
  const floor = floorUnder(world.map, e, type.radius * .72);
  const roof = story.cap - type.height;
  if (type.fly) {
    const flight = span < 1.6 ? .63 : 1.53 + Math.sin(world.elapsed * 5.6 + e.id) * .21;
    e.y += (floor + flight - e.y) * Math.min(1, dt * 9);
  } else if (world.elapsed < e.leapUntil) {
    const progress = (world.elapsed - e.leapAt) / (e.leapUntil - e.leapAt);
    e.y = floor + Math.sin(Math.PI * clamp(progress, 0, 1)) * 1.03;
  } else e.y = Math.max(floor, (e.y || 0) - dt * 4.4);
  e.y = clamp(e.y, floor, Math.max(floor, roof));
}

function wallInFront(world, enemy, yaw) {
  const span = TYPES[enemy.type].radius * .72 + .30;
  const tile = cell(enemy.x + Math.cos(yaw) * span, enemy.z + Math.sin(yaw) * span);
  const { floor, base } = storyAt(world.map, enemy);
  const wall = raisedWall(world.map, tile, floor);
  if (!wall || (enemy.y || 0) >= (floor ? base : 0) + wall - .001) return null;
  return world.structures.find((s) => s.kind === "wall" && (s.storey || 0) === floor && s.tiles.includes(tile));
}

function solidInFront(world, enemy, yaw) {
  const type = TYPES[enemy.type];
  const span = type.radius * .72 + .41;
  const x = enemy.x + Math.cos(yaw) * span, z = enemy.z + Math.sin(yaw) * span;
  const y = enemy.y || 0;
  const slab = wallAt(world.map, x, z, type.radius * .53, y, y + type.height);
  if (slab?.kind === "door" && world.map.doors.get(slab.house)?.closed) {
    if (enemy.next <= world.elapsed) {
      if (hitDoor(world.map, slab.house, type.damage * (type.siege || 1))) effect(world, { x, z, y: .55 }, "impact");
      enemy.next = world.elapsed + .79;
    }
    return 1;
  }
  const car = y < 1.45 && carAt(world.vehicles, x, z, type.radius * .56);
  if (!car) return 0;
  if (car.hp <= 0) return 2;
  if (enemy.next <= world.elapsed) {
    const wreck = harmCar(car, type.damage * .62 * (type.siege || 1), world.elapsed);
    car.lureTo = Math.max(car.lureTo || 0, world.elapsed + 2.3);
    if (wreck) {
      effect(world, car, "wreck");
      const driver = world.players.find((p) => p.id === car.driver);
      if (driver) tell(driver, "Auto averiado", "Los infectados rompieron el chasis.", "#ffb18c");
    }
    enemy.next = world.elapsed + .85;
  }
  return 1;
}

function pulseAttack(world, enemy, type, target, span) {
  if (!type.arc) return false;
  if (enemy.cast) {
    if (world.elapsed < enemy.cast.at) return true;
    const mark = enemy.cast.point;
    enemy.cast = null;
    enemy.castNext = world.elapsed + 4.7;
    effect(world, mark, "arc");
    for (const p of world.players) {
      if (p.hp > 0 && !p.away && Math.abs(p.y - mark.y) < .93 && distance(p, mark) < 1.22
        && clearLine(world.map, enemy, p, enemy.y + .81, eyeHeight(p))) {
        damagePlayer(p, type.damage, world.elapsed);
        p.chilledUntil = world.elapsed + 5;
      }
    }
    return false;
  }
  if (span < 2.75 || span > 8.8 || world.elapsed < (enemy.castNext || 0)) return false;
  if (!clearLine(world.map, enemy, target, enemy.y + .81, eyeHeight(target))) return false;
  enemy.cast = { at: world.elapsed + .73, point: { x: target.x, z: target.z, y: target.y } };
  effect(world, enemy.cast.point, "charge");
  return true;
}

const routeDistance = (flow, tile) => (flow instanceof Map ? flow.get(tile) : flow?.[tile]) ?? -1;

function enemyRoute(world, enemy, p, house, current, routeKind) {
  const via = stairsRoute(world.map, enemy, p);
  if (via?.direct) return { route: distance(enemy, via.point), anchor: via.point, straight: true, via: !via.sameFlight };
  const routes = world.flow.get(p.id);
  if (!house) {
    const flow = routes?.ground[routeKind];
    return { route: routeDistance(flow, current), anchor: routes?.anchor || p, flow, via: false };
  }
  const sameHouse = world.map.rooms[cell(p.x, p.z)] === house.id;
  const anchor = via?.point || (sameHouse ? p : house.entrance);
  if (!sameHouse && !via && distance(enemy, anchor) < 1.20) {
    return { route: distance(enemy, house.door), anchor: house.door, straight: true, via: true };
  }
  const story = enemy.storey || 0;
  const key = `${house.id}/${story}/${cell(anchor.x, anchor.z)}`;
  if (!world.interiorFlow.has(key)) {
    world.interiorFlow.set(key, interiorDistances(floorLayout(house, story).paths, anchor));
  }
  const flow = world.interiorFlow.get(key);
  let route = routeDistance(flow, current);
  if (route < 0) {
    const reachable = neighbors(current).map((tile) => routeDistance(flow, tile)).filter((d) => d >= 0);
    if (reachable.length) route = Math.min(...reachable) + 1;
    else return { route: distance(enemy, anchor) + 2, anchor, straight: true, via: Boolean(via) };
  }
  return { route, flow, anchor, via: Boolean(via) };
}

function enemiesStep(world, living, dt) {
  followRoutes(world, living);
  const crowd = new Map();
  for (const e of world.enemies) if (e.hp > 0) {
    const key = crowdKey(e.x, e.z);
    if (!crowd.has(key)) crowd.set(key, []);
    crowd.get(key).push(e);
  }
  for (const enemy of world.enemies) {
    if (enemy.hp <= 0) continue;
    if (enemy.burning?.until > world.elapsed) {
      const owner = world.players.find((p) => p.id === enemy.burning.owner);
      if (owner) woundEnemy(world, owner, enemy, 8 * dt, {});
      if (enemy.hp <= 0) continue;
    }
    const type = TYPES[enemy.type];
    const current = cell(enemy.x, enemy.z);
    const house = storeyHouse(world.map, enemy.x, enemy.z);
    const routeKind = type.fly || type.leap ? 2 : type.crawl ? 1 : 0;
    let target = null;
    for (const p of living) {
      const leg = enemyRoute(world, enemy, p, house, current, routeKind);
      const route = leg.route;
      const cost = route + Math.abs((enemy.storey || 0) - (p.storey || 0)) * 7;
      if (route < 0 || (target && cost >= target.cost)) continue;
      if (p.crouched && world.elapsed > p.noiseTo && route > 5 * p.quiet * (1 - boost(p, "stealth", world.elapsed)) && !type.roar && !type.flank && !type.fly) continue;
      target = { ...leg, p, cost };
    }
    const span = target ? distance(enemy, target.p) : Infinity;
    enemyAltitude(world, enemy, type, span, dt);
    const loudCar = world.vehicles.find((v) => v.lureTo > world.elapsed && v.hp > 0 && distance(v, enemy) < 28);
    if ((!target || span > 7.5) && loudCar && enemy.y < 1.15) {
      const yaw = Math.atan2(loudCar.z - enemy.z, loudCar.x - enemy.x);
      enemy.heading = yaw;
      if (!solidInFront(world, enemy, yaw)) {
        walkEnemy(world.map, enemy, Math.cos(yaw) * dt * type.speed, Math.sin(yaw) * dt * type.speed);
      }
      continue;
    }
    if (!target) {
      walkEnemy(world.map, enemy, Math.cos(enemy.heading) * dt * 0.48, Math.sin(enemy.heading) * dt * 0.48);
      if (world.rng() * dt > 0.032) enemy.heading += 1.37;
      continue;
    }
    const fromY = (enemy.y || 0) + Math.min(.76, type.height * .70);
    const direct = !target.via && Math.abs(enemy.y - target.p.y) < 1.35
      && span < 6.2 && clearLine(world.map, enemy, target.p, fromY, eyeHeight(target.p));
    if (!target.via && pulseAttack(world, enemy, type, target.p, span)) continue;
    if (type.call && span < 11 && world.elapsed >= (enemy.signal || 0) && clearLine(world.map, enemy, target.p, fromY, eyeHeight(target.p))) {
      enemy.signal = world.elapsed + 8;
      effect(world, enemy, "roar");
      for (const ally of world.enemies) if (ally !== enemy && nearLevel(ally, enemy, 9)) {
        ally.rushTo = Math.max(ally.rushTo || 0, world.elapsed + 1.65);
      }
    }
    const range = (type.roar ? 1.34 : type.radius + .49) + (target.p.vehicle ? .85 : 0);
    attack(world, enemy, target.p, living, range);
    if (enemy.attackAt) continue; // da tiempo a leer el gesto y apartarse
    if (direct && span < range) {
      if (enemy.next <= world.elapsed) enemy.attackAt = world.elapsed + (type.roar ? 0.55 : 0.23);
      continue;
    }
    const next = neighbors(current).find((tile) => {
      const route = routeDistance(target.flow, tile);
      return route >= 0 && route < target.route;
    }) ?? current;
    const goal = direct ? target.p : target.straight || next === current ? target.anchor : center(next);
    let yaw = Math.atan2(goal.z - enemy.z, goal.x - enemy.x);
    const blocked = wallInFront(world, enemy, yaw);
    if (type.leap && enemy.dashAt <= world.elapsed && ((direct && span > 1.5 && span < 4.8) || blocked)) {
      enemy.leapAt = world.elapsed;
      enemy.leapUntil = world.elapsed + .76;
      enemy.leapYaw = yaw;
      enemy.rushTo = enemy.leapUntil;
      enemy.dashAt = world.elapsed + 3.2;
    } else if (type.lunge && direct && span > 2.2 && span < 5 && enemy.dashAt <= world.elapsed) {
      enemy.dashAt = world.elapsed + 3.1;
      enemy.rushTo = world.elapsed + .41;
    }
    if (world.elapsed < enemy.leapUntil) yaw = enemy.leapYaw;
    else if (type.flank && direct && span > 1.9) yaw += enemy.id % 2 ? .38 : -.38;
    else if (type.dart && direct && span > 1.8) yaw += Math.sin(world.elapsed * 7 + enemy.id) * .37;
    if (blocked && world.elapsed >= enemy.leapUntil) {
      if (enemy.next <= world.elapsed) {
        blocked.hp -= type.damage * (type.siege || 1);
        if (blocked.hp <= 0) setWall(world.map, blocked, 0);
        enemy.next = world.elapsed + .74;
      }
      continue;
    }
    const solid = solidInFront(world, enemy, yaw);
    if (solid === 1) continue;
    if (solid === 2) yaw += (enemy.id % 2 ? 1 : -1) * 1.05;
    enemy.heading = yaw;
    const rush = world.elapsed < enemy.rushTo ? 2.22 : 1;
    const slow = world.elapsed < enemy.slowTo ? 0.5 : world.elapsed - enemy.hit < 0.14 ? 0.74 : 1;
    const lit = type.dark && target.p.lamp && span < 9
      && Math.cos(Math.atan2(enemy.z - target.p.z, enemy.x - target.p.x) - target.p.yaw) > .76;
    const step = type.speed * dt * rush * slow * (lit ? .48 : type.dark && !target.p.lamp ? 1.16 : 1) * (frenzied(enemy) ? 1.58 : 1);
    const [dx, dz] = separation(enemy, crowd, dt);
    walkEnemy(world.map, enemy, Math.cos(yaw) * step + dx, Math.sin(yaw) * step + dz);
  }
}

function landingPulse(world, p) {
  if (!p.landed || !hasCombo(p, "landing") || p.slamTo > world.elapsed) return;
  p.slamTo = world.elapsed + COMBO_VALUES.landingCooldown;
  effect(world, p, "slam");
  for (const e of world.enemies) {
    if (e.hp <= 0 || !nearLevel(p, e, COMBO_VALUES.landingRadius) || !enemyLine(world.map, p, e)) continue;
    const dx = e.x - p.x, dz = e.z - p.z;
    const span = Math.hypot(dx, dz) || 1;
    e.slowTo = Math.max(e.slowTo || 0, world.elapsed + 2.2);
    e.attackAt = 0;
    for (let i = 0; i < 6; i++) walkEnemy(world.map, e, dx / span * .19, dz / span * .19);
  }
}

function useStructures(world, living, dt) {
  for (const s of world.structures) {
    const base = s.y || 0;
    if (s.kind === "beacon" && world.elapsed < s.until) {
      for (const p of living) if (p.hp > 0 && Math.abs(p.y - base) < 1.35
        && distance(p, s) < 2.5 && clearLine(world.map, s, p, base + .55, p.y + .6)) {
        p.hp = Math.min(100, p.hp + dt * 3.6);
      }
    } else if (s.kind === "trap" && s.hp > 0 && s.next <= world.elapsed) {
      const foes = world.enemies.filter((e) => e.hp > 0 && Math.abs((e.y || 0) - base) < .55 && distance(e, s) < .84);
      const owner = world.players.find((p) => p.id === s.owner);
      if (!foes.length || !owner) continue;
      for (const e of foes) woundEnemy(world, owner, e, 19, { slow: 2.4 });
      effect(world, s, "burst");
      s.hp--;
      s.next = world.elapsed + .95;
    }
  }
  const before = world.structures.length;
  world.structures = world.structures.filter((s) => s.hp > 0 && (!s.until || world.elapsed < s.until));
  if (world.structures.length !== before) syncWalls(world.map, world.structures);
}

function startWave(world, phase) {
  world.rest = phase.rest && !world.evac;
  if (world.wave === phase.wave) return;
  world.wave = phase.wave;
  const order = WAVE_ORDERS[(world.wave - 1) % WAVE_ORDERS.length];
  world.order = { ...order, count: 0 };
  world.waveTypes = shuffle([...WAVE_TYPES[Math.min(world.wave - 1, WAVE_TYPES.length - 1)]], world.rng);
  world.spawnIndex = 0;
}

const CITY_EVENTS = ["supplies", "blackout", "rush", "rain", "alarm", "roofdrop", "fog"];

function updateWaves(world, living) {
  if (!world.evac && world.event && world.event.until <= world.elapsed) world.event = null;
  const { time } = wavePhase(world.elapsed);
  if (world.eventWave !== world.wave && time >= 9 && !world.rest && !world.evac) {
    world.eventWave = world.wave;
    const kind = CITY_EVENTS[(world.wave - 1) % CITY_EVENTS.length];
    const duration = { supplies: 16, rain: 21, alarm: 20, roofdrop: 30, fog: 20 }[kind] || 13;
    world.event = { id: kind, from: world.elapsed, until: world.elapsed + duration };
    if (kind === "supplies") {
      const spots = world.map.centers.filter((p) => living.some((u) => distance(u, p) > 2 && distance(u, p) < 13));
      const resupply = shuffle(spots, world.rng).slice(0, Math.min(5, 2 + living.length));
      for (const [i, p] of resupply.entries()) lootAt(world, p, ["ammo", "water", "parts", "med", "upgrade"][i], { until: world.elapsed + 65, drop: true });
    } else if (kind === "alarm") {
      const sites = world.map.centers.filter((p) => living.some((u) => distance(u, p) > 7 && distance(u, p) < 24)
        && world.map.walk[cell(p.x, p.z)] && !carAt(world.vehicles, p.x, p.z, .5));
      world.event.target = sites.length ? sites[Math.floor(world.rng() * sites.length)] : world.map.approach;
    } else if (kind === "roofdrop") {
      const near = world.map.houses.filter((h) => h.stash && living.some((p) => distance(p, h.entrance) < 100));
      const houses = near.length ? near : world.map.houses.filter((h) => h.stash);
      const house = houses[Math.floor(world.rng() * houses.length)];
      if (house) {
        const floor = 1 + Math.floor(world.rng() * Math.min(6, house.floors - 1));
        const layout = floorLayout(house, floor);
        const first = layout.spots[0] || layout.access;
        const second = layout.spots.find((spot) => distance(spot, first) >= 1.38) || layout.access;
        const base = { storey: floor, y: layout.y };
        world.event.target = { ...house.entrance, house: house.id, stash: { ...first, ...base } };
        lootAt(world, { ...first, ...base }, "container", {
          drop: true, opened: false, caseLabel: "Alijo de oleada", caseKind: "work", until: world.elapsed + 110,
        });
        lootAt(world, { ...second, ...base }, "upgrade", { drop: true, until: world.elapsed + 105 });
      }
    }
  }
  populateCity(world, living);
  if (!world.rest && world.elapsed >= world.nextSpawn) {
    const tutorial = world.opening;
    spawnWave(world, living);
    const pressure = ["rush", "alarm", "evac"].includes(world.event?.id) ? .33 : 0;
    world.nextSpawn = world.elapsed + (tutorial ? 1.95 : Math.max(.64, 1.93 - world.wave * .13 - (living.length - 1) * .15 - pressure));
  }
}

function updateEvacuation(world, living, dt) {
  if (world.cells < CELL_COUNT) return;
  const exit = world.map.exit;
  const aboard = living.some((p) => distance(p, exit) < .82);
  if (aboard && !world.evac) {
    world.evac = { held: 0, inside: true };
    world.rest = false;
    spawnWave(world, living, 4);
    world.nextSpawn = world.elapsed + .75;
  }
  if (!world.evac) return;
  const evac = world.evac;
  evac.inside = living.some((p) => distance(p, exit) < EVAC_RADIUS);
  if (evac.inside) evac.held = Math.min(EVAC_SECONDS, evac.held + dt);
  world.event = evac.held < EVAC_SECONDS
    ? { id: "evac", from: world.elapsed - evac.held, until: world.elapsed + EVAC_SECONDS - evac.held }
    : null;
  if (aboard && evac.held >= EVAC_SECONDS) world.result = "win";
}

export function stepWorld(world, inputs, dt, now) {
  if (world.result) return;
  world.elapsed = Math.max(0, (Math.min(now, world.deadline) - world.started) / 1000);
  if (now >= world.deadline) { world.result = "time"; return; }
  dt = clamp(dt, 0, 0.05);
  startWave(world, wavePhase(world.elapsed));
  for (const p of world.players) if (p.vehicle && (p.away || p.hp <= 0)) {
    const vehicle = world.vehicles.find((v) => v.id === p.vehicle);
    if (vehicle && !exitCar(world, p, vehicle)) { p.vehicle = 0; vehicle.driver = ""; vehicle.speed = 0; }
  }
  const living = world.players.filter((p) => p.hp > 0 && !p.away);
  if (!living.length) { world.result = "lost"; return; }
  for (const p of living) {
    const input = inputs.get(p.id) || { ...still, yaw: p.yaw, pitch: p.pitch, crouch: p.crouched };
    const sprint = survivalTick(p, input, dt, world.elapsed, isInside(world.map, p));
    p.running = sprint;
    p.landed = false;
    if (p.vehicle) drive(world, p, input, dt, (car, foe, amount, broken) => vehicleImpact(world, p, car, foe, amount, broken));
    else {
      movePlayer(world.map, p, { ...input, sprint }, dt, true, world.elapsed);
      landingPulse(world, p);
    }
    const room = world.map.rooms[cell(p.x, p.z)] || 0;
    if (room) stockFloor(world, p, world.map.houses[room - 1]);
    if (room && room !== p.building) {
      p.visited.add(room);
      progressOrder(world, "explore");
    }
    p.building = room;
    const exertion = Math.min(1, Math.hypot(input.side, input.forward)) * (p.crouched ? 0.07 : 0.24);
    p.water = Math.max(0, p.water - dt * (0.27 + exertion) * p.hydration * (1 - boost(p, "thirst", world.elapsed)));
    if (p.water <= 0) damagePlayer(p, dt * 5.2, world.elapsed, false);
    if (p.hunger <= 0) damagePlayer(p, dt * 1.35, world.elapsed, false);
    if (p.bleed > 0) {
      const resting = p.resting;
      damagePlayer(p, dt * p.bleed * .044, world.elapsed, false);
      p.resting = resting && p.hp > 0;
      p.bleed = Math.max(0, p.bleed - dt * .73);
    }
    if (p.hp <= 0) continue;
    p.cooldown = Math.max(0, p.cooldown - dt);
    reload(world, p, input);
    if (input.fire && !p.vehicle) shoot(world, p);
    attendBuild(world, p, input.builds);
    attendInventory(world, p, input.actions);
    p.hp = Math.min(100, p.hp + dt * boost(p, "recover", world.elapsed));
    if (!p.vehicle) takeLoot(world, p);
    attend(world, p, input);
    upgrade(world, p, input.choice);
  }
  for (const down of world.players.filter((p) => p.hp <= 0 && !p.away)) {
    const helper = living.find((p) => p.hp > 0 && inputs.get(p.id)?.use && Math.abs(p.y - down.y) < .91 && distance(p, down) < 1.38);
    down.revive = helper ? down.revive + dt : 0;
    if (down.revive >= 1.2) {
      down.hp = 42;
      down.water = Math.max(18, down.water);
      down.revive = 0;
      helper.revives++;
    }
  }
  const standing = world.players.filter((p) => p.hp > 0 && !p.away);
  if (!standing.length) { world.result = "lost"; return; }
  updateEvacuation(world, standing, dt);
  if (world.result) return;
  updateWaves(world, standing);
  enemiesStep(world, standing, dt);
  useStructures(world, standing, dt);
  movePeople(world, dt);
  world.enemies = world.enemies.filter((e) => e.hp > 0);
  world.loot = world.loot.filter((item) => !item.until || item.until > world.elapsed);
  world.effects = world.effects.filter((fx) => world.elapsed - fx.at < 0.8);
}

const round = (n) => Math.round(n * 100) / 100;
export function worldFrame(world, seq) {
  const activeFloors = new Map();
  for (const p of world.players) if (!p.away) {
    const room = world.map.rooms[cell(p.x, p.z)];
    if (!room) continue;
    if (!activeFloors.has(room)) activeFloors.set(room, new Set());
    const levels = activeFloors.get(room);
    for (const floor of [p.storey - 1, p.storey, p.storey + 1]) levels.add(floor);
  }
  const nearbyLoot = world.loot.filter((item) => !item.storey || item.drop
    || activeFloors.get(world.map.rooms[cell(item.x, item.z)])?.has(item.storey));
  return {
    revision: REVISION, seq, elapsed: round(world.elapsed), result: world.result, wave: world.wave, cells: world.cells, kills: world.totalKills,
    event: world.event, rest: world.rest, evac: world.evac && { ...world.evac, held: round(world.evac.held) },
    order: { ...world.order },
    glass: world.glass.slice(),
    doors: [...world.map.doors.values()].map((door) => ({ ...door, hp: Math.ceil(door.hp) })),
    vehicles: world.vehicles.map(({ id, x, z, speed, fuel, hp, yaw, kind, driver, hitAt, brokenAt, searched }) =>
      ({ id, x: round(x), z: round(z), speed: round(speed), fuel: Math.ceil(fuel), hp: Math.ceil(hp), yaw: round(yaw), kind, driver, hitAt, brokenAt, searched })),
    npcs: world.npcs.map(({ id, kind, x, z, moving }) => ({ id, kind, x: round(x), z: round(z), moving })),
    players: world.players.map((p) => ({
      id: p.id, x: round(p.x), z: round(p.z), yaw: round(p.yaw), pitch: round(p.pitch), y: round(p.y), crouched: p.crouched,
      hp: Math.ceil(p.hp), water: Math.ceil(p.water), ammo: p.ammo, reserve: p.reserve, reloadTo: p.reloadTo, parts: p.parts,
      speed: round(p.speed), gear: p.gear, kills: p.kills, shot: p.shot, hits: p.hits, hit: p.hit, classes: p.classes.slice(),
      level: p.level, xp: p.xp, totalXp: p.totalXp, offer: p.offer.slice(), revive: round(p.revive), away: p.away,
      damageDone: Math.round(p.damageDone), damageTaken: Math.round(p.damageTaken), collected: p.collected, crafted: p.crafted, revives: p.revives,
      building: p.building, visited: p.visited.size, built: p.built, buildAck: p.buildAck, buildResult: p.buildResult,
      components: { ...p.components }, bag: { ...p.bag }, buffs: { ...p.buffs },
      notices: p.notices.slice(), actionAck: p.actionAck, actionResult: p.actionResult,
      vehicle: p.vehicle, storey: p.storey, floorRoom: p.floorRoom,
      stamina: Math.round(p.stamina), hunger: Math.round(p.hunger), bleed: Math.ceil(p.bleed),
      bandages: p.bandages, rations: p.rations, bottles: p.bottles, lamp: p.lamp, lightCharge: Math.ceil(p.lightCharge),
      sprinting: p.sprinting, running: p.running, resting: p.resting, winded: p.winded, chilledUntil: p.chilledUntil,
      perks: p.perks.slice(), synergies: { ...p.synergies }, chargedShots: p.chargedShots, chargeFlash: p.chargeFlash,
      shield: p.shieldTo > world.elapsed ? Math.ceil(p.shield) : 0, shieldHit: p.shieldHit,
      streak: world.elapsed - p.streakAt <= STREAK_SECONDS ? p.streak : 0,
      trace: p.trace && world.elapsed - p.trace[6] <= 0.28 ? p.trace : null,
    })),
    enemies: world.enemies.map((e) => ({
      id: e.id, x: round(e.x), z: round(e.z), y: round(e.y || 0), type: e.type, hit: e.hit + 0.14 > world.elapsed,
      attacking: Boolean(e.attackAt), slowed: e.slowTo > world.elapsed, rushing: e.rushTo > world.elapsed, hp: Math.ceil(e.hp),
      leaping: e.leapUntil > world.elapsed, frenzy: frenzied(e),
      veil: hasVeil(e, world.elapsed), storey: e.storey || 0, floorRoom: e.floorRoom || 0,
    })),
    loot: nearbyLoot.map(({ id, x, z, y, storey, type, gear, material, drop, opened, caseKind, caseLabel }) =>
      ({ id, x: round(x), z: round(z), y: round(y || 0), storey, type, gear, material, drop, opened, caseKind, caseLabel })),
    structures: world.structures.map(({ id, tile, tiles, owner, kind, x, z, y, storey, hp, until, length, height, yaw }) =>
      ({ id, tile, tiles, owner, kind, x, z, y, storey, hp, until, length, height, yaw })),
    effects: world.effects.slice(),
  };
}
