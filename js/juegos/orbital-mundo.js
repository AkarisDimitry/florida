import {
  AGES, BUILDINGS, CIVS, CIV_IDS, MAX_TECH_LEVEL, MINUTES, MISSIONS, MODULES, PHASES, RESOURCES, SHIPS, SHIP_IDS, SIZES,
  STANCES, TECH_AGES, emptyFleet, fleetSize,
} from "./orbital-reglas.js";
import { connectedLand, makeBoard, observe, refreshIntel, scanArea } from "./orbital-mapa.js";
import {
  SYSTEMS, efficiency, facilities, facilityOutput, installIssue, layoutEffect, makeFacility, placementIssue, recipeIssue,
} from "./orbital-colonia.js";

const BASE = "base", RESEARCH = "research", OPS = "operations";
const MODS = {
  metal: 0, energy: 0, data: 0, startData: 0, research: 0, build: 0, recruit: 0, travel: 0,
  attack: 0, guard: 0, fort: 0, bomber: 0, scout: 0, radar: 0, scan: 0, alert: 0, raid: 0, raidRange: 0,
  recovery: 0, capacity: 0, storage: 0, efficiency: 0, score: 0,
};
const STARTING_STOCK = { metal: 147, energy: 105, water: 24, food: 18, data: 2, silica: 7, carbon: 5, titanium: 3, ice: 6, fuel: 8 };
const TECH_INPUTS = { economy: "polymers", fleet: "alloys", intelligence: "electronics" };
export const TRADE_COSTS = { metal: 2, energy: 1, water: 2, food: 2, silica: 2, carbon: 2, titanium: 3,
  ice: 2, crystal: 3, rare: 4, alloys: 4, ceramics: 4, electronics: 5, polymers: 3, fuel: 3 };
const resources = () => Object.fromEntries(Object.keys(RESOURCES).map((id) => [id, 0]));
const price = (metal = 0, energy = 0, data = 0) => ({ metal, energy, data });
const scalePrice = (value, scale) => Object.fromEntries(Object.entries(value).map(([key, amount]) => [key, Math.round(amount * scale)]));
const enough = (stock, cost) => Object.keys(cost).every((key) => stock[key] >= cost[key]);
const apply = (stock, cost, direction = 1) => Object.keys(cost).forEach((key) => { stock[key] += direction * cost[key]; });
const addShips = (fleet, ships, amount = 1) => SHIP_IDS.forEach((id) => { fleet[id] += amount * (ships?.[id] || 0); });
const clamp = (number, min, max) => Math.min(max, Math.max(min, number));
const getCiv = (id, fallback) => Object.hasOwn(CIVS, id) ? id : fallback;
export const phaseOf = (world) => PHASES.findLast((phase) => phase.from * world.limit <= world.time) || PHASES[0];
export const buildingLimit = (player) => player.ages.has("ascendancy") ? 5 : player.ages.has("automation") ? 4 : 3;
export const unlockedAge = (player, age) => AGES[age].paths.some((path) => path.every((id) => player.ages.has(id)));
export const scoutRange = (player) => 1 + player.bonus.scout + Number(player.reserve.probe > 0);

function tell(world, side, message, tone = "info", target = null) {
  const log = world.players[side].log;
  log.unshift({ id: ++world.serial, time: world.time, message, tone, target });
  if (log.length > 28) log.pop();
}

export function createOrbit({ civ, rival, minutes = 20, size = 13, seed = 1977, training = false } = {}) {
  const timeLimit = (MINUTES.includes(minutes) ? minutes : 20) * 60;
  const board = makeBoard(SIZES.includes(size) ? size : 13, seed);
  const choices = [getCiv(civ, "vigil"), getCiv(rival, CIV_IDS[(seed >>> 0) % CIV_IDS.length])];
  const world = {
    ...board, training, time: 0, limit: timeLimit, goal: Math.round(timeLimit / 60 * 3),
    points: [0, 0], nextIncome: PHASES[0].cycle, cycles: 0, nextScore: Math.ceil(timeLimit * PHASES[1].from),
    serial: 0, result: null, links: [],
    players: choices.map((choice) => {
      const bonus = { ...MODS, ...CIVS[choice].bonus };
      return {
        civ: choice, bonus, stock: { ...resources(), ...STARTING_STOCK, data: STARTING_STOCK.data + bonus.startData },
        reserve: { ...emptyFleet(), interceptor: 2, frigate: 1 }, tech: new Map(), ages: new Set(["settlement"]),
        blueprints: {}, queues: { [BASE]: [], [RESEARCH]: [], [OPS]: [] },
        intel: Array(board.tiles.length).fill(null), scans: new Map(), findings: new Set(), log: [],
        stats: { captures: 0, scans: 0, raids: 0, lost: 0, battles: 0 },
      };
    }),
  };
  if (training) Object.assign(world.players[0].stock, { metal: 380, energy: 215, data: 10 });
  for (const id of world.bases) {
    const { plots, landing } = world.tiles[id].surface;
    plots[landing].building = makeFacility("hub");
  }
  relink(world);
  for (let side = 0; side < 2; side++) tell(world, side, "Build an extractor on a deposit or start an age upgrade.", "intel", world.bases[side]);
  return world;
}

function relink(world) {
  world.links = world.players.map((_, side) => connectedLand(world, side));
  refreshIntel(world);
}

export function stationsHeld(world, side) {
  return world.stations.filter((id) => world.links[side].has(id)).length;
}

export function distanceToSupply(world, side, target) {
  let best = Infinity;
  for (const id of world.links[side]) {
    best = Math.min(best, world.spans[id][target]);
    if (best === 0) break;
  }
  return best;
}

export function visibleSector(world, side, id) {
  const known = world.players[side].intel[id];
  if (known) return known;
  const tile = world.tiles[id];
  if (tile.kind === "base" || tile.kind === "relay") return { id, kind: tile.kind, owner: null, report: null, seen: null };
  return null;
}

export function availableSites(world, side, type) {
  return [...world.links[side]].flatMap((target) => facilities(world.tiles[target], type).map((plot) => ({ target, plot })));
}

export function capacity(world, side) {
  const player = world.players[side];
  const limit = 8 + player.bonus.capacity + availableSites(world, side, "dock").reduce((sum, { plot }) =>
    sum + plot.building.level * 6 + plot.building.systems.buffer * 2, 0);
  const deployed = world.tiles.reduce((total, tile) => total + (tile.owner === side ? fleetSize(tile.guard) : 0), 0);
  const sorties = player.queues[OPS].reduce((total, job) => total + fleetSize(job.fleet), 0);
  const ordered = player.queues[BASE].reduce((total, job) => total + (job.kind === "recruit" ? job.count : 0), 0);
  return { limit, used: fleetSize(player.reserve) + deployed + sorties + ordered };
}

export function income(world, side, cycle = world.cycles + 1) {
  const player = world.players[side], net = resources(), stock = { ...player.stock };
  const flows = availableSites(world, side).map(({ target, plot }) => {
    const flow = facilityOutput(world.tiles[target], plot, cycle);
    if (flow?.out.data && (BUILDINGS[plot.building.type].role || plot.building.type) === "lab") flow.out.data += player.bonus.data;
    return flow;
  }).filter(Boolean);
  const pending = [];
  const record = (flow) => {
    for (const [id, n] of Object.entries(flow.out)) {
      const yieldHere = n * (1 + (id === "metal" || id === "energy" ? player.bonus[id] : 0));
      net[id] += yieldHere;
      stock[id] += yieldHere;
    }
    apply(net, flow.cost, -1);
    apply(stock, flow.cost, -1);
  };
  for (const flow of flows) {
    if (Object.keys(flow.cost).length) pending.push(flow);
    else record(flow);
  }
  for (const flow of pending) {
    if (enough(stock, flow.cost)) record(flow);
    else if (flow.fallback) record(flow.fallback);
  }
  return Object.fromEntries(Object.entries(net).map(([id, n]) => [id, Math.round(n)]));
}

function caps(world, side) {
  const player = world.players[side], limits = resources();
  for (const id of Object.keys(limits)) limits[id] = ["metal", "energy"].includes(id) ? 920 : id === "data" ? 48 : 240;
  limits.energy += player.bonus.storage;
  for (const { target, plot } of availableSites(world, side)) {
    const flow = facilityOutput(world.tiles[target], plot, 3);
    const types = flow ? Object.keys(flow.out) : ["energy"];
    const storage = layoutEffect(plot.building.modules).buffer + plot.building.systems.buffer * 20;
    for (const id of types) limits[id] += storage;
  }
  return limits;
}

export function defaultForce(player, share = .55) {
  return Object.fromEntries(SHIP_IDS.map((id) => [id, Math.ceil(player.reserve[id] * share)]));
}

function fleetFor(player, selection) {
  if (!selection) return defaultForce(player);
  return Object.fromEntries(SHIP_IDS.map((id) => {
    const count = Number(selection[id]);
    return [id, Number.isFinite(count) ? clamp(Math.floor(count), 0, player.reserve[id]) : 0];
  }));
}

function facilitySpeed(world, site) {
  const { target, plot } = site;
  return clamp(1 - (efficiency(world.tiles[target], plot) - 1) * .23 - plot.building.systems.efficiency * .15
    - (plot.building.level - 1) * .075, .42, 1);
}

export function technology(world, side, id) {
  return CIVS[world.players[side].civ].tree.find((item) => item.id === id);
}

function researchOrder(world, side, intent) {
  const player = world.players[side];
  const lab = availableSites(world, side, "lab").sort((a, b) => facilitySpeed(world, a) - facilitySpeed(world, b))[0];
  const speed = (1 + player.bonus.research) * (lab ? facilitySpeed(world, lab) * (lab.plot.building.mode ? .70 : 1) : 1.25);
  const seat = { target: lab?.target ?? world.bases[side], plot: lab?.plot.id ?? world.tiles[world.bases[side]].surface.landing };
  if (player.queues[RESEARCH].some((job) => job.kind === intent.kind && job.id === intent.id)) return { error: "Already in the research queue" };
  if (intent.kind === "age") {
    const age = AGES[intent.id];
    if (!age || player.ages.has(intent.id)) return { error: "Age already unlocked" };
    if (!unlockedAge(player, intent.id)) return { error: "Complete a prerequisite route", cost: age.cost };
    return { ...seat, id: intent.id, name: `${age.label} Age`, cost: age.cost, time: age.time * speed };
  }
  const tech = technology(world, side, intent.id);
  if (!tech) return { error: "Choose a technology" };
  const level = (player.tech.get(tech.id) || 0) + 1;
  if (level > MAX_TECH_LEVEL) return { error: "Maximum research level reached" };
  const cost = scalePrice(price(...tech.cost), 1 + (level - 1) * .42);
  if (level >= 2) cost[TECH_INPUTS[tech.branch]] = level * 2;
  if (level === 3) cost.antimatter = 2;
  if (!player.ages.has(TECH_AGES[tech.id])) return { error: `Requires the ${AGES[TECH_AGES[tech.id]].label} Age`, cost };
  if (tech.needs.some((key) => !player.tech.has(key))) return { error: "Missing prerequisite technology", cost };
  if (!lab) return { error: "Build a supplied laboratory", cost };
  return { ...seat, id: tech.id, level, name: `${tech.name} · Level ${level}`, cost, time: (14 + tech.cost[2] * 2.5 + level * 4) * speed };
}

function moduleCost(modules) {
  const cost = price();
  for (const entry of modules || []) if (MODULES[entry]) {
    for (const [id, n] of Object.entries(MODULES[entry].cost)) cost[id] = (cost[id] || 0) + n;
  }
  return cost;
}

function baseOrder(world, side, intent) {
  const player = world.players[side];
  const tile = world.tiles[intent.target];
  const plot = tile?.surface.plots[intent.plot];
  if (!tile || tile.owner !== side) return { error: "Select a planet you control" };
  if (intent.kind === "repair") {
    if (tile.interrupted <= world.time) return { error: "Select a sabotaged planet" };
    if (distanceToSupply(world, side, tile.id) > 1) return { error: "Requires a neighboring supplied planet" };
    if (player.queues.base.some((job) => job.kind === "repair" && job.target === tile.id)) return { error: "Supply repair already ordered" };
    return { name: "Restore Supply", target: tile.id, cost: price(22, 13), time: 13 };
  }
  if (!world.links[side].has(tile.id)) return { error: "Planet is cut off from supply" };
  if (intent.kind === "trade") {
    if (!Object.hasOwn(TRADE_COSTS, intent.id) || !facilities(tile, "market").length) return { error: "Requires a supplied trade hub" };
    return { name: `Import ${RESOURCES[intent.id].label}`, target: tile.id, id: intent.id, cost: { credits: TRADE_COSTS[intent.id] * 3 }, time: 8 };
  }
  if (!plot) return { error: "Choose a surface plot" };
  const building = plot.building;
  const pending = (kind) => player.queues.base.some((job) => job.target === tile.id && job.plot === plot.id && job.kind === kind);
  const location = { target: tile.id, plot: plot.id };
  if (intent.kind === "recruit") {
    const ship = SHIPS[intent.id];
    const rules = BUILDINGS[building?.type];
    if (!rules || (rules.role || building.type) !== "dock" || !ship) return { error: "Select an operational shipyard" };
    if (ship.age && !player.ages.has(ship.age)) return { error: `Requires the ${AGES[ship.age].label} Age` };
    const count = clamp(Math.floor(Number(intent.count) || 1), 1, 3);
    const hold = capacity(world, side);
    if (hold.used + count > hold.limit) return { error: "Fleet capacity reached" };
    return {
      ...location, name: `${ship.label} ×${count}`, id: intent.id, count, facility: building.type,
      cost: { ...price(ship.metal * count, Math.ceil(ship.energy * count * (building.mode ? 1.25 : 1))),
        ...scalePrice(ship.cost || {}, count) },
      time: ship.time * (1 + (count - 1) * .55) * clamp(1 + player.bonus.recruit, .40, 1.5)
        * facilitySpeed(world, { target: tile.id, plot }) * (building.mode ? .72 : 1),
    };
  }
  if (intent.kind === "system") {
    if (!building || !Object.hasOwn(SYSTEMS, intent.id)) return { error: "Choose a building technology" };
    const level = building.systems[intent.id] + 1;
    if (level > 2) return { error: "Maximum system level reached" };
    if (building.level < level + 1) return { error: `Requires building level ${level + 1}` };
    if (intent.id !== "output" && !building.systems.output) return { error: "Requires Output Level 1" };
    if (pending("system")) return { error: "A building system is already in the queue" };
    const cost = { metal: 15 * level, energy: 6 * level, data: level };
    if (level === 2) cost.electronics = 2;
    return { ...location, id: intent.id, facility: building.type, level, name: `${SYSTEMS[intent.id].label} · ${BUILDINGS[building.type].label}`, cost, time: 9 + level * 4 };
  }
  const spec = BUILDINGS[intent.id];
  if (!spec) return { error: "Select a building" };
  if (pending("build")) return { error: "Construction already ordered on this plot" };
  if (building && building.type !== intent.id) return { error: "This plot is occupied" };
  if (!building) {
    const error = placementIssue(tile, plot, intent.id, player);
    if (error) return { error };
  }
  if (building?.level >= buildingLimit(player)) return { error: building.level < 5 ? "Unlock Automation or Ascendancy for higher levels" : "Maximum level reached" };
  const level = (building?.level || 0) + 1, scale = 1 + (level - 1) * .47;
  const modules = level === 1 ? player.blueprints[intent.id]?.slice() : null;
  const cost = scalePrice(price(spec.metal, spec.energy), scale);
  if (level >= 3) Object.assign(cost, { alloys: (level - 2) * 4, polymers: level - 1 });
  if (level >= 4) Object.assign(cost, { ceramics: 4, electronics: 3 });
  if (level === 5) Object.assign(cost, { nanites: 2, antimatter: 2 });
  for (const [id, n] of Object.entries(moduleCost(modules))) cost[id] = (cost[id] || 0) + n;
  return {
    ...location, name: `${spec.label} · Level ${level}`, id: intent.id, level, modules, cost,
    time: spec.time * scale * clamp(1 + player.bonus.build - player.bonus.efficiency * .5, .4, 1.5),
  };
}

function expedition(world, side, intent) {
  const player = world.players[side];
  const tile = world.tiles[intent.target];
  if (!tile) return { error: "Choose a planet" };
  const known = visibleSector(world, side, tile.id), mission = MISSIONS[intent.kind];
  const distance = distanceToSupply(world, side, tile.id), supplied = world.links[side].has(tile.id);
  const hostile = ["capture", "raid"].includes(intent.kind);
  if (player.queues[OPS].some((job) => job.target === tile.id && (job.kind === intent.kind
    || hostile && ["capture", "raid"].includes(job.kind)))) return { error: "Mission already ordered for this planet" };
  const force = ["scout", "recall"].includes(intent.kind) ? null : fleetFor(player, intent.fleet);
  const stance = Object.hasOwn(STANCES, intent.stance) ? intent.stance : "steady";
  if (hostile && !player.ages.has("interplanetary")) return { error: "Requires the Interplanetary Age" };
  if (hostile && !availableSites(world, side, "dock").length) return { error: "Build a supplied shipyard" };
  if (intent.kind === "scout" && distance > scoutRange(player)) return { error: "Outside scout range" };
  if (intent.kind === "capture") {
    if (tile.kind === "base" || known?.owner === side) return { error: "Choose a colonizable planet" };
    if (distance > 1) return { error: "Requires a neighboring supplied planet" };
  } else if (intent.kind === "raid") {
    if (tile.kind === "base" || known?.owner !== 1 - side) return { error: "Target an identified enemy planet" };
    if (distance > 2 + player.bonus.raidRange) return { error: "Outside raid range" };
  } else if (["reinforce", "recall"].includes(intent.kind)) {
    if (!supplied) return { error: "Requires a supplied planet you control" };
    if (intent.kind === "recall" && !fleetSize(tile.guard)) return { error: "The garrison is empty" };
  }
  if (force && !fleetSize(force)) return { error: "Select ships from your reserve" };
  const founding = intent.kind === "capture" && known?.owner !== 1 - side;
  const name = intent.kind === "capture" && !founding ? "Capture Planet" : mission.label;
  const cost = { energy: mission.energy + Math.max(0, distance - 1) * 3 + Math.floor(fleetSize(force) / 4) };
  if (founding) Object.assign(cost, { food: 4, fuel: 2 });
  return {
    name, target: tile.id, fleet: force, stance, hold: Boolean(intent.hold), cost,
    time: (mission.time + distance * mission.step) * clamp(1 + player.bonus.travel, .35, 1.5),
  };
}

const orderType = (kind) => Object.hasOwn(MISSIONS, kind) ? OPS
  : ["age", "research"].includes(kind) ? RESEARCH
  : ["build", "recruit", "repair", "trade", "system"].includes(kind) ? BASE : null;
const slots = (world, type) => type === OPS ? phaseOf(world).sorties : 1;

export function quote(world, side, intent) {
  const queue = orderType(intent.kind);
  if (!queue || !world.players[side]) return { error: "Unknown order" };
  const order = queue === BASE ? baseOrder(world, side, intent)
    : queue === RESEARCH ? researchOrder(world, side, intent) : expedition(world, side, intent);
  if (order.error) return order;
  const player = world.players[side];
  return {
    ...order, kind: intent.kind, queue, time: Math.max(5, Math.ceil(order.time * phaseOf(world).time)),
    error: world.result ? "Match complete"
      : player.queues[queue].length >= slots(world, queue) + 1 ? "Order queue is full"
      : enough(player.stock, order.cost) ? "" : "Insufficient resources",
  };
}

function startOrders(world, player) {
  for (const [type, jobs] of Object.entries(player.queues)) {
    let free = slots(world, type) - jobs.filter((job) => job.finish !== null).length;
    for (const job of jobs) if (free > 0 && job.finish === null) {
      job.start = world.time;
      job.finish = world.time + job.time;
      free--;
    }
  }
}

export function issue(world, side, intent) {
  const order = quote(world, side, intent);
  if (order.error) return order;
  const player = world.players[side];
  apply(player.stock, order.cost, -1);
  if (order.fleet) addShips(player.reserve, order.fleet, -1);
  const job = { ...order, number: ++world.serial, start: null, finish: null, announced: false };
  player.queues[order.queue].push(job);
  startOrders(world, player);
  return { job };
}

export function cancelOrder(world, side, number) {
  const player = world.players[side];
  if (!player || world.result) return false;
  const job = Object.values(player.queues).flat().find((order) => order.number === number);
  if (!job) return false;
  player.queues[job.queue] = player.queues[job.queue].filter((order) => order !== job);
  apply(player.stock, scalePrice(job.cost, job.finish === null ? 1 : .5));
  addShips(player.reserve, job.fleet);
  startOrders(world, player);
  return true;
}

export function configure(world, side, intent) {
  const player = world.players[side];
  const tile = world.tiles[intent.target];
  const building = tile?.surface.plots[intent.plot]?.building;
  if (world.result || !building || !world.links[side]?.has(tile.id)) return "Requires a supplied building";
  if (intent.kind === "mode") {
    if (!BUILDINGS[building.type].modes?.[intent.mode] || building.mode === intent.mode) return "Choose another mode";
    if (building.ready > world.time) return "Wait for calibration to finish";
    if (player.stock.energy < 5) return "Switching modes costs 5 energy";
    player.stock.energy -= 5;
    building.mode = intent.mode;
    building.ready = world.time + Math.ceil(10 * phaseOf(world).time);
    refreshIntel(world);
  } else if (intent.kind === "recipe") {
    const error = recipeIssue(building, intent.id, player);
    if (error) return error;
    building.recipe = intent.id;
  } else if (intent.kind === "blueprint") {
    player.blueprints[building.type] = building.modules.slice();
  } else if (intent.kind === "module") {
    const error = installIssue(building, intent.slot, intent.part);
    if (error) return error;
    const cost = intent.part ? MODULES[intent.part].cost : {};
    if (!enough(player.stock, cost)) return "Insufficient resources";
    apply(player.stock, cost, -1);
    building.modules[intent.slot] = intent.part;
  } else if (intent.kind === "move") {
    const part = building.modules[intent.from];
    if (!MODULES[part] || building.modules[intent.slot] || !Number.isInteger(intent.slot) || intent.slot < 0 || intent.slot > 8) return "Choose an empty module slot";
    building.modules[intent.from] = null;
    building.modules[intent.slot] = part;
  } else return "Unknown configuration";
  return "";
}

export function threats(world, side) {
  const lead = 11 + world.players[side].bonus.alert + availableSites(world, side, "radar")
    .reduce((best, { plot }) => Math.max(best, plot.building.level * 3 + plot.building.mode * 5 + plot.building.systems.output * 2), 0);
  return world.players[1 - side].queues[OPS].filter((job) => job.finish !== null && job.finish - world.time <= lead
    && ["capture", "raid"].includes(job.kind) && world.tiles[job.target].owner === side)
    .map((job) => ({ number: job.number, target: job.target, kind: job.kind, finish: job.finish, announced: job.announced }));
}

function abortOrder(world, side, job, message) {
  const player = world.players[side];
  apply(player.stock, scalePrice(job.cost, .65));
  addShips(player.reserve, job.fleet);
  tell(world, side, message, "warning", job.target);
}

function completeBase(world, side, job) {
  const tile = world.tiles[job.target], player = world.players[side];
  const plot = tile.surface.plots[job.plot], building = plot?.building;
  if (job.kind === "repair") {
    if (tile.owner !== side || distanceToSupply(world, side, tile.id) > 1) return abortOrder(world, side, job, "Lost access to the supply lane under repair.");
    tile.interrupted = 0;
    tell(world, side, `Supply restored at ${tile.name}.`, "own", tile.id);
    return;
  }
  if (tile.owner !== side || !world.links[side].has(tile.id) || job.facility && building?.type !== job.facility) {
    return abortOrder(world, side, job, `${job.name} interrupted at ${tile.name}.`);
  }
  if (job.kind === "age" || job.kind === "research") {
    if (!building) return abortOrder(world, side, job, "Research interrupted. The facility was lost.");
    const age = job.kind === "age", upgrade = age ? AGES[job.id] : technology(world, side, job.id);
    if (age) player.ages.add(job.id);
    else player.tech.set(job.id, job.level);
    const factor = age || job.level === 1 ? 1 : (job.level === 2 ? .6 : .4);
    for (const [key, value] of Object.entries(upgrade.bonus)) {
      player.bonus[key] += Number.isInteger(value) ? Math.max(1, Math.round(value * factor)) : value * factor;
    }
  } else if (job.kind === "recruit") player.reserve[job.id] += job.count;
  else if (job.kind === "system") building.systems[job.id] = job.level;
  else if (job.kind === "trade") {
    if (!facilities(tile, "market").length) return abortOrder(world, side, job, "The trade hub was lost.");
    player.stock[job.id] += 3;
  } else if (job.kind === "build") {
    if (job.level > 1 && building?.type !== job.id || job.level === 1 && building) return abortOrder(world, side, job, "The construction plot changed.");
    plot.building = building || makeFacility(job.id, job.modules);
    plot.building.level = job.level;
  }
  tell(world, side, `${job.name} completed at ${tile.name}.`, job.queue === RESEARCH ? "intel" : "own", tile.id);
}

function fortPower(bastion, attackers) {
  if (!bastion) return 0;
  const ships = Math.max(1, fleetSize(attackers));
  const resistant = (attackers?.interceptor || 0) + (attackers?.frigate || 0);
  return 14 * bastion.level * (bastion.mode ? 1 + .54 * resistant / ships : 1.28);
}

function fleetPower(ships, foes, hasBastion, bonus = MODS) {
  const opposition = fleetSize(foes);
  return SHIP_IDS.reduce((total, id) => {
    const ship = SHIPS[id], match = opposition ? (foes?.[ship.target] || 0) / opposition : 0;
    const siege = id === "bomber" ? (hasBastion ? .62 : 0) + bonus.bomber : 0;
    return total + (ships?.[id] || 0) * ship.power * (1 + (ship.counter - 1) * match + siege);
  }, 0);
}

function combat(attacker, guard, fort, stance, attackBonus, guardBonus, supplied) {
  const own = fleetPower(attacker, guard, fort > 0, attackBonus) * (1 + attackBonus.attack) * STANCES[stance].power;
  const rival = (fleetPower(guard, attacker, false, guardBonus) * (1 + guardBonus.guard)
    + fort * (1 + guardBonus.fort)) * (supplied ? 1 : .74);
  return { own, rival };
}

export function forecast(world, side, target, fleet, stance = "steady") {
  const memory = visibleSector(world, side, target), info = memory?.report;
  if (!info || info.at < world.time - 90 || !Object.hasOwn(STANCES, stance)) return null;
  const fort = fortPower(info.buildings.bastion, fleet) * (info.bastions || 1);
  const value = combat(fleet, info.guard, fort, stance, world.players[side].bonus, MODS, info.connected || memory.owner === -1);
  return { ...value, age: world.time - info.at, owner: memory.owner };
}

function survivors(ships, ratio, stance, win = false) {
  const fraction = ratio <= 0 ? 0 : clamp(.11 + .40 * ratio, 0, .94) * STANCES[stance].losses;
  const fleet = Object.fromEntries(SHIP_IDS.map((id) => [id, Math.max(0, (ships?.[id] || 0) - Math.round((ships?.[id] || 0) * fraction))]));
  if (fraction > .27 && fleetSize(fleet) === fleetSize(ships) && fleetSize(ships)) fleet[SHIP_IDS.find((id) => fleet[id] > 0)]--;
  if (win && !fleetSize(fleet) && fleetSize(ships)) fleet[SHIP_IDS.find((id) => ships[id] > 0)] = 1;
  return fleet;
}

function occupy(world, side, tile, job, fleet) {
  tile.owner = side;
  tile.interrupted = 0;
  tile.guard = emptyFleet();
  const landing = tile.surface.plots[tile.surface.landing];
  landing.building ||= makeFacility("hub", world.players[side].blueprints.hub);
  if (job.hold) addShips(tile.guard, fleet);
  else addShips(world.players[side].reserve, fleet);
  world.players[side].stats.captures++;
  tell(world, side, `You control ${tile.name}${job.hold ? " with a garrison" : ""}.`, "own", tile.id);
}

function assault(world, side, job, tile) {
  const player = world.players[side], owner = tile.owner, enemy = world.players[owner];
  const fort = facilities(tile, "bastion").reduce((n, plot) => n + fortPower(plot.building, job.fleet) * efficiency(tile, plot), 0);
  const { own, rival } = combat(job.fleet, tile.guard, fort, job.stance, player.bonus, enemy?.bonus || MODS,
    owner < 0 || world.links[owner].has(tile.id));
  const win = own > rival;
  const live = survivors(job.fleet, rival / Math.max(1, own), job.stance, win);
  const locals = survivors(tile.guard, own / Math.max(1, rival), "steady");
  player.stats.lost += fleetSize(job.fleet) - fleetSize(live);
  if (enemy) {
    enemy.stats.lost += fleetSize(tile.guard) - fleetSize(locals);
    enemy.stats.battles++;
    player.stats.battles++;
  }
  tile.guard = locals;
  if (!win) {
    addShips(player.reserve, live);
    tell(world, side, `The defenders held ${tile.name}.`, "warning", tile.id);
    if (enemy) tell(world, owner, `You defended ${tile.name}.`, "own", tile.id);
  } else if (job.kind === "raid") {
    tile.interrupted = Math.max(tile.interrupted, world.time + Math.max(14, 37 + player.bonus.raid - enemy.bonus.recovery));
    addShips(player.reserve, live);
    player.stats.raids++;
    const loot = Math.min(enemy.stock.metal, 22 + fleetSize(live) * 2);
    enemy.stock.metal -= loot;
    player.stock.metal += loot;
    tell(world, side, `You cut supply at ${tile.name} and salvaged ${loot} metal.`, "own", tile.id);
    tell(world, owner, `Raid at ${tile.name}. Restore the supply line or open an alternate route.`, "danger", tile.id);
  } else {
    if (enemy) {
      addShips(enemy.reserve, locals);
      tell(world, owner, `You lost ${tile.name}.`, "danger", tile.id);
      for (const plot of facilities(tile)) {
        if (plot.building.level > 1 || plot.building.type === "hub") plot.building.level = Math.max(1, plot.building.level - 1);
        else plot.building = null;
      }
    }
    occupy(world, side, tile, job, live);
    if (enemy) observe(world, owner, tile.id);
  }
  scanArea(world, side, tile.id);
}

function completeMission(world, side, job) {
  const tile = world.tiles[job.target], player = world.players[side];
  const connected = world.links[side].has(tile.id), distance = distanceToSupply(world, side, tile.id);
  if (job.kind === "scout") {
    if (distance > scoutRange(player)) return abortOrder(world, side, job, `The probe lost access to ${tile.name}.`);
    scanArea(world, side, tile.id);
    const finds = !player.findings.has(tile.id);
    const relic = tile.kind === "relay" && finds;
    if (finds) {
      player.findings.add(tile.id);
      player.stock.data += 2;
      if (relic) player.stock.relics++;
    }
    player.stats.scans++;
    tell(world, side, `Scout report at ${tile.name}${finds ? " · +2 data" : ""}${relic ? " · +1 relic" : ""}.`, "intel", tile.id);
  } else if (job.kind === "reinforce" || job.kind === "recall") {
    if (!connected || tile.owner !== side) return abortOrder(world, side, job, `Fleet transfer interrupted at ${tile.name}.`);
    if (job.kind === "reinforce") addShips(tile.guard, job.fleet);
    else { addShips(player.reserve, tile.guard); tile.guard = emptyFleet(); }
    tell(world, side, `${job.kind === "reinforce" ? "Garrison reinforced" : "Garrison returned to reserve"} · ${tile.name}`, "own", tile.id);
  } else {
    const raid = job.kind === "raid";
    if (distance > (raid ? 2 + player.bonus.raidRange : 1) || tile.kind === "base" || (raid ? tile.owner !== 1 - side : tile.owner === side)) {
      scanArea(world, side, tile.id);
      return abortOrder(world, side, job, `The fleet returned from ${tile.name}.`);
    }
    assault(world, side, job, tile);
  }
}

function neutralClash(world, tile, orders) {
  const [a, b] = orders;
  const power = (entry, other) => {
    const bonus = world.players[entry.side].bonus;
    return fleetPower(entry.job.fleet, other.job.fleet, false, bonus) * (1 + bonus.attack) * STANCES[entry.job.stance].power;
  };
  const left = power(a, b), right = power(b, a);
  for (const [entry, own, rival] of [[a, left, right], [b, right, left]]) {
    const { side, job } = entry;
    const player = world.players[side], live = survivors(job.fleet, rival / Math.max(1, own), job.stance, own > rival);
    player.stats.battles++;
    player.stats.lost += fleetSize(job.fleet) - fleetSize(live);
    if (own > rival) occupy(world, side, tile, job, live);
    else {
      addShips(player.reserve, live);
      tell(world, side, `Both fleets arrived at ${tile.name}. ${own === rival ? "The planet remains neutral." : "The enemy fleet took the planet."}`, "warning", tile.id);
    }
    scanArea(world, side, tile.id);
  }
}

function resolveOrders(world) {
  const due = [];
  for (const [side, player] of world.players.entries()) for (const [type, queue] of Object.entries(player.queues)) {
    player.queues[type] = queue.filter((job) => {
      if (job.finish === null || job.finish > world.time) return true;
      due.push({ side, job });
      return false;
    });
  }
  const attacks = new Map();
  for (const { side, job } of due) {
    if (["capture", "raid"].includes(job.kind)) {
      const group = attacks.get(job.target) || [];
      group.push({ side, job });
      attacks.set(job.target, group);
    } else if (job.queue === OPS) completeMission(world, side, job);
    else completeBase(world, side, job);
  }
  for (const [id, orders] of attacks) {
    const tile = world.tiles[id];
    if (orders.length === 2 && tile.owner === -1 && orders.every(({ side, job }) =>
      job.kind === "capture" && distanceToSupply(world, side, id) <= 1)) neutralClash(world, tile, orders);
    else for (const { side, job } of orders) completeMission(world, side, job);
  }
}

function finish(world) {
  const totals = world.points;
  if (world.time < world.limit && Math.max(...totals) < world.goal) return;
  const held = [stationsHeld(world, 0), stationsHeld(world, 1)];
  const margin = totals[0] - totals[1] || held[0] - held[1];
  world.result = { winner: margin > 0 ? 0 : margin < 0 ? 1 : -1, time: world.time, held, totals: [...totals] };
}

export function tickOrbit(world) {
  if (world.result) return;
  world.time++;
  const previous = world.links;
  resolveOrders(world);
  relink(world);
  const phase = phaseOf(world);
  if (world.time >= world.nextIncome) {
    world.cycles++;
    for (const [side, player] of world.players.entries()) {
      const gain = income(world, side, world.cycles), limits = caps(world, side);
      for (const key of Object.keys(RESOURCES)) player.stock[key] = clamp(player.stock[key] + gain[key], 0, limits[key]);
    }
    world.nextIncome = world.time + phase.cycle;
  }
  for (const [side, player] of world.players.entries()) {
    startOrders(world, player);
    for (const threat of threats(world, side)) if (!threat.announced) {
      const job = world.players[1 - side].queues[OPS].find((order) => order.number === threat.number);
      job.announced = true;
      tell(world, side, `Enemy fleet heading to ${world.tiles[threat.target].name}.`, "danger", threat.target);
    }
    const cut = [...previous[side]].find((id) => !world.links[side].has(id) && world.tiles[id].owner === side);
    if (cut !== undefined) tell(world, side, `Supply line cut. ${world.tiles[cut].name} is isolated.`, "danger", cut);
  }
  if (world.time >= world.nextScore) {
    for (let side = 0; side < 2; side++) world.points[side] += (phase.points + world.players[side].bonus.score) * stationsHeld(world, side);
    world.nextScore = world.time + 30;
  }
  if (!world.training) finish(world);
}
