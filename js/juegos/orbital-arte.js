const structures = [
  "hub", "mine", "reactor", "dock", "lab", "bastion", "radar", "farm",
  "factory", "market", "collider", "shield", "strikeYard", "depot", "archive", "observatory",
];
const ships = ["interceptor", "frigate", "bomber", "probe", "cruiser"];
const terrain = ["plains", "highland", "coast", "basalt", "frost", "ridge"];
const modules = { conduit: 21, coolant: 22, storage: 23, processor: 14 };

const position = (column, row, columns, rows) =>
  `--sx:${column * 100 / (columns - 1)}%;--sy:${row * 100 / (rows - 1)}%`;

export function asset(id, level = 1) {
  const structure = structures.indexOf(id);
  const ship = ships.indexOf(id);
  let sheet, coords;
  if (structure >= 0) {
    sheet = "structure";
    coords = position(Math.min(5, Math.max(1, level)) - 1, structure, 5, 16);
  } else if (ship >= 0) {
    sheet = "ship";
    coords = position(ship % 3, Math.floor(ship / 3), 3, 2);
  } else if (Object.hasOwn(modules, id)) {
    sheet = "module";
    coords = position(modules[id] % 6, Math.floor(modules[id] / 6), 6, 4);
  } else return "";
  return `<span class="orb-art orb-art-${sheet}" aria-hidden="true" style="${coords}"></span>`;
}

export function terrainArt(id) {
  const index = terrain.indexOf(id);
  return index < 0 ? "" : position(index % 3, Math.floor(index / 3), 3, 2);
}
