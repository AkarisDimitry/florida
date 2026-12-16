export const BASE_SPEED = 7.2;
export const SPRINT_MULTIPLIER = 1.66;

const perk = (label, detail, color, limit, apply) => ({ label, detail, color, limit, apply });
export const UPGRADES = [
  perk("Motor", "+22 % de velocidad", "#7eedd1", 2, (p) => { p.speed += BASE_SPEED * .22; }),
  perk("Cargadores", "+30 % en el cargador y +35 de reserva", "#ffda92", 2, (p, gear) => {
    p.extraReserve += 35;
    p.reserve = Math.min(gear.reserve + p.extraReserve, p.reserve + 35);
    p.ammo += Math.ceil(gear.mag * .30);
  }),
  perk("Amplificador", "+38 % de daño", "#fcb788", 3, (p) => { p.damage *= 1.38; }),
  perk("Blindaje", "−30 % de daño recibido", "#9bc7ff", 2, (p) => { p.armor *= .70; }),
  perk("Cantimplora", "−44 % de consumo de agua y relleno inmediato", "#8ceaff", 2, (p) => {
    p.hydration *= .56;
    p.water = 100;
    p.bottles = Math.min(6, p.bottles + 1);
  }),
  perk("Botiquín", "+65 de vida, repone aguante y corta el sangrado", "#8beeb2", 3, (p) => {
    p.hp = Math.min(100, p.hp + 65);
    p.bleed = 0;
    p.stamina = Math.min(100, p.stamina + 50);
  }),
  perk("Refrigeración", "−35 % de tiempo de recarga", "#a0dafc", 2, (p) => { p.reloadSpeed *= .65; }),
  perk("Drenaje", "+8 de vida por baja", "#f5a1ba", 2, (p) => { p.siphon += 8; }),
  perk("Resorte", "+28 % de impulso de salto", "#d3bcff", 2, (p) => { p.jumpPower *= 1.28; }),
  perk("Sigilo", "−45 % de detección al avanzar agachado", "#c6dca9", 2, (p) => { p.quiet *= .55; }),
];

const combo = (key, label, color, needs, detail) => ({ key, label, color, needs, detail });
export const SYNERGIES = [
  combo("stamina", "Maratonista", "#7eedd1", [0, 4], "Esprintar consume un 45 % menos de aguante."),
  combo("charge", "Sobrecarga", "#ffbf82", [2, 6], "Al recargar, los próximos 4 disparos infligen un 50 % más de daño."),
  combo("shield", "Segunda piel", "#a0c9ff", [3, 7], "Cada baja añade 9 de escudo durante 9 s, hasta 36."),
  combo("landing", "Impacto sísmico", "#d5afff", [0, 8], "Aterrizar tras un salto empuja y ralentiza a los infectados cercanos."),
  combo("ambush", "Emboscada", "#c6f38d", [2, 9], "Los disparos agachado hacen un 35 % más de daño."),
];

export const SHIELD_PER_KILL = 9;
export const SHIELD_MAX = 36;
export const SHIELD_SECONDS = 9;
export const CHARGED_SHOTS = 4;
export const COMBO_VALUES = { stamina: .55, charge: 1.5, ambush: 1.35, landingRadius: 2.8, landingCooldown: 2.1 };

export const perkRank = (p, index) => p.perks?.[index] || 0;
export const magazine = (p, gear) => gear.mag + perkRank(p, 1) * Math.ceil(gear.mag * .30);
export const completed = (p, recipe) => recipe.needs.every((index) => perkRank(p, index) > 0);
export const hasCombo = (p, key) => Boolean(p.synergies?.[key]);

export function comboWith(p, index) {
  return SYNERGIES.find((recipe) => recipe.needs.includes(index)
    && !hasCombo(p, recipe.key) && recipe.needs.every((i) => i === index || perkRank(p, i) > 0));
}
