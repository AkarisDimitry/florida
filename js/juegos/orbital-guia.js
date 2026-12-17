import { asset } from "./orbital-arte.js";
import { BUILDINGS, CIVS, MODULES, RESOURCES, SHIPS } from "./orbital-reglas.js";
import { control, RESOURCE_GROUPS, SOURCES } from "./orbital-interfaz.js";

const group = (title, body) => `<section><h4>${title}</h4>${body}</section>`;
const cards = (entries) => entries.map(([title, words]) => group(title, `<p>${words}</p>`)).join("");

const topics = {
  basics: ["Getting Started", () => cards([
    ["Your first five orders", "Find Metal and build an Extractor. Check Resources. Unlock Extraction, Infrastructure, or Survey. Scout a nearby planet, then build a Shipyard. Unlock Interplanetary to send settlers."],
    ["The three map levels", "System shows planets and lanes. Select a planet and open its surface to choose a hex. Select a completed building and choose Interior &amp; Systems to work on its layout. The path above the map takes you back up."],
    ["Read the controls", "Blue builds, amber upgrades, purple opens information, green shows supplies, and rose issues fleet and operating orders. An order shows resource cost, seconds, and the reason it is locked."],
    ["Time and victory", "Choose 12, 20, or 30 minutes against the AI. Orders and deliveries accelerate as the match progresses. From Contest onward, supplied relays score every 30 seconds. Reach the score goal or lead when time expires. Training has no deadline."],
    ["Keyboard and touch", "M opens System, T opens Ages &amp; Tech, R opens Resources, O opens Orders, P toggles fullscreen, and Esc pauses or resumes. Use Tab and Enter on buttons or arrow keys between hexes. On a phone, use Details to open the command panel and Back to return to the map."],
  ])],
  map: ["Maps &amp; Fleets", () => cards([
    ["Terrain and deposits", "Terrain affects placement bonuses. Mountain ridges are unbuildable. A deposit’s icon gives its resource and its number gives the grade. Place an Extractor directly on it. Coastal greenhouses and labs on crystal gain bonuses. A nearby Reactor helps other buildings."],
    ["Scout first", "Select a planet and choose Scout. Reports reveal terrain and known defenses. The Last Seen time tells you how old the report is. Radar refreshes nearby information, and a Survey Probe in reserve increases scout range."],
    ["Supply and relay scoring", "The green lines trace a path of friendly planets back to your capital. A gold star marks a scoring relay. A severed route stops a colony’s production and relay income. Restore Supply near a connected planet or claim another route around the cut."],
    ["Colonize, capture or raid", "With Interplanetary and a supplied Shipyard, select a neighboring planet and send ships. Colonizing consumes food and fuel. Capturing a defended planet risks losses. Raid an identified enemy planet to interrupt its supply without taking ownership."],
    ["Set the fleet", "Patrol, Squadron and Full Reserve select how many ships to send. Adjust each type with + and − and choose a stance for damage and losses. Leave a Garrison to keep survivors on a captured planet. Reinforce sends more ships and Recall brings that garrison back."],
    ["Watch incoming fleets", "An incoming alert links to the threatened planet. Use the report to decide whether to reinforce, defend with a Bastion, or attack an exposed route. Estimates use your current intel."],
  ])],
  economy: ["Resources", () => `<p class="orb-guide-intro">Stock is available to spend now. Net change shows production minus inputs next delivery. A negative amount means you are spending stored resources. A recipe may pause when an input runs out.</p>
    ${Object.entries(RESOURCE_GROUPS).map(([name, ids]) => group(name, `<dl class="orb-guide-resources">${ids.map((id) =>
      `<div><dt style="color:${RESOURCES[id].color}">${RESOURCES[id].icon} ${RESOURCES[id].label}</dt><dd>${SOURCES[id]}</dd></div>`).join("")}</dl>`)).join("")}
    ${cards([
      ["Start with production", "Collect metal for construction, energy for orders and equipment, and data for research. Water feeds greenhouses. Factory fuel and food support new colonies."],
      ["Run a recipe or import", "Choose an output from a Factory or Collider. The card lists its required inputs. Trade Hubs produce credits that can import supplies when a deposit is out of reach."],
    ])}`],
  research: ["Ages &amp; Systems", () => cards([
    ["Age routes", "Ages &amp; Tech opens ten ages in five branches. Select a card to see its effects, required routes, and what it opens. Each route is an alternative. A + inside one route means both ages are needed."],
    ["Technology levels", "Build a supplied Laboratory and switch to Technologies for bonuses specific to your civilization. Select a card to inspect its age and technology requirements. Technologies can be researched up to three times."],
    ["Grades and operating modes", "Select an existing building to upgrade it. Automation unlocks Level 4 and Ascendancy unlocks Level 5. Operating mode changes trade inputs for output, speed, range or defense. A mode switch costs 5 energy."],
    ["Interior layout", "Select a slot to install a module. Green slots have an orthogonal path to the central core. Put conduits and coolant beside processors and connect storage. Move a module by selecting its source and then an empty destination. Remove Module clears a slot."],
    ["Systems and blueprints", "In Interior &amp; Systems, upgrade Output, Efficiency, or Buffer for that building. Required grades and earlier systems appear on the cards. Save Blueprint copies the current layout to future buildings of the same class at its materials cost."],
    ["Parallel queues", "Orders shows Production, Research and Fleet Orders separately. Cancel a waiting order for a full refund or an active order for half. The clock can be paused to read the options."],
  ])],
  catalog: ["Buildings &amp; Ships", () => `${group("Fleet roles", `<div class="orb-ship-reserve">${Object.entries(SHIPS).map(([id, ship]) =>
      `<article>${asset(id)}<strong>${ship.label}</strong><small>${ship.detail}</small></article>`).join("")}</div>`)}
    ${group("Building grades", `<div class="orb-guide-buildings">${Object.entries(BUILDINGS).map(([id, building]) =>
      `<details><summary>${asset(id)}<span>${building.label}${building.civ ? ` · ${CIVS[building.civ].name}` : ""}</span></summary>
      <div class="orb-grade-line">${[1,2,3,4,5].map((level) => `<figure>${asset(id, level)}<figcaption>Level ${level}</figcaption></figure>`).join("")}</div>
      <p>${building.modes?.[0].detail || "Choose a production recipe to convert materials."}</p></details>`).join("")}</div>`)}
    ${group("Interior modules", `<div class="orb-ship-reserve">${Object.entries(MODULES).map(([id, module]) =>
      `<article>${asset(id)}<strong>${module.label}</strong><small>${module.detail}</small></article>`).join("")}</div>`)}`],
};

export function fieldGuide(state) {
  return `<div class="orb-field-guide"><nav aria-label="Guide topics">${Object.entries(topics).map(([id, [title]]) =>
    control(title, "guide-topic", `data-id="${id}" aria-pressed="${state.guide === id}"`)).join("")}</nav>
    <div class="orb-guide-content">${topics[state.guide][1]()}</div></div>`;
}
