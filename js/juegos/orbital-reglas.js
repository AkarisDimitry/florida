// Catálogo compartido por la interfaz, la simulación y la IA.
export const SIZES = [9, 13, 17];
export const MINUTES = [12, 20, 30];

export const RESOURCES = {
  metal: { label: "Metal", icon: "⬡", color: "#f4bf77" },
  energy: { label: "Energy", icon: "ϟ", color: "#62e5e3" },
  water: { label: "Water", icon: "◒", color: "#83c9ff" },
  food: { label: "Food", icon: "✿", color: "#9dde83" },
  data: { label: "Data", icon: "◆", color: "#bd9bff" },
  silica: { label: "Silica", icon: "◈", color: "#ddd1ae" },
  carbon: { label: "Carbon", icon: "●", color: "#9ba6ba" },
  titanium: { label: "Titanium", icon: "▣", color: "#a4d0e5" },
  ice: { label: "Ice", icon: "❄", color: "#ade9ff" },
  crystal: { label: "Crystal", icon: "◇", color: "#e6a7ff" },
  rare: { label: "Rare Earths", icon: "✶", color: "#ec9f7e" },
  alloys: { label: "Alloys", icon: "⬢", color: "#ffc78d" },
  ceramics: { label: "Ceramics", icon: "◧", color: "#e8d3bc" },
  electronics: { label: "Electronics", icon: "▤", color: "#a8ded9" },
  polymers: { label: "Polymers", icon: "◉", color: "#eb9cbb" },
  fuel: { label: "Fuel", icon: "◭", color: "#ffb18d" },
  credits: { label: "Credits", icon: "◈", color: "#f3de89" },
  relics: { label: "Relics", icon: "✦", color: "#ffe7ad" },
  antimatter: { label: "Antimatter", icon: "✷", color: "#ed94db" },
  nanites: { label: "Nanites", icon: "⁙", color: "#a7f3dd" },
};

export const TERRAINS = {
  plains: { label: "Plains", tint: "#315f48", grade: 1 },
  highland: { label: "Highlands", tint: "#736048", grade: 1 },
  coast: { label: "Coast", tint: "#32708a", grade: 1 },
  basalt: { label: "Basalt", tint: "#644e60", grade: 1 },
  frost: { label: "Frost", tint: "#506c8a", grade: 1 },
  ridge: { label: "Mountain ridge", tint: "#424c62", grade: 0 },
};

export const BIOMES = {
  terran: { label: "Terran", color: "#72bf9a", shade: "#294b70", terrains: ["plains", "plains", "highland", "coast"], deposits: ["metal", "water", "carbon", "silica"] },
  arid: { label: "Arid", color: "#d3a377", shade: "#8f5546", terrains: ["highland", "highland", "basalt", "plains"], deposits: ["titanium", "silica", "metal", "crystal"] },
  ice: { label: "Glacial", color: "#9dd5ed", shade: "#4e67a4", terrains: ["frost", "frost", "coast", "highland"], deposits: ["ice", "water", "crystal", "rare"] },
  volcanic: { label: "Volcanic", color: "#e39588", shade: "#814e71", terrains: ["basalt", "basalt", "highland", "ridge"], deposits: ["titanium", "carbon", "rare", "metal"] },
  oceanic: { label: "Oceanic", color: "#68c3d6", shade: "#236388", terrains: ["plains", "coast", "coast", "highland"], deposits: ["water", "silica", "ice", "carbon"] },
};

export const AGE_TRACKS = {
  expansion: { label: "Expansion", color: "#78e4d1" },
  industry: { label: "Industry", color: "#f4c17b" },
  engineering: { label: "Engineering", color: "#91bcff" },
  science: { label: "Science", color: "#c7a7ff" },
  logistics: { label: "Logistics", color: "#ffc5a7" },
};

const age = (label, track, detail, paths, cost, time, bonus = {}) => ({ label, track, detail, paths, cost, time, bonus });
export const AGES = {
  settlement: age("Settlement", "expansion", "Establish a base and develop the first planet.", [], {}, 0),
  extraction: age("Extraction", "industry", "Unlock factories and raise metal output by 14%.", [["settlement"]], { metal: 42, energy: 16, water: 4 }, 19, { metal: .14 }),
  infrastructure: age("Infrastructure", "engineering", "Unlock bastions and cut construction time by 10%.", [["settlement"]], { metal: 49, energy: 19, silica: 3 }, 20, { build: -.10 }),
  survey: age("Survey", "science", "Unlock radar, scout one jump farther, and sustain reports for 6 s longer.", [["settlement"]], { metal: 32, energy: 24, data: 2 }, 19, { scout: 1, scan: 6 }),
  interplanetary: age("Interplanetary", "expansion", "Establish colonies and capture enemy worlds with fleets.", [["extraction"], ["infrastructure"], ["survey"]], { metal: 76, energy: 36, food: 6, fuel: 4, data: 2 }, 25),
  commerce: age("Commerce", "logistics", "Unlock trade hubs and expand energy storage.", [["interplanetary"], ["extraction", "infrastructure"]], { metal: 67, energy: 32, food: 8, carbon: 4, data: 2 }, 27, { storage: 100 }),
  defense: age("Fortification", "engineering", "Raise bastion strength by 20% and cut sabotage recovery by 6 s.", [["infrastructure"], ["survey"]], { metal: 70, energy: 36, titanium: 6, ceramics: 3, data: 3 }, 28, { fort: .20, recovery: 6 }),
  automation: age("Automation", "industry", "Unlock Grade 4 buildings and nanite production at factories.", [["extraction", "survey"], ["extraction", "commerce"]], { metal: 93, energy: 51, electronics: 4, ceramics: 4, data: 5 }, 31, { efficiency: .14 }),
  deepSpace: age("Deep Space", "science", "Unlock colliders, add a raid jump, and cut mission time by 15%.", [["interplanetary", "survey"], ["interplanetary", "defense"]], { metal: 100, energy: 57, fuel: 8, crystal: 5, relics: 1, data: 5 }, 32, { travel: -.15, raidRange: 1 }),
  ascendancy: age("Ascendancy", "logistics", "Unlock Grade 5 buildings and score one extra point per connected relay.", [["automation", "commerce"], ["deepSpace", "defense"]], { metal: 105, energy: 60, nanites: 3, relics: 2, data: 6 }, 32, { score: 1 }),
};

export const MODULES = {
  conduit: { label: "Conduit", icon: "ϟ", color: "#7edfe4", cost: { metal: 5, silica: 1 }, detail: "Connects modules to the core and boosts adjacent processors." },
  processor: { label: "Processor", icon: "▤", color: "#ffc278", cost: { metal: 8, energy: 3 }, detail: "Boosts output when connected to the core." },
  coolant: { label: "Coolant", icon: "◒", color: "#86caff", cost: { metal: 5, water: 3 }, detail: "Boosts an adjacent connected processor." },
  storage: { label: "Storage", icon: "▣", color: "#bce7aa", cost: { metal: 7, carbon: 1 }, detail: "Adds buffer capacity when connected to the core." },
};
export const RECIPES = {
  alloys: { cost: { metal: 4, titanium: 2 }, output: 5 },
  ceramics: { cost: { silica: 4, energy: 2 }, output: 5 },
  electronics: { cost: { silica: 2, crystal: 2, rare: 1 }, output: 4 },
  polymers: { cost: { carbon: 3, water: 2 }, output: 5 },
  fuel: { cost: { ice: 2, energy: 3 }, output: 5 },
  nanites: { cost: { electronics: 2, alloys: 2, energy: 4 }, output: 4, age: "automation" },
  antimatter: { cost: { energy: 8, fuel: 3, crystal: 1 }, output: 4 },
};

export const SHIPS = {
  interceptor: { label: "Interceptors", short: "INT", icon: "▲", metal: 27, energy: 11, time: 13, power: 7,
    target: "bomber", counter: 1.8, detail: "Counter bombers." },
  frigate: { label: "Frigates", short: "FRG", icon: "⬢", metal: 41, energy: 15, time: 18, power: 11,
    target: "interceptor", counter: 1.65, detail: "Counter interceptors." },
  bomber: { label: "Bombers", short: "BOM", icon: "◇", metal: 51, energy: 21, time: 22, power: 13,
    target: "frigate", counter: 1.5, detail: "Break through bastions and counter frigates." },
  probe: { label: "Survey Probes", short: "PRB", icon: "◌", metal: 26, energy: 12, time: 13, power: 3, age: "survey",
    target: "probe", counter: 1, detail: "Keeping a probe in reserve adds one jump to scout range." },
  cruiser: { label: "Cruisers", short: "CRU", icon: "⬟", metal: 76, energy: 29, time: 27, power: 23, age: "defense",
    cost: { alloys: 3, electronics: 2 }, target: "bomber", counter: 1.35, detail: "Heavy fleet support against bombers." },
};
export const SHIP_IDS = Object.keys(SHIPS);
export const emptyFleet = () => Object.fromEntries(SHIP_IDS.map((id) => [id, 0]));
export const fleetSize = (fleet) => SHIP_IDS.reduce((total, id) => total + (fleet?.[id] || 0), 0);

const mode = (label, detail) => ({ label, detail });
export const BUILDINGS = {
  hub: {
    label: "Command Base", icon: "⌂", color: "#c6e4ff", metal: 105, energy: 40, time: 24,
    modes: [mode("Logistics", "Produces basic colony resources."), mode("Administration", "Raises data income each cycle.")],
  },
  mine: {
    label: "Extractor", icon: "⬡", color: RESOURCES.metal.color, metal: 39, energy: 13, time: 13,
    modes: [mode("Standard", "Mines the resource under this plot. Rich deposits yield more."), mode("Intensive", "Spends energy to increase output.")],
  },
  reactor: {
    label: "Reactor", icon: "ϟ", color: RESOURCES.energy.color, metal: 43, energy: 11, time: 15,
    modes: [mode("Standard", "Produces 9 energy per level each cycle."), mode("Overdrive", "Spends 4 metal per level to produce 5 extra energy per level each cycle.")],
  },
  dock: {
    label: "Shipyard", icon: "▲", color: "#ff9a91", metal: 70, energy: 26, time: 23,
    modes: [mode("Standard", "Adds 6 fleet slots per level."), mode("Mass Production", "Cuts ship build time by 28% and increases energy cost by 25%.")],
  },
  lab: {
    label: "Laboratory", icon: "◆", color: RESOURCES.data.color, metal: 52, energy: 24, time: 18,
    modes: [mode("Analysis", "Produces data every 3 resource cycles."), mode("Computing", "Cuts research time by 30% and suspends data production.")],
  },
  bastion: {
    label: "Bastion", icon: "⬢", color: "#8badfb", metal: 62, energy: 28, time: 20, age: "infrastructure",
    modes: [mode("Armor", "Increases bastion strength by 28%."), mode("Gun Battery", "Improves defense against interceptors and frigates.")],
  },
  radar: {
    label: "Radar", icon: "◌", color: "#76dfc5", metal: 47, energy: 25, time: 16, age: "survey",
    modes: [mode("Precision", "Updates garrison reports for nearby planets."), mode("Long Range", "Detects ownership farther away and warns of raids sooner.")],
  },
  farm: {
    label: "Greenhouse", icon: "✿", color: "#a2db8c", metal: 35, energy: 10, time: 13,
    modes: [mode("Hydroponics", "Produces food. Coast plots and adjacent water extractors improve yield."), mode("Intensive", "Uses water to grow more food.")],
  },
  factory: {
    label: "Factory", icon: "▤", color: "#ffc886", metal: 55, energy: 25, time: 18, age: "extraction",
    recipes: ["alloys", "ceramics", "electronics", "polymers", "fuel", "nanites"],
  },
  market: {
    label: "Trade Hub", icon: "◈", color: "#fece88", metal: 54, energy: 22, time: 18, age: "commerce",
    modes: [mode("Local Trade", "Produces credits and gains output next to a command base."), mode("Export", "Exchanges food for additional credits.")],
  },
  collider: {
    label: "Collider", icon: "✷", color: "#e1a0ff", metal: 74, energy: 45, time: 23, age: "deepSpace",
    recipes: ["antimatter", "nanites"],
  },
};

const exclusive = (role, civ, label, icon, color, yieldBonus) =>
  ({ ...BUILDINGS[role], role, civ, label, icon, color, yieldBonus });
Object.assign(BUILDINGS, {
  shield: exclusive("bastion", "vigil", "Shield Array", "⬟", "#8bbdff", .33),
  strikeYard: exclusive("dock", "umbral", "Strike Yard", "◢", "#ffa4a6", .26),
  depot: exclusive("market", "aurora", "Freight Depot", "▣", "#ffd793", .36),
  archive: exclusive("lab", "nexo", "Research Archive", "◈", "#d6adff", .33),
  observatory: exclusive("radar", "meridian", "Observatory", "⊙", "#8aecd1", .25),
});

export const MAX_TECH_LEVEL = 3;
export const TECH_AGES = {
  refining: "extraction", grid: "infrastructure", logistics: "interplanetary", siege: "defense", signals: "survey", routes: "interplanetary",
  armour: "infrastructure", convoys: "survey", citadel: "defense",
  strike: "interplanetary", breach: "survey", hammer: "defense",
  automation: "extraction", storage: "commerce", scale: "automation",
  compute: "survey", targeting: "interplanetary", prototypes: "automation",
  arrays: "survey", farcast: "interplanetary", slip: "deepSpace",
};

const tech = (id, name, branch, detail, needs, cost, bonus) => ({ id, name, branch, detail, needs, cost, bonus });
export const TECH_BRANCHES = {
  economy: { label: "Economy", color: "#f4bf77" },
  fleet: { label: "Fleet and Defense", color: "#ff9a91" },
  intelligence: { label: "Exploration", color: "#bfa3ff" },
};

const common = [
  tech("refining", "Precision Refining", "economy", "+15% metal per cycle.", [], [38, 18, 2], { metal: .15 }),
  tech("grid", "Distributed Grid", "economy", "+22% energy. Enemy sabotage ends 8 s sooner.", ["refining"], [84, 32, 4], { energy: .22, recovery: 8 }),
  tech("logistics", "Fleet Logistics", "fleet", "+8 fleet slots shared across reserves and garrisons.", [], [48, 23, 2], { capacity: 8 }),
  tech("siege", "Siege Ordnance", "fleet", "+25% bomber power. Your sabotage lasts 8 s longer.", ["logistics"], [86, 42, 4], { bomber: .25, raid: 8 }),
  tech("signals", "Signal Analysis", "intelligence", "Scout one jump farther and get alerts 3 s sooner.", [], [32, 24, 2], { scout: 1, alert: 3 }),
  tech("routes", "Jump Routes", "intelligence", "Cuts mission time by 18%.", ["signals"], [78, 46, 4], { travel: -.18 }),
];

const civs = {
  vigil: {
    name: "Vigil", style: "Defense", icon: "⬢", color: "#8eaafd",
    detail: "Fortify supply lanes with the exclusive Shield Array.",
    trait: "Bastion strength +28% · Garrison strength +10%",
    bonus: { fort: .28, guard: .10 }, bias: "guard",
    unique: [
      tech("armour", "Layered Armor", "fleet", "+27% bastion strength.", [], [47, 24, 2], { fort: .27 }),
      tech("convoys", "Escorted Convoys", "intelligence", "Get alerts 7 s sooner. Enemy sabotage ends 10 s sooner.", ["signals"], [59, 47, 4], { alert: 7, recovery: 10 }),
      tech("citadel", "Frontier Citadels", "fleet", "+24% garrison strength.", ["armour", "logistics"], [110, 58, 6], { guard: .24 }),
    ],
  },
  umbral: {
    name: "Umbra", style: "Offense", icon: "▲", color: "#ff8895",
    detail: "Build fleets at the exclusive Strike Yard and cut exposed supply lanes.",
    trait: "Attack +12% · Mission time −9%",
    bonus: { attack: .12, travel: -.09 }, bias: "raid",
    unique: [
      tech("strike", "Strike Groups", "fleet", "+17% attack power.", [], [51, 29, 2], { attack: .17 }),
      tech("breach", "Orbital Jamming", "intelligence", "Raid one jump farther. Supply cuts last 12 s longer.", ["signals"], [54, 44, 4], { raidRange: 1, raid: 12 }),
      tech("hammer", "Siege Doctrine", "fleet", "+32% bomber power.", ["strike", "siege"], [118, 62, 6], { bomber: .32 }),
    ],
  },
  aurora: {
    name: "Aurora", style: "Economy", icon: "⬡", color: "#f6c779",
    detail: "Convert production into credits at the exclusive Freight Depot.",
    trait: "Metal +20% · Energy +12%",
    bonus: { metal: .20, energy: .12 }, bias: "economy",
    unique: [
      tech("automation", "Automated Mining", "economy", "+21% metal per cycle.", [], [54, 22, 2], { metal: .21 }),
      tech("storage", "Battery Network", "economy", "+25% energy and a higher energy storage limit.", ["grid"], [67, 43, 4], { energy: .25, storage: 120 }),
      tech("scale", "Modular Construction", "economy", "Cuts construction time by 24% and adds 10 fleet slots.", ["automation", "logistics"], [115, 60, 6], { build: -.24, capacity: 10 }),
    ],
  },
  nexo: {
    name: "Nexus", style: "Technology", icon: "◆", color: "#c599ff",
    detail: "Research faster and produce data at the exclusive Research Archive.",
    trait: "Research time −18% · +1 starting data",
    bonus: { research: -.18, data: 1, startData: 1 }, bias: "science",
    unique: [
      tech("compute", "Parallel Computing", "economy", "Cuts research time by 22%. Labs in Analysis mode produce 1 extra data.", [], [41, 26, 2], { research: -.22, data: 1 }),
      tech("targeting", "Targeting Sensors", "fleet", "+18% attack and garrison strength.", ["logistics"], [66, 49, 4], { attack: .18, guard: .18 }),
      tech("prototypes", "Rapid Prototyping", "fleet", "Cuts ship build time by 24% and increases bomber power by 15%.", ["compute", "targeting"], [103, 62, 6], { recruit: -.24, bomber: .15 }),
    ],
  },
  meridian: {
    name: "Meridian", style: "Exploration", icon: "◌", color: "#6ce0ca",
    detail: "Reveal more planets with the exclusive Observatory.",
    trait: "Scout range +1 jump · Live reports +12 s",
    bonus: { scout: 1, scan: 12, alert: 4 }, bias: "intel",
    unique: [
      tech("arrays", "Probe Network", "intelligence", "Scout one jump farther. Reports stay live for 18 s longer.", [], [35, 26, 2], { scout: 1, scan: 18 }),
      tech("farcast", "Orbital Cartography", "intelligence", "Extends radar and raid range by one jump.", ["signals"], [60, 47, 4], { radar: 1, raidRange: 1 }),
      tech("slip", "Precision Jumps", "intelligence", "Cuts mission time by 23% and gives alerts 6 s sooner.", ["arrays", "routes"], [98, 62, 6], { travel: -.23, alert: 6 }),
    ],
  },
};

export const CIVS = Object.fromEntries(Object.entries(civs).map(([id, civ]) => [id, { ...civ, tree: [...common, ...civ.unique] }]));
export const CIV_IDS = Object.keys(CIVS);

export const PHASES = [
  { name: "Expansion", from: 0, time: 1, cycle: 10, sorties: 1, points: 0, color: "#74bdff" },
  { name: "Contest", from: .20, time: .82, cycle: 8, sorties: 1, points: 1, color: "#75e2ce" },
  { name: "Escalation", from: .46, time: .66, cycle: 6, sorties: 2, points: 1, color: "#ffc278" },
  { name: "Endgame", from: .74, time: .49, cycle: 4, sorties: 2, points: 2, color: "#ff8e9d" },
];

export const DIFFICULTIES = {
  calm: { label: "Explorer", period: 7, risk: .81, detail: "More time to read the map." },
  normal: { label: "Strategist", period: 4, risk: 1, detail: "Tracks supply lines and responds to threats." },
  hard: { label: "Relentless", period: 2, risk: 1.17, detail: "Reacts faster and contests the frontier." },
};

export const MISSIONS = {
  scout: { label: "Scout", detail: "Reveal planetary terrain, deposits, and garrisons.", energy: 7, time: 8, step: 3, color: "#bfa3ff" },
  capture: { label: "Colonize", detail: "Send a fleet to establish a colony or capture an enemy planet.", energy: 13, time: 16, step: 4, color: "#75e2ce" },
  raid: { label: "Cut Supply", detail: "Raid an enemy planet to temporarily cut its supply lane.", energy: 17, time: 10, step: 7, color: "#ff8e9d" },
  reinforce: { label: "Reinforce", detail: "Deploy ships from your reserve to the garrison.", energy: 9, time: 11, step: 2, color: "#8eaafd" },
  recall: { label: "Recall Garrison", detail: "Return the planet's ships to your reserve.", energy: 6, time: 10, step: 2, color: "#8eaafd" },
};

export const STANCES = {
  steady: { label: "Balanced", power: 1, losses: 1, detail: "Standard power and losses." },
  assault: { label: "Assault", power: 1.18, losses: 1.24, detail: "+18% power and +24% losses." },
  cautious: { label: "Cautious", power: .91, losses: .64, detail: "−9% power and −36% losses." },
};
