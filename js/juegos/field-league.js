import {getName} from '../store.js';
import {state,ctx} from '../state.js';
export const meta={id:'field-league',title:'Field League',emoji:'🌿',solo:true,lang:'en',blurb:'Creature expeditions, real-time battles and team arena'};
export const available=()=>true;
export const render=()=>'<p>Preparing Field League…</p><button class="btn" data-action="field-league-open">Open game</button>';
export const actions={'field-league-open':()=>enter()};
let instance,loading=false,token=0;
export async function enter(){
  if(instance||loading)return;
  const id=++token;loading=true;
  try{
    const {mount}=await import('./field-league/game.js');
    if(id!==token)return;
    instance=mount({name:getName(),uid:ctx.store?.user?.id||'demo',sb:state.member&&ctx.store?.mode==='supabase'?ctx.store.sb:null,exit(){state.game=null;ctx.actions.render();}});
  }catch(error){console.error(error);const label=document.querySelector('.game-field-league p');if(label)label.textContent='Unable to load the game. Try again.';}
  finally{if(id===token)loading=false;}
}
export function leave(){token++;loading=false;instance?.();instance=null;}
