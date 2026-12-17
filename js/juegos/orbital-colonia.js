import { AGES, BUILDINGS, MODULES, RECIPES, RESOURCES, TERRAINS } from "./orbital-reglas.js";

const directions = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const hexSpan = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));

export function makeSurface(radius, biome, random, home) {
  const plots = [];
  const keys = new Map();
  for (let r = -radius; r <= radius; r++) for (let q = -radius; q <= radius; q++) {
    if (Math.abs(q + r) > radius) continue;
    const id = plots.length;
    const ground = biome.terrains[Math.floor(random() * biome.terrains.length)];
    const deposit = random() < .53 ? biome.deposits[Math.floor(random() * biome.deposits.length)] : null;
    plots.push({ id, q, r, ground, deposit, grade: 1 + Math.floor(random() * 3), building: null });
    keys.set(`${q},${r}`, id);
  }
  const at = (q, r) => plots[keys.get(`${q},${r}`)];
  Object.assign(at(0, 0), { ground: "plains", deposit: null, grade: 1 });
  if (home) {
    for (const [q, r, ground, deposit, grade] of [
      [-1, 0, "highland", "metal", 3], [0, -1, "highland", null, 1], [1, -1, "coast", "water", 3],
      [1, 0, "plains", null, 1], [0, 1, "plains", "silica", 2], [-1, 1, "plains", "carbon", 2],
      [2, -1, "highland", "titanium", 2], [-2, 1, "frost", "ice", 2], [1, 1, "coast", "crystal", 2],
      [2, -2, "basalt", "rare", 1],
    ]) Object.assign(at(q, r), { ground, deposit, grade });
  }
  for (const plot of plots) {
    plot.nearby = directions.map(([dq, dr]) => keys.get(`${plot.q + dq},${plot.r + dr}`)).filter((id) => id !== undefined);
    plot.code = `${String.fromCharCode(65 + plot.q + radius)}${plot.r + radius + 1}`;
  }
  return { radius, plots, landing: at(0, 0).id };
}

export function makeFacility(type, template) {
  return {
    type, level: 1, mode: 0, ready: 0, recipe: BUILDINGS[type].recipes?.[0] || null,
    modules: template?.slice() || [null, "conduit", null, null, "core", "processor", null, null, null],
    systems: { output: 0, efficiency: 0, buffer: 0 },
  };
}

export const facilities = (planet, type) => planet.surface.plots.filter((plot) =>
  plot.building && (!type || (BUILDINGS[plot.building.type].role || plot.building.type) === type));

export function buildingSummary(planet) {
  const report = {};
  for (const { building } of facilities(planet)) {
    const id = BUILDINGS[building.type].role || building.type;
    if (!report[id] || report[id].level < building.level) {
      report[id] = { type: building.type, level: building.level, mode: building.mode };
    }
  }
  return report;
}

export const adjacentSlots = (index) => [index - 3, index + 3, index % 3 ? index - 1 : -1, index % 3 < 2 ? index + 1 : -1]
  .filter((slot) => slot >= 0 && slot <= 8);

export function layoutEffect(modules) {
  const powered = new Set([4]);
  for (const cell of powered) for (const next of adjacentSlots(cell)) if (modules[next]) powered.add(next);
  let output = 0, buffer = 0;
  for (const index of powered) {
    if (modules[index] === "processor") {
      output += .12;
      for (const near of adjacentSlots(index)) {
        if (modules[near] === "conduit") output += .05;
        else if (modules[near] === "coolant") output += .08;
      }
    }
    if (modules[index] === "storage") buffer += 14;
  }
  return { powered, output, buffer };
}

export function plotEffect(planet, plot, type = plot.building?.type) {
  const typeKey = BUILDINGS[type]?.role || type;
  const adjacent = plot.nearby.map((id) => planet.surface.plots[id]);
  const effects = [];
  if (typeKey !== "reactor" && adjacent.some((cell) => cell.building?.type === "reactor")) effects.push(["Reactor next door", .22]);
  if (typeKey === "farm" && plot.ground === "coast") effects.push(["Coastal site", .25]);
  if (typeKey === "farm" && adjacent.some((cell) => cell.building?.type === "mine" && cell.deposit === "water")) effects.push(["Water extractor next door", .26]);
  if (typeKey === "reactor" && ["highland", "basalt"].includes(plot.ground)) effects.push(["High-output terrain", .18]);
  if (typeKey === "market" && adjacent.some((cell) => cell.building?.type === "hub")) effects.push(["Command base next door", .30]);
  if (typeKey === "bastion" && ["highland", "basalt"].includes(plot.ground)) effects.push(["Elevated defenses", .25]);
  if (typeKey === "lab" && plot.deposit === "crystal") effects.push(["Crystal substrate", .19]);
  return effects;
}

export const efficiency = (planet, plot, type = plot.building?.type) => {
  const site = plotEffect(planet, plot, type).reduce((sum, [, delta]) => sum + delta, 0);
  const facility = plot.building;
  if (!facility) return 1 + site;
  return 1 + site + layoutEffect(facility.modules).output + facility.systems.output * .16 + (BUILDINGS[type]?.yieldBonus || 0);
};

export function facilityName(plot) {
  return BUILDINGS[plot.building?.type]?.label || TERRAINS[plot.ground].label;
}

export function placementIssue(planet, plot, id, player) {
  if (!BUILDINGS[id] || id === "hub") return "Choose a building";
  if (!plot || !TERRAINS[plot.ground].grade) return "Choose buildable terrain";
  if (plot.building) return "This plot is occupied";
  if (id === "mine" && !plot.deposit) return "Requires a resource deposit";
  const rule = BUILDINGS[id];
  if (rule.civ && rule.civ !== player.civ) return "Civilization-specific building";
  if (rule.age && !player.ages.has(rule.age)) return `Requires the ${AGES[rule.age].label} Age`;
  return "";
}

export function recipeIssue(building, recipe, player) {
  if (!BUILDINGS[building.type].recipes?.includes(recipe)) return "Choose a supported recipe";
  if (RECIPES[recipe].age && !player.ages.has(RECIPES[recipe].age) && building.type !== "collider") {
    return `Requires the ${AGES[RECIPES[recipe].age].label} Age`;
  }
  return "";
}

export function facilityOutput(planet, plot, cycle) {
  const b = plot.building;
  const spec = BUILDINGS[b.type];
  const type = spec.role || b.type;
  const level = b.level;
  const factor = efficiency(planet, plot) * level;
  const make = (id, n, cost = {}) => ({ out: { [id]: Math.max(1, Math.round(n * factor)) }, cost });
  const reduction = b.systems.efficiency * .15;
  const adjusted = (cost) => Object.fromEntries(Object.entries(cost).map(([id, n]) => [id, Math.max(1, Math.ceil(n * level * (1 - reduction) - .001))]));
  let flow;
  switch (type) {
    case "hub":
      return { out: { metal: Math.round(7 * factor), energy: Math.round(5 * factor), water: level * 2, food: level * 2,
        data: (b.mode || cycle % 3 === 0) ? level : 0 }, cost: b.mode ? { energy: level } : {} };
    case "mine":
      if (!plot.deposit) return null;
      return { ...make(plot.deposit, 4 + plot.grade * 2 + b.mode * 4, b.mode ? adjusted({ energy: 3 }) : {}),
        fallback: b.mode ? make(plot.deposit, 4 + plot.grade * 2) : null };
    case "reactor":
      return { ...make("energy", 9 + b.mode * 5, b.mode ? adjusted({ metal: 4 }) : {}),
        fallback: b.mode ? make("energy", 9) : null };
    case "farm":
      return { ...make("food", 7 + b.mode * 4, b.mode ? adjusted({ water: 3 }) : {}),
        fallback: b.mode ? make("food", 7) : null };
    case "lab":
      if (b.mode || cycle % 3 !== 0) return null;
      return make("data", 2);
    case "factory":
    case "collider":
      flow = RECIPES[b.recipe];
      return make(b.recipe, flow.output, adjusted(flow.cost));
    case "market":
      return make("credits", 3 + b.mode * 4, b.mode ? adjusted({ food: 5 }) : {});
    default:
      return null;
  }
}

export const systemName = (type) => ({
  hub: "Command Algorithms", mine: "Deep Drilling", reactor: "Power Conversion", dock: "Assembly Lines",
  lab: "Parallel Research", bastion: "Shield Geometry", radar: "Sensor Calibration", farm: "Crop Engineering",
  factory: "Precision Tooling", market: "Freight Automation", collider: "Field Stability",
})[BUILDINGS[type]?.role || type];

export const SYSTEMS = {
  output: { label: "Output", detail: "Adds 16% to this building’s output or primary function per level.", color: "#ffc278" },
  efficiency: { label: "Efficiency", detail: "Cuts operating inputs or order times by 15% per level.", color: "#7cddf1" },
  buffer: { label: "Buffer", detail: "Adds 20 storage of the produced resource or energy per level.", color: "#bde29c" },
};

export function installIssue(building, slot, part) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 8 || slot === 4) return "Select an infrastructure slot";
  if (part !== null && !Object.hasOwn(MODULES, part)) return "Select an infrastructure module";
  if (building.modules[slot] === part) return "Choose a different slot or module";
  const occupied = building.modules.filter(Boolean).length - 1;
  if (part && !building.modules[slot] && occupied >= 4 + building.level) return "Upgrade the building for more infrastructure";
  return "";
}

export function resourceNames(value) {
  return Object.entries(value).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${RESOURCES[id].label.toLowerCase()}`).join(" · ");
}
