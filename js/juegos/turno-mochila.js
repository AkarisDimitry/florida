import { esc } from "../util.js";
import { COMPONENTS, CORES, DESIGNS, PROFILES, craftIssue, describeEffect, recipe, recipeKey } from "./turno-inventario.js";

const essential = new Set(["patch", "water", "ammo", "repair"]);
const modules = { Salud: "medical", Agua: "dry", Combate: "surge", Armas: "surge", Exploración: "runner", Vehículos: "hardened" };
const alternate = { restore: "hardened", filter: "runner", overcharge: "timing", shoes: "light" };
const standard = DESIGNS.map((design, index) => ({
  ...recipe(recipeKey(index, CORES.findIndex((core) => core.id === (alternate[design.id] || modules[design.group])), 1)),
  label: design.label, group: design.group, essential: essential.has(design.id),
}));
const groups = Object.keys(modules);

function recipeCard(item) {
  const [main, bonus] = item.effects.map(describeEffect);
  return `<article class="turno-recipe-card" data-quick-recipe="${item.key}" aria-label="${item.label}">
    <h3>${item.label}</h3>
    <p><strong>${main}</strong><small>${bonus}</small></p>
    <div class="turno-recipe-cost" data-recipe-cost></div>
    <button type="button" data-turno-craft="${item.key}" aria-label="Fabricar ${item.label.toLocaleLowerCase("es")}">Fabricar</button>
  </article>`;
}

export function workshopHtml() {
  return `<section class="turno-workshop" data-turno-workshop hidden aria-label="Mochila y fabricación">
    <header><h2>Mochila y fabricación</h2><button type="button" data-turno-shop-close>Cerrar</button></header>
    <nav class="turno-workshop-tabs" aria-label="Mochila">
      <button type="button" data-turno-recipes-tab aria-pressed="true">Recetas</button>
      <button type="button" data-turno-packed-tab aria-pressed="false">Usar objetos (0)</button>
    </nav>
    <div class="turno-workshop-content">
      <section class="turno-catalog" data-turno-catalog aria-label="Recetas de fabricación">
        <p class="turno-station" data-turno-station></p>
        <div class="turno-catalog-filter"><label for="turno-category">Categoría</label>
          <select id="turno-category" data-turno-category>
            <option value="essential">Esenciales</option><option value="all">Todas</option>
            ${groups.map((group) => `<option>${group}</option>`).join("")}
            <option value="custom">Personalizar receta</option>
          </select>
        </div>
        <details class="turno-materials">
          <summary>Mis materiales</summary>
          <div class="turno-components" data-turno-components></div>
        </details>
        <div class="turno-recipe-list" data-turno-shortcuts>${standard.map(recipeCard).join("")}</div>
        <section class="turno-recipe" data-turno-custom hidden aria-label="Personalizar receta">
          <div class="turno-recipe-field"><label for="turno-design">Diseño</label>
            <select id="turno-design">
              ${groups.map((group) => `<optgroup label="${group}">${DESIGNS.map((item, i) =>
                item.group === group ? `<option value="${i}">${item.label}</option>` : "",
              ).join("")}</optgroup>`).join("")}
            </select>
          </div>
          <div class="turno-recipe-options">
            <div class="turno-recipe-field"><label for="turno-core">Módulo</label>
              <select id="turno-core">${CORES.map((v, i) => `<option value="${i}">${v.label}</option>`).join("")}</select></div>
            <div class="turno-recipe-field"><label for="turno-profile">Ajuste</label>
              <select id="turno-profile">${PROFILES.map((v, i) => `<option value="${i}" ${i === 1 ? "selected" : ""}>${v.label}</option>`).join("")}</select></div>
          </div>
          <div data-turno-recipe-preview></div>
          <button type="button" data-turno-craft>Fabricar</button>
        </section>
      </section>
      <section data-turno-inventory hidden aria-label="Objetos fabricados"><div class="turno-packed" data-turno-packed></div></section>
    </div>
    <p class="turno-shop-status" data-turno-shop-status role="status"></p>
  </section>`;
}

function costHtml(p, picked) {
  return Object.entries(picked.costs).map(([component, amount]) => {
    const name = component === "parts" ? "Materiales" : COMPONENTS[component].label;
    const have = component === "parts" ? p.parts : p.components[component];
    return `<span${have < amount ? ' class="is-missing"' : ""}>${name} ×${amount}${have < amount ? ` (tienes ${have})` : ""}</span>`;
  }).join("");
}

export function connectWorkshop(dialog, scene, { signal, queue, state, beforeOpen }) {
  const select = (name) => dialog.querySelector(`[data-turno-${name}]`);
  const panel = select("workshop");
  const opener = select("pack");
  const closeButton = select("shop-close");
  const type = select("category");
  const catalog = select("catalog");
  const inventory = select("inventory");
  const recipesTab = select("recipes-tab");
  const packedTab = select("packed-tab");
  const shortcuts = select("shortcuts");
  const custom = select("custom");
  const customButton = custom.querySelector("[data-turno-craft]");
  const customOptions = [...custom.querySelectorAll("select")];
  const packed = select("packed");
  const status = select("shop-status");
  const cards = standard.map((item) => {
    const card = shortcuts.querySelector(`[data-quick-recipe="${item.key}"]`);
    return { item, card, costs: card.querySelector("[data-recipe-cost]"), button: card.querySelector("button") };
  });
  let last = "";
  let lastBag = "";
  let pending = null;
  const listen = (node, event, fn) => node.addEventListener(event, fn, { signal });

  function render() {
    if (panel.hidden) return;
    const { player: p, bench } = state();
    const category = type.value;
    if (pending && p.actionAck >= pending.seq) {
      status.textContent = p.actionResult || pending.message;
      pending = null;
    }
    const bag = Object.entries(p.bag);
    const bagSignature = JSON.stringify(bag);
    if (bagSignature !== lastBag) {
      lastBag = bagSignature;
      packedTab.textContent = `Usar objetos (${bag.reduce((total, [, count]) => total + count, 0)})`;
      const focusedKey = packed.contains(document.activeElement) && document.activeElement.dataset.useItem;
      packed.innerHTML = bag.map(([key, count]) => {
        const saved = recipe(key);
        if (!saved) return "";
        const label = standard.find((item) => item.key === key)?.label || saved.name;
        return `<div><span><strong>${label} ×${count}</strong><small>${saved.effects.map(describeEffect).join(" · ")}</small></span>
          <button type="button" data-use-item="${esc(key)}" aria-label="Usar ${label.toLocaleLowerCase("es")}">Usar</button></div>`;
      }).join("") || "<small>Tus objetos fabricados aparecerán aquí.</small>";
      if (focusedKey) {
        const button = [...packed.querySelectorAll("button")].find((item) => item.dataset.useItem === focusedKey);
        (button || packedTab).focus({ preventScroll: true });
      }
    }
    for (const button of packed.querySelectorAll("button")) button.disabled = Boolean(pending) || p.hp <= 0;
    const key = category === "custom" ? recipeKey(...customOptions.map((option) => option.value)) : "";
    const signature = JSON.stringify([category, key, p.parts, p.components, bagSignature, bench, p.hp > 0, pending?.seq]);
    if (signature === last) return;
    last = signature;
    select("components").innerHTML = [
      `<span>Materiales <b>${p.parts}</b></span>`,
      ...Object.entries(COMPONENTS).map(([id, info]) => `<span title="${info.detail}">${info.label} <b>${p.components[id]}</b></span>`),
    ].join("");
    const station = select("station");
    station.classList.toggle("is-ready", bench);
    station.textContent = bench ? "Banco de trabajo al alcance" : "Acércate a un banco de trabajo para fabricar";
    shortcuts.hidden = Boolean(key);
    custom.hidden = !key;
    const showAvailability = (button, item) => {
      const issue = craftIssue(p, item);
      button.disabled = !bench || Boolean(issue) || Boolean(pending) || p.hp <= 0;
      button.textContent = issue || "Fabricar";
    };
    if (key) {
      const item = recipe(key);
      select("recipe-preview").innerHTML = `<strong>${item.name}</strong>
        <ul>${item.effects.map((effect) => `<li>${describeEffect(effect)}</li>`).join("")}</ul>
        <div class="turno-recipe-cost">${costHtml(p, item)}</div>`;
      customButton.dataset.turnoCraft = key;
      showAvailability(customButton, item);
    } else {
      for (const { item, card, costs, button } of cards) {
        card.hidden = category !== "all" && category !== item.group && !(category === "essential" && item.essential);
        if (card.hidden) continue;
        costs.innerHTML = costHtml(p, item);
        showAvailability(button, item);
      }
    }
  }

  function showPacked(show) {
    catalog.hidden = show;
    inventory.hidden = !show;
    recipesTab.setAttribute("aria-pressed", String(!show));
    packedTab.setAttribute("aria-pressed", String(show));
    panel.querySelector(".turno-workshop-content").scrollTop = 0;
  }

  function close() {
    panel.hidden = true;
    opener.setAttribute("aria-expanded", "false");
    scene.focus({ preventScroll: true });
  }

  function toggle() {
    if (dialog.classList.contains("turno-ended")) return;
    if (!panel.hidden) { close(); return; }
    beforeOpen?.();
    panel.hidden = false;
    opener.setAttribute("aria-expanded", "true");
    if (document.pointerLockElement === scene) document.exitPointerLock();
    closeButton.focus({ preventScroll: true });
    render();
  }
  listen(opener, "click", toggle);
  listen(closeButton, "click", close);
  listen(recipesTab, "click", () => showPacked(false));
  listen(packedTab, "click", () => showPacked(true));
  listen(panel, "change", render);
  listen(panel, "click", (event) => {
    const button = event.target.closest("[data-turno-craft], [data-use-item]");
    if (!button || button.disabled || pending) return;
    const craft = button.hasAttribute("data-turno-craft");
    const key = craft ? button.dataset.turnoCraft : button.dataset.useItem;
    const label = standard.find((item) => item.key === key)?.label || recipe(key).name;
    const seq = queue(craft ? "craft" : "consume", key);
    if (!seq) return;
    pending = { seq, message: `${craft ? "Fabricaste" : "Usaste"} ${label.toLocaleLowerCase("es")}.` };
    status.textContent = craft ? "Fabricando…" : "Usando objeto…";
    render();
  });
  return { render, close, toggle, get open() { return !panel.hidden; } };
}
