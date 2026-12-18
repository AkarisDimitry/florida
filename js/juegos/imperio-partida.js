// Partida de «Imperio» a pantalla completa: un <dialog> con el mapa (imperio-vista.js), el marcador, los avisos, el
// minimapa y los paneles de decisiones. La simulación corre en imperio-worker.js; en línea, imperio-red.js lleva las
// órdenes entre navegadores y aquí solo se enchufan.
import { esc } from "../util.js";
import { AGES, BUILDINGS, CARD, CIV, RES_ICON, UNITS } from "./imperio-datos.js";
import { createView } from "./imperio-vista.js";

const RES_NAMES = ["Comida", "Madera", "Oro", "Piedra"];
const POSTURES = [["crecer", "🌱 Crecer", "Pocos soldados, todo a la economía"], ["defender", "🛡️ Defender", "Ejército en casa y torres"], ["atacar", "⚔️ Atacar", "Oleadas contra el enemigo"]];
const FOCUS = [["eco", "🧺 Economía"], ["ataque", "🗡️ Ataque"], ["defensa", "🏰 Defensa"]];
const CATS = [["inf", "🗡️ Infantería"], ["arch", "🏹 Arqueros"], ["cav", "🐎 Caballería"], ["siege", "☄️ Asedio"]];
const ECO = [["f", "🍖 Comida"], ["w", "🪵 Madera"], ["g", "🪙 Oro"], ["s", "🪨 Piedra"]];
const TABS = [["eco", "🧑‍🌾", "Economía"], ["army", "⚔️", "Ejército"], ["age", "🏰", "Era"], ["tech", "📜", "Investigar"], ["market", "⚖️", "Mercado"], ["cards", "🃏", "Cartas"]];
const fmtTime = (ticks) => { const s = Math.floor(ticks / 10); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const costText = (c) => c.map((x, i) => (x ? `${RES_ICON[i]} ${x}` : "")).filter(Boolean).join(" ") || "gratis";

// opts: { wasm (URL), settings, me, online, net, spectator, onEnd(result), onExit() }
export function playImperio(opts) {
  const dialog = Object.assign(document.createElement("dialog"), { className: "imp-dialog" });
  dialog.setAttribute("aria-label", "Partida de Imperio");
  dialog.innerHTML = `
    <canvas class="imp-canvas" aria-label="Mapa de la partida"></canvas>
    <header class="imp-top">
      <div class="imp-res" data-imp-res></div>
      <div class="imp-pop" data-imp-pop></div>
      <div class="imp-age" data-imp-age></div>
      <div class="imp-clock" data-imp-clock>0:00</div>
      <div class="imp-speed" data-imp-speed></div>
      <button type="button" class="imp-btn" data-imp="menu" aria-label="Menú">☰</button>
    </header>
    <ol class="imp-alerts" data-imp-alerts aria-live="polite"></ol>
    <div class="imp-target-hint" data-imp-target-hint hidden>Toca el mapa o el minimapa para marcar el objetivo · <button type="button" class="imp-btn" data-imp="target-cancel">Cancelar</button></div>
    <div class="imp-zoom"><button type="button" class="imp-btn" data-imp="zoom-in" aria-label="Acercar">＋</button><button type="button" class="imp-btn" data-imp="zoom-out" aria-label="Alejar">－</button><button type="button" class="imp-btn" data-imp="home" aria-label="Ir a mi base">🏛️</button></div>
    <canvas class="imp-mini" data-imp-mini aria-label="Minimapa"></canvas>
    <section class="imp-panel" data-imp-panel>
      <nav class="imp-tabs" role="tablist">${TABS.map(([k, ic, name]) => `<button type="button" role="tab" class="imp-tab" data-imp-tab="${k}" aria-label="${name}"><span aria-hidden="true">${ic}</span><small>${name}</small><b class="imp-dot" data-imp-dot="${k}" hidden></b></button>`).join("")}</nav>
      <div class="imp-body" data-imp-body hidden></div>
    </section>
    <div class="imp-overlay" data-imp-overlay hidden></div>
    <div class="imp-cards" data-imp-cards hidden></div>`;
  document.body.append(dialog);
  dialog.showModal();
  const $ = (sel) => dialog.querySelector(sel);
  const canvas = $(".imp-canvas");
  const mini = $("[data-imp-mini]");
  // la barra de arriba ocupa una o dos filas según el ancho: lo que cuelga debajo (zoom, avisos) se coloca con su altura real
  const topObserver = new ResizeObserver(() => dialog.style.setProperty("--imp-top", `${$(".imp-top").offsetHeight}px`));
  topObserver.observe($(".imp-top"));

  const S = {
    info: null, hud: null, view: null, tab: null, targetMode: false, speed: opts.settings.speed || 1, paused: false,
    alerts: [], raf: 0, closed: false, lastBody: 0, cardsShown: null, endShown: false, waitSince: 0, menu: false,
  };
  const worker = new Worker(new URL("./imperio-worker.js", import.meta.url), { type: "module" });
  const send = (cmd) => worker.postMessage({ t: "cmd", cmd });

  worker.onmessage = (e) => {
    const m = e.data;
    if (m.t === "ready") start(m);
    else if (m.t === "snap") { S.view?.snapshot(m); S.hud = m.hud; S.speedNow = m.speed; S.pausedNow = m.paused; onHud(m.hud); }
    else if (m.t === "send") opts.net?.send(m.turn, m.cmds, m.h);
    else if (m.t === "ask") opts.net?.ask(m.cmd);
    else if (m.t === "fill") opts.net?.fill?.(m.p, m.from, m.to).catch(() => {});
    else if (m.t === "desync") pushAlert({ kind: "attack", text: "⚠️ Las pantallas no coinciden (desincronización). La partida sigue, pero puede diferir." });
    else if (m.t === "error") fail(m.message);
  };
  worker.onerror = (e) => fail(e.message || "Error en la simulación");
  if (opts.net) opts.net.onMessage((m) => {
    if (m.ask && opts.net.isHost) worker.postMessage({ t: "cmd", cmd: m.ask });
    else if (Number.isInteger(m.turn)) worker.postMessage({ t: "turn", p: m.p, turn: m.turn, cmds: m.cmds, h: m.h });
  });
  worker.postMessage({
    t: "init", wasm: opts.wasm, settings: opts.settings, me: opts.me, online: Boolean(opts.online), speed: S.speed,
    spectator: Boolean(opts.spectator), history: opts.net?.history ?? null, historyUntil: opts.net?.historyUntil ?? -1,
  });

  function fail(message) {
    const o = $("[data-imp-overlay]");
    o.hidden = false;
    o.innerHTML = `<div class="imp-box"><h2>No se pudo seguir</h2><p>${esc(message)}</p><button type="button" class="btn primary" data-imp="exit">Salir</button></div>`;
  }

  function start(info) {
    S.info = info;
    try {
      S.view = createView(canvas, mini, { ...info, me: opts.me }, {
        onTap: (x, y) => { if (S.targetMode) setTarget(x, y); },
        onMiniTap: (x, y) => { if (S.targetMode) { setTarget(x, y); return true; } return false; },
      });
    } catch (error) { fail(error.message); return; }
    const P = info.players[opts.me];
    if (P) S.view.centerOn(P.startX, P.startY, 22);
    renderSpeed();
    const loop = (now) => { if (S.closed) return; S.view.frame(now); S.raf = requestAnimationFrame(loop); };
    S.raf = requestAnimationFrame(loop);
  }

  // ---------- marcador ----------
  let hudAt = 0;
  function onHud(h) {
    for (const a of h.alerts) pushAlert(a);
    if (h.offers && S.cardsShown !== h.offers.join()) showCards(h.offers);
    if (!h.offers && S.cardsShown) hideCards();
    if (h.over && !S.endShown) showEnd(h);
    waiting(h);
    const now = performance.now();
    if (now - hudAt < 200) return;
    hudAt = now;
    $("[data-imp-res]").innerHTML = h.res.map((r, i) => `<span title="${RES_NAMES[i]}"><i aria-hidden="true">${RES_ICON[i]}</i>${r}</span>`).join("");
    const full = h.pop >= h.cap;
    $("[data-imp-pop]").innerHTML = `<span class="${full ? "is-full" : ""}" title="Población">👥 ${h.pop}/${h.cap}</span>`;
    const ageQ = h.queue.find((q) => q.kind === "age");
    $("[data-imp-age]").innerHTML = ageQ
      ? `<span>${esc(AGES[h.age].short)} → ${esc(AGES[ageQ.key].short)}</span><progress max="${ageQ.total}" value="${ageQ.total - ageQ.left}"></progress>`
      : `<span>${esc(AGES[h.age].short)}</span>`;
    $("[data-imp-clock]").textContent = fmtTime(h.tick);
    $("[data-imp-dot=cards]").hidden = !h.offers;
    $("[data-imp-dot=age]").hidden = !(h.ready?.ok && !h.wantAge && h.age < 3);
    if (S.tab && now - S.lastBody > 700) renderBody();
    if (S.view) S.view.setMarkers(h.dec.target ? [{ x: h.dec.target.x, y: h.dec.target.y, color: [1, 0.25, 0.2] }] : []);
  }

  function pushAlert(a) {
    if (!a?.text || a.kind === "tech" && S.alerts.length > 3) return;
    const el = document.createElement("li");
    el.className = `imp-alert is-${a.kind}`;
    el.textContent = a.text;
    if (a.x != null) { el.tabIndex = 0; el.addEventListener("click", () => S.view?.centerOn(a.x, a.y)); }
    const list = $("[data-imp-alerts]");
    list.prepend(el);
    while (list.children.length > 4) list.lastChild.remove();
    setTimeout(() => el.classList.add("is-old"), 6000);
    setTimeout(() => el.remove(), 9000);
  }

  function renderSpeed() {
    const box = $("[data-imp-speed]");
    const speeds = opts.online ? [] : [1, 2, 4];
    box.innerHTML = speeds.map((v) => `<button type="button" class="imp-btn${S.speed === v && !S.paused ? " is-on" : ""}" data-imp="speed" data-v="${v}">×${v}</button>`).join("")
      + (opts.online ? "" : `<button type="button" class="imp-btn${S.paused ? " is-on" : ""}" data-imp="pause" aria-label="Pausa">⏸</button>`);
  }

  // ---------- paneles de decisiones ----------
  function renderBody() {
    const h = S.hud;
    const body = $("[data-imp-body]");
    S.lastBody = performance.now();
    if (!h || !S.tab) { body.hidden = true; return; }
    body.hidden = false;
    // no se redibuja mientras se arrastra un deslizador
    if (body.contains(document.activeElement) && document.activeElement.type === "range") return;
    const scroll = body.scrollTop;
    const d = h.dec;
    const scan = h.scan || {};
    const relevo = h.kind !== "human" ? `<p class="imp-note">La máquina juega por ti${h.relevo ? " (tras desconectarte)" : ""}. <button type="button" class="btn small" data-imp="retomar">Volver a mandar</button></p>` : "";
    let html = relevo;
    if (S.tab === "eco") {
      const g = scan.gather || [0, 0, 0, 0];
      const total = ECO.reduce((a, [k]) => a + d.eco[k], 0) || 1;
      html += `<h3>Aldeanos <small>${scan.vills ?? 0} · ${scan.idle ?? 0} ociosos</small></h3>
        <p class="imp-note">Cómo repartirlos. El mayordomo los mueve poco a poco, construye casas y depósitos y planta granjas cuando se acaban la caza y las bayas.</p>
        ${ECO.map(([k, name], i) => `<label class="imp-slider"><span>${name}<small>${g[i]} ahora · ${Math.round(d.eco[k] * 100 / total)} %</small></span>
          <input type="range" min="0" max="100" step="5" value="${d.eco[k]}" data-imp-eco="${k}"></label>`).join("")}
        <label class="imp-slider"><span>🧑‍🌾 Meta de aldeanos<small>${scan.vills ?? 0} de ${d.vill}</small></span>
          <input type="range" min="10" max="200" step="5" value="${d.vill}" data-imp-vill></label>
        <p class="imp-note">Comida: ${(scan.foodSub || [0, 0, 0]).map((n, i) => `${["bayas", "caza", "granjas"][i]} ${n}`).join(" · ")}</p>`;
    } else if (S.tab === "army") {
      const total = CATS.reduce((a, [k]) => a + d.army[k], 0) || 1;
      const cat = scan.cat || {};
      html += `<h3>Postura</h3><div class="imp-seg">${POSTURES.map(([k, name, tip]) => `<button type="button" class="imp-chip${d.posture === k ? " is-on" : ""}" data-imp="postura" data-v="${k}" title="${tip}">${name}</button>`).join("")}</div>
        <h3>Ejército <small>${scan.mil ?? 0} soldados</small></h3>
        ${CATS.map(([k, name]) => `<label class="imp-slider"><span>${name}<small>${cat[k] ?? 0} ahora · ${Math.round(d.army[k] * 100 / total)} %</small></span>
          <input type="range" min="0" max="100" step="5" value="${d.army[k]}" data-imp-army="${k}"></label>`).join("")}
        <h3>Objetivo</h3>
        <p class="imp-note">${d.target ? `Atacando hacia (${d.target.x}, ${d.target.y}).` : "Sin objetivo: el ejército elige el enemigo más cercano."} Las oleadas salen con la postura «Atacar».</p>
        <div class="imp-row"><button type="button" class="btn small primary" data-imp="target">🎯 Elegir en el mapa</button>${d.target ? `<button type="button" class="btn small" data-imp="target-clear">Quitar</button>` : ""}</div>
        <p class="imp-note">${Object.entries(h.counts).filter(([t]) => Number(t) !== 0).map(([t, n]) => `${UNITS[t].icon} ${esc(UNITS[t].name)} ${n}`).join(" · ") || "Sin soldados"}</p>`;
    } else if (S.tab === "age") {
      const next = AGES[h.age + 1];
      const ageQ = h.queue.find((q) => q.kind === "age");
      html += `<h3>${esc(AGES[h.age].name)}</h3>`;
      if (!next) html += `<p class="imp-note">Ya estás en la última era.</p>`;
      else if (ageQ) html += `<p>Avanzando a la ${esc(next.name)}: faltan ${Math.ceil(ageQ.left)} s.</p><progress max="${ageQ.total}" value="${ageQ.total - ageQ.left}"></progress>`;
      else {
        html += `<p>Siguiente: <strong>${esc(next.name)}</strong> · ${costText(next.cost)} · ${next.time} s</p>
          <p class="imp-note">${h.ready.ok ? "Requisitos cumplidos." : esc(h.ready.why || "")}${h.wantAge ? " El mayordomo guarda recursos y levanta los edificios que falten." : ""}</p>
          <button type="button" class="btn ${h.wantAge ? "" : "primary"}" data-imp="era">${h.wantAge ? "Cancelar el avance" : "Avanzar de era"}</button>`;
      }
      html += `<label class="imp-check"><input type="checkbox" data-imp-autoage ${d.autoAge ? "checked" : ""}> Avanzar solo cuando haya bastantes aldeanos</label>
        <p class="imp-note">${h.ageTimes.map((t, i) => `${esc(AGES[i + 1].short)} a los ${fmtTime(t)}`).join(" · ")}</p>`;
    } else if (S.tab === "tech") {
      html += `<h3>Foco</h3><div class="imp-seg">${FOCUS.map(([k, name]) => `<button type="button" class="imp-chip${d.focus === k ? " is-on" : ""}" data-imp="foco" data-v="${k}">${name}</button>`).join("")}</div>
        <p class="imp-note">El mayordomo investiga según el foco. Toca una investigación para que vaya primero.</p>`;
      const list = h.techList || [];
      const groups = [["busy", "En curso"], ["ok", "Disponibles"], ["locked", "Más adelante"], ["done", "Hechas"]];
      for (const [st, title] of groups) {
        const items = list.filter((t) => t.status === st);
        if (!items.length) continue;
        html += `<h4>${title}</h4><ul class="imp-techs">${items.map((t) => `<li><button type="button" class="imp-tech is-${st}${h.techWish === t.key ? " is-wish" : ""}" data-imp="tech" data-v="${t.key}" ${st === "ok" || st === "locked" ? "" : "disabled"}>
          <strong>${esc(t.name)}</strong><small>${esc(t.desc)}</small><small>${costText(t.cost)} · ${esc(BUILDINGS.find((b) => b.key === t.bld)?.name ?? "")}${st === "locked" ? ` · ${esc(AGES[t.age].short)}` : ""}</small></button></li>`).join("")}</ul>`;
      }
    } else if (S.tab === "market") {
      const has = h.techList && S.info;
      const prices = h.market;
      html += `<h3>Mercado</h3><p class="imp-note">Necesitas un mercado (lo construye el mayordomo con 30 aldeanos o desde la Era Feudal). Cada compra o venta mueve 100 y cambia el precio.</p>
        <div class="imp-market">${[0, 1, 3].map((r) => `<div><span>${RES_ICON[r]} ${RES_NAMES[r]}</span>
          <button type="button" class="btn small" data-imp="comprar" data-v="${r}">Comprar · ${RES_ICON[2]} ${prices[r]}</button>
          <button type="button" class="btn small" data-imp="vender" data-v="${r}">Vender · ${RES_ICON[2]} ${Math.max(10, Math.round(prices[r] * 0.7))}</button></div>`).join("")}</div>`;
      void has;
    } else if (S.tab === "cards") {
      html += `<h3>Cartas</h3><p class="imp-note">Cada 4 minutos y al subir de era aparecen 3 cartas: eliges una. Próxima en ${fmtTime(h.nextCard)}.</p>
        ${h.offers ? `<button type="button" class="btn primary" data-imp="cards-open">Elegir carta</button>` : ""}
        <ul class="imp-taken">${h.cardsTaken.slice().reverse().map((k) => { const c = CARD[k]; return c ? `<li><span aria-hidden="true">${c.icon}</span><span><strong>${esc(c.name)}</strong><small>${esc(c.desc)}</small></span></li>` : ""; }).join("") || "<li><small>Todavía ninguna.</small></li>"}</ul>`;
    }
    body.innerHTML = html;
    body.scrollTop = scroll;
  }

  function showCards(keys) {
    S.cardsShown = keys.join();
    const box = $("[data-imp-cards]");
    box.hidden = false;
    box.innerHTML = `<div class="imp-cards-box"><h2>Elige una carta</h2><div class="imp-card-row">${keys.map((k) => {
      const c = CARD[k];
      const civ = c.civ ? CIV[c.civ] : null;
      return `<button type="button" class="imp-card${civ ? " is-civ" : ""}" data-imp="card" data-v="${k}"><span class="imp-card-icon" aria-hidden="true">${c.icon}</span>
        <strong>${esc(c.name)}</strong><small>${esc(c.desc)}</small>${civ ? `<em>${esc(civ.name)}</em>` : ""}</button>`;
    }).join("")}</div><button type="button" class="btn small" data-imp="cards-later">Luego</button></div>`;
  }
  function hideCards() { S.cardsShown = null; $("[data-imp-cards]").hidden = true; }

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
      const names = h.waiting.map((p) => S.info.players[p]?.name ?? `Jugador ${p + 1}`).join(", ");
      o.hidden = false;
      o.innerHTML = `<div class="imp-box"><h2>Esperando a ${esc(names)}…</h2><p class="imp-note">La partida avanza a la vez en todos los móviles. ${secs} s.</p>
        ${opts.net?.isHost && secs >= 10 ? h.waiting.map((p) => `<button type="button" class="btn" data-imp="relevo" data-v="${p}">Que juegue la máquina por ${esc(S.info.players[p]?.name ?? "")}</button>`).join("") : ""}</div>`;
    } else if (S.waitSince) {
      S.waitSince = 0;
      o.hidden = true;
    }
  }

  function showEnd(h) {
    S.endShown = true;
    const P = S.info.players[opts.me];
    const win = h.over.team != null && P && h.over.team === P.team;
    const o = $("[data-imp-overlay]");
    o.hidden = false;
    const rows = h.players.map((q) => { const info = S.info.players[q.id]; return `<tr><td><i class="imp-swatch" style="background:${info.color}"></i>${esc(info.name)}</td><td>${esc(CIV[info.civ]?.name ?? "")}</td><td>${esc(AGES[q.age].short)}</td><td>${q.score}</td><td>${q.defeated ? "Derrotado" : ""}</td></tr>`; }).join("");
    o.innerHTML = `<div class="imp-box"><h2>${opts.spectator ? "Fin de la partida" : win ? "🏆 ¡Victoria!" : "Derrota"}</h2>
      <p class="imp-note">${h.over.reason === "tiempo" ? "Se acabó el tiempo: gana la mayor puntuación." : "Por conquista."} Duración ${fmtTime(h.over.tick)}.</p>
      <table class="imp-score"><thead><tr><th>Jugador</th><th>Civilización</th><th>Era</th><th>Puntos</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <div class="imp-row"><button type="button" class="btn" data-imp="watch">Seguir mirando</button><button type="button" class="btn primary" data-imp="exit">Salir</button></div></div>`;
    opts.onEnd?.({ win, over: h.over, players: h.players });
  }

  function showMenu() {
    S.menu = true;
    const o = $("[data-imp-overlay]");
    o.hidden = false;
    o.innerHTML = `<div class="imp-box"><h2>Partida</h2>
      ${opts.online ? "" : `<p class="imp-note">En solitario, la partida está en pausa mientras miras este menú.</p>`}
      <div class="imp-col">
        <button type="button" class="btn" data-imp="menu-close">Seguir jugando</button>
        <button type="button" class="btn" data-imp="help">Cómo se juega</button>
        ${S.hud?.defeated || S.hud?.over ? "" : `<button type="button" class="btn danger" data-imp="resign">Rendirse</button>`}
        <button type="button" class="btn" data-imp="exit">Salir${opts.online ? " (la máquina sigue por ti)" : ""}</button>
      </div></div>`;
    if (!opts.online) worker.postMessage({ t: "pause", v: true });
  }
  function closeMenu() {
    S.menu = false;
    $("[data-imp-overlay]").hidden = true;
    if (!opts.online) worker.postMessage({ t: "pause", v: S.paused });
  }

  function setTarget(x, y) {
    S.targetMode = false;
    $("[data-imp-target-hint]").hidden = true;
    send({ t: "objetivo", x: Math.round(x), y: Math.round(y) });
    send({ t: "postura", v: "atacar" });
    pushAlert({ kind: "info", text: "🎯 Objetivo marcado: el ejército atacará allí" });
  }

  // ---------- clics ----------
  dialog.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-imp-tab]");
    if (tab) {
      const k = tab.dataset.impTab;
      S.tab = S.tab === k ? null : k;
      dialog.querySelectorAll("[data-imp-tab]").forEach((b) => b.classList.toggle("is-on", b.dataset.impTab === S.tab));
      if (k === "cards" && S.hud?.offers) showCards(S.hud.offers);
      renderBody();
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
      case "help": $("[data-imp-overlay]").innerHTML = `<div class="imp-box imp-help">${HELP}<button type="button" class="btn primary" data-imp="menu-close">Entendido</button></div>`; break;
      case "resign": send({ t: "rendirse" }); closeMenu(); break;
      case "exit": close(); break;
      case "watch": $("[data-imp-overlay]").hidden = true; break;
      case "zoom-in": S.view?.zoomBy(1.3); break;
      case "zoom-out": S.view?.zoomBy(1 / 1.3); break;
      case "home": { const P = S.info?.players[opts.me]; if (P) S.view?.centerOn(P.startX, P.startY); break; }
      case "postura": send({ t: "postura", v }); bumpBody(); break;
      case "foco": send({ t: "foco", v }); bumpBody(); break;
      case "era": send({ t: "era" }); bumpBody(); break;
      case "tech": send({ t: "investigar", key: v }); pushAlert({ kind: "info", text: "📜 Irá primero en cuanto se pueda" }); bumpBody(); break;
      case "comprar": case "vender": send({ t: "mercado", op: b.dataset.imp, r: Number(v) }); bumpBody(); break;
      case "target": S.targetMode = true; $("[data-imp-target-hint]").hidden = false; S.tab = null; renderBody(); dialog.querySelectorAll("[data-imp-tab]").forEach((x) => x.classList.remove("is-on")); break;
      case "target-cancel": S.targetMode = false; $("[data-imp-target-hint]").hidden = true; break;
      case "target-clear": send({ t: "objetivo", x: null }); bumpBody(); break;
      case "card": send({ t: "carta", key: v }); $("[data-imp-cards]").hidden = true; break; // cardsShown se queda: no vuelve a salir hasta otra oferta
      case "cards-later": $("[data-imp-cards]").hidden = true; break;
      case "cards-open": if (S.hud?.offers) showCards(S.hud.offers); break;
      case "relevo": worker.postMessage({ t: "cmd", cmd: { t: "relevo", p: Number(v) } }); break;
      case "retomar": send({ t: "retomar" }); break;
      default: break;
    }
  });
  const bumpBody = () => { S.lastBody = 0; };
  dialog.addEventListener("change", (e) => {
    const el = e.target;
    const d = S.hud?.dec;
    if (!d) return;
    if (el.dataset.impEco) {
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
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); if (S.menu) closeMenu(); else showMenu(); });

  function close() {
    if (S.closed) return;
    S.closed = true;
    cancelAnimationFrame(S.raf);
    topObserver.disconnect();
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

export const HELP = `<h2>Cómo se juega</h2>
  <p>Tu imperio se juega solo: los aldeanos recolectan, construyen y se defienden, y el ejército se entrena y lucha sin que lo muevas. Tú decides lo grande:</p>
  <ul>
    <li><strong>🧑‍🌾 Economía</strong>: cuánta gente va a comida, madera, oro y piedra, y cuántos aldeanos quieres.</li>
    <li><strong>⚔️ Ejército</strong>: la postura (crecer, defender, atacar), la mezcla de tropas y el objetivo en el mapa.</li>
    <li><strong>🏰 Era</strong>: cuándo avanzar. Cada era trae unidades, mejoras y edificios nuevos.</li>
    <li><strong>📜 Investigar</strong>: el foco y qué investigación va primero.</li>
    <li><strong>🃏 Cartas</strong>: cada 4 minutos y al cambiar de era eliges una de tres ventajas.</li>
  </ul>
  <p>Arrastra para mover el mapa, pellizca o usa la rueda para el zoom y toca el minimapa para saltar. Solo ves lo que ven tus unidades: lo explorado queda en penumbra y lo desconocido, en negro.</p>
  <p>Ganas destruyendo los edificios y aldeanos enemigos (o con más puntos cuando se acaba el tiempo, si hay límite).</p>`;
