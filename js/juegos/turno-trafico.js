import { HOUSE, cell, clamp, distance, inBounds, wallAt } from "./turno-ciudad.js";
import { gather, grantParts, tell } from "./turno-inventario.js";
import { TYPES } from "./turno-reglas.js";
import { streetPropAt, streetPropInBox } from "./turno-calle.js";

export const CARS = {
  sedan: { label: "Sedán", length: 4.56, width: 1.82, height: 1.46, color: [.31,.57,.67], speed: 16.5 },
  van: { label: "Furgoneta", length: 5.28, width: 2.02, height: 2.26, color: [.70,.58,.39], speed: 12 },
  truck: { label: "Camioneta", length: 5.37, width: 1.96, height: 1.86, color: [.64,.34,.37], speed: 14 },
};

export const PEOPLE = {
  mechanic: { name: "Inés", role: "Mecánica", color: "#ffd58a", tint: [1.29,1.05,.64], detail: "Presta materiales. Usa los bancos para fabricar equipo y reparar autos." },
  medic: { name: "Noa", role: "Médico", color: "#adf8c2", tint: [.67,1.29,.84], detail: "Cura heridas y repone agua cuando lo necesitas." },
  scout: { name: "Mara", role: "Exploradora", color: "#b2d3ff", tint: [.72,.98,1.31], detail: "Cambia 2 de fibra por 2 de óptica y 1 de circuito." },
};

function axes(v, x, z) {
  const x0 = x - v.x, z0 = z - v.z;
  const vx = Math.cos(v.yaw), vz = Math.sin(v.yaw);
  return [x0 * vx + z0 * vz, z0 * vx - x0 * vz];
}

export function carAt(vehicles, x, z, radius, except = 0) {
  return (vehicles || []).find((v) => {
    if (v.id === except) return false;
    const type = CARS[v.kind];
    const [forward, side] = axes(v, x, z);
    return Math.abs(forward) < type.length / 2 + radius && Math.abs(side) < type.width / 2 + radius;
  });
}

function parkable(map, vehicles, candidate) {
  const type = CARS[candidate.kind];
  if (streetPropInBox(map, candidate, type.length / 2 + .12, type.width / 2 + .12)) return false;
  const dx = Math.cos(candidate.yaw), dz = Math.sin(candidate.yaw);
  for (const a of [-.49 * type.length, 0, .49 * type.length]) for (const b of [-.49 * type.width, .49 * type.width]) {
    const x = candidate.x + dx * a - dz * b, z = candidate.z + dz * a + dx * b;
    const tile = cell(x, z);
    if (!inBounds(x, z) || !map.grid[tile] || map.grid[tile] === HOUSE || map.barriers[tile] || map.raisedWalls[tile]
      || wallAt(map, x, z, .28, 0, type.height) || streetPropAt(map, x, z, .28) || carAt(vehicles, x, z, .39, candidate.id)
      || distance(map.exit, { x, z }) < 2) return false;
  }
  return true;
}

export function streetLife(map, seed = 0) {
  const cars = [];
  const models = Object.keys(CARS);
  const anchors = [
    { x: map.start.x + 3, z: map.start.z + 8 }, { x: 463, z: 202 }, { x: 369, z: 289 }, { x: 177, z: 312 },
    { x: 207, z: 411 }, { x: 158, z: 496 }, { x: 333, z: 507 }, { x: 197, z: 122 },
    { x: 419, z: 101 }, { x: 492, z: 150 }, { x: 330, z: 107 }, { x: 534, z: 419 },
  ];
  for (const [i, anchor] of anchors.entries()) {
    const spots = map.centers.filter((p) => distance(p, anchor) < 12 && map.grid[cell(p.x, p.z)] < HOUSE)
      .sort((a, b) => distance(a, anchor) - distance(b, anchor));
    for (const position of spots) {
      const car = { ...position, id: i + 1, kind: models[(i + (i > 1 ? seed >>> 0 : 0)) % models.length],
        yaw: i === 0 ? Math.PI : i % 3 ? Math.PI / 2 : 0, hp: 100, fuel: i < 3 ? 74 : 38 + i * 2, speed: 0, driver: "",
        hitAt: -5, brokenAt: 0, lureTo: 0, searched: false };
      if (!parkable(map, cars, car) || map.formation.some((p) => carAt([car], p.x, p.z, .8))
        || map.houses.some((house) => carAt([car], house.door.x, house.door.z, .9))) continue;
      cars.push(car);
      break;
    }
  }
  const npcAnchors = [{ x: map.start.x - 4, z: map.start.z + 2 }, { x: map.start.x + 9, z: map.start.z - 15 }, { x: 384, z: 307 }];
  const npcs = Object.keys(PEOPLE).flatMap((kind, i) => {
    const spot = map.centers.filter((p) => distance(p, npcAnchors[i]) < 15 && !carAt(cars, p.x, p.z, 1.35) && !streetPropAt(map, p.x, p.z, .55))
      .sort((a, b) => distance(a, npcAnchors[i]) - distance(b, npcAnchors[i]))[0];
    return spot ? [{ ...spot, home: spot, id: i + 1, kind, moving: false }] : [];
  });
  return { cars, npcs };
}

export function harmCar(car, amount, now) {
  if (car.hp <= 0 || amount <= 0) return false;
  car.hp = Math.max(0, car.hp - amount);
  car.hitAt = now;
  if (car.hp > 0) return false;
  car.brokenAt = now || .001;
  car.speed = 0;
  return true;
}

export function drive(world, p, input, dt, impact = () => {}) {
  const vehicle = world.vehicles.find((car) => car.id === p.vehicle);
  if (!vehicle) return;
  if (vehicle.hp <= 0) {
    exitCar(world, p, vehicle);
    return;
  }
  const type = CARS[vehicle.kind];
  const step = { ...vehicle };
  const powered = step.hp > 0 && step.fuel > 0;
  const tune = vehicle.tune?.until > world.elapsed ? vehicle.tune.amount : 0;
  const throttle = powered ? input.forward : 0;
  const wet = world.event?.id === "rain" ? .74 : 1;
  const brake = throttle && step.speed && Math.sign(throttle) !== Math.sign(step.speed) ? 1.55 * wet : 1;
  if (throttle) step.speed = clamp(step.speed + throttle * dt * 7.8 * brake * (1 + tune), -4.8, type.speed);
  else step.speed *= Math.max(0, 1 - dt * 1.9 * wet);
  step.yaw += input.side * dt * Math.min(1.15, .24 + Math.abs(step.speed) * .14) * (step.speed < 0 ? -1 : 1) * wet;
  step.x += Math.cos(step.yaw) * step.speed * dt;
  step.z += Math.sin(step.yaw) * step.speed * dt;
  if (parkable(world.map, world.vehicles, step)) {
    step.fuel = Math.max(0, step.fuel - Math.abs(step.speed) * dt * .064);
    if (Math.abs(step.speed) > 1.2 && dt > 0) {
      for (const foe of world.enemies) {
        if (foe.hp <= 0 || (foe.y || 0) > 1.12 || (foe.bumpUntil || 0) > world.elapsed
          || distance(step, foe) > type.length || !carAt([step], foe.x, foe.z, .34)) continue;
        foe.bumpUntil = world.elapsed + .8;
        const heavy = Math.abs(step.speed) > 7;
        const broke = harmCar(step, (heavy ? 20 : 9) * (TYPES[foe.type].siege ? 1.4 : 1), world.elapsed);
        impact(step, foe, heavy ? 48 : 21, broke);
        step.speed *= heavy ? .56 : .37;
        step.lureTo = world.elapsed + 5.0;
        if (step.hp <= 0) break;
      }
      if (Math.abs(step.speed) > 5) step.lureTo = Math.max(step.lureTo || 0, world.elapsed + 1.3);
    }
    Object.assign(vehicle, step);
  } else {
    const pace = Math.abs(step.speed);
    if (pace > 1.8) {
      const broke = harmCar(vehicle, pace > 8 ? 18 : 7, world.elapsed);
      impact(vehicle, null, 0, broke);
    }
    vehicle.speed = 0;
  }
  p.x = vehicle.x; p.z = vehicle.z; p.y = .33;
  p.yaw = input.yaw; p.pitch = input.pitch;
}

export function exitCar(world, p, vehicle) {
  for (const turn of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
    const span = Math.abs(turn) === Math.PI / 2 ? CARS[vehicle.kind].width / 2 + .68 : CARS[vehicle.kind].length / 2 + .60;
    const x = vehicle.x + Math.cos(vehicle.yaw + turn) * span;
    const z = vehicle.z + Math.sin(vehicle.yaw + turn) * span;
    if (!inBounds(x, z) || !world.map.nav[cell(x, z)] || world.map.raisedWalls[cell(x, z)] || carAt(world.vehicles, x, z, .26)
      || wallAt(world.map, x, z, .25, 0, 1.76) || streetPropAt(world.map, x, z, .29)) continue;
    p.x = x; p.z = z; p.y = 0; p.vy = 0; p.vehicle = 0; p.storey = 0; p.floorRoom = 0;
    p.jumped = p.landed = false;
    vehicle.driver = ""; vehicle.speed = 0;
    return true;
  }
  return false;
}

export function board(world, p, vehicle) {
  if (p.vehicle) {
    if (!exitCar(world, p, vehicle)) tell(p, "Salida estrecha", "Mueve el auto a un espacio libre.");
    return;
  }
  if (vehicle.driver || vehicle.hp <= 0 || vehicle.fuel <= 0) {
    tell(p, CARS[vehicle.kind].label, vehicle.driver ? "Está ocupado" : !vehicle.hp ? "Repara el chasis desde Acciones (T)" : "Recarga el auto desde la mochila (I)");
    return;
  }
  p.vehicle = vehicle.id;
  p.jumped = p.landed = false;
  vehicle.driver = p.id;
  p.x = vehicle.x; p.z = vehicle.z; p.y = .33;
  p.noiseTo = world.elapsed + 2;
  tell(p, CARS[vehicle.kind].label, "W acelera, S frena, A y D giran. E baja.");
}

export function movePeople(world, dt) {
  for (const npc of world.npcs) {
    npc.moving = false;
    if (world.players.some((p) => p.hp > 0 && distance(p, npc) < 3.2)) continue;
    const direction = world.elapsed * .27 + npc.id * 1.7;
    const home = npc.home;
    const x = home.x + Math.cos(direction) * 2.4, z = home.z + Math.sin(direction) * 2.4;
    const span = Math.hypot(x - npc.x, z - npc.z);
    if (span < .43) continue;
    const vx = npc.x + (x - npc.x) / span * dt * 1.12, vz = npc.z + (z - npc.z) / span * dt * 1.12;
    if (!world.map.nav[cell(vx, vz)] || carAt(world.vehicles, vx, vz, .47)
      || wallAt(world.map, vx, vz, .29, 0, 1.7) || streetPropAt(world.map, vx, vz, .3)) continue;
    npc.x = vx; npc.z = vz; npc.moving = true;
  }
}

export function talk(world, p, npc) {
  const role = PEOPLE[npc.kind];
  const now = world.elapsed;
  const ready = (p.contacts[npc.kind] || 0) <= now;
  let message = role.detail;
  if (npc.kind === "mechanic" && ready) {
    const parts = grantParts(p, 3);
    const cells = gather(p, "charge", 2);
    p.contacts.mechanic = now + 120;
    message = `Te entrega ${parts} materiales y ${cells} celdas de carga. Hay un banco cerca.`;
  } else if (npc.kind === "medic" && ready && (p.hp < 96 || p.water < 96)) {
    p.hp = Math.min(100, p.hp + 30);
    p.water = Math.min(100, p.water + 26);
    p.contacts.medic = now + 60;
    message = "Te atiende y te da agua.";
  } else if (npc.kind === "scout" && p.components.fiber >= 2 && ready) {
    p.components.fiber -= 2;
    gather(p, "optic", 2);
    gather(p, "circuit", 1);
    p.contacts.scout = now + 25;
    message = "Cambiaste 2 de fibra por óptica y circuitos.";
  }
  tell(p, role.name + " · " + role.role, message, role.color);
}
