import {COLORS} from './rules.js';
import {moveIconStyle} from './combat-sprites.js';
const icons = [
 '<path d="M8 46Q9 29 27 30T48 10M14 49Q24 42 36 44T53 28" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
 '<path d="M10 48Q5 10 53 8Q55 48 10 48Z" fill="currentColor"/><path d="M10 48L43 18" stroke="#24463a" stroke-width="3"/>',
 '<path d="M32 9Q52 25 48 42Q44 55 32 55Q16 55 16 39Q16 26 32 9Z" fill="currentColor"/><path d="M32 15V43" stroke="#24463a" stroke-width="3"/><path d="M5 20L11 27M53 18L59 11M53 49L59 55" stroke="currentColor" stroke-width="3"/>',
 '<circle cx="32" cy="32" r="12" fill="currentColor"/><path d="M32 4V16M32 48V60M4 32H16M48 32H60M12 12L21 21M43 43L52 52M12 52L21 43M43 21L52 12" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>'
];
const fireIcons=[
 '<path d="M9 17L26 34L13 49L7 30ZM55 17L38 34L51 49L57 30Z" fill="currentColor"/><path d="M32 7L40 24L32 33L24 24Z" fill="#ffe8a3"/>',
 '<path d="M13 40Q10 25 27 16L25 31Q39 25 43 8Q57 27 49 43Q43 57 30 55Q17 54 13 40Z" fill="currentColor"/>',
 '<path d="M32 3L39 21L55 9L49 28L62 32L45 39L53 55L35 47L27 62L26 45L8 54L16 36L2 29L22 24L15 8L30 21Z" fill="currentColor"/><circle cx="32" cy="32" r="8" fill="#fff1b9"/>',
 '<path d="M5 25L20 14L27 20L40 9L38 21L59 15L51 27L62 32L51 37L59 49L38 43L40 55L27 44L20 50L5 39Z" fill="currentColor"/><path d="M7 29H54V35H7Z" fill="#fff4bf"/>'
];
const waterIcons=[
 '<path d="M6 28Q23 20 38 25L58 14L49 32L58 50L38 39Q23 44 6 36Z" fill="currentColor"/><path d="M7 32H48" stroke="#e6fbff" stroke-width="4"/>',
 '<circle cx="20" cy="34" r="12" fill="currentColor"/><circle cx="43" cy="24" r="10" fill="currentColor"/><circle cx="42" cy="48" r="7" fill="currentColor"/><circle cx="17" cy="30" r="3" fill="#e9fbff"/>',
 '<path d="M55 25C43 5 12 6 8 29C3 49 34 62 49 43C61 24 29 14 21 30C16 41 38 48 41 34" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>',
 '<path d="M5 25Q22 10 38 21L60 8L52 30L61 51L38 40Q20 49 5 39Z" fill="currentColor"/><path d="M6 31H54" stroke="#e7faff" stroke-width="7"/>'
];
export function abilityButtons(actor, profile){
 const fire=actor.pilot==='charmander',water=actor.pilot==='squirtle',signature=Boolean(actor.pilot);
 const glyphs=fire?fireIcons:water?waterIcons:icons;
 return glyphs.map((icon,index)=>{
  const slot=index+1,move=profile(actor,slot),color=COLORS[move?.type]||'#d0d8d1';
  const art=signature?'<svg class="fl-ability-icon" viewBox="0 0 64 64" aria-hidden="true">'+icon+'</svg>':move?'<span class="fl-move-icon fl-practice-move-icon" style="'+moveIconStyle(move.id)+'"></span>':'';
  return '<button type="button" class="fl-pilot-ability '+(fire?'fl-fire-ability ':water?'fl-water-ability ':'')+(slot===4?'fl-ultimate':'')+'" '+(!signature?'style="--ring:'+color+';color:'+color+'" ':'')+(!move?'disabled ':'')+'data-hold="p0-'+slot+'" data-power="0-'+slot+'" aria-label="'+(move?.name||'Empty')+'" title="'+(move?.name||'Empty')+' · '+slot+'"><svg class="fl-ability-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" pathLength="100"/><circle class="fl-ability-progress" cx="32" cy="32" r="29" pathLength="100"/></svg>'+art+'<kbd class="fl-ability-key">'+slot+'</kbd></button>';
 }).join('');
}
export function practiceControls(actor,profile){
 const stick=(kind,label)=>'<div class="fl-joystick" data-fl-stick="'+kind+'" aria-label="'+label+'"><span></span></div>';
 const dash='<button type="button" class="fl-pilot-dash" data-hold="dodge0" aria-label="Dash (Shift)" title="Dash · Shift"><svg class="fl-ability-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" pathLength="100"/><circle class="fl-ability-progress" cx="32" cy="32" r="29" pathLength="100"/></svg><svg viewBox="0 0 32 32" class="fl-ability-icon" aria-hidden="true"><path d="M4 9h13l-4-4M4 16h24l-7-7M4 23h13l-4 4" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><kbd class="fl-ability-key">⇧</kbd></button>';
 return stick('move','Movement joystick')+dash+'<div class="fl-pilot-powers">'+abilityButtons(actor,profile)+'</div>';
}
export function createPracticeSticks(){
 const active=new Map(),vectors={move:{x:0,y:0}};
 function move(ev){
  const s=active.get(ev.pointerId);if(!s)return false;
  const radius=s.rect.width*.32,dx=(ev.clientX-s.rect.left-s.rect.width/2)/radius,dy=(ev.clientY-s.rect.top-s.rect.height/2)/radius;
  const mag=Math.hypot(dx,dy),scale=mag>.12?Math.min(1,mag)/mag:0;
  const v={x:dx*scale,y:dy*scale};
  s.node.style.setProperty('--joy-x',v.x*radius+'px');s.node.style.setProperty('--joy-y',v.y*radius+'px');
  vectors.move=v;
  return true;
 }
 function end(id){
  const s=active.get(id);if(!s)return;
  active.delete(id);s.node.style.removeProperty('--joy-x');s.node.style.removeProperty('--joy-y');
  vectors.move={x:0,y:0};
 }
 return {
  begin(node,ev){const kind=node.dataset.flStick;if([...active.values()].some(s=>s.kind===kind))return;active.set(ev.pointerId,{kind,node,rect:node.getBoundingClientRect()});try{node.setPointerCapture(ev.pointerId);}catch{}move(ev);},
  move,end,
  clear(){for(const id of active.keys())end(id);},
  movement(){return vectors.move;}
 };
}
