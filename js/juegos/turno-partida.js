import { MIAMI, cell, distance } from "./turno-ciudad.js";
import { doorState } from "./turno-acciones.js";
import { actionsHtml, connectActions } from "./turno-acciones-ui.js";
import { BUILD_MESSAGES, buildSite, syncWalls } from "./turno-construccion.js";
import { itemInfo } from "./turno-inventario.js";
import { eventMarker, liveEvent, primaryMission } from "./turno-misiones.js";
import { FLOOR_THEMES, floorTheme } from "./turno-interiores.js";
import { SYNERGIES, comboWith, hasCombo } from "./turno-mejoras.js";
import { connectWorkshop, workshopHtml } from "./turno-mochila.js";
import { connectFullscreen } from "./turno-pantalla.js";
import { flightAt, stairPoint, storeyHouse } from "./turno-pisos.js";
import { GEAR, MAX_LEVEL, STRUCTURES, TYPES, UPGRADES, WALL_SIZES, WAVE_SECONDS, wavePhase } from "./turno-reglas.js";
import { CARS, PEOPLE } from "./turno-trafico.js";
import { accuracy, duration, saveResult } from "./turno-estadisticas.js";
import { REVISION, benchInReach, cleanInput, clearLine, createWorld, eyeHeight, interactionAt, movePlayer, stepWorld, still, worldFrame, xpForLevel } from "./turno-mundo.js";
import { createView, drawRadar } from "./turno-3d.js";
import { connectMatch } from "./turno-red.js";
import { createSounds } from "./turno-sonido.js";

const keys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyC", "KeyF", "KeyR", "KeyE", "ShiftLeft", "ShiftRight"]);
const buildKeys = Object.fromEntries(Object.entries(STRUCTURES).map(([kind, rule]) => [`Key${rule.key}`, kind]));
const endings = {
  win: ["Evacuación completada", "Saliste de Downtown Miami."],
  lost: ["Último turno", "La horda ganó esta ronda."],
  time: ["Se agotó el tiempo", "La evacuación se cerró."],
  connection: ["Se perdió la conexión", "La sala necesita que el anfitrión siga conectado."],
  graphics: ["Se interrumpió el juego", "El navegador perdió el contexto 3D."],
};

function screen() {
  const dialog = Object.assign(document.createElement("dialog"), { className: "turno-dialog" });
  dialog.setAttribute("aria-label", "Partida de Turno Cero");
  dialog.innerHTML = `
    <header class="turno-hud">
      <div class="turno-timing">
        <span class="turno-clock" data-turno-clock></span>
        <div class="turno-wave"><span data-turno-wave></span><span data-turno-wave-time></span></div>
        <progress class="turno-meter" data-turno-wave-meter aria-label="Progreso de la oleada"></progress>
      </div>
      <div class="turno-mission">
        <small data-turno-mission-step>Escapa de Miami</small>
        <div class="turno-mission-heading">
          <span class="turno-direction" data-turno-direction aria-hidden="true">▲</span>
          <p data-turno-goal>Derriba al primer zombi</p>
          <span class="turno-distance" data-turno-distance></span>
        </div>
        <small class="turno-street" data-turno-street>Downtown Miami</small>
      </div>
      <div class="turno-hud-actions">
        <button type="button" data-turno-sound aria-label="Sonido" title="Sonido">♪</button>
        <button type="button" data-turno-full aria-keyshortcuts="P">⛶</button>
        <button type="button" data-turno-exit>Salir</button>
      </div>
    </header>
    <div class="turno-stage">
      <canvas class="turno-scene" tabindex="0" aria-label="Escenario. WASD mueve, Mayús esprinta, F dispara, Espacio salta, C agacha, R recarga, E interactúa, T abre acciones, B construye y M amplía el mapa."></canvas>
      <div class="turno-map">
        <button type="button" data-turno-map aria-expanded="false" aria-label="Ampliar mapa" aria-keyshortcuts="M">
          <canvas class="turno-radar" width="204" height="204" aria-hidden="true"></canvas>
          <span>Mapa <kbd>M</kbd></span>
        </button>
        <p class="turno-map-key" data-turno-map-key hidden><i></i> Tú <i></i> Objetivo <i></i> Salida</p>
        <a class="turno-map-credit" href="${MIAMI.attribution}" target="_blank" rel="noopener">© OpenStreetMap contributors</a>
      </div>
      <div class="turno-reticle" aria-hidden="true"></div>
      <span class="turno-target" data-turno-target hidden><b></b><small></small></span>
      <div class="turno-pickups" data-turno-pickups role="log" aria-label="Recogido durante la partida"></div>
      <span class="turno-feedback" data-turno-feedback aria-hidden="true" hidden></span>
      <div class="turno-emitter" aria-hidden="true"><i></i></div>
      <div class="turno-wound" aria-hidden="true"></div>
      <div class="turno-rain" aria-hidden="true"></div>
      <div class="turno-controls">
        <div class="turno-stick" role="presentation"><i></i><span>Mover</span></div>
        <div class="turno-build-tools">
          <button type="button" data-turno-build-mode aria-expanded="false" aria-keyshortcuts="B">Construir <kbd aria-hidden="true">B</kbd></button>
          <button type="button" data-turno-run aria-pressed="false">Correr</button>
          <button type="button" data-turno-pack aria-expanded="false" aria-keyshortcuts="I">Mochila <kbd aria-hidden="true">I</kbd></button>
          <button type="button" data-turno-actions aria-expanded="false" aria-keyshortcuts="T">Acciones <kbd aria-hidden="true">T</kbd></button>
          <section class="turno-build-palette" data-turno-build-palette hidden aria-label="Defensas">
            <div class="turno-build-pieces">
              ${Object.entries(STRUCTURES).map(([kind, rule]) => `<button type="button" data-piece="${kind}" aria-keyshortcuts="${rule.key}" title="${rule.hint}" style="--piece:${rule.color}">
                <span><kbd aria-hidden="true">${rule.key}</kbd> ${rule.label}</span><small data-piece-cost>${rule.cost} mat.</small>
              </button>`).join("")}
            </div>
            <button type="button" data-turno-wall-size aria-keyshortcuts="G"></button>
            <small data-turno-build-hint></small>
          </section>
        </div>
        <div class="turno-touch-actions">
          <small class="turno-pointer-note" data-turno-pointer-note hidden>Esc libera el cursor</small>
          <button type="button" data-turno-use hidden>Usar</button>
          <button type="button" data-turno-reload aria-keyshortcuts="R">Recargar <kbd aria-hidden="true">R</kbd></button>
          <button type="button" data-turno-crouch aria-pressed="false">Agacharse</button>
          <button type="button" data-turno-jump>Saltar</button>
          <button type="button" data-turno-fire aria-keyshortcuts="F">Disparar <kbd aria-hidden="true">F</kbd></button>
        </div>
      </div>
      <div class="turno-field">
        <div class="turno-drive" data-turno-drive hidden><strong data-turno-drive-name></strong><small data-turno-drive-info></small></div>
        <div class="turno-order" data-turno-order>
          <small>Encargo de oleada</small>
          <div><strong data-turno-order-name></strong><span data-turno-order-count></span></div>
        </div>
        <div class="turno-event" data-turno-event hidden>
          <div><strong data-turno-event-name></strong><span data-turno-event-time></span></div>
          <progress class="turno-meter" data-turno-event-meter aria-label="Progreso del evento"></progress>
          <small data-turno-event-action></small>
          <small class="turno-event-mark" data-turno-event-mark hidden><i aria-hidden="true">▲</i> <span></span></small>
        </div>
        <small class="turno-threat" data-turno-threat hidden></small>
        <small class="turno-synergies" data-turno-synergies aria-label="Sinergias activas" hidden></small>
        <p class="turno-status" data-turno-status role="status" hidden></p>
      </div>
      <div class="turno-result" data-turno-result hidden></div>
      <section class="turno-upgrades" data-turno-upgrades hidden aria-label="Elegir mejora"></section>
      ${workshopHtml()}
      ${actionsHtml()}
    </div>
    <footer class="turno-vitals">
      <div class="vital-life"><small>Vida</small><b data-turno-life></b></div>
      <div class="vital-ammo"><small data-turno-weapon>Munición</small><b data-turno-ammo></b></div>
      <div class="vital-water"><small>Agua</small><b data-turno-water></b></div>
      <div class="vital-stamina"><small>Aguante</small><b data-turno-stamina></b></div>
      <div class="vital-hunger"><small>Saciedad</small><b data-turno-hunger></b></div>
      <div class="vital-parts"><small>Materiales</small><b data-turno-parts></b></div>
      <div class="vital-xp"><small data-turno-level>Nivel 1</small><b data-turno-xp></b><progress class="turno-meter" data-turno-xp-meter aria-label="Progreso de nivel"></progress></div>
      <div class="vital-kills"><small>Bajas</small><b data-turno-kills></b></div>
    </footer>`;
  return dialog;
}

function controls(dialog, scene, camera, signal) {
  const pressed = new Set();
  const stick = dialog.querySelector(".turno-stick");
  const knob = stick.querySelector("i");
  const toggle = dialog.querySelector("[data-turno-build-mode]");
  const palette = dialog.querySelector("[data-turno-build-palette]");
  const workshop = dialog.querySelector("[data-turno-workshop]");
  const actions = dialog.querySelector("[data-turno-actions-panel]");
  const scale = dialog.querySelector("[data-turno-wall-size]");
  const input = { ...still, yaw: camera.yaw, pitch: camera.pitch };
  let movement = null;
  let aim = null;
  let pointerFire = false;
  let buttonFire = false;
  let use = false;
  let fireUntil = 0;
  let reloadUntil = 0;
  let useUntil = 0;
  let jumpSequence = Date.now() * 10;
  let buildSequence = jumpSequence;
  let actionSequence = jumpSequence;
  let buildMode = false;
  let buildKind = "wall";
  let wallSize = 0;
  let forward = 0;
  let side = 0;
  const on = (node, event, cb) => node.addEventListener(event, cb, { signal });
  const fireTap = () => { fireUntil = performance.now() + 185; };
  const reloadTap = () => { reloadUntil = performance.now() + 190; };
  const useTap = () => { useUntil = performance.now() + 190; };
  const jump = () => { input.jump = ++jumpSequence; };
  const crouch = () => { input.crouch = !input.crouch; };
  const menuOpen = () => !workshop.hidden || !actions.hidden;
  function orderAction(kind, key) {
    if (input.actions.length >= 6) return 0;
    input.actions = [...input.actions, { seq: ++actionSequence, kind, key }];
    return actionSequence;
  }
  function wallText() {
    const size = WALL_SIZES[wallSize];
    scale.textContent = `${size.label} · ${size.length} × ${size.height} m · G`;
    palette.querySelector('[data-piece="wall"] [data-piece-cost]').textContent = `${size.cost} mat.`;
  }
  function cycleWall() {
    wallSize = (wallSize + 1) % WALL_SIZES.length;
    buildKind = "wall";
    wallText();
  }
  wallText();
  on(scale, "click", cycleWall);
  function toggleBuild() {
    if (dialog.classList.contains("turno-ended")) return;
    buildMode = !buildMode;
    pointerFire = buttonFire = false;
    fireUntil = 0;
    dialog.classList.toggle("is-building", buildMode);
    palette.hidden = !buildMode;
    toggle.setAttribute("aria-expanded", String(buildMode));
    toggle.firstChild.textContent = buildMode ? "Volver al arma " : "Construir ";
  }

  function orderBuild(kind) {
    if (dialog.classList.contains("turno-ended") || input.builds.length >= 6) return;
    buildKind = kind;
    input.builds = [...input.builds, { seq: ++buildSequence, kind, yaw: input.yaw, pitch: input.pitch, size: wallSize }];
  }

  on(toggle, "click", (event) => {
    toggleBuild();
    if (event.detail) scene.focus({ preventScroll: true });
  });
  on(palette, "click", (event) => {
    const piece = event.target.closest("[data-piece]");
    if (!piece) return;
    orderBuild(piece.dataset.piece);
    if (event.detail) scene.focus({ preventScroll: true });
  });

  function look(x, y, sensitivity) {
    input.yaw = (input.yaw + x * sensitivity) % (Math.PI * 2);
    input.pitch = Math.max(-0.65, Math.min(0.65, input.pitch - y * sensitivity));
  }

  on(document, "keydown", (event) => {
    if (!dialog.open || menuOpen() || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.code === "KeyH" || event.code === "KeyL") {
      event.preventDefault();
      if (!event.repeat) orderAction("field", event.code === "KeyH" ? "shove" : "light");
      return;
    }
    const piece = buildKeys[event.code];
    if (event.code === "KeyB" || event.code === "KeyG" || piece) {
      event.preventDefault();
      if (!event.repeat) {
        if (piece) orderBuild(piece);
        else if (event.code === "KeyG") cycleWall();
        else toggleBuild();
      }
      return;
    }
    if (!keys.has(event.code)) return;
    if (event.code === "Space" && event.target.closest?.("button")) return;
    event.preventDefault();
    if (!event.repeat) {
      if (event.code === "Space") jump();
      if (event.code === "KeyC") crouch();
      if (event.code === "KeyF") fireTap();
      if (event.code === "KeyR") reloadTap();
      if (event.code === "KeyE") useTap();
    }
    pressed.add(event.code);
  });
  on(document, "keyup", (event) => pressed.delete(event.code));
  const stop = () => {
    pressed.clear();
    pointerFire = buttonFire = use = false;
    fireUntil = reloadUntil = useUntil = 0;
    input.builds = [];
    forward = side = 0;
    movement = aim = null;
    knob.style.transform = "";
  };
  on(window, "blur", stop);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); });
  on(document, "pointerlockchange", () => { if (!document.pointerLockElement) pointerFire = false; });
  on(scene, "pointerdown", (event) => {
    if (event.button !== 0 || aim || menuOpen()) return;
    const touch = event.pointerType !== "mouse";
    if (document.pointerLockElement !== scene) {
      scene.setPointerCapture(event.pointerId);
      aim = { id: event.pointerId, x: event.clientX, y: event.clientY, tap: touch };
    }
    if (touch) dialog.classList.add("is-touch");
    else {
      if (!buildMode) {
        pointerFire = true;
        fireTap();
      }
      if (!document.pointerLockElement) {
        try { scene.requestPointerLock?.()?.catch?.(() => {}); } catch { /* arrastra para mirar */ }
      }
    }
  });
  on(scene, "pointermove", (event) => {
    if (document.pointerLockElement === scene) look(event.movementX, event.movementY, 0.0032);
    else if (aim?.id === event.pointerId) {
      const x = event.clientX - aim.x;
      const y = event.clientY - aim.y;
      if (aim.tap && Math.hypot(x, y) < 8) return;
      aim.tap = false;
      look(x, y, 0.0075);
      aim.x = event.clientX;
      aim.y = event.clientY;
    }
  });
  const endAim = (event) => { if (aim?.id === event.pointerId) aim = null; };
  on(scene, "pointerup", (event) => {
    if (aim?.id === event.pointerId && aim.tap && !buildMode) fireTap();
    endAim(event);
  });
  for (const event of ["pointercancel", "lostpointercapture"]) on(scene, event, endAim);
  on(document, "pointerup", (event) => { if (event.pointerType === "mouse" && event.button === 0) pointerFire = false; });
  on(document, "pointercancel", (event) => { if (event.pointerType === "mouse") pointerFire = false; });
  on(stick, "pointerdown", (event) => {
    if (movement) return;
    movement = { id: event.pointerId, x: event.clientX, y: event.clientY };
    stick.setPointerCapture(event.pointerId);
  });
  on(stick, "pointermove", (event) => {
    if (movement?.id !== event.pointerId) return;
    const x = event.clientX - movement.x;
    const y = event.clientY - movement.y;
    const length = Math.max(33, Math.hypot(x, y));
    side = x / length;
    forward = -y / length;
    knob.style.transform = `translate(${side * 23}px, ${-forward * 23}px)`;
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) on(stick, event, () => {
    movement = null;
    forward = side = 0;
    knob.style.transform = "";
  });
  for (const [name, action] of [["jump", jump], ["crouch", crouch], ["reload", reloadTap], ["run", () => orderAction("field", "sprint")]]) {
    on(dialog.querySelector(`[data-turno-${name}]`), "click", (event) => {
      action();
      if (event.detail) scene.focus({ preventScroll: true });
    });
  }
  for (const [name, setter, tap] of [
    ["fire", (v) => { buttonFire = v; }, fireTap], ["use", (v) => { use = v; }, useTap],
  ]) {
    const button = dialog.querySelector(`[data-turno-${name}]`);
    on(button, "pointerdown", (event) => {
      if (event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      setter(true);
      tap();
    });
    on(button, "click", (event) => {
      if (event.detail === 0) tap();
      else scene.focus({ preventScroll: true });
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) on(button, event, () => setter(false));
  }
  return {
    read(dt) {
      const has = (...codes) => Number(codes.some((code) => pressed.has(code)));
      const now = performance.now();
      if (menuOpen()) return cleanInput({ ...still, yaw: input.yaw, pitch: input.pitch, crouch: input.crouch,
        choice: input.choice, builds: input.builds, actions: input.actions });
      input.yaw += (has("ArrowRight") - has("ArrowLeft")) * dt * 2.62;
      return cleanInput({
        ...input, forward: forward + has("KeyW", "ArrowUp") - has("KeyS", "ArrowDown"),
        side: side + has("KeyD") - has("KeyA"), fire: !buildMode && (pointerFire || buttonFire || pressed.has("KeyF") || now < fireUntil),
        use: use || pressed.has("KeyE") || now < useUntil, reload: pressed.has("KeyR") || now < reloadUntil,
        sprint: Boolean(has("ShiftLeft", "ShiftRight")),
      });
    },
    choose(level, index) { input.choice = { level, index }; },
    acknowledge(seq) {
      if (input.builds.length && input.builds[0].seq <= seq) input.builds = input.builds.filter((b) => b.seq > seq);
    },
    action: orderAction,
    resolveAction(seq) {
      if (input.actions.length && input.actions[0].seq <= seq) input.actions = input.actions.filter((action) => action.seq > seq);
    },
    get preview() { return buildMode ? buildKind : null; },
    get wallSize() { return wallSize; },
    face(yaw) { input.yaw = yaw; input.pitch = 0; },
    turn(radians) { input.yaw += radians; },
    stop,
  };
}

function resultHtml(reason, run) {
  const [title, desc] = endings[reason];
  const pairs = [
    ["Tiempo", duration(run.elapsed)], ["Oleada", run.wave], ["Bajas propias", run.kills], ["Bajas del equipo", run.team],
    ["Precisión", `${accuracy(run.hits, run.shots)} %`], ["Daño infligido", run.damageDone],
    ["Recogidos", run.collected], ["Fabricados", run.crafted], ["Reanimaciones", run.revives],
    ["Defensas", run.built], ["Edificios", run.visited],
  ];
  const classes = TYPES.map((type, i) => `<span style="--tier:${type.color}">${type.label} ${run.classes[i]}</span>`).join("");
  return `<div><h2>${title}</h2><p>${desc}</p>
    <dl>${pairs.map(([label, n]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`).join("")}</dl>
    <div class="turno-result-classes" aria-label="Bajas por clase">${classes}</div>
    <button type="button" class="btn primary" data-turno-back>Volver</button></div>`;
}

export function playTurno({ seed, minutes, roster, me, owner, sb, room, onClose }) {
  const isHost = !room || room.host_id === me;
  const mode = room ? "coop" : "solo";
  const runId = room?.id || crypto.randomUUID();
  const started = room ? Date.parse(room.started_at) : Date.now();
  const deadline = Math.min(room ? Date.parse(room.expires_at) : Infinity, started + minutes * 60_000);
  const world = createWorld(seed, roster, started, deadline);
  const map = world.map;
  const dialog = screen();
  const scene = dialog.querySelector(".turno-scene");
  const radar = dialog.querySelector(".turno-radar");
  const view = createView(scene, map);
  const sounds = createSounds();
  const $ = (name) => dialog.querySelector(`[data-turno-${name}]`);
  const listeners = new AbortController();
  const { signal } = listeners;
  const rosterById = new Map(roster.map((p) => [p.user_id, p.name]));
  const remote = new Map();
  const local = new Map();
  let frame = worldFrame(world, 0);
  const first = frame.players.find((p) => p.id === me);
  let camera = { ...first, cameraY: eyeHeight(first) };
  let lastSnapshot = 0;
  let net = null;
  let action = null;
  let last = performance.now();
  const openedAt = last;
  let nextNet = 0;
  let nextHud = 0;
  let seq = Date.now() * 10;
  let offered = "";
  let ended = "";
  let endsAt = 0;
  let lastShot = 0;
  let lastHit = 0;
  let lastHits = 0;
  let lastKills = 0;
  let lastReload = 0;
  let lastBuild = 0;
  let lastEffect = 0;
  let nextSiren = 0;
  let driving = { id: 0, yaw: 0 };
  let lastNotice = 0;
  const notices = [];
  let buildNotice = "";
  let buildNoticeUntil = 0;
  let lastAction = 0;
  let actionNoticeUntil = 0;
  let shotUntil = 0;
  let hitUntil = 0;
  let confirmUntil = 0;
  let feedbackUntil = 0;
  let saved = false;
  const interpolated = new Map();
  const emitter = dialog.querySelector(".turno-emitter");
  const wound = dialog.querySelector(".turno-wound");
  const reticle = dialog.querySelector(".turno-reticle");
  const feedback = $("feedback");
  const prefersStill = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const current = () => frame.players.find((p) => p.id === me);
  function accept(next) {
    if (ended || next.revision !== REVISION || !Number.isSafeInteger(next.seq) || next.seq <= frame.seq || !Array.isArray(next.players)
      || !next.players.some((p) => p.id === me) || !Array.isArray(next.enemies) || !Array.isArray(next.loot)
      || !Array.isArray(next.effects) || !Array.isArray(next.structures) || !Array.isArray(next.vehicles) || !Array.isArray(next.npcs)
      || !Array.isArray(next.doors) || !next.order) return;
    frame = next;
    syncWalls(map, frame.structures);
    map.vehicles = frame.vehicles;
    map.doors = new Map(frame.doors.map((door) => [door.id, door]));
    for (const pane of frame.glass || []) map.broken[pane] = 1;
    lastSnapshot = performance.now();
  }
  if (room) {
    net = connectMatch(sb, room, roster, me, {
      onFrame: accept,
      onInput(id, packet) {
        if (packet.revision !== REVISION || !Number.isSafeInteger(packet.seq) || packet.seq <= (remote.get(id)?.seq ?? -1)) return;
        remote.set(id, { seq: packet.seq, time: performance.now(), value: cleanInput(packet) });
      },
    });
  }
  const cmd = controls(dialog, scene, camera, signal);
  const fullscreen = connectFullscreen(dialog, $("full"), scene, signal);
  const shop = connectWorkshop(dialog, scene, {
    signal, queue: cmd.action,
    beforeOpen: () => { if (actions.open) actions.close(); },
    state: () => ({
      player: current(),
      bench: benchInReach(map, frame.loot, camera),
    }),
  });
  const actions = connectActions(dialog, scene, {
    signal, queue: cmd.action,
    state: () => ({ player: current(), map, frame, camera }),
    beforeOpen: () => { if (shop.open) shop.close(); },
  });
  document.body.append(dialog);
  dialog.showModal();
  const header = dialog.querySelector(".turno-hud");
  const footer = dialog.querySelector(".turno-vitals");
  function measureHud() {
    dialog.style.setProperty("--turno-header", `${header.offsetHeight}px`);
    dialog.style.setProperty("--turno-footer", `${footer.offsetHeight}px`);
  }
  const hudSize = new ResizeObserver(measureHud);
  for (const node of [header, footer]) hudSize.observe(node);
  signal.addEventListener("abort", () => hudSize.disconnect(), { once: true });
  measureHud();
  scene.focus({ preventScroll: true });
  if (matchMedia("(pointer: coarse)").matches) dialog.classList.add("is-touch");
  document.addEventListener("keydown", (event) => {
    if (!dialog.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === "KeyI") { event.preventDefault(); shop.toggle(); }
    if (event.code === "KeyT") { event.preventDefault(); actions.toggle(); }
    if (event.code === "Escape" && (shop.open || actions.open)) {
      event.preventDefault();
      if (actions.open) actions.close();
      else shop.close();
    }
  }, { signal });
  const sound = $("sound");
  sound.hidden = !sounds.available;
  sound.setAttribute("aria-pressed", String(sounds.enabled));
  for (const event of ["pointerdown", "pointerup", "keydown"]) {
    dialog.addEventListener(event, sounds.unlock, { signal });
  }
  sound.addEventListener("click", () => {
    sounds.toggle();
    sound.setAttribute("aria-pressed", String(sounds.enabled));
  }, { signal });
  document.addEventListener("pointerlockchange", () => {
    $("pointer-note").hidden = document.pointerLockElement !== scene;
  }, { signal });

  const mapButton = $("map");
  function toggleMap() {
    if (ended || shop.open || actions.open) return;
    const expanded = mapButton.parentElement.classList.toggle("is-expanded");
    mapButton.setAttribute("aria-expanded", String(expanded));
    mapButton.setAttribute("aria-label", expanded ? "Reducir mapa" : "Ampliar mapa");
    $("map-key").hidden = !expanded;
    nextHud = 0;
  }
  mapButton.addEventListener("click", toggleMap, { signal });
  document.addEventListener("keydown", (event) => {
    if (!dialog.open || event.code !== "KeyM" || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    toggleMap();
  }, { signal });

  function save(outcome) {
    if (saved) return null;
    saved = true;
    return saveResult(owner, runId, outcome, mode, frame, me);
  }

  function finish(reason, now) {
    if (ended || !Object.hasOwn(endings, reason)) return;
    ended = reason;
    endsAt = now + 1050;
    cmd.stop();
    if (shop.open) shop.close();
    if (actions.open) actions.close();
    if (document.pointerLockElement === scene) document.exitPointerLock();
    $("result").hidden = false;
    $("result").innerHTML = resultHtml(reason, save(reason));
    $("result").querySelector("button").addEventListener("click", () => dialog.close(), { signal });
    $("result").querySelector("button").focus();
    for (const name of ["upgrades", "status", "use", "event", "target", "order"]) $(name).hidden = true;
    dialog.classList.add("turno-ended");
  }

  function selectUpgrade(slot) {
    const mine = current();
    const index = mine.offer[slot];
    if (ended || $("upgrades").hidden || !Number.isInteger(index)) return;
    action = { level: mine.level, index };
    cmd.choose(action.level, action.index);
    $("upgrades").hidden = true;
    if (document.pointerLockElement !== scene) scene.focus({ preventScroll: true });
  }

  function classTarget() {
    const aiming = (e, y, limit, width) => {
      const x = e.x - camera.x;
      const z = e.z - camera.z;
      const angle = Math.atan2(z, x) - camera.yaw;
      const span = Math.hypot(x, z);
      return span < limit && Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < width
        && Math.abs(Math.atan2(y - eyeHeight(camera), span) - camera.pitch) < .28
        && clearLine(map, camera, e, eyeHeight(camera), y);
    };
    const enemy = frame.enemies.find((e) => aiming(e, e.y + TYPES[e.type].height * .59, 18, .1));
    const loot = !enemy && frame.loot.find((e) => aiming(e, (e.y || 0) + (e.type === "bench" ? .88 : .45), 8, .13));
    const actor = !enemy && !loot && frame.npcs.find((npc) => aiming(npc, 1.25, 15, .13));
    const car = !enemy && !loot && !actor && frame.vehicles.find((v) => v.id !== camera.vehicle && aiming(v, .96, 21, .16));
    const target = $("target");
    target.hidden = !enemy && !loot && !actor && !car;
    if (enemy) {
      const type = TYPES[enemy.type];
      target.firstElementChild.textContent = `${type.label} · ${type.rank}`;
      const detail = enemy.veil ? "Velo activo" : type.detail;
      target.lastElementChild.textContent = detail ? `${enemy.hp} de vida · ${detail}` : `${enemy.hp} de vida`;
      target.style.setProperty("--tier", type.color);
    } else if (loot) {
      const info = itemInfo(loot);
      target.firstElementChild.textContent = loot.opened ? "Contenedor vacío" : info.label;
      target.lastElementChild.textContent = loot.opened ? "" : info.detail;
      target.style.setProperty("--tier", info.color);
    } else if (actor) {
      const role = PEOPLE[actor.kind];
      target.firstElementChild.textContent = `${role.name} · ${role.role}`;
      target.lastElementChild.textContent = role.detail;
      target.style.setProperty("--tier", role.color);
    } else if (car) {
      target.firstElementChild.textContent = CARS[car.kind].label;
      target.lastElementChild.textContent = car.hp ? `${car.fuel}% energía · ${car.hp}% chasis` : "Averiado · T para reparar";
      target.style.setProperty("--tier", "#b4e8ff");
    }
  }

  function meter(name, value, max) {
    const el = $(name);
    el.max = max;
    el.value = value;
  }

  function hud(now, mine, message, interaction, mission, preview, vehicle) {
    $("clock").textContent = duration(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    const phase = wavePhase(frame.elapsed);
    $("wave").textContent = frame.rest ? "Respiro" : `Oleada ${frame.wave}`;
    $("wave-time").textContent = duration(Math.ceil((frame.rest || frame.evac ? WAVE_SECONDS : phase.fight) - phase.time));
    meter("wave-meter", phase.time, WAVE_SECONDS);
    $("mission-step").textContent = mission.step;
    $("goal").textContent = mission.title;
    $("direction").hidden = !mission.target;
    $("distance").textContent = mission.target ? `${Math.round(distance(camera, mission.target))} m` : "";
    if (mission.target) {
      const bearing = Math.atan2(mission.target.z - camera.z, mission.target.x - camera.x) - camera.yaw;
      $("direction").style.setProperty("--bearing", `${bearing}rad`);
    }
    const tile = cell(camera.x, camera.z);
    const building = map.houses[map.rooms[tile] - 1];
    dialog.classList.toggle("is-indoors", Boolean(building));
    $("street").textContent = building ? `Piso ${camera.storey + 1}/${building.floors} · ${FLOOR_THEMES[floorTheme(building, camera.storey)].label}`
      : map.labels[tile] || "Downtown Miami";
    $("life").textContent = mine.hp;
    $("life").parentElement.classList.toggle("has-shield", mine.shield > 0);
    $("weapon").textContent = GEAR[mine.gear].label;
    $("ammo").textContent = mine.reloadTo ? "Recargando" : `${mine.ammo} / ${mine.reserve}`;
    dialog.classList.toggle("turno-needs-ammo", !mine.ammo && !mine.reloadTo);
    $("water").textContent = `${mine.water}%`;
    $("stamina").textContent = `${mine.stamina}%`;
    $("stamina").parentElement.classList.toggle("is-sprinting", mine.running);
    $("run").setAttribute("aria-pressed", String(mine.sprinting));
    $("hunger").textContent = `${mine.hunger}%`;
    dialog.classList.toggle("turno-bleeding", mine.bleed > 0);
    $("parts").textContent = mine.parts;
    $("level").textContent = `Nivel ${mine.level + 1}`;
    const maxXp = xpForLevel(mine.level);
    $("xp").textContent = mine.level >= MAX_LEVEL ? `${mine.totalXp} XP` : `${mine.xp}/${maxXp} XP`;
    meter("xp-meter", mine.level >= MAX_LEVEL ? maxXp : mine.xp, maxXp);
    $("kills").textContent = mine.kills;
    $("status").hidden = !message;
    if ($("status").textContent !== message) $("status").textContent = message;
    $("use").hidden = !interaction;
    $("use").textContent = { revive: "Reanimar", weapon: "Equipar", npc: "Hablar",
      vehicle: mine.vehicle ? "Bajar" : "Conducir", bench: "Suministros", container: "Registrar", alarm: "Cortar sirena",
      door: interaction?.house && doorState(map, interaction.house.id).closed ? "Abrir puerta" : "Cerrar puerta" }[interaction?.type] || "Usar";
    $("drive").hidden = !vehicle;
    dialog.classList.toggle("is-driving", Boolean(vehicle));
    if (vehicle) {
      $("drive-name").textContent = `${CARS[vehicle.kind].label} · ${Math.round(Math.abs(vehicle.speed) * 3.6)} km/h`;
      $("drive-info").textContent = `${vehicle.fuel}% energía · ${vehicle.hp}% chasis · H bocina`;
      $("drive").classList.toggle("is-damaged", vehicle.hp < 40);
    }
    $("crouch").setAttribute("aria-pressed", String(mine.crouched));
    $("crouch").textContent = mine.crouched ? "De pie" : "Agacharse";
    const done = frame.order.count >= frame.order.target;
    $("order").classList.toggle("is-complete", done);
    $("order-name").textContent = done ? "Encargo completado" : frame.order.label;
    $("order-count").textContent = done ? "+2 XP · +1 material" : `${frame.order.count}/${frame.order.target}`;
    const threats = frame.enemies.filter((e) => distance(camera, e) < 24 && Math.abs(e.y - camera.y) < 1.87
      && (!building || e.floorRoom === building.id)).length;
    $("threat").hidden = threats < 1;
    $("threat").textContent = `${threats} ${threats === 1 ? "infectado" : "infectados"} ${building ? "en esta planta" : "cerca"}`;
    const active = SYNERGIES.filter(({ key }) => hasCombo(mine, key)).map(({ key, label }) => {
      if (key === "shield" && mine.shield) return `${label} · escudo ${mine.shield}`;
      if (key === "charge" && mine.chargedShots) return `${label} ×${mine.chargedShots}`;
      return label;
    });
    $("synergies").hidden = active.length === 0;
    $("synergies").textContent = active.join(" · ");
    const event = liveEvent(frame);
    dialog.dataset.weather = frame.event?.id || "";
    $("event").hidden = !event;
    if (event) {
      $("event-name").textContent = event.label;
      $("event-action").textContent = event.action;
      $("event-time").textContent = duration(Math.ceil(event.remaining));
      meter("event-meter", event.progress, event.total);
      const mark = $("event-mark");
      const target = eventMarker(map, frame, camera);
      mark.hidden = !target;
      if (target) {
        mark.firstElementChild.style.transform = `rotate(${Math.atan2(target.z - camera.z, target.x - camera.x) - camera.yaw}rad)`;
        mark.lastElementChild.textContent = `${Math.round(distance(camera, target))} m`;
      }
    }
    if (preview) {
      const hint = $("build-hint");
      hint.textContent = preview.issue ? BUILD_MESSAGES[preview.issue] : "Apunta y elige una defensa";
      hint.classList.toggle("is-invalid", Boolean(preview.issue));
      for (const piece of $("build-palette").querySelectorAll("[data-piece]")) {
        const rule = piece.dataset.piece === "wall" ? WALL_SIZES[cmd.wallSize] : STRUCTURES[piece.dataset.piece];
        piece.classList.toggle("needs-parts", mine.parts < rule.cost);
      }
    }
    classTarget();
    drawRadar(radar, map, camera, frame, mission.target, mapButton.getAttribute("aria-expanded") === "true");
    const offer = mine.hp > 0 && mine.offer.length && action?.level !== mine.level ? `${mine.level}/${mine.offer.join(",")}` : "";
    if (offer !== offered) {
      offered = offer;
      $("upgrades").hidden = !offer;
      if (offer) {
        $("upgrades").setAttribute("aria-label", `Elegir mejora de nivel ${mine.level + 1}`);
        $("upgrades").innerHTML = `<strong>Nivel ${mine.level + 1} · Elige una mejora</strong><div>${mine.offer.map((i, slot) => {
          const mod = UPGRADES[i], link = comboWith(mine, i);
          const badge = link ? `<small data-upgrade-combo title="${link.detail}">Activa ${link.label}</small>` : "";
          return `<button type="button" data-slot="${slot}" style="--upgrade:${mod.color}"><kbd>${slot + 1}</kbd>
            <span><b>${mod.label}</b><small>${mod.detail}</small>${badge}</span></button>`;
        }).join("")}</div>`;
      }
    }
    nextHud = now + 128;
  }

  function smooth(items, prefix, dt) {
    return items.map((item) => {
      const key = prefix + item.id;
      const p = interpolated.get(key) || { x: item.x, z: item.z, y: item.y };
      const blend = Math.min(1, dt * (item.rushing ? 20 : 13));
      p.x += (item.x - p.x) * blend;
      p.z += (item.z - p.z) * blend;
      p.y += (item.y - p.y) * blend;
      interpolated.set(key, p);
      return { ...item, ...p };
    });
  }

  function prompt(input, mine, interaction, now) {
    if (room && !isHost && (!lastSnapshot || now - lastSnapshot > 1800)) return "Conectando con el anfitrión…";
    if (mine.hp <= 0) return mine.revive ? "Te están reanimando…" : "Estás caído. Otro viajero puede reanimarte.";
    if (now < buildNoticeUntil) return buildNotice;
    if (now < actionNoticeUntil && mine.actionResult && !shop.open && !actions.open) return mine.actionResult;
    if (interaction?.type === "revive") return `Mantén E o Reanimar para ayudar a ${rosterById.get(interaction.ally.id) || "tu equipo"}.`;
    if (interaction?.type === "npc") return `E · Hablar con ${PEOPLE[interaction.target.kind].name}`;
    if (interaction?.type === "vehicle" && interaction.target) return mine.vehicle ? "E · Bajar del vehículo"
      : interaction.target.hp <= 0 ? "Auto averiado · T para reparar" : `E · Conducir ${CARS[interaction.target.kind].label.toLowerCase()}`;
    if (interaction?.type === "weapon") return `E · Equipar ${GEAR[interaction.gear].label}`;
    if (interaction?.type === "bench") return "I · Abrir el taller · E repone suministros";
    if (interaction?.type === "container") return "E · Registrar el contenedor";
    if (interaction?.type === "alarm") return "E · Cortar la sirena";
    if (interaction?.type === "door") {
      const state = doorState(map, interaction.house.id);
      return state.hp > 0 ? `E · ${state.closed ? "Abrir" : "Cerrar"} puerta · T para reforzar` : "Puerta rota · T para reparar";
    }
    if (mine.bleed > 0) return "Estás sangrando. Usa un vendaje en Acciones (T).";
    if (mine.water <= 17) return "Te estás quedando sin agua. Busca un bidón.";
    if (!mine.reserve && !mine.ammo) return "Sin munición. Busca una caja o fabrica suministros.";
    if (!mine.ammo && !mine.reloadTo) return "Pulsa R o toca Recargar.";
    if (mine.hunger < 16) return "Tienes hambre. Registra contenedores y come desde Acciones (T).";
    if (mine.winded && (input.sprint || mine.sprinting)) return "Te falta aguante. Afloja el paso o descansa con T.";
    const house = storeyHouse(map, camera.x, camera.z);
    const up = flightAt(house, camera.storey);
    const down = flightAt(house, camera.storey - 1);
    const rise = up && distance(camera, stairPoint(up, -.59));
    const fall = down && distance(camera, stairPoint(down, down.run + .65));
    if (up && rise < 1.72 && (!down || rise < fall)) return `Escalera al piso ${camera.storey + 2}`;
    if (down && fall < 1.72) return `Escalera al piso ${camera.storey}`;
    if (cmd.preview) return "";
    if (!mine.shot) return dialog.classList.contains("is-touch")
      ? "Toca Disparar o la escena. Arrastra para apuntar."
      : "Clic izquierdo o F para disparar. WASD para moverte.";
    if (input.crouch || !mine.crouched) return "";
    return "Techo bajo";
  }

  let raf;
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const input = cmd.read(dt);
    if (!ended) {
      if (isHost) {
        local.set(me, input);
        for (const p of world.players) if (p.id !== me) {
          const packet = remote.get(p.id);
          p.away = now - (packet?.time ?? openedAt) > 6500;
          if (packet && now - packet.time < 620) local.set(p.id, packet.value);
          else local.delete(p.id);
        }
        stepWorld(world, local, dt, Date.now());
        frame = worldFrame(world, seq);
      } else if (now > nextNet) {
        net.input({ ...input, seq: ++seq, revision: REVISION });
      }
      if (frame.result) finish(frame.result, now);
      else if (Date.now() >= deadline) finish("time", now);
      else if (!isHost && now - (lastSnapshot || openedAt) > 14500) finish("connection", now);
      else if (net && !net.ready() && now - openedAt > 14500) finish("connection", now);
    }
    if (now > nextNet) {
      nextNet = now + 165;
      if (isHost && net) net.frame({ ...frame, result: ended || frame.result, seq: ++seq });
      if (interpolated.size > 110) interpolated.clear();
    }

    const mine = current();
    const vehicle = mine.vehicle && frame.vehicles.find((v) => v.id === mine.vehicle);
    if (vehicle) {
      if (driving.id !== vehicle.id) cmd.face(vehicle.yaw);
      else cmd.turn(vehicle.yaw - driving.yaw);
      driving = { id: vehicle.id, yaw: vehicle.yaw };
    } else driving.id = 0;
    cmd.resolveAction(mine.actionAck);
    for (const fx of frame.effects) if (fx.id > lastEffect) {
      lastEffect = fx.id;
      if (ended || distance(fx, mine) > 21) continue;
      if (fx.type === "horn") sounds.horn();
      if (fx.type === "impact" || fx.type === "wreck") sounds.crash();
    }
    if (!ended && frame.event?.id === "alarm" && distance(frame.event.target, mine) < 38 && now >= nextSiren) {
      sounds.siren();
      nextSiren = now + 2200;
    }
    if (mine.actionAck > lastAction) {
      lastAction = mine.actionAck;
      actionNoticeUntil = now + 1700;
      nextHud = 0;
    }
    for (const item of mine.notices) if (item.id > lastNotice) {
      lastNotice = item.id;
      const row = document.createElement("div");
      row.style.setProperty("--pickup", item.color);
      row.append(Object.assign(document.createElement("strong"), { textContent: item.label }));
      if (item.detail) row.append(Object.assign(document.createElement("small"), { textContent: item.detail }));
      $("pickups").append(row);
      notices.push({ row, until: now + 4000 });
    }
    while (notices.length && (notices.length > 3 || notices[0].until <= now)) notices.shift().row.remove();
    if (mine.buildAck > lastBuild) {
      cmd.acknowledge(mine.buildAck);
      lastBuild = mine.buildAck;
      if (!ended && mine.buildResult) {
        const { kind, issue } = mine.buildResult;
        buildNotice = issue ? BUILD_MESSAGES[issue] : `${STRUCTURES[kind].label} colocada`;
        buildNoticeUntil = now + 1500;
        if (!issue) sounds.build();
        nextHud = 0;
      }
    }
    if (!ended && mine.shot > lastShot) {
      shotUntil = now + 94;
      sounds.shot(mine.gear);
    }
    if (!ended && mine.hits > lastHits) {
      confirmUntil = now + 190;
      if (mine.kills === lastKills) {
        sounds.hit();
        if (now >= feedbackUntil || feedback.dataset.kind !== "kill") {
          feedback.textContent = "Impacto";
          feedback.dataset.kind = "hit";
          feedbackUntil = now + 360;
        }
      }
    }
    if (!ended && mine.kills > lastKills) {
      sounds.kill();
      const bonus = mine.streak > 0 && mine.streak % 3 === 0;
      feedback.textContent = mine.streak > 1 ? `Racha ×${mine.streak}${bonus ? " · +2 XP" : ""}` : "Baja";
      feedback.dataset.kind = "kill";
      feedbackUntil = now + 980;
    }
    if (!ended && mine.reloadTo && !lastReload) sounds.reload();
    if (mine.hit !== lastHit) hitUntil = now + 230;
    lastShot = mine.shot;
    lastHits = mine.hits;
    lastKills = mine.kills;
    lastReload = mine.reloadTo;
    lastHit = mine.hit;
    const predicted = room && !isHost && !ended && lastSnapshot && now - lastSnapshot < 720;
    const mix = predicted ? Math.min(1, dt * 7) : 1;
    const lastY = camera.cameraY;
    const x = camera.x + (mine.x - camera.x) * mix;
    const z = camera.z + (mine.z - camera.z) * mix;
    camera = { ...mine, x, z, yaw: input.yaw, pitch: input.pitch };
    if (predicted && !vehicle) movePlayer(map, camera, { ...input,
      sprint: (input.sprint || mine.sprinting) && !mine.winded && mine.hunger > 3,
    }, dt, false, frame.elapsed);
    const walking = !vehicle && mine.hp > 0 && Math.hypot(input.forward, input.side) > 0.1;
    const walkBob = !prefersStill && walking ? Math.sin(now / (mine.crouched ? 123 : mine.running ? 60 : 83))
      * (mine.running ? .033 : .022) : 0;
    camera.cameraY = lastY + (eyeHeight(camera) + walkBob - lastY) * Math.min(1, dt * 17);
    const mission = primaryMission(map, frame, camera);
    const preview = cmd.preview && !vehicle ? buildSite(map, camera, frame, cmd.preview, cmd.wallSize) : null;
    view.paint(camera, { ...frame, enemies: smooth(frame.enemies, "e", dt), players: smooth(frame.players, "p", dt) },
      now, prefersStill, mission.target, preview);
    emitter.style.setProperty("--turno-beam", mine.chargeFlash > frame.elapsed ? "#ffc07a" : GEAR[mine.gear].color);
    if (emitter.dataset.gear !== mine.gear) emitter.dataset.gear = mine.gear;
    emitter.style.setProperty("--turno-bob", `${walkBob * 128}px`);
    emitter.classList.toggle("is-firing", !prefersStill && now < shotUntil);
    emitter.classList.toggle("is-reloading", Boolean(mine.reloadTo));
    emitter.classList.toggle("is-lowered", mine.crouched || mine.hp <= 0);
    wound.classList.toggle("is-hit", !prefersStill && now < hitUntil);
    wound.classList.toggle("shield-hit", mine.shieldHit > frame.elapsed);
    reticle.classList.toggle("is-confirmed", now < confirmUntil);
    $("fire").classList.toggle("is-firing", now < shotUntil);
    feedback.hidden = Boolean(ended) || now >= feedbackUntil;
    dialog.classList.toggle("turno-low-life", mine.hp < 23);
    if (!ended && now >= nextHud) {
      const interaction = interactionAt(frame.players, frame.loot, camera, frame, map);
      hud(now, mine, prompt(input, mine, interaction, now), interaction, mission, preview, vehicle);
      shop.render();
      actions.render();
    }
    if (!ended || now < endsAt) raf = requestAnimationFrame(tick);
  }

  $("upgrades").addEventListener("click", (event) => {
    const button = event.target.closest("[data-slot]");
    if (button) selectUpgrade(Number(button.dataset.slot));
  }, { signal });
  document.addEventListener("keydown", (event) => {
    if (!dialog.open || shop.open || actions.open || $("upgrades").hidden || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const pick = /^(?:Digit|Numpad)([1-3])$/.exec(event.code);
    if (!pick) return;
    event.preventDefault();
    selectUpgrade(Number(pick[1]) - 1);
  }, { signal });
  $("exit").addEventListener("click", () => dialog.close(), { signal });
  scene.addEventListener("webglcontextlost", () => finish("graphics", performance.now()), { signal });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (document.pointerLockElement === scene) document.exitPointerLock();
    else if (fullscreen.fallback) fullscreen.close();
    else $("exit").focus();
  }, { signal });
  dialog.addEventListener("close", () => {
    cancelAnimationFrame(raf);
    fullscreen.close();
    listeners.abort();
    if (net && isHost) net.frame({ ...frame, result: ended || "connection", seq: ++seq });
    net?.close();
    if (!ended) save("abandoned");
    if (document.pointerLockElement === scene) document.exitPointerLock();
    sounds.close();
    view.destroy();
    dialog.remove();
    onClose?.();
  }, { once: true });
  raf = requestAnimationFrame(tick);
  return { close: () => dialog.close() };
}
