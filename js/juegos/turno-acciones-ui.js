import { FIELD, doorState, nearbyContainer, nearbyDoor, nearbyVehicle } from "./turno-acciones.js";

function button(key) {
  const rule = FIELD[key];
  return `<button type="button" data-field-action="${key}" title="${rule.hint}" ${rule.key ? `aria-keyshortcuts="${rule.key}"` : ""}>
    <span aria-hidden="true">${rule.glyph}</span><b>${rule.label}</b><small></small>
  </button>`;
}

const quantity = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function actionsHtml() {
  return `<section class="turno-actions-panel" data-turno-actions-panel aria-label="Acciones de supervivencia" hidden>
    <header><h2>Acciones</h2><button type="button" data-turno-actions-close>Cerrar acciones</button></header>
    <div class="turno-actions-content">
      <div class="turno-action-grid" aria-label="Acciones personales">
        ${["bandage", "eat", "drink", "rest", "sprint", "shove", "light", "battery", "horn"].map(button).join("")}
      </div>
      <section data-turno-near-actions hidden>
        <h3>Al alcance</h3>
        <div class="turno-action-grid">${["door", "brace", "search", "repair"].map(button).join("")}</div>
      </section>
      <p data-turno-field-result role="status"></p>
    </div>
  </section>`;
}

export function connectActions(dialog, scene, { signal, queue, state, beforeOpen }) {
  const select = (name) => dialog.querySelector(`[data-turno-${name}]`);
  const panel = select("actions-panel");
  const opener = select("actions");
  const closeButton = select("actions-close");
  const nearby = select("near-actions");
  const result = select("field-result");
  const buttons = new Map([...panel.querySelectorAll("[data-field-action]")].map((el) => [el.dataset.fieldAction, el]));
  let lastAction = 0;

  function update(key, enabled, subtitle = "", label = FIELD[key].label, visible = true) {
    const el = buttons.get(key);
    el.hidden = !visible;
    el.disabled = !enabled;
    if (el.children[1].textContent !== label) el.children[1].textContent = label;
    if (el.children[2].textContent !== subtitle) el.children[2].textContent = subtitle;
  }

  function render() {
    if (panel.hidden) return;
    const { player: p, map, frame, camera } = state();
    const h = nearbyDoor(map, camera);
    const door = h && doorState(map, h.id);
    const container = nearbyContainer(frame.loot, camera);
    const car = nearbyVehicle(frame.vehicles, camera);
    const trunk = car && !p.vehicle && !car.driver;
    nearby.hidden = !h && !container && !trunk;
    const live = p.hp > 0;
    update("bandage", live && p.bandages > 0 && (p.bleed > 0 || p.hp < 99), quantity(p.bandages, "vendaje", "vendajes"));
    update("eat", live && p.rations > 0 && (p.hunger < 99 || p.stamina < 99), quantity(p.rations, "ración", "raciones"));
    update("drink", live && p.bottles > 0 && p.water < 99, quantity(p.bottles, "botella", "botellas"));
    update("rest", live && !p.vehicle, `${p.stamina}% aguante`, p.resting ? "Levantarse" : "Descansar", !p.vehicle);
    update("sprint", live && !p.vehicle, "Mantén Mayús", p.sprinting ? "Dejar de esprintar" : "Esprintar", !p.vehicle);
    update("shove", live && p.stamina >= 14, "H · 14 de aguante", undefined, !p.vehicle);
    update("light", live && (p.lamp || p.lightCharge > 0), `L · ${p.lightCharge}% batería`, p.lamp ? "Apagar linterna" : "Encender linterna");
    update("battery", live && p.components.charge > 0 && p.lightCharge < 99, quantity(p.components.charge, "celda", "celdas"));
    update("horn", live && Boolean(car?.hp && car.fuel), "H · Atrae infectados", undefined, Boolean(p.vehicle));
    update("door", live && door?.hp > 0, door ? `${Math.ceil(door.hp)} de resistencia` : "",
      door?.hp <= 0 ? "Puerta rota" : door?.closed ? "Abrir puerta" : "Cerrar puerta", Boolean(h));
    update("brace", live && p.parts >= 2 && (!door?.reinforced || !door.hp), "2 materiales", undefined, Boolean(h));
    update("search", live && Boolean(container || (trunk && !car.searched)), container ? "Contenedor" : car?.searched ? "Maletero vacío" : "Maletero",
      undefined, Boolean(container || trunk));
    update("repair", live && p.parts >= 4 && car?.hp < 100, car ? `4 materiales · ${car.hp}% de chasis` : "", undefined, Boolean(trunk));
    if (p.actionAck > lastAction) {
      lastAction = p.actionAck;
      result.textContent = p.actionResult || "Acción completada";
    }
  }

  function close() {
    panel.hidden = true;
    opener.setAttribute("aria-expanded", "false");
    scene.focus({ preventScroll: true });
  }

  function toggle() {
    if (dialog.classList.contains("turno-ended")) return;
    if (!panel.hidden) { close(); return; }
    beforeOpen();
    lastAction = state().player.actionAck;
    result.textContent = "";
    panel.hidden = false;
    opener.setAttribute("aria-expanded", "true");
    if (document.pointerLockElement === scene) document.exitPointerLock();
    closeButton.focus({ preventScroll: true });
    render();
  }

  opener.addEventListener("click", toggle, { signal });
  closeButton.addEventListener("click", close, { signal });
  panel.addEventListener("click", (event) => {
    const action = event.target.closest("[data-field-action]");
    if (action) queue("field", action.dataset.fieldAction);
  }, { signal });
  return { render, toggle, close, get open() { return !panel.hidden; } };
}
