import { cell, clamp, distance, segmentDistance } from "./turno-ciudad.js";
import { gather, grantParts, tell } from "./turno-inventario.js";
import { COMBO_VALUES, hasCombo } from "./turno-mejoras.js";

export const FIELD = {
  bandage: { label: "Vendarse", hint: "Usa un vendaje para frenar el sangrado", glyph: "+" },
  eat: { label: "Comer", hint: "Una ración recupera saciedad y aguante", glyph: "◆" },
  drink: { label: "Beber", hint: "Usa la botella que guardaste", glyph: "◒" },
  rest: { label: "Descansar", hint: "Recupera aguante mientras te quedas quieto", glyph: "Ⅱ" },
  sprint: { label: "Esprintar", hint: "Correr más rápido consume aguante", glyph: "»" },
  shove: { label: "Empujar", hint: "Aparta al infectado que tienes enfrente", key: "H", glyph: "→" },
  light: { label: "Linterna", hint: "Ilumina lo que tienes delante", key: "L", glyph: "✦" },
  battery: { label: "Cambiar batería", hint: "Usa una celda de carga", glyph: "ϟ" },
  door: { label: "Cerrar puerta", hint: "La puerta cerrada detiene a los infectados", glyph: "▯" },
  brace: { label: "Reforzar puerta", hint: "Cuesta 2 materiales y le da más resistencia", glyph: "▤" },
  search: { label: "Registrar", hint: "Revisa cajas, armarios y maleteros", glyph: "⌕" },
  repair: { label: "Reparar auto", hint: "4 materiales recuperan 34 de chasis", glyph: "◇" },
  horn: { label: "Tocar bocina", hint: "El ruido llama a los infectados cercanos", key: "H", glyph: "◗" },
};

export const initialSurvival = () => ({
  stamina: 100, hunger: 100, bleed: 0, bandages: 1, rations: 1, bottles: 1,
  resting: false, sprinting: false, winded: false, lamp: false, lightCharge: 100, handsAt: 0, chilledUntil: 0,
});

export function nearbyDoor(map, p) {
  if (p.vehicle || p.y > 1) return null;
  return map.houses.find((h) => Math.hypot(h.portal.x - p.x, h.portal.z - p.z) < 1.93) || null;
}

export function nearbyContainer(loot, p, reachable = () => true) {
  return loot.find((item) => item.type === "container" && !item.opened
    && Math.abs((item.y || 0) - p.y) < .72 && distance(item, p) < 1.65 && reachable(item)) || null;
}

export function nearbyVehicle(vehicles, p) {
  return p.vehicle ? vehicles.find((v) => v.id === p.vehicle)
    : p.y < 1.15 ? vehicles.find((v) => distance(v, p) < 3.08) : null;
}

export function doorState(map, id) {
  return map.doors?.get(id) || { id, closed: false, hp: 42, reinforced: false };
}

export function changeDoor(world, p, h, reinforce = false) {
  const door = doorState(world.map, h.id);
  if (door.hp <= 0 && !reinforce) return "La puerta está rota. Puedes reforzarla con materiales.";
  if (reinforce) {
    if (door.reinforced && door.hp > 0) return "La puerta ya está reforzada";
    if (p.parts < 2) return "Necesitas 2 materiales";
  }
  const wall = h.doorWall;
  const closing = reinforce || !door.closed;
  if (closing && [...world.players, ...world.enemies].some((a) =>
    a.hp > 0 && (a.y || 0) < 1.4 && segmentDistance(a.x, a.z, wall.ax, wall.az, wall.bx, wall.bz) < .55 ** 2)) {
    return "El vano está ocupado";
  }
  if (reinforce) {
    p.parts -= 2;
    door.hp = 106;
    door.reinforced = true;
  }
  door.closed = closing;
  world.map.doors.set(h.id, door);
  tell(p, reinforce ? "Puerta reforzada" : closing ? "Puerta cerrada" : "Puerta abierta", "");
  return "";
}

export function hitDoor(map, id, damage) {
  const state = map.doors.get(id);
  if (!state?.closed) return false;
  state.hp = Math.max(0, state.hp - damage);
  if (!state.hp) state.closed = false;
  return !state.closed;
}

function takeReserve(p, key, amount) {
  const count = Math.min(amount, 6 - p[key]);
  p[key] += count;
  return count;
}

export function openCase(world, p, item) {
  if (item.opened) return "Está vacío";
  item.opened = true;
  const bag = [];
  const materials = grantParts(p, item.caseKind === "work" ? 3 : 1);
  if (materials) bag.push(`+${materials} materiales`);
  const supply = item.caseKind === "aid" ? ["bandages", "vendaje"] : item.caseKind === "work"
    ? ["bottles", "botella"] : ["rations", "ración"];
  if (takeReserve(p, supply[0], 1)) bag.push("+1 " + supply[1]);
  if (item.caseKind === "work" && gather(p, "charge", 1)) bag.push("+1 celda de carga");
  p.collected++;
  tell(p, "Registrado", bag.join(" · ") || "La mochila está llena", "#ffd99a");
  return "";
}

function search(world, p, reachable) {
  const item = nearbyContainer(world.loot, p, reachable);
  if (item) return openCase(world, p, item);
  const car = nearbyVehicle(world.vehicles, p);
  if (!car || p.vehicle || car.driver) return "Acércate a un contenedor o maletero";
  if (car.searched) return "El maletero ya está vacío";
  car.searched = true;
  const materials = grantParts(p, 3);
  const charge = gather(p, "charge", 1);
  tell(p, "Maletero registrado", `+${materials} materiales · +${charge} celda de carga`);
  p.collected++;
  return "";
}

function takeSupply(p, key, message, change) {
  if (!p[key]) return "Te falta ese suministro";
  p[key]--;
  change();
  tell(p, message, "");
  return "";
}

export function fieldAction(world, p, key, hooks) {
  const car = nearbyVehicle(world.vehicles, p);
  if (key === "horn" || (key === "shove" && p.vehicle)) {
    if (!p.vehicle || !car) return "Sube al auto para tocar bocina";
    if ((car.hornAt || 0) > world.elapsed) return "La bocina se está enfriando";
    if (car.hp <= 0 || car.fuel <= 0) return "El auto no tiene energía";
    car.hornAt = world.elapsed + 5;
    car.lureTo = world.elapsed + 7;
    p.noiseTo = car.lureTo;
    hooks.effect(car, "horn");
    tell(p, "Bocina", "El ruido atrae infectados");
    return "";
  }
  switch (key) {
    case "bandage":
      if (p.bleed <= 0 && p.hp >= 99) return "No tienes heridas";
      return takeSupply(p, "bandages", "Herida vendada", () => { p.bleed = Math.max(0, p.bleed - 36); p.hp = Math.min(100, p.hp + 13); });
    case "eat":
      if (p.hunger >= 99 && p.stamina >= 99) return "Ya estás saciado";
      return takeSupply(p, "rations", "Ración consumida", () => { p.hunger = Math.min(100, p.hunger + 44); p.stamina = Math.min(100, p.stamina + 24); });
    case "drink":
      if (p.water >= 99) return "Ya estás hidratado";
      return takeSupply(p, "bottles", "Agua de reserva", () => { p.water = Math.min(100, p.water + 52); });
    case "rest":
      if (p.vehicle) return "Baja del auto para descansar";
      p.resting = !p.resting;
      if (p.resting) p.sprinting = false;
      tell(p, p.resting ? "Descansando" : "En pie", p.resting ? "Muévete para levantarte" : "");
      return "";
    case "sprint":
      if (p.vehicle) return "Baja del auto para correr";
      p.sprinting = !p.sprinting;
      p.resting = false;
      return "";
    case "light":
      if (!p.lamp && p.lightCharge <= 0) return "Cambia la batería de la linterna";
      p.lamp = !p.lamp;
      tell(p, p.lamp ? "Linterna encendida" : "Linterna apagada", p.lamp ? `${Math.ceil(p.lightCharge)}% de batería` : "");
      return "";
    case "battery":
      if (p.lightCharge >= 99) return "La batería está llena";
      if (!p.components.charge) return "Te falta una celda de carga";
      p.components.charge--;
      p.lightCharge = 100;
      tell(p, "Batería cambiada", "Linterna al 100%");
      return "";
    case "door":
    case "brace": {
      const h = nearbyDoor(world.map, p);
      if (!h) return "Acércate a una puerta";
      return changeDoor(world, p, h, key === "brace");
    }
    case "search":
      return search(world, p, hooks.reachable);
    case "repair":
      if (!car || p.vehicle || car.driver) return "Acércate a un auto sin conductor";
      if (car.hp >= 100) return "El chasis está en buen estado";
      if (p.parts < 4) return "Necesitas 4 materiales";
      p.parts -= 4;
      car.hp = Math.min(100, car.hp + 34);
      tell(p, "Chasis reparado", `${Math.ceil(car.hp)}% de integridad`);
      return "";
    case "shove": {
      if (p.stamina < 14 || world.elapsed < p.handsAt) return "Necesitas recuperar aguante";
      if (!hooks.shove(p)) return "Apunta a un infectado cercano";
      p.stamina -= 14;
      p.handsAt = world.elapsed + .52;
      p.resting = false;
      return "";
    }
    default:
      return "Acción inválida";
  }
}

export function survivalTick(p, input, dt, now, indoors) {
  const moving = Math.abs(input.forward) + Math.abs(input.side) > .14;
  if (moving || input.fire || input.jump > (p.jumpId || 0)) p.resting = false;
  if (p.stamina >= 27) p.winded = false;
  if (p.stamina <= 9) p.winded = true;
  const sprint = moving && !p.vehicle && !input.crouch && !p.crouched && !p.resting && !p.winded && p.hunger > 3
    && (input.sprint || p.sprinting);
  const reserve = p.hunger > 22 ? 1 : .52;
  const recovery = (p.resting ? indoors ? 25 : 17 : moving ? 4.4 : 10) * reserve;
  const strain = now < p.chilledUntil ? .42 : 1;
  const cost = hasCombo(p, "stamina") ? 16 * COMBO_VALUES.stamina : 16;
  p.stamina = clamp(p.stamina + dt * (sprint ? -cost : recovery * strain), 0, 100);
  p.hunger = Math.max(0, p.hunger - dt * (sprint ? .33 : moving ? .17 : .085));
  if (p.lamp) {
    p.lightCharge = Math.max(0, p.lightCharge - dt * .72);
    if (!p.lightCharge) p.lamp = false;
  }
  return sprint;
}

export const isInside = (map, p) => Boolean(map.rooms[cell(p.x, p.z)]);
