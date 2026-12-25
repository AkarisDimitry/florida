import {RENDER_TILES} from './render-chunks.js';

// Layout reserves positions sector-wide to preserve links and save IDs. The
// render and interaction layers instantiate those reservations by fragment.
export function streamFieldEntities(map,{pending=[],playtime=0}={}){
 const fixed=[],placements=[],ordered=[];
 const buckets=new Map(),loaded=new Map(),byId=new Map(),cooldowns=new Map();
 const keyOf=(x,y)=>Math.floor(x/RENDER_TILES)+':'+Math.floor(y/RENDER_TILES);
 for(const object of [...map.objects,...pending]){
  if(object.kind!=='resource'&&(object.kind!=='wild'||object.tracked)){
   ordered.push({fixed:fixed.length});fixed.push(object);continue;
  }
  const key=keyOf(object.x,object.y);
  if(!buckets.has(key))buckets.set(key,[]);
  ordered.push({placement:placements.length});
  buckets.get(key).push(placements.length);
  if(object.readyAt>playtime)cooldowns.set(object.id,object.readyAt);
  byId.set(object.id,key);
  const {x,y,id,kind,name,material,visualScale,species}=object;
  placements.push([x,y,id,kind,name,material,visualScale,species,object.yield]);
 }
 function fragment(x,y){
  const key=keyOf(x,y),previous=loaded.get(key);
  if(previous)return previous;
  const rows=buckets.get(key)||[];
  const objects=rows.map(index=>{
   const [x,y,id,kind,name,material,visualScale,species,amount]=placements[index];
   if(cooldowns.has(id))return null;
   const object={x,y,id,kind,name};
   if(kind==='resource'){object.material=material;object.visualScale=visualScale;}
   else object.species=species;
   if(amount!==undefined)object.yield=amount;
   return object;
  }).filter(Boolean);
  loaded.set(key,objects);
  return objects;
 }
 function* fragmentOrigins(left,top,right,bottom){
  const x0=Math.max(0,Math.floor(left/RENDER_TILES)),y0=Math.max(0,Math.floor(top/RENDER_TILES));
  const x1=Math.min(Math.ceil(map.width/RENDER_TILES)-1,Math.floor(right/RENDER_TILES));
  const y1=Math.min(Math.ceil(map.height/RENDER_TILES)-1,Math.floor(bottom/RENDER_TILES));
  for(let row=y0;row<=y1;row++)for(let col=x0;col<=x1;col++)
   yield [col*RENDER_TILES,row*RENDER_TILES];
 }
 map.residentObjects=fixed;
 map.entityFragments={fragment,
  rectangle(left,top,right,bottom){
   const objects=[];
   for(const [x,y] of fragmentOrigins(left,top,right,bottom))objects.push(...fragment(x,y));
   return objects;
  },
  reservedNear(x,y,radius){
   for(const [left,top] of fragmentOrigins(x-radius,y-radius,x+radius,y+radius)){
    for(const index of buckets.get(keyOf(left,top))||[]){
     const [px,py,,kind]=placements[index];
     if(kind==='resource'&&Math.hypot(px-x,py-y)<radius)return true;
    }
   }
   return false;
  },
  deplete(id,readyAt){
   if(!byId.has(id))return false;
   cooldowns.set(id,readyAt);loaded.delete(byId.get(id));return true;
  },
  update(now){
   for(const [id,readyAt] of cooldowns)if(now>=readyAt){
    cooldowns.delete(id);loaded.delete(byId.get(id));
   }
  },
  get count(){return loaded.size;}
 };
 Object.defineProperty(map,'nextResourceAt',{
  enumerable:true,get(){return Math.min(map.nextSolidResourceAt,...cooldowns.values());}
 });
 Object.defineProperty(map,'objects',{
  configurable:true,enumerable:true,get(){
   return ordered.map(entry=>{
    if(entry.fixed!==undefined)return fixed[entry.fixed];
    const [x,y]=placements[entry.placement],objects=fragment(x,y);
    return objects.find(object=>object.id===placements[entry.placement][2]);
   }).filter(Boolean);
  }
 });
}
export function residentObjects(map){return map.residentObjects||map.objects||[];}
export function entitiesNear(map,x,y,radius){
 return map.entityFragments?.rectangle(x-radius,y-radius,x+radius,y+radius)||[];
}
