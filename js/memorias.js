import { state, ctx } from "./state.js";
import { esc, fmtDayLong, utc, formatKm, toast } from "./util.js";
import { photoAttrs } from "./fotos-cache.js";
import { nightlyStory, lastNight } from "./viaje-auto.js";
import { showExtra } from "./chat-live.js";

let owner, pending, fetched=0, cutoff="", available=false;
export const tripChatReady=()=>available && !!owner && owner===ctx.store?.user?.id;
export const memories=()=>tripChatReady() ? state.recaps||[] : [];
export function clearMemories() {
  owner=null;
  state.recaps=[];
  fetched=0;
  pending=null;
  available=false;
  document.querySelector("#memory-dialog")?.close();
}
export async function loadMemories(force=false) {
  const id=ctx.store?.user?.id;
  if (owner!==id) clearMemories();
  if (!id || !state.member || !ctx.store.sb || state.offline || !navigator.onLine) return;
  if (pending) return pending;
  if (!force && cutoff===lastNight() && Date.now()-fetched<120000) return;
  owner=id;
  const request=ctx.store.sb.rpc("chat_journal").then(({data,error})=>{
    if (owner!==id || id!==ctx.store.user?.id || !state.member || request!==pending) return;
    fetched=Date.now();
    cutoff=lastNight();
    if (error || !Array.isArray(data)) return false;
    available=true;
    state.recaps=data;
    document.dispatchEvent(new Event("viaje:memorias"));
    return true;
  }).finally(()=>{ if(pending===request) pending=null; });
  pending=request;
  return pending;
}
const dayTitle=(row)=>fmtDayLong.format(utc(row.day));
const count=(n,singular,plural)=>n+" "+(n===1?singular:plural);
function routeSvg(route) {
  const xs=route.coords.map(([x])=>x*Math.cos(route.coords[0][1]*Math.PI/180)),ys=route.coords.map(([,y])=>-y);
  const w=Math.max(...xs)-Math.min(...xs), h=Math.max(...ys)-Math.min(...ys);
  const scale=Math.min(280/w,88/h);
  const left=160-(Math.min(...xs)+w/2)*scale, top=62-(Math.min(...ys)+h/2)*scale;
  const points=xs.map((x,i)=>[left+x*scale,top+ys[i]*scale]);
  return `<svg class="night-route" viewBox="0 0 320 124" aria-label="Recorrido aproximado de ${esc(route.who)}" role="img">
    <polyline points="${points.join(" ")}" fill="none" stroke="#167776" stroke-width="3" stroke-linejoin="round"/>
    ${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===0||i===points.length-1?7:4}" stroke="white" stroke-width="2" fill="${i===points.length-1?"#db5736":"#126867"}"/>`).join("")}</svg>`;
}
export function memoryArchive() {
  const rows=memories();
  if (!rows.length) return "";
  const photos=new Map(state.photos.map((p)=>[p.id,p]));
  return `<section class="album-sec memory-archive"><h3>Las historias de cada noche</h3><div>${rows.map((r)=>{
    const p=photos.get(r.photos[0]);
    return `<button data-memory="${esc(r.day)}" type="button">${p?`<img ${photoAttrs(p)} loading="lazy" alt="">`:""}<strong>${esc(dayTitle(r))}</strong>
      <small>${count(r.photos.length,"foto","fotos")} · ${count(r.messages,"mensaje","mensajes")}</small></button>`;
  }).join("")}</div></section>`;
}
export function paintMemoryLinks() {
  const strip=document.querySelector("#chat-recaps");
  if (strip) {
    const latest=memories()[0];
    strip.hidden=!latest;
    if (latest) strip.innerHTML=`<button type="button" data-memory="${esc(latest.day)}"><span>✦</span>Recuerdo del ${utc(latest.day).toLocaleDateString("es",{day:"numeric",month:"short",timeZone:"UTC"})}</button>`;
    else strip.replaceChildren();
  }
  const archive=document.querySelector("#memory-archive");
  if (archive) archive.innerHTML=memoryArchive();
}
function showMemory(day) {
  const rows=memories(), index=rows.findIndex((r)=>r.day===day);
  if (index<0) return toast("Este recuerdo ya no está disponible.");
  const r=nightlyStory(rows[index],state), track=r.route;
  let dialog=document.querySelector("#memory-dialog");
  if (!dialog) {
    dialog=document.createElement("dialog");
    dialog.id="memory-dialog";
    dialog.className="chat-panel night";
    dialog.setAttribute("aria-label","Recuerdo del día");
    document.body.append(dialog);
  }
  const pages=[];
  const stats=`<div class="night-stats">${[[r.images.length,"Fotos"],[r.messages,"Mensajes"],[r.places.length,"Lugares"]].map(([v,k])=>`<div><b>${v}</b>${k}</div>`).join("")}</div>`;
  if (r.selected.length) pages.push(`<div class="night-grid">${r.selected.slice(0,4).map((p)=>`<button type="button" data-night-photo="${p.id}"><img ${photoAttrs(p)} alt="${esc(p.caption||"Foto del día")}"></button>`).join("")}</div>${stats}`);
  if (track || r.places.length || r.activities.length) pages.push(`<div class="night-page">${!r.selected.length ? stats : ""}
    ${track?`<h3>${esc(track.who)} · ${formatKm(track.km)}</h3>${routeSvg(track)}
    <small>${track.n} paradas unidas en línea recta según fotos y gastos.</small>`:""}
    ${r.places.length?`<h3>En las fotos</h3><p>${r.places.map(esc).join(" · ")}</p>`:""}
    ${r.activities.length?`<h3>Planes del día</h3>${r.activities.map((a)=>`<p>${esc(a.start_time?.slice(0,5))} ${esc(a.title)}</p>`).join("")}`:""}</div>`);
  if (r.quotes.length || !pages.length) pages.push(`<div class="night-page">${!pages.length?stats:""}
    ${r.quotes.length?"<h3>Lo que contamos</h3>":""}${r.quotes.map((c)=>`<blockquote>“${esc(c.body)}”<b>${esc(c.name)}</b></blockquote>`).join("")}</div>`);
  let cursor=0;
  function draw() {
    showExtra(dialog,dayTitle(r),`<div class="night-steps">${pages.map((_,i)=>`<i class="${i<=cursor?"done":""}"></i>`).join("")}</div>
      ${pages[cursor]}<footer><button type="button" class="btn ghost" data-prev>${cursor?"Anterior":index<rows.length-1?"Día anterior":"Cerrar"}</button>
      <button type="button" class="btn primary" data-forward>${cursor<pages.length-1?"Siguiente":index?"Día siguiente":"Listo"}</button></footer>`);
    dialog.querySelector("[data-forward]").onclick=()=>cursor<pages.length-1?(cursor++,draw()):index?showMemory(rows[index-1].day):dialog.close();
    dialog.querySelector("[data-prev]").onclick=()=>cursor?(cursor--,draw()):rows[index+1]?showMemory(rows[index+1].day):dialog.close();
    for (const b of dialog.querySelectorAll("[data-night-photo]")) b.onclick=()=>ctx.actions.showTripPhotos(b.dataset.nightPhoto,r.images.map((p)=>p.id));
  }
  draw();
}
export function initMemories(){
  document.addEventListener("viaje:memorias",paintMemoryLinks);
  document.addEventListener("click",(e)=>{
    const node=e.target.closest("[data-memory]");
    if (node) showMemory(node.dataset.memory);
  });
  setInterval(()=>{ if(!document.hidden && ["chat","album"].includes(state.view)) loadMemories(); },30000);
  document.addEventListener("visibilitychange",()=>{if (!document.hidden) loadMemories();});
}
