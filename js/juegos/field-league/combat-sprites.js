import {COMBAT_ART,COMBAT_PAGES} from './combat-art.js';
const root=new URL('../../../img/field-league/combat/',import.meta.url);
const pages=new Map(),limit=7;
function imageFor(index){
 const name=COMBAT_PAGES[index];if(!name||typeof Image==='undefined')return null;
 if(pages.has(index)){const image=pages.get(index);pages.delete(index);pages.set(index,image);return image;}
 const image=new Image();image.decoding='async';image.src=new URL(name,root).href;pages.set(index,image);
 while(pages.size>limit)pages.delete(pages.keys().next().value);
 return image;
}
export function prefetchCombat(ids){
 for(const id of new Set(ids)){const entry=COMBAT_ART[id];if(!entry)continue;for(const phase of ['prep','active','impact'])if(entry[phase].length)imageFor(entry[phase][0][0]);}
}
export function drawCombatSprite(ctx,id,phase,progress,x,y,size,angle=0){
 const entry=COMBAT_ART[id],frames=entry?.[phase];if(!frames?.length)return false;
 const frame=frames[Math.min(frames.length-1,Math.max(0,Math.floor(progress*frames.length)))],image=imageFor(frame[0]);
 if(!image?.complete||!image.naturalWidth)return false;
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.translate(x,y);if(angle)ctx.rotate(angle);
 ctx.drawImage(image,frame[1],frame[2],entry.size,entry.size,-size/2,-size/2,size,size);ctx.restore();return true;
}
export function moveIconStyle(id){const entry=COMBAT_ART[id];return entry?`background-position:${entry.icon%21*5}% ${Math.floor(entry.icon/21)*100/30}%`:'';}
