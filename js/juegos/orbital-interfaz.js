import { esc } from "../util.js";
import {
  AGES, AGE_TRACKS, BIOMES, BUILDINGS, CIVS, MAX_TECH_LEVEL, MISSIONS, MODULES, RECIPES, RESOURCES,
  SHIPS, SHIP_IDS, STANCES, TECH_AGES, TECH_BRANCHES, TERRAINS, fleetSize,
} from "./orbital-reglas.js";
import { SYSTEMS, efficiency, facilities, facilityName, facilityOutput, layoutEffect, plotEffect, systemName } from "./orbital-colonia.js";
import { TRADE_COSTS, capacity, forecast, income, phaseOf, quote, visibleSector } from "./orbital-mundo.js";
import { asset, terrainArt } from "./orbital-arte.js";

export const SOURCES = {
  metal: "Command base or metal deposit", energy: "Command base or reactor", water: "Command base or water deposit",
  food: "Command base or greenhouse", data: "Scout missions or laboratory", silica: "Silica deposit", carbon: "Carbon deposit",
  titanium: "Titanium deposit", ice: "Ice deposit", crystal: "Crystal deposit", rare: "Rare earth deposit",
  alloys: "Factory · metal and titanium", ceramics: "Factory · silica", electronics: "Factory · silica, crystal and rare earths",
  polymers: "Factory · carbon and water", fuel: "Factory · ice and energy", credits: "Trade hub", relics: "First scout mission at each relay",
  antimatter: "Collider · energy, fuel and crystal", nanites: "Factory or collider · electronics and alloys",
};
export const RESOURCE_GROUPS = {
  "Core supplies": ["metal", "energy", "water", "food", "data"],
  "Planet deposits": ["silica", "carbon", "titanium", "ice", "crystal", "rare"],
  "Industry": ["alloys", "ceramics", "electronics", "polymers", "fuel"],
  "Trade and advanced materials": ["credits", "relics", "antimatter", "nanites"],
};
export const clock = (seconds) => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.max(0, seconds) % 60).padStart(2, "0")}`;
export const control = (label, action, props = "", tone = "info") =>
  `<button type="button" data-orbit="${action}" data-tone="${tone}" ${props}>${label}</button>`;

export function resourceChips(values, stock, signed = false) {
  return `<span class="orb-chips">${Object.entries(values).filter(([, amount]) => amount !== 0).map(([id, amount]) => {
    const r = RESOURCES[id], short = stock && stock[id] < amount;
    return `<span style="--ink:${r.color}" class="${short ? "is-short" : ""}" title="${r.label}" aria-label="${r.label} ${amount}">${r.icon} ${signed && amount > 0 ? "+" : ""}${amount}</span>`;
  }).join("")}</span>`;
}

export function orderButton(world, intent, label, tone = "action", picture = "") {
  const order = quote(world, 0, intent);
  const facility = world.tiles[intent.target]?.surface.plots[intent.plot]?.building;
  const level = intent.kind === "build" && facility?.type === picture ? facility.level + 1 : 1;
  return control(`${asset(picture, level)}<span class="orb-order-text"><strong>${esc(label || order.name)}</strong>
    ${resourceChips(order.cost || {}, world.players[0].stock)}
    ${order.time ? `<small>${order.time} s</small>` : ""}
    ${order.error ? `<small class="orb-reason">${esc(order.error)}</small>` : ""}</span>`, "issue",
  `class="orb-order" data-kind="${intent.kind}" data-id="${intent.id || ""}" data-target="${intent.target ?? ""}"
   data-plot="${intent.plot ?? ""}" data-count="${intent.count ?? ""}" ${order.error ? "disabled" : ""}`, tone);
}

function artTitle(id, title, secondary, level) {
  return `<div class="orb-art-title">${asset(id, level)}<div><h3>${esc(title)}</h3><small>${esc(secondary)}</small></div></div>`;
}

function tileColor(world, tile, view) {
  if (view?.owner === 0) return world.links[0].has(tile.id) ? "#8ce6d3" : "#d3b07f";
  if (view?.owner === 1) return "#fb9ba7";
  return tile.kind === "relay" ? "#f6d38a" : "#adbdde";
}

export function systemMap(world, state) {
  const routes = world.routes.map(([a, b]) => {
    const from = world.tiles[a], to = world.tiles[b], dx = to.x - from.x, dy = (to.y - from.y) * (2 / 3);
    const linked = world.links[0].has(a) && world.links[0].has(b);
    return `<i class="orb-lane${linked ? " is-supplied" : ""}" style="left:${from.x}%;top:${from.y}%;width:${Math.hypot(dx, dy)}%;transform:rotate(${Math.atan2(dy, dx)}rad)" aria-hidden="true"></i>`;
  });
  return `<div class="orb-system"><div class="orb-system-map" role="group" aria-label="Planets and supply lanes">
    ${routes.join("")}
    ${world.tiles.map((tile) => {
      const known = visibleSector(world, 0, tile.id), own = known?.owner === 0;
      const globe = BIOMES[known?.biome] || { color: "#7085a8", shade: "#39405e", label: "Unscouted" };
      const underThreat = state.incoming.some((item) => item.target === tile.id);
      const mission = world.players[0].queues.operations.some((job) => job.target === tile.id);
      const label = `${tile.name} · ${own ? "Friendly" : known?.owner === 1 ? "Enemy" : globe.label}${tile.kind === "relay" ? " · Relay" : ""}${underThreat ? " · Under threat" : ""}`;
      return control(`<span class="orb-globe" aria-hidden="true">${tile.kind === "relay" ? "✦" : tile.kind === "base" ? "⌂" : ""}</span>
        <strong>${tile.name}</strong>${mission || underThreat ? `<i>${underThreat ? "!" : "↗"}</i>` : ""}`, "planet",
        `class="orb-planet" data-target="${tile.id}" aria-pressed="${state.target === tile.id}" aria-label="${esc(label)}"
        style="--x:${tile.x}%;--y:${tile.y}%;--planet:${globe.color};--shade:${globe.shade};--faction:${tileColor(world, tile, known)}"`);
    }).join("")}</div>
    <div class="orb-legend"><span data-key="friendly">Friendly lane</span><span data-key="enemy">Enemy planet</span><span data-key="relay">Scoring relay</span><span data-key="unknown">Unscouted</span></div></div>`;
}

export function surfaceMap(world, state) {
  const tile = world.tiles[state.target], own = tile.owner === 0;
  const known = visibleSector(world, 0, tile.id);
  if (!own && !known?.report) return `<section class="orb-empty"><h3>Survey required</h3><p>Scout ${tile.name} to reveal its terrain and deposits.</p>
    ${control("Open System", "view", 'data-view="system"')}</section>`;
  const { plots, radius } = tile.surface;
  const waiting = world.players[0].queues.base.filter((job) => job.kind === "build" && job.target === tile.id);
  return `<div class="orb-surface-map"><div class="orb-terrain" style="--radius:${radius}" role="group" aria-label="${tile.name} hex plots">
    ${plots.map((plot) => {
      const terrain = TERRAINS[plot.ground], deposit = RESOURCES[plot.deposit], structure = own ? plot.building : null;
      const project = waiting.find((job) => job.plot === plot.id);
      const title = `${plot.code} · ${terrain.label}${deposit ? ` · ${deposit.label} grade ${plot.grade}` : ""}${structure ? ` · ${BUILDINGS[structure.type].label} level ${structure.level}` : ""}${project ? " · Construction ordered" : ""}`;
      return control(`<span class="orb-hex-face" style="${terrainArt(plot.ground)}">${structure
        ? asset(structure.type, structure.level) : deposit ? `<b>${deposit.icon}</b>` : ""}
        ${structure || deposit ? `<small>${structure ? `L${structure.level}` : plot.grade}</small>` : ""}${project ? "<i>↗</i>" : ""}</span>`, "plot",
      `class="orb-hex" data-plot="${plot.id}" data-ground="${plot.ground}" aria-pressed="${state.plot === plot.id}" aria-label="${esc(title)}" title="${esc(title)}"
       style="--q:${plot.q + plot.r / 2};--r:${plot.r};--hex:${terrain.tint};--deposit:${deposit?.color || "#bfd1e9"}"`);
    }).join("")}
    </div><div class="orb-legend"><span>${plots.length} hexes</span><span>Deposit grades 1–3</span><span>↗ Construction</span>
      ${!own ? "<span>Survey terrain</span>" : ""}</div></div>`;
}

export function progressRail(world, state) {
  const player = world.players[0], active = player.queues.research.find((job) => job.finish !== null);
  const ratio = active ? (world.time - active.start) / active.time : 0;
  return `<div class="orb-progress-top"><h2>Progress</h2><strong>${player.ages.size}<small> / 10 Ages</small></strong>
    <progress max="10" value="${player.ages.size}" aria-label="Ages unlocked"></progress></div>
    <div class="orb-progress-tracks">${Object.entries(AGE_TRACKS).map(([id, track]) => {
      const ages = Object.entries(AGES).filter(([, a]) => a.track === id);
      const done = ages.filter(([key]) => player.ages.has(key)).length;
      return control(`<span>${track.label}</span><small>${done}/${ages.length}</small><i style="--fill:${done / ages.length * 100}%"></i>`, "track",
        `data-id="${id}" style="--ink:${track.color}" aria-label="${track.label}, ${done} of ${ages.length} ages"`, "upgrade");
    }).join("")}</div>
    <div class="orb-progress-job"><small>Research</small><strong>${active ? esc(active.name) : "Available"}</strong>
      <progress max="1" value="${ratio}" aria-label="Research progress"></progress>${active ? `<small>${active.finish - world.time} s left</small>` : ""}</div>
    ${control("Ages &amp; Tech", "view", `class="orb-tree-link" data-view="tree" aria-pressed="${state.view === "tree"}"`, "upgrade")}`;
}

function ageLabel(id) { return AGES[id].label + " Age"; }
function ageState(world, id) {
  const player = world.players[0];
  if (player.ages.has(id)) return "Unlocked";
  if (player.queues.research.some((job) => job.kind === "age" && job.id === id)) return "Researching";
  return quote(world, 0, { kind: "age", id }).error === "Complete a prerequisite route" ? "Locked" : "Available";
}

function progressionLinks(entries, selected) {
  const connections = new Map();
  for (const [id, choices] of entries) {
    if (id === selected) for (const requirement of choices.flat()) connections.set(requirement, "requires");
    if (choices.some((choice) => choice.includes(selected))) connections.set(id, "unlocks");
  }
  return connections;
}

export function treeView(world, state) {
  const player = world.players[0], civ = CIVS[player.civ];
  const technologies = state.tree === "tech";
  const connections = technologies ? progressionLinks(civ.tree.map((tech) => [tech.id, [tech.needs]]), state.tech)
    : progressionLinks(Object.entries(AGES).map(([id, age]) => [id, age.paths]), state.age);
  const relation = (id) => connections.has(id) ? ` data-connection="${connections.get(id)}"` : "";
  return `<div class="orb-tree-view">
    <nav class="orb-segments" aria-label="Progression view">
      ${control("Ages", "tree", `data-id="ages" aria-pressed="${!technologies}"`, "upgrade")}
      ${control("Technologies", "tree", `data-id="tech" aria-pressed="${technologies}"`, "upgrade")}
    </nav>
    <div class="orb-branches">${Object.entries(technologies ? TECH_BRANCHES : AGE_TRACKS).map(([id, branch]) =>
      `<section class="orb-branch" style="--ink:${branch.color}"><h3>${branch.label}</h3>
      ${technologies ? civ.tree.filter((tech) => tech.branch === id).map((tech) => {
        const level = player.tech.get(tech.id) || 0;
        return control(`<strong>${tech.name}</strong><small>Level ${level}/${MAX_TECH_LEVEL}${civ.unique.includes(tech) ? " · " + civ.name : ""}</small>`,
          "tech", `class="orb-tree-node" data-id="${tech.id}" aria-pressed="${state.tech === tech.id}"${relation(tech.id)}`, "upgrade");
      }).join("") : Object.entries(AGES).filter(([, age]) => age.track === id).map(([key, age]) =>
        control(`<strong>${age.label}</strong><small>${ageState(world, key)}</small>`, "age",
          `class="orb-tree-node" data-id="${key}" aria-pressed="${state.age === key}"${relation(key)}`, "upgrade"),
      ).join("")}</section>`,
    ).join("")}</div></div>`;
}

export function treeInfo(world, state) {
  const player = world.players[0], civ = CIVS[player.civ];
  const ageLink = (id) => control(AGES[id].label, "age", `data-id="${id}"`, "info");
  const techLink = (tech) => control(tech.name, "tech", `data-id="${tech.id}"`, "info");
  if (state.tree === "tech") {
    const tech = civ.tree.find((item) => item.id === state.tech) || civ.tree[0], level = player.tech.get(tech.id) || 0;
    const next = civ.tree.filter((item) => item.needs.includes(tech.id));
    return `<h3>${tech.name}</h3><p>${tech.detail}</p><p>Level ${level} / ${MAX_TECH_LEVEL}</p>
      <progress max="${MAX_TECH_LEVEL}" value="${level}" aria-label="Research level"></progress>
      <section><h4>Requires</h4><div class="orb-route-links">${ageLink(TECH_AGES[tech.id])}
        ${civ.tree.filter((item) => tech.needs.includes(item.id)).map(techLink).join("")}</div></section>
      ${level < MAX_TECH_LEVEL ? orderButton(world, { kind: "research", id: tech.id }, `Research Level ${level + 1}`, "upgrade") : "<strong>Fully researched</strong>"}
      ${next.length ? `<section><h4>Opens paths to</h4><div class="orb-route-links" data-direction="next">${next.map(techLink).join("")}</div></section>` : ""}`;
  }
  const age = AGES[state.age], completed = player.ages.has(state.age);
  const next = Object.keys(AGES).filter((id) => AGES[id].paths.some((choice) => choice.includes(state.age)));
  return `<h3>${ageLabel(state.age)}</h3><p>${age.detail}</p>
    ${age.paths.length ? `<section><h4>${age.paths.length > 1 ? "Complete any route" : "Requires"}</h4>
      <ul class="orb-requirements">${age.paths.map((path) => `<li data-complete="${path.every((id) => player.ages.has(id))}">
        <div class="orb-route-links">${path.map(ageLink).join('<b aria-label="and">+</b>')}</div></li>`).join("")}</ul></section>` : ""}
    ${completed ? "<strong>Unlocked</strong>" : orderButton(world, { kind: "age", id: state.age }, "Unlock Age", "upgrade")}
    ${next.length ? `<section><h4>Opens paths to</h4><div class="orb-route-links" data-direction="next">${next.map(ageLink).join("")}</div></section>` : ""}`;
}

export function resourceView(world) {
  const current = world.players[0].stock, incoming = income(world, 0), ticks = world.nextIncome - world.time;
  return `<div class="orb-resource-view"><p>Next delivery in <b>${ticks} s</b>. Net change includes building inputs.</p>
    ${Object.entries(RESOURCE_GROUPS).map(([group, ids]) => `<section><h4>${group}</h4><div class="orb-stock-grid">${ids.map((id) => {
      const rule = RESOURCES[id];
      return `<div class="orb-stock" style="--ink:${rule.color}">
      <span aria-hidden="true">${rule.icon}</span><div><strong>${rule.label}</strong><small>Stock ${current[id]}</small></div>
      <b class="${incoming[id] < 0 ? "is-drain" : ""}" aria-label="Net change ${incoming[id]}">${incoming[id] >= 0 ? "+" : ""}${incoming[id]}</b>
      <small class="orb-stock-source">${SOURCES[id]}</small>
    </div>`;
    }).join("")}</div></section>`).join("")}</div>`;
}

function buildingFlow(world, tile, plot) {
  const flow = facilityOutput(tile, plot, world.cycles + 1);
  if (!flow) return "";
  return `<div class="orb-yield"><strong>Incoming per cycle</strong>${resourceChips(flow.out, null, true)}
    ${Object.keys(flow.cost).length ? `<small>Inputs</small>${resourceChips(flow.cost, world.players[0].stock)}` : ""}</div>`;
}

function fleetPicker(world, state) {
  const fleet = state.fleet, reserve = world.players[0].reserve;
  if (!fleetSize(reserve)) return "<p class='orb-muted'>Build ships or recall a garrison to replenish your reserve.</p>";
  return `<section class="orb-force"><h4>Fleet commitment</h4>
    <div class="orb-segments">${[[.26, "Patrol"], [.55, "Squadron"], [1, "Full Reserve"]].map(([n, label]) =>
      control(label, "share", `data-value="${n}" aria-pressed="${!state.manual && state.share === n}"`, "action")).join("")}</div>
    <div class="orb-force-ships">${SHIP_IDS.map((id) => `<div title="${SHIPS[id].detail}"><small>${asset(id)}${SHIPS[id].label}</small>
      ${control("−","force",`data-id="${id}" data-value="-1" aria-label="Remove ${SHIPS[id].label}" ${fleet[id] ? "" : "disabled"}`)}
      <b>${fleet[id]}/${reserve[id]}</b>
      ${control("+","force",`data-id="${id}" data-value="1" aria-label="Add ${SHIPS[id].label}" ${fleet[id] < reserve[id] ? "" : "disabled"}`)}
    </div>`).join("")}</div>
    <label for="orb-stance">Combat stance</label><select id="orb-stance" data-stance>
      ${Object.entries(STANCES).map(([id, stance]) => `<option value="${id}" ${state.stance === id ? "selected" : ""}>${stance.label}</option>`).join("")}
    </select><small>${STANCES[state.stance].detail}</small>
    <label class="orb-hold"><input type="checkbox" data-hold ${state.hold ? "checked" : ""}> Leave a garrison after capture</label></section>`;
}

function mission(world, state, kind, tone = "action") {
  const intent = { kind, target: state.target, fleet: state.fleet, stance: state.stance, hold: state.hold };
  const label = kind === "capture" && visibleSector(world, 0, state.target)?.owner === 1 ? "Capture Planet" : MISSIONS[kind].label;
  return orderButton(world, intent, label, tone);
}

export function planetInfo(world, state) {
  const tile = world.tiles[state.target], info = visibleSector(world, 0, tile.id);
  const own = info?.owner === 0, enemy = info?.owner === 1;
  const supplied = world.links[0].has(tile.id);
  const status = own ? supplied ? "Supplied colony" : "Isolated colony" : enemy ? "Enemy colony" : info?.owner === -1 ? "Neutral" : "Unscouted";
  const report = info?.report, prediction = enemy ? forecast(world, 0, tile.id, state.fleet, state.stance) : null;
  return `<header class="orb-panel-head"><small>${status}</small><h3>${tile.name}</h3><p>${info?.biome ? BIOMES[info.biome].label : "Unknown terrain"}${tile.kind === "relay" ? " · Scoring relay" : ""}</p></header>
    ${tile.kind === "relay" ? "<p class='orb-muted'>A supplied relay earns victory points every 30 seconds.</p>" : ""}
    ${own ? `<div class="orb-order-grid">${control("Open Surface", "view", 'data-view="surface"', "info")}
      ${tile.interrupted > world.time ? orderButton(world, { kind: "repair", target: tile.id }, "Restore Supply", "action") : ""}</div>
      <details data-group="garrison"><summary>Garrison · ${fleetSize(tile.guard)} ships</summary>${fleetPicker(world, state)}
      <div class="orb-order-grid">${mission(world, state, "reinforce")}${mission(world, state, "recall")}</div></details>`
      : `<div class="orb-order-grid">${mission(world, state, "scout", "info")}
      ${report ? control("Survey Surface", "view", 'data-view="surface"', "info") : ""}
      ${tile.kind !== "base" ? mission(world, state, "capture") : ""}
      ${enemy && tile.kind !== "base" ? mission(world, state, "raid") : ""}</div>
      ${tile.kind !== "base" ? fleetPicker(world, state) : ""}
      ${report ? `<section><h4>Scout Report</h4><p>${world.time === report.at ? "Live" : `Last seen ${world.time - report.at} s ago`} · ${fleetSize(report.guard)} ships · ${report.bastions} bastions</p></section>` : ""}
      ${prediction ? `<p class="orb-forecast" data-good="${prediction.own > prediction.rival}">Estimated strength ${Math.round(prediction.own)} / ${Math.round(prediction.rival)}</p>` : ""}
      ${!report ? "<p class='orb-muted'>Scout this world to reveal deposits and estimate its defenses.</p>" : ""}`}`;
}

function queueHere(world, state, kind, id, label, tone, picture, count) {
  return orderButton(world, { kind, id, target: state.target, plot: state.plot, count }, label, tone, picture);
}

export function plotInfo(world, state) {
  const tile = world.tiles[state.target], plot = tile.surface.plots[state.plot], owned = tile.owner === 0;
  const terrain = TERRAINS[plot.ground], player = world.players[0];
  if (!owned) return planetInfo(world, state);
  if (plot.building) {
    const b = plot.building, rule = BUILDINGS[b.type], role = rule.role || b.type;
    const modifiers = plotEffect(tile, plot);
    return `${artTitle(b.type, rule.label, `${plot.code} · Level ${b.level} · ${terrain.label}`, b.level)}
      ${buildingFlow(world, tile, plot)}
      ${modifiers.length ? `<ul class="orb-effects">${modifiers.map(([name, n]) => `<li>${name} <b>+${Math.round(n * 100)}%</b></li>`).join("")}</ul>` : ""}
      <div class="orb-order-grid">${queueHere(world, state, "build", b.type, b.level === 5 ? "Maximum Level" : `Upgrade to Level ${b.level + 1}`, "upgrade", b.type)}
      ${control("Interior &amp; Systems", "view", 'data-view="interior"', "info")}</div>
      ${rule.modes ? `<section><h4>Operating mode</h4><div class="orb-segments">${rule.modes.map(({ label, detail }, n) =>
        control(label, "mode", `data-value="${n}" title="${esc(detail)}" aria-pressed="${b.mode === n}" ${b.ready > world.time ? "disabled" : ""}`, "action"),
      ).join("")}</div><small>${rule.modes[b.mode].detail} Switching costs 5 energy.</small></section>` : ""}
      ${rule.recipes ? `<section><label for="orb-recipe">Production recipe</label><select id="orb-recipe" data-recipe>${rule.recipes.map((id) =>
        `<option value="${id}" ${b.recipe === id ? "selected" : ""} ${RECIPES[id].age && !player.ages.has(RECIPES[id].age) && b.type !== "collider" ? "disabled" : ""}>${RESOURCES[id].label}</option>`,
      ).join("")}</select></section>` : ""}
      ${role === "dock" ? `<section><h4>Build ships</h4><div class="orb-order-grid">${SHIP_IDS.map((id) =>
        queueHere(world, state, "recruit", id, SHIPS[id].label, "action", id, 1)).join("")}</div>
        <details data-group="squadrons"><summary>Orders of three</summary><div class="orb-order-grid">${SHIP_IDS.map((id) =>
          queueHere(world, state, "recruit", id, SHIPS[id].label + " ×3", "action", id, 3)).join("")}</div></details></section>` : ""}
      ${role === "market" ? `<details data-group="imports"><summary>Import resources</summary><div class="orb-order-grid">${Object.keys(TRADE_COSTS).map((id) =>
        queueHere(world, state, "trade", id, `${RESOURCES[id].label} ×3`, "income")).join("")}</div></details>` : ""}`;
  }
  const deposit = RESOURCES[plot.deposit];
  const project = player.queues.base.find((job) => job.kind === "build" && job.target === tile.id && job.plot === plot.id);
  if (project) return `${artTitle(project.id, BUILDINGS[project.id].label, `${plot.code} · Construction`)}
    <p>${project.finish === null ? "Queued" : `${project.finish - world.time} s left`}</p>`;
  const types = Object.entries(BUILDINGS).filter(([id, rule]) => id !== "hub" && (id !== "mine" || deposit) && (!rule.civ || rule.civ === player.civ));
  return `<header class="orb-panel-head"><small>${plot.code} · Open plot</small><h3>${terrain.label}</h3>
    ${deposit ? `<p style="color:${deposit.color}">${deposit.icon} ${deposit.label} deposit · Grade ${plot.grade}</p>` : ""}</header>
    ${terrain.grade ? `<section><h4>Build on this hex</h4><div class="orb-order-grid">${types.filter(([, b]) => !b.age || player.ages.has(b.age)).map(([id, b]) =>
      queueHere(world, state, "build", id, b.label, "build", id)).join("")}</div></section>
    <details data-group="locked"><summary>Buildings unlocked by later ages</summary><div class="orb-order-grid">
      ${types.filter(([, b]) => b.age && !player.ages.has(b.age)).map(([id, b]) => queueHere(world, state, "build", id, b.label, "build", id)).join("")}
    </div></details>` : "<p>Choose a buildable hex on this planet.</p>"}`;
}

export function interiorView(world, state) {
  const tile = world.tiles[state.target], plot = tile.surface.plots[state.plot], b = plot.building;
  const effect = layoutEffect(b.modules);
  return `<div class="orb-interior"><div class="orb-interior-top">${artTitle(b.type, BUILDINGS[b.type].label, `${tile.name} · Level ${b.level}`, b.level)}
    <div class="orb-yield"><strong>Connected output +${Math.round(effect.output * 100)}%</strong><small>Storage +${effect.buffer}</small></div></div>
    <div class="orb-slots" role="group" aria-label="Building infrastructure">
      ${b.modules.map((id, slot) => {
        const name = slot === 4 ? "Core" : MODULES[id]?.label || "Empty slot";
        return control(`${asset(id)}<strong>${slot === 4 ? "⬡" : MODULES[id]?.icon || "·"}</strong><small>${name}</small>`,
          "slot", `data-slot="${slot}" data-powered="${effect.powered.has(slot)}" aria-pressed="${state.slot === slot}"
          aria-label="Slot ${slot + 1}, ${name}${id && slot !== 4 ? effect.powered.has(slot) ? ", connected" : ", disconnected" : ""}"`);
      }).join("")}
    </div><p class="orb-muted">Connect modules to the core. Place conduits or coolant beside processors to improve output.</p></div>`;
}

export function interiorInfo(world, state) {
  const tile = world.tiles[state.target], plot = tile.surface.plots[state.plot], building = plot.building;
  const current = building.modules[state.slot], player = world.players[0];
  return `<section><h3>Infrastructure</h3><p>Slot ${state.slot + 1} · ${state.slot === 4 ? "Fixed core" : MODULES[current]?.label || "Empty"}</p>
    ${state.slot !== 4 ? `<div class="orb-order-grid">${Object.entries(MODULES).map(([id, m]) => control(
      `${asset(id)}<span class="orb-order-text"><strong>${m.label}</strong>${resourceChips(m.cost, player.stock)}<small>${m.detail}</small></span>`,
      "module", `class="orb-order" data-id="${id}" ${current === id ? "disabled" : ""}`, "build",
    )).join("")}</div>` : "<small>Select a slot around the core to configure its module.</small>"}
    ${current && state.slot !== 4 ? `<div class="orb-order-grid">${control("Move Module", "pick-move", "", "action")}${control("Remove Module", "remove-module", "", "action")}</div>` : ""}
    ${state.move === null ? "" : control("Move to Selected Slot", "move-module", `${current ? "disabled" : ""}`, "action")}
    ${control("Save Blueprint", "blueprint", "", "upgrade")}
    <small>New ${BUILDINGS[building.type].label.toLowerCase()} buildings copy this layout and include its module cost.</small>
  </section>
  <section><h3>${systemName(building.type)}</h3><p>Building tech tree</p>
    ${Object.entries(SYSTEMS).map(([id, data]) => `<article class="orb-system-tech" style="--ink:${data.color}">
      <h4>${data.label} · Level ${building.systems[id]}/2</h4><small>${data.detail}</small>
      ${building.systems[id] < 2 ? queueHere(world, state, "system", id, `Research ${data.label} ${building.systems[id] + 1}`, "upgrade") : ""}
    </article>`).join("")}
  </section>`;
}

export function orderView(world) {
  const player = world.players[0], fleet = capacity(world, 0);
  return `<div class="orb-orders-view">${Object.entries(player.queues).map(([id, jobs]) => `<section><h3>${labels[id]}</h3>
      ${jobs.length ? jobs.map((job) => `<div class="orb-job"><div><strong>${esc(job.name)}</strong><small>${world.tiles[job.target].name} · ${job.finish === null ? "Queued" : `${job.finish - world.time} s left`}</small></div>
      ${control("Cancel", "cancel", `data-id="${job.number}" title="${job.finish === null ? "Full refund" : "Half refund"}"`, "action")}</div>`).join("") : "<p class='orb-muted'>Available</p>"}</section>`).join("")}
    <section><h3>Fleet Reserve</h3><p>${fleetSize(player.reserve)} ready · ${fleet.used}/${fleet.limit} capacity</p>
    <div class="orb-ship-reserve">${SHIP_IDS.map((id) => `<article>${asset(id)}<strong>${SHIPS[id].label}</strong><span>${player.reserve[id]}</span><small>${SHIPS[id].detail}</small></article>`).join("")}</div></section>
    <section><h3>Activity</h3><ol class="orb-log">${player.log.slice(0, 18).map((event) => `<li data-tone="${event.tone}"><time>${clock(event.time)}</time>
      ${event.target === null ? esc(event.message) : control(esc(event.message), "locate", `data-target="${event.target}"`)}</li>`).join("")}</ol></section></div>`;
}

const labels = { base: "Production", research: "Research", operations: "Fleet Orders" };
export function queues(world) {
  return Object.entries(world.players[0].queues).map(([id, jobs]) => {
    const current = jobs.find((j) => j.finish !== null);
    return control(`<small>${labels[id]}</small><strong>${current ? esc(current.name) : "Available"}</strong>
      ${current ? `<span>${current.finish - world.time} s</span><i style="--progress:${(world.time - current.start) / current.time * 100}%"></i>` : ""}`,
    "view", 'data-view="orders" class="orb-queue"', id === "research" ? "upgrade" : id === "base" ? "build" : "action");
  }).join("");
}

export function headerStats(world) {
  const player = world.players[0], incoming = income(world, 0), phase = phaseOf(world);
  return ["metal", "energy", "water", "food", "data"].map((id) => {
    const rule = RESOURCES[id], flow = incoming[id];
    return `<div style="--ink:${rule.color}" title="${rule.label}"><span aria-hidden="true">${rule.icon}</span><div><small>${rule.label}</small>
      <strong>${player.stock[id]}</strong><small class="orb-delta" title="Net change per cycle">${flow >= 0 ? "+" : ""}${flow}/${phase.cycle}s</small></div></div>`;
  }).join("");
}
