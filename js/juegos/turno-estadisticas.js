import { GEAR, TYPES } from "./turno-reglas.js";

const LIMIT = 100;
const memory = new Map();
const prefix = (owner) => `viaje.turno.resultado.${encodeURIComponent(owner || "local")}.`;
const count = (value) => Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;

export const OUTCOMES = {
  win: "Evacuación", lost: "Caído", time: "Tiempo agotado",
  abandoned: "Abandono", connection: "Desconexión", graphics: "Cierre del juego",
};

export function duration(seconds) {
  const total = count(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export const accuracy = (hits, shots) => shots > 0 ? Math.round(hits / shots * 100) : 0;

export function history(owner) {
  const key = prefix(owner);
  const runs = new Map();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i);
      if (!name?.startsWith(key)) continue;
      try {
        const value = JSON.parse(localStorage.getItem(name));
        if (value?.at && Object.hasOwn(OUTCOMES, value.outcome)) runs.set(name, value);
      } catch { /* otra partida sigue disponible */ }
    }
  } catch { /* la sesión actual puede jugar sin persistencia */ }
  for (const [name, run] of memory) if (name.startsWith(key)) runs.set(name, run);
  return [...runs.entries()].sort((a, b) => b[1].at - a[1].at);
}

export function saveResult(owner, runId, outcome, mode, frame, me) {
  const key = prefix(owner) + runId;
  const p = frame.players.find((player) => player.id === me);
  if (!p || !Object.hasOwn(OUTCOMES, outcome)) return null;
  const run = {
    at: Date.now(), outcome, mode, elapsed: count(frame.elapsed), wave: count(frame.wave), cells: count(frame.cells),
    gear: Object.hasOwn(GEAR, p.gear) ? p.gear : "pulse",
    kills: count(p.kills), team: count(frame.kills), shots: count(p.shot), hits: count(p.hits),
    xp: count(p.totalXp), collected: count(p.collected), crafted: count(p.crafted), revives: count(p.revives),
    built: count(p.built), visited: count(p.visited),
    damageDone: count(p.damageDone), damageTaken: count(p.damageTaken), classes: TYPES.map((_, i) => count(p.classes?.[i])),
  };
  try {
    const previous = JSON.parse(localStorage.getItem(key) || "null");
    const definitive = (result) => result === "win" || result === "time" || result === "lost";
    if (!previous || (!definitive(previous.outcome) && definitive(outcome))) localStorage.setItem(key, JSON.stringify(run));
    const old = history(owner).slice(LIMIT);
    for (const [name] of old) { localStorage.removeItem(name); memory.delete(name); }
  } catch {
    memory.set(key, run);
    if (memory.size > LIMIT) memory.delete(memory.keys().next().value);
  }
  return run;
}

export function overview(owner) {
  const runs = history(owner).slice(0, LIMIT).map(([, run]) => run);
  const wins = runs.filter((run) => run.outcome === "win");
  const shots = runs.reduce((total, run) => total + count(run.shots), 0);
  const hits = runs.reduce((total, run) => total + count(run.hits), 0);
  return {
    played: runs.length, wins: wins.length, best: wins.length ? Math.min(...wins.map((run) => count(run.elapsed))) : null,
    record: Math.max(0, ...runs.map((run) => count(run.kills))), accuracy: accuracy(hits, shots),
    recent: runs.slice(0, 6),
    classes: TYPES.map((_, i) => runs.reduce((total, run) => total + count(run.classes?.[i]), 0)),
  };
}
