// La IA usa la misma red de suministros, informes y órdenes que el jugador.
import { AGES, BUILDINGS, CIVS, DIFFICULTIES, RECIPES, SHIP_IDS, fleetSize } from "./orbital-reglas.js";
import { facilities, plotEffect } from "./orbital-colonia.js";
import {
  availableSites, capacity, configure, defaultForce, distanceToSupply, forecast, income, issue, phaseOf, quote, scoutRange, threats, visibleSector,
} from "./orbital-mundo.js";

const civAges = {
  vigil: ["infrastructure", "interplanetary", "survey", "defense", "extraction"],
  umbral: ["infrastructure", "interplanetary", "extraction", "survey", "defense"],
  aurora: ["extraction", "infrastructure", "interplanetary", "commerce", "survey"],
  nexo: ["survey", "interplanetary", "extraction", "infrastructure", "automation"],
  meridian: ["survey", "interplanetary", "infrastructure", "deepSpace", "extraction"],
};

function sendBest(world, side, candidates) {
  for (const { intent } of candidates.sort((a, b) => b.weight - a.weight || (a.intent.target ?? 0) - (b.intent.target ?? 0))) {
    const { job } = issue(world, side, intent);
    if (job) return job;
  }
  return null;
}

function buildPlans(world, side, known, danger, role) {
  const player = world.players[side];
  const planets = [...world.links[side]].map((id) => world.tiles[id]);
  const stocks = player.stock, delta = income(world, side), count = capacity(world, side);
  const navy = fleetSize(player.reserve), enemy = known.filter((report) => report?.owner === 1 - side && report.report);
  const forts = enemy.reduce((n, entry) => n + entry.report.bastions, 0);
  const shipsSeen = (type) => enemy.reduce((n, entry) => n + (entry.report.guard[type] || 0), 0);
  const special = Object.entries(BUILDINGS).find(([, rule]) => rule.civ === player.civ);
  const dock = availableSites(world, side, "dock");
  const plans = [];
  const add = (weight, intent) => { if (weight > 0) plans.push({ weight, intent }); };
  for (const { target, plot } of dock) for (const id of SHIP_IDS) {
    const counters = id === "bomber" ? forts * 5 + shipsSeen("frigate") : id === "frigate" ? shipsSeen("interceptor") : shipsSeen("bomber");
    const scout = id === "probe";
    const weight = 44 + (navy < 5 ? 24 : navy < 9 ? 10 : 0) + Math.min(18, counters) - player.reserve[id] * 3
      + (role === "raid" ? 6 : 0) + (scout ? player.reserve.probe ? -25 : role === "intel" ? 14 : -10 : 0);
    add(weight, { kind: "recruit", id, target, plot: plot.id, count: scout ? 1 : stocks.metal > 160 ? 3 : stocks.metal > 100 ? 2 : 1 });
  }
  const frontier = (tile) => world.nearby[tile.id].some((id) => known[id]?.owner === 1 - side);
  for (const tile of planets) {
    const ownsRelay = world.stations.includes(tile.id), nearEnemy = frontier(tile);
    const threatened = danger.some((attack) => attack.target === tile.id);
    const existing = (kind) => facilities(tile, kind).length;
    const best = (kind, predicate, value) => {
      let found = null, weight = -Infinity;
      for (const plot of tile.surface.plots) if (!plot.building && predicate(plot) && plot.ground !== "ridge") {
        const score = value(plot) + plotEffect(tile, plot, kind).reduce((n, [, boost]) => n + boost * 8, 0);
        if (score > weight) { found = plot; weight = score; }
      }
      if (found) add(weight, { kind: "build", id: kind, target: tile.id, plot: found.id });
    };
    const mineValue = ({ deposit, grade }) => {
      const base = { metal: 15, silica: 5, titanium: 7, ice: 7, water: 5, carbon: 5, crystal: 7, rare: 5 };
      return 23 + base[deposit] + grade * 3 + (stocks[deposit] < 12 ? 17 : stocks[deposit] < 55 ? 7 : 0)
        - Math.max(0, delta[deposit]) * .86 + (deposit === "metal" && !delta.metal ? 9 : 0) + (role === "economy" ? 6 : 0);
    };
    best("mine", (plot) => Boolean(plot.deposit), mineValue);
    best("reactor", (plot) => !plot.deposit, () => 31 + (stocks.energy < 58 ? 27 : stocks.energy < 155 ? 14 : 0) - delta.energy * .59);
    best("farm", (plot) => !plot.deposit, () => 28 + (stocks.food < 26 ? 14 : 0) - delta.food);
    best("lab", (plot) => !plot.deposit || plot.deposit === "crystal", () =>
      36 + (availableSites(world, side, "lab").length ? 0 : 21) + (role === "science" ? 11 : 0) - existing("lab") * 12);
    best("factory", (plot) => !plot.deposit, () => 41 + (stocks.fuel < 12 || stocks.alloys < 8 ? 15 : 0) - existing("factory") * 11);
    if (!dock.length || count.used >= count.limit - 3) best("dock", () => true, (plot) =>
      62 + (player.ages.has("interplanetary") && !dock.length ? 20 : 0) - (nearEnemy ? 11 : 0)
      - existing("dock") * 9 - (plot.deposit ? 9 : 0));
    if (ownsRelay || nearEnemy || threatened) {
      best("bastion", (plot) => !plot.deposit, () => 42 + (ownsRelay ? 15 : 0) + (threatened ? 21 : 0) + (role === "guard" ? 12 : 0) - existing("bastion") * 17);
      best("radar", (plot) => !plot.deposit, () => 37 + (role === "intel" ? 20 : 0) - existing("radar") * 21);
    }
    best("market", (plot) => !plot.deposit, () => 37 + (stocks.credits < 20 ? 12 : 0) - existing("market") * 14);
    best("collider", (plot) => !plot.deposit, () => 37 + (stocks.antimatter < 7 || stocks.nanites < 5 ? 17 : 0) - existing("collider") * 19);
    for (const { intent, weight } of plans.slice().filter((entry) => entry.intent.target === tile.id && entry.intent.kind === "build")) {
      if (intent.id === BUILDINGS[special[0]].role) add(weight + 5, { ...intent, id: special[0] });
    }
    for (const plot of facilities(tile)) {
      const building = plot.building, type = BUILDINGS[building.type].role || building.type;
      if (building.level <= 2 && stocks.metal > 160 && ["mine", "lab", "factory", "bastion", "dock"].includes(type)) {
        add(46 + (ownsRelay && type === "bastion" ? 18 : 0) - building.level * 4,
          { kind: "build", id: building.type, target: tile.id, plot: plot.id });
      }
      if (building.level >= 2 && stocks.data > 6 && !building.systems.output) add(38, { kind: "system", id: "output", target: tile.id, plot: plot.id });
    }
  }
  for (const report of known) if (report?.owner === side && report.report.interrupted) add(102, { kind: "repair", target: report.id });
  return plans;
}

function researchPlans(world, side) {
  const player = world.players[side];
  const preferred = civAges[player.civ], roster = CIVS[player.civ];
  const plans = Object.keys(AGES).filter((id) => !player.ages.has(id)).map((id) => {
    const order = preferred.indexOf(id);
    return { weight: id === "interplanetary" ? 108 : order < 0 ? 63 : 91 - order * 4, intent: { kind: "age", id } };
  });
  for (const tech of roster.tree) {
    const level = player.tech.get(tech.id) || 0;
    plans.push({ weight: 67 + (roster.unique.includes(tech) ? 8 : 0) - level * 11, intent: { kind: "research", id: tech.id } });
  }
  return plans;
}

function operationPlans(world, side, known, danger, settings, role) {
  const player = world.players[side], plans = [];
  const add = (weight, intent) => plans.push({ weight, intent });
  const objectives = world.stations.filter((id) => known[id]?.owner !== side);
  const force = defaultForce(player, .8), navy = fleetSize(force), patrol = defaultForce(player, .25);
  for (const alert of danger) {
    if (navy < 2) continue;
    const intent = { kind: "reinforce", target: alert.target, fleet: force };
    const operation = quote(world, side, intent);
    if (!operation.error && operation.time <= alert.finish - world.time) add(123, intent);
  }
  for (const [target, info] of known.entries()) {
    const range = distanceToSupply(world, side, target);
    if (range < 1 || range > Math.max(scoutRange(player), 2 + player.bonus.raidRange) || info?.kind === "base") continue;
    const beacon = world.stations.includes(target), enemy = info?.owner === 1 - side;
    const current = info?.report && info.report.at >= world.time - (role === "intel" ? 34 : 53);
    const goal = objectives.length ? Math.min(...objectives.map((id) => world.spans[target][id])) : 3;
    const junction = world.nearby[target].some((id) => known[id]?.owner === 1 - side && world.stations.includes(id));
    const unscouted = !player.findings.has(target);
    if (unscouted || enemy && !current) add(32 + (unscouted ? 9 : 0) + (beacon ? 14 : 0)
      + (role === "intel" ? 7 : 0) + (enemy ? 16 : 0) - range * 3, { kind: "scout", target });
    if (!navy) continue;
    if (!enemy && (info?.owner === -1 || info?.owner == null) && range === 1) {
      add(63 + (beacon ? 32 : 0) - goal * 6 - (!current ? 4 : 0), { kind: "capture", target, fleet: patrol, hold: beacon && navy >= 7 });
      continue;
    }
    if (!enemy || !current) continue;
    const stance = role === "raid" && navy >= 4 ? "assault" : "steady";
    const clash = forecast(world, side, target, force, stance);
    if (!clash || clash.own * settings.risk < clash.rival * 1.25) continue;
    if (range === 1) add(72 + (beacon ? 27 : 0) + (junction ? 15 : 0), { kind: "capture", target, fleet: force, stance, hold: beacon && navy >= 8 });
    if (!info.report.interrupted && (beacon || junction || role === "raid")) {
      add(68 + (junction ? 20 : 0) + (role === "raid" ? 11 : 0) - range * 4, { kind: "raid", target, fleet: force, stance });
    }
  }
  for (const target of world.stations.filter((id) => world.links[side].has(id))) {
    const guard = fleetSize(world.tiles[target].guard), close = world.nearby[target].some((id) => known[id]?.owner === 1 - side);
    if (navy >= 5 && close && guard < 3) add(role === "guard" ? 88 : 70, { kind: "reinforce", target, fleet: patrol });
    if (guard > 4 && !close && navy < 3) add(68, { kind: "recall", target });
  }
  return plans;
}

function adaptIndustry(world, side) {
  const player = world.players[side];
  const entries = availableSites(world, side, "factory").concat(availableSites(world, side, "collider"));
  const targetStock = { fuel: 21, ceramics: 12, alloys: 17, electronics: 14, polymers: 12, antimatter: 7, nanites: 7 };
  const scheduled = {};
  for (const { target, plot } of entries) {
    const recipes = BUILDINGS[plot.building.type].recipes.filter((id) => !RECIPES[id].age || player.ages.has(RECIPES[id].age) || plot.building.type === "collider");
    const possible = recipes.filter((id) => Object.entries(RECIPES[id].cost).every(([resource, amount]) => player.stock[resource] >= amount));
    const priority = (id) => targetStock[id] - player.stock[id] - (scheduled[id] || 0) * 7;
    const id = possible.sort((a, b) => priority(b) - priority(a))[0];
    if (id) {
      configure(world, side, { kind: "recipe", target, plot: plot.id, id });
      scheduled[id] = (scheduled[id] || 0) + 1;
    }
  }
}

export function orbitAI(difficulty = "normal", side = 1) {
  const rules = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
  let next = rules.period, nextIndustry = 25;
  return (world) => {
    if (world.result || world.time < next) return;
    next = world.time + Math.max(2, Math.round(rules.period * Math.sqrt(phaseOf(world).time)));
    const player = world.players[side], role = CIVS[player.civ].bias;
    const known = world.tiles.map((tile) => visibleSector(world, side, tile.id));
    const danger = threats(world, side);
    const age = { kind: "age", id: "interplanetary" };
    const launch = quote(world, side, age);
    const saving = !player.ages.has("interplanetary") && launch.error === "Insufficient resources";
    if (player.queues.research.length < 2 && !saving) sendBest(world, side, researchPlans(world, side));
    if (player.queues.base.length < 2) {
      const plans = buildPlans(world, side, known, danger, role);
      const savingForDock = player.ages.has("interplanetary") && !availableSites(world, side, "dock").length;
      const hasMetal = availableSites(world, side, "mine").some(({ plot }) => plot.deposit === "metal");
      const hasPower = availableSites(world, side, "reactor").length > 0;
      sendBest(world, side, plans.filter(({ intent }) => {
        if (!saving && !savingForDock) return true;
        if (savingForDock && (intent.id === "dock" || intent.id === "strikeYard")) return true;
        return intent.kind === "build" && (!hasMetal && intent.id === "mine"
          && world.tiles[intent.target].surface.plots[intent.plot].deposit === "metal" || !hasPower && intent.id === "reactor");
      }));
    }
    if (player.queues.operations.length < phaseOf(world).sorties + 1) sendBest(world, side, operationPlans(world, side, known, danger, rules, role));
    if (world.time >= nextIndustry) {
      nextIndustry = world.time + 18;
      adaptIndustry(world, side);
    }
  };
}
