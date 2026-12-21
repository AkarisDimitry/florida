// Biblioteca familiar. La imagen completa de una historia se pide solo al abrirla y nunca se cachea.
import { travelPack } from "./chat-stickers.js";
import { klipyPicker, klipyItem, klipyImage, klipyCredit, klipyMessage, weeklyTop } from "./chat-klipy.js";
import { state } from "./state.js";
import { esc, toast } from "./util.js";
import { icon } from "./icons.js";
import { emojiPanelHtml } from "./emojis.js";
import { photoAttrs, photoBlob } from "./fotos-cache.js";
import { decodePhoto, sniffFormat } from "./formatos.js";
import { showExtra } from "./chat-live.js";

const pack = [
  ["sol","Día de playa","sol verano"],["vuelo","¡Despegamos!","viaje avión aeropuerto"],
  ["amor","Los quiero","corazón amor"],["fiesta","¡A festejar!","cumpleaños fiesta feliz"],
].map(([id,label,tags]) => ({id,label,tags,kind:"gif",src:"img/chat-"+id+".gif"})).concat(travelPack,[
  ["🚙","En camino"],["😎","De vacaciones"],["🐊","¡Florida!"],["🤣","Jajaja"],
  ["🥳","¡Vamos!"],["📸","Foto de grupo"],["🍕","Tengo hambre"],["🦩","Miami"],
  ["🙌","¡Llegamos!"],["💗","Gracias"],["😴","A dormir"],["🤿","Al agua"],
].map(([emoji,label],i) => ({id:"viaje-"+i,kind:"sticker",emoji,label})));
const tabs = {emoji:"Emojis",klipy:"KLIPY",sticker:"Stickers",gif:"GIFs",fav:"Favoritos"};
const fold = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
export const mediaLabel = (item) => item.klipy ? item.id : (item.kind==="gif" ? "🎞️ GIF · " : "🎨 Sticker · ") + item.label;
export function messageMedia(m) {
  const first = (m.body || "").split("\n")[0];
  if (m.media_id) return {id:m.media_id,kind:first.startsWith("🎞️")?"gif":"sticker",label:first.split(" · ").slice(1).join(" · ")};
  if (!m.attached_audio && !m.attached_photo) return klipyItem(first) || pack.find((p) => mediaLabel(p) === first);
}
export function graphic(item) {
  if (item.klipy) return klipyImage(item);
  if (item.emoji) return `<span class="travel-sticker"><span aria-hidden="true">${item.emoji}</span><b>${esc(item.label)}</b></span>`;
  return `<img ${item.src ? 'src="'+esc(item.src)+'"' : 'data-chat-media="'+esc(item.id)+'"'} alt="${esc(item.label)}" decoding="async">`;
}
export function mediaHtml(item) {
  if (item.klipy) return klipyMessage(item);
  return `<button type="button" data-chat="media-view" data-id="${esc(item.id)}" class="chat-art ${item.kind}" aria-label="Ver ${esc(item.label)}">${graphic(item)}</button>`;
}
const asData = (file) => new Promise((resolve,reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

// Borra solo el fondo conectado a los bordes de color parecido. Si se borraría casi todo, se conserva el original.
function cutBackground(ctx,n) {
  const image = ctx.getImageData(0,0,n,n), pixels = image.data;
  const queue = new Int32Array(n*n);
  let start = 0, end = 0;
  const colors = [0,n-1,n*n-n,n*n-1].map((p) => pixels.slice(p*4,p*4+3));
  function visit(i) {
    const j = i*4;
    if (!pixels[j+3] || !colors.some(([r,g,b]) => (pixels[j]-r)**2+(pixels[j+1]-g)**2+(pixels[j+2]-b)**2 < 45**2)) return;
    pixels[j+3] = 0;
    queue[end++] = i;
  }
  for (let i=0;i<n;i++) { visit(i); visit(n*n-i-1); visit(i*n); visit(i*n+n-1); }
  while (start<end) {
    const i = queue[start++];
    if (i%n) visit(i-1);
    if (i%n<n-1) visit(i+1);
    if (i>=n) visit(i-n);
    if (i<n*(n-1)) visit(i+n);
  }
  if (end<n*n*.82) ctx.putImageData(image,0,0);
}

function memeText(ctx,text,y) {
  if (!text) return;
  ctx.textAlign="center";
  ctx.font="900 33px Impact, system-ui";
  ctx.lineJoin="round";
  ctx.lineWidth=7;
  ctx.strokeStyle="#10151f";
  ctx.fillStyle="white";
  const label=text.toUpperCase();
  ctx.strokeText(label,160,y,300);
  ctx.fillText(label,160,y,300);
}

function renderPhoto(canvas,img,kind,form) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const sticker = kind==="sticker";
  const scale = Math.min(1,1100/Math.max(w,h));
  const n = 320;
  canvas.width = sticker ? n : Math.max(1,Math.round(w*scale));
  canvas.height = sticker ? n : Math.max(1,Math.round(h*scale));
  const ctx = canvas.getContext("2d",{willReadFrequently:sticker});
  if (!sticker) return ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const size = Math.min(w,h)/Number(form("zoom").value);
  const x = (w-size)*Number(form("x").value)/100, y = (h-size)*Number(form("y").value)/100;
  ctx.save();
  if (form("shape").value==="circle") ctx.arc(n/2,n/2,n/2-5,0,Math.PI*2);
  else if (form("shape").value==="cut") ctx.rect(0,0,n,n);
  else ctx.roundRect(0,0,n,n,32);
  ctx.clip();
  ctx.drawImage(img,x,y,size,size,0,0,n,n);
  ctx.restore();
  if (form("shape").value==="cut") cutBackground(ctx,n);
  const label = form("label").value.trim();
  if (form("shape").value==="meme") {
    memeText(ctx,form("top").value.trim(),43);
    memeText(ctx,label,n-19);
  } else if (label) {
    ctx.textAlign="center"; ctx.font="900 40px system-ui"; ctx.lineJoin="round";
    ctx.lineWidth=10; ctx.strokeStyle="#16304a"; ctx.fillStyle="white";
    ctx.strokeText(label,n/2,n-30,n-20); ctx.fillText(label,n/2,n-30,n-20);
  }
}
export function chatMedia({local,db,q,current,offline,stick,choose,history,viewer}) {
  const active = () => current(local);
  const dialog = q("#chat-extra"), box = q("#chat-stories");
  const library = new Map(pack.map((p) => [p.id,p]));
  const stories = new Map(), pending = new Map();
  const cacheName = "viaje-chat-art-"+local.owner;
  let enabled = false, tab = "emoji", viewing, expiry, observer;
  const favorites = new Set(local.read("art-fav",[]));
  const recent = local.read("art-recent",[]);
  const ranking = () => weeklyTop(history().messages,messageMedia);
  const remote = klipyPicker({q,local,db,active,offline,stick,select,favorites,recent,history});
  const canShare = () => {
    if (offline()) toast("Conectate para compartir una imagen.");
    else if (!enabled) toast("Falta activar Chat de la familia en Supabase.");
    else return true;
    return false;
  };
  async function readImage(id, story=false) {
    const key = new URL("?viaje-chat="+encodeURIComponent(id),location.href).href;
    let cache;
    if (!story && window.caches) {
      try {
        cache = await caches.open(cacheName);
        const hit = await cache.match(key);
        if (hit) return hit.text();
      } catch { /* sin espacio o navegador privado */ }
    }
    if (!active() || offline()) return;
    const {data,error} = await db.rpc("chat_media_get",{p_id:id});
    if (error || !active() || !data || !/^data:image\/(?:gif|webp|png|jpeg);base64,/.test(data)) return;
    if (cache) {
      try {
        await cache.put(key,new Response(data));
        const keys = await cache.keys();
        for (const old of keys.slice(0,-32)) await cache.delete(old);
      } catch { /* sigue visible aunque no se haya podido cachear */ }
    }
    return data;
  }
  async function loadImage(img) {
    const id = img.dataset.chatMedia;
    if (!id || img.src) return;
    if (!pending.has(id)) pending.set(id,readImage(id).finally(() => pending.delete(id)));
    const data = await pending.get(id);
    if (active() && img.isConnected && data) img.src = data;
  }
  const images = new MutationObserver((changes) => {
    for (const change of changes) for (const node of change.removedNodes) {
      if (node.nodeType===1) node.querySelectorAll("[data-kp-link]").forEach(remote.unobserve);
      if (node.nodeType===1) node.querySelectorAll("img[data-chat-media]").forEach((img) => observer?.unobserve(img));
    }
    for (const change of changes) for (const node of change.addedNodes) {
      if (node.nodeType !== 1) continue;
      node.querySelectorAll("[data-kp-link]").forEach(remote.observe);
      for (const img of node.querySelectorAll("img[data-chat-media]")) {
        if (observer) observer.observe(img);
        else loadImage(img);
      }
    }
  });
  if (window.IntersectionObserver) observer = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { observer.unobserve(e.target); loadImage(e.target); }
  },{rootMargin:"100px"});
  images.observe(q(".chat-shell"),{childList:true,subtree:true});
  function paintPicker(next=tab,reset=false,category,word,section) {
    if (next==="klipy" && !reset) return remote.input();
    remote.close();
    tab = next;
    const search = q("#chat-emoji-search");
    if (reset) search.value="";
    search.maxLength=tab==="klipy"?120:200;
    const term = fold(search.value.trim());
    search.placeholder = "Buscar "+tabs[tab].toLowerCase();
    search.setAttribute("aria-label",tab==="emoji"?"Buscar emoji":search.placeholder);
    q("#chat-art-tabs").innerHTML = Object.entries(tabs).map(([id,label]) =>
      `<button type="button" data-chat="art-tab" data-id="${id}" aria-pressed="${id===tab}">${label}</button>`).join("");
    const results = q("#chat-emoji-results");
    if (tab==="klipy") return remote.open(category,word,section);
    if (tab==="emoji") { results.innerHTML = emojiPanelHtml("",search.value); return; }
    const items = [...library.values()].filter((p) => (tab==="fav" ? favorites.has(p.id) : p.kind===tab) &&
      fold(p.label+" "+(p.tags||"")+" "+(p.name||"")).includes(term));
    const create = tab==="fav" ? "" : `<button class="art-create" type="button" data-chat="art-create" data-id="${tab}">${icon("plus",22)}${tab==="gif"?"Subir GIF":"Crear sticker"}</button>`;
    const itemHtml = (p) => `<div class="art-item"><button type="button" data-chat="art-pick" data-id="${esc(p.id)}" aria-label="Elegir ${esc(p.label)}">${graphic(p)}</button>
      <button type="button" data-chat="art-fav" data-id="${esc(p.id)}" aria-pressed="${favorites.has(p.id)}" aria-label="Favorito · ${esc(p.label)}">${favorites.has(p.id)?"★":"☆"}</button></div>`;
    const popular = !term && tab==="sticker" ? ranking().map(([id])=>items.find((p)=>p.id===id)).filter(Boolean).slice(0,3) : [];
    const shortcuts = tab==="fav" ? `<button type="button" class="art-shortcut" data-chat="kp-saved">★ Favoritos de KLIPY</button>` :
      `<button type="button" class="art-shortcut" data-chat="kp-open" data-id="${tab==="sticker"?"stickers":"gifs"}">${term?"Buscar en KLIPY":tab==="sticker"?"🔥 KLIPY":"🔥 Tendencias de KLIPY"}</button>`;
    const makeMeme = tab==="sticker" ? `<button type="button" data-chat="art-create" data-id="meme" class="art-shortcut">Crear meme</button>` : "";
    const latest = !term && tab!=="fav" ? recent.map((id) => items.find((p) => p.id===id)).filter(Boolean).slice(0,4) : [];
    const family=items.filter(p=>!p.emoji && !p.src);
    const split=tab==="sticker" && !term;
    const groupHtml=(label,group)=>group.length?`<b>${label}</b><div class="art-grid">${group.map(itemHtml).join("")}</div>`:"";
    const catalog=split?`${groupHtml("Del grupo",family.slice(0,3))}
      ${groupHtml("Miami · con efectos",travelPack)}${groupHtml("Más del grupo",family.slice(3))}
      ${groupHtml("Clásicos del viaje",items.filter(p=>p.emoji))}`:`<div class="art-grid">${create}${items.map(itemHtml).join("")}</div>`;
    results.innerHTML = `<div class="art-library${split?" art-stickers":""}"><div class="art-shortcuts">${split?`<button type="button" class="art-shortcut" data-chat="art-create" data-id="sticker">+ Sticker</button>`:""}${makeMeme}${shortcuts}</div>${groupHtml("Recientes",latest)}${latest.length&&!split?"<b>Biblioteca</b>":""}
      ${catalog}
      ${popular.length?`<b>Top semanal · mensajes cargados</b><div class="art-grid">${popular.map(itemHtml).join("")}</div>`:""}
      ${items.length?"":`<small>${tab==="fav"&&!term?"Tocá ☆ en un sticker o GIF para guardarlo.":"Sin resultados."}</small>`}</div>`;
  }
  function select(item) {
    if (!item || !choose(item)) return;
    const index = recent.indexOf(item.id);
    if (index>=0) recent.splice(index,1);
    recent.unshift(item.id);
    recent.splice(16);
    local.write("art-recent",recent);
  }
  function showArt(item) {
    if (!item) return;
    showExtra(dialog,item.label,`<div class="art-large">${graphic(item)}</div>
      ${item.klipy?klipyCredit(item)+`<button type="button" class="btn ghost" data-kp-star>${favorites.has(item.id)?"Quitar de favoritos":"☆ Guardar en favoritos"}</button>`:""}
      <button type="button" class="btn primary" data-reuse>Usar en mi mensaje</button>`);
    viewer(dialog,item);
    if (item.klipy) dialog.querySelector("[data-kp-star]").onclick=(e)=>{
      e.currentTarget.textContent=remote.toggle(item.id)?"Quitar de favoritos":"☆ Guardar en favoritos";
    };
    dialog.querySelector("[data-reuse]").onclick = () => { dialog.close(); select(item); };
  }
  function storyBar() {
    if (!active() || !enabled) return;
    const rows = [...stories.values()].sort((a,b) => Date.parse(b.created_at)-Date.parse(a.created_at));
    stick(() => {
      box.hidden = false;
      const html = `<button type="button" class="story-add" data-chat="art-create" data-id="historia" aria-label="Crear historia de 24 horas">
        <span>${icon("plus",18)}</span>${rows.length?"Mi historia":"Historia · 24 h"}</button>`+
        rows.map((s) => `<button type="button" data-chat="story" data-id="${esc(s.id)}" title="${esc(s.label)}">
        <span>${esc(s.name.slice(0,1))}</span><b>${esc(s.user_id===local.owner?"Vos":s.name)}</b></button>`).join("");
      if (box.dataset.items!==rows.map((s)=>s.id).join() || !box.children.length) {
        box.dataset.items=rows.map((s)=>s.id).join();
        box.innerHTML=html;
      }
    });
    clearTimeout(expiry);
    if (rows.length) expiry = setTimeout(expire,Math.max(1,Math.min(...rows.map((s)=>Date.parse(s.expires_at)))-Date.now()+10));
  }
  function expire() {
    let changed = false;
    for (const [id,s] of stories) if (Date.parse(s.expires_at)<=Date.now()) { stories.delete(id); changed=true; }
    if (viewing && !stories.has(viewing)) { dialog.close(); viewing=null; }
    if (changed) storyBar();
  }
  async function story(id) {
    expire();
    const s = stories.get(id);
    if (!s || !canShare()) return;

    const left = Math.max(1,Math.ceil((Date.parse(s.expires_at)-Date.now())/60000));
    showExtra(dialog,s.name,`<small>Disponible durante ${left>60?Math.ceil(left/60)+" h":left+" min"}</small>
      <div class="story-image">Cargando…</div><p>${esc(s.label)}</p>
      <div class="art-buttons">${s.user_id===local.owner?'<button type="button" class="btn ghost" data-remove>Borrar historia</button>':""}
      ${stories.size>1?'<button type="button" class="btn primary" data-next>Siguiente →</button>':""}</div>`,() => { if (viewing===id) viewing=null; });
    viewing = id;
    const target = dialog.querySelector(".story-image");
    const remove = dialog.querySelector("[data-remove]"), next = dialog.querySelector("[data-next]");
    if (next) next.onclick = () => {
      const ids = [...stories.keys()];
      story(ids[(ids.indexOf(id)+1)%ids.length]);
    };
    if (remove) remove.onclick = async () => {
      if (!confirm("¿Borrar esta historia para todos?")) return;
      const {error} = await db.from("chat_media").delete().eq("id",id);
      if (!active()) return;
      if (error) return toast("No se pudo borrar la historia.");
      change(null,{id});
    };
    const data = await readImage(id,true);
    expire();
    if (!active() || !target.isConnected || !stories.has(id)) return;
    if (!data) target.textContent="Historia no disponible.";
    else target.replaceChildren(Object.assign(new Image(),{src:data,alt:s.label}));
  }
  function change(row,old) {
    if (old?.id && !row?.id) {
      if (stories.delete(old.id)) { expire(); storyBar(); }
      return;
    }
    if (!row?.id) return;
    if (row.kind==="historia") {
      if (Date.parse(row.expires_at)>Date.now()) { stories.set(row.id,row); storyBar(); }
    } else library.set(row.id,row);
  }
  async function refresh() {
    const {data,error} = await db.from("chat_media").select("*").order("created_at",{ascending:false}).limit(500);
    if (!active() || error) return;
    stories.clear();
    for (const row of data) {
      if (row.kind==="historia") stories.set(row.id,row);
      else library.set(row.id,row);
    }
    expire();
    storyBar();
    for (const img of q(".chat-shell").querySelectorAll("img[data-chat-media]:not([src])")) observer?.observe(img);
  }
  function create(kind, initial) {
    if (!canShare()) return;
    const meme = kind==="meme";
    if (meme) kind="sticker";
    const gif = kind==="gif", sticker = kind==="sticker";
    const title = meme?"Crear meme familiar":gif?"Subir GIF":sticker?"Crear sticker":"Nueva historia";
    const text = meme?"Elegí una foto y escribí arriba y abajo. La imagen queda en la biblioteca familiar.":gif?"GIF de hasta 1,5 MB":sticker?"Elegí una foto y ajustá el recorte.":"Todo el grupo podrá verla durante 24 horas.";
    let img, data, rev = 0, busy = false;
    showExtra(dialog,title,`<small>${text}</small>
      <div class="art-input"><label class="btn ghost">${gif?"Elegir GIF":"Elegir foto"}<input type="file" accept="${gif?"image/gif":"image/*"}"></label>
      ${!gif&&state.photos.length?'<button type="button" class="btn ghost" data-album>Fotos del viaje</button>':""}</div>
      <div class="art-album" hidden></div><div class="art-preview" hidden>${gif?'<img alt="Vista previa">':'<canvas></canvas>'}</div>
      ${sticker?`<div class="art-adjust" hidden>
        <select aria-label="Forma" name="shape"><option value="circle">Círculo</option><option value="square">Redondeado</option><option value="cut">Quitar fondo liso</option><option value="meme" ${meme?"selected":""}>Meme</option></select>
        <label>Zoom <input type="range" name="zoom" min="1" max="4" step=".05" value="1"></label>
        <label>Horizontal <input type="range" name="x" value="50"></label>
        <label>Vertical <input type="range" name="y" value="50"></label></div>`:""}
      ${sticker?'<input name="top" aria-label="Texto superior" placeholder="Texto de arriba" maxlength="28" hidden>':""}
      <input name="label" aria-label="Texto" placeholder="${gif?"Nombre para buscarlo":sticker?"Texto del sticker (opcional)":"Contá algo (opcional)"}" maxlength="${sticker?28:120}">
      <small role="status"></small><button class="btn primary" type="button" data-publish disabled>${kind==="historia"?"Publicar por 24 horas":"Guardar en el grupo y usar"}</button>`,() => { img?.close?.(); rev++; });
    const find = (s) => dialog.querySelector(s);
    const form = (name) => find('[name="'+name+'"]');
    const file = find('[type="file"]'), preview = find(".art-preview"), album = find(".art-album");
    const submit = find("[data-publish]"), info = find('[role="status"]'), canvas = find("canvas");
    function draw() {
      if (sticker) {
        const layout=form("shape").value==="meme";
        form("top").hidden=!layout;
        preview.classList.toggle("art-meme",layout);
        form("label").placeholder=layout?"Texto de abajo":"Texto del sticker (opcional)";
      }
      if (img && !gif) renderPhoto(canvas,img,kind,form);
    }
    draw();
    async function prepare(source) {
      if (!source || busy) return;
      const seq=++rev;
      info.textContent="Preparando…";
      album.hidden = preview.hidden = submit.disabled = true;
      try {
        const blob = await source;
        if (seq!==rev || !active()) return;
        if (gif) {
          if (blob.size>1572864 || (await sniffFormat(blob)).kind!=="gif") throw new Error("Elegí un GIF de hasta 1,5 MB.");
          data = await asData(blob.slice(0,blob.size,"image/gif"));
          if (seq!==rev) return;
          const image = preview.querySelector("img");
          image.src = data;
          await image.decode();
          if (image.naturalWidth*image.naturalHeight>4000000) throw new Error("Elegí un GIF de menor resolución.");
        } else {
          const photo = await decodePhoto(blob);
          if (seq!==rev) { photo.close?.(); return; }
          img?.close?.(); img = photo;
          if (sticker) find(".art-adjust").hidden=false;
          draw();
        }
        if (seq!==rev) return;
        preview.hidden = submit.disabled = false;
        info.textContent = "";
      } catch (err) { if (seq===rev) info.textContent=err.message||"No se pudo abrir esa imagen."; }
    }
    if (initial) prepare(initial);
    file.onchange = () => prepare(file.files[0]);
    if (find("[data-album]")) find("[data-album]").onclick = () => {
      album.hidden = !album.hidden;
      if (!album.hidden) album.innerHTML = state.photos.map((p,i) => p.expense_id ? "" : `<button type="button" data-photo="${i}"><img ${photoAttrs(p)} alt="Foto ${i+1}" loading="lazy"></button>`).join("");
    };
    album.onclick = (e) => {
      const i=e.target.closest("[data-photo]")?.dataset.photo;
      if (i!=null) prepare(photoBlob(state.photos[i]));
    };
    if (sticker) for (const control of dialog.querySelectorAll("[name]")) control.oninput=draw;
    submit.onclick = async () => {
      if (busy || !active()) return;
      const caption=form("label").value.trim();
      const label = (sticker && form("shape").value==="meme" ? [form("top").value.trim(),caption].filter(Boolean).join(" · ") : caption) || (gif?"GIF familiar":sticker?"Sticker familiar":"Un momento del viaje");
      if (!gif) {
        data = canvas.toDataURL(sticker?"image/webp":"image/jpeg",.86);
        if (!sticker && data.length>690000) data=canvas.toDataURL("image/jpeg",.64);
      }
      busy = submit.disabled = true;
      info.textContent="Guardando…";
      const {data:result,error} = await db.rpc("chat_media_add",{p_kind:kind,p_label:label,p_data:data});
      if (!active()) return;
      if (error) {
        busy = submit.disabled = false;
        info.textContent = error.code==="P0001"?error.message:"No se pudo guardar la imagen. Intentá de nuevo.";
        return;
      }
      const row = Array.isArray(result) ? result[0] : result;
      change(row);
      if (!submit.isConnected) return;
      dialog.close();
      if (kind==="historia") toast("Historia publicada por 24 horas.",1800);
      else select(row);
    };
  }
  return {
    enable() { enabled=true; storyBar(); },
    change,refresh,expire,paintPicker,create,
    close:remote.close, share:remote.share,
    explore:(type,term,section)=>paintPicker("klipy",true,type,term,section),
    click(action,id,fallback) {
      if (action==="art-tab") paintPicker(id,true);
      if (action==="art-pick") select(library.get(id));
      if (action==="art-create") create(id);
      if (action==="story") story(id);
      if (action==="media-view") showArt(remote.get(id)||library.get(id)||fallback);
      if (action==="art-fav") {
        if (!favorites.delete(id)) favorites.add(id);
        local.write("art-fav",[...favorites]);
        paintPicker();
      }
    },
    destroy() {
      clearTimeout(expiry);
      remote.destroy();
      observer?.disconnect();
      images.disconnect();
      box.hidden=true;
      box.replaceChildren();
      q("#chat-emoji-results").replaceChildren();
      window.caches?.delete(cacheName).catch(()=>{});
    },
  };
}
