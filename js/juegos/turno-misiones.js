import { cell, distance } from "./turno-ciudad.js";
import { FLOOR_THEMES, floorTheme } from "./turno-interiores.js";
import { flightAt, stairPoint, storeyHouse } from "./turno-pisos.js";
import { CELL_COUNT, EVAC_SECONDS, EVENTS, WAVE_SECONDS, wavePhase } from "./turno-reglas.js";

function nearest(items, p) {
  return items.reduce((best, candidate) => !best || distance(candidate, p) < distance(best, p) ? candidate : best, null);
}

function stairsTo(map, p, destination, storey = 0) {
  const h = storeyHouse(map, p.x, p.z);
  const same = h?.id === storeyHouse(map, destination.x, destination.z)?.id;
  const goal = same ? storey : 0;
  const level = p.storey || 0;
  if (!h || level === goal) return null;
  const up = level < goal;
  const s = flightAt(h, up ? level : level - 1);
  if (!s) return null;
  return { title: up ? `Sube al piso ${level + 2}` : `Baja al piso ${level}`,
    point: { ...stairPoint(s, up ? -.63 : s.run + .70), y: h.deck * level } };
}

export function eventMarker(map, frame, p) {
  const target = frame.event?.target;
  if (!target) return null;
  if (!target.stash) return target;
  const house = storeyHouse(map, p.x, p.z);
  const destination = house?.id === target.house ? target.stash : target;
  return stairsTo(map, p, destination, house?.id === target.house ? target.stash.storey : 0)?.point || destination;
}

export function primaryMission(map, frame, p) {
  if (!frame.kills && !frame.cells) {
    return { title: "Derriba al primer zombi", step: "Encuentra las tres celdas", target: nearest(frame.enemies, p) || map.approach };
  }
  if (frame.cells < CELL_COUNT) {
    const core = nearest(frame.loot.filter((item) => item.type === "core"), p);
    const room = core && map.rooms[cell(core.x, core.z)];
    const house = map.houses[room - 1];
    const outside = house && map.rooms[cell(p.x, p.z)] !== room;
    const stairs = core && stairsTo(map, p, core);
    return {
      title: stairs ? stairs.title : outside ? `Entra · ${FLOOR_THEMES[floorTheme(house, 0)].label}` : "Recoge la celda",
      step: `Celdas ${frame.cells}/${CELL_COUNT}`,
      target: stairs?.point || (outside ? house.entrance : core),
    };
  }
  const step = "Evacuación";
  const target = map.exit;
  const stairs = stairsTo(map, p, target);
  if (stairs) return { title: stairs.title, step, target: stairs.point };
  if (!frame.evac) return { title: "Llega al vehículo", step, target };
  if (frame.evac.held >= EVAC_SECONDS) return { title: "Sube al vehículo", step, target };
  return { title: frame.evac.inside ? "Defiende la zona" : "Vuelve a la zona", step, target };
}

export function liveEvent(frame) {
  if (frame.evac?.held < EVAC_SECONDS) {
    return {
      ...EVENTS.evac, action: frame.evac.inside ? "Quédate dentro del círculo" : "Regresa al círculo",
      remaining: EVAC_SECONDS - frame.evac.held, progress: frame.evac.held, total: EVAC_SECONDS,
    };
  }
  if (frame.event) {
    const total = frame.event.until - frame.event.from;
    const progress = frame.elapsed - frame.event.from;
    const info = EVENTS[frame.event.id];
    const storey = frame.event.target?.stash?.storey;
    return { ...info, action: storey ? `Busca el alijo en el piso ${storey + 1} del edificio marcado` : info.action,
      remaining: total - progress, progress, total };
  }
  if (!frame.rest) return null;
  const phase = wavePhase(frame.elapsed);
  return { ...EVENTS.rest, remaining: WAVE_SECONDS - phase.time, progress: phase.time - phase.fight, total: WAVE_SECONDS - phase.fight };
}
