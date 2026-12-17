import { esc } from "../util.js";
import { control } from "./orbital-interfaz.js";

export function createTutorial(world) {
  const home = world.tiles[world.bases[0]];
  const relay = world.tiles[world.nearby[home.id].find((id) => world.stations.includes(id))];
  const player = world.players[0];
  const getPlot = (type) => home.surface.plots.find((plot) => plot.building?.type === type);
  const buildSite = () => home.surface.plots.find((plot) => !plot.building && !plot.deposit && plot.ground !== "ridge")
    || home.surface.plots.find((plot) => !plot.building && plot.ground !== "ridge");
  const metal = () => home.surface.plots.filter((plot) => plot.deposit === "metal" && !plot.building)
    .sort((a,b) => b.grade - a.grade)[0];
  const surface = (plot) => ({ view: "surface", target: home.id, plot: plot?.id, inspect: Boolean(plot) });
  const interior = () => ({ ...surface(getPlot("mine")), view: "interior", slot: 8 });
  const tree = (age) => ({ view: "tree", tree: "ages", age, inspect: true });
  const system = () => ({ view: "system", target: relay.id, inspect: true });
  const steps = [
    ["Mine your first metal", "Select a metal hex and build an Extractor. Grade 3 deposits yield more. Wait for the blue Production queue to finish.",
      () => Boolean(getPlot("mine")), () => surface(metal())],
    ["Read the resource ledger", "Open Resources. Stock is what you have. Net is what arrives next cycle after buildings consume their inputs.",
      (state) => state.view === "resources", () => ({ view: "resources" })],
    ["Check your orders", "Open Orders. Production, Research and Fleet Orders run independently. Waiting orders refund in full when cancelled.",
      (state) => state.view === "orders", () => ({ view: "orders" })],
    ["Upgrade the Extractor", "Select your Extractor and choose Upgrade to Level 2. The card shows the price, time, and new building.",
      () => (getPlot("mine")?.building.level || 0) >= 2, () => surface(getPlot("mine"))],
    ["Connect a module", "Open Interior & Systems. Place Coolant in Slot 9, beside the connected processor. Green slots reach the core.",
      () => getPlot("mine")?.building.modules[8] === "coolant", interior],
    ["Save the layout", "Choose Save Blueprint. New Extractors of this class copy the layout and charge for its modules.",
      () => player.blueprints.mine?.[8] === "coolant", interior],
    ["Open an age", "In Ages & Tech, unlock Extraction. It opens factories and more metal. Infrastructure and Survey are other ways to reach Interplanetary.",
      () => player.ages.has("extraction"), () => tree("extraction")],
    ["Build a Laboratory", "Place a Laboratory on an open hex. A supplied Laboratory unlocks individual research and produces data in Analysis mode.",
      () => Boolean(getPlot("lab")), () => surface(buildSite())],
    ["Research a technology", "In Technologies, research Precision Refining. Ages open options. Repeatable technologies improve specific bonuses.",
      () => player.tech.has("refining"), () => ({ view: "tree", tree: "tech", tech: "refining", inspect: true })],
    ["Scout a scoring relay", `Open System, select ${relay.name}, and send Scout. The report reveals terrain, defenders, and the planet's relay.`,
      () => player.findings.has(relay.id), system],
    ["Unlock expansion", "Unlock Interplanetary in the age tree. It requires any one of Extraction, Infrastructure, or Survey.",
      () => player.ages.has("interplanetary"), () => tree("interplanetary")],
    ["Build a Shipyard", "Return to your home surface and place a Shipyard on an open hex. A supplied shipyard lets you dispatch colonization fleets.",
      () => Boolean(getPlot("dock")), () => surface(buildSite())],
    ["Build a ship", "Select the Shipyard and order an Interceptor. Ready ships join the shared fleet reserve and use fleet capacity.",
      () => player.reserve.interceptor > 2, () => surface(getPlot("dock"))],
    ["Found a second colony", `Select ${relay.name} again and choose Colonize. Keep a supply lane to your capital so the relay earns points.`,
      () => relay.owner === 0 && world.links[0].has(relay.id), system],
  ];

  let index = 0;
  return {
    target: () => steps[index]?.[3](),
    advance(state) {
      if (steps[index]?.[2](state)) index++;
    },
    render(state) {
      const step = steps[index];
      if (!step) return `<div class="orb-lesson-copy" aria-live="polite"><strong>Training complete</strong><p>Your second colony is online. Keep building or return to setup for an AI match.</p></div>
        <div class="orb-lesson-actions">${control("Keep Playing", "tutorial-hide", "", "info")}${control("Back to Setup", "close", "", "action")}</div>`;
      const [title, instructions, done] = step;
      const ready = done(state);
      return `<div class="orb-lesson-copy" aria-live="polite"><small>Training · ${index + 1} of ${steps.length}</small><strong>${title}</strong>
        <p>${esc(instructions)}</p></div>
        <div class="orb-lesson-actions">${ready ? control("Next Step", "tutorial-next", "", "income")
          : control("Show Me", "tutorial-show", "", "upgrade")}${control("Hide Tips", "tutorial-hide", "", "info")}</div>`;
    },
  };
}
