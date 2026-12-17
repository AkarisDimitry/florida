import { esc } from "../util.js";
import { AGES, BUILDINGS, CIVS, SHIP_IDS } from "./orbital-reglas.js";
import { orbitAI } from "./orbital-ia.js";
import { connectFullscreen } from "./turno-pantalla.js";
import { cancelOrder, configure, createOrbit, defaultForce, issue, phaseOf, stationsHeld, threats, tickOrbit, visibleSector } from "./orbital-mundo.js";
import {
  clock, control, headerStats, interiorInfo, interiorView, orderView, planetInfo, plotInfo, progressRail, queues,
  resourceView, surfaceMap, systemMap, treeInfo, treeView,
} from "./orbital-interfaz.js";
import { createTutorial } from "./orbital-tutorial.js";
import { fieldGuide } from "./orbital-guia.js";

const tabs = [
  ["surface", "Surface", "info"], ["system", "System", "info"], ["tree", "Ages &amp; Tech", "upgrade"],
  ["resources", "Resources", "income"], ["orders", "Orders", "action"], ["guide", "Guide", "info"],
];
const zoomLevels = { system: 0, surface: 1, interior: 2 };

function frame() {
  return `<div class="orb-shell">
    <header class="orb-head">
      <div class="orb-match-title"><span class="orb-mark" aria-hidden="true">⟡</span><div><h2>Orbital Frontier</h2><small data-phase></small></div></div>
      <div class="orb-time"><strong data-clock aria-label="Time remaining"></strong><small data-scoring></small></div>
      <div class="orb-head-actions">${control("Pause", "pause", 'aria-pressed="false"')}
        <button type="button" data-orb-full aria-label="Fullscreen">⛶</button>${control("Exit", "close")}</div>
    </header>
    <div class="orb-strip"><div class="orb-resources" aria-label="Resource stocks and incoming supplies" data-resources></div><div class="orb-score" data-score></div></div>
    <div class="orb-alert" data-threat hidden></div>
    <section class="orb-lesson" data-lesson aria-label="Tutorial step" hidden></section>
    <div class="orb-play-grid">
      <aside class="orb-progress" aria-label="Technology progress" data-progress-rail></aside>
      <nav class="orb-work-nav" aria-label="Match views">
        ${tabs.map(([id, name, tone]) => control(id === "resources" ? '<span class="orb-full-label">Resources</span><span class="orb-short-label">Stock</span>' : name,
          "view", `data-view="${id}" ${id === "resources" ? 'aria-label="Resources"' : ""}`, tone)).join("")}
        ${control("Details", "details", 'class="orb-mobile-details" aria-pressed="false"')}
      </nav>
      <section class="orb-scene" aria-label="Game map and progression" data-scene tabindex="-1">
        <header data-view-title></header><div class="orb-stage" data-stage></div>
      </section>
      <aside class="orb-inspector" aria-label="Command panel" data-inspector></aside>
    </div>
    <footer class="orb-bottom"><div class="orb-queues" data-queues></div><p data-status role="status"></p></footer>
    <div class="orb-end" data-end hidden></div>
  </div>`;
}

export function playOrbit(options, onClose) {
  const world = createOrbit(options), ai = orbitAI(options.difficulty), player = world.players[0];
  const tutorial = world.training ? createTutorial(world) : null;
  const dialog = Object.assign(document.createElement("dialog"), { className: "orbital-dialog", lang: "en" });
  dialog.setAttribute("aria-label", "Orbital Frontier match");
  dialog.dataset.training = String(world.training);
  dialog.innerHTML = frame();
  const select = (key) => dialog.querySelector(`[data-${key}]`);
  const abort = new AbortController(), listener = { signal: abort.signal };
  const fullscreen = connectFullscreen(dialog, select("orb-full"), select("scene"), abort.signal,
    { enter: "Fullscreen", exit: "Exit fullscreen" });
  const home = world.bases[0];
  const state = {
    view: "surface", target: home, plot: world.tiles[home].surface.landing, slot: 0, tree: "ages",
    age: CIVS[player.civ].bias === "guard" ? "infrastructure" : CIVS[player.civ].bias === "economy" ? "extraction" : "survey",
    tech: CIVS[player.civ].tree[0].id, move: null, share: .55, manual: null, stance: "steady", hold: false, inspect: false,
    incoming: [], fleet: defaultForce(player), guide: "basics", tips: Boolean(tutorial),
  };
  const watch = new Map();
  let paused = false, closed = false, now = performance.now(), carry = 0;
  let camera = null;

  function shown(key, html) {
    if (watch.get(key) === html) return;
    const node = select(key), focused = node.contains(document.activeElement) ? document.activeElement : null;
    const signature = (element) => JSON.stringify(element.dataset);
    const memory = focused ? signature(focused) : "";
    const opened = [...node.querySelectorAll("details[open][data-group]")].map((detail) => detail.dataset.group);
    node.innerHTML = html;
    for (const detail of node.querySelectorAll("details[data-group]")) if (opened.includes(detail.dataset.group)) detail.open = true;
    if (memory) {
      const found = [...node.querySelectorAll("button, select, input, summary")].find((item) => signature(item) === memory);
      if (found && !found.disabled) found.focus({ preventScroll: true });
    }
    watch.set(key, html);
  }

  const panelTabs = {
    surface: [surfaceMap, plotInfo], system: [systemMap, planetInfo], tree: [treeView, treeInfo],
    interior: [interiorView, interiorInfo], resources: [resourceView, null], orders: [orderView, null], guide: [(_, current) => fieldGuide(current), null],
  };
  const context = () => world.tiles[state.target];
  const announce = (message) => { select("status").textContent = message; };

  function heading() {
    const tile = context();
    const orbitPath = control("System", "view", 'data-view="system" aria-label="Back to System"');
    if (state.view === "surface") {
      const hasMine = tile.surface.plots.some((plot) => plot.building?.type === "mine");
      return `<div><nav class="orb-map-path" aria-label="Map path">${orbitPath}<span aria-hidden="true">›</span><small>Surface</small></nav>
        <h3>${tile.name}</h3></div><div class="orb-scene-actions">
        ${tile.owner === 0 && !hasMine && tile.surface.plots.some((plot) => plot.deposit === "metal")
          ? control("Find Metal", "find-metal", "", "build") : ""}
        ${control("My Colony", "home", "", "info")}</div>`;
    }
    if (state.view === "interior") {
      const building = tile.surface.plots[state.plot].building;
      return `<div><nav class="orb-map-path" aria-label="Map path">${orbitPath}<span aria-hidden="true">›</span>
        ${control(esc(tile.name), "view", 'data-view="surface" aria-label="Back to Surface"')}<span aria-hidden="true">›</span><small>Interior</small></nav>
        <h3>${BUILDINGS[building.type].label} Interior</h3></div>`;
    }
    const title = { system: "Planetary System", tree: "Ages &amp; Technologies", resources: "Resource Ledger", orders: "Orders &amp; Alerts", guide: "Field Guide" }[state.view];
    return `<h3>${title}</h3>${state.view === "guide" && tutorial && !state.tips
      ? control("Show Tutorial Tips", "tutorial-resume", "", "upgrade") : ""}`;
  }

  function zoomAnchor(view) {
    const stage = select("stage"), bounds = stage.getBoundingClientRect();
    const item = view === "system" ? stage.querySelector(`.orb-planet[data-target="${state.target}"] .orb-globe`)
      : view === "surface" ? stage.querySelector(`.orb-hex[data-plot="${state.plot}"]`) : null;
    if (!item || !bounds.width || !bounds.height) return "50% 50%";
    const box = item.getBoundingClientRect();
    const fraction = (point, start, length) => Math.min(92, Math.max(8, (point - start) / length * 100));
    return `${fraction(box.left + box.width / 2, bounds.left, bounds.width)}% ${fraction(box.top + box.height / 2, bounds.top, bounds.height)}%`;
  }

  function animateView(previous, origin) {
    if (!Object.hasOwn(zoomLevels, previous) || !Object.hasOwn(zoomLevels, state.view)
      || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const direction = zoomLevels[state.view] - zoomLevels[previous];
    const stage = select("stage"), anchor = direction > 0 ? origin : zoomAnchor(state.view);
    camera = stage.animate([
      { transformOrigin: anchor, transform: `scale(${direction > 0 ? .7 : 1.32})`, opacity: .32 },
      { transformOrigin: anchor, transform: "scale(1)", opacity: 1 },
    ], { duration: 360, easing: "cubic-bezier(.16,.72,.28,1)" });
  }

  function render() {
    const tile = context();
    if (state.view === "interior" && (tile.owner !== 0 || !tile.surface.plots[state.plot]?.building)) {
      state.view = "surface";
      state.inspect = false;
    }
    state.incoming = threats(world, 0).sort((a, b) => a.finish - b.finish);
    state.fleet = state.manual ? Object.fromEntries(SHIP_IDS.map((id) => [id, Math.min(state.manual[id], player.reserve[id])]))
      : defaultForce(player, state.share);
    const previousView = dialog.dataset.view;
    const viewChanged = previousView !== state.view;
    if (viewChanged) camera?.cancel();
    const origin = viewChanged ? zoomAnchor(previousView) : null;
    dialog.dataset.view = state.view;
    dialog.dataset.inspect = String(state.inspect);
    dialog.dataset.paused = String(paused);
    const [view, panel] = panelTabs[state.view];
    dialog.dataset.hasPanel = String(Boolean(panel));
    const phase = phaseOf(world);
    dialog.style.setProperty("--phase", phase.color);
    for (const button of dialog.querySelectorAll(".orb-work-nav [data-view]")) button.setAttribute("aria-pressed", String(button.dataset.view === state.view));
    const details = dialog.querySelector('[data-orbit="details"]');
    details.hidden = !panel;
    details.textContent = state.inspect ? "Back" : "Details";
    details.setAttribute("aria-pressed", String(state.inspect));
    const pause = dialog.querySelector('[data-orbit="pause"]');
    pause.textContent = paused ? "Resume" : "Pause";
    pause.setAttribute("aria-pressed", String(paused));
    shown("phase", `${phase.name} · Pace ×${(1 / phase.time).toLocaleString("en", { maximumFractionDigits: 1 })}`);
    shown("clock", world.training ? "Practice" : clock(world.limit - world.time));
    shown("scoring", world.training ? "No time limit" : world.time >= Math.ceil(world.limit * .2) ? `Score in ${Math.max(0, world.nextScore - world.time)} s`
      : `Relays score in ${clock(world.nextScore - world.time)}`);
    shown("resources", headerStats(world));
    shown("score", world.training ? `<div><small>Linked relays</small><b>${stationsHeld(world, 0)}</b><span>✦</span></div>` : `<div><small>${CIVS[player.civ].name} · You</small><b>${world.points[0]}</b><span>${stationsHeld(world, 0)} ✦</span></div>
      <small class="orb-goal">Goal ${world.goal}</small>
      <div class="orb-score-ai"><small>${CIVS[world.players[1].civ].name} · AI</small><b>${world.points[1]}</b><span>${stationsHeld(world, 1)} ✦</span></div>`);
    select("threat").hidden = !state.incoming.length;
    shown("threat", state.incoming.length ? `<strong>Incoming fleet</strong>
      ${state.incoming.slice(0, 2).map((event) => control(`${world.tiles[event.target].name} · ${event.finish - world.time} s`,
        "locate", `data-target="${event.target}"`, "action")).join("")}` : "");
    shown("progress-rail", progressRail(world, state));
    shown("view-title", heading());
    shown("stage", view(world, state));
    if (viewChanged) animateView(previousView, origin);
    shown("inspector", panel ? panel(world, state) : "");
    shown("queues", queues(world));
    select("lesson").hidden = !state.tips;
    if (state.tips) shown("lesson", tutorial.render(state));
    if (world.result) {
      const { winner, time, totals } = world.result;
      select("end").hidden = false;
      shown("end", `<section aria-label="Match result"><small>MATCH COMPLETE · ${clock(time)}</small>
        <h3>${winner === 0 ? "Victory" : winner === -1 ? "Draw" : "Defeat"}</h3><p>Your score ${totals[0]} · AI score ${totals[1]}</p>
        <dl><div><dt>Planets Captured</dt><dd>${player.stats.captures}</dd></div><div><dt>Supply Lanes Cut</dt><dd>${player.stats.raids}</dd></div>
        <div><dt>Ages Unlocked</dt><dd>${player.ages.size}/10</dd></div><div><dt>Technologies</dt><dd>${[...player.tech.values()].reduce((sum, n) => sum + n, 0)}</dd></div></dl>
        ${control("Back to Setup", "close")}</section>`);
      select("end").querySelector("button").focus({ preventScroll: true });
    }
  }

  function openView(view) {
    if (!panelTabs[view]) return;
    if (view === "interior" && context().owner !== 0) return;
    state.view = view;
    state.inspect = false;
    select("scene").scrollTop = 0;
    select("inspector").scrollTop = 0;
  }
  function choosePlanet(id, inspect = true) {
    if (!world.tiles[id]) return;
    state.target = id;
    state.plot = context().surface.landing;
    state.manual = null;
    state.inspect = inspect;
    state.move = null;
    select("inspector").scrollTop = 0;
  }
  function setting(intent, message) {
    const error = configure(world, 0, { target: state.target, plot: state.plot, ...intent });
    announce(error || message);
    return !error;
  }
  function togglePause() {
    if (world.result) return;
    paused = !paused;
    now = performance.now();
    announce(paused ? "Match paused." : "Match resumed.");
    render();
  }

  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-orbit]");
    if (!button || button.disabled) return;
    const { orbit, kind, id, target, plot, slot, count, value, view } = button.dataset;
    if (paused && ["issue", "cancel", "mode", "module", "move-module", "remove-module", "blueprint"].includes(orbit)) {
      announce("Resume to issue orders.");
      return;
    }
    switch (orbit) {
      case "close": dialog.close(); return;
      case "pause": togglePause(); return;
      case "guide-topic":
        state.guide = id;
        select("scene").scrollTop = 0;
        break;
      case "tutorial-next": tutorial.advance(state); break;
      case "tutorial-hide": state.tips = false; break;
      case "tutorial-resume": state.tips = true; break;
      case "tutorial-show": {
        const targetView = tutorial.target();
        if (!targetView) break;
        if (targetView.target !== undefined) choosePlanet(targetView.target, false);
        openView(targetView.view);
        Object.assign(state, { ...targetView, plot: targetView.plot ?? state.plot });
        break;
      }
      case "view":
        if (view === "surface" && !visibleSector(world, 0, state.target)?.report) choosePlanet(home, false);
        openView(view);
        break;
      case "details": state.inspect = !state.inspect; break;
      case "home": choosePlanet(home, false); openView("surface"); break;
      case "find-metal": {
        const deposit = context().surface.plots.filter((entry) => entry.deposit === "metal" && !entry.building)
          .sort((a, b) => b.grade - a.grade)[0];
        if (deposit) { state.plot = deposit.id; state.inspect = true; select("inspector").scrollTop = 0; }
        break;
      }
      case "planet": choosePlanet(Number(target)); break;
      case "locate": openView("system"); choosePlanet(Number(target)); break;
      case "plot":
        state.plot = Number(plot);
        state.inspect = true;
        state.slot = 0;
        select("inspector").scrollTop = 0;
        break;
      case "track": state.age = Object.keys(AGES).find((key) => AGES[key].track === id && !player.ages.has(key))
        || Object.keys(AGES).find((key) => AGES[key].track === id);
        state.tree = "ages";
        openView("tree");
        break;
      case "tree": state.tree = id; state.inspect = false; break;
      case "age": state.tree = "ages"; state.age = id; state.inspect = true; select("inspector").scrollTop = 0; break;
      case "tech": state.tree = "tech"; state.tech = id; state.inspect = true; select("inspector").scrollTop = 0; break;
      case "share": state.share = Number(value); state.manual = null; break;
      case "force": state.manual = { ...state.fleet, [id]: Math.max(0, Math.min(player.reserve[id], state.fleet[id] + Number(value))) }; break;
      case "slot": state.slot = Number(slot); state.inspect = true; break;
      case "mode": setting({ kind: "mode", mode: Number(value) }, "Operating mode changed."); break;
      case "module": setting({ kind: "module", slot: state.slot, part: id }, "Module installed."); break;
      case "remove-module": setting({ kind: "module", slot: state.slot, part: null }, "Module removed."); break;
      case "pick-move": state.move = state.slot; state.inspect = false; announce("Select an empty destination slot."); break;
      case "move-module":
        if (setting({ kind: "move", slot: state.slot, from: state.move }, "Module moved.")) state.move = null;
        break;
      case "blueprint": setting({ kind: "blueprint" }, "Blueprint saved for future buildings."); break;
      case "cancel": if (cancelOrder(world, 0, Number(id))) announce("Order canceled."); break;
      case "issue": {
        const response = issue(world, 0, { kind, id, target: Number(target), plot: Number(plot), count,
          fleet: state.fleet, stance: state.stance, hold: state.hold });
        if (response.error) announce(response.error);
        else announce(`${response.job.name} · ${response.job.finish === null ? "Queued" : `${response.job.time} s`}`);
        break;
      }
    }
    render();
  }, listener);

  dialog.addEventListener("change", (event) => {
    if (event.target.matches("[data-stance]")) state.stance = event.target.value;
    else if (event.target.matches("[data-hold]")) state.hold = event.target.checked;
    else if (event.target.matches("[data-recipe]")) {
      if (!paused) setting({ kind: "recipe", id: event.target.value }, "Production recipe changed.");
      else announce("Resume to change the production recipe.");
      watch.delete("inspector");
    } else return;
    render();
  }, listener);
  dialog.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.matches("select, input")) return;
    const shortcuts = { KeyM: "system", KeyT: "tree", KeyO: "orders", KeyR: "resources" };
    if (shortcuts[event.code]) {
      event.preventDefault();
      openView(shortcuts[event.code]);
      render();
    } else if (event.target.dataset.orbit === "plot" && event.code.startsWith("Arrow")) {
      const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const move = offsets[event.code];
      if (!move) return;
      const plot = context().surface.plots[Number(event.target.dataset.plot)];
      const next = plot.nearby.map((id) => context().surface.plots[id]).find((adj) => adj.q === plot.q + move[0] && adj.r === plot.r + move[1]);
      event.preventDefault();
      if (next) {
        state.plot = next.id;
        render();
        dialog.querySelector(`[data-orbit="plot"][data-plot="${next.id}"]`).focus();
      }
    }
  }, listener);
  dialog.addEventListener("cancel", (event) => {
    if (world.result) return;
    event.preventDefault();
    togglePause();
  }, listener);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !paused && !world.result) togglePause();
  }, listener);

  document.body.append(dialog);
  dialog.showModal();
  render();
  if (navigator.userActivation?.isActive) fullscreen.toggle();
  const timer = setInterval(() => {
    if (paused || world.result) return;
    const current = performance.now();
    carry += Math.min(2000, current - now);
    now = current;
    if (carry < 1000) return;
    while (carry >= 1000 && !world.result) {
      carry -= 1000;
      tickOrbit(world);
      if (!world.training) ai(world);
    }
    render();
    if (world.result) clearInterval(timer);
  }, 110);
  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    camera?.cancel();
    fullscreen.close();
    abort.abort();
    dialog.remove();
    onClose?.();
  }
  dialog.addEventListener("close", close, { once: true });
  return { close: () => { if (dialog.open) dialog.close(); close(); } };
}
