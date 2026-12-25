import {WATER_KIND} from './hydrology.js';
import {environmentHash,plantAsset,ambientProp} from './environment.js';
import {featureAllowed} from './generation-rules.js';
import {localBiome} from './ecology.js';
import {indexFieldObjects} from './spatial.js';
import {RENDER_TILES} from './render-chunks.js';

// Smooth, seeded vegetation districts instead of independent four-cell patches.
// Their scale is intentionally larger than the camera's immediate foreground.
function landscapeDensity(seed,x,y){
 const span=12,gx=Math.floor(x/span),gy=Math.floor(y/span);
 const smooth=t=>t*t*(3-2*t),u=smooth(x/span-gx),v=smooth(y/span-gy);
 const value=(a,b)=>environmentHash(seed,a,b,839)%100;
 const a=value(gx,gy)*(1-u)+value(gx+1,gy)*u;
 const b=value(gx,gy+1)*(1-u)+value(gx+1,gy+1)*u;
 return a*(1-v)+b*v;
}

function decorationAt(map,occupied,x,y){
 const index=y*map.width+x,ground=map.grid[index],bank=map.hydrology.bank[index];
 const garden=Boolean(map.townCells?.[index])&&['grass','forest'].includes(ground);
 if(map.roadCells?.[index]||map.townCells?.[index]&&!garden||map.habitatCells?.[index]||map.blocked?.[index]||
    map.fieldBarrier?.[index]||map.sceneryReserved?.[index]||map.seamCells?.[index])return null;
 const hash=environmentHash(map.seed,x,y,693);
 const shaded=(map.ecology?.canopy?.[index]||0)>=32;
 const cluster=landscapeDensity(map.seed,x,y);
 const roadside=[x>0?index-1:-1,x+1<map.width?index+1:-1,index-map.width,index+map.width].some(i=>map.roadCells?.[i]);
 const byWater=Boolean(bank)&&hash%(cluster<55?3:7)===0;
 // Authored districts and developed plots can keep their own landscaping.
 const scenery=!garden&&!map.authoredProps&&hash%(roadside?41:83)===0;
 const density=cluster<35?(shaded?2:3):cluster<65?(shaded?3:5):cluster<80?10:24;
 const spacing=garden?(cluster<60?6:12):map.authoredProps?(roadside?6:Math.max(4,density)):roadside?Math.min(6,density):density;
 if(!byWater&&!scenery&&hash%spacing!==0)return null;
 const nearby=occupied(x+.5,y+.5,2.5);
 if(nearby.some(o=>Math.hypot(o.x-x-.5,o.y-y-.5)<o.radius))return null;
 if(scenery&&!byWater){
  const prop=ambientProp(map,x+.5,y+.65,hash>>>8);
  if(prop)return prop;
 }
 const biome=localBiome(map,x,y);
 if(!biome)return null;
 let base;
 if(ground==='rock')base='lichen';
 else if(ground==='sand')base=['marram','saltbush','grass-tuft'][(hash>>>8)%3];
 else if(byWater){
  const plants=ground==='snow'?['snow-grass']:bank===WATER_KIND.ocean?['sawgrass','grass-tuft','seedling']:bank===WATER_KIND.marsh?['reedclump','sedge','cattail']:['grass-tuft','reedclump','wildgrass'];
  base=plants[(hash>>>8)%plants.length];
 }else if(garden){
  const plants=['tiny-bloom','white-bloom','green-sprout','round-shrub','grass-tuft'];
  base=plants[(hash>>>8)%plants.length];
 }else{
  const plants=(shaded||nearby.some(o=>o.kind==='tree'))&&['forest','grass','mud'].includes(ground)?['fernbush','moss-sprout','moss-bush']:biome.plants;
  if(!plants.length)return null;
  base=plants[(hash>>>8)%plants.length];
 }
 const tuft={kind:'tuft',x:x+.5+((hash>>>16)%5-2)*.055,y:y+.6+((hash>>>20)%5)*.05,variant:hash%5,scale:(shaded?.53:.59)+(hash%6)*.055};
 tuft.asset=plantAsset(map,tuft,base);
 if(featureAllowed(map,tuft))return tuft;
 if(['sand','rock','snow','ruins'].includes(ground)){
  const rocks=ground==='snow'?['scenery-ice-rock-original','pebbles']:ground==='sand'?['scenery-stone-pile-original','pebbles']:['scenery-ore-stone-original','scenery-rubble-original','pebbles'];
  const stone={...tuft,kind:'stone',asset:rocks[(hash>>>8)%rocks.length],scale:.45+(hash%4)*.07};
  if(featureAllowed(map,stone))return stone;
 }
 return null;
}

export function createDecoration(map,pending=[]){
 // A fixed snapshot makes placements independent of who happens to wander past
 // when a fragment loads. Story, resources and collision use their own data.
 const occupied=indexFieldObjects([
  ...[...map.objects,...pending].map(({x,y})=>({x,y,radius:1.3})),
  ...map.features.map(({x,y,kind})=>({x,y,kind,radius:kind==='tree'?.75:1}))
 ]);
 const fragments=new Map(),limit=16;
 function fragment(x,y){
  if(x<0||y<0||x>=map.width||y>=map.height)return [];
  const left=Math.floor(x/RENDER_TILES)*RENDER_TILES,top=Math.floor(y/RENDER_TILES)*RENDER_TILES;
  const key=left+':'+top;
  const previous=fragments.get(key);
  if(previous){fragments.delete(key);fragments.set(key,previous);return previous;}
  const contents=[];
  for(let row=top;row<Math.min(top+RENDER_TILES,map.height);row++)
   for(let col=left;col<Math.min(left+RENDER_TILES,map.width);col++){
    const feature=decorationAt(map,occupied,col,row);
    if(feature)contents.push(feature);
   }
  if(fragments.size>=limit)fragments.delete(fragments.keys().next().value);
  fragments.set(key,contents);
  return contents;
 }
 function near(x,y,radius){
  const contents=[];
  const left=Math.max(0,Math.floor((x-radius)/RENDER_TILES)*RENDER_TILES);
  const top=Math.max(0,Math.floor((y-radius)/RENDER_TILES)*RENDER_TILES);
  for(let row=top;row<=y+radius;row+=RENDER_TILES)
   for(let col=left;col<=x+radius;col+=RENDER_TILES)
    for(const feature of fragment(col,row))
     if(Math.hypot(feature.x-x,feature.y-y)<radius)contents.push(feature);
  return contents;
 }
 return {fragment,near,get count(){return fragments.size;}};
}
