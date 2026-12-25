import {ecologicalAge} from './ecology.js';
import tiles from './tile-data.js';
import {treeSpecies,treeAsset,forestStageAsset} from './environment.js';

// Crown sizes come from the native atlas. Coordinates are in world metres,
// and the extra vertical clearance accounts for the inclined 2.5D ground.
function crown(tree,sprite,scale=1,resource=false){
 const art=tiles.objects[sprite];
 const source=tiles.objects[art.source]||art;
 const feet=source.shadowFeet;
 const width=resource?2:feet?.length?Math.max(...feet.map(f=>f[6]-f[5]+1))/16:art.width/2;
 const height=resource?2:feet?.length?Math.max(...feet.map(f=>f[2]-f[4]+1))/16:art.height/2;
 return {x:tree.x,y:tree.y+(resource?2:0)/16,sprite,scale,width:width*scale,height:height*scale};
}
export function crownsOverlap(a,b){
 const horizontal=(a.width+b.width)*.44;
 const vertical=(a.height+b.height)*.49;
 return ((a.x-b.x)/horizontal)**2+((a.y-b.y)/vertical)**2<1;
}

// Cover and harvestable wood stay at their original gameplay coordinates. A
// decorative grove becomes a single tree when the larger canopy will not fit.
// The returned lookup is purely visual and retains the original feature refs.
export function arrangeForest(map){
 const visuals=new Map(),accepted=[];
 const fits=candidate=>accepted.every(other=>!crownsOverlap(candidate,other));
 const add=(feature,visual)=>{accepted.push(visual);visuals.set(feature,visual);};
 const wood=map.treeReservations||map.objects?.filter(o=>o.kind==='resource'&&o.material==='wood')||[];
 for(const tree of wood)accepted.push(crown(tree,'oak',1,true));
 const protectedTrees=new Set((map.cover||[]).filter(c=>c.feature.kind==='tree').map(c=>c.feature));
 const protectedCrowns=[...protectedTrees].map(tree=>({tree,visual:crown(tree,treeAsset(map,tree,treeSpecies(map,tree)))}));
 // Adjacent destructible obstacles keep their anchors and collision. Scale
 // both crowns symmetrically where their original silhouettes conflict.
 for(const entry of protectedCrowns){
  const compact=protectedCrowns.some(other=>other!==entry&&crownsOverlap(entry.visual,other.visual));
  add(entry.tree,compact?crown(entry.tree,entry.visual.sprite,.72):entry.visual);
 }

 for(const tree of map.features){
  if(tree.kind!=='tree'||protectedTrees.has(tree))continue;
  const index=Math.floor(tree.y)*map.width+Math.floor(tree.x);
  const burn=map.disturbance?.marks[index];
  const charred=burn===4;
  const species=treeSpecies(map,tree);
  const sprite=charred?'veg-dead-oak-burned-mature':treeAsset(map,tree,species);
  const age=map.ecology&&!tree.solid?ecologicalAge(map.seed,Math.floor(tree.x),Math.floor(tree.y),map.ecology.calendar.day):'adult';
  const stage=burn===6?'sprout':age==='adult'?'mature':age==='resting'?'old':age;
  const model=!charred&&map.ecology&&!tree.authored&&['sprout','young'].includes(stage)?forestStageAsset(map,tree,stage):null;
  const preferred=model||sprite;
  const fallback=sprite;
  const size=burn===6 ? .48 : {sprout:.38,young:.65,adult:1,old:1,resting:.8}[age];
  const nativeModel=preferred===model;
  let visual=crown(tree,preferred,nativeModel ? .78 : size);
  if(!fits(visual)&&nativeModel)visual=crown(tree,preferred,.64);
  if(!fits(visual)&&preferred!==fallback)visual=crown(tree,fallback,size);
  if(!fits(visual))visual=crown(tree,sprite,.85*size);
  if(fits(visual))add(tree,visual);
 }
 return visuals;
}
