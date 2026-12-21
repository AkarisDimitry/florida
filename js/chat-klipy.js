// El chat, la cola y los favoritos conservan solo el enlace público de cada publicación.
// Las miniaturas y los datos de autor se obtienen al abrir el selector o ver un mensaje.
import { esc } from "./util.js";

const types = {gifs:"GIFs", stickers:"Stickers", "static-memes":"Memes", emojis:"Emojis"};
const moods = [["","🔥 Tendencias"],["argentina","🇦🇷 Argentina"],["edgy","💀 Edgy"],["sarcasmo","Sarcasmo"],["fail","Fails"],["messi","Messi"],["viaje","Viajes"]];
const mediaPath = /^https:\/\/(?:www\.)?klipy\.com\/(gifs|stickers|static-memes|emojis)\/([a-z0-9_-]{1,200})\/?(?:[?#][^\s]*)?$/i;
const imagePath = /^https:\/\/static[12]?\.klipy\.com\/[a-z0-9_./%-]+\.(?:gif|webp|png|jpe?g)(?:\?[^#\s]*)?$/i;

function searchUrl(type,query) {
  const term=query.trim().toLowerCase().replace(/\s+/g,"-");
  if (!term || term==="." || term==="..") return "https://klipy.com/";
  return "https://klipy.com/explore/"+(type==="gifs"?"":type+"/")+encodeURIComponent(term);
}

export function klipyItem(link) {
  const match = typeof link==="string" && link.match(mediaPath);
  if (!match) return;
  const type = match[1].toLowerCase(), slug = match[2];
  const id = `https://klipy.com/${type}/${slug}`;
  return {id, type, slug, klipy:true, kind:type==="emojis" || type==="stickers" ? "sticker" : "gif",
    label:slug.replace(/[-_]+/g," ")};
}

// Solo se proponen palabras de una lista cerrada. Se busca recién al tocar la propuesta.
const suggestions = [
  [/\b(hambre|hambreado|comer|hungry|pizza|morfar)\b/,"hambre","🍕"],
  [/\b(jaja(?:ja)*|haha(?:ha)*|lol|me muero de risa)\b|😂|🤣/,"risa","😂"],
  [/\b(llegamos|por fin|al fin|we made it)\b/,"por fin","🙌"],
  [/\b(tarde|apurate|demora|atrasados|late)\b/,"esperando","⏳"],
  [/\b(sueno|dormir|cansad[oa]s?|tired)\b/,"dormir","😴"],
  [/\b(otra vez|dale che|no puede ser|en serio|really)\b/,"sarcasmo","🙄"],
  [/\b(messi|gol+|campeones)\b/,"Messi","⚽"],
  [/\b(avion|aeropuerto|vuelo|flight)\b/,"aeropuerto","✈️"],
  [/\b(playa|mar|beach)\b/,"playa","🏖️"],
];
export function humorHint(text) {
  const end = text.slice(-110).toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
  const found = suggestions.find(([pattern])=>pattern.test(end));
  return found && {term:found[1],icon:found[2]};
}

export function klipyImage(item, preview=false) {
  const url = preview ? item.preview || item.src : item.src;
  if (!url || !imagePath.test(url)) return "";
  return `<img src="${esc(url)}" alt="${esc(item.label)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
}
export function klipyCredit(item) {
  return `<a class="kp-credit" href="${esc(item.id)}" target="_blank" rel="noopener noreferrer">${item.credit ? esc(item.credit)+" · " : ""}KLIPY ↗</a>`;
}
export function klipyMessage(item) {
  return `<div class="kp-message" data-kp-link="${esc(item.id)}">
    <small>${esc(item.label)}</small>${klipyCredit(item)}</div>`;
}

export function weeklyTop(messages, identify, now=Date.now()) {
  const counts = new Map();
  for (const m of messages) {
    const time=Date.parse(m.created_at);
    if (m.kind!=="texto" || m._queued || m._failed || m._pending || !(time>=now-7*86400000 && time<=now)) continue;
    const id=identify(m)?.id;
    if (id) counts.set(id,(counts.get(id)||0)+1);
  }
  return [...counts.entries()].sort((a,b)=>b[1]-a[1]);
}

export function klipyPicker({q,local,db,active,offline,stick,select,favorites,recent,history}) {
  const search=q("#chat-emoji-search"), container=q("#chat-emoji-results");
  const customer=local.read("kp-customer",null) || crypto.randomUUID();
  local.write("kp-customer",customer);
  let locale=local.read("kp-locale","ar"), filter=local.read("kp-filter","high");
  let kind="gifs", mode="browse", panel, requestNo=0, timer, abort;
  let items=[], page=0, more=false, busy=false, status="", usages=new Map();
  // Metadatos solo durante la sesión. No escribimos los archivos en Storage, IndexedDB o el worker.
  const links = new Map(), waiting = new Map(), loading = new Set();
  let batch;
  function remember(item) {
    links.delete(item.id);
    links.set(item.id,item);
    if (links.size>180) links.delete(links.keys().next().value);
    return item;
  }
  function unpack(rows,type,query="") {
    const output=[];
    for (const row of rows) {
      const item=klipyItem(`https://klipy.com/${type}/${row.slug}`);
      if (!item || !imagePath.test(row.image)) continue;
      output.push(remember({...item,src:row.image,preview:row.preview,label:row.title || item.label,credit:row.credit,query}));
    }
    return output;
  }
  async function request(body,signal) {
    if (offline()) throw new Error("Necesitás conexión para consultar KLIPY.");
    const {data,error} = await db.functions.invoke("klipy",{body,signal});
    if (error || !data) {
      const code=error?.context?.status;
      if (code===429) throw new Error("Se alcanzó el límite de KLIPY. Probá más tarde.");
      if (code===401 || code===403) throw new Error("Volvé a iniciar sesión para consultar KLIPY.");
      if (code===503) throw new Error("Falta la clave de KLIPY. Por ahora, abrí su web y pegá el enlace en el chat.");
      throw new Error("El catálogo integrado no está disponible. Podés abrir KLIPY y pegar el enlace en el chat.");
    }
    return data;
  }
  function place(node,item) {
    if (!node.isConnected || !active()) return;
    const missing=()=>{
      if (!node.isConnected || !active()) return;
      const ref=item || klipyItem(node.dataset.kpLink);
      links.delete(ref.id);
      stick(()=>{
        node.classList.add("kp-missing");
        node.innerHTML=`<small>${esc(ref.label)}</small>${klipyCredit(ref)}
          <a class="kp-credit" rel="noopener noreferrer" target="_blank" href="${esc(searchUrl(ref.type,ref.label))}">Buscar parecidos ↗</a>`;
      });
    };
    if (!item?.src) return missing();
    stick(()=>{
      node.classList.remove("kp-missing");
      node.innerHTML=`<button type="button" class="chat-art ${item.kind}" data-chat="media-view" data-id="${esc(item.id)}" aria-label="Ver ${esc(item.label)}">${klipyImage(item)}</button>${klipyCredit(item)}`;
      node.querySelector("img").onerror=missing;
    });
  }
  async function flush() {
    const pending=[...waiting.keys()].filter((id)=>!loading.has(id));
    pending.forEach((id)=>loading.add(id));
    for (const type of Object.keys(types)) {
      const ids=pending.filter((id)=>klipyItem(id)?.type===type);
      for (let i=0;i<ids.length;i+=16) {
        if (!active()) return;
        const group=ids.slice(i,i+16);
        try {
          const response=await request({action:"items",kind:type,slugs:group.map((id)=>klipyItem(id).slug)});
          if (!active()) return;
          unpack(response.items,type);
        } catch { /* El enlace original sigue disponible si el servicio falla. */ }
        for (const id of group) {
          waiting.get(id)?.forEach((node)=>place(node,links.get(id)));
          waiting.delete(id);
          loading.delete(id);
        }
      }
    }
  }
  function load(node) {
    const id=node.dataset.kpLink;
    if (!klipyItem(id)) return;
    if (links.has(id)) return place(node,links.get(id));
    if (!waiting.has(id)) waiting.set(id,new Set());
    waiting.get(id).add(node);
    clearTimeout(batch);
    batch=setTimeout(flush,70);
  }
  const observer=window.IntersectionObserver && new IntersectionObserver((entries)=>{
    for (const e of entries) if (e.isIntersecting) {
      observer.unobserve(e.target);
      load(e.target);
    }
  },{rootMargin:"80px"});
  const observe=(node)=>observer?observer.observe(node):load(node);
  function retryImages() { q("#chat-list").querySelectorAll(".kp-missing").forEach(observe); }
  window.addEventListener("online",retryImages);
  function cancel() {
    clearTimeout(timer);
    abort?.abort();
    requestNo++;
    busy=false;
  }
  function close(){
    cancel();
    if (panel) {
      panel.remove();
      search.value="";
    }
    panel=null;
    items=[];
  }
  function showResults(append=false) {
    if (!panel) return;
    const grid=panel.querySelector(".kp-grid"), area=panel.querySelector(".kp-scroll");
    const scroll=append?area.scrollTop:0;
    const tile=(item)=>`<article class="kp-tile">
      <button type="button" data-kp="pick" data-id="${esc(item.id)}" aria-label="Elegir ${esc(item.label)}">${klipyImage(item,true)}</button>
      <button type="button" data-kp="fav" data-id="${esc(item.id)}" aria-label="Favorito · ${esc(item.label)}" aria-pressed="${favorites.has(item.id)}">${favorites.has(item.id)?"★":"☆"}</button>
      ${mode==="top"?`<b class="kp-count">${usages.get(item.id)} ×</b>`:""}
      ${item.credit?`<small>${esc(item.credit)}</small>`:""}</article>`;
    if (append) grid.insertAdjacentHTML("beforeend",items.slice(grid.childElementCount).map(tile).join(""));
    else grid.innerHTML=items.map(tile).join("");
    const note=panel.querySelector("[role=status]");
    note.textContent=busy?"Buscando en KLIPY…":status;
    const next=panel.querySelector("[data-kp=more]");
    next.hidden=busy || !(more || status && mode==="browse");
    next.textContent=more?"Ver más":"Reintentar";
    area.scrollTop=scroll;
  }
  function refreshHeader(){
    for (const node of panel.querySelectorAll("[data-kp=kind]")) node.setAttribute("aria-pressed",String(node.dataset.id===kind && mode==="browse"));
    for (const node of panel.querySelectorAll("[data-kp=mood]")) node.setAttribute("aria-pressed",String(node.dataset.id===search.value.trim() && mode==="browse"));
    for (const node of panel.querySelectorAll("[data-kp=list]")) node.setAttribute("aria-pressed",String(node.dataset.id===mode));
    panel.querySelector(".kp-out").href=searchUrl(kind,search.value);
  }
  async function fetchPage(add=false) {
    if (!panel) return;
    const seq=requestNo, query=search.value.trim(), type=kind;
    const next=add?page+1:1;
    busy=true;
    status="";
    abort=new AbortController();
    showResults(add);
    try {
      const data=await request({action:"browse",kind:type,customer,query,page:next,locale,filter},abort.signal);
      if (seq!==requestNo || !active()) return;
      const found=unpack(data.items,type,query);
      const used=new Set(items.map((p)=>p.id));
      for (const item of found) if (!used.has(item.id)) {
        items.push(item);
        used.add(item.id);
      }
      page=next;
      more=data.more;
      if (!items.length) status="Sin resultados. Probá otra búsqueda.";
    } catch (e) {
      if (seq!==requestNo || !active()) return;
      status=e.message;
    }
    busy=false;
    showResults(add);
  }
  function browse(delay=0){
    if (!panel) return;
    cancel();
    mode="browse";
    items=[];
    page=0;
    more=false;
    refreshHeader();
    busy=true;
    showResults();
    timer=setTimeout(()=>fetchPage(),delay);
  }
  // Pedir solo las publicaciones del catálogo si la semana no cabe en el historial abierto.
  async function topWeek(signal) {
    const {messages,hasMore,oldest}=history();
    const now=Date.now(), since=now-7*86400000;
    const identify=m=>!m.attached_audio && !m.attached_photo && klipyItem(m.body?.split("\n")[0]);
    const loaded=()=>weeklyTop(messages,identify,now);
    if (!hasMore || Date.parse(oldest)<since) return {counts:loaded()};
    if (offline()) return {counts:loaded(),partial:true};
    try {
      const week=[];
      for (let offset=0; !signal.aborted; offset+=500) {
        const {data,error}=await db.from("chat_messages").select("body,created_at,kind,attached_audio,attached_photo")
          .eq("kind","texto").gt("created_at",new Date(since).toISOString()).ilike("body","https://%klipy.com/%")
          .order("id").range(offset,offset+499).abortSignal(signal);
        if (error || !data) throw new Error();
        week.push(...data);
        if (data.length<500) break;
      }
      return {counts:weeklyTop(week,identify,now)};
    } catch {
      return {counts:loaded(),partial:true};
    }
  }
  async function list(name) {
    cancel();
    const seq=requestNo;
    mode=name;
    search.value="";
    items=[];
    more=false;
    refreshHeader();
    busy=true;
    showResults();
    abort=new AbortController();
    let partial=false;
    if (name==="top") {
      const result=await topWeek(abort.signal);
      if (seq!==requestNo || !active()) return;
      partial=result.partial;
      usages=new Map(result.counts.slice(0,8));
    }
    const ids=(name==="fav"?[...favorites].reverse():name==="top"?[...usages.keys()]:recent).filter((id)=>klipyItem(id));
    let failed=false;
    for (const type of Object.keys(types)) {
      const group=ids.filter((id)=>!links.has(id) && klipyItem(id).type===type);
      for (let i=0;i<group.length;i+=16) {
        if (seq!==requestNo || !active()) return;
        try {
          const data=await request({action:"items",kind:type,slugs:group.slice(i,i+16).map((id)=>klipyItem(id).slug)},abort.signal);
          if (seq!==requestNo || !active()) return;
          unpack(data.items,type);
        } catch { failed=true;break; }
      }
    }
    if (seq!==requestNo || !active()) return;
    items=ids.map((id)=>links.get(id)).filter(Boolean);
    busy=false;
    status=failed?"Algunos elementos no se pudieron cargar.":partial?"Últimos 7 días entre los mensajes cargados.":
      items.length?(name==="top"?"Los más enviados por el grupo en los últimos 7 días.":""):
      name==="fav"?"Usá la estrella para guardar tus favoritos de KLIPY.":"Todavía no hay publicaciones en esta lista.";
    showResults();
  }
  function toggle(id){
    if (!favorites.delete(id)) favorites.add(id);
    local.write("art-fav",[...favorites]);
    return favorites.has(id);
  }
  function open(type="gifs",term="",listName="") {
    close();
    kind=type;
    search.value=term;
    search.placeholder="Search KLIPY";
    search.setAttribute("aria-label","Buscar en KLIPY");
    container.innerHTML=`<section class="kp" aria-label="Explorar KLIPY">
      <div class="kp-bar">${Object.entries(types).map(([id,label])=>`<button type="button" data-kp="kind" data-id="${id}">${label}</button>`).join("")}</div>
      <div class="kp-chips">${moods.map(([id,label])=>`<button type="button" data-kp="mood" data-id="${id}">${label}</button>`).join("")}</div>
      <div class="kp-filters">
        <select aria-label="Región de KLIPY" data-region><option value="ar">Argentina</option><option value="es">España</option><option value="us">EE. UU.</option></select>
        <select aria-label="Filtro de búsqueda" data-level><option value="high">Familiar</option><option value="medium">Normal</option><option value="low">Picante</option></select>
        <button type="button" data-kp="list" data-id="recent" aria-label="Recientes">◷</button>
        <button type="button" data-kp="list" data-id="fav" aria-label="Favoritos de KLIPY">★</button>
        <button type="button" data-kp="list" data-id="top" aria-label="Top de la semana">Top 7d</button>
      </div>
      <div class="kp-scroll"><div class="kp-grid"></div><small role="status"></small>
        <button type="button" class="btn ghost" data-kp="more" hidden>Ver más</button></div>
      <div class="kp-bottom"><a class="kp-out" rel="noopener noreferrer" target="_blank">Abrir en KLIPY ↗</a>
        <strong>Powered by KLIPY</strong></div></section>`;
    panel=container.querySelector(".kp");
    const region=panel.querySelector("[data-region]"), level=panel.querySelector("[data-level]");
    region.value=locale;
    level.value=filter;
    region.onchange=()=>{locale=region.value;local.write("kp-locale",locale);browse();};
    level.onchange=()=>{filter=level.value;local.write("kp-filter",filter);browse();};
    panel.onclick=(event)=>{
      const button=event.target.closest("[data-kp]");
      if (!button) return;
      const {kp,id}=button.dataset;
      if (kp==="kind") {kind=id; browse();}
      if (kp==="mood") {search.value=id;browse();}
      if (kp==="more" && !busy) fetchPage(page>0);
      if (kp==="list") list(id);
      if (kp==="pick") {
        const item=items.find((p)=>p.id===id);
        if (item) select(item);
      }
      if (kp==="fav") {
        const saved=toggle(id);
        button.setAttribute("aria-pressed",String(saved));
        button.textContent=saved?"★":"☆";
        if (mode==="fav") list("fav");
      }
    };
    if (listName) list(listName);
    else browse();
  }
  return {open,close,observe,unobserve:(el)=>observer?.unobserve(el),get:(id)=>links.get(id),toggle,
    input:()=>browse(550),
    share(item){
      if (!item?.klipy || !active()) return;
      request({action:"share",kind:item.type,slug:item.slug,customer,query:item.query||""}).catch(()=>{});
    },
    destroy(){
      close();
      observer?.disconnect();
      clearTimeout(batch);
      window.removeEventListener("online",retryImages);
      links.clear();
      waiting.clear();
    },
  };
}
