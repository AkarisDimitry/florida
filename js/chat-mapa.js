// La posición vive fuera del mensaje, del historial local y del álbum.
import { ctx, state } from "./state.js";
import { config } from "./config.js";
import { esc, toast, hasCoords } from "./util.js";
import { currentPosition, directionsUrl, distanceKm } from "./geo.js";
import { showExtra } from "./chat-live.js";
import { loadMapLibrary } from "./maplibre.js";
import { tripChatReady } from "./memorias.js";

export function liveCard(id,duration) {
  return `<div class="trip-position" data-position="${esc(id)}" ${duration==="arrival"?"data-arrival":""}><small>Consultando ubicación…</small></div>`;
}
export function chatMap({q,db,local,active,post,visible}) {
  const dialog=q("#chat-extra");
  const points=new Map(), maps=new Map();
  let mine=null, channel, lastQuery=0, loading=false;
  const chip=document.createElement("button");
  chip.className="trip-live-stop";
  chip.hidden=true;
  chip.type="button";
  chip.onclick=()=>stop("Dejaste de compartir tu ubicación en el chat.");
  document.body.append(chip);
  const valid=(r)=>r && Date.parse(r.expires_at)>Date.now() && Date.parse(r.updated_at)>Date.now()-120000;
  function removeMap(el) {
    const mounted=maps.get(el);
    maps.delete(el);
    if (mounted?.map) mounted.map.remove();
  }
  async function mount(el,row) {
    const entry={follow:true};
    maps.set(el,entry);
    const ready=await loadMapLibrary();
    if (!el.isConnected || !active() || maps.get(el)!==entry) return;
    const container=el.querySelector(".trip-mini");
    const position=points.get(row.id);
    if (!container || !valid(position)) return removeMap(el);
    try {
      if (!ready) throw new Error();
      const xy=[position.lng,position.lat];
      const ml=window.maplibregl;
      const map=new ml.Map({container,style:config.map.styles.light,center:xy,zoom:14,attributionControl:false,scrollZoom:false,dragRotate:false});
      entry.map=map;
      entry.stamp=position.updated_at;
      map.addControl(new ml.AttributionControl({compact:true}),"bottom-left");
      map.addControl(new ml.NavigationControl({showCompass:false}),"top-right");
      entry.marker=new ml.Marker({color:"#ed624d"}).setLngLat(xy).addTo(map);
      map.on("dragstart",()=>{entry.follow=false;});
      map.on("error",()=>{ if (!map.isStyleLoaded() && !el.querySelector(".trip-hint")) {
        const note=document.createElement("small");
        note.className="trip-hint";
        note.textContent="Mapa sin cobertura. La posición sigue disponible.";
        el.append(note);
      }});
    } catch {
      container.textContent="No se pudo mostrar el mapa. Abrí la ubicación con el enlace.";
    }
  }
  function render() {
    if (!active()) return;
    for (const [id,r] of points) if (!valid(r)) points.delete(id);
    for (const el of maps.keys()) if (!visible() || !el.isConnected || !points.has(el.dataset.position)) removeMap(el);
    for (const el of q("#chat-list").querySelectorAll("[data-position]")) {
      const id=el.dataset.position,r=points.get(id);
      if (!r) {
        const status=lastQuery ? "Ubicación finalizada o sin señal" : "Consultando ubicación…";
        delete el.dataset.fix;
        if (el.textContent!==status) el.innerHTML=`<small>${status}</small>`;
        continue;
      }
      if (!el.querySelector(".trip-mini")) {
        el.innerHTML=`<div class="trip-mini"></div><small></small><div class="trip-controls"><button type="button" data-recenter>Centrar</button>
          <a target="_blank" rel="noopener noreferrer">Cómo llegar</a>${r.user_id===local.owner?'<button type="button" data-stop>Detener</button>':""}</div>`;
        el.querySelector("[data-recenter]").onclick=()=>{
          const view=maps.get(el), point=points.get(id);
          if (!valid(point)) return;
          if (!view?.map) return ctx.actions.focusPerson(point.lat,point.lng);
          view.follow=true;
          view.map.jumpTo({center:[point.lng,point.lat],zoom:15});
        };
        const end=el.querySelector("[data-stop]");
        if (end) end.onclick=()=>mine?.id===id?stop("Ubicación finalizada."):move(id,null);
      }
      if (el.dataset.fix!==r.updated_at) {
        el.dataset.fix=r.updated_at;
        const link=el.querySelector(".trip-controls a");
        const stamp=new Date(r.updated_at).toLocaleTimeString("es",{hour:"2-digit",minute:"2-digit"});
        const until=new Date(r.expires_at).toLocaleTimeString("es",{hour:"2-digit",minute:"2-digit"});
        const arrival=el.hasAttribute("data-arrival");
        el.querySelector(":scope > small").textContent=`${stamp} · ${arrival?"Hasta llegar":"Hasta las "+until} · ${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}`;
        if (link) link.href=directionsUrl(r.lat,r.lng);
      }
      if (!visible()) continue;
      const rect=el.getBoundingClientRect();
      if (rect.bottom<0 || rect.top>innerHeight) {removeMap(el); continue;}
      const view=maps.get(el);
      if (!view) mount(el,r);
      else if (view.marker && view.stamp!==r.updated_at) {
        view.stamp=r.updated_at;
        view.marker.setLngLat([r.lng,r.lat]);
        if (view.follow) view.map.jumpTo({center:[r.lng,r.lat]});
      }
    }
  }
  function changed(r,id) {
    if (valid(r)) {
      points.set(r.id,r);
      if (mine?.id===r.id) mine.last=Date.parse(r.updated_at);
    } else if (id) {
      points.delete(id);
      if (mine?.id===id) halt();
    }
    render();
  }
  async function reload() {
    if (!active() || !tripChatReady() || loading || state.offline || !navigator.onLine) return;
    if (!channel) channel=db.channel("viaje-chat-mapa").on("postgres_changes",{schema:"public",event:"*",table:"chat_positions"},(e)=>{
      if (active()) changed(e.new,e.old?.id);
    }).subscribe();
    if (!mine && !q("[data-position]")) return;
    loading=true;
    const started=Date.now();
    const {data,error}=await db.from("chat_positions").select("*");
    loading=false;
    if (error || !active()) return;
    lastQuery=Date.now();
    for (const [id,row] of points) if (Date.parse(row.updated_at)<=started && !data.some((p)=>p.id===id)) points.delete(id);
    for (const r of data) if (!points.has(r.id) || Date.parse(points.get(r.id).updated_at)<=Date.parse(r.updated_at)) points.set(r.id,r);
    render();
  }
  function halt() {
    const session=mine;
    if (!session) return;
    mine=null;
    chip.hidden=true;
    navigator.geolocation?.clearWatch(session.watch);
    session.lock?.release().catch(()=>{});
    points.delete(session.id);
    render();
  }
  async function move(id,pos) {
    const {error,data}=await db.rpc("chat_move",{p_id:id,p_lat:pos?.lat??null,p_lng:pos?.lng??null});
    if (!active()) return;
    if (!pos) {
      changed(null,id);
      if (error) toast("Se detuvo el GPS. La última posición caduca en menos de dos minutos.");
      return;
    }
    if (mine?.id!==id || error) return;
    if (!data) return halt();
    const r=points.get(id);
    if (r) changed({...r,...pos,updated_at:new Date().toISOString()});
  }
  function stop(message) {
    if (!mine) return;
    const id=mine.id;
    halt();
    if (active()) move(id,null);
    if (message) toast(message);
  }
  async function fix(session,pos) {
    if (!active() || session!==mine || document.hidden) return;
    if (session.destination && pos.accuracy<=100 && distanceKm(pos,session.destination)<=.1)
      return stop("Llegaste al destino. Terminó la ubicación en vivo.");
    if (session.busy || Date.now()-session.sent<8000) return;
    session.busy=true;
    session.sent=Date.now();
    try { await move(session.id,pos); } finally { session.busy=false; }
  }
  async function wake(session) {
    try {
      const lock=await navigator.wakeLock?.request("screen");
      if (mine===session) session.lock=lock;
      else lock?.release();
    } catch { /* el GPS sigue sujeto a las reglas del teléfono */ }
  }
  async function begin(duration,destination,button) {
    if (mine || button.disabled) return;
    const controls=dialog.querySelectorAll("button[data-duration]");
    controls.forEach((b)=>b.disabled=true);
    try {
      const pos=await currentPosition();
      if (!active() || !dialog.open || !button.isConnected || document.hidden) return;
      if (destination && pos.accuracy<=100 && distanceKm(pos,destination)<=.1) throw new Error("Ya estás a menos de 100 m del destino.");
      const row=await post({type:"live",duration,lat:pos.lat,lng:pos.lng});
      if (!active()) return;
      if (!button.isConnected || !dialog.open || document.hidden) return move(row.id,null);
      dialog.close();
      const session=mine={id:row.id,destination,last:Date.now(),sent:Date.now(),end:Date.parse(row.journey.until)};
      chip.hidden=false;
      chip.textContent="● En vivo en Chat · Detener";
      changed({id:row.id,user_id:local.owner,lat:pos.lat,lng:pos.lng,updated_at:new Date().toISOString(),expires_at:row.journey.until});
      session.watch=navigator.geolocation.watchPosition(({coords:c})=>fix(session,{lat:c.latitude,lng:c.longitude,accuracy:c.accuracy}),
        (e)=>{if(e.code===1 && session===mine) stop("Permiso de ubicación revocado.");},{enableHighAccuracy:true,maximumAge:5000});
      wake(session);
    } catch (e) {
      if (mine) stop();
      controls.forEach((b)=>b.disabled=false);
      const status=dialog.querySelector("[data-status]");
      if (status) status.textContent=e.message||"No se pudo iniciar.";
    }
  }
  function choose(destination) {
    if (mine) return toast("Ya estás compartiendo tu ubicación en el chat.");
    const stops=state.activities.filter(hasCoords).sort((a,b)=>a.day.localeCompare(b.day));
    showExtra(dialog,"Ubicación en vivo",`<p>El grupo verá tu posición mientras tengas la app abierta. Podés detenerla en cualquier momento.</p>
      <div class="chat-choices"><button data-duration="15">Durante 15 minutos</button><button data-duration="60">Durante una hora</button></div>
      <strong>Hasta llegar al destino</strong><select aria-label="Destino"><option value="">Elegir una parada</option>
      ${destination?'<option value="pin" selected>Punto elegido en el mapa</option>':""}
      ${stops.map((s,i)=>`<option value="${i}">${esc(s.title)} · ${esc(s.day.slice(5))}</option>`).join("")}</select>
      <button class="btn ghost" data-pick>Elegir en el mapa</button>
      <small>Termina a 100 m del destino, al perder la señal durante dos minutos o, como máximo, en 24 h.</small>
      <button class="btn primary" data-duration="arrival">Compartir hasta llegar</button><small role="status" data-status></small>`);
    const select=dialog.querySelector("select");
    select.onchange=()=>dialog.querySelector('[data-duration="arrival"]').disabled=!select.value;
    select.onchange();
    dialog.querySelector("[data-pick]").onclick=async()=>{
      dialog.close();
      const target=await ctx.actions.pickOnMap("Tocá el destino para dejar de compartir al llegar");
      if (active() && visible()) choose(target);
    };
    for (const b of dialog.querySelectorAll("[data-duration]")) b.onclick=()=>begin(b.dataset.duration,b.dataset.duration==="arrival"?(select.value==="pin"?destination:stops[select.value]):null,b);
  }
  function tick() {
    if (!active()) return;
    const now=Date.now();
    if (mine) {
      if (now>=mine.end || now-mine.last>=120000) return stop("Terminó la ubicación en vivo del chat.");
      if (!document.hidden && now-mine.sent>=40000 && !mine.poll) {
        const session=mine;
        session.poll=true;
        currentPosition().then((p)=>fix(session,p)).catch(()=>{}).finally(()=>session.poll=false);
      }
    }
    if (visible() && q("[data-position]") && now-lastQuery>20000) reload();
    if (points.size || maps.size) render();
  }
  const onPageHide=()=>stop();
  const onVisible=()=>{if (!document.hidden) {tick(); if(mine) wake(mine);}};
  const onList=()=>{if (visible() && q("[data-position]")) {render();reload();}};
  const mutations=new MutationObserver(onList);
  mutations.observe(q("#chat-list"),{childList:true});
  const timer=setInterval(tick,2000);
  q("#chat-list").addEventListener("scroll",render,{passive:true});
  document.addEventListener("visibilitychange",onVisible);
  document.addEventListener("viaje:memorias",reload);
  window.addEventListener("pagehide",onPageHide);
  return {choose,reload,render,remove:(id)=>changed(null,id),destroy(){
    stop();
    chip.remove();
    clearInterval(timer);
    mutations.disconnect();
    q("#chat-list").removeEventListener("scroll",render);
    document.removeEventListener("visibilitychange",onVisible);
    document.removeEventListener("viaje:memorias",reload);
    window.removeEventListener("pagehide",onPageHide);
    for (const el of maps.keys()) removeMap(el);
    if(channel) db.removeChannel(channel);
  }};
}
