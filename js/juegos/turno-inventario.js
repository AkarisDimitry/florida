import { GEAR, ITEMS, MAX_PARTS } from "./turno-reglas.js";

export const COMPONENTS = {
  fiber: { label: "Fibra", detail: "Tejido para ropa, filtros y botiquines.", color: "#bfd4ac" },
  copper: { label: "Bobinas", detail: "Conductores recuperados para módulos de energía.", color: "#eab590" },
  gel: { label: "Gel médico", detail: "Insumo para curar y estabilizar.", color: "#99ecbf" },
  circuit: { label: "Circuitos", detail: "Piezas para sensores y equipos de campo.", color: "#81d7ff" },
  polymer: { label: "Polímero", detail: "Material liviano para protección y movilidad.", color: "#e3bcfa" },
  charge: { label: "Celdas de carga", detail: "Energía para recargas, dispositivos y vehículos.", color: "#ffe390" },
  optic: { label: "Óptica", detail: "Lentes e instrumental para detectar suministros.", color: "#acf3f0" },
  ceramic: { label: "Cerámica", detail: "Piezas resistentes para blindaje y reparación.", color: "#f0bdac" },
};

const design = (id, label, group, effect, amount, cost, material) => ({ id, label, group, effect, amount, cost, material });
export const DESIGNS = [
  design("patch", "Vendaje de campo", "Salud", "heal", 28, 2, "fiber"),
  design("trauma", "Botiquín de trauma", "Salud", "heal", 54, 4, "gel"),
  design("restore", "Estabilizador", "Salud", "recover", 1.8, 3, "gel"),
  design("shield", "Placa de impacto", "Salud", "armor", .23, 3, "ceramic"),
  design("water", "Cantimplora", "Agua", "hydrate", 38, 2, "polymer"),
  design("reserve", "Bolsa de agua", "Agua", "hydrate", 64, 4, "fiber"),
  design("filter", "Filtro de campo", "Agua", "thirst", .46, 3, "fiber"),
  design("meal", "Ración de marcha", "Agua", "ration", 26, 4, "gel"),
  design("ammo", "Paquete de energía", "Combate", "ammo", 24, 2, "charge"),
  design("cells", "Batería de recarga", "Combate", "ammo", 54, 5, "copper"),
  design("overcharge", "Amplificador", "Combate", "damage", .37, 3, "copper"),
  design("fastmag", "Cargador rápido", "Combate", "reload", .42, 3, "polymer"),
  design("echo", "Emisor Eco", "Armas", "equip:echo", 1, 5, "copper"),
  design("ember", "Emisor Brasa", "Armas", "equip:ember", 1, 5, "charge"),
  design("anchor", "Emisor Ancla", "Armas", "equip:anchor", 1, 5, "ceramic"),
  design("prism", "Emisor Halo", "Armas", "equip:halo", 1, 5, "optic"),
  design("shoes", "Botas ligeras", "Exploración", "speed", .26, 3, "polymer"),
  design("spring", "Botas con resorte", "Exploración", "jump", .29, 3, "ceramic"),
  design("quiet", "Forro de sigilo", "Exploración", "stealth", .53, 3, "fiber"),
  design("scanner", "Escáner de suministros", "Exploración", "radar", 38, 2, "optic"),
  design("capacitor", "Batería de taller", "Vehículos", "fuel", 45, 3, "charge"),
  design("repair", "Kit de chasis", "Vehículos", "repair", 48, 3, "ceramic"),
  design("tune", "Regulador de tracción", "Vehículos", "traction", .27, 4, "circuit"),
  design("training", "Guía de rescate", "Exploración", "xp", 6, 3, "circuit"),
];

export const CORES = [
  { id: "medical", label: "Auxilio", material: "gel", effect: "recover", amount: .75 },
  { id: "hardened", label: "Acero", material: "ceramic", effect: "armor", amount: .16 },
  { id: "runner", label: "Marcha", material: "polymer", effect: "speed", amount: .15 },
  { id: "surge", label: "Voltaje", material: "copper", effect: "damage", amount: .19 },
  { id: "light", label: "Impulso", material: "charge", effect: "jump", amount: .17 },
  { id: "dry", label: "Reserva", material: "fiber", effect: "thirst", amount: .24 },
  { id: "lens", label: "Rastreo", material: "optic", effect: "radar", amount: 23 },
  { id: "timing", label: "Ciclo", material: "circuit", effect: "reload", amount: .24 },
];

export const PROFILES = [
  { label: "Ligero", power: .79, seconds: 26, cost: 0 },
  { label: "Básico", power: 1, seconds: 20, cost: 0 },
  { label: "Pulso", power: 1.24, seconds: 13, cost: 1 },
  { label: "Constante", power: .92, seconds: 38, cost: 1 },
  { label: "Prolongado", power: .80, seconds: 54, cost: 1 },
  { label: "Preciso", power: 1.08, seconds: 33, cost: 2 },
  { label: "Intenso", power: 1.40, seconds: 19, cost: 2 },
  { label: "Sostenido", power: 1.20, seconds: 34, cost: 3 },
  { label: "Táctico", power: 1.05, seconds: 53, cost: 3 },
  { label: "Rescate", power: 1.46, seconds: 30, cost: 4 },
  { label: "Reserva", power: 1.29, seconds: 57, cost: 4 },
  { label: "Máximo", power: 1.64, seconds: 44, cost: 6 },
];

const metrics = {
  heal: ["Vida", ""], recover: ["Vida por segundo", ""], armor: ["Protección", "%"],
  hydrate: ["Agua", ""], thirst: ["Ahorro de agua", "%"], ration: ["Agua y vida", ""],
  ammo: ["Munición de reserva", ""], damage: ["Potencia", "%"], reload: ["Velocidad de recarga", "%"],
  speed: ["Velocidad al correr", "%"], jump: ["Altura de salto", "%"], stealth: ["Sigilo", "%"],
  radar: ["Alcance del escáner", " m"], fuel: ["Energía del vehículo", ""], repair: ["Integridad del vehículo", ""],
  traction: ["Aceleración", "%"], xp: ["Experiencia", ""],
};
const instant = new Set(["heal", "hydrate", "ration", "ammo", "fuel", "repair", "xp"]);
export const RECIPE_COUNT = DESIGNS.length * CORES.length * PROFILES.length;
const STACK = 4;
const SLOTS = 14;
const MAX_COMPONENT = 48;

export function describeEffect(effect) {
  const { type, amount, seconds } = effect;
  if (type.startsWith("equip:")) return "Equipa " + GEAR[type.slice(6)].label;
  const [label, unit] = metrics[type];
  const value = unit === "%" ? Math.round(amount * 100) : Math.round(amount * 10) / 10;
  return `${label} +${value}${unit}${seconds ? ` · ${seconds} s` : ""}`;
}

export function recipeKey(designIndex, coreIndex, profileIndex) {
  return `${designIndex}.${coreIndex}.${profileIndex}`;
}

export function recipe(key) {
  if (typeof key !== "string" || !/^\d{1,2}\.\d\.\d{1,2}$/.test(key)) return null;
  const [a, b, c] = key.split(".").map(Number);
  const item = DESIGNS[a], core = CORES[b], profile = PROFILES[c];
  if (!item || !core || !profile || key !== recipeKey(a, b, c)) return null;
  const costs = { parts: item.cost + profile.cost, [item.material]: 1 };
  costs[core.material] = (costs[core.material] || 0) + 1 + Math.floor(profile.cost / 3);
  const effects = [
    { type: item.effect, amount: item.amount * profile.power, seconds: instant.has(item.effect) || item.effect.startsWith("equip:") ? 0 : profile.seconds },
    { type: core.effect, amount: core.amount * profile.power, seconds: profile.seconds },
  ];
  return { key, name: `${item.label} · ${core.label} ${profile.label}`, costs, effects };
}

export function newInventory() {
  return {
    components: Object.fromEntries(Object.keys(COMPONENTS).map((key) => [key, 2])),
    bag: {}, buffs: {}, notices: [], noticeSeq: 0, actionAck: 0, actionResult: "",
  };
}

export function itemInfo(item) {
  if (item.type === "component") return COMPONENTS[item.material] || ITEMS.parts;
  if (item.type === "container" && item.caseLabel) return { ...ITEMS.container, label: item.caseLabel };
  if (item.type === "weapon") {
    const g = GEAR[item.gear];
    return g ? { label: g.label, detail: `${g.blurb}. Cargador de ${g.mag}, alcance de ${g.reach} m.`, color: g.color } : ITEMS.weapon;
  }
  return ITEMS[item.type];
}

export function tell(p, label, detail, color = "#a8e9db") {
  p.notices.push({ id: ++p.noticeSeq, label, detail, color });
  if (p.notices.length > 6) p.notices.shift();
}

export function gather(p, material, howMany) {
  if (!Object.hasOwn(COMPONENTS, material)) return 0;
  const count = Math.min(howMany, MAX_COMPONENT - p.components[material]);
  p.components[material] += count;
  return count;
}

export function craftIssue(p, picked) {
  if (!picked) return "Elige un diseño";
  if (Object.entries(picked.costs).some(([part, count]) => (part === "parts" ? p.parts : p.components[part]) < count)) return "Faltan materiales";
  if ((p.bag[picked.key] || 0) >= STACK || (!p.bag[picked.key] && Object.keys(p.bag).length >= SLOTS)) return "La mochila está llena";
  return "";
}

export function craftItem(p, picked) {
  const issue = craftIssue(p, picked);
  if (issue) return issue;
  for (const [part, count] of Object.entries(picked.costs)) {
    if (part === "parts") p.parts -= count;
    else p.components[part] -= count;
  }
  p.bag[picked.key] = (p.bag[picked.key] || 0) + 1;
  p.crafted++;
  tell(p, "Fabricado", picked.name);
  return "";
}

export const boost = (p, type, now) => p.buffs?.[type]?.until > now ? p.buffs[type].amount : 0;

function applyBuff(p, effect, now) {
  const max = effect.type === "radar" ? 160 : effect.type === "recover" ? 4 : .82;
  const was = boost(p, effect.type, now);
  const until = Math.max(p.buffs[effect.type]?.until || 0, now + effect.seconds);
  p.buffs[effect.type] = { amount: Math.min(max, Math.max(was, effect.amount)), until };
}

export function useItem(p, picked, world, vehicle, equip) {
  if (!picked || !p.bag[picked.key]) return "Ese objeto ya no está en la mochila";
  if (picked.effects.some((e) => ["fuel", "repair", "traction"].includes(e.type)) && !vehicle) return "Acércate a un vehículo";
  for (const effect of picked.effects) {
    const value = Math.round(effect.amount);
    const { type } = effect;
    switch (type) {
      case "heal": p.hp = Math.min(100, p.hp + value); break;
      case "hydrate": p.water = Math.min(100, p.water + value); break;
      case "ration": p.water = Math.min(100, p.water + value); p.hp = Math.min(100, p.hp + value); break;
      case "ammo": p.reserve = Math.min(GEAR[p.gear].reserve + p.extraReserve, p.reserve + value); break;
      case "xp": p.xp += value; p.totalXp += value; break;
      case "fuel": vehicle.fuel = Math.min(100, vehicle.fuel + value); break;
      case "repair": vehicle.hp = Math.min(100, vehicle.hp + value); break;
      case "traction":
        vehicle.tune = { amount: effect.amount, until: world.elapsed + effect.seconds };
        break;
      default:
        if (type.startsWith("equip:")) equip(p, type.slice(6));
        else applyBuff(p, effect, world.elapsed);
    }
  }
  if (--p.bag[picked.key] === 0) delete p.bag[picked.key];
  tell(p, picked.effects[0].type.startsWith("equip:") ? "Arma equipada" : "Objeto usado", picked.name);
  return "";
}

export function grantParts(p, count) {
  const take = Math.min(count, MAX_PARTS - p.parts);
  p.parts += take;
  return take;
}
