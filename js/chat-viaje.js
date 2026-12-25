import { state, ctx } from "./state.js";
import { esc, toast, utc, fmtDayShort } from "./util.js";
import { icon } from "./icons.js";
import { getName } from "./store.js";
import { showExtra } from "./chat-live.js";
import { photoAttrs } from "./fotos-cache.js";
import { prepareImage } from "./images.js";
import { batchLocator } from "./fotoloc.js";
import { clock } from "./media.js";
import { chatMap, liveCard } from "./chat-mapa.js";
import { groupPhotos, planFromChat } from "./viaje-auto.js";
import { tripChatReady } from "./memorias.js";

export function linkedPlan(m) {
  const matches=state.activities.filter((a)=>a.notes===m.body.trim());
  if (!matches.length) return;
  const {day}=planFromChat(m);
  return matches.find((a)=>a.day===day);
}

export function albumGroups(journey) {
  const byId=new Map(state.photos.map((p)=>[p.id,p]));
  return groupPhotos(journey.ids.map((id)=>byId.get(id)),state.activities);
}
export function tripAttachment(m) {
  const j=m.journey;
  if (!j) return "";
  if (j.type==="live") return liveCard(m.id,j.duration);
  if (j.type==="video") return `<button type="button" data-chat="watch-video" data-id="${esc(m.id)}" class="round-video" aria-label="Reproducir videomensaje">
    ${icon("play",38)}<strong>${clock(j.seconds)}</strong></button>`;
  if (j.type!=="album") return "";
  const groups=albumGroups(j);
  const n=groups.reduce((a,g)=>a+g.photos.length,0);
  return `<div class="trip-album" data-count="${n}">${groups.map((g)=>`<div class="trip-set">
    <strong>${esc(fmtDayShort.format(utc(g.day)))} · ${esc(g.label)}</strong>
    <div class="trip-grid">${g.photos.map((p)=>`<button type="button" data-chat="trip-photo" data-id="${esc(p.id)}" aria-label="Abrir foto de ${esc(g.label)}">
      <img ${photoAttrs(p)} alt="${esc(p.caption||"")}" loading="lazy" decoding="async"></button>`).join("")}</div>
    </div>`).join("")}${n===j.ids.length?"":"<small>Hay fotos que todavía no están disponibles.</small>"}</div>`;
}

// No interferir con el desplazamiento vertical, los enlaces o el gesto de responder.
export function longPressOptions(list) {
  let timer, held, suppress=0;
  function cancel(){clearTimeout(timer);held=null;}
  list.addEventListener("pointerdown",(e)=>{
    cancel();
    if (!e.isPrimary || e.button!==0 || e.target.closest("button,a,input,video,.trip-position")) return;
    const row=e.target.closest(".cmsg");
    if (!row?.querySelector(".chat-options")) return;
    held={x:e.clientX,y:e.clientY};
    timer=setTimeout(()=>{
      if (!row.isConnected) return;
      suppress=Date.now()+450;
      document.getSelection()?.removeAllRanges();
      row.querySelector(".chat-options")?.click();
      cancel();
    },520);
  });
  list.addEventListener("pointermove",(e)=>{if (held && Math.hypot(held.x-e.clientX,held.y-e.clientY)>10) cancel();});
  for(const type of ["pointerup","pointercancel","scroll","pointerleave"]) list.addEventListener(type,cancel);
  list.addEventListener("contextmenu",(e)=>{if (held || Date.now()<suppress) e.preventDefault();});
}

// Los controles nativos quedan recortados dentro de un círculo en varios teléfonos.
function videoControls(v,seconds) {
  const bar=document.createElement("div");
  bar.className="trip-player";
  bar.innerHTML=`<button type="button" class="btn ghost">Reproducir</button>
    <input type="range" min="0" max="${seconds}" step=".1" value="0" aria-label="Posición del video">
    <small>0:00</small>`;
  v.after(bar);
  const play=bar.querySelector("button"),slider=bar.querySelector("input"),time=bar.querySelector("small");
  function sync() {
    play.textContent=v.paused ? (v.ended ? "Repetir" : "Reproducir") : "Pausar";
    slider.max=Number.isFinite(v.duration) && v.duration>0 ? v.duration : seconds;
    slider.value=v.currentTime;
    time.textContent=clock(Math.floor(v.currentTime));
  }
  play.onclick=v.onclick=()=>{
    if (v.paused) v.play().catch(()=>toast("El video no está disponible."));
    else v.pause();
  };
  slider.oninput=()=>{v.currentTime=Number(slider.value);};
  v.ontimeupdate=v.onplay=v.onpause=v.onended=v.ondurationchange=sync;
  sync();
}

export function chatTrip({q,local,db,current,offline,postMessage,chat,clearReply}) {
  const active=()=>current(local);
  const dialog=q("#chat-extra");
  const visible=()=>chat.visible && !document.hidden;
  const ready=()=>{
    if (offline()) toast("Se necesita conexión para compartir.");
    else if (!tripChatReady()) toast("Falta activar «Viaje desde el chat» en Supabase.");
    else if (!getName()) toast("Completá tu nombre antes de enviar.");
    else return true;
    return false;
  };
  async function post(content,id=crypto.randomUUID(),body="",reply=null) {
    if (!active()) throw new Error("La cuenta cambió.");
    const {data,error}=await db.rpc("chat_trip_send",{p_id:id,p_name:getName(),p_body:body,p_reply:reply,p_content:content});
    if (error) throw error;
    const row=Array.isArray(data)?data[0]:data;
    if (active()) {
      postMessage(row);
      if (reply && chat.replyTo===reply) clearReply();
    }
    return row;
  }
  const maps=chatMap({q,local,db,active,visible,post});
  function plan(m) {
    if (!m?.body || m.kind!=="texto") return;
    const existing=linkedPlan(m);
    if (existing) return ctx.actions.openChatPlan(existing.id);
    ctx.actions.openActivity({...planFromChat(m,state.activities),fromChat:true});
  }
  function photos(files) {
    if (!ready()) return;
    if (files.length>10) return toast("Podés mandar hasta 10 fotos juntas. Elegí un grupo más chico.");
    const id=crypto.randomUUID(),reply=chat.replyTo;
    const items=files.map((file)=>({file,url:URL.createObjectURL(file),id:crypto.randomUUID()}));
    let cancelled=false;
    showExtra(dialog,`Álbum de ${files.length} fotos`,`<div class="trip-grid trip-preview">${items.map((p)=>`<img src="${p.url}" alt="Foto elegida">`).join("")}</div>
      <small>Las fotos van a la galería y se agrupan por día y lugar. El chat muestra un solo mensaje.</small>
      <textarea rows="2" placeholder="Comentario opcional" maxlength="1000" aria-label="Texto del álbum"></textarea>
      <small role="status"></small><button class="btn primary" type="button" data-send-album>Enviar álbum</button>`,
      ()=>{cancelled=true;items.forEach((p)=>URL.revokeObjectURL(p.url));});
    const button=dialog.querySelector("[data-send-album]"),status=dialog.querySelector("[role=status]"),caption=dialog.querySelector("textarea");
    const field=q("#chat-input"),before=field.value;
    caption.value=before;
    button.onclick=async()=>{
      button.disabled=true;
      caption.disabled=true;
      try {
        const locator=batchLocator();
        for (const [i,p] of items.entries()) {
          if (cancelled || !active()) return;
          if (p.done) continue;
          status.textContent=`Preparando foto ${i+1} de ${items.length}…`;
          const image=await prepareImage(p.file);
          await locator.fill(image);
          if (cancelled || !active() || !button.isConnected || !dialog.open) return;
          await ctx.store.addPhoto({...image,id:p.id,owner:local.owner});
          p.done=true;
        }
        if (cancelled || !active() || !dialog.open || !button.isConnected) return;
        const row=await post({type:"album",ids:items.map((p)=>p.id)},id,caption.value.trim(),reply);
        if (!active() || !row) return;
        if (before && field.value===before) {field.value="";field.dispatchEvent(new Event("input"));}
        if (button.isConnected) dialog.close();
        ctx.actions.refresh();
      } catch(e) {
        status.textContent=`${items.filter((p)=>p.done).length} fotos guardadas. ${e.message || "No se pudo enviar."}`;
        button.textContent="Reintentar";
        button.disabled=caption.disabled=false;
      }
    };
  }
  let camera=null;
  async function video() {
    if (!ready()) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast("Tu navegador no permite grabar video.");
    const id=crypto.randomUUID(), reply=chat.replyTo;
    const mime=["video/mp4","video/webm;codecs=vp8,opus","video/webm"].find((m)=>MediaRecorder.isTypeSupported(m));
    if (!mime) return toast("Tu navegador no admite video MP4 ni WebM.");
    const type=mime.split(";")[0];
    const path=local.owner+"/"+id+(type==="video/mp4"?".mp4":".webm");
    const chunks=[];
    let stream, recorder, start, timer, url, blob, seconds, dead=false, uploaded=false, busy=false, tooBig=false, total=0;
    function release() {
      clearInterval(timer);
      stream?.getTracks().forEach((t)=>t.stop());
      stream=null;
    }
    function close(){
      dead=true;
      if (recorder?.state==="recording") recorder.stop();
      release();
      if (url) {v.pause();URL.revokeObjectURL(url);}
      if (camera===close) camera=null;
    }
    showExtra(dialog,"Videomensaje",`<video autoplay muted playsinline class="round-video recording"></video>
      <small role="status">Preparando cámara y micrófono…</small>
      <button type="button" class="btn primary" data-record disabled>Mantené pulsado para grabar</button>
      <div class="video-review" hidden><button type="button" class="btn ghost" data-retake>Repetir</button>
      <button type="button" class="btn primary" data-send-video>Enviar video</button></div>`,close);
    camera=close;
    const v=dialog.querySelector("video"),hold=dialog.querySelector("[data-record]"),info=dialog.querySelector("[role=status]");
    const review=dialog.querySelector(".video-review"),send=dialog.querySelector("[data-send-video]");
    const valid=()=>!dead && active() && visible() && dialog.open && v.isConnected;
    dialog.querySelector("[data-retake]").onclick=()=>video();
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true,video:{facingMode:"user",width:{ideal:480},height:{ideal:480},frameRate:{ideal:24,max:30}}});
      if (!valid()) return close();
      v.srcObject=stream;
      v.muted=true;
      await v.play();
      if (!valid()) return close();
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:950000,audioBitsPerSecond:64000});
      hold.disabled=false;
      info.textContent="Hasta 60 segundos. Soltá para revisar antes de enviar.";
    } catch {
      release();
      info.textContent="No se pudo grabar. Revisá los permisos de cámara y micrófono.";
      return;
    }
    function finish(){
      if (recorder.state!=="recording") return;
      seconds=Math.min(60,Math.max(1,Math.ceil((performance.now()-start)/1000)));
      recorder.stop();
      release();
      hold.disabled=true;
    }
    recorder.ondataavailable=(e)=>{
      if (!e.data.size) return;
      total+=e.data.size;
      if (total>16777216) {tooBig=true;finish();} else chunks.push(e.data);
    };
    recorder.onstop=()=>{
      release();
      if (!valid()) return;
      hold.hidden=true;
      review.hidden=false;
      if (!seconds || tooBig || !chunks.length) {info.textContent="Video vacío o demasiado grande. Probá uno más corto.";send.disabled=true;return;}
      blob=new Blob(chunks,{type});
      url=URL.createObjectURL(blob);
      v.srcObject=null;
      v.autoplay=false;
      v.muted=false;
      videoControls(v,seconds);
      v.classList.remove("recording");
      v.src=url;
      info.textContent=clock(seconds)+" · Revisá el video antes de enviar.";
    };
    recorder.onerror=()=>{seconds=null; release();info.textContent="La grabación se interrumpió.";};
    function begin() {
      if (!valid() || recorder.state!=="inactive" || hold.disabled) return;
      start=performance.now();
      try {recorder.start(500);} catch {
        release();
        hold.hidden=send.disabled=true;
        review.hidden=false;
        info.textContent="No se pudo empezar a grabar. Volvé a intentarlo.";
        return;
      }
      info.textContent="Grabando · 0:00";
      hold.textContent="Soltá para terminar";
      timer=setInterval(()=>{
        const seconds=(performance.now()-start)/1000;
        info.textContent=`Grabando · ${clock(Math.floor(seconds))} / 1:00`;
        if (seconds>=60) finish();
      },100);
    }
    hold.onpointerdown=(e)=>{
      if (e.button!==0 || !e.isPrimary) return;
      e.preventDefault();
      hold.setPointerCapture(e.pointerId);
      begin();
    };
    hold.onpointerup=hold.onpointercancel=hold.onlostpointercapture=finish;
    hold.oncontextmenu=(e)=>e.preventDefault();
    hold.onkeydown=(e)=>{if ([" ","Enter"].includes(e.key)) {e.preventDefault();begin();}};
    hold.onkeyup=(e)=>{if ([" ","Enter"].includes(e.key)) finish();};
    send.onclick=async()=>{
      if (!valid() || !blob || busy) return;
      busy=send.disabled=dialog.querySelector("[data-retake]").disabled=true;
      info.textContent="Enviando video…";
      v.pause();
      try {
        if (!uploaded) {
          const {error}=await db.storage.from("chat-video").upload(path,blob,{contentType:type});
          if (error && !/duplicate|already exists/i.test(error.message)) throw error;
          uploaded=true;
        }
        if (!valid()) return;
        await post({type:"video",path,seconds},id,"",reply);
        if (valid()) dialog.close();
      } catch {
        info.textContent="No se pudo enviar. Tu video sigue listo para reintentar.";
        busy=send.disabled=false;
        if (valid()) dialog.querySelector("[data-retake]").disabled=false;
      }
    };
  }
  async function play(m) {
    if (m?.journey?.type!=="video") return;
    const {data,error}=await db.storage.from("chat-video").createSignedUrl(m.journey.path,300);
    if (!active() || !visible()) return;
    if (error || !data?.signedUrl) return toast("No se pudo abrir este videomensaje.");
    showExtra(dialog,m.name,`<video class="round-video" playsinline autoplay src="${esc(data.signedUrl)}"></video>
      <small data-caption>Videomensaje · ${clock(m.journey.seconds)}</small>`,()=>v.pause());
    const v=dialog.querySelector("video");
    // Los videomensajes son cuadrados y se ven en círculo; los de la cámara son apaisados o verticales y se ven enteros.
    v.onloadedmetadata=()=>v.classList.toggle("clip",Math.abs(v.videoWidth-v.videoHeight)>v.videoWidth*0.05);
    videoControls(v,m.journey.seconds);
    v.onerror=()=>{if(v.isConnected) dialog.querySelector("[data-caption]").textContent="Este navegador no puede reproducir el video.";};
  }
  // Vídeo grabado con la cámara de la app (camara.js). Reintentar con el mismo `id` no lo duplica.
  async function clip({blob,seconds,caption="",id=crypto.randomUUID()}) {
    if (!ready()) throw new Error("Ahora no se puede enviar el video.");
    if (blob.size>16777216) throw new Error("El video es demasiado grande. Graba uno más corto.");
    const type=blob.type.split(";")[0]==="video/mp4"?"video/mp4":"video/webm";
    const path=local.owner+"/"+id+(type==="video/mp4"?".mp4":".webm");
    const {error}=await db.storage.from("chat-video").upload(path,blob,{contentType:type});
    if (error && !/duplicate|already exists/i.test(error.message)) throw error;
    if (!active()) throw new Error("La cuenta cambió.");
    await post({type:"video",path,seconds},id,caption,chat.replyTo);
  }
  const interrupt=()=>{
    if (camera) {camera();dialog.close();}
    dialog.querySelector("video")?.pause();
  };
  const hidden=()=>{if(document.hidden) interrupt();};
  window.addEventListener("pagehide",interrupt);
  document.addEventListener("visibilitychange",hidden);
  return {plan,photos,video,clip,play,maps,live:()=>ready() && maps.choose(),interrupt,destroy(){
    interrupt();maps.destroy();
    window.removeEventListener("pagehide",interrupt);
    document.removeEventListener("visibilitychange",hidden);
  }};
}
