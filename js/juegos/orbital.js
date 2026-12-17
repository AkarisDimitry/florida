import { ctx } from "../state.js";
import { toast } from "../util.js";
import { CIVS, CIV_IDS, DIFFICULTIES, MINUTES, SIZES } from "./orbital-reglas.js";

export const meta = { id: "orbital", title: "Orbital Frontier", emoji: "🪐", blurb: "Planetary colonies · real-time AI duels", solo: true, lang: "en" };
export const available = () => true;

const lobby = { civ: "vigil", rival: "", difficulty: "normal", minutes: 20, size: 13, busy: false };
let match = null;
let generation = 0;

const option = (id, label, actual) => `<option value="${id}" ${id === actual ? "selected" : ""}>${label}</option>`;

export function render() {
  return `<div class="orb-lobby">
    <header class="orb-hero">
      <div><span class="orb-hero-mode">Play against the AI</span><h3>Planetary Expansion</h3>
      <p>Develop your first colony, choose a route through ten ages, and take control of the system’s relays.</p></div>
    </header>
    <section class="orb-lobby-body">
      <fieldset class="orb-civilizations">
        <legend>Choose your civilization</legend>
        <div>${CIV_IDS.map((id) => {
          const civ = CIVS[id];
          return `<button type="button" class="orb-civ" data-action="orbital-civ" data-civ="${id}" style="--civ:${civ.color}" aria-pressed="${lobby.civ === id}">
            <span class="orb-insignia" aria-hidden="true">${civ.icon}</span>
            <span><strong>${civ.name}</strong><small>${civ.style}</small></span>
            <small>${civ.trait}</small></button>`;
        }).join("")}</div>
        <p class="orb-civ-detail">${CIVS[lobby.civ].detail}</p>
      </fieldset>
      <form class="orb-start" data-form="orbital-start">
        <div class="orb-setup">
          <label for="orbital-size">System size<select id="orbital-size" name="size" data-orbital-option="size" data-keep="orbital-size">
            ${SIZES.map((n) => option(n, `${n} planets`, lobby.size)).join("")}
          </select></label>
          <label for="orbital-time">Time limit<select id="orbital-time" name="minutes" data-orbital-option="minutes" data-keep="orbital-time">
            ${MINUTES.map((n) => option(n, `${n} minutes`, lobby.minutes)).join("")}
          </select></label>
          <label for="orbital-rival">Enemy civilization<select id="orbital-rival" name="rival" data-orbital-option="rival" data-keep="orbital-rival">
            ${option("", "Random", lobby.rival)}${CIV_IDS.map((id) => option(id, CIVS[id].name, lobby.rival)).join("")}
          </select></label>
          <label for="orbital-difficulty">Difficulty<select id="orbital-difficulty" name="difficulty" data-orbital-option="difficulty" data-keep="orbital-difficulty">
            ${Object.entries(DIFFICULTIES).map(([id, rules]) => option(id, rules.label, lobby.difficulty)).join("")}
          </select></label>
        </div>
        <p>${DIFFICULTIES[lobby.difficulty].detail}</p>
        <div class="orb-start-buttons">
          <button type="submit" name="mode" value="training" class="orb-tutorial-start" ${lobby.busy ? "disabled" : ""}>Play Tutorial</button>
          <button type="submit" class="orb-primary" ${lobby.busy ? "disabled" : ""}>${lobby.busy ? "Preparing the map…" : "Start Match"}</button>
        </div>
      </form>
      <p class="orb-lobby-guide">The tutorial walks you through building, researching, and founding a second colony at your own pace.</p>
    </section>
  </div>`;
}

export const actions = {
  "orbital-civ": ({ civ }) => {
    if (!CIV_IDS.includes(civ) || lobby.busy) return;
    lobby.civ = civ;
    ctx.actions.render();
  },
};

export function onChange(event) {
  const { orbitalOption } = event.target.dataset;
  if (!orbitalOption) return false;
  const value = event.target.value;
  if (orbitalOption === "size" && SIZES.includes(+value)) lobby.size = +value;
  if (orbitalOption === "minutes" && MINUTES.includes(+value)) lobby.minutes = +value;
  if (orbitalOption === "rival" && (!value || CIV_IDS.includes(value))) lobby.rival = value;
  if (orbitalOption === "difficulty" && Object.hasOwn(DIFFICULTIES, value)) lobby.difficulty = value;
  ctx.actions.render();
  return true;
}

export async function onSubmit(event) {
  if (event.target.dataset.form !== "orbital-start") return false;
  event.preventDefault();
  if (lobby.busy || match) return true;
  const token = generation;
  const training = event.submitter?.value === "training";
  lobby.busy = true;
  ctx.actions.render();
  try {
    const { playOrbit } = await import("./orbital-partida.js");
    if (token !== generation) return true;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const other = CIV_IDS.filter((id) => id !== lobby.civ);
    const lessonSetup = training ? { size: 9, minutes: 12 } : {};
    match = playOrbit({ ...lobby, ...lessonSetup, training, seed, rival: lobby.rival || other[seed % other.length] }, () => { match = null; });
  } catch (error) {
    console.error(error);
    toast("Could not start Orbital Frontier.");
  } finally {
    if (token === generation) {
      lobby.busy = false;
      ctx.actions.render();
    }
  }
  return true;
}

export function leave() {
  generation++;
  lobby.busy = false;
  match?.close();
}
