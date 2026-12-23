import {ctx,state} from "../state.js";
import {getName} from "../store.js";
import {prepareAssets} from "./alisios/descarga.js";
export const meta={id:"alisios",title:"Alisios",emoji:"🛩️",solo:true,blurb:"Defensa planetaria · Expediciones, maratón y Endless · 1–4 pilotos"};
export const available=()=>true;
export const render=()=>'<p>Preparando la expedición…</p><button class="btn" data-action="alisios-open">Abrir Alisios</button>';
export const actions={"alisios-open":()=>enter(),"alisios-open-stream":()=>enter(true)};
let instance,token=0,controller=null;
export async function enter(stream=false){
  if(instance||controller)return;
  const id=++token;
  try{
    controller=new AbortController();
    if(!stream)await prepareAssets(controller.signal,(done,total)=>{const label=document.querySelector(".game-alisios p");if(label)label.textContent=`Descargando Alisios para jugar sin conexión · ${Math.floor(done/total*100)} % (${done}/${total})`;});
    const {mount}=await import("./alisios/juego.js");
    if(id!==token)return;
    instance=mount({
      sb:state.member&&ctx.store?.mode==="supabase"?ctx.store.sb:null,
      uid:ctx.store?.user?.id||"demo",name:getName(),
      exit(){state.game=null;ctx.actions.render();},
    });
  }catch(err){
    if(id!==token)return;
    controller?.abort();
    console.error(err);
    const label=document.querySelector(".game-alisios p");
    if(label){
      label.textContent=err.name==="QuotaExceededError"?"El navegador no pudo guardar todo el juego. Podés abrirlo usando la conexión disponible.":"No se pudo abrir Alisios. Revisá la conexión y volvé a intentar.";
      if(err.name==="QuotaExceededError"&&!document.querySelector('[data-action="alisios-open-stream"]')){
        const button=document.createElement("button");button.type="button";button.className="btn";button.dataset.action="alisios-open-stream";button.textContent="Jugar con conexión";label.after(button);
      }
    }
  }finally{if(id===token)controller=null;}
}
export function leave(){token++;controller?.abort();controller=null;instance?.();instance=null;}
