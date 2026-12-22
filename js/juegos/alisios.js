import {ctx,state} from "../state.js";
import {getName} from "../store.js";
export const meta={id:"alisios",title:"Alisios",emoji:"🛩️",solo:true,blurb:"Campaña planetaria · Misiones de 10–30 minutos y maratones de 100 oleadas · Estrategia cooperativa para 1–4 pilotos"};
export const available=()=>true;
export const render=()=>'<p>Preparando la expedición…</p><button class="btn" data-action="alisios-open">Abrir Alisios</button>';
export const actions={"alisios-open":enter};
let instance,token=0;
export async function enter(){
  if(instance)return;
  const id=++token;
  try{
    const {mount}=await import("./alisios/juego.js");
    if(id!==token)return;
    instance=mount({
      sb:state.member&&ctx.store?.mode==="supabase"?ctx.store.sb:null,
      uid:ctx.store?.user?.id||"demo",name:getName(),
      exit(){state.game=null;ctx.actions.render();},
    });
  }catch(err){
    console.error(err);
    const label=document.querySelector(".game-alisios p");
    if(label)label.textContent="No se pudo abrir Alisios. Revisá la conexión y volvé a intentar.";
  }
}
export function leave(){token++;instance?.();instance=null;}
