import { cell, center, distance, neighbors, randomFrom, shuffle } from "./turno-ciudad.js";
import { flightAt, onStairs, stairCoordinates, stairPoint, storeyHouse } from "./turno-pisos.js";

// Los muebles se arman con piezas en coordenadas locales. La huella también se usa al moverse y apuntar.
const model = (width, depth, height, pieces) => ({ width, depth, height, pieces });
export const FURNITURE = {
  desk: model(1.80, 1.36, 1.27, [
    [-.90,.90,-.58,.17,.72,.82,"wood"], [-.86,-.67,-.55,.13,0,.72,"dark"],
    [.51,.86,-.55,.13,0,.72,"steel"], [-.28,.34,-.48,-.30,.89,1.26,"dark"],
    [-.24,.30,-.302,-.282,.94,1.21,"glow"], [-.10,.13,-.45,-.31,.81,.97,"steel"],
    [-.41,.24,-.17,.03,.82,.86,"ceramic"], [-.28,.31,.19,.66,.31,.44,"accent"], [-.28,.31,.56,.69,.42,.85,"accent"],
  ]),
  meeting: model(2.55, 2.10, 1.27, [
    [-1.18,1.18,-.40,.40,.71,.83,"wood"], [-.84,-.60,-.32,.32,0,.71,"dark"], [.60,.84,-.32,.32,0,.71,"dark"],
    [-1.17,-.48,.55,.96,.34,.45,"accent"], [.48,1.17,.55,.96,.34,.45,"accent"],
    [-1.17,-.48,-.96,-.55,.34,.45,"accent"], [.48,1.17,-.96,-.55,.34,.45,"accent"],
    [-.62,.53,-.18,.15,.84,.89,"ceramic"], [-.37,.38,-.01,.15,.89,.97,"glow"],
  ]),
  booth: model(2.15, 1.68, 1.06, [
    [-.62,.62,-.56,.56,.71,.80,"wood"], [-.18,.18,-.27,.27,0,.71,"steel"],
    [-1.07,-.69,-.80,.80,.11,.46,"accent"], [.69,1.07,-.80,.80,.11,.46,"accent"],
    [-1.07,-.93,-.80,.80,.44,1.06,"accent"], [.93,1.07,-.80,.80,.44,1.06,"accent"],
    [-.42,-.18,.10,.33,.80,.83,"ceramic"], [.21,.44,-.34,-.11,.80,.83,"ceramic"],
  ]),
  counter: model(2.66, .88, 1.40, [
    [-1.31,1.31,-.34,.34,.04,.96,"accent"], [-1.33,1.33,-.43,.43,.96,1.06,"ceramic"],
    [.48,.99,-.19,.13,1.06,1.34,"dark"], [.61,.91,.13,.15,1.13,1.30,"glow"],
    [-1.20,1.20,.35,.37,.16,.24,"glow"], [-1.20,1.20,.35,.38,.73,.79,"wood"],
  ]),
  shelf: model(2.08, .86, 1.73, [
    [-1.02,1.02,-.08,.08,.08,1.67,"steel"], [-1.04,1.04,-.43,.43,.06,.18,"dark"],
    [-1.04,1.04,-.43,.43,.60,.68,"ceramic"], [-1.04,1.04,-.43,.43,1.12,1.20,"ceramic"],
    [-1.04,1.04,-.43,.43,1.62,1.73,"accent"],
  ]),
  fridge: model(1.28, .82, 1.88, [
    [-.64,.64,-.40,.36,0,1.88,"steel"], [-.55,-.035,.36,.41,.26,1.69,"glass"],
    [.035,.55,.36,.41,.26,1.69,"glass"], [-.48,.48,.41,.42,.53,.59,"glow"],
    [-.48,.48,.41,.42,1.03,1.08,"glow"], [-.48,.48,.41,.42,1.47,1.53,"glow"],
  ]),
  rack: model(1.92, 1.06, 1.62, [
    [-.88,.88,-.48,.48,.05,.19,"wood"], [-.87,-.78,-.07,.07,.19,1.48,"steel"],
    [.78,.87,-.07,.07,.19,1.48,"steel"], [-.86,.86,-.04,.04,1.45,1.54,"steel"],
    [-.69,-.47,-.21,.23,.55,1.40,"accent"], [-.40,-.17,-.23,.25,.64,1.38,"ceramic"],
    [-.05,.19,-.22,.24,.49,1.38,"accent"], [.30,.58,-.23,.26,.71,1.38,"glow"],
  ]),
  kiosk: model(2.20, 1.76, 2.03, [
    [-1.08,1.08,-.84,-.44,.08,1,"accent"], [-1.08,-.63,-.48,.84,.08,1,"accent"],
    [.63,1.08,-.48,.84,.08,1,"accent"], [-1.10,1.10,-.87,-.38,1,1.08,"wood"],
    [-1.10,-1.01,-.84,-.74,1,1.91,"steel"], [1.01,1.10,-.84,-.74,1,1.91,"steel"],
    [-1.10,1.10,-.88,-.27,1.86,2.02,"glow"], [-1.01,1.01,-.48,-.42,.26,.38,"ceramic"],
  ]),
  bed: model(1.64, 2.43, 1.13, [
    [-.82,.82,-1.18,1.16,.13,.38,"dark"], [-.78,.78,-1.12,1.11,.38,.58,"ceramic"],
    [-.78,.78,.04,1.11,.57,.63,"accent"], [-.62,-.067,-.94,-.57,.58,.69,"ceramic"],
    [.067,.62,-.94,-.57,.58,.69,"ceramic"], [-.82,.82,-1.22,-1.06,.24,1.13,"wood"],
  ]),
  couch: model(2.12, 1.00, 1.04, [
    [-1.06,1.06,-.46,.48,.12,.44,"accent"], [-1.04,1.04,-.50,-.28,.44,1.03,"accent"],
    [-1.06,-.82,-.30,.48,.44,.72,"wood"], [.82,1.06,-.30,.48,.44,.72,"wood"],
    [-.74,-.04,-.25,.44,.44,.57,"ceramic"], [.04,.74,-.25,.44,.44,.57,"ceramic"],
  ]),
  crate: model(1.44, 1.26, 1.39, [
    [-.72,.72,-.63,.63,0,.75,"wood"], [-.68,-.51,-.64,.64,.07,.66,"steel"],
    [.51,.68,-.64,.64,.07,.66,"steel"], [-.54,.36,-.50,.48,.75,1.38,"accent"],
    [-.52,.33,-.51,-.49,1.12,1.23,"ceramic"],
  ]),
  cabinet: model(1.12, .77, 1.54, [
    [-.56,.56,-.38,.38,0,1.54,"steel"], [-.51,-.02,.38,.40,.10,1.50,"accent"],
    [.02,.51,.38,.40,.10,1.50,"accent"], [-.17,-.10,.40,.45,.65,.92,"dark"], [.10,.17,.40,.45,.65,.92,"dark"],
  ]),
  workbench: model(2.18, 1.08, 1.55, [
    [-1.09,1.09,-.52,.52,.80,.91,"wood"], [-1.03,-.88,-.43,.43,0,.81,"steel"],
    [.73,1.02,-.44,.44,0,.81,"accent"], [-.77,.78,-.52,-.40,.91,1.55,"steel"],
    [-.72,-.48,-.40,-.33,1.14,1.42,"glow"], [.23,.70,-.24,.24,.91,1.15,"accent"],
  ]),
  car: model(3.92, 1.84, 1.53, [
    [-1.96,1.96,-.70,-.36,.22,.65,"dark"], [-1.96,1.96,.33,.70,.22,.65,"dark"],
    [-1.96,1.96,-.85,.85,.35,.85,"accent"], [-.91,.88,-.75,.75,.85,1.43,"glass"],
    [-.84,.77,-.73,.73,1.42,1.53,"accent"], [1.92,1.97,-.74,-.40,.63,.78,"glow"],
    [1.92,1.97,.40,.74,.63,.78,"glow"],
  ]),
  pillar: model(.82, .82, 2.20, [
    [-.40,.40,-.40,.40,0,2.20,"steel"], [-.41,.41,-.41,.41,.56,.81,"accent"], [-.41,.41,-.41,.41,.88,.97,"dark"],
  ]),
  planter: model(.73, .73, 1.02, [
    [-.36,.36,-.36,.36,0,.49,"ceramic"], [-.25,.25,-.23,.23,.46,.67,"green"],
    [-.16,.18,-.15,.15,.58,.93,"green"], [-.07,.09,-.07,.09,.75,1.02,"glow"],
  ]),
};

const theme = (label, floor, accent, glow, caseKind, loot, furniture) => ({ label, floor, accent, glow, caseKind, loot, furniture });
export const FLOOR_THEMES = {
  market: theme("Mercado", [.36,.43,.39], [.20,.65,.47], [.72,.97,.67], "food", "water", ["shelf", "counter", "fridge", "crate"]),
  hotel: theme("Hotel", [.40,.33,.43], [.48,.47,.78], [.90,.72,.97], "food", "water", ["bed", "couch", "cabinet", "planter"]),
  repair: theme("Taller", [.39,.40,.35], [.71,.48,.22], [.99,.80,.46], "work", "parts", ["workbench", "cabinet", "shelf", "crate"]),
  clinic: theme("Consultorios", [.45,.56,.54], [.26,.65,.64], [.66,.99,.92], "aid", "med", ["bed", "cabinet", "desk", "fridge"]),
  dining: theme("Restaurante", [.47,.33,.27], [.69,.28,.22], [1,.68,.37], "food", "water", ["booth", "booth", "counter", "fridge", "planter"]),
  stock: theme("Depósito", [.37,.35,.40], [.57,.33,.50], [.91,.72,.52], "work", "ammo", ["crate", "shelf", "cabinet", "workbench"]),
  office: theme("Oficinas", [.32,.40,.50], [.25,.49,.71], [.53,.90,1], "work", "component", ["desk", "desk", "meeting", "cabinet", "planter"]),
  studio: theme("Estudios", [.43,.34,.47], [.63,.34,.63], [1,.68,.90], "work", "component", ["workbench", "desk", "couch", "shelf"]),
  garage: theme("Estacionamiento", [.37,.40,.44], [.74,.57,.23], [.95,.84,.62], "work", "parts", ["car", "car", "pillar", "cabinet"]),
  mall: theme("Centro comercial", [.53,.44,.48], [.64,.32,.62], [1,.65,.90], "food", "parts", ["kiosk", "rack", "couch", "planter", "counter"]),
  pharmacy: theme("Farmacia", [.44,.55,.50], [.21,.59,.45], [.65,1,.76], "aid", "med", ["shelf", "shelf", "counter", "fridge", "cabinet"]),
  retail: theme("Locales", [.46,.40,.33], [.77,.38,.43], [1,.81,.60], "work", "parts", ["rack", "counter", "kiosk", "shelf"]),
  terrace: theme("Restaurante panorámico", [.32,.38,.44], [.45,.37,.70], [.98,.69,.51], "food", "xp", ["booth", "counter", "couch", "planter"]),
};

const USES = [
  ["market", "retail", "mall", "dining", "stock"],
  ["hotel", "dining", "hotel", "studio", "hotel"],
  ["repair", "garage", "stock", "office", "studio"],
  ["pharmacy", "clinic", "clinic", "office", "pharmacy"],
  ["dining", "retail", "dining", "office", "studio"],
  ["stock", "garage", "repair", "office", "market"],
];
const TOWER_USE = ["mall", "garage", "garage", "pharmacy", "retail", "dining", "office", "office", "studio", "office", "hotel", "office"];

export function floorTheme(house, level) {
  if (house.floors >= 10) {
    if (level === house.floors - 1) return "terrace";
    if (level < 6) return TOWER_USE[level];
    return TOWER_USE[6 + (level + house.id) % 6];
  }
  const use = USES[house.kind];
  return use[level % use.length];
}

const layouts = new WeakMap();
const intersects = (a, b, room = 0) => Math.abs(a.x - b.x) < a.hx + b.hx + room && Math.abs(a.z - b.z) < a.hz + b.hz + room;

function nearestTile(tiles, target) {
  const tile = cell(target.x, target.z);
  if (tiles.has(tile)) return tile;
  let best = -1, span = Infinity;
  for (const i of tiles) {
    const d = distance(center(i), target);
    if (d < span) { best = i; span = d; }
  }
  return best;
}

export function interiorDistances(tiles, start) {
  const origin = typeof start === "number" && tiles.has(start) ? start : nearestTile(tiles, typeof start === "number" ? center(start) : start);
  const result = new Map();
  if (origin < 0) return result;
  const queue = [origin];
  result.set(origin, 0);
  for (let i = 0; i < queue.length; i++) {
    const tile = queue[i];
    const nextDistance = result.get(tile) + 1;
    for (const next of neighbors(tile)) if (tiles.has(next) && !result.has(next)) {
      result.set(next, nextDistance);
      queue.push(next);
    }
  }
  return result;
}

export function floorLayout(house, storey) {
  let cache = layouts.get(house);
  if (!cache) layouts.set(house, cache = []);
  if (cache[storey]) return cache[storey];
  const type = floorTheme(house, storey);
  const info = FLOOR_THEMES[type];
  const y = storey * house.deck;
  const incoming = flightAt(house, storey - 1);
  const outgoing = flightAt(house, storey);
  const access = incoming ? stairPoint(incoming, incoming.run + .77) : house.entrance;
  const onward = outgoing && stairPoint(outgoing, -.72);
  const landmarks = [access, onward, ...(!storey ? [house.workbench, house.closet, house.portal] : []),
    ...(storey === 1 ? [house.stash] : [])].filter(Boolean);
  const paths = new Set();
  for (const p of house.interior) {
    if (house.flights.some((s) => onStairs(s, p.x, p.z, .05) && (s === incoming || s === outgoing))) continue;
    paths.add(cell(p.x, p.z));
  }
  const connected = interiorDistances(paths, access);
  const required = new Set(landmarks.map((p) => nearestTile(paths, p)).filter((tile) => connected.has(tile)));
  const rng = randomFrom(house.id * 65537 + storey * 8389);
  const props = [], buckets = new Map();
  const target = Math.min(285, Math.max(3, Math.ceil(paths.size * .148)));
  const zones = new Map();
  for (const p of shuffle([...house.interior], rng)) {
    const sector = `${Math.floor(p.x / 7)}:${Math.floor(p.z / 7)}`;
    if (!zones.has(sector)) zones.set(sector, []);
    zones.get(sector).push(p);
  }
  const candidates = [];
  const maxPerZone = Math.max(...[...zones.values()].map((list) => list.length));
  for (let i = 0; i < maxPerZone; i++) {
    for (const list of zones.values()) if (list[i]) candidates.push(list[i]);
  }
  const bounds = (p, hx, hz) => [[p.x - hx, p.z - hz], [p.x + hx, p.z - hz], [p.x - hx, p.z + hz], [p.x + hx, p.z + hz]];
  let free = connected.size;
  const pending = [];

  function commit(obj, touched, blocked) {
    const removed = blocked.filter((tile) => paths.delete(tile));
    const cut = removed.filter((tile) => connected.has(tile)).length;
    free -= cut;
    props.push(obj);
    for (const tile of touched) {
      if (!buckets.has(tile)) buckets.set(tile, []);
      buckets.get(tile).push(obj);
    }
    return { obj, touched, blocked, removed, cut };
  }

  function undo(entry) {
    props.pop();
    free += entry.cut;
    for (const tile of entry.removed) paths.add(tile);
    for (const tile of entry.touched) {
      const list = buckets.get(tile);
      list.pop();
      if (!list.length) buckets.delete(tile);
    }
  }

  function reachable() {
    const route = interiorDistances(paths, access);
    return route.size >= free * .935 && [...required].every((tile) => route.has(tile));
  }

  function validate() {
    if (!pending.length) return;
    if (!reachable()) {
      for (let i = pending.length - 1; i >= 0; i--) undo(pending[i]);
      for (const { obj, touched, blocked } of pending) {
        const entry = commit(obj, touched, blocked);
        if (!reachable()) undo(entry);
      }
    }
    pending.length = 0;
  }

  function place(p, kind, rotated) {
    const spec = FURNITURE[kind];
    const hx = (rotated ? spec.depth : spec.width) / 2;
    const hz = (rotated ? spec.width : spec.depth) / 2;
    const obj = { ...p, kind, hx, hz, y, height: spec.height, yaw: rotated ? Math.PI / 2 : 0 };
    if (bounds(p, hx + .1, hz + .1).some(([x, z]) => !house.interiorTiles.has(cell(x, z)))) return false;
    if (landmarks.some((v) => intersects(obj, { ...v, hx: 0, hz: 0 }, .66))) return false;
    for (const s of [incoming, outgoing].filter(Boolean)) {
      const [along, side] = stairCoordinates(s, p.x, p.z);
      const span = s.dx ? hx : hz, breadth = s.dx ? hz : hx;
      if (along > -1.16 - span && along < s.run + 1.18 + span && Math.abs(side) < s.width / 2 + .58 + breadth) return false;
    }
    const touched = [], blocked = [];
    for (let z = Math.floor(p.z - hz - .58); z <= Math.floor(p.z + hz + .58); z++) {
      for (let x = Math.floor(p.x - hx - .58); x <= Math.floor(p.x + hx + .58); x++) {
        const tile = cell(x, z);
        if (buckets.get(tile)?.some((other) => intersects(obj, other, .57))) return false;
        touched.push(tile);
        if (intersects(obj, { x: x + .5, z: z + .5, hx: 0, hz: 0 }, .39)) {
          if (required.has(tile)) return false;
          blocked.push(tile);
        }
      }
    }
    pending.push(commit(obj, touched, blocked));
    if (pending.length >= 15) validate();
    return true;
  }

  for (const p of candidates) {
    if (props.length >= target) break;
    const kind = info.furniture[Math.floor(rng() * info.furniture.length)];
    const turn = rng() >= .5;
    if (!place(p, kind, turn) && !place(p, kind, !turn) && props.length < target * .65) {
      place(p, info.furniture.includes("cabinet") ? "cabinet" : "planter", turn);
    }
  }
  validate();
  const secured = new Set(interiorDistances(paths, access).keys());
  const spots = candidates.filter((p) => secured.has(cell(p.x, p.z)) && distance(p, access) >= 2.15
    && (!onward || distance(p, onward) >= 1.3) && (!house.stash || storey !== 1 || distance(p, house.stash) >= 1.6));
  return cache[storey] = { house, storey, y, type, info, access, onward, props, buckets, paths: secured, spots };
}

export function furnitureAt(map, x, z, radius, bottom, top, floor = null) {
  const h = storeyHouse(map, x, z);
  if (!h?.flights) return null;
  const level = floor ?? Math.max(0, Math.min(h.floors - 1, Math.floor((bottom + .004) / h.deck)));
  const pieces = floorLayout(h, level).buckets.get(cell(x, z));
  return pieces?.find((p) => top >= p.y && bottom < p.y + p.height - .001
    && intersects(p, { x, z, hx: radius, hz: radius })) || null;
}

export function furnitureSupport(map, actor, radius, floor) {
  const h = storeyHouse(map, actor.x, actor.z);
  if (!h?.flights) return 0;
  const tile = cell(actor.x, actor.z);
  const props = floorLayout(h, floor).buckets.get(tile);
  let support = 0;
  for (const p of props || []) {
    const top = p.y + p.height;
    if ((actor.y || 0) >= top - .014 && intersects(p, { x: actor.x, z: actor.z, hx: radius, hz: radius })) {
      support = Math.max(support, top);
    }
  }
  return support;
}
