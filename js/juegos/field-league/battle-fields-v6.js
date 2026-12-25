import {cellAt,fieldCells} from './arena.js';
import {materialForSurface,materialForObject} from './elemental-rules.js';
import {fieldContactV6,fieldInfoV6,nominalEnergy,terrainResult,WET_FIELDS} from './elemental-rules-v6.js';
import {fieldsAtCell,invalidateFieldIndex} from './battle-spatial.js';
import {clamp} from './rules.js';

const MAX_FIELDS=48,MAX_FIELD_CELLS=120;
const SPECIAL_FIELDS=new Set(['stone-baffle','prism-screen','anchor-snare','stealth-rock','spikes','toxic-spikes']);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export function rebuildDynamicV6(state){
 const map=state.arena,previous=map.dynamic||{},dynamic={};
 for(const field of state.fields){
  const kind=fieldInfoV6(field.kind)?.terrain;
  if(!kind||field.life<=0)continue;
  for(const index of field.cells||fieldCells(map,field.x,field.y,field.radius)){
   const base=map.grid[index];if(base==='wall'||!base)continue;
   if(field.kind==='cooled-rock'&&base!=='lava'&&previous[index]?.kind!=='lava'&&dynamic[index]?.kind!=='lava')continue;
   dynamic[index]={kind,until:state.time+field.life};
  }
 }
 let changed=Object.keys(previous).length!==Object.keys(dynamic).length;
 if(!changed)for(const index in dynamic)if(previous[index]?.kind!==dynamic[index].kind){changed=true;break;}
 if(changed)map.dynamicRevision=(map.dynamicRevision||0)+1;
 else map.dynamicRevision??=0;
 map.dynamic=dynamic;
 map.trainingBarriers=state.fields.filter(f=>f.kind==='stone-baffle'&&f.life>0);
 map.attackBarriers=state.fields.filter(f=>['stone-baffle','prism-screen'].includes(f.kind)&&f.life>0);
}

function conductor(state,index){
 const map=state.arena,base=cellAt(map,index%map.width+.5,Math.floor(index/map.width)+.5);
 if(['water','deep','metal'].includes(base))return true;
 if(fieldsAtCell(state,index).some(f=>WET_FIELDS.has(f.kind)))return true;
 return (map.reactiveCells?.get(index)||[]).some(o=>!o.destroyed&&(materialForObject(o)==='metal'||o.elemental?.kind==='soaked'));
}
// Conduct along connected water, wet objects and metal. An isolated discharge
// remains local; no dry tile short-circuits the connection.
function propagateShock(state,initial,energy){
 const map=state.arena,seen=new Set(),queue=[],limit=clamp(Math.round(3+energy*3),3,9);
 for(const index of initial)if(conductor(state,index)&&!seen.has(index)&&seen.size<80){seen.add(index);queue.push([index,0]);}
 if(!queue.length)return null;
 for(let i=0;i<queue.length;i++){
  const [index,depth]=queue[i];if(depth>=limit||seen.size>=80)continue;
  const x=index%map.width,y=Math.floor(index/map.width);
  for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
   const next=ny*map.width+nx;
   if(nx<1||ny<1||nx>=map.width-1||ny>=map.height-1||seen.has(next)||!conductor(state,next))continue;
   seen.add(next);queue.push([next,depth+1]);if(seen.size>=80)break;
  }
 }
 return [...seen];
}

export function addFieldV6(state,kind,x,y,radius,life,owner,moveId,options={},emit=()=>{}){
 if(!kind||kind==='grounded'||!Number.isFinite(x+y))return null;
 const energy=clamp(options.energy??1,.22,2.2);
 const map=state.arena,requested=options.cells||fieldCells(map,x,y,radius);
 if(!requested.length)return null;
 const conductive=kind==='shock'?propagateShock(state,requested,energy):null;
 // Keep incoming cells within the real arena. Deduplication happens once,
 // when a field is changed, rather than on every tick or drawing pass.
 const cells=[...new Set(conductive||requested)].filter(i=>map.grid[i]&&map.grid[i]!=='wall');
 if(!cells.length)return null;
 const canMerge=!SPECIAL_FIELDS.has(kind)&&!options.pilot&&!options.noMerge;
 const existing=canMerge&&state.fields.find(f=>f.life>0&&!f.pending&&!f.pilot&&f.kind===kind&&f.owner===owner&&Boolean(f.conductive)===Boolean(conductive)&&Math.max(energy,f.energy??1)/Math.min(energy,f.energy??1)<1.65&&distance(f,{x,y})<=1.7);
 const maxCells=conductive?80:MAX_FIELD_CELLS;
 if(existing){
  const combined=new Set(existing.cells||[]);
  const remainder=[];
  for(const index of cells){if(combined.has(index))continue;if(combined.size<maxCells)combined.add(index);else remainder.push(index);}
  existing.life=Math.max(existing.life,life);existing.energy=Math.max(existing.energy??1,energy);existing.radius=Math.max(existing.radius,radius);
  existing.cells=[...combined];existing.initialLife=Math.max(existing.initialLife||0,life);if(moveId)existing.moveId=moveId;
  invalidateFieldIndex(state);
  if(!options.batch)rebuildDynamicV6(state);
  // Additional cells remain affected rather than being silently truncated.
  if(remainder.length&&!conductive){
   const center=remainder[0],rx=center%map.width+.5,ry=Math.floor(center/map.width)+.5;
   addFieldV6(state,kind,rx,ry,radius,life,owner,moveId,{...options,cells:remainder,batch:options.batch,noMerge:true},emit);
  }
  return existing;
 }
 if(state.fields.length>=MAX_FIELDS){
  const index=state.fields.findIndex(f=>!f.pending&&!SPECIAL_FIELDS.has(f.kind));
  state.fields.splice(index<0?0:index,1);
 }
 const field={id:state.nextFieldId++,kind,x,y,radius,life,initialLife:life,owner,moveId,energy,pulse:0,cells:cells.slice(0,maxCells),revision:6,...(conductive?{conductive:true}:{}),...(options.pilot?{pilot:true}:{})};
 state.fields.push(field);if(['stone-baffle','prism-screen'].includes(kind))map.attackBarrierRevision=(map.attackBarrierRevision||0)+1;invalidateFieldIndex(state);
 if(!options.batch)rebuildDynamicV6(state);
 emit({type:'field',kind,x,y,radius,element:fieldInfoV6(kind)?.type,energy,power:Math.round(energy*75),move:moveId,owner,...(options.pilot?{pilotFx:true}:{})});
 // Very wide areas can be split deterministically into another field.
 if(cells.length>maxCells&&!conductive){
  const remainder=cells.slice(maxCells),center=remainder[0];
  addFieldV6(state,kind,center%map.width+.5,Math.floor(center/map.width)+.5,radius,life,owner,moveId,{...options,cells:remainder,noMerge:true},emit);
 }
 return field;
}
export function removeFieldCellsV6(state,field,indices){
 if(!indices.size)return;
 if(!field.cells){
  field.life=0;invalidateFieldIndex(state);return;
 }
 field.cells=field.cells.filter(index=>!indices.has(index));
 if(!field.cells.length)field.life=0;
 invalidateFieldIndex(state);
}
export function consumeFieldAtV6(state,field,x,y,radius){
 if(!field.cells){field.life=0;invalidateFieldIndex(state);rebuildDynamicV6(state);return;}
 const map=state.arena,removed=new Set();
 for(const i of field.cells)if(Math.hypot(i%map.width+.5-x,Math.floor(i/map.width)+.5-y)<=radius)removed.add(i);
 if(!removed.size){
  // An edge contact from a swept projectile can occur just outside a tile.
  let nearest=null,best=Infinity;
  for(const i of field.cells){const d=(i%map.width+.5-x)**2+(Math.floor(i/map.width)+.5-y)**2;if(d<best){best=d;nearest=i;}}
  if(nearest!==null&&best<=(radius+.71)**2)removed.add(nearest);
 }
 removeFieldCellsV6(state,field,removed);rebuildDynamicV6(state);
}

// Every impacted tile receives its own material decision. This prevents a
// projectile landing beside a river from setting the entire radius on fire,
// or a beam grazing ice from freezing its dry surroundings.
export function terrainImpactV6(state,move,x,y,owner,options={},emit=()=>{},markObject=()=>{}){
 const map=state.arena;
 if(!Number.isFinite(x+y))return null;
 const power=options.power??nominalEnergy(move);
 const energy=clamp(power/75,.22,2.2);
 const radius=options.radius??Math.min(move.shape==='area'?4.5:2.4,Math.max(.55,(move.radius||.5)*(move.shape==='area'?1:1.15)+.24*Math.sqrt(energy)));
 const cells=options.cells||fieldCells(map,x,y,radius);
 if(!cells.length)return null;
 const outputs=new Map(),consumed=new Map(),objects=new Map();
 const deposit=(kind,index)=>{
  if(!kind||kind==='grounded')return;
  if(!outputs.has(kind))outputs.set(kind,[]);
  const list=outputs.get(kind);if(!list.includes(index))list.push(index);
 };
 let grounded=false,main=null;
 for(const index of cells){
  const tx=index%map.width+.5,ty=Math.floor(index/map.width)+.5;
  if(!map.grid[index]||map.grid[index]==='wall')continue;
  const initial=revisedImpact(move,cellAt(map,tx,ty),power);
  const candidates=fieldsAtCell(state,index);
  let reaction=null,absorbed=false;
  for(const field of candidates){
   if(field.pending||field.life<=0||consumed.get(field)?.has(index))continue;
   if(move.type===18&&field.owner===owner&&field.kind!=='toxic-water'&&field.kind!=='wildfire')continue;
   const contact=fieldContactV6(move.type,field.kind,power,field.energy??1);if(!contact||!contact.field&&!contact.consume)continue;
   reaction=contact.field;absorbed||=Boolean(contact.stop);
   if(contact.consume){if(!consumed.has(field))consumed.set(field,new Set());consumed.get(field).add(index);}
   // Air and purification can remove multiple overlapping clouds. Other
   // material reactions select the first relevant layer, once per tile.
   if(move.type!==18&&move.type!==3)break;
  }
  let field=reaction||initial.field;
  if(!reaction&&options.pilotKind==='bulba-seeds'&&['growth','root-patch'].includes(field))field='bulba-seeds';
  if(!reaction&&options.pilotKind==='flame'&&['flame','wildfire','scorch'].includes(field)&&['earth','vegetation','wood','fabric'].includes(materialForSurface(cellAt(map,tx,ty))))field='flame';
  if(!reaction&&options.pilotKind==='wet'&&['wet','mud'].includes(field))field='wet';
  if(field==='grounded'){grounded=true;main??='grounded';}
  else if(field){deposit(field,index);main??=field;}
  if(initial.field==='cooled-rock'&&field==='steam')deposit('cooled-rock',index);
  for(const obj of map.reactiveCells?.get(index)||[])if(!obj.destroyed){
   const objectMove=absorbed?{...move,type:fieldInfoV6(field)?.type??move.type,power:Math.max(5,power*.45)}:{...move,power};
   objects.set(obj,objectMove);
  }
 }
 for(const [field,removed] of consumed)removeFieldCellsV6(state,field,removed);
 for(const [kind,indices] of outputs){
  const cx=indices.reduce((sum,i)=>sum+i%map.width+.5,0)/indices.length,cy=indices.reduce((sum,i)=>sum+Math.floor(i/map.width)+.5,0)/indices.length;
  const life=(fieldInfoV6(kind)?.life??2.8)*clamp(.62+energy*.40,.65,1.38)*(move.slug==='basic'?.7:1);
  addFieldV6(state,kind,cx,cy,radius,life,owner,move.id,{cells:indices,energy,batch:true,pilot:kind===options.pilotKind},emit);
 }
 for(const [object,objectMove] of objects)markObject(object,objectMove,owner);
 if(grounded&&move.type===13)emit({type:'effect',kind:'grounded',x,y,element:13,shape:'impact',radius:Math.min(1.1,radius),power,move:move.id});
 if(outputs.size||consumed.size)rebuildDynamicV6(state);
 return main;
}
function revisedImpact(move,surface,power){return terrainResult(move,materialForSurface(surface),power);}
