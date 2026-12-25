import {riverInterface} from './geography.js';
import data from './tile-data.js';

// Regions remain in campaign order. Climate adjacency describes which biomes
// can meet directly; incompatible campaign links cross a neutral ecotone.
export const BIOME_NEIGHBORS={
 meadow:['marsh','coast','crag','ruins','hybrid'],
 marsh:['meadow','coast','ruins','hybrid'],
 coast:['meadow','marsh','crag','hybrid'],
 crag:['meadow','coast','volcano','frost','ruins','hybrid'],
 volcano:['crag','ruins'],
 frost:['crag'],
 ruins:['meadow','marsh','crag','volcano','hybrid'],
 hybrid:['meadow','marsh','coast','crag','ruins']
};
export function biomeRoute(from,to){
 if(from===to)return [from];
 const queue=[[from]],seen=new Set([from]);
 for(const route of queue)for(const next of BIOME_NEIGHBORS[route.at(-1)]||[]){
  if(seen.has(next))continue;
  const path=[...route,next];if(next===to)return path;
  seen.add(next);queue.push(path);
 }
 return [];
}
const climateBorder={meadow:'grass',marsh:'mud',coast:'sand',crag:'rock',volcano:'rock',frost:'snow',ruins:'rock',hybrid:'grass'};
// Shared interfaces are derived from the pair index and campaign seed.
// Both adjoining maps can generate independently and meet at the same road.
export function regionalSeam(seed,left,regions,height){
 const west=regions[Math.floor(left/3)].arena;
 const east=regions[Math.floor((left+1)/3)].arena;
 const route=biomeRoute(west,east);
 const center=route[Math.floor(route.length/2)]||west;
 const river=riverInterface(seed,left,height);
 return Array.from({length:height},(_,y)=>{
  if(y===0||y===height-1)return 'wall';
  if(y===16||y===17)return 'path';
  if(river&&y>=river.row&&y<river.row+river.width)return 'water';
  if(west==='coast'&&east==='coast'&&y>=24)return 'deep';
  if(route.length>2)return climateBorder[center];
  const band=(Math.imul(left+1,374761393)^Math.imul(Math.floor(y/4)+1,668265263)^seed)>>>0;
  return climateBorder[band%3===0?west:east];
 });
}
export function connectBiomeBorders(map,region,sector,regions,seed=map.seed){
 const current=regions[region].arena;
 const previous=region>0?biomeRoute(regions[region-1].arena,current):[];
 const next=region<regions.length-1?biomeRoute(current,regions[region+1].arena):[];
 map.biomeConnections={previous,next};
 const district=region*3+sector;
 map.seamCells=new Uint8Array(map.grid.length);
 for(const side of [-1,1]){
  const left=side===-1?district-1:district;
  if(left<0||left>=regions.length*3-1)continue;
  const seam=regionalSeam(seed,left,regions,map.height);
  for(let y=1;y<map.height-1;y++)for(let depth=1;depth<=(seam[y]==='path'?4:2);depth++){
   const x=side===-1?depth:map.width-1-depth;
   const i=y*map.width+x;
   if(depth>1&&(map.townCells?.[i]||map.sceneryReserved?.[i]))continue;
   if(seam[y]==='path'){
    // The seam itself is a dry landing. Preserve bridges on its approaches.
    if(depth<=2||!map.roadCells?.[i])map.grid[i]=depth>2&&['water','deep'].includes(map.grid[i])?'bridge':'path';
    map.roadCells[i]=1;if(depth===1)map.seamCells[i]=1;
   }else if(depth===1||!map.roadCells?.[i]){map.grid[i]=seam[y];if(depth===1)map.seamCells[i]=1;}
  }
 }
}
const family=name=>data.visualSurfaces?.[name]||name;
const cold=new Set(['ice','snow']),dry=new Set(['sand']),hot=new Set(['lava']);
export function terrainNeighbors(a,b){
 a=family(a);b=family(b);
 return !((cold.has(a)&&(dry.has(b)||hot.has(b)))||(cold.has(b)&&(dry.has(a)||hot.has(a)))||
  (hot.has(a)&&['grass','forest'].includes(b))||(hot.has(b)&&['grass','forest'].includes(a)));
}
export function enforceTerrainNeighbors(map){
 if(map.interior||map.gallery)return;
 const {width,height,grid}=map;
 // Only replace natural cells. A neutral rocky strip resolves harsh climate
 // edges while respecting roads, landmarks and survey travel puzzles.
 const protectedCell=i=>map.seamCells?.[i]||map.roadCells?.[i]||map.fieldBarrier?.[i]||map.townCells?.[i]||map.sceneryReserved?.[i];
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
  const i=y*width+x;
  for(const j of [i+1,i+width-1,i+width,i+width+1]){
   if(terrainNeighbors(grid[i],grid[j]))continue;
   if(!protectedCell(j))grid[j]='rock';else if(!protectedCell(i))grid[i]='rock';
  }
 }
}
const greenery=new Set(['grass','forest','mud']);
const dryGround=new Set(['sand','rock']);
const solidGround=new Set(['grass','forest','mud','sand','rock','snow','ice','ruins','path','tilefloor','woodfloor','carpet']);
const paved=new Set(['path','tilefloor','woodfloor','carpet','bridge','wall']);
const assetsToProp=new Map(Object.entries(data.environment.propVariants).flatMap(([base,assets])=>assets.map(id=>[id,base])));
const allowedProps={
 quicksand:['sand','mud'], 'mine-mouth':['rock','sand'],'cave-mouth':['rock','sand'],
 'fallen-log':['grass','forest','mud'],'fresh-stump':['grass','forest','mud'],stump:['grass','forest','mud'],
 'copper-deposit':['rock','sand'],'gold-deposit':['rock','sand'],'ore-stone':['rock','sand','grass','forest'],
 'ice-rock':['snow','ice','rock'],'sand-boulder':['sand','rock'],'waterfall':['rock','water','deep'],
 'reedclump':['grass','mud','sand'],'ore-winch':['rock','sand','ruins','grass']
};
function terrainAt(map,x,y){return map.grid?.[Math.floor(y)*map.width+Math.floor(x)];}
export function propPlacementAllowed(map,base,x,y){
 if(map.gallery)return true;
 const ground=family(terrainAt(map,x,y));
 if(!ground)return false;
 if(allowedProps[base])return allowedProps[base].includes(ground);
 if(base==='watermill'||base==='bank-pump'){
  if(!solidGround.has(ground))return false;
  const cx=Math.floor(x),cy=Math.floor(y);
  for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
   if(cx+dx<0||cx+dx>=map.width||cy+dy<0||cy+dy>=map.height)continue;
   if(['water','deep'].includes(map.grid[(cy+dy)*map.width+cx+dx]))return true;
  }
  return false;
 }
 return solidGround.has(ground);
}
export function featureAllowed(map,f){
 if(map.gallery)return true;
 const ground=family(terrainAt(map,f.x,f.y));
 if(!ground)return false;
 if(map.interior)return ['woodfloor','tilefloor','carpet'].includes(ground)&&!['tree','flowers','tuft','tallgrass'].includes(f.kind);
 if(f.kind==='tree'){
  if(greenery.has(ground))return true;
  if(ground==='snow')return map.id==='frost';
  if(ground==='sand')return ['coast','crag','volcano'].includes(map.id);
  if(ground==='rock')return false;
  return false;
 }
 if(['flowers','tuft','tallgrass'].includes(f.kind)||f.asset?.startsWith('veg-')){
  if(paved.has(ground))return false;
  if(greenery.has(ground))return true;
  if(ground==='snow')return f.asset?/snow|white|winter|lichen|dwarf-juniper/.test(f.asset):true;
  if(ground==='rock')return Boolean(f.asset&&/lichen/.test(f.asset));
  if(ground==='sand')return Boolean(f.asset&&/(grass-tuft|sawgrass|drygrass|marram|saltbush|succulent|seedling)/.test(f.asset)&&/dry|summer/.test(f.asset));
  return false;
 }
 if(f.kind==='stone')return greenery.has(ground)||dryGround.has(ground)||['snow','ice','ruins'].includes(ground);
 return propPlacementAllowed(map,f.base||assetsToProp.get(f.asset)||f.kind,f.x,f.y);
}

export function resourcePlacementAllowed(map,material,x,y){
 const ground=family(terrainAt(map,x,y));
 if(!ground||paved.has(ground))return false;
 // Deposits may be timber stacks, harvested supplies or naturally rooted
 // plants, depending on the substrate. Roads and paved plazas stay clear.
 return greenery.has(ground)||dryGround.has(ground)||['snow','ice','ruins'].includes(ground)||material==='water'&&ground==='water';
}
