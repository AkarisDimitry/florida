// Partida de «Imperio» a pantalla completa: un <dialog> con el mapa (imperio-vista.js), el marcador, los avisos, el
// minimapa y los paneles de decisiones. La simulación corre en imperio-worker.js; en línea, imperio-red.js lleva las
// órdenes entre navegadores y aquí solo se enchufan.
import { esc } from "../util.js";
import { AGES, BUILDINGS, BT, CARD, CARDS, BASE_CARDS, CARD_ART, CARD_CATEGORY, CARD_CHOICE_SECONDS, CIV, RES_ICON, SPEEDS, TECH, UF, UNITS, unitSprite, buildingSprite, VILLAGER_JOBS, ANIMAL_NAMES, TREE_NAMES, resourceVariant } from "./imperio-datos.js";
import { createView } from "./imperio-vista.js";
import { GROUPS, ORDERS, ECO_PRESETS, ARMY_PRESETS } from "./imperio-ordenes.js";
import { STRATEGIES as STAGED, STRATEGY_STAGES, newStrategy, strategyStage, buildOrderFor, strategyChoices, strategyMix } from "./imperio-estrategia.js";
import { BUDGET_CATEGORIES, BUDGET_PRESETS } from "./imperio-macro.js";

const RES_NAMES = ["Food", "Wood", "Gold", "Stone"];
const POSTURES = [["crecer", "🌱 Grow", "A small army, invest in the economy"], ["defender", "🛡️ Defend", "Keep your army home and build defenses"], ["atacar", "⚔️ Attack", "Send attack waves against the enemy"]];
const FOCUS = [["eco", "🧺 Economy"], ["ataque", "🗡️ Offense"], ["defensa", "🏰 Defense"]];
const CATS = [["inf", "🗡️ Infantry"], ["arch", "🏹 Archers"], ["cav", "🐎 Cavalry"], ["siege", "☄️ Siege"]];
const ECO = [["f", "🍖 Food"], ["w", "🪵 Wood"], ["g", "🪙 Gold"], ["s", "🪨 Stone"]];
const TABS = [["plan", "🧭", "Plan"], ["eco", "🌾", "Economy"], ["army", "⚔️", "Army"], ["city", "🏘️", "City"], ["tech", "📚", "Technology"], ["market", "⚖️", "Market"]];
const STRATEGIES = { grow:["crecer","crecimiento","alimento","eco"], balanced:["defender","equilibrado","equilibrio","eco"], rush:["atacar","guerra","madera","ataque"], defense:["defender","equilibrado","piedra","defensa"], research:["crecer","tecnologia","oro","eco"] };
const EVENT_ICONS = { attack:"⚔️", lost:"🔥", defeat:"💀", casualty:"💀", victory:"🏅", build:"🏗️", train:"🛡️", tech:"📚", age:"👑", card:"🃏", cardTaken:"✨", trade:"⚖️", order:"🎯", macro:"🧭", info:"ℹ️" };
const cardArt = key => { const i = CARD_ART[key]; return `<span class="imp-card-art" style="--card-x:${i%8/7*100}%;--card-y:${Math.floor(i/8)/6*100}%" aria-hidden="true"></span>`; };
const ACTION_COLORS = { avanzar: [1, 0.3, 0.18], mover: [0.25, 0.75, 1], defender: [0.3, 0.95, 0.5], retirada: [1, 0.8, 0.28], explorar: [.45,.9,1] };
const TERRAIN = ["Grassland", "Water", "Forest · wood", "Gold deposit", "Stone quarry", "Berries · food", "Herd · food", "Sand", "Shore","Fish school · food"];
const portrait = (cell) => `<span class="imp-portrait" aria-hidden="true" style="--px:${cell % 16 / 15 * 100}%;--py:${Math.floor(cell / 16) / 9 * 100}%"></span>`;
const TECH_ICONS = {telar:"🧵",hacha:"🪓",sierra:"🪚",sierra2:"🪚",collera:"🌱",arado:"🌾",rotacion:"🌾",carretilla:"🛞",carro:"🛒",oro1:"🪙",oro2:"🪙",piedra1:"⛏️",piedra2:"⛏️",vigia:"🔭",torres2:"🗼",mamposteria:"🧱",arquitectura:"🏛️",anillo:"🏹",balistica:"🎯",linajes:"🐎",ganaderia:"🐄",conscripcion:"📯",unica:"👑",up_unica:"👑",velas:"⛵",blindaje_naval:"🛡️",galera_guerra:"🚢"};
function techIcon(key) {
  if (TECH_ICONS[key]) return TECH_ICONS[key];
  if (/^(forja|up_armas|up_espada|up_campeon)/.test(key)) return "⚔️";
  if (/^(flecha|up_balle|up_arba|up_hostig)/.test(key)) return "🏹";
  if (/^(up_ligera|up_pesada)/.test(key)) return "🐎";
  if (/^(up_pica|up_alab)/.test(key)) return "🔱";
  if (/^(ainf|aarc|acab)/.test(key)) return "🛡️";
  if (key==="up_onagro") return "☄️";
  return "📜";
}
const techTitle = t => `<strong class="imp-tech-title"><span class="imp-tech-icon" aria-hidden="true">${techIcon(t.key)}</span>${esc(t.name)}</strong>`;
const shareSlider=(attribute,value,label,disabled=false)=>`<span class="imp-range-share"><input type="range" min="0" max="100" step="1" ${attribute} value="${value}" aria-label="${esc(label)}" ${disabled?"disabled":""}><output>${value}%</output></span>`;
function stagedPlan(h) {
  const strategy=h.dec.strategy||newStrategy(),active=strategyStage(h.age),selected=strategy[active],modern=h.revision>=6;
  const mix=h.dec.plan?.mix?.land||STAGED[selected.key].mix;
  const composition=Object.entries(selected.share?mix:{}).filter(([,n])=>n>0).map(([line,n])=>{
    const unit=UNITS.find(u=>(u.line||u.key)===line);
    return `<span title="${esc(unit?.name||line)}">${unit?.icon||"⚔️"} ${n}%</span>`;
  }).join("");
  return `<div class="imp-stage-heading"><strong>Game plan</strong><span>${esc(AGES[h.age].short)} Age</span></div>
    <div class="imp-stage-list">${STRATEGY_STAGES.map(stage=>{
      const choice=strategy[stage.key],spec=STAGED[choice.key],isActive=stage.key===active,locked=modern?choice.key==="boom":spec.economyOnly;
      return `<div class="imp-stage${isActive?" is-current":""}">
        <label><span><b>${stage.name}</b><small>${isActive?"Active":stage.age}</small></span>
        <select data-imp-strategy-stage="${stage.key}" aria-label="${stage.name} strategy">${strategyChoices(stage,h.revision).map(key=>`<option value="${key}" ${key===choice.key?"selected":""}>${STAGED[key].icon} ${stage.key!=="opening"&&key==="archers"?"Archers":stage.key!=="opening"&&key==="scouts"?"Light cavalry":STAGED[key].name}</option>`).join("")}</select></label>
        <label class="imp-strategy-share"><small>${modern?"Army spend":"Strategy %"}</small>${modern&&isActive?`<b class="imp-active-share" data-imp-current-share>${choice.share}%</b>`:shareSlider(`data-imp-strategy-share="${stage.key}"`,choice.share,`${stage.name} strategy spending`,locked)}</label>
      </div>`;
    }).join("")}</div>
    <div class="imp-spending"><h3>Spending priority</h3><div class="imp-spend-label"><strong class="is-eco" data-imp-eco-share>🌾 ${100-selected.share}% Economy</strong><strong class="is-army" data-imp-army-share>${STAGED[selected.key].icon} ${selected.share}% ${modern?"Army":"Strategy"}</strong></div>
    ${modern?`<input class="imp-spend-slider" type="range" min="0" max="100" step="1" data-imp-strategy-share="${active}" value="${selected.share}" aria-label="Economy versus army spending" style="--share:${selected.share}%" ${selected.key==="boom"?"disabled":""}>`:`<div class="imp-spend-bar"><span style="width:${100-selected.share}%"></span><span style="width:${selected.share}%"></span></div>`}
    <small>${modern?"Housing and age requirements come first. Auto villagers use their target.":"Essential villagers, housing and age requirements come first."}</small>
    ${composition?`<div class="imp-stage-mix" aria-label="Current army composition">${composition}</div>`:""}</div>`;
}
function compositionEditor(h,stage){
  const current=strategyStage(h.age),choice=(h.dec.strategy||newStrategy())[stage];
  const mix=stage===current?h.dec.plan?.mix?.land||strategyMix(choice,h.revision):strategyMix(choice,h.revision);
  const lines=h.plan.land.lines,disabled=choice.key==="boom";
  const label=line=>line.key==="unica"?UNITS[line.type].name:line.key==="lanza"?"Spears / pikes":line.key==="arco"?"Archers":line.key==="espada"?"Swordsmen":line.key==="ligera"?"Light cavalry":line.key==="pesada"?"Knights":line.key==="hostig"?"Skirmishers":UNITS[line.type].name;
  return `<section class="imp-composition-editor"><div class="imp-order-editor-head"><strong>Choose unit lines</strong><select data-imp-composition-stage aria-label="Composition stage">${STRATEGY_STAGES.map(item=>`<option value="${item.key}" ${item.key===stage?"selected":""}>${item.name}</option>`).join("")}</select></div>
    <div class="imp-composition-picks">${lines.map(line=>`<label class="imp-composition-pick ${mix[line.key]?"is-on":""}"><input type="checkbox" data-imp-strategy-line="${line.key}" data-stage="${stage}" ${mix[line.key]>0?"checked":""} ${disabled?"disabled":""}>${portrait(unitSprite(line.type))}<span><strong>${esc(label(line))}</strong><small>${mix[line.key]?`${mix[line.key]}% · `:""}${esc(AGES[line.age].short)}</small></span></label>`).join("")}</div>
    <div class="imp-seg"><button type="button" class="imp-chip" data-imp="composition-reset" ${disabled?"disabled":""}>Use preset</button><button type="button" class="imp-chip" data-imp="composition-clear" ${disabled?"disabled":""}>Clear selection</button></div>
    <small>${disabled?"Boom is economy only.":"Selected lines share production; upgrades and buildings are managed automatically."}</small></section>`;
}
function forecastPanel(h){
  const forecast=h.plan?.forecast;
  if(!forecast)return "";
  const targets=Object.entries(forecast.targets).filter(([,n])=>n>0);
  return `<section class="imp-forecast"><div class="imp-forecast-heading"><strong>Projected production</strong><b>${forecast.unitsPerMinute.toFixed(1)} units/min</b></div><div class="imp-forecast-income">${forecast.income.map((n,i)=>`<span title="${RES_NAMES[i]} per minute">${RES_ICON[i]} +${Math.round(n)}/m</span>`).join("")}</div>
  ${targets.length?`<div class="imp-forecast-targets">${targets.map(([key,n])=>`<span>${portrait(buildingSprite(BT[key]))}<b>${h.city.buildings[key].total}/${n}</b><small>${esc(BUILDINGS[BT[key]].name)}</small></span>`).join("")}</div>`:""}
  ${h.plan.saving?`<small>Saving for ${esc(TECH[h.plan.saving]?.name||h.plan.saving)}</small>`:""}</section>`;
}
function orderEditor(h,stage) {
  const choices=h.dec.strategy||newStrategy(),choice=choices[stage],rows=buildOrderFor(choice,stage,h.revision);
  return `<section class="imp-order-editor"><div class="imp-order-editor-head"><strong>Build order</strong><select data-imp-build-stage aria-label="Build order stage">${STRATEGY_STAGES.map(item=>`<option value="${item.key}" ${item.key===stage?"selected":""}>${item.name}</option>`).join("")}</select></div>
    <div class="imp-bo-list">${rows.map((row,i)=>{
      const def=BUILDINGS[BT[row.key]];
      return `<div class="imp-bo-row">${portrait(buildingSprite(BT[row.key]))}<span><b>${esc(def.name)}</b><small>${esc(AGES[def.age].short)} · ${costText(h.city.buildCosts[BT[row.key]])}</small></span><div class="imp-bo-controls">
        <button type="button" class="imp-chip" data-imp="bo-edit" data-i="${i}" data-v="up" aria-label="Move ${esc(def.name)} earlier" ${i===0?"disabled":""}>↑</button>
        <button type="button" class="imp-chip" data-imp="bo-edit" data-i="${i}" data-v="down" aria-label="Move ${esc(def.name)} later" ${i===rows.length-1?"disabled":""}>↓</button>
        <button type="button" class="imp-chip" data-imp="bo-edit" data-i="${i}" data-v="minus" aria-label="Reduce ${esc(def.name)} target">−</button><b>${row.n}</b>
        <button type="button" class="imp-chip" data-imp="bo-edit" data-i="${i}" data-v="plus" aria-label="Increase ${esc(def.name)} target" ${row.n>=40?"disabled":""}>+</button>
      </div></div>`;
    }).join("")||"<small>No additional buildings ordered.</small>"}</div>
    <div class="imp-bo-add"><select data-imp-bo-add aria-label="Add building to order"><option value="">Add building…</option>${BUILDINGS.filter(b=>Object.hasOwn(h.city.training,b.key)&&!rows.some(r=>r.key===b.key)).map(b=>`<option value="${b.key}">${b.icon} ${esc(b.name)}</option>`).join("")}</select><button type="button" class="imp-chip" data-imp="bo-reset">Reset</button></div>
    <small>Earlier available targets are built first. Locked ages are skipped until unlocked.</small></section>`;
}
const presets = (kind, values) => `<div class="imp-seg imp-presets">${Object.entries(values).map(([k, name]) => `<button type="button" class="imp-chip" data-imp="${kind}" data-v="${k}">${name}</button>`).join("")}</div>`;
const fmtTime = (ticks) => { const s = Math.floor(ticks / 10); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const costText = (c) => c.map((x, i) => (x ? `${RES_ICON[i]} ${x}` : "")).filter(Boolean).join(" ") || "free";

// Campos numéricos editables directamente. Vacío devuelve el objetivo al mayordomo.
const goalInput = (domain, value, max, label) => `<input class="imp-number" type="number" min="0" max="${max}" step="1" inputmode="numeric" data-imp-goal="${domain}" value="${value ?? ""}" placeholder="Auto" aria-label="${label}">`;
const goalCard = (domain, label, row, limit) => `<label class="imp-goal"><span><strong>${label}</strong><small>${row.live} + ${row.queued} queued · target ${row.goal}</small></span>${goalInput(domain, domain === "vill" ? row.exact : row.target, limit, `Target for ${label.toLowerCase()}`)}</label>`;
const priorities = [["eco", "Economy"], ["build", "Construction"], ["army", "Army"], ["tech", "Research"]];

function productionPanel(domain, row, limit) {
  const sea = domain === "sea";
  const presets = sea ? [["marina", "Mixed"]] : [["mixto", "Mixed"], ["infanteria", "Infantry"], ["arqueros", "Archers"], ["caballeria", "Cavalry"], ["asedio", "Siege"]];
  return `<section class="imp-macro-section is-${domain}">
    <h3>${sea ? "Fleet production" : "Unit production"}<small>${row.exact ? "Exact composition" : "Automatic"}</small></h3>
    ${goalCard(domain, sea ? "Ships" : "Soldiers", row, limit)}
    <div class="imp-seg imp-mix-presets"><button type="button" class="imp-chip${row.exact ? "" : " is-on"}" data-imp="mix-auto" data-domain="${domain}">Auto</button><button type="button" class="imp-chip${row.exact ? " is-on" : ""}" data-imp="mix-enable" data-domain="${domain}">Custom</button>${presets.map(([v, label]) => `<button type="button" class="imp-chip" data-imp="mix-preset" data-domain="${domain}" data-v="${v}">${label}</button>`).join("")}</div>
    <div class="imp-mix-header"><span>${row.exact ? "Your composition · 100%" : "Suggested mix · edit any %"}</span><span>${row.live} units · ${row.queued} queued</span></div>
    <div class="imp-mix-bar">${row.lines.filter(l => l.pct).map(l => `<span class="is-${UNITS[l.type].cat}" style="width:${l.pct}%" title="${esc(UNITS[l.type].name)} ${l.pct}%"></span>`).join("")}</div>
    <div class="imp-plan-grid">${row.lines.map(l => `<div class="imp-plan-unit is-${UNITS[l.type].cat}${l.pct ? " is-active" : ""}">
      ${portrait(unitSprite(l.type))}<div class="imp-plan-name"><strong>${esc(UNITS[l.type].name)}</strong><small>${l.live} + ${l.queued} queued${row.exact ? ` / ${l.quota}` : ""}</small><small class="${l.status === "Ready" ? "imp-available" : "imp-pending"}">${esc(l.status)} · ${costText(l.cost)}</small></div>
      <label class="imp-percent">${shareSlider(`data-imp-mix="${l.key}" data-domain="${domain}"`,l.pct,`Share of ${UNITS[l.type].name}`)}</label></div>`).join("")}</div>
    <p class="imp-note">${row.exact ? "Losses are replaced automatically. Locked lines keep their quota. Editing rebalances the remaining shares." : "Choose a preset or edit the shares. Zero-percent lines are excluded from automated training."}</p>
    </section>`;
}

function buildingControl(b, t, n, cost, h) {
  const target = h.dec.plan?.build?.[b.key], deficit = target != null && n.total < target;
  const status = b.age > h.age ? `${AGES[b.age].short} Age` : n.total > n.done ? `${n.total - n.done} in progress` : deficit && b.wall ? "Perimeter" : deficit ? `Need ${target - n.total}` : n.total > 0 ? "Operational" : "None built";
  const affordable = cost.every((v, i) => h.res[i] >= v);
  const first = h.dec.plan?.firstBuild === b.key;
  return `<article class="imp-build-plan${target != null ? " is-targeted" : ""}"><div class="imp-build-heading">${portrait(buildingSprite(t))}<div class="imp-plan-name"><strong>${esc(b.name)}</strong><small>${n.done} active · ${n.total - n.done} in progress</small><small class="${deficit || b.age > h.age ? "imp-pending" : "imp-available"}">${esc(status)}</small></div><b class="imp-build-total">${n.total}${target != null ? `/${target}` : ""}</b></div>
    <div class="imp-build-actions"><button type="button" class="imp-step" data-imp="build-step" data-v="${b.key}" data-delta="-1" aria-label="Decrease target for ${esc(b.name)}">−</button><input type="number" class="imp-number" inputmode="numeric" min="0" max="4096" step="1" placeholder="Auto" value="${target ?? ""}" data-imp-build-goal="${b.key}" aria-label="Target for ${esc(b.name)}"><button type="button" class="imp-step" data-imp="build-step" data-v="${b.key}" data-delta="1" aria-label="Increase target for ${esc(b.name)}">+</button><button type="button" class="imp-chip imp-reset${target == null ? " is-on" : ""}" data-imp="build-auto" data-v="${b.key}">Auto</button></div>
    ${!b.wall ? `<button type="button" class="imp-chip imp-build-priority${first ? " is-on" : ""}" data-imp="build-priority" data-v="${b.key}" aria-pressed="${first}" ${target > 0 ? "" : "disabled"} title="${target > 0 ? "Prioritize this building" : "Set a target to prioritize"}">${first ? "↑ Priority active" : "↑ Prioritize"}</button>` : ""}
    ${h.revision<6?`<button type="button" class="imp-chip imp-manual-build" data-imp="construir" data-v="${b.key}" ${b.age>h.age||!affordable?"disabled":""}>Place · ${costText(cost)}</button>`:""}</article>`;
}

// Las instantáneas actualizan los datos de los paneles sin sustituir los botones
// que el jugador está a punto de pulsar. Al cambiar de pestaña se crea el panel.
function updatePanel(root, html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  function sync(parent, incoming) {
    const current = [...parent.childNodes], next = [...incoming.childNodes];
    for (let i = 0; i < next.length; i++) {
      const old = current[i], fresh = next[i];
      if (!old) { parent.append(fresh.cloneNode(true)); continue; }
      if (old.nodeType !== fresh.nodeType || old.nodeName !== fresh.nodeName) { old.replaceWith(fresh.cloneNode(true)); continue; }
      if (old.nodeType === Node.TEXT_NODE) { if (old.data !== fresh.data) old.data = fresh.data; continue; }
      if (old.nodeType !== Node.ELEMENT_NODE) continue;
      for (const attr of [...old.attributes]) if (!fresh.hasAttribute(attr.name)) old.removeAttribute(attr.name);
      for (const attr of fresh.attributes) if (old.getAttribute(attr.name) !== attr.value) old.setAttribute(attr.name, attr.value);
      sync(old, fresh);
      if (old.tagName === "INPUT") {
        if (old.value !== fresh.value) old.value = fresh.value;
        if (old.checked !== fresh.checked) old.checked = fresh.checked;
      }
      if (old.tagName === "SELECT" && old.value !== fresh.value) old.value = fresh.value;
    }
    for (const old of current.slice(next.length)) old.remove();
  }
  sync(root, template.content);
}

// opts: { wasm (URL), settings, me, online, net, spectator, onEnd(result), onExit() }
export function playImperio(opts) {
  const dialog = Object.assign(document.createElement("dialog"), { className: "imp-dialog" });
  dialog.setAttribute("aria-label", "Empire match");
  dialog.innerHTML = `
    <canvas class="imp-canvas" aria-label="Battlefield"></canvas>
    <header class="imp-top">
      <div class="imp-res" data-imp-res></div>
      <div class="imp-pop" data-imp-pop></div>
      <button type="button" class="imp-btn imp-age" data-imp-tab="age" aria-label="Age advancement"><span data-imp-age></span><b class="imp-dot" data-imp-dot="age" hidden></b></button>
      <button type="button" class="imp-btn imp-card-tab" data-imp-tab="cards" aria-label="Cards">🃏 <span>Cards</span><b class="imp-dot" data-imp-dot="cards" hidden></b></button>
      <div class="imp-clock" data-imp-clock>0:00</div>
      <div class="imp-speed" data-imp-speed></div>
      <button type="button" class="imp-btn" data-imp="menu" aria-label="Menu">☰</button>
    </header>

    <div class="imp-production" data-imp-production aria-label="Unit production queue" hidden></div>
    <div class="imp-wheel" data-imp-wheel role="menu" aria-label="Map actions" hidden></div>
    <div class="imp-target-hint" data-imp-target-hint hidden><span data-imp-target-text></span><button type="button" class="imp-btn" data-imp="target-cancel">Cancel</button></div>
    <div class="imp-zoom"><button type="button" class="imp-btn" data-imp="zoom-in" aria-label="Zoom in">＋</button><button type="button" class="imp-btn" data-imp="zoom-out" aria-label="Zoom out">－</button><button type="button" class="imp-btn" data-imp="home" aria-label="Go to my base">🏛️</button></div>
    <canvas class="imp-mini" data-imp-mini aria-label="Minimap"></canvas>
    <section class="imp-history" data-imp-history><div class="imp-history-head"><strong>Activity</strong><button type="button" class="imp-btn imp-history-toggle" data-imp="history-toggle" aria-label="Hide activity history" aria-expanded="true">−</button></div><ol class="imp-alerts" data-imp-alerts role="log" aria-live="polite"></ol></section>
    <section class="imp-panel" data-imp-panel>
      <nav class="imp-tabs" role="tablist" aria-label="Empire management">${TABS.map(([k, ic, name]) => `<button type="button" role="tab" class="imp-tab" data-imp-tab="${k}" aria-label="${name}"><span aria-hidden="true">${ic}</span><small>${name}</small><b class="imp-dot" data-imp-dot="${k}" hidden></b></button>`).join("")}</nav>
      <div class="imp-drawer" data-imp-drawer hidden>
      <div class="imp-commandbar" data-imp-commandbar hidden>
        <div class="imp-command-group"><select data-imp-group aria-label="Unit group">${GROUPS.map(([k, label]) => `<option value="${k}">${label}</option>`).join("")}</select><span data-imp-group-count>0</span></div>
        <div class="imp-commands">${ORDERS.map(([k, label], i) => `<button type="button" class="imp-order is-${k}" data-imp="orden" data-v="${k}" title="${label}"><span>${["⚔", "➜", "🛡", "↩", "⟳","⌕"][i]}</span><small>${["Attack", "Move", "Defend", "Retreat", "Auto","Scout"][i]}</small></button>`).join("")}</div>
      </div>
      <div class="imp-body" data-imp-body hidden></div>
      </div>

      <div class="imp-inspect" data-imp-inspect hidden></div>
    </section>
    <div class="imp-overlay" data-imp-overlay hidden></div>
    <div class="imp-cards" data-imp-cards hidden></div>`;
  // Load the local atlas before the first four-second offer can arrive.
  const cardArtwork = new Image();
  cardArtwork.src = new URL("../../img/imperio-cards-v4.webp", import.meta.url).href;
  cardArtwork.decode().catch(() => {});
  document.body.append(dialog);
  dialog.showModal();
  const $ = (sel) => dialog.querySelector(sel);
  const canvas = $(".imp-canvas");
  const mini = $("[data-imp-mini]");
  // la barra de arriba ocupa una o dos filas según el ancho: lo que cuelga debajo (zoom, avisos) se coloca con su altura real
  const topObserver = new ResizeObserver(() => dialog.style.setProperty("--imp-top", `${$(".imp-top").offsetHeight}px`));
  topObserver.observe($(".imp-top"));

  const S = {
    info: null, hud: null, view: null, tab: window.innerWidth >= 900 ? "plan" : null, targetMode: false, speed: opts.settings.speed || 1, paused: false,
    raf: 0, closed: false, lastBody: 0, cardsShown: null, endShown: false, waitSince: 0, menu: false,
    group:"todos",ids:new Set(),inspected:null,tactical:null,build:null,wheel:null,buildOrderStage:null,
  };
  const worker = new Worker(new URL("./imperio-worker.js", import.meta.url), { type: "module" });
  const send = (cmd) => worker.postMessage({ t: "cmd", cmd });

  worker.onmessage = (e) => {
    const m = e.data;
    if (m.t === "ready") start(m);
    else if (m.t === "snap") { S.view?.snapshot(m); S.speedNow = m.speed; S.pausedNow = m.paused; if (m.hud) { S.hud = m.hud; onHud(m.hud); } }
    else if (m.t === "send") opts.net?.send(m.turn, m.cmds, m.h);
    else if (m.t === "ask") opts.net?.ask(m.cmd);
    else if (m.t === "fill") opts.net?.fill?.(m.p, m.from, m.to).catch(() => {});
    else if (m.t === "desync") pushAlert({ kind: "attack", text: "Synchronization mismatch. The match may differ between clients." });
    else if (m.t === "error") fail(m.message);
  };
  worker.onerror = (e) => fail(e.message || "Simulation error");
  if (opts.net) opts.net.onMessage((m) => {
    if (m.ask && opts.net.isHost) worker.postMessage({ t: "cmd", cmd: m.ask });
    else if (Number.isInteger(m.turn)) worker.postMessage({ t: "turn", p: m.p, turn: m.turn, cmds: m.cmds, h: m.h });
  });
  worker.postMessage({
    t: "init", wasm: opts.wasm, settings: opts.settings, me: opts.me, online: Boolean(opts.online), speed: S.speed,
    modernStart: opts.modernStart, spectator: Boolean(opts.spectator), history: opts.net?.history ?? null, historyUntil: opts.net?.historyUntil ?? -1,
  });

  function fail(message) {
    const o = $("[data-imp-overlay]");
    o.hidden = false;
    o.innerHTML = `<div class="imp-box"><h2>Unable to continue</h2><p>${esc(message)}</p><button type="button" class="btn primary" data-imp="exit">Exit</button></div>`;
  }

  function start(info) {
    S.info = info;
    try {
      S.view = createView(canvas, mini, { ...info, me: opts.me }, {
        onTap: mapTap,
        onCommand: (x, y) => {
          if (S.targetMode) setTarget(x, y);
          else if (S.hud?.modern && groupCount()) {
            const target = S.view.pick(x, y);
            const enemy = target?.owner != null && S.info.players[target.owner]?.team !== S.info.players[opts.me]?.team;
            order(enemy ? "avanzar" : "mover"); setTarget(x, y);
          }
        },
        onMiniTap: (x, y) => { if (S.targetMode && !S.build) { setTarget(x, y); return true; } return false; },
      });
    } catch (error) { fail(error.message); return; }
    const P = info.players[opts.me];
    if (P) S.view.centerOn(P.startX, P.startY, 27);
    renderSpeed();
    const loop = (now) => { if (S.closed) return; S.view.frame(now); updateCardTimer(now); S.raf = requestAnimationFrame(loop); };
    S.raf = requestAnimationFrame(loop);
  }

  // ---------- marcador ----------
  let hudAt = 0;
  function onHud(h) {
    for (const a of h.alerts) pushAlert(a);
    $("[data-imp-dot=cards]").hidden = !h.offers;
    const cardIdentity = h.revision >= 4 ? String(h.offerId) : h.offers?.join();
    if (!h.over && h.offers && S.cardsShown !== cardIdentity) showCards(h.offers);
    if (!h.offers && S.cardsShown != null) hideCards();
    if (h.offers && h.cardRemaining != null) { S.cardRemaining = h.cardRemaining; S.cardClockAt = performance.now(); S.cardStalled = Boolean(h.waiting?.length); }
    if (!S.tabsReady) { S.tabsReady = true; showTab(S.tab); }
    if (h.over && !S.endShown) showEnd(h);
    waiting(h);
    const now = performance.now();
    if (!S.pausedNow && now - hudAt < 200) return;
    hudAt = now;
    $("[data-imp-res]").innerHTML = h.res.map((r, i) => `<span title="${RES_NAMES[i]}"><i aria-hidden="true">${RES_ICON[i]}</i>${r}</span>`).join("");
    const full = h.pop >= h.cap;
    $("[data-imp-pop]").innerHTML = `<span class="${full ? "is-full" : ""}" title="Population">👥 ${h.pop}/${h.cap}</span>`;
    const ageQ = h.queue.find((q) => q.kind === "age");
    $("[data-imp-age]").innerHTML=`${portrait(128+h.age)}<span class="imp-age-copy"><strong>${esc(AGES[h.age].short)}<span class="imp-age-long"> Age</span></strong>${ageQ?`<progress max="${ageQ.total}" value="${ageQ.total-ageQ.left}"></progress>`:""}</span>`;
    $("[data-imp-clock]").textContent=fmtTime(h.tick);
    const queue=$("[data-imp-production]"),production=h.production||[];
    queue.hidden=!production.length;
    dialog.classList.toggle("has-production",Boolean(production.length));
    queue.innerHTML=production.map(row=>`<div class="imp-queue-tile" style="--progress:${Math.min(1,row.progress)*100}%" title="${esc(UNITS[row.type].name)} · ${row.count} in queue" aria-label="${esc(UNITS[row.type].name)}, ${row.count} in queue, ${Math.round(row.progress*100)}%"><div class="imp-queue-art">${portrait(unitSprite(row.type))}</div><b>${row.count}</b></div>`).join("");
    $("[data-imp-dot=age]").hidden = !(h.ready?.ok && !h.wantAge && h.age < 3);
    $("[data-imp-commandbar]").hidden = !h.modern || S.tab !== "army";
    $("[data-imp-tab=city]").hidden = !h.modern;
    renderCommands();
    renderInspection();
    if (S.tab && (S.pausedNow || now - S.lastBody > 700)) renderBody();
    if (S.view) S.view.setMarkers([
      ...(h.dec.target ? [{ x: h.dec.target.x, y: h.dec.target.y, color: [1, 0.25, 0.2] }] : []),
      ...(h.city?.orders || []).map(o => ({ x: o.x, y: o.y, color: ACTION_COLORS[o.action] })),
    ]);
  }

  function pushAlert(a) {
    if (!a?.text) return;
    const el = document.createElement("li");
    el.className = `imp-alert is-${a.kind}`;
    const icon = document.createElement("span"); icon.className="imp-event-icon"; icon.textContent = a.icon || EVENT_ICONS[a.kind] || "•";
    const message = document.createElement("span"); message.className="imp-event-message"; message.textContent=a.text;
    const time = document.createElement("time"); time.textContent=fmtTime(a.tick ?? S.hud?.tick ?? 0);
    el.append(icon,message,time);
    if (a.x != null) { el.tabIndex=0; el.title="Locate on map"; const locate=()=>S.view?.centerOn(a.x,a.y); el.addEventListener("click",locate); el.addEventListener("keydown",e=>{if(e.key==="Enter")locate();}); }
    const list = $("[data-imp-alerts]");
    const atTop = list.scrollTop < 5;
    list.prepend(el);
    while (list.children.length > 80) list.lastChild.remove();
    if (atTop) list.scrollTop=0;
  }

  function renderSpeed() {
    const box = $("[data-imp-speed]");
    box.innerHTML = opts.online ? "" : `<select class="imp-btn imp-speed-select" data-imp-speed-select aria-label="Speed">${SPEEDS.map(v=>`<option value="${v}" ${v===S.speed?"selected":""}>×${v}</option>`).join("")}</select><button type="button" class="imp-btn${S.paused ? " is-on" : ""}" data-imp="pause" aria-label="Pause">${S.paused ? "▶" : "⏸"}</button>`;
    if (opts.online) box.textContent = `×${S.speed}`;
  }

  function groupCount() {
    if (S.group === "seleccion") return S.ids.size;
    return Object.entries(S.hud?.counts || {}).reduce((sum, [t, n]) => sum + (Number(t) !== 0 && (S.group === "todos" && !(UNITS[t].flags & UF.NAVAL) || UNITS[t].cat === S.group) ? n : 0), 0);
  }
  function renderCommands() {
    if (!S.hud?.modern) return;
    for (const id of S.ids) if (!S.view?.entity("unit", id) || S.view.entity("unit", id).owner !== opts.me) S.ids.delete(id);
    $("[data-imp-group]").value = S.group;
    $("[data-imp-group] option[value=naval]").hidden = !S.hud.expanded || !S.hud.naval;
    $("[data-imp-group-count]").textContent = groupCount();
    for (const b of dialog.querySelectorAll("[data-imp=orden]")) {
      b.hidden = b.dataset.v === "explorar" && !S.hud.expanded;
      b.disabled = !groupCount() || S.hud.kind !== "human" || S.hud.defeated;
      b.classList.toggle("is-on", S.tactical?.action === b.dataset.v);
    }
    S.view?.setSelection(S.group === "seleccion" || S.group === "todos" && !S.tactical ? null : S.group, S.group === "seleccion" ? S.ids : [], S.inspected?.kind === "building" ? S.inspected.id : null);
  }
  function renderInspection() {
    const box = $("[data-imp-inspect]");
    const item = S.inspected;
    if (!item || S.targetMode || !S.hud?.modern) { box.hidden = true; return; }
    const e = item.kind === "terrain" ? item : S.view.entity(item.kind, item.id);
    if (!e) { S.inspected = null; box.hidden = true; return; }
    box.hidden = false;
    const tile = Math.floor(e.y)*S.info.W+Math.floor(e.x), variant = e.kind === "terrain" && (e.type===2||e.type===6) ? (e.variant??resourceVariant(S.info.seed||1,tile,e.type===2?9:8)) : null;
    const name = e.kind === "terrain" ? variant === null ? TERRAIN[e.type] : e.type === 2 ? `${TREE_NAMES[variant]} · wood` : `${ANIMAL_NAMES[variant]} · food` : e.kind === "unit" ? UNITS[e.type].name : BUILDINGS[e.type].name;
    const stamp = `${e.kind}:${e.id ?? (e.kind==="terrain"?tile:e.type)}:${e.type}:${Math.round((e.hp ?? 1) * 100)}:${Math.floor((e.progress ?? 1) * 100)}:${e.job ?? ""}`;
    if (box.dataset.stamp === stamp) return;
    box.dataset.stamp = stamp;
    box.innerHTML = `${e.kind === "terrain" ? (variant===null?"":portrait((e.type===2?117:109)+variant)) : portrait(e.kind === "unit" ? e.type===0&&e.job!=null?96+e.job:unitSprite(e.type) : buildingSprite(e.type))}<div><strong>${esc(name)}</strong>${e.kind === "terrain" ? (e.elevation!=null?`<small>Elevation ${e.elevation}</small>`:"") : `<small>${esc(S.info.players[e.owner]?.name ?? "")} · HP ${Math.round(e.hp * 100)}%${e.job != null ? ` · ${VILLAGER_JOBS[e.job]?.icon ?? ""} ${VILLAGER_JOBS[e.job]?.name ?? ""}` : ""}${e.kind === "building" && e.progress < 1 ? ` · Construction ${Math.floor(e.progress * 100)}%` : ""}</small>`}</div><button type="button" class="imp-btn" data-imp="inspect-close" aria-label="Close information">×</button>`;
  }
  function showTab(k) {
    S.tab = k;
    $("[data-imp-drawer]").hidden = !k;
    $("[data-imp-commandbar]").hidden = k !== "army" || !S.hud?.modern;
    $("[data-imp-panel]").classList.toggle("is-open",Boolean(k));
    dialog.querySelectorAll("[data-imp-tab]").forEach(b => b.classList.toggle("is-on", b.dataset.impTab === k));
    renderBody();
  }
  function beginTarget(text) {
    closeWheel();
    S.returnTab = S.tab; S.targetMode = true;
    $("[data-imp-target-text]").textContent = text;
    $("[data-imp-target-hint]").hidden = false;
    canvas.classList.add("is-targeting");
    showTab(null); renderInspection(); renderCommands();
  }
  function cancelTarget(restore = true) {
    const back = S.targetMode && restore ? S.returnTab : null; S.returnTab = null;
    S.targetMode = false; S.tactical = null; S.build = null;
    $("[data-imp-target-hint]").hidden = true;
    canvas.classList.remove("is-targeting");
    S.view?.setPlacement(null);
    if (back) showTab(back);
    renderCommands(); renderInspection();
  }
  function order(action) {
    if (!S.hud?.modern || !groupCount() || S.hud.kind !== "human") return;
    const cmd = { t: "orden", group: S.group, action, ...(S.group === "seleccion" ? { ids: [...S.ids] } : {}) };
    cancelTarget();
    if (action === "auto" || action === "retirada") { send(cmd); return; }
    S.tactical = cmd;
    beginTarget(`${ORDERS.find(([k]) => k === action)[1]} · choose destination`);
  }
  const wheelBox=$("[data-imp-wheel]");
  function closeWheel(){
    S.wheel=null;wheelBox.hidden=true;wheelBox.innerHTML="";
  }
  function wheelButton(action,label,icon,index,total,disabled=false,building=null) {
    const angle=-Math.PI/2+2*Math.PI*index/total,radius=77;
    return `<button type="button" role="menuitem" class="imp-wheel-action" style="--x:${Math.cos(angle)*radius}px;--y:${Math.sin(angle)*radius}px" data-imp="wheel-action" data-v="${action}" ${disabled?"disabled":""} title="${esc(label)}">${building!=null?portrait(buildingSprite(building)):`<span>${icon}</span>`}<small>${esc(label)}</small></button>`;
  }
  function renderWheel() {
    if(!S.wheel||!S.hud)return;
    const h=S.hud,screen=S.wheel.screen,position=canvas.getBoundingClientRect(),bounds=dialog.getBoundingClientRect(),radius=110;
    wheelBox.style.left=`${Math.max(radius,Math.min(bounds.width-radius,position.left-bounds.left+screen[0]))}px`;
    wheelBox.style.top=`${Math.max(radius+24,Math.min(bounds.height-radius,position.top-bounds.top+screen[1]))}px`;
    wheelBox.hidden=false;
    if(S.wheel.mode==="build"){
      const available=BUILDINGS.filter(def=>h.city&&Object.hasOwn(h.city.training,def.key)&&def.age<=h.age);
      const page=S.wheel.page||0,items=available.slice(page*6,page*6+6),more=available.length>6;
      const total=items.length+(more?1:0);
      wheelBox.innerHTML=items.map((def,i)=>wheelButton(`build:${def.key}`,def.name,def.icon,i,total,!h.city.buildCosts[BT[def.key]].every((n,k)=>h.res[k]>=n),BT[def.key])).join("")+
        (more?wheelButton("next","More","➜",items.length,total):"")+`<button type="button" class="imp-wheel-center" data-imp="wheel-action" data-v="back" aria-label="Back">‹</button>`;
      return;
    }
    const actions=[["mover","Move","➜"],["avanzar","Attack","⚔️"],["defender","Defend","🛡️"],["build","Build","🏗️"],["explorar","Scout","🔭"],["inspect","Inspect","ℹ️"]];
    wheelBox.innerHTML=actions.map(([key,name,icon],i)=>wheelButton(key,name,icon,i,actions.length,key!=="build"&&key!=="inspect"&&!groupCount()||key==="build"&&!h.city)).join("")+
      `<button type="button" class="imp-wheel-center" data-imp="wheel-action" data-v="close" aria-label="Cancel">×</button>`;
  }
  function mapTap(x,y,shift,screen) {
    if(S.targetMode){setTarget(x,y);return;}
    if(!S.hud?.modern)return;
    S.inspected=S.view.pick(x,y);
    if(S.inspected?.kind==="unit"&&S.inspected.owner===opts.me&&S.inspected.type!==0){
      if(!shift)S.ids.clear();
      if(shift&&S.ids.has(S.inspected.id))S.ids.delete(S.inspected.id);
      else S.ids.add(S.inspected.id);
      S.group="seleccion";
      if(S.hud.revision<6||shift)showTab("army");
    }else if(S.inspected?.kind==="building"&&S.inspected.owner===opts.me&&S.hud.revision<6)showTab("city");
    renderCommands();renderInspection();
    if(S.hud.revision>=6&&!shift&&screen&&S.hud.kind==="human"){
      S.wheel={x,y,screen,mode:"actions",page:0};renderWheel();
    }
  }
  canvas.addEventListener("pointerdown",closeWheel);

  // ---------- paneles de decisiones ----------
  function renderBody() {
    const h = S.hud;
    const body = $("[data-imp-body]");
    S.lastBody = performance.now();
    if (!h || !S.tab) { body.hidden = true; return; }
    body.hidden = false;
    // no se redibuja mientras se arrastra un deslizador
    if (body.dataset.tab === S.tab && performance.now() < (S.bodyPointerUntil || 0)) return;
    if (body.dataset.tab === S.tab && body.contains(document.activeElement) && document.activeElement.matches("input[type=range], input[type=number], select")) return;
    const sameTab = body.dataset.tab === S.tab;
    const scroll = sameTab ? body.scrollTop : 0;
    body.dataset.tab = S.tab;
    const d = h.dec;
    const scan = h.scan || {};
    const relevo = h.kind !== "human" ? `<p class="imp-note">AI is controlling your empire${h.relevo ? " (after disconnecting)" : ""}. <button type="button" class="btn small" data-imp="retomar">Resume control</button></p>` : "";
    let html = relevo;
    if (S.tab === "plan") {
      if(h.revision>=5)html+=stagedPlan(h);
      if(h.revision>=7&&h.plan){
        html+=`<button type="button" class="imp-chip imp-advanced-toggle" data-imp="composition-toggle" aria-expanded="${Boolean(S.compositionStage)}">${S.compositionStage?"Hide":"Edit"} army composition</button>`;
        if(S.compositionStage)html+=compositionEditor(h,S.compositionStage);
        html+=forecastPanel(h);
        html+=`<div class="imp-smart-controls"><label class="imp-check"><input type="checkbox" data-imp-autoworkers ${!d.plan?.workers?"checked":""}>Smart worker allocation</label>
          <label class="imp-check"><input type="checkbox" data-imp-explore ${d.explore!==false?"checked":""}>Automatic exploration</label>
          <label class="imp-scout-control"><span>Independent scouts <small>${h.plan.scouting} active</small></span><span><input type="range" min="1" max="6" step="1" data-imp-scout-count value="${d.scoutCount??1}" aria-label="Number of scouts" ${d.explore===false?"disabled":""}><output>${d.scoutCount??1}</output></span></label></div>`;
      }
      if(h.revision>=6&&h.plan){
        html+=`<div class="imp-villager-plan"><label class="imp-check"><input type="checkbox" data-imp-autovillagers ${d.plan?.autoVillagers!==false?"checked":""}> Train villagers automatically</label>${goalCard("vill","Villagers",h.plan.villagers,h.plan.limit)}</div>
        <button type="button" class="imp-chip imp-advanced-toggle" data-imp="build-order-toggle" aria-expanded="${Boolean(S.buildOrderStage)}">${S.buildOrderStage?"Hide":"Edit"} build order</button>`;
        if(S.buildOrderStage&&h.city)html+=orderEditor(h,S.buildOrderStage);
      }
      if (h.revision >= 5) html += `<button type="button" class="imp-chip imp-advanced-toggle" data-imp="advanced-plan" aria-expanded="${Boolean(S.advancedPlan)}">${S.advancedPlan?"Hide":"Show"} advanced controls</button>`;
      if (h.revision < 5 || S.advancedPlan) {
      if (h.plan) {
        const {villagers, land, sea, limit} = h.plan;
        const totalGoals = villagers.goal + (land.target ?? 0) + (sea?.target ?? 0);
        html += `<h3>Empire objectives <small>${h.pop} + ${h.queuedPop} / ${limit}</small></h3><div class="imp-goals">${goalCard("vill", "Villagers", villagers, limit)}${goalCard("land", "Soldiers", land, limit)}${sea ? goalCard("sea", "Ships", sea, limit) : ""}</div>${totalGoals > limit ? `<p class="imp-warning">Your targets total ${totalGoals}, above the ${limit} population limit.</p>` : ""}`;
      }
      if (h.revision < 5) html += `<h3>Quick strategy</h3><div class="imp-strategies">${[["grow","🌱","Boom"],["balanced","⚖️","Balanced"],["rush","⚔️","Rush"],["defense","🛡️","Fortify"],["research","📚","Research"]].map(([v,ic,name])=>`<button class="imp-chip" data-imp="strategy" data-v="${v}"><span>${ic}</span>${name}</button>`).join("")}</div>`;
      if (h.expanded) {
        const budget=d.budget || BUDGET_PRESETS.equilibrado, totalBudget=Object.values(budget).reduce((a,b)=>a+b,0)||1;
        const activePreset=d.budget?Object.entries(BUDGET_PRESETS).find(([,preset])=>BUDGET_CATEGORIES.every(([k])=>preset[k]===budget[k]))?.[0]:"auto";
        if (h.revision < 5) html += `<h3>Spending priority</h3><div class="imp-seg">${priorities.map(([v,label])=>`<button type="button" class="imp-chip${(d.plan?.priority||"eco")===v?" is-on":""}" data-imp="macro-priority" data-v="${v}">${label}</button>`).join("")}</div>
          <h3>Investment <small>${d.budget?"Custom":"Automatic"}</small></h3><div class="imp-seg">${[["auto","Auto"],["equilibrado","Balanced"],["crecimiento","Growth"],["guerra","War"],["tecnologia","Research"]].map(([v,label])=>`<button type="button" class="imp-chip${v===activePreset?" is-on":""}" data-imp="budget-preset" data-v="${v}">${label}</button>`).join("")}</div>
          <div class="imp-budget-bar">${BUDGET_CATEGORIES.map(([k,name])=>`<span class="is-${k}" style="width:${budget[k]/totalBudget*100}%" title="${name}"></span>`).join("")}</div>
          ${BUDGET_CATEGORIES.map(([k,name])=>`<label class="imp-slider imp-budget-slider is-${k}"><span>${name}<small>${Math.round(budget[k]/totalBudget*100)}%${h.investment ? ` · ${h.investment.spent[k]} spent`:""}</small></span><input type="range" min="0" max="100" step="5" value="${budget[k]}" data-imp-budget="${k}"></label>`).join("")}
          `;
        html += `<h3>Automation</h3><div class="imp-automation">${[["autoage","Advance ages",d.autoAge],...(h.revision<7?[["explore","Scout",d.explore!==false]]:[]),["autocards","Auto-pick cards",d.autoCards],["research","Research upgrades",d.plan?.research!==false],...(h.naval?[["navy","Fishing and fleet",d.navy!==false]]:[])].map(([k,name,on])=>`<label class="imp-check"><input type="checkbox" data-imp-${k} ${on?"checked":""}>${name}</label>`).join("")}</div>
          <h3>Fortification</h3><div class="imp-seg">${[["off","Off"],["madera","Palisade"],["piedra","Stone"]].map(([v,name])=>`<button type="button" class="imp-chip${(d.fortify||"off")===v?" is-on":""}" data-imp="fortificar" data-v="${v}">${name}</button>`).join("")}</div>`;
      }
      }
    } else if (S.tab === "eco") {
      const workers = scan.gather || [0,0,0,0], total = ECO.reduce((a,[k])=>a+d.eco[k],0)||1;
      if (h.plan) html += `<h3>Population</h3><div class="imp-goals">${goalCard("vill","Villagers",h.plan.villagers,h.plan.limit)}</div>`;
      html += `${h.revision>=7?`<label class="imp-check"><input type="checkbox" data-imp-autoworkers ${!d.plan?.workers?"checked":""}>Smart worker allocation</label>`:""}<h3>Worker allocation <small>${scan.idle??0} idle</small></h3>${presets("eco-preset",{equilibrio:"Balanced",alimento:"Food",madera:"Wood",oro:"Gold",piedra:"Stone"})}
        <div class="imp-worker-jobs">${ECO.map(([k,name],i)=>`<label class="imp-worker-job is-${k}"><strong>${name}</strong><small>${workers[i]} assigned · ${h.res[i]} in stock</small>${h.plan ? `<span class="imp-worker-value">${shareSlider(`data-imp-worker-share="${k}"`,Math.round(h.revision>=7&&!d.plan?.workers&&h.plan?.forecast?h.plan.forecast.allocation[i]:d.eco[k]*100/total),`Workers for ${RES_NAMES[i].toLowerCase()}`)}</span>` : `<input type="range" min="0" max="100" step="1" value="${d.eco[k]}" data-imp-eco="${k}">`}</label>`).join("")}</div>
        <p class="imp-note">Food sources · ${(scan.foodSub || [0,0,0]).map((n,i)=>`${["Berries","Hunting","Farms"][i]} ${n}`).join(" · ")}</p>`;
      if(h.plan) html += `<h3>Minimum reserves <small>Automatic spending</small></h3><div class="imp-reserves">${RES_NAMES.map((name,i)=>`<label><span>${RES_ICON[i]} ${name}</span><input class="imp-number" type="number" min="0" max="1000000" step="50" inputmode="numeric" value="${d.plan?.reserves?.[i]||0}" data-imp-reserve="${i}" aria-label="Reserve ${name.toLowerCase()}"></label>`).join("")}</div>`;
      else html += `<label class="imp-slider"><span>Villager target</span><input type="range" min="10" max="200" step="5" value="${d.vill}" data-imp-vill></label>`;
    } else if (S.tab === "city" && h.city) {
      const selected = S.inspected?.kind === "building" && S.view?.entity("building", S.inspected.id);
      const owned = selected?.owner === opts.me;
      const affordable = (cost) => cost.every((n, i) => h.res[i] >= n);
      html += `<h3>City management</h3><div class="imp-seg">${[["auto", "Automatic"], ["manual", "Manual placement"]].map(([v, label]) => `<button class="imp-chip${(d.city || "auto") === v ? " is-on" : ""}" data-imp="ciudad" data-v="${v}">${label}</button>`).join("")}</div>
        <p class="imp-note">Select a building and tap free land near your town. Villagers handle construction.</p>`;
      if (owned) {
        const bld = BUILDINGS[selected.type];
        const queue = h.queue.find(q => q.b === selected.id);
        const training = h.city.training[bld.key] || [];
        const upgrades = (h.techList || []).filter(t => t.bld === bld.key && (t.status === "ok" || t.status === "busy"));
        html += `<h3>${esc(bld.name)} <small>${selected.progress < 1 ? `Under construction ${Math.floor(selected.progress * 100)}%` : "Operational"}</small></h3>
          ${queue ? `<p class="imp-note">${esc(queue.name)} · ${queue.more} waiting</p><progress max="${queue.total}" value="${queue.total - queue.left}"></progress>` : ""}
          ${training.length ? `<div class="imp-catalog">${training.map(({t, cost}) => `<button class="imp-item is-train" data-imp="entrenar" data-v="${t}" ${selected.progress < 1 || !affordable(cost) || h.pop + h.queuedPop >= h.cap || (queue?.more ?? 0) >= 5 || queue?.kind === "age" ? "disabled" : ""}>${portrait(unitSprite(t))}<strong>${esc(UNITS[t].name)}</strong><small>${costText(cost)}</small><em>Train +1</em></button>`).join("")}</div>` : ""}
          ${upgrades.length ? `<h4>Building upgrades</h4><ul class="imp-techs">${upgrades.map(t => `<li><button class="imp-tech is-${t.status}" data-imp="tech" data-v="${t.key}" ${t.status === "busy" ? "disabled" : ""}>${techTitle(t)}<small>${esc(t.desc)} · ${costText(t.cost)}</small></button></li>`).join("")}</ul>` : ""}`;
      }
      if(h.revision>=6){
        html+=`<h3>Build manually <small>${(d.city||"auto")==="auto"?"Strategy builds automatically":"Manual mode"}</small></h3><div class="imp-city-catalog">${BUILDINGS.map((def,t)=>{
          if(!Object.hasOwn(h.city.training,def.key))return "";
          const n=h.city.buildings[def.key],cost=h.city.buildCosts[t],locked=def.age>h.age;
          return `<button type="button" class="imp-city-card" data-imp="construir" data-v="${def.key}" ${locked||!affordable(cost)?"disabled":""}>${portrait(buildingSprite(t))}<strong>${esc(def.name)}</strong><small>${costText(cost)}</small><span>${locked?esc(AGES[def.age].short)+" Age":`${n.total} built${h.revision>=7&&h.plan?.forecast?.targets[def.key]?` / ${h.plan.forecast.targets[def.key]} auto`:""} · ${def.size} hex${def.size===1?"":"es"}`}</span></button>`;
        }).join("")}</div><button type="button" class="imp-chip imp-advanced-toggle" data-imp="city-target-toggle" aria-expanded="${Boolean(S.cityTargets)}">${S.cityTargets?"Hide":"Edit"} automatic targets</button>`;
      }
      if (h.plan&&(h.revision<6||S.cityTargets)) {
        html += `<h3>Building targets <small>${d.plan?.firstBuild ? `Priority: ${esc(BUILDINGS.find(b => b.key === d.plan.firstBuild)?.name ?? "")}` : "Active + under construction"}</small></h3><p class="imp-note">Set how many buildings to maintain. 0 stops new automated construction. Auto leaves the decision to the AI. Targets also work in manual mode. Configure walls in Plan.</p><div class="imp-goals">${goalCard("vill", "Villagers", h.plan.villagers, h.plan.limit)}</div><div class="imp-building-grid">${BUILDINGS.map((b,t) => Object.hasOwn(h.city.training, b.key) ? buildingControl(b,t,h.city.buildings[b.key],h.city.buildCosts[t],h) : "").join("")}</div>`;
      } else if(h.revision<6)html += `<h3>Build</h3><div class="imp-catalog">${BUILDINGS.map((b, t) => {
        if (!Object.hasOwn(h.city.training,b.key)) return "";
        const n = h.city.buildings[b.key], cost = h.city.buildCosts[t];
        return `<button type="button" class="imp-item is-build" data-imp="construir" data-v="${b.key}" ${b.age > h.age || !affordable(cost) ? "disabled" : ""}>${portrait(buildingSprite(t))}<strong>${esc(b.name)} <small>×${n.total}</small></strong><small>${costText(cost)}</small><em>${b.age > h.age ? esc(AGES[b.age].short) : n.done < n.total ? `${n.total - n.done} in progress` : "Place"}</em></button>`;
      }).join("")}</div>`;
    } else if (S.tab === "army") {
      const total = CATS.reduce((a, [k]) => a + d.army[k], 0) || 1;
      const cat = scan.cat || {};
      html += `<h3>Stance</h3><div class="imp-seg">${POSTURES.map(([k, name, tip]) => `<button type="button" class="imp-chip${d.posture === k ? " is-on" : ""}" data-imp="postura" data-v="${k}" title="${tip}">${name}</button>`).join("")}</div>
        ${h.plan ? productionPanel("land", h.plan.land, h.plan.limit) : ""}
        <h3>Army <small>${scan.mil ?? 0} soldiers</small></h3>
        ${h.modern && !h.plan?.land.exact ? presets("army-preset", {equilibrado:"Mixed", infanteria:"Infantry", distancia:"Archers", movilidad:"Cavalry", asedio:"Siege"}) : ""}
        ${h.modern ? `<div class="imp-troop-list">${Object.entries(h.counts).filter(([t]) => Number(t) !== 0).map(([t,n]) => `<button class="imp-troop" data-imp="group" data-v="${UNITS[t].cat}" title="${esc(UNITS[t].name)}">${portrait(unitSprite(Number(t)))}<small>×${n}</small></button>`).join("")}</div>` : ""}
        ${h.expanded && h.naval ? `<h3>Fleet and settlement <small>${scan.fleet??0} ships</small></h3><div class="imp-seg"><button class="imp-chip" data-imp="expedicion" data-v="ataque" ${h.expedition?"disabled":""}>Land troops</button><button class="imp-chip" data-imp="expedicion" data-v="colonizar" ${h.expedition?"disabled":""}>Settle coast</button>${h.expedition&&h.expedition.phase!=="regresando"?"<button class='imp-chip' data-imp='expedicion-cancelar'>Cancel</button>":""}</div><p class="imp-note">${h.expedition?`Expedition ${{preparando:"Preparing",embarcando:"Boarding",navegando:"Sailing",desembarcando:"Landing",regresando:"Returning"}[h.expedition.phase] || "Underway"} · ${h.expedition.count} passengers.`:"Choose a coastal destination. The transport gathers your group and lands on arrival."}</p>` : ""}
        ${h.plan?.sea ? productionPanel("sea", h.plan.sea, h.plan.limit) : ""}
        ${!h.plan?.land.exact ? CATS.map(([k, name]) => `<label class="imp-slider"><span>${name}<small>${cat[k] ?? 0} now · ${Math.round(d.army[k] * 100 / total)} %</small></span>
          <input type="range" min="0" max="100" step="5" value="${d.army[k]}" data-imp-army="${k}"></label>`).join("") : ""}
        <h3>Attack target</h3>
        <p class="imp-note">${d.target ? `Attacking toward (${d.target.x}, ${d.target.y}).` : "No target set; the army chooses the nearest enemy."} Attack stance launches waves.</p>
        <div class="imp-row"><button type="button" class="btn small primary" data-imp="target">🎯 Pick on map</button>${d.target ? `<button type="button" class="btn small" data-imp="target-clear">Clear</button>` : ""}</div>
        <p class="imp-note">${Object.entries(h.counts).filter(([t]) => Number(t) !== 0).map(([t, n]) => `${UNITS[t].icon} ${esc(UNITS[t].name)} ${n}`).join(" · ") || "No soldiers"}</p>`;
    } else if (S.tab === "age") {
      const next = AGES[h.age + 1];
      const ageQ = h.queue.find((q) => q.kind === "age");
      html += `<h3>${esc(AGES[h.age].name)}</h3>`;
      if (!next) html += `<p class="imp-note">You have reached the final age.</p>`;
      else if (ageQ) html += `<p>Advancing to ${esc(next.name)}: ${Math.ceil(ageQ.left)}s remaining.</p><progress max="${ageQ.total}" value="${ageQ.total - ageQ.left}"></progress>`;
      else {
        html += `<p>Next: <strong>${esc(next.name)}</strong> · ${costText(next.cost)} · ${next.time} s</p>
        <p class="imp-note">${h.ready.ok ? "Requirements met." : esc(h.ready.why || "")}${h.wantAge ? d.city === "manual" ? " Saving resources. Build the required buildings in City." : " Saving resources and building missing prerequisites." : ""}</p>
          <button type="button" class="btn ${h.wantAge ? "" : "primary"}" data-imp="era">${h.wantAge ? "Cancel advancement" : "Advance age"}</button>`;
      }
      html += `<label class="imp-check"><input type="checkbox" data-imp-autoage ${d.autoAge ? "checked" : ""}> Advance automatically when enough villagers are available</label>
        <p class="imp-note">${h.ageTimes.map((t, i) => `${esc(AGES[i + 1].short)} at ${fmtTime(t)}`).join(" · ")}</p>`;
    } else if (S.tab === "tech") {
      html += `<h3>Research focus</h3><div class="imp-seg">${FOCUS.map(([k, name]) => `<button type="button" class="imp-chip${d.focus === k ? " is-on" : ""}" data-imp="foco" data-v="${k}">${name}</button>`).join("")}</div>
        <p class="imp-note">Research follows your focus. Select any technology to prioritize it.</p>${h.plan ? `<label class="imp-check"><input type="checkbox" data-imp-research ${d.plan?.research !== false ? "checked" : ""}> Research automatically</label>` : ""}`;
      const list = h.techList || [];
      const groups = [["busy", "In progress"], ["ok", "Available"], ["locked", "Locked"], ["done", "Completed"]];
      for (const [st, title] of groups) {
        const items = list.filter((t) => t.status === st);
        if (!items.length) continue;
        html += `<h4>${title}</h4><ul class="imp-techs">${items.map((t) => `<li><button type="button" class="imp-tech is-${st}${h.techWish === t.key ? " is-wish" : ""}" data-imp="tech" data-v="${t.key}" ${st === "ok" || st === "locked" ? "" : "disabled"}>
          ${techTitle(t)}<small>${esc(t.desc)}</small><small>${costText(t.cost)} · ${esc(BUILDINGS.find((b) => b.key === t.bld)?.name ?? "")}${st === "locked" ? ` · ${esc(AGES[t.age].short)}` : ""}</small></button></li>`).join("")}</ul>`;
      }
    } else if (S.tab === "market") {
      const has = h.techList && S.info;
      const prices = h.market;
      html += `<h3>Market</h3><p class="imp-note">Requires a market. Each trade exchanges 100 resources and changes the price.</p>
        <div class="imp-market">${[0, 1, 3].map((r) => `<div><span>${RES_ICON[r]} ${RES_NAMES[r]}</span>
          <button type="button" class="btn small" data-imp="comprar" data-v="${r}">Buy · ${RES_ICON[2]} ${prices[r]}</button>
          <button type="button" class="btn small" data-imp="vender" data-v="${r}">Sell · ${RES_ICON[2]} ${Math.max(10, Math.round(prices[r] * 0.7))}</button></div>`).join("")}</div>`;
      void has;
    } else if (S.tab === "cards") {
      html += `<h3>Card collection <small>${h.cardsTaken.length} acquired</small></h3><p class="imp-note">Every 4 game minutes and whenever you enter a new age, choose one of three cards. ${h.revision>=4?"You have 4 real seconds to decide.":""} Next offer in ${fmtTime(h.nextCard)}.</p>
        ${h.offers && h.revision<4?`<button class="btn primary" data-imp="cards-open">Choose card</button>`:""}
        <button class="imp-chip" data-imp="cards-catalog">${S.cardCatalog?"Show acquired":"Browse all cards"}</button>
        <div class="imp-card-collection">${(S.cardCatalog?CARDS.slice(0,h.revision>=4?56:BASE_CARDS).map(c=>c.key):h.cardsTaken.slice().reverse()).map(key=>{const c=CARD[key];return `<article class="imp-card-preview is-${CARD_CATEGORY(c)}">${cardArt(key)}<strong>${esc(c.name)}</strong><small>${esc(c.desc)}</small></article>`;}).join("")||"<p>No cards acquired yet.</p>"}</div>`;
    }
    if (S.bodyHTML !== html) {
      if (sameTab) updatePanel(body, html);
      else body.innerHTML = html;
      S.bodyHTML = html;
      body.scrollTop = scroll;
    }
  }

  function showCards(keys) {
    const h = S.hud, timed = h?.revision >= 4;
    S.cardsShown = timed ? String(h.offerId) : keys.join(); S.cardChosen = false;
    const box = $("[data-imp-cards]");
    box.hidden = false;
    box.innerHTML = `<div class="imp-cards-box"><header class="imp-card-heading"><h2>Choose a card</h2>${timed ? `<span data-imp-card-seconds>${CARD_CHOICE_SECONDS.toFixed(1)}s</span>` : ""}</header>${timed ? `<div class="imp-card-timer" role="progressbar" aria-label="Time to choose" aria-valuemin="0" aria-valuemax="100"><i data-imp-card-progress></i></div><p class="imp-card-instruction" data-imp-card-instruction>Choose with 1, 2 or 3 · Random pick when time runs out</p>` : ""}<div class="imp-card-row">${keys.map((key,i)=>{
      const c=CARD[key], category=CARD_CATEGORY(c), civ=c.civ ? CIV[c.civ] : null;
      return `<button type="button" class="imp-card is-${category}" style="--deal:${i}" data-imp="card" data-v="${key}"><span class="imp-card-key">${i+1}</span><span class="imp-card-title">${esc(c.name)}</span>${cardArt(key)}<span class="imp-card-kind">${c.icon} ${civ?esc(civ.name):category} · ${esc(AGES[c.age].short)}</span><span class="imp-card-effect">${esc(c.desc)}</span></button>`;
    }).join("")}</div>${timed ? "" : `<button type="button" class="btn small" data-imp="cards-later">Later</button>`}</div>`;
    S.cardRemaining=h?.cardRemaining ?? CARD_CHOICE_SECONDS; S.cardClockAt=performance.now(); updateCardTimer(S.cardClockAt);
  }
  function cardSeconds(now) { return Math.max(0,(S.cardRemaining??0)-(S.cardStalled?0:(now-(S.cardClockAt??now))/1000)); }
  function updateCardTimer(now) {
    const bar=$("[data-imp-card-progress]"); if (!bar || $("[data-imp-cards]").hidden) return;
    const left=cardSeconds(now), ratio=Math.min(1,left/CARD_CHOICE_SECONDS);
    bar.style.transform=`scaleX(${ratio})`;
    const percent=String(Math.round(ratio*100)); if(bar.parentElement.getAttribute("aria-valuenow")!==percent)bar.parentElement.setAttribute("aria-valuenow",percent);
    const seconds=$("[data-imp-card-seconds]"), label=`${left.toFixed(1)}s`; if(seconds.textContent!==label)seconds.textContent=label;
    const disabled=!left || S.cardChosen;
    for (const b of dialog.querySelectorAll('[data-imp="card"]')) if(b.disabled!==disabled)b.disabled=disabled;
    const instruction=$("[data-imp-card-instruction]"), msg=S.cardChosen?"Choice sent…":!left?"Random selection…":"Choose with 1, 2 or 3 · Random pick when time runs out";
    if(instruction.textContent!==msg)instruction.textContent=msg;
  }
  function chooseCard(key) {
    if (S.cardChosen || !S.hud?.offers?.includes(key) || S.hud.revision>=4 && cardSeconds(performance.now())<=0) return;
    S.cardChosen=true;
    send({t:"carta",key,offer:S.hud.offerId});
    if(S.hud.revision<4)$("[data-imp-cards]").hidden=true;
    else { dialog.querySelector(`[data-imp="card"][data-v="${key}"]`)?.classList.add("is-picked"); updateCardTimer(performance.now()); }
  }
  function hideCards() { S.cardsShown=null; S.cardChosen=false; $("[data-imp-cards]").hidden=true; }

  function waiting(h) {
    const o = $("[data-imp-overlay]");
    if (S.endShown || S.menu) return;
    if (h.waiting?.length) {
      if (!S.waitSince) S.waitSince = performance.now();
      const secs = Math.round((performance.now() - S.waitSince) / 1000);
      if (secs < 2) return;
      // si alguno va ya por delante, sus turnos perdidos por el canal se sacan de la base de datos
      if (secs >= 3 && opts.net?.fill && S.filled !== h.stallTurn) {
        S.filled = h.stallTurn;
        for (const p of h.waiting) {
          const ahead = opts.net.latest?.get(p);
          if (ahead != null && ahead > h.stallTurn + 1) opts.net.fill(p, h.stallTurn, ahead - 2).catch(() => {});
        }
      }
      const names = h.waiting.map((p) => S.info.players[p]?.name ?? `Player ${p + 1}`).join(", ");
      o.hidden = false;
      o.innerHTML = `<div class="imp-box"><h2>Waiting for ${esc(names)}…</h2><p class="imp-note">The match advances together on all clients. ${secs} s.</p>
        ${opts.net?.isHost && secs >= 10 ? h.waiting.map((p) => `<button type="button" class="btn" data-imp="relevo" data-v="${p}">Let AI control ${esc(S.info.players[p]?.name ?? "")}</button>`).join("") : ""}</div>`;
    } else if (S.waitSince) {
      S.waitSince = 0;
      o.hidden = true;
    }
  }

  function showEnd(h) {
    hideCards();
    S.endShown = true;
    const P = S.info.players[opts.me];
    const win = h.over.team != null && P && h.over.team === P.team;
    const o = $("[data-imp-overlay]");
    o.hidden = false;
    const rows = h.players.map((q) => { const info = S.info.players[q.id]; return `<tr><td><i class="imp-swatch" style="background:${info.color}"></i>${esc(info.name)}</td><td>${esc(CIV[info.civ]?.name ?? "")}</td><td>${esc(AGES[q.age].short)}</td><td>${q.score}</td><td>${q.defeated ? "Defeated" : ""}</td></tr>`; }).join("");
    o.innerHTML = `<div class="imp-box"><h2>${opts.spectator ? "Match complete" : win ? "🏆 Victory!" : "Defeat"}</h2>
      <p class="imp-note">${h.over.reason === "tiempo" ? "Time is up. Highest score wins." : "Conquest victory."} Duration ${fmtTime(h.over.tick)}.</p>
      <table class="imp-score"><thead><tr><th>Player</th><th>Civilization</th><th>Age</th><th>Score</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <div class="imp-row"><button type="button" class="btn" data-imp="watch">Watch</button><button type="button" class="btn primary" data-imp="exit">Exit</button></div></div>`;
    opts.onEnd?.({ win, over: h.over, players: h.players });
  }

  function showMenu() {
    closeWheel();
    S.menu = true;
    const o = $("[data-imp-overlay]");
    o.hidden = false;
    o.innerHTML = `<div class="imp-box"><h2>Match</h2><p class="imp-note">Map seed · ${S.info?.seed ?? opts.settings.seed}</p>
      ${opts.online ? "" : `<p class="imp-note">Solo simulation is paused while this menu is open.</p>`}
      <div class="imp-col">
        <button type="button" class="btn" data-imp="menu-close">Resume</button>
        <button type="button" class="btn" data-imp="help">How to play</button>
        ${S.hud?.defeated || S.hud?.over ? "" : `<button type="button" class="btn danger" data-imp="resign">Resign</button>`}
        <button type="button" class="btn" data-imp="exit">Exit${opts.online ? " (AI takes over)" : ""}</button>
      </div></div>`;
    if (!opts.online) worker.postMessage({ t: "pause", v: true });
  }
  function closeMenu() {
    S.menu = false;
    $("[data-imp-overlay]").hidden = true;
    if (!opts.online) worker.postMessage({ t: "pause", v: S.paused });
  }

  function setTarget(x, y) {
    if (!S.targetMode) return;
    const tactical = S.tactical, build = S.build;
    if (build) { send({ t: "construir", key: build, x, y }); return; }
    cancelTarget();
    if (tactical) { send({ ...tactical, x, y }); return; }
    send({ t: "objetivo", x: Math.round(x), y: Math.round(y) });
    send({ t: "postura", v: "atacar" });
    pushAlert({ kind: "info", text: "🎯 Attack target set" });
  }

  function editOrder(action,index,key){
    const h=S.hud,stage=S.buildOrderStage||strategyStage(h.age),choice=(h.dec.strategy||newStrategy())[stage];
    const rows=buildOrderFor(choice,stage,h.revision),building=action==="add"?key:rows[index]?.key;
    if(building)send({t:"strategy_build_order",stage,op:action,key:building});
    bumpBody();
  }

  // ---------- clics ----------
  $("[data-imp-body]").addEventListener("pointerdown", () => { S.bodyPointerUntil = performance.now() + 350; });
  dialog.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-imp-tab]");
    if (tab) { closeWheel();
      if (S.targetMode) cancelTarget(false);
      const k = tab.dataset.impTab;
      showTab(S.tab === k ? null : k);
      if (k === "cards" && S.hud?.offers && S.hud.revision < 4) showCards(S.hud.offers);
      return;
    }
    const b = e.target.closest("[data-imp]");
    if (!b) return;
    const v = b.dataset.v;
    switch (b.dataset.imp) {
      case "speed": S.speed = Number(v); S.paused = false; worker.postMessage({ t: "speed", v: S.speed }); worker.postMessage({ t: "pause", v: false }); renderSpeed(); break;
      case "pause": S.paused = !S.paused; worker.postMessage({ t: "pause", v: S.paused }); renderSpeed(); break;
      case "menu": showMenu(); break;
      case "menu-close": closeMenu(); break;
      case "help": $("[data-imp-overlay]").innerHTML = `<div class="imp-box imp-help">${HELP}<button type="button" class="btn primary" data-imp="menu-close">Got it</button></div>`; break;
      case "resign": send({ t: "rendirse" }); closeMenu(); break;
      case "exit": close(); break;
      case "watch": $("[data-imp-overlay]").hidden = true; break;
      case "zoom-in": S.view?.zoomBy(1.3); break;
      case "zoom-out": S.view?.zoomBy(1 / 1.3); break;
      case "home": { const P = S.info?.players[opts.me]; if (P) S.view?.centerOn(P.startX, P.startY); break; }
      case "orden": order(v); break;
      case "history-toggle": {
        const history=$("[data-imp-history]"),collapsed=history.classList.toggle("is-collapsed");
        b.setAttribute("aria-expanded",String(!collapsed));b.setAttribute("aria-label",collapsed?"Show activity history":"Hide activity history");b.textContent=collapsed?"+":"−";break;
      }
      case "composition-toggle":S.compositionStage=S.compositionStage?null:strategyStage(S.hud.age);S.bodyPointerUntil=0;S.bodyHTML=null;renderBody();break;
      case "composition-reset":case "composition-clear":send({t:"strategy_line",stage:S.compositionStage||strategyStage(S.hud.age),...(b.dataset.imp==="composition-reset"?{reset:true}:{clear:true})});bumpBody();break;
      case "build-order-toggle":S.buildOrderStage=S.buildOrderStage?null:strategyStage(S.hud.age);S.bodyPointerUntil=0;S.bodyHTML=null;renderBody();break;
      case "city-target-toggle":S.cityTargets=!S.cityTargets;S.bodyPointerUntil=0;S.bodyHTML=null;renderBody();break;
      case "bo-edit":editOrder(v,Number(b.dataset.i));break;
      case "bo-reset":send({t:"strategy_build_order",stage:S.buildOrderStage||strategyStage(S.hud.age),reset:true});bumpBody();break;
      case "wheel-action": {
        const wheel=S.wheel;if(!wheel)break;
        if(v==="close"){closeWheel();break;}
        if(v==="build"||v==="back"){wheel.mode=v==="build"?"build":"actions";wheel.page=0;renderWheel();break;}
        if(v==="next"){const n=BUILDINGS.filter(def=>Object.hasOwn(S.hud.city.training,def.key)&&def.age<=S.hud.age).length;wheel.page=(wheel.page+1)%Math.max(1,Math.ceil(n/6));renderWheel();break;}
        closeWheel();
        if(v.startsWith("build:"))send({t:"construir",key:v.slice(6),x:wheel.x,y:wheel.y});
        else if(v==="inspect"){if(S.inspected?.kind==="building"&&S.inspected.owner===opts.me)showTab("city");else if(S.inspected?.kind==="unit"&&S.inspected.owner===opts.me)showTab("army");renderInspection();}
        else send({t:"orden",group:S.group,action:v,x:wheel.x,y:wheel.y,...(S.group==="seleccion"?{ids:[...S.ids]}:{})});
        break;
      }
      case "advanced-plan": S.advancedPlan=!S.advancedPlan; S.bodyPointerUntil=0; S.bodyHTML=null; renderBody(); break;
      case "strategy": { const [posture,budget,eco,focus]=STRATEGIES[v]; send({t:"postura",v:posture}); send({t:"presupuesto",...BUDGET_PRESETS[budget]}); send({t:"eco",...ECO_PRESETS[eco]}); send({t:"foco",v:focus}); send({t:"era_auto",v:true}); if(v==="defense")send({t:"fortificar",v:"piedra"}); pushAlert({kind:"macro",text:`Strategy: ${b.textContent.trim()}`}); bumpBody(); break; }
      case "mix-auto": send({t:"macro_mix",domain:b.dataset.domain,auto:true}); bumpBody(); break;
      case "mix-enable": send({t:"macro_mix",domain:b.dataset.domain,enable:true}); bumpBody(); break;
      case "mix-preset": send({t:"macro_mix",domain:b.dataset.domain,preset:v}); bumpBody(); break;
      case "build-step": send({t:"macro_build",key:v,delta:Number(b.dataset.delta)}); bumpBody(); break;
      case "build-auto": send({t:"macro_build",key:v,n:null}); bumpBody(); break;
      case "build-priority": send({t:"macro_build_priority",key:v}); bumpBody(); break;
      case "macro-priority": send({t:"macro_priority",v}); bumpBody(); break;
      case "budget-preset": send(v === "auto" ? {t:"presupuesto",auto:true} : {t:"presupuesto",...BUDGET_PRESETS[v]}); bumpBody(); break;
      case "fortificar": send({t:"fortificar",v}); bumpBody(); break;
      case "expedicion-cancelar": send({t:"expedicion_cancelar"}); bumpBody(); break;
      case "expedicion": {
        cancelTarget();
        S.tactical={t:"expedicion",group:S.group,ids:[...S.ids],colonize:v==="colonizar"};
        beginTarget(v==="colonizar"?"Settle · choose a new island or coast":"Land · choose the enemy coast");
        break;
      }
      case "group": S.group = v; renderCommands(); break;
      case "inspect-close": S.inspected = null; S.ids.clear(); if (S.group === "seleccion") S.group = "todos"; renderCommands(); renderInspection(); break;
      case "eco-preset": send({ t: "eco", ...ECO_PRESETS[v] }); bumpBody(); break;
      case "army-preset": send({ t: "ejercito", ...ARMY_PRESETS[v] }); bumpBody(); break;
      case "ciudad": send({ t: "ciudad", v }); bumpBody(); break;
      case "construir": {
        const def = BUILDINGS.find(b => b.key === v);
        if (!def) break;
        cancelTarget(); S.build = v;
        beginTarget(`Build ${def.name.toLowerCase()} · tap free land · cancel when finished`);
        S.view?.setPlacement(BUILDINGS.indexOf(def));
        break;
      }
      case "entrenar": if (S.inspected?.kind === "building") { send({ t: "entrenar", b: S.inspected.id, type: Number(v) }); bumpBody(); } break;
      case "postura": send({ t: "postura", v }); bumpBody(); break;
      case "foco": send({ t: "foco", v }); bumpBody(); break;
      case "era": send({ t: "era" }); bumpBody(); break;
      case "tech": send({ t: "investigar", key: v }); pushAlert({ kind: "info", text: "📜 Research queued as priority" }); bumpBody(); break;
      case "comprar": case "vender": send({ t: "mercado", op: b.dataset.imp, r: Number(v) }); bumpBody(); break;
      case "target": cancelTarget(); beginTarget("Attack objective · tap the map or minimap"); break;
      case "target-cancel": cancelTarget(); break;
      case "target-clear": send({ t: "objetivo", x: null }); bumpBody(); break;
      case "card": chooseCard(v); break; // cardsShown se queda: no vuelve a salir hasta otra oferta
      case "cards-later": $("[data-imp-cards]").hidden = true; break;
      case "cards-open": if (S.hud?.offers && S.hud.revision<4) showCards(S.hud.offers); break;
      case "cards-catalog": S.cardCatalog=!S.cardCatalog; S.bodyPointerUntil=0; renderBody(); break;
      case "relevo": worker.postMessage({ t: "cmd", cmd: { t: "relevo", p: Number(v) } }); break;
      case "retomar": send({ t: "retomar" }); break;
      default: break;
    }
  });
  const bumpBody = () => { S.lastBody = 0; S.bodyPointerUntil = 0; S.bodyHTML = null; };
  dialog.addEventListener("input",e=>{
    const el=e.target;if(el.type!=="range")return;
    const output=el.parentElement.querySelector("output");if(output)output.value=el.hasAttribute("data-imp-scout-count")?el.value:`${el.value}%`;
    if(el.classList.contains("imp-spend-slider")){
      const n=Number(el.value);
      el.style.setProperty("--share",n+"%");
      const eco=$("[data-imp-eco-share]"),army=$("[data-imp-army-share]"),current=$("[data-imp-current-share]");
      if(eco)eco.textContent=`🌾 ${100-n}% Economy`;if(army)army.textContent=`⚔️ ${n}% Army`;if(current)current.textContent=n+"%";
    }
  });
  dialog.addEventListener("change", (e) => {
    const el = e.target;
    const d = S.hud?.dec;
    if (!d) return;
    if (el.hasAttribute("data-imp-speed-select")) { S.speed=Number(el.value); S.paused=false; worker.postMessage({t:"speed",v:S.speed}); worker.postMessage({t:"pause",v:false}); renderSpeed(); }
    else if (el.hasAttribute("data-imp-group")) { S.group = el.value; cancelTarget(); renderCommands(); }
    else if(el.hasAttribute("data-imp-autovillagers"))send({t:"auto_villagers",v:el.checked});
    else if(el.hasAttribute("data-imp-autoworkers"))send({t:"auto_workers",v:el.checked});
    else if(el.hasAttribute("data-imp-scout-count"))send({t:"explore_count",n:Number(el.value)});
    else if(el.hasAttribute("data-imp-composition-stage")){S.compositionStage=el.value;S.bodyPointerUntil=0;S.bodyHTML=null;renderBody();return;}
    else if(el.dataset.impStrategyLine)send({t:"strategy_line",stage:el.dataset.stage,line:el.dataset.impStrategyLine,v:el.checked});
    else if(el.hasAttribute("data-imp-build-stage")){S.buildOrderStage=el.value;el.blur();S.bodyHTML=null;S.bodyPointerUntil=0;renderBody();return;}
    else if(el.hasAttribute("data-imp-bo-add")){if(el.value)editOrder("add",0,el.value);}
    else if (el.dataset.impStrategyStage) send({t:"strategy",stage:el.dataset.impStrategyStage,key:el.value});
    else if (el.dataset.impStrategyShare) send({t:"strategy_share",stage:el.dataset.impStrategyShare,n:Number(el.value)});
    else if (el.dataset.impGoal) send({t:"macro_goal",domain:el.dataset.impGoal,n:el.value === "" ? null : Number(el.value)});
    else if (el.dataset.impWorkerShare) send({t:"macro_workers",key:el.dataset.impWorkerShare,n:Number(el.value)});
    else if (el.dataset.impMix) send({t:"macro_mix",domain:el.dataset.domain,line:el.dataset.impMix,n:Number(el.value)});
    else if (el.dataset.impBuildGoal) send({t:"macro_build",key:el.dataset.impBuildGoal,n:el.value === "" ? null : Number(el.value)});
    else if (el.hasAttribute("data-imp-reserve")) send({t:"macro_reserve",r:Number(el.dataset.impReserve),n:Number(el.value)});
    else if (el.hasAttribute("data-imp-research")) send({t:"macro_research",v:el.checked});
    else if (el.dataset.impBudget) send({t:"presupuesto",...(d.budget||BUDGET_PRESETS.equilibrado),[el.dataset.impBudget]:Number(el.value)});
    else if (el.hasAttribute("data-imp-explore")) send({t:"exploracion",v:el.checked});
    else if (el.hasAttribute("data-imp-navy")) send({t:"flota",v:el.checked});
    else if (el.hasAttribute("data-imp-autocards")) send({t:"cartas_auto",v:el.checked});
    else if (el.dataset.impEco) {
      const eco = { ...d.eco, [el.dataset.impEco]: Number(el.value) };
      send({ t: "eco", ...eco });
    } else if (el.dataset.impArmy) {
      const army = { ...d.army, [el.dataset.impArmy]: Number(el.value) };
      send({ t: "ejercito", ...army });
    } else if (el.hasAttribute("data-imp-vill")) send({ t: "vill", n: Number(el.value) });
    else if (el.hasAttribute("data-imp-autoage")) send({ t: "era_auto", v: el.checked });
    el.blur();
    bumpBody();
  });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); if (!$("[data-imp-cards]").hidden && S.hud?.revision>=4) return; if(S.wheel)closeWheel();else if (S.targetMode) cancelTarget(); else if (S.menu) closeMenu(); else showMenu(); });
  function handleKeydown(e) {
    if (S.closed || !dialog.open) return;
    if (!$("[data-imp-cards]").hidden && /^[123]$/.test(e.key) && !e.repeat) { e.preventDefault(); const key=S.hud?.offers?.[Number(e.key)-1]; if(key)chooseCard(key); return; }
    if (e.key === "Enter" && e.target instanceof Element && e.target.matches("input[type=number]")) { e.preventDefault(); e.target.blur(); return; }
    if (!S.hud?.modern || S.menu || S.endShown || !$("[data-imp-cards]").hidden || e.target instanceof Element && e.target.closest("input,textarea,select") || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if ("12345".includes(key) && key.length === 1) {
      S.group = ["inf", "arch", "cav", "siege", "todos"][Number(key) - 1];
      cancelTarget(); showTab("army"); renderCommands();
    } else if (["t", "m", "g", "r"].includes(key)) order({ t:"avanzar", m:"mover", g:"defender", r:"retirada" }[key]);
    else return;
    e.preventDefault();
  }
  document.addEventListener("keydown",handleKeydown);

  function close() {
    if (S.closed) return;
    S.closed = true;
    cancelAnimationFrame(S.raf);
    topObserver.disconnect();
    document.removeEventListener("keydown",handleKeydown);

    worker.postMessage({ t: "stop" });
    worker.terminate();
    S.view?.destroy();
    opts.net?.close?.();
    dialog.close();
    dialog.remove();
    opts.onExit?.();
  }
  return { close, dialog };
}

export const HELP = `<h2>How to play</h2>
  <p>Command your empire from the right-hand controls. The AI handles routine work while you decide the strategy.</p>
  <ul><li><strong>Plan</strong> · choose three strategy stages, slide spending between economy and army, edit the build order, choose unit lines, view projected production, and set automatic villager and scout targets.</li>
  <li><strong>Economy</strong> · assign workers by percentage, set resource reserves and villager goals. Symbols over villagers indicate their current jobs.</li>
  <li><strong>Army</strong> · select groups, order an attack, move, defend, scout or retreat; Auto returns control to the AI. Set each unit's production share.</li>
  <li><strong>City</strong> · choose a large building card to place it manually, or edit automatic construction targets. Buildings occupy one to four complete hexes.</li>
  <li><strong>Technology and Market</strong> · prioritize research, advance ages and trade resources.</li>
  <li><strong>Cards</strong> · choose one of three every four game minutes and on entering a new age. Keys 1–3 choose a card. After four real seconds a random card is selected.</li></ul>
  <p>Drag to pan, pinch or scroll to zoom, and tap the minimap to jump. Tap the battlefield for the action wheel. Right-click issues a move or attack order. Elevated terrain can improve attack damage. Keys 1–5 select groups; T attacks, M moves, G defends and R retreats. Shift-click soldiers to select several. In solo mode, speed goes up to ×32.</p>
  <p>Victory comes by destroying enemy buildings and villagers, or by the highest score when a time limit expires.</p>`;
