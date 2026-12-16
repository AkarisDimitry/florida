import { PARK, cell, distance, inBounds, shuffle } from "./turno-ciudad.js";

// Piezas locales [inicio x, fin x, inicio z, fin z, base, altura, color].
const streetModel = (halfX, halfZ, height, pieces, cache) => ({ halfX, halfZ, height, pieces, cache });
export const STREET_MODELS = {
  lamp: streetModel(.19, .20, 2.65, [
    [-.18,.18,-.19,.19,0,.16,[.30,.40,.47]], [-.095,.095,-.092,.092,.16,3.33,[.28,.43,.50]],
    [-.09,.56,-.08,.08,3.22,3.37,[.31,.46,.54]], [.36,.88,-.19,.19,3.15,3.31,[.64,.90,.82],9],
  ]),
  bench: streetModel(1.04, .38, .78, [
    [-1.03,1.03,-.38,.29,.41,.54,[.55,.43,.33]], [-1.03,1.03,-.37,-.21,.59,.83,[.55,.43,.33]],
    [-.99,-.87,-.31,.25,0,.59,[.35,.53,.57]], [.87,.99,-.31,.25,0,.59,[.35,.53,.57]],
  ]),
  shelter: streetModel(1.65, .63, 1.94, [
    [-1.70,1.70,-.68,.67,2.00,2.13,[.27,.56,.60]], [-1.64,-1.53,-.59,-.48,0,2.04,[.33,.58,.64]],
    [1.53,1.64,-.59,-.48,0,2.04,[.33,.58,.64]], [-1.60,1.60,-.60,-.53,.66,1.94,[.33,.54,.62]],
    [-1.26,1.26,-.52,.34,.38,.52,[.45,.66,.70]], [-1.02,-.90,-.47,.26,0,.41,[.36,.53,.59]],
    [.90,1.02,-.47,.26,0,.41,[.36,.53,.59]], [-1.31,1.31,.60,.67,1.96,2.10,[.64,.93,.90],9],
    [1.22,1.40,-.51,-.45,1.03,1.73,[.89,.65,.43],9],
  ]),
  kiosk: streetModel(1.07, .69, 2.23, [
    [-1.05,1.05,-.66,.66,0,.91,[.57,.37,.50]], [-1.05,-.92,-.63,.56,.91,2.10,[.39,.53,.65]],
    [.92,1.05,-.63,.56,.91,2.10,[.39,.53,.65]], [-1.13,1.13,-.72,.86,2.08,2.23,[.74,.40,.47]],
    [-.96,.96,.73,.86,1.91,2.08,[.83,.58,.58]], [-.90,.90,.75,.79,1.95,2.03,[.97,.76,.53],9],
    [-1.07,1.07,.51,.71,.89,1.01,[.67,.56,.51]], [-.93,.94,-.65,-.56,.91,2.07,[.40,.51,.59]],
  ], ["Puesto de la calle", "food"]),
  bin: streetModel(.87, .57, 1.11, [
    [-.85,.85,-.56,.55,.08,.93,[.27,.45,.36]], [-.88,.88,-.60,.59,.92,1.10,[.28,.38,.34]],
    [-.71,.71,.52,.575,.46,.55,[.49,.63,.44]], [-.54,-.41,-.37,.35,1.10,1.12,[.41,.55,.43]],
    [.41,.54,-.37,.35,1.10,1.12,[.41,.55,.43]],
  ]),
  planter: streetModel(.67, .65, .72, [
    [-.67,.67,-.64,.64,0,.52,[.63,.48,.48]], [-.69,.69,-.66,.66,.50,.65,[.75,.57,.53]],
    [-.54,.54,-.49,.49,.62,1.08,[.26,.53,.47]], [-.35,.34,-.32,.44,.83,1.38,[.31,.67,.54]],
    [-.32,-.18,.15,.28,1.32,1.44,[.91,.51,.68]], [.28,.42,-.34,-.18,1.04,1.19,[.95,.64,.74]],
  ]),
  checkpoint: streetModel(1.23, .34, .74, [
    [-1.22,1.22,-.34,.34,.04,.25,[.47,.49,.49]], [-1.16,1.16,-.26,.26,.24,.71,[.61,.59,.52]],
    [-1.16,1.16,.23,.27,.28,.48,[.78,.56,.31]], [-.83,-.69,.27,.29,.28,.50,[.91,.76,.49]],
    [.62,.76,.27,.29,.28,.50,[.91,.76,.49]], [-1.0,-.71,-.19,.19,.69,.81,[.84,.63,.32],9],
  ]),
  supplies: streetModel(.68, .53, .88, [
    [-.67,.67,-.53,.53,0,.59,[.53,.46,.37]], [-.67,-.53,-.54,.54,.09,.64,[.32,.45,.48]],
    [.53,.67,-.54,.54,.09,.64,[.32,.45,.48]], [-.50,.49,-.33,.38,.58,.85,[.51,.64,.56]],
    [-.12,.14,.38,.43,.63,.81,[.87,.76,.51],9],
  ], ["Suministros de la calle", "work"]),
};

function contains(prop, x, z, pad) {
  const a = (x - prop.x) * prop.vx + (z - prop.z) * prop.vz;
  const b = (z - prop.z) * prop.vx - (x - prop.x) * prop.vz;
  return Math.abs(a) < prop.halfX + pad && Math.abs(b) < prop.halfZ + pad;
}

export function streetPropAt(map, x, z, radius, bottom = 0) {
  return map.streetByTile?.get(cell(x, z))?.find((prop) => bottom < prop.height - .001 && contains(prop, x, z, radius));
}

export function streetPropInBox(map, body, halfX, halfZ) {
  if (!map.streetByTile) return null;
  const vx = Math.cos(body.yaw), vz = Math.sin(body.yaw);
  const reach = Math.hypot(halfX, halfZ) + .5;
  const nearby = new Set();
  for (let z = Math.floor(body.z - reach); z <= Math.floor(body.z + reach); z++) {
    for (let x = Math.floor(body.x - reach); x <= Math.floor(body.x + reach); x++) {
      for (const prop of map.streetByTile.get(cell(x, z)) || []) nearby.add(prop);
    }
  }
  for (const p of nearby) {
    const dx = p.x - body.x, dz = p.z - body.z;
    const cos = Math.abs(p.vx * vx + p.vz * vz);
    const sin = Math.abs(p.vz * vx - p.vx * vz);
    if (Math.abs(dx * vx + dz * vz) > halfX + p.halfX * cos + p.halfZ * sin) continue;
    if (Math.abs(dz * vx - dx * vz) > halfZ + p.halfX * sin + p.halfZ * cos) continue;
    if (Math.abs(dx * p.vx + dz * p.vz) > p.halfX + halfX * cos + halfZ * sin) continue;
    if (Math.abs(dz * p.vx - dx * p.vz) > p.halfZ + halfX * sin + halfZ * cos) continue;
    return p;
  }
  return null;
}

export function streetSupport(map, actor, radius) {
  let top = 0;
  for (const prop of map.streetByTile?.get(cell(actor.x, actor.z)) || []) {
    if (actor.y >= prop.height - .012 && contains(prop, actor.x, actor.z, radius)) top = Math.max(top, prop.height);
  }
  return top;
}

export function streetScenery(city, { rng, barriers, protectedTiles, lanes, approach, exit }) {
  const { grid, nav, rooms, start } = city;
  const streetProps = [], streetCaches = [], streetByTile = new Map();
  const streetBlocked = new Uint8Array(grid.length);
  const candidates = [];
  for (const [width, line] of city.roads) if (width >= 7) {
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i];
      const len = Math.hypot(bx - ax, bz - az);
      const vx = (bx - ax) / len, vz = (bz - az) / len;
      for (let t = 2.6; t < len - 2.5; t += 5.4 + rng() * 7) for (const side of [-1, 1]) {
        const offset = (width / 2 + 1.1 + rng() * 2.1) * side;
        const spot = { x: ax + vx * t - vz * offset, z: az + vz * t + vx * offset };
        if (grid[cell(spot.x, spot.z)] === PARK) candidates.push({ ...spot, vx: vx * side, vz: vz * side });
      }
    }
  }
  for (const p of city.ground) if (grid[cell(p.x, p.z)] === PARK) candidates.push({ ...p, vx: 1, vz: 0 });
  const heading = distance(start, approach);
  const fx = (approach.x - start.x) / heading, fz = (approach.z - start.z) / heading;
  const foreground = [
    [10, -7.4, "checkpoint"], [11.5, 6.9, "lamp"], [17, 6.2, "supplies"],
    [21, -8, "bench"], [23, 8.2, "planter"], [27, -7.7, "shelter"],
  ].map(([forward, side, model]) => ({
    x: start.x + fx * forward - fz * side, z: start.z + fz * forward + fx * side,
    vx: fx, vz: fz, model,
  }));
  const shuffled = shuffle(candidates, rng);
  const list = [
    ...foreground,
    ...shuffled.filter((p) => distance(p, start) < 52),
    ...shuffled.filter((p) => distance(p, start) >= 52),
  ];
  const kinds = ["lamp", "bench", "shelter", "planter", "bin", "bench", "lamp", "kiosk", "supplies", "checkpoint", "planter"];
  const valid = (x, z, compact = false) => {
    if (!inBounds(x, z)) return false;
    const tile = cell(x, z);
    return Boolean(nav[tile] && !rooms[tile] && !barriers[tile] && !protectedTiles[tile]
      && (grid[tile] === PARK || compact));
  };
  for (const p of list) {
    if (streetProps.length >= 330) break;
    if (distance(p, start) < 5.4 || distance(p, approach) < 4.1 || distance(p, exit) < 5.8
      || streetProps.some((prop) => distance(prop, p) < 4.6)) continue;
    const desired = p.model || kinds[Math.floor(rng() * kinds.length)];
    const kind = p.model || (distance(p, start) < 16 && !["lamp","planter","bench"].includes(desired) ? "lamp" : desired);
    const model = STREET_MODELS[kind];
    const prop = { ...p, kind, yaw: Math.atan2(p.vz, p.vx), halfX: model.halfX, halfZ: model.halfZ, height: model.height };
    const at = (x, z) => ({ x: p.x + p.vx * x - p.vz * z, z: p.z + p.vz * x + p.vx * z });
    const sides = [-model.halfZ - .18, model.halfZ + .18];
    const ends = [-model.halfX - .18, 0, model.halfX + .18];
    const compact = p.model || ["lamp", "bench", "planter", "checkpoint"].includes(kind);
    if (!ends.every((x) => sides.every((z) => { const q = at(x, z); return valid(q.x, q.z, compact); }))) continue;
    const radius = Math.ceil(Math.hypot(model.halfX, model.halfZ) + .95);
    const covered = [];
    for (let z = Math.floor(p.z) - radius; z <= Math.floor(p.z) + radius; z++) {
      for (let x = Math.floor(p.x) - radius; x <= Math.floor(p.x) + radius; x++) {
        if (contains(prop, x + .5, z + .5, 1.35)) covered.push({ x: x + .5, z: z + .5, i: cell(x, z) });
      }
    }
    if (covered.some((q) => lanes[q.i] && contains(prop, q.x, q.z, .32))) continue;
    for (const q of covered) {
      if (!streetByTile.has(q.i)) streetByTile.set(q.i, []);
      streetByTile.get(q.i).push(prop);
      if (contains(prop, q.x, q.z, .25)) streetBlocked[q.i] = 1;
    }
    streetProps.push(prop);
    if (model.cache && streetCaches.length < 33) {
      const q = at(0, model.halfZ + .65);
      if (valid(q.x, q.z, true)) streetCaches.push({ ...q, caseLabel: model.cache[0], caseKind: model.cache[1] });
    }
  }
  return { streetProps, streetCaches, streetByTile, streetBlocked };
}
