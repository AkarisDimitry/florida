const key = "viaje.turno.sonido";
const pitches = { pulse: 195, scatter: 123, beam: 290, frost: 355, nova: 102, coil: 260 };

export function createSounds() {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  let context = null;
  let enabled = true;
  try { enabled = localStorage.getItem(key) !== "off"; } catch { /* volumen de esta partida */ }

  function unlock() {
    if (!enabled || !Audio) return;
    try {
      context ||= new Audio();
      if (context.state === "suspended") context.resume().catch(() => {});
    } catch { /* el juego sigue disponible sin audio */ }
  }

  function tone(start, end, length, volume, shape = "triangle", delay = 0) {
    if (!enabled || context?.state !== "running") return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const time = context.currentTime + delay;
    osc.type = shape;
    osc.frequency.setValueAtTime(start, time);
    osc.frequency.exponentialRampToValueAtTime(end, time + length);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + length);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(time);
    osc.stop(time + length + 0.01);
  }

  return {
    unlock,
    get enabled() { return enabled; },
    get available() { return Boolean(Audio); },
    toggle() {
      enabled = !enabled;
      try { localStorage.setItem(key, enabled ? "on" : "off"); } catch { /* preferencia temporal */ }
      unlock();
    },
    shot(gear) { const pitch = pitches[gear] || 215; tone(pitch * 1.3, pitch * 0.62, 0.14, 0.047); },
    hit() { tone(590, 380, 0.075, 0.034, "sine"); },
    kill() { tone(420, 540, 0.095, 0.035, "sine"); tone(630, 790, 0.16, 0.032, "sine", 0.08); },
    reload() { tone(290, 370, 0.11, 0.025, "sine"); },
    build() { tone(240, 440, .12, .036); },
    horn() { tone(294, 277, .30, .042); tone(353, 342, .28, .024, "triangle", .025); },
    crash() { tone(105, 41, .20, .052, "sawtooth"); },
    siren() { tone(435, 605, .26, .036); tone(605, 368, .36, .031, "triangle", .25); },
    close() { context?.close().catch(() => {}); },
  };
}
