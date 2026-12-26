import { icon } from "./icons.js";
import { settings, setSetting, applyAppearance } from "./settings.js";
import { toast } from "./util.js";
import { decodePhoto, PHOTO_ACCEPT } from "./formatos.js";
import { effects, effectById, effectsAllowed, effectPlayer, entranceEffect, stickerEffect } from "./chat-effects.js";

const palettes=[
  ["app","Del sistema"],["lagoon","Laguna","#006b71","#1560ab","#e0f7f1","#8de7da"],
  ["berry","Frutilla","#af205b","#9939a1","#ffe0ed","#ff9fc7"],
  ["dusk","Atardecer","#ad390e","#b82052","#ffe3c4","#ffc283"],
  ["palms","Palmeras","#146349","#367234","#e2f4cb","#9de39b"],
  ["iris","Lavanda","#6334b4","#3c48a7","#ede4ff","#c9afff"],
  ["ink","Tinta","#253557","#35496c","#dfe7f4","#bfcef5"],
];
const walls=[["travel","Viaje"],["miami","Miami"],["waves","Olas"],["sky","Cielo"],["plain","Liso"],["pixel","Píxel"],["photo","Mi foto"]];
const fonts=[
  ["system","Sistema","var(--app-face, system-ui), sans-serif"],["round","Redonda","ui-rounded, 'Arial Rounded MT Bold', 'Trebuchet MS', Verdana, sans-serif"],
  ["book","Libro","Georgia, 'Times New Roman', serif"],["mono","Mono","ui-monospace, Menlo, Consolas, monospace"],
  ["pixel","Píxel","'Viaje Pixel', ui-monospace, monospace"],
];
// Aspecto de toda la app (no solo del chat): se guarda en los ajustes del dispositivo.
const styles=[["classic","Clásico","Como siempre"],["pixel","Pixel art","Letra, iconos y fondos de videojuego"]];
const defaults={palette:"app",wall:"travel",font:"system",size:16,bold:false,entry:true,stickers:true,effect:"auto",photo:""};
const inList=(list,id)=>list.some(([key])=>key===id);
export function cleanLook(raw) {
  const value={...defaults};
  if (!raw || typeof raw!=="object") return value;
  for (const [key,choices] of [["font",fonts],["wall",walls],["palette",palettes]]) {
    if (inList(choices,raw[key])) value[key]=raw[key];
  }
  for (const key of ["bold","entry","stickers"]) if (typeof raw[key]==="boolean") value[key]=raw[key];
  if (Number.isFinite(raw.size)) value.size=Math.min(24,Math.max(14,Math.round(raw.size)));
  if (effectById(raw.effect)) value.effect=raw.effect;
  if (typeof raw.photo==="string" && raw.photo.length<=380000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(raw.photo)) value.photo=raw.photo;
  if (value.wall==="photo" && !value.photo) value.wall=defaults.wall;
  return value;
}

function decorate(node,value) {
  const [, ,a,b,tint,dark]=palettes.find(([id])=>id===value.palette);
  const vars={
    "--look-face":fonts.find(([id])=>id===value.font)[2],
    "--look-size":value.size+"px","--look-weight":value.bold?"700":"400",
    "--look-photo":value.wall==="photo"?`url("${value.photo}")`:"",
    "--look-tint":a?`light-dark(${tint},color-mix(in srgb,${a} 29%,#091329))`:"",
    "--look-bubble":a?`linear-gradient(130deg,${a},${b})`:"",
    "--accent":a?`light-dark(${a},${dark})`:"",
    "--accent-ink":a?"white":"",
    "--accent-soft":a?`color-mix(in srgb,var(--accent) 13%,transparent)`:"",
    "--accent-glow":a?`color-mix(in srgb,var(--accent) 25%,transparent)`:"",
    "--grad":a?"var(--look-bubble)":"",
  };
  for (const [name,val] of Object.entries(vars)) node.style.setProperty(name,val);
  node.dataset.wall=value.wall;
  node.dataset.palette=value.palette;
  node.dataset.stickerMotion=value.stickers?"on":"off";
}

async function localPhoto(file) {
  const image=await decodePhoto(file);
  try {
    const w=image.naturalWidth||image.width, h=image.naturalHeight||image.height;
    const canvas=document.createElement("canvas");
    for (const edge of [1200,900,600]) {
      const scale=Math.min(1,edge/Math.max(w,h));
      canvas.width=Math.max(1,Math.round(w*scale));
      canvas.height=Math.max(1,Math.round(h*scale));
      canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
      const photo=canvas.toDataURL("image/jpeg",.78);
      if (photo.startsWith("data:image/jpeg;base64,") && photo.length<=380000) return photo;
    }
    throw new Error();
  } finally { image.close?.(); }
}

const pressed=on=>`aria-pressed="${on}"`;
const toggle=(key,title,checked)=>`<label class="look-switch">${title}<input type="checkbox" data-option="${key}" ${checked?"checked":""}></label>`;
function controls(tab,draft) {
  if (tab==="style") return `<strong>Estilo de toda la app</strong>
    <div class="look-styles">${styles.map(([id,title,text])=>`<button type="button" data-app-style="${id}" ${pressed(id===draft.style)}>
      <i class="look-mini" data-mini="${id}" aria-hidden="true"><b>Aa</b><u></u><u></u></i><b>${title}</b><span>${text}</span></button>`).join("")}</div>
    <small>Cambia el Plan, el Mapa, las Fotos, el Chat y los menús, solo en este dispositivo. Tus fotos se ven igual que siempre.</small>
    <small>¿Solo quieres la letra o el fondo? Están en «Texto» y en «Fondo».</small>`;
  if (tab==="text") return `<div class="look-field"><strong>Tamaño del texto</strong><output for="look-size">${draft.size} px</output></div>
    <div class="look-size"><span>A</span><input id="look-size" aria-label="Tamaño del texto" type="range" min="14" max="24" value="${draft.size}"><span>A</span></div>
    <strong>Tipografía</strong><div class="look-fonts">${fonts.map(([id,label,font])=>`<button type="button" data-font="${id}" ${pressed(id===draft.font)}><b style="font-family:${font}">Aa</b>${label}</button>`).join("")}</div>
    ${toggle("bold","Texto en negrita",draft.bold)}`;
  if (tab==="color") return `<div class="look-field"><strong>Color del chat</strong><span>${palettes.find(([id])=>id===draft.palette)[1]}</span></div>
    <div class="look-palette">${palettes.map(([id,title,a,b,tint])=>`<button type="button" data-palette-choice="${id}" aria-label="${title}" title="${title}" ${pressed(id===draft.palette)}
      style="--swatch:${a?`linear-gradient(135deg,${tint} 45%,${a} 46%,${b})`:"var(--grad)"}">${id===draft.palette?icon("check",18):""}</button>`).join("")}</div>
    <strong>Fondo</strong><div class="look-walls">${walls.map(([id,title])=>`<button type="button" data-background="${id}" ${pressed(id===draft.wall)}>
      <i class="look-sample" data-wall="${id}">${id==="photo"&&!draft.photo?icon("images",22):""}</i>${title}</button>`).join("")}</div>
    <input type="file" accept="${PHOTO_ACCEPT}" data-picture hidden>
    <div class="look-field">${draft.photo?'<button type="button" data-replace>Cambiar foto</button><button type="button" data-remove-photo>Quitar foto</button>':"<small>Tu fondo se guarda solo en este dispositivo.</small>"}</div>`;
  return `<div class="look-effects">
    <button type="button" data-effect="auto" ${pressed(draft.effect==="auto")}><span>${icon("sparkle",26)}</span>Sorpresa</button>
    ${effects.map(({id,name,hero})=>`<button type="button" data-effect="${id}" ${pressed(draft.effect===id)}><img src="${hero.src}" alt="">${name}</button>`).join("")}</div>
    <small>${effectsAllowed()?(draft.effect==="auto"?"Si el último mensaje es un sticker, verás su efecto. Si no, la app elige uno al azar.":"Elegí un efecto para entrar. Tocá un sticker en el chat para cambiar el suyo."):"Las animaciones están desactivadas en la app o en tu dispositivo."}</small>
    ${toggle("entry","Al abrir el chat",draft.entry)}
    ${toggle("stickers","Al enviar, recibir o abrir stickers",draft.stickers)}`;
}

export function chatStyle({local,root,current,stick,resize,latest}) {
  let value=cleanLook(local.read("look",null));
  const overrides=new Map(Object.entries(local.read("sticker-fx",{})||{}));
  const player=effectPlayer();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let dialog=null, lastEntry="", entranceTimer, lastPlay=-Infinity, entering=false;
  const host=root.querySelector(".chat-history");
  const active=()=>current(local)&&!root.hidden&&!document.hidden;
  const effectFor=item=>overrides.get(item.id) || stickerEffect(item);
  function stop() {
    clearTimeout(entranceTimer);
    entering=false;
    player.stop();
  }
  reduced.addEventListener?.("change",stop);
  decorate(root,value);
  function welcome() {
    if (!entering || !active()) return;
    stop();
    if (!value.entry || !effectsAllowed() || document.querySelector("dialog[open]")) return;
    const last=latest();
    const sticker=value.effect==="auto" && last?.kind==="sticker" ? last : null;
    lastEntry=overrides.get(sticker?.id) || entranceEffect(value.effect,sticker,lastEntry);
    if (lastEntry!=="none") player.play(host,lastEntry,{hero:sticker||true});
  }
  function enter(wait) {
    stop();
    entering=true;
    entranceTimer=setTimeout(welcome,wait?650:95);
  }
  function sent(item) {
    if (item?.kind!=="sticker" || !value.stickers || !active() || !effectsAllowed() || document.querySelector("dialog[open]")) return;
    const now=performance.now(), id=effectFor(item);
    if (id==="none" || now-lastPlay<1450) return;
    lastPlay=now;
    stop();
    player.play(host,id);
  }
  function viewer(box,item) {
    stop();
    const art=box.querySelector(".art-large");
    if (!art || item.kind!=="sticker" || !value.stickers || !effectsAllowed()) return;
    const row=document.createElement("div");
    row.className="look-viewer";
    row.innerHTML=`<label for="look-single">Efecto en este dispositivo</label>
      <select id="look-single">
      <option value="">Automático · ${effectById(stickerEffect(item)).name}</option>
      ${effects.map(e=>`<option value="${e.id}">${e.name}</option>`).join("")}
      <option value="none">Sin efecto</option></select>
      <button type="button" aria-label="Repetir efecto">${icon("sparkle",19)} Repetir</button>`;
    art.after(row);
    const select=row.querySelector("select"), replay=row.querySelector("button");
    select.value=overrides.get(item.id)||"";
    const play=()=>{
      replay.disabled=effectFor(item)==="none";
      player.play(art,effectFor(item),{small:true});
    };
    select.onchange=()=>{
      if (select.value) overrides.set(item.id,select.value);
      else overrides.delete(item.id);
      if (!local.write("sticker-fx",Object.fromEntries(overrides))) toast("El efecto durará hasta que cierres la app.");
      play();
    };
    replay.onclick=play;
    box.addEventListener("close",stop,{once:true});
    play();
  }

  function open() {
    if (!active() || dialog) return;
    stop();
    let draft={...value,style:settings.style},tab="effects",photoJob=0,previous=lastEntry,resetEffects=false;
    const sheet=document.createElement("dialog");
    dialog=sheet;
    sheet.className="chat-look";
    sheet.setAttribute("aria-labelledby","look-heading");
    sheet.innerHTML=`<header class="dialog-head"><h2 id="look-heading">Personalizar</h2>
        <button type="button" data-cancel class="icon-btn" aria-label="Cerrar sin guardar">${icon("x")}</button></header>
      <div class="look-preview" aria-label="Vista previa">
        <div class="look-chat"><p>¿Vamos a la playa?</p><p>¡Dale, ya salgo! 🤙</p></div>
        <button type="button" data-play>${icon("sparkle",16)} Probar</button>
      </div>
      <div class="look-tabs" role="group" aria-label="Personalización">
        <button type="button" data-tab="effects">Efectos</button><button type="button" data-tab="style">Estilo</button><button type="button" data-tab="color">Fondo</button><button type="button" data-tab="text">Texto</button>
      </div>
      <div class="look-options"></div><small role="status" hidden></small>
      <footer><button type="button" data-reset>Restablecer</button><button type="button" data-save class="btn primary">Guardar</button></footer>`;
    const q=selector=>sheet.querySelector(selector);
    const options=q(".look-options"), preview=q(".look-preview"), status=q("[role=status]");
    function note(msg) {
      status.hidden=!msg;
      status.textContent=msg;
    }
    function update(){
      decorate(preview,draft);
      const sample=q('[data-background="photo"] i');
      if (sample && draft.photo) sample.style.setProperty("--look-photo",`url("${draft.photo}")`);
      q("[data-play]").hidden=tab!=="effects" || !effectsAllowed();
    }
    function render(){
      for (const button of sheet.querySelectorAll("[data-tab]")) button.setAttribute("aria-pressed",String(button.dataset.tab===tab));
      const focus=document.activeElement;
      const restore=options.contains(focus)?[...options.querySelectorAll("button")].indexOf(focus):-1;
      options.innerHTML=controls(tab,draft);
      update();
      if (restore>=0) options.querySelectorAll("button")[restore]?.focus({preventScroll:true});
    }
    function demo(){
      previous=entranceEffect(draft.effect,null,previous);
      player.play(preview,previous,{hero:true,small:true});
    }
    options.oninput=event=>{
      if (event.target.id!=="look-size") return;
      draft.size=event.target.valueAsNumber;
      q("output").textContent=draft.size+" px";
      update();
    };
    options.onchange=async event=>{
      const input=event.target;
      if (input.dataset.option) {
        draft[input.dataset.option]=input.checked;
        if (input.checked && input.dataset.option==="entry") demo();
        else if (!input.checked) player.stop();
      }
      if (!input.matches("[data-picture]") || !input.files?.[0]) return;
      const job=++photoJob;
      note("Preparando la foto…");
      q("[data-save]").disabled=true;
      try {
        const photo=await localPhoto(input.files[0]);
        if (job!==photoJob || !sheet.open) return;
        draft.photo=photo;
        draft.wall="photo";
        note("");
        render();
      } catch {
        if (job===photoJob) note("No pude usar esta foto. Probá con otra imagen.");
      } finally {
        if (job===photoJob) q("[data-save]").disabled=false;
      }
    };
    sheet.onclick=event=>{
      const button=event.target.closest("button");
      if (!button) return;
      const d=button.dataset;
      if ("cancel" in d) return sheet.close();
      if ("play" in d) return demo();
      if ("save" in d) {
        const {style,...look}=draft;
        if (!local.write("look",look)) return note("Falta espacio en el dispositivo. Probá con un fondo sin foto.");
        if (resetEffects) {
          overrides.clear();
          local.write("sticker-fx",null);
        }
        value=look;
        if (style!==settings.style) setSetting("style",style);
        stick(()=>{decorate(root,value);resize();});
        sheet.close();
        return;
      }
      if ("replace" in d || d.background==="photo" && !draft.photo) return q("[data-picture]").click();
      if (d.tab) {tab=d.tab;options.scrollTop=0;}
      if (d.effect) {draft.effect=d.effect;draft.entry=true;}
      if (d.appStyle) {draft.style=d.appStyle;applyAppearance(draft.style);}
      if (d.font) draft.font=d.font;
      if (d.paletteChoice) draft.palette=d.paletteChoice;
      if (d.background) draft.wall=d.background;
      if ("removePhoto" in d) {
        draft.photo="";
        if (draft.wall==="photo") draft.wall="travel";
      }
      if ("reset" in d) {draft={...defaults,style:"classic"};applyAppearance(draft.style);resetEffects=true;options.scrollTop=0;}
      ++photoJob;
      q("[data-save]").disabled=false;
      note("");
      player.stop();
      render();
      if (d.effect) demo();
    };
    sheet.onclose=()=>{
      applyAppearance(); // si se cierra sin guardar vuelve el estilo de antes
      player.stop();
      sheet.remove();
      if (dialog===sheet) dialog=null;
    };
    document.body.append(sheet);
    render();
    sheet.showModal();
  }
  function leave(){
    stop();
    dialog?.close();
  }
  return {enter,welcome,leave,stop,sent,viewer,open,
    destroy(){
      leave();
      reduced.removeEventListener?.("change",stop);
      decorate(root,defaults);
      delete root.dataset.wall;
      delete root.dataset.palette;
      delete root.dataset.stickerMotion;
    }
  };
}
