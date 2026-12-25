import {elementalEnabled} from './elemental-rules.js';
import {battleRockSprite,drawBattleRock} from './battle-rock-art.js';
import {drawActorConditions,drawObjectCondition} from './elemental-status-art.js';
import {beginElementalFrame,flushElementalFrame,collectBattleLights,drawElementalLightPools,drawElementalGroundLights,spriteIllumination,drawTechniqueCue} from './elemental-vfx.js';
import {concealedByPlants,drawPracticePlant,drawPlantProgress,drawPlantBursts} from './practice-environment.js';
import {drawBulbasaurGround,drawBulbasaurEffects,drawPracticeLighting,drawPracticeMobility,practiceShake,drawSolarLitSprite,drawCommonBeams} from './bulbasaur-effects.js';
import {drawCombatSprite} from './combat-sprites.js';
import {combatVisible} from './battle.js';
import {residentObjects} from './entity-fragments.js';
import {createFaunaSightings} from './encounters.js';
import {reliefShade} from './geography.js';
import {indexFieldObjects} from './spatial.js';
import {renderChunks,viewRectangle,intersectsView,rasterCache,adaptiveDetail} from './render-chunks.js';
import {drawWaterTile,waterColor,WATER_KIND,tideLevel,shoreIntensity} from './hydrology.js';
import {SPECIES,COLORS,clamp,moveProfile} from './rules.js';
import {cellAt} from './arena.js';
import {terrainTile,groundReady,groundState,PALETTES,tileCanvas,drawEdges,drawScenerySprite,drawFurniture,drawBuilding,drawPerson,drawTrainer,drawResource,drawPrefab,drawHabitatGrass,prefabImage,resourceAsset,trainerImage,personImage,LIQUID_FRAMES} from './tiles.js';
import {compileLayoutFragment,transitionsAt,EMPTY_TILE} from './tile-layout.js';
import {paletteColor} from './palette.js';
import {drawEffect,drawProjectile,drawStatus,drawClash} from './effects.js';
import {drawCreature,drawWild,creatureMetrics,PIXELS_PER_METRE} from './art.js';
import {travelCompanion} from './campaign.js';
import {featureAllowed} from './generation-rules.js';
import {environmentHash,eventMote,naturalAsset,visualSurface} from './environment.js';
import {arrangeForest} from './forest.js';
import {makeCamera,prepareSpriteShadow,spriteShadow,fallenLogShadow,depthOrder,solarLight,dayHour} from './scene3d.js';
import {architectureKind,architectureShadow,interiorShadow,terrainShadow,outdoorFurnitureShadow,drawArchitecture,isArchitecture,drawRock,rockShadow,rockProfile,drawCliff,cliffPlantEntry,drawBridge,drawInteriorFurniture,drawRoomWall,drawOutdoorFurniture,drawPlateau,DECK_HEIGHT,PLATEAU_HEIGHT,isPlateauCell} from './architecture.js';

const TILE=PIXELS_PER_METRE;
const WATER_FPS=[2,4,6],WEATHER_COUNTS=[30,64,110],EVENT_COUNTS=[8,16,32];
// Feather cell-based visual layers independently from gameplay coverage.
const layerDirections=[[0,-1],[1,0],[0,1],[-1,0],[-1,-1],[1,-1],[1,1],[-1,1]];
function layerMask(map,x,y,layer,value){
 if(!value)return 0;
 return layerDirections.reduce((mask,[dx,dy],bit)=>{
  const px=x+dx,py=y+dy;
  return px>=0&&py>=0&&px<map.width&&py<map.height&&layer[py*map.width+px]===value?mask|(1<<bit):mask;
 },0);
}
function layerWeight(mask,x,y){
 const end=TILE-1,distances=[y,end-x,end-y,x,(x+y)*.65,(end-x+y)*.65,(end-x+end-y)*.65,(x+end-y)*.65];
 let weight=1;
 for(let bit=0;bit<8;bit++)if(!(mask&(1<<bit)))weight=Math.min(weight,distances[bit]/4);
 return Math.max(0,weight);
}
const groundTintCache=new Map();
function groundTint(ctx,x,y,color,mask){
 const key=color+':'+mask;let tile=groundTintCache.get(key);
 if(!tile){
  tile=document.createElement('canvas');tile.width=tile.height=TILE;
  const target=tile.getContext('2d'),image=target.createImageData(TILE,TILE),channels=[1,3,5,7].map(i=>parseInt(color.slice(i,i+2),16));
  for(let py=0;py<TILE;py++)for(let px=0;px<TILE;px++){
   const offset=(py*TILE+px)*4;image.data.set(channels,offset);image.data[offset+3]=Math.round(channels[3]*layerWeight(mask,px,py));
  }
  target.putImageData(image,0,0);groundTintCache.set(key,tile);
  if(groundTintCache.size>256)groundTintCache.delete(groundTintCache.keys().next().value);
 }
 ctx.drawImage(tile,x,y);
}
function pixel(ctx,x,y,w,h,c){ctx.fillStyle=paletteColor(c);ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));}
function poly(ctx,points,color){ctx.fillStyle=paletteColor(color);ctx.beginPath();for(const [i,p] of points.entries())i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);ctx.closePath();ctx.fill();}
function drawTelegraph(ctx,a,scale){
 const {move:m,angle,t,initial}=a.cast,x=a.x*TILE,y=a.y*TILE;
 const radius=(m.range+a.radius)*TILE,progress=clamp(1-t/Math.max(initial,.01),0,1);
 const color=paletteColor(COLORS[m.type]||'#fff0a8');
 ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.5/scale;
 if(m.shape==='area'||m.shape==='self'){
  const distance=m.shape==='area'&&m.range>4?m.range*TILE:0;
  const cx=x+Math.cos(angle)*distance,cy=y+Math.sin(angle)*distance,r=(m.shape==='self'?a.radius+.45:m.radius)*TILE;
  ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);
  ctx.globalAlpha=.12+progress*.16;ctx.fill();ctx.globalAlpha=.8;ctx.stroke();
  ctx.beginPath();ctx.arc(cx,cy,r,angle,angle+progress*Math.PI*2);ctx.lineWidth=3/scale;ctx.stroke();
 }else if(['melee','reach','lunge','status'].includes(m.shape)){
  const spread=m.shape==='status'?.75:1.25;
  ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,radius,angle-spread,angle+spread);ctx.closePath();
  ctx.globalAlpha=.1+progress*.15;ctx.fill();ctx.globalAlpha=.75;ctx.stroke();
 }else{
  const length=m.range*TILE,width=Math.max(3,m.radius*TILE),dx=Math.cos(angle),dy=Math.sin(angle);
  ctx.beginPath();ctx.moveTo(x-dy*width,y+dx*width);ctx.lineTo(x+dx*length-dy*width,y+dy*length+dx*width);
  ctx.lineTo(x+dx*length+dy*width,y+dy*length-dx*width);ctx.lineTo(x+dy*width,y-dx*width);ctx.closePath();
  ctx.globalAlpha=.1+progress*.12;ctx.fill();ctx.globalAlpha=.7;ctx.stroke();
 }
 ctx.restore();
 drawCombatSprite(ctx,m.id,'prep',progress,x,y-12,Math.max(14,a.radius*TILE*2),angle);
}
function objectiveIcon(ctx,o,time){
 const x=o.x*TILE,y=o.y*TILE,color=paletteColor({shield:'#7eceec',energy:'#86e9a1',boost:'#ffda61'}[o.kind]);
 circle(ctx,x,y,13,color,o.ready>time?.18:.35);
 if(o.ready===Infinity)return;
 if(o.ready>time){ctx.save();ctx.fillStyle=color;ctx.font='bold 9px monospace';ctx.textAlign='center';ctx.fillText(Math.ceil(o.ready-time)+'s',x,y+3);ctx.restore();return;}
 if(o.kind==='shield')poly(ctx,[[x-6,y-7],[x+6,y-7],[x+5,y+2],[x,y+7],[x-5,y+2]],color);
 else if(o.kind==='energy')poly(ctx,[[x+1,y-8],[x-6,y+1],[x-1,y+1],[x-2,y+8],[x+6,y-2],[x+1,y-2]],color);
 else poly(ctx,[[x,y-8],[x+7,y],[x+3,y],[x+3,y+7],[x-3,y+7],[x-3,y],[x-7,y]],color);
}
function feature(ctx,f,t=0,map={},treeVisual=null){
 if(f.destroyed)return;
 const x=f.x*TILE,y=f.y*TILE,v=f.variant||0;
 let sprite=-1;
 if(f.kind==='tree'){
  if(!treeVisual)return;
  ctx.save();ctx.translate(x,y);ctx.scale(treeVisual.scale,treeVisual.scale);drawPrefab(ctx,treeVisual.sprite,0,0,Boolean(v%2),t+f.x*.179+f.y*.113);ctx.restore();return;
 }
 const asset=f.asset||naturalAsset(map,f);
 if(asset===false)return;
 if(asset){
  if(f.habitat&&f.kind==='tallgrass'&&!asset.includes('shrub')){
   // Two staggered layers share the tile anchoring. The carpet beneath them
   // prevents bare horizontal strips between the upright grass sprites.
   const variation=environmentHash(map.seed||1,Math.floor(f.x),Math.floor(f.y),813);
   const scale=f.scale||1,offsetX=(variation%5-2)*.7,offsetY=(variation>>>4)%5-2;
   const height=.65+((variation>>>8)%5)*.035;
   ctx.save();ctx.translate(x+offsetX,y+offsetY);ctx.scale(scale,(f.bent?.33:height)*scale);
   drawHabitatGrass(ctx,asset,-2,-4,Boolean(variation&1),t);
   drawHabitatGrass(ctx,asset,2,2,!Boolean(variation&1),t+.2);
   ctx.restore();return;
  }
  if(f.scale&&f.scale!==1){
   ctx.save();ctx.translate(x,y);ctx.scale(f.scale,f.scale);
   const drawn=drawPrefab(ctx,asset,0,0,Boolean(v%2),t);ctx.restore();if(drawn)return;
  }else if(drawPrefab(ctx,asset,x,y,Boolean(v%2),t))return;
 }
 if(f.kind==='stone')sprite=map.id==='frost'?10:map.id==='volcano'?11:map.id==='crag'?9:8;
 else if(f.kind==='flowers'||f.kind==='tuft')sprite=12+v%4;
 if(f.kind==='bench'||f.kind==='fence'||f.kind==='tallgrass'){drawPrefab(ctx,f.kind,x,y,false,t);return;}
 if(sprite>=0){drawScenerySprite(ctx,sprite,x,y,{flip:Boolean(v%2),time:t});return;}
 const furniture={bed:8,shelf:9,console:10,pillar:11,counter:12,desk:13,crate:14,planter:15}[f.kind];
 if(furniture!=null)drawFurniture(ctx,furniture,x,y,{time:t});
}
const objectColors={'site-gate':'#f6dd9c','site-clue':'#acdfdd','site-switch':'#acdfdd','site-relic':'#f6d785',captain:'#80c5e7',clinic:'#f69c90',shop:'#d8d67a',camp:'#d9b67c',tower:'#c7a9e5',lab:'#8ed1c8',beacon:'#fff0a1',npc:'#d5e6da',resource:'#a3d794',gate:'#f6dd9c','exit-interior':'#ead6a2',structure:'#b8d8ab',cache:'#f6d785',wild:'#f6b979'};
function drawObject(ctx,o,t,player,markers=true,map=null){const x=o.x*TILE,y=o.y*TILE,c=objectColors[o.kind];if(o.kind==='environment-prop'||o.kind==='environment-building'){drawPrefab(ctx,o.asset,x,y,false,o.active===false?0:t);}
 else if(o.inside||o.kind==='npc'){const angle=player?Math.atan2(player.y-o.y,player.x-o.x):Math.PI/2;drawPerson(ctx,o.name,x,y,o.moving?o.angle:angle,o.moving?1+Math.floor(t*(o.running?14:8))%4:0,o.running,o.outfit);}
 else if(['captain','clinic','shop','camp','tower','lab'].includes(o.kind))drawBuilding(ctx,x,y,o.kind,t);
 else if(o.kind==='exit-interior')drawPrefab(ctx,'door',x,y,false,t);
 else if(o.kind==='gate')drawResource(ctx,'gate',x,y,t);
 else if(o.kind==='trail-viewpoint')drawPrefab(ctx,'scenery-signpost-original',x,y,false,t);
 else if(o.kind==='site-gate')drawPrefab(ctx,map?.site?'infrastructure-stone-stairs-original':'infrastructure-cave-mouth-original',x,y,false,t);
 else if(o.kind==='site-landmark')drawPrefab(ctx,o.asset,x,y,false,t);
 else if(o.kind==='site-clue'||o.kind==='site-switch')drawPrefab(ctx,o.active?'interior-glowing-terminal-original':'interior-terminal-blue-original',x,y,false,t);
 else if(o.kind==='site-relic')drawResource(ctx,'cache',x,y,t);
 else if(o.kind==='structure')drawBuilding(ctx,x,y,o.structure||'camp',t);
 else if(o.kind==='wild'){const species=SPECIES.get(o.species);if(species)drawWild(ctx,species,x,y,t,player?Math.atan2(player.y-o.y,player.x-o.x):Math.PI/2);}

 else if(o.kind==='beacon'){
  drawResource(ctx,'beacon',x,y,t);
  if(markers){const a=(Math.sin(t*3)+1)*.22;circle(ctx,x,y-12,5,'#fff19b',a);}
 }
 else if(o.kind==='cache')drawResource(ctx,'cache',x,y,t);
 else if(o.kind==='resource'){
  if(o.visualScale&&o.visualScale!==1){ctx.save();ctx.translate(x,y);ctx.scale(o.visualScale,o.visualScale);drawResource(ctx,o.material,0,0,t,map,map&&cellAt(map,o.x,o.y),o);ctx.restore();}
  else drawResource(ctx,o.material,x,y,t,map,map&&cellAt(map,o.x,o.y),o);
 }
 if(!markers)return;
 if(o.trainer&&!o.defeated){pixel(ctx,x-1,y-28,3,4,'#f2bf58');pixel(ctx,x-1,y-22,3,2,'#f2bf58');}
 if(['beacon','captain','gate','cache','site-gate','site-clue','site-switch','site-relic'].includes(o.kind)){
  ctx.fillStyle=paletteColor(c);ctx.beginPath();ctx.moveTo(x-2,y+7);ctx.lineTo(x+2,y+7);ctx.lineTo(x,y+10);ctx.fill();
 }else if(o.kind==='wild'){
  if(o.tracked){ctx.save();ctx.strokeStyle=paletteColor('#fff0a8');ctx.globalAlpha=.7+Math.sin(t*4)*.25;ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(x,y+3,11,5,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  // Small species remain discoverable without a large floating marker.
  pixel(ctx,x-1,y+3,2,2,o.tracked?'#fff0a8':'#f6b979');
 }}
const fieldColors={distortion:'#b67fea','shadow-mist':'#594475','metal-shards':'#aab7c3',fracture:'#bc9d73',pollen:'#c9d67e',corrosion:'#b489c2',shockwave:'#ffcf91',wind:'#c9e5e7','water-mist':'#87cce8',wet:'#75c7ee',flame:'#fa8b48',wildfire:'#ffb259',frozen:'#c3f5ff',growth:'#92df69','toxic-smoke':'#bf82d9',shock:'#ffeb69',steam:'#e1e3dd',mud:'#bf9a6a',flood:'#69b9df',molten:'#ff8b45','heat-metal':'#df9b67','toxic-water':'#8e83b8','toxic-growth':'#9f8bba',mist:'#d6e9e8',dust:'#c4ae80','hail-field':'#d6f3ff',brittle:'#b9d2df',rubble:'#a3a0a0',dispel:'#dcc8ee'};
function circle(ctx,x,y,r,color,alpha=1){ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=paletteColor(color);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.restore();}
export function createView(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});let chunks=[],shownChunks=[],backdrops=[],mini=null,depthIndex=null,movingObjects=[],featureAssets=new WeakMap(),lastMap=null,lastGround=false,terrainKey='',cam={x:0,y:0,scale:1},vw=960,vh=640,magnification=1;
 let dynamicVisual=null,projection=null,raised=[],forest=new Map(),visibleFeatures=[],overview=false,reflections=new Map();
 const elevation=(map,x,y)=>map.interior?0:isPlateauCell(map,Math.floor(y)*map.width+Math.floor(x))?PLATEAU_HEIGHT:cellAt(map,x,y)==='bridge'?DECK_HEIGHT:0;
 function spriteAt(map,x,y){projection.billboard(ctx,x*TILE,y*TILE,elevation(map,x,y));}
 function groundAt(x,y,z=0){projection.ground(ctx,x,y,z);}
 function fit(){const rect=canvas.getBoundingClientRect();const w=Math.max(320,Math.floor(rect.width)),h=Math.max(200,Math.floor(rect.height));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}vw=w;vh=h;}
 const rasters=rasterCache(),adaptive=adaptiveDetail(),faunaSightings=createFaunaSightings();
 let detail=2;
 function mapCanvas(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=width*TILE;canvas.height=height*TILE;
  return canvas;
 }
 const mapStates=new WeakMap(),preparedWaterStart=new WeakMap();
 const mapKey=map=>[map.id,map.seed,map.width,map.height,map.interior,map.gallery].join(':');
 function mapState(map){
  const ready=groundReady(),previous=mapStates.get(map);
  if(previous?.ready===ready)return previous;
  const forest=arrangeForest(map);
  const features=map.features.filter(f=>featureAllowed(map,f)&&(f.kind!=='tree'||forest.has(f)));
  if(map.backdropPlants)features.push(...map.backdropPlants);
  const objects=residentObjects(map),hydro=map.hydrology;
  const ocean=Boolean(hydro?.kind.includes(WATER_KIND.ocean));
  const {width,height}=map,pad=8,raised=[],raisedPlants=[];
  const backdrops=map.interior?[]:[
   {x:map.gateEdges?.west?0:-pad,y:-pad,width:width+(map.gateEdges?.west?0:pad)+(map.gateEdges?.east?0:pad),height:pad},{x:map.gateEdges?.west?0:-pad,y:height,width:width+(map.gateEdges?.west?0:pad)+(map.gateEdges?.east?0:pad),height:pad,sea:ocean},
   ...(!map.gateEdges?.west?[{x:-pad,y:0,width:pad,height}]:[]),...(!map.gateEdges?.east?[{x:width,y:0,width:pad,height}]:[])
  ];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const index=y*width+x,kind=map.grid[index];
   if(map.gallery||map.gateVoids?.[index]||map.interior&&y===height-1)continue;
   const plateau=!map.interior&&isPlateauCell(map,index);
   if(!map.interior&&(kind==='wall'||kind==='bridge'||plateau))raised.push({x,y,kind:plateau?'plateau':kind});
   if(!map.interior&&kind==='wall'){const plant=cliffPlantEntry(map,x,y,TILE);if(plant)raisedPlants.push(plant);}
   if(map.interior&&kind==='wall')raised.push({x,y,kind:'roomwall'});
  }
  const reflections=new Map();
  if(hydro)for(const [feature,visual] of forest){
   const column=Math.floor(feature.x);
   for(let x=column-1;x<=column+1;x++){
    if(Math.abs(feature.x-x-.5)>=1)continue;
    if(!reflections.has(x))reflections.set(x,[]);
    reflections.get(x).push({feature,visual});
   }
  }
  const state={ready,forest,features,raised,backdrops,reflections,chunks:renderChunks(width,height),
   movingObjects:objects.filter(o=>o.route),
   depthIndex:indexFieldObjects([
    ...features.map(f=>({...f,treeVisual:forest.get(f),layer:'feature'})),...raisedPlants,
    ...objects.filter(o=>!o.route).map(o=>({...o,layer:'object'}))
   ],16)};
  mapStates.set(map,state);
  return state;
 }
 function cacheMap(map){
  const ready=groundReady();if(map===lastMap&&ready===lastGround)return false;
  const key=mapKey(map),changed=key!==terrainKey||ready!==lastGround;
  if(ready!==lastGround)rasters.clear();
  lastMap=map;lastGround=ready;terrainKey=key;
  const state=mapState(map);
  ({forest,raised,backdrops,chunks,reflections,movingObjects,depthIndex}=state);
  visibleFeatures=state.features;
  featureAssets=new WeakMap();
  mini=null;
  return changed;
 }
 function prepareChunk(map,chunk,localReflections=reflections){
  if(chunk.cells)return chunk;
  const full=map.layout&&!map.layout.fragment?map.layout:null;
  const layout=full||map.layout?.fragment(chunk)||compileLayoutFragment(map,chunk),hydro=map.hydrology;
  const cells=[],liquids=[],beach=[],signature=[],liquidSignature=[];
  for(let y=chunk.y;y<chunk.y+chunk.height;y++)for(let x=chunk.x;x<chunk.x+chunk.width;x++){
   if(map.interior&&!map.gallery&&y===map.height-1)continue;
   const index=y*map.width+x,kind=map.grid[index],plateau=!map.interior&&isPlateauCell(map,index);
   const elevated=!map.gallery&&!map.interior&&(kind==='wall'||kind==='bridge'||plateau);
   const offset=full?index:(y-chunk.y)*chunk.width+x-chunk.x;
   const shade=kind==='wall'&&map.geography?map.geography.at(x,y).shade:reliefShade(map,x,y);
   const habitatMask=layerMask(map,x,y,map.habitatCells,map.habitatCells?.[index]);
   const bankMask=layerMask(map,x,y,hydro?.bank,hydro?.bank[index]);
   const cell={x,y,index,offset,kind,plateau,elevated,shade,habitatMask,bankMask,voidCell:Boolean(map.gateVoids?.[index]),px:(x-chunk.x)*TILE,py:(y-chunk.y)*TILE};
   const material=layout.surfaces[offset];
   signature.push(kind,cell.voidCell,layout.base[offset],plateau,material,shade,habitatMask,bankMask,hydro?.bank[index],map.habitatCells?.[index],map.disturbance?.marks[index],map.secondaryTrail?.cells[index],map.secondaryTrail?.conditions[index]);
   for(let edge=0;edge<8;edge++)signature.push(layout.overlays[offset*8+edge]);
   for(let q=0;q<4;q++)signature.push(layout.junctions?.[offset*4+q]?.join(':')||'');
   cells.push(cell);
   if(kind==='sand'&&hydro?.bank[index]===WATER_KIND.ocean)beach.push(cell);
   if(!map.gallery&&['water','deep','lava'].includes(kind)){
    if(hydro?.kind[index])cell.reflected=localReflections.get(x)?.find(({feature})=>
     feature.y<=y+.5&&y-feature.y<2.3);
    const reflected=cell.reflected;
    liquidSignature.push(index,hydro?.flowStrength?.[index],hydro?.kind[index],hydro?.depth[index],hydro?.salinity[index],hydro?.shoreMask[index],hydro?.flowX[index],hydro?.flowY[index],
     reflected?.visual.sprite,reflected?.feature.x,reflected?.feature.y);
    if(hydro)for(const neighbor of [y>0?index-map.width:-1,x<map.width-1?index+1:-1,y<map.height-1?index+map.width:-1,x>0?index-1:-1])
     liquidSignature.push(hydro.kind[neighbor],hydro.depth[neighbor],hydro.salinity?.[neighbor]);
    // Diagonal-only shore overlays can change independently of cardinal hydrology.
    for(let edge=0;edge<8;edge++)liquidSignature.push(layout.overlays[offset*8+edge]);
    liquids.push(cell);
   }
  }
  const digest=signature.join(',');
  const bounds=liquids.length?{
   x:Math.min(...liquids.map(cell=>cell.x)),y:Math.min(...liquids.map(cell=>cell.y)),
   right:Math.max(...liquids.map(cell=>cell.x))+1,bottom:Math.max(...liquids.map(cell=>cell.y))+1
  }:null;
  return Object.assign(chunk,{cells,liquids,beach,layout,bounds,signature:digest,liquidSignature:digest+'|'+liquidSignature.join(',')});
 }
 function groundChunk(map,chunk,key=terrainKey){
  return rasters.get(key+':ground:'+chunk.x+':'+chunk.y,chunk.signature,()=>{
   const canvas=mapCanvas(chunk.width,chunk.height),tc=canvas.getContext('2d'),layout=chunk.layout;
   for(const {x,y,index,offset,kind,plateau,elevated,shade,habitatMask,bankMask,voidCell,px,py} of chunk.cells){
    if(voidCell){tc.fillStyle='#142027';tc.fillRect(px,py,TILE,TILE);continue;}
    const raisedFloor=elevated&&kind!=='wall';
    const sprite=raisedFloor?terrainTile(plateau?'rock':'water',0,0,0,TILE):map.interior&&kind==='wall'?terrainTile('marble',0,0,0,TILE):tileCanvas(layout.base[offset],TILE,kind);
    tc.drawImage(sprite,px,py);if(!raisedFloor)drawEdges(tc,layout,offset,px,py);
    if(map.secondaryTrail?.cells[index]){
     const surface=map.secondaryTrail.conditions[index];
     tc.fillStyle=surface===1?'#4d7e7a58':surface===2?'#b9e5ec85':'#e0c89335';
     tc.fillRect(px,py,TILE,TILE);
    }
    if(shade){
     tc.fillStyle=shade>0?'#fff2c9':'#243149';
     tc.globalAlpha=Math.abs(shade)/150;tc.fillRect(px,py,TILE,TILE);tc.globalAlpha=1;
    }
    if(map.hydrology?.bank[index]){
     const edge=map.hydrology.bank[index];
     groundTint(tc,px,py,edge===WATER_KIND.ocean?'#856c4935':'#365c4235',bankMask);
    }
    if(map.habitatCells?.[index]&&['grass','forest','mud','snow','rock','sand'].includes(kind)){
     const tint=kind==='snow'?'#637e9c28':kind==='sand'||kind==='rock'?'#73624135':kind==='mud'?'#355d3a45':'#29643b45';
     groundTint(tc,px,py,tint,habitatMask);
     tc.fillStyle=kind==='snow'?'#dae8e366':kind==='sand'||kind==='rock'?'#b7a36a65':'#b2cf7955';
     for(let yy=2;yy<TILE;yy+=5)for(let xx=2;xx<TILE;xx+=6){
      const offset=(x*7+y*11+xx*3+yy)%3;
      tc.globalAlpha=layerWeight(habitatMask,xx+offset,yy);
      tc.fillRect(px+xx+offset,py+yy,1,2);
     }
     tc.globalAlpha=1;
    }
    const disturbance=map.disturbance?.marks[index];
    if(disturbance&&kind!=='water'){
     tc.fillStyle=['','#aac4ae66','#875c465e','#ecfff1a0','#382922b0','#c6c2ab99','#92cd5eaa'][disturbance];
     if(disturbance===4){tc.fillStyle='#3f2d2368';tc.fillRect(px,py,TILE,TILE);tc.fillStyle='#241b17b0';}
     for(let k=0;k<3;k++){
      const dx=(x*7+y*3+k*5)%11+2,dy=(y*7+x*5+k*3)%11+2;
      tc.fillRect(px+dx,py+dy,disturbance===3?2:3,1);
     }
    }
   }
   if(map.interior&&!map.gallery&&chunk.y+chunk.height===map.height){
    tc.fillStyle='#8b8068';tc.fillRect(0,canvas.height-TILE-1,canvas.width,1);
   }
   return canvas;
  });
 }
 function shoreBreakers(ctx,map,hydro,index,frame,x,y){
  const mask=hydro.shoreMask[index];if(!mask)return;
  const intensity=shoreIntensity(map,hydro,index);if(!intensity)return;
  const tx=index%map.width,ty=Math.floor(index/map.width);
  for(let d=0;d<4;d++)if(mask&(1<<d)){
   // A shared eight-frame strip is rotated to face the bank. Phase drifts
   // along each coastline; calmer water gets a smaller, fainter crest.
   const phase=(frame+(d%2?ty:tx)%3+d*2)%8;
   const sprite=prefabImage('effect-shore-breaker',phase/6+.001);
   if(!sprite)continue;
   ctx.save();ctx.translate(x+8,y+8);ctx.rotate(d*Math.PI/2);
   ctx.globalAlpha=[0,.44,.78,1][intensity];
   ctx.drawImage(sprite,-8,-5,16,intensity===1?5:8);
   if(intensity===3){
    const follow=prefabImage('effect-shore-breaker',((phase+4)%8)/6+.001);
    if(follow){ctx.globalAlpha=.45;ctx.drawImage(follow,-8,0,16,6);}
   }
   ctx.restore();
  }
 }
 function liquidChunk(map,chunk,frame,key=terrainKey){
  const weatherKey=(map.weather==='rain'?'rain':'dry')+':'+(map.ecology?.event?.id==='storm'?'storm':'normal');
  return rasters.get(key+':liquid:'+chunk.x+':'+chunk.y+':'+frame+':'+weatherKey,chunk.liquidSignature,()=>{
   const bounds=chunk.bounds;
   const canvas=mapCanvas(bounds.right-bounds.x,bounds.bottom-bounds.y),lc=canvas.getContext('2d'),hydro=map.hydrology;
   for(const {x,y,index,offset,kind,reflected} of chunk.liquids){
    const px=(x-bounds.x)*TILE,py=(y-bounds.y)*TILE;
    if(hydro?.kind[index]){
     drawWaterTile(lc,map,hydro,index,frame,px,py,TILE);
     shoreBreakers(lc,map,hydro,index,frame,px,py);
     // Reuse the terrain atlas's corner silhouettes at actual shorelines.
     // The water renderer otherwise covers the irregular ground transitions.
     drawEdges(lc,chunk.layout,offset,px,py,true);
     if(!reflected)continue;
     const sprite=prefabImage(reflected.visual.sprite,frame/6);
     if(!sprite)continue;
     lc.save();lc.beginPath();lc.rect(px,py,TILE,TILE);lc.clip();lc.globalAlpha=.18;
     lc.translate((reflected.feature.x-bounds.x)*TILE+Math.sin(frame*.8)*2,(reflected.feature.y-bounds.y)*TILE);
     lc.scale(1,-.6);lc.drawImage(sprite,-sprite.width/2,-sprite.height);lc.restore();
    }else{
     lc.drawImage(terrainTile(kind,(frame+x*3+y)%LIQUID_FRAMES,0,0,TILE),px,py);
     drawEdges(lc,chunk.layout,offset,px,py);
    }
   }
   return canvas;
  });
 }
 function backdropChunk(map,chunk,key=terrainKey){
  const kind=map.site?'rock':map.id==='frost'?'snow':map.id==='volcano'||map.id==='crag'?'rock':map.id==='coast'?'sand':'forest';
  return rasters.get(key+':edge:'+chunk.x+':'+chunk.y,kind+':'+chunk.sea,()=>{
   const canvas=mapCanvas(chunk.width,chunk.height),tc=canvas.getContext('2d');
   if(map.passageGround){
    const stride=chunk.width+2;
    const surfaces=new Array(stride*(chunk.height+2));
    for(let y=-1;y<=chunk.height;y++)for(let x=-1;x<=chunk.width;x++){
     const gx=chunk.x+x,gy=chunk.y+y;
     const edgeX=clamp(gx,0,map.width-1),edgeY=clamp(gy,0,map.height-1);
     const edgeIndex=edgeY*map.width+edgeX;
     const roadMouth=gy===edgeY&&map.grid[edgeIndex]==='path';
     surfaces[(y+1)*stride+x+1]=visualSurface(map,gx,gy,roadMouth?'path':map.passageGround[edgeIndex]);
    }
    const overlays=new Uint16Array(8),layout={overlays};
    for(let y=0;y<chunk.height;y++)for(let x=0;x<chunk.width;x++){
     const index=(y+1)*stride+x+1,material=surfaces[index];
     const variant=environmentHash(map.seed,chunk.x+x,chunk.y+y,487)%4;
     tc.drawImage(terrainTile(material,variant,0,0,TILE),x*TILE,y*TILE);
     overlays.fill(EMPTY_TILE);
     transitionsAt((dx,dy)=>surfaces[index+dy*stride+dx],material,overlays,0);
     drawEdges(tc,layout,0,x*TILE,y*TILE);
    }
    return canvas;
   }
   tc.fillStyle=chunk.sea?'#20578d':tc.createPattern(terrainTile(kind,0,0,0,TILE),'repeat');
   tc.fillRect(0,0,canvas.width,canvas.height);
   return canvas;
  });
 }
 function cameraTarget(map,x,y,scale){
  const visibleW=vw/scale,visibleH=vh/scale/.83;
  const mapW=map.width*TILE,mapH=map.height*TILE;
  const westMargin=map.gateEdges?.west?Math.min(TILE*3,visibleW*.16):0,eastMargin=map.gateEdges?.east?Math.min(TILE*3,visibleW*.16):0;
  return {
   x:visibleW>=mapW?mapW/2:clamp(x*TILE,visibleW/2-westMargin,mapW-visibleW/2+eastMargin),
   y:visibleH>=mapH?mapH/2:clamp(y*TILE,visibleH/2,mapH-visibleH/2)
  };
 }
 function* prepareWorld(map,position){
  if(!groundReady())return;
  const state=mapState(map),key=mapKey(map);
  yield;
  const scale=clamp(Math.min(vh/205,vw/165)*magnification,1,5.5);
  const target=cameraTarget(map,position.x,position.y,scale);
  const arrivalCamera=makeCamera(vw,vh,scale,target.x,target.y,56);
  const view=viewRectangle(arrivalCamera);
  const visible=state.chunks.filter(chunk=>intersectsView(chunk,view,TILE));
  for(const chunk of visible){
   prepareChunk(map,chunk,state.reflections);
   yield;
   groundChunk(map,chunk,key);
   yield;
  }
  for(const chunk of state.backdrops){
   if(!intersectsView(chunk,view,TILE))continue;
   backdropChunk(map,chunk,key);
   yield;
  }
  for(const chunk of visible){
   if(!chunk.bounds)continue;
   liquidChunk(map,chunk,0,key);
   yield;
  }
  preparedWaterStart.set(map,null);
  for(const person of residentObjects(map)){
   if(person.indoors||!(person.kind==='npc'||person.inside)||
      !arrivalCamera.visible(person.x*TILE,person.y*TILE,100))continue;
   const angle=person.moving?person.angle:Math.atan2(position.y-person.y,position.x-person.x);
   const first=person.moving?1:0,last=person.moving?4:0;
   for(let frame=first;frame<=last;frame++){
    prepareSpriteShadow(personImage(person.name,angle,person.outfit,frame,person.running));
    yield;
   }
  }
  const images=new Set();
  for(const feature of state.features){
   if(!arrivalCamera.visible(feature.x*TILE,feature.y*TILE,100))continue;
   if(feature.habitat&&feature.kind==='tallgrass')continue;
   const asset=state.forest.get(feature)?.sprite||feature.asset||naturalAsset(map,feature);
   if(!asset||asset.startsWith('effect-')||images.has(asset))continue;
   images.add(asset);
   prepareSpriteShadow(prefabImage(asset));
   yield;
  }
 }
 let lastCameraTime=performance.now();
 function start(map,x,y,desiredScale,shake={x:0,y:0}){
  if(!groundReady()){
   ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#182b33';ctx.fillRect(0,0,vw,vh);
   ctx.font='600 14px system-ui';ctx.textAlign='center';ctx.fillStyle='#edf1df';
   ctx.fillText(groundState()==='error'?'Field art unavailable. Return home and download assets.':'Loading field art…',vw/2,vh/2);
   return false;
  }
  const changed=cacheMap(map);
  const stamp=performance.now(),dt=Math.min(.1,(stamp-lastCameraTime)/1000);lastCameraTime=stamp;
  const scale=changed?desiredScale:cam.scale+(desiredScale-cam.scale)*(1-Math.exp(-dt*10));
  const {x:targetX,y:targetY}=cameraTarget(map,x,y,scale);
  const follow=1-Math.exp(-dt*15);
  cam={scale,x:changed?targetX:cam.x+(targetX-cam.x)*follow,y:changed?targetY:cam.y+(targetY-cam.y)*follow};
  projection=makeCamera(vw,vh,scale,cam.x-shake.x/scale,cam.y-shake.y/scale,56);
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=map.interior?'#243a36':map.passageTheme||map.gateEdges?'#142027':'#577650';ctx.fillRect(0,0,vw,vh);ctx.imageSmoothingEnabled=false;
  const view=viewRectangle(projection);
  shownChunks=chunks.filter(chunk=>intersectsView(chunk,view,TILE)).map(chunk=>prepareChunk(map,chunk));
  for(const chunk of backdrops)if(intersectsView(chunk,view,TILE))
   projection.plane(ctx,backdropChunk(map,chunk),chunk.x*TILE,chunk.y*TILE);
  for(const chunk of shownChunks)projection.plane(ctx,groundChunk(map,chunk),chunk.x*TILE,chunk.y*TILE);
  return true;
 }
 function minimapImage(map){
  if(mini)return mini;
  const grid=document.createElement('canvas');grid.width=map.width;grid.height=map.height;
  const target=grid.getContext('2d');
  const surfaces=map.layout&&!map.layout.fragment?map.layout.surfaces:null;
  for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
   if(map.interior&&!map.gallery&&y===map.height-1)continue;
   const i=y*map.width+x,material=surfaces?.[i]||visualSurface(map,x,y,map.grid[i]);
   target.fillStyle=map.hydrology?.kind[i]?waterColor(map.hydrology,i):PALETTES[material]?.[0]||'#66844e';
   target.fillRect(x,y,1,1);
  }
  mini=grid;
  return grid;
 }
 function minimap(map,player,objects=[]){
 ctx.save();ctx.setTransform(1,0,0,1,0,0);const scale=2.4,w=map.width*scale,h=map.height*scale,x=vw-w-14,y=vh-h-(vw<600?175:104);
 pixel(ctx,x-4,y-4,w+8,h+8,'#162a31dd');ctx.imageSmoothingEnabled=false;ctx.drawImage(minimapImage(map),x,y,w,h);
 for(const o of objects)if(o.tracked||o.kind==='beacon'||o.kind==='captain'||o.kind==='cache'||o.kind==='opponent')pixel(ctx,x+o.x*scale-2,y+o.y*scale-2,4,4,o.kind==='opponent'?'#f38e7c':o.tracked?'#a3ebc3':o.kind==='beacon'||o.kind==='cache'?'#ffe096':'#f5f5e7');
 circle(ctx,x+player.x*scale,y+player.y*scale,3,'#fff');ctx.restore();
}
 function scenery(map,t,playtime=0){
  // Wet beach band expands and recedes with the expedition tide.
  const band=2+Math.floor(tideLevel(playtime)*5);
  for(const chunk of shownChunks)for(const {x,y} of chunk.beach){
   if(!projection.visible((x+.5)*TILE,(y+.5)*TILE,12))continue;
   projection.ground(ctx,x*TILE,y*TILE);ctx.fillStyle='#68594a40';
   for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
    const j=(y+dy)*map.width+x+dx;if(map.hydrology.kind[j]!==WATER_KIND.ocean)continue;
    ctx.fillRect(x*TILE+(dx===1?TILE-band:0),y*TILE+(dy===1?TILE-band:0),dx?band:TILE,dy?band:TILE);
   }
  }
  // An arrival starts on the phase already baked during the passage.
  if(preparedWaterStart.get(map)===null)preparedWaterStart.set(map,t);
  const waterTime=t-(preparedWaterStart.get(map)??0);
  const frame=Math.floor(waterTime*WATER_FPS[detail])%LIQUID_FRAMES;
  for(const chunk of shownChunks)if(chunk.bounds)
   projection.plane(ctx,liquidChunk(map,chunk,frame),chunk.bounds.x*TILE,chunk.bounds.y*TILE);
  for(const r of raised)if(projection.visible((r.x+.5)*TILE,(r.y+.5)*TILE,24)){
   if(r.kind==='bridge')drawBridge(ctx,projection,map,r.x,r.y,TILE);
   if(r.kind==='plateau')drawPlateau(ctx,projection,map,r.x,r.y,TILE,true);
  }
 }
 function terrainDepth(map){return raised.filter(r=>(r.kind==='wall'||r.kind==='roomwall'||r.kind==='plateau')&&projection.visible((r.x+.5)*TILE,(r.y+.5)*TILE,24)).map(r=>({y:r.y+1,cliff:r}));}
 const shadowLayer=document.createElement('canvas'),shadowContext=shadowLayer.getContext('2d');
 const contactLayer=document.createElement('canvas'),contactContext=contactLayer.getContext('2d');
 const actorFrames=new Map();
 let light=solarLight(9);
 let shadowAnchors=null;
 function beginShadows(map,hour){
  light=solarLight(hour,map.weather,map.interior);shadowAnchors=null;
  for(const [layer,context] of [[shadowLayer,shadowContext],[contactLayer,contactContext]]){
   if(layer.width!==vw||layer.height!==vh){layer.width=vw;layer.height=vh;}
   context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,vw,vh);
  }
 }
 function finishShadows(){
  ctx.save();ctx.setTransform(1,0,0,1,0,0);
  // A single soft cast layer avoids accumulating opacity at intersections.
  const blur=detail===0?0:Math.min(detail===1?2.5:7,Math.round(light.softness*projection.scale*2)/2);
  ctx.globalAlpha=light.opacity;ctx.filter=blur>=.5?'blur('+blur+'px)':'none';ctx.drawImage(shadowLayer,0,0);
  // Footprint contact remains sharper than distant shadow edges.
  ctx.filter='none';ctx.globalAlpha=light.contact;ctx.drawImage(contactLayer,0,0);ctx.restore();
 }
 function atmosphere(){
  if(!light.ambient)return;
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=light.ambient;ctx.fillStyle='#283c66';ctx.fillRect(0,0,vw,vh);ctx.restore();
 }
 function actorShadow(map,x,y,size,draw){
  const radius=2**Math.ceil(Math.log2(Math.max(24,size.width,size.height)*1.5+20)),anchorX=radius,anchorY=radius*2;
  const width=radius*2,height=radius*2+12;
  let actorFrame=actorFrames.get(radius);
  if(!actorFrame){actorFrame=document.createElement('canvas');actorFrame.width=width;actorFrame.height=height;actorFrames.set(radius,actorFrame);}
  const actorContext=actorFrame.getContext('2d');
  actorContext.setTransform(1,0,0,1,0,0);actorContext.clearRect(0,0,width,height);
  draw(actorContext,anchorX,anchorY);
  spriteShadow(shadowContext,projection,actorFrame,x*TILE,y*TILE,{z:elevation(map,x,y),anchorX,anchorY,roundDraw:false,indoors:map.interior,cache:false,light,contact:contactContext,cropTop:Math.max(0,anchorY-radius-20)});
 }
 function rockAsset(map,o){
  const name=o.asset||(o.kind==='resource'?resourceAsset(o.material,map,cellAt(map,o.x,o.y),o):o.kind==='stone'?naturalAsset(map,o)||'boulder':null);
  return rockProfile(name)?name:null;
 }
 function worldShadow(map,o,time,player){
  const x=o.x*TILE,y=o.y*TILE,z=elevation(map,o.x,o.y);
  if(o.layer==='raised-plant'||o.destroyed||!projection.visible(x,y,100)||o.habitat&&o.kind==='tallgrass'&&!o.asset?.includes('shrub'))return;
  const arch=architectureKind(o),indoors=map.interior||o.galleryInterior;
  const distance=player?Math.max(Math.abs(player.x-o.x),Math.abs(player.y-o.y)):0;
  if(detail===0&&!indoors&&o.layer==='feature'&&o.kind!=='tree'&&distance>5)return;
  if(!map.interior&&isArchitecture(arch)){architectureShadow(shadowContext,projection,x,y,arch,o.asset,light,contactContext,o,time);return;}
  if(indoors&&o.layer==='feature'){interiorShadow(shadowContext,projection,x,y+8,o.kind,o.asset,solarLight(12,map.weather,true),contactContext);return;}
  const options={z,indoors,alignBottom:true,light,contact:contactContext,onAnchors:map.shadowDebug&&o.asset===map.selectedAsset?points=>{shadowAnchors=points;}:null};
  if(o.kind==='tree'){
   const visual=o.treeVisual;if(!visual)return;
   const image=prefabImage(visual.sprite,detail<2?0:time+o.x*.179+o.y*.113);
   spriteShadow(shadowContext,projection,image,x,y,{...options,scaleX:visual.scale,scaleY:visual.scale,flip:Boolean(o.variant%2),roundDraw:false});return;
  }
  const angle=player?Math.atan2(player.y-o.y,player.x-o.x):Math.PI/2;
  if(o.kind==='wild'){
   const species=SPECIES.get(o.species);if(species)actorShadow(map,o.x,o.y,creatureMetrics(species),(c,ax,ay)=>drawWild(c,species,ax,ay,time,angle));return;
  }
  if(o.kind==='npc'||o.inside){spriteShadow(shadowContext,projection,personImage(o.name,o.moving?o.angle:angle,o.outfit,o.moving?1+Math.floor(time*(o.running?14:8))%4:0,o.running),x,y,{...options,roundDraw:false});return;}
  if(map.reactiveObjects&&o.kind==='stone'){const scale=TILE/20*(o.scale||1);spriteShadow(shadowContext,projection,battleRockSprite(map.id,o.variant||0),x,y,{...options,scaleX:scale,scaleY:scale});return;}
  const rock=rockAsset(map,o);
  if(!indoors&&rock&&rockShadow(shadowContext,projection,x,y,rock,o,light,contactContext))return;
  if(outdoorFurnitureShadow(shadowContext,projection,x,y,o.kind,light,contactContext))return;
  const name=o.asset||(o.kind==='resource'?resourceAsset(o.material,map,cellAt(map,o.x,o.y),o):o.kind==='stone'?naturalAsset(map,o)||'boulder':['bench','fence','planter'].includes(o.kind)?o.kind:null);
  if(name&&!name.startsWith('effect-')){
   const scale=o.scale||o.visualScale||1,scaled=scale!==1;
   const lowRock=name.startsWith('scenery-sand-boulder-');
   const fallenWood=/^forest-.+-log$|^scenery-(?:fallen-log|log-split)-/.test(name);
   const stump=/^forest-.+-stump$|^scenery-(?:stump|fresh-stump)-/.test(name);
   const image=prefabImage(name,o.active===false?0:time,scaled?0:x,scaled?0:y);
   const placement={...options,flip:o.layer==='feature'&&Boolean(o.variant%2),scaleX:scale,scaleY:scale,roundDraw:!scaled};
   if(fallenWood){fallenLogShadow(shadowContext,projection,image,x,y,placement);return;}
   const castHeight=stump?.55:lowRock?.42:1;
   spriteShadow(shadowContext,projection,image,x,y,{...placement,offsetY:o.kind==='resource'?2*scale:0,castHeightScale:castHeight,solidContact:lowRock||stump});
  }
 }
 function order(map,o){
  if(o.cliff){const r=o.cliff;return depthOrder(projection,(r.x+.5)*TILE,(r.y+1)*TILE);}
  const offset=(map.interior||o.galleryInterior)&&o.layer==='feature'?8:0;
  return depthOrder(projection,o.x*TILE,o.y*TILE+offset,o.layer==='raised-plant'?o.z:elevation(map,o.x,o.y));
 }

 function weather(map,t){if(!['rain','snow','sandstorm'].includes(map.weather))return;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=.32;const c=map.weather==='rain'?'#b6dce1':map.weather==='snow'?'#f3f7ee':'#d7bb7a';for(let i=0;i<WEATHER_COUNTS[detail];i++){const x=(i*83+t*(map.weather==='rain'?85:20))%vw,y=(i*137+t*(map.weather==='rain'?170:24))%vh;pixel(ctx,x,y,map.weather==='rain'?1:2,map.weather==='rain'?7:2,c);}ctx.restore();}
 const selectionSprite=document.createElement('canvas'),selectionMask=document.createElement('canvas');
 const selectionContext=selectionSprite.getContext('2d'),selectionOutline=selectionMask.getContext('2d');
 function outlineSelection(map,o,time,player){
  const x=o.x*TILE,y=o.y*TILE,z=elevation(map,o.x,o.y),p=projection.project(x,y,z);
  const arch=architectureKind(o);
  const building=!map.interior&&isArchitecture(arch),rock=!map.interior&&rockAsset(map,o);
  let width=80,height=95,bottom=14;
  if(!building){
   if(o.kind==='wild'){
    const size=creatureMetrics(SPECIES.get(o.species));width=Math.max(20,size.width*1.5);height=Math.max(24,size.height*1.5);
   }else if(o.kind==='npc'||o.inside){width=16;height=24;bottom=3;}
   else{
    const asset=o.asset||(o.kind==='resource'?resourceAsset(o.material,map,cellAt(map,o.x,o.y),o):o.kind==='exit-interior'?'door':resourceAsset(o.kind));
    const sprite=prefabImage(asset,time,x,y),scale=o.visualScale||1;
    if(sprite){width=sprite.width*scale;height=sprite.height*scale;bottom=4;}
   }
  }
  const margin=Math.ceil(width*p.scale/2+8),L=Math.max(0,Math.floor(p.x-margin)),T=Math.max(0,Math.floor(p.y-height*p.scale-8)),R=Math.min(vw,Math.ceil(p.x+margin)),B=Math.min(vh,Math.ceil(p.y+bottom*p.scale+8));
  const w=R-L,h=B-T;if(w<=0||h<=0)return;
  for(const [canvas,context] of [[selectionSprite,selectionContext],[selectionMask,selectionOutline]]){
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   context.setTransform(1,0,0,1,0,0);context.globalCompositeOperation='source-over';context.clearRect(0,0,w,h);
  }
  if(building||rock){
   const localCamera={...projection,project(...args){const point=projection.project(...args);return {...point,x:point.x-L,y:point.y-T};}};
   if(rock)drawRock(selectionContext,localCamera,x,y,rock,o);
   else drawArchitecture(selectionContext,localCamera,x,y,arch,o.asset||arch,o,time);
  }else{
   selectionContext.setTransform(p.scale,0,0,p.scale,Math.round(p.x)-x*p.scale-L,Math.round(p.y)-y*p.scale-T);
   drawObject(selectionContext,o,time,player,false,map);
  }
  const thickness=Math.max(1,Math.min(3,Math.round(p.scale*.55)));
  for(const dx of [-thickness,0,thickness])for(const dy of [-thickness,0,thickness])if(dx||dy)selectionOutline.drawImage(selectionSprite,dx,dy);
  selectionOutline.globalCompositeOperation='source-in';selectionOutline.fillStyle='#fff0a3';selectionOutline.fillRect(0,0,w,h);
  selectionOutline.globalCompositeOperation='destination-out';selectionOutline.drawImage(selectionSprite,0,0);
  selectionOutline.globalCompositeOperation='source-over';
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(selectionMask,L,T);ctx.restore();
 }
 function world(map,c,time,nearest,motion){
  fit();
  if(map.gallery){adaptive.pause();detail=2;}
  else detail=adaptive.sample(performance.now(),vw<600);

  const zoom=overview?Math.min((vw-36)/(map.width*TILE*1.16),(vh-36)/(map.height*TILE*.94)):clamp(Math.min(vh/205,vw/165)*magnification,1.0,5.5);
  if(!start(map,overview?map.width/2:c.position.x,overview?map.height/2:c.position.y,zoom))return;scenery(map,time,c.playtime);
  const mode=c.displayMode||'walk',companion=mode==='walk'?null:travelCompanion(c);
  const swimming=mode==='swim'&&['water','deep'].includes(cellAt(map,c.position.x,c.position.y));
  const playerEntry={...c.position,layer:"player"};
  function player(){
   const x=c.position.x*TILE,y=c.position.y*TILE;
   spriteAt(map,c.position.x,c.position.y);
   if(companion){
    const species=SPECIES.get(companion.id),metrics=creatureMetrics(species,companion);
    drawCreature(ctx,species,companion,x,y,{angle:motion.angle,time,action:motion.moving?'walk':'idle',mode:mode==='swim'&&!swimming?'walk':mode,groundShadow:false});
    if(mode==='fly'){
     // Large companions carry the trainer; small ones provide a lift beside them.
     const carried=metrics.width>=18;
     drawTrainer(ctx,x+(carried?0:10),y-10-Math.min(24,metrics.height*.55),motion.angle,motion.animTime??time,false);
    }else if(swimming){
     // A swimmer is partially submerged with their companion at water level.
     ctx.save();ctx.beginPath();ctx.rect(x-30,y-35,60,25);ctx.clip();
     drawTrainer(ctx,x+8,y+2, motion.angle,motion.animTime??time,motion.moving);ctx.restore();
     ctx.strokeStyle=paletteColor('#c0e4eb');ctx.lineWidth=1;
     const water=map.hydrology?.kind[Math.floor(c.position.y)*map.width+Math.floor(c.position.x)];
     for(let k=0;k<3;k++){
      const phase=(time*.9+k/3)%1,trail=motion.moving?phase*11:0;
      ctx.globalAlpha=(1-phase)*.8;ctx.beginPath();ctx.ellipse(x+8-Math.cos(motion.angle)*trail,y-7-Math.sin(motion.angle)*trail,5+phase*(water===WATER_KIND.ocean?11:7),2+phase*2,0,0,Math.PI*2);ctx.stroke();
     }
     ctx.globalAlpha=1;
    }else drawTrainer(ctx,x+9,y,motion.angle,motion.animTime??time,motion.moving);
   }else drawTrainer(ctx,x,y,motion.angle,motion.animTime??time,motion.moving,motion.running);
  }
  const bounds=viewRectangle(projection),margin=12;
  const local=depthIndex.rectangle(bounds.left/TILE-margin,bounds.top/TILE-margin,bounds.right/TILE+margin,bounds.bottom/TILE+margin);
  const decoration=[];
  if(map.decoration){
   const nearby={left:bounds.left-32,top:bounds.top-32,right:bounds.right+32,bottom:bounds.bottom+32};
   for(const chunk of chunks)if(intersectsView(chunk,nearby,TILE))
    for(const plant of map.decoration.fragment(chunk.x,chunk.y))decoration.push({...plant,layer:'feature'});
  }
  const deposits=map.entityFragments?.rectangle(bounds.left/TILE-6,bounds.top/TILE-6,bounds.right/TILE+6,bounds.bottom/TILE+6)
   .filter(object=>object.kind==='resource').map(object=>({...object,layer:'object'}))||[];
  const visible=[...local,...movingObjects,...decoration,...deposits].filter(o=>!o.indoors&&(o.kind!=='wild'||o.tracked)&&projection.visible(o.x*TILE,o.y*TILE,Math.max(100,(SPECIES.get(o.species)?.height||0)*TILE)));
  for(const object of visible){
   if(object.layer!=='feature'||object.kind==='tree'||object.asset)continue;
   if(!featureAssets.has(object))featureAssets.set(object,naturalAsset(map,object));
   object.asset=featureAssets.get(object);
  }
  const sightings=detail===0?[]:faunaSightings(c,map,time);
  const depth=[...visible,...sightings,...terrainDepth(map),playerEntry];
  for(const item of depth)item.renderDepth=order(map,item);
  depth.sort((a,b)=>a.renderDepth-b.renderDepth);
  beginShadows(map,map.sunHour??dayHour(c.playtime));
  for(const o of visible)worldShadow(map,o,time,c.position);
  for(const o of depth)if(o.cliff)terrainShadow(shadowContext,projection,map,o.cliff,TILE,light,contactContext);
  const px=c.position.x,py=c.position.y;
  if(companion){
   const species=SPECIES.get(companion.id),size=creatureMetrics(species,companion);
   actorShadow(map,px,py,size,(c,ax,ay)=>drawCreature(c,species,companion,ax,ay,{angle:motion.angle,time,action:motion.moving?'walk':'idle',mode:mode==='swim'&&!swimming?'walk':mode,groundShadow:false}));
  }
  spriteShadow(shadowContext,projection,trainerImage(motion.angle,motion.animTime??time,motion.moving,motion.running),px*TILE,py*TILE,{roundDraw:false,z:elevation(map,px,py),indoors:map.interior,alignBottom:true,light,contact:contactContext});
  finishShadows();
  for(const o of depth){
   if(o.layer==="player"){player();continue;}
   if(o.cliff){if(o.cliff.kind==='roomwall')drawRoomWall(ctx,projection,map,o.cliff.x,o.cliff.y,TILE);else if(o.cliff.kind==='plateau')drawPlateau(ctx,projection,map,o.cliff.x,o.cliff.y,TILE);else drawCliff(ctx,projection,map,o.cliff.x,o.cliff.y,TILE);continue;}
   if(o.layer==='raised-plant'){
    const x=o.x*TILE,y=o.y*TILE,scale=o.scale||1,sprite=prefabImage(o.asset,time);
    if(!sprite)continue;
    ctx.save();projection.ground(ctx,x,y,o.z);ctx.globalAlpha=.22;ctx.fillStyle='#172c28';
    ctx.beginPath();ctx.ellipse(x,y,Math.max(2,sprite.width*scale*.15),Math.max(1,sprite.width*scale*.075),0,0,Math.PI*2);ctx.fill();ctx.restore();
    ctx.save();projection.billboard(ctx,x,y,o.z);ctx.translate(x,y);ctx.scale(scale,scale);drawPrefab(ctx,o.asset,0,0,false,time);ctx.restore();continue;
   }
   if(o.sighting){
    const species=SPECIES.get(o.species);
    if(species&&projection.visible(o.x*TILE,o.y*TILE,24)){
     ctx.save();spriteAt(map,o.x,o.y);
     ctx.globalAlpha=o.opacity*(o.aquatic?.55:.9);
     drawWild(ctx,species,o.x*TILE,o.y*TILE+(o.aquatic?3:0)+o.sink,time,o.angle);ctx.restore();
    }
    continue;
   }
   if(o.kind==='wild'&&!o.tracked)continue;
   const extent=o.kind==='wild'?Math.max(48,(SPECIES.get(o.species)?.height||1)*TILE):80;
   if(!projection.visible(o.x*TILE,o.y*TILE,extent))continue;
   const arch=architectureKind(o);
   if(nearest&&o.kind!=='gate'&&o.layer==='object'&&nearest.id===o.id)outlineSelection(map,o,time,c.position);
   if(!map.interior&&isArchitecture(arch)&&drawArchitecture(ctx,projection,o.x*TILE,o.y*TILE,arch,o.asset||arch,o,time))continue;
   const rock=rockAsset(map,o);
   if(!map.interior&&!o.galleryInterior&&rock&&drawRock(ctx,projection,o.x*TILE,o.y*TILE,rock,o))continue;
   if(!map.interior&&o.layer==='feature'&&drawOutdoorFurniture(ctx,projection,map,o.x*TILE,o.y*TILE,o.kind))continue;
   if((map.interior||o.galleryInterior)&&o.layer==='feature'&&drawInteriorFurniture(ctx,projection,o.x*TILE,o.y*TILE+8,o.kind,o.asset))continue;
   const anchor=(map.interior||o.galleryInterior)&&o.layer==='feature'?{...o,y:o.y+.5}:o;
   spriteAt(map,anchor.x,anchor.y);
   if(o.layer==='feature'){
    const far=Math.max(Math.abs(o.x-px),Math.abs(o.y-py))>7;
    const vegetationTime=detail===0&&far?0:detail===1&&far?Math.floor(time*3)/3:time;
    const foregroundGrass=o.habitat&&o.kind==='tallgrass'&&o.y>=c.position.y&&o.y-c.position.y<1.2&&Math.abs(o.x-c.position.x)<.85;
    if(foregroundGrass&&!o.asset?.includes('shrub'))feature(ctx,{...anchor,bent:true},time,map,o.treeVisual);
    else feature(ctx,anchor,vegetationTime,map,o.treeVisual);
   }else drawObject(ctx,o,time,c.position,true,map);
  }

  if(!map.interior&&detail>0){
   const mote=map.weather==='rain'?'waterdrop':map.id==='frost'?'snowflake':map.id==='volcano'?'ember':map.id==='crag'?'dust':map.id==='meadow'?'petal':'leaf';
   for(const f of visible){
    if(f.layer!=='feature'||f.kind!=='tree'||(Math.floor(f.x)*17+Math.floor(f.y)*13)%11!==0||!projection.visible(f.x*TILE,f.y*TILE,32))continue;
    spriteAt(map,f.x,f.y);ctx.save();ctx.globalAlpha=.65;drawPrefab(ctx,'effect-'+mote,f.x*TILE,f.y*TILE-12,false,time+f.x);ctx.restore();
   }
  }
  if(!map.interior&&(map.ecology?.event||map.disturbance?.observed?.size)){
   const left=Math.max(0,Math.floor(bounds.left/TILE)),right=Math.min(map.width,Math.ceil(bounds.right/TILE));
   const top=Math.max(0,Math.floor(bounds.top/TILE)),bottom=Math.min(map.height,Math.ceil(bounds.bottom/TILE));
   let remaining=EVENT_COUNTS[detail];
   ctx.save();ctx.globalAlpha=.65;
   for(let y=top;y<bottom&&remaining>0;y++)for(let x=left;x<right&&remaining>0;x++){
    const sample=(x*17+y*23+map.seed)>>>0;
    if(sample%13!==0)continue;
    const effect=eventMote(map,y*map.width+x,sample>>>4);
    if(!effect)continue;
    const px=x+.5,py=y+.5;
    spriteAt(map,px,py);
    drawPrefab(ctx,'effect-'+effect,px*TILE,py*TILE,false,time+sample%17/6);
    remaining--;
   }
   ctx.restore();
  }
  if(motion.waypoint){
   const {steps,contact}=motion.waypoint;
   ctx.save();ctx.setTransform(1,0,0,1,0,0);
   ctx.fillStyle='#fff3af';
   for(const [i,point] of steps.entries()){
    if(i%2!==0||!projection.visible(point.x*TILE,point.y*TILE,4))continue;
    const p=projection.project(point.x*TILE,point.y*TILE,1);
    ctx.globalAlpha=.47;
    ctx.fillRect(Math.round(p.x-2),Math.round(p.y-1),4,3);
   }
   if(projection.visible(contact.x*TILE,contact.y*TILE,30)){
    const p=projection.project(contact.x*TILE,contact.y*TILE,29);
    ctx.globalAlpha=.95;
    ctx.beginPath();ctx.moveTo(p.x-5,p.y-5);ctx.lineTo(p.x+5,p.y-5);ctx.lineTo(p.x,p.y+3);ctx.closePath();ctx.fill();
   }
   ctx.restore();
  }
  atmosphere();
  if(!map.interior){
   const hour=map.sunHour??dayHour(c.playtime),night=hour<7||hour>=18;
   if(night){
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    const darkness=clamp(hour>=18?(hour-18)/3:(7-hour)/3,0,1);
    ctx.fillStyle='#101b3c';ctx.globalAlpha=darkness*.38;ctx.fillRect(0,0,vw,vh);ctx.globalAlpha=1;
    ctx.globalCompositeOperation='screen';
    for(const lamp of visible){
     if(!lamp.lantern&&!lamp.asset?.includes('portable-lantern')&&!lamp.asset?.includes('campfire'))continue;
     const p=projection.project(lamp.x*TILE,lamp.y*TILE,9),radius=Math.round(p.scale*(27+Math.sin(time*3+lamp.x)*1.4));
     const glow=ctx.createRadialGradient(p.x,p.y,1,p.x,p.y,radius);
     glow.addColorStop(0,'#ffdf8ed9');glow.addColorStop(.19,'#ffbc506c');glow.addColorStop(1,'#e59b2c00');
     ctx.fillStyle=glow;ctx.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
    }
    ctx.restore();
   }
  }
  if(map.site){
   const p=projection.project(c.position.x*TILE,c.position.y*TILE);
   ctx.save();ctx.setTransform(1,0,0,1,0,0);
   const lightPool=ctx.createRadialGradient(p.x,p.y,Math.min(vw,vh)*.12,p.x,p.y,Math.max(vw,vh)*.7);
   lightPool.addColorStop(0,'#17283700');lightPool.addColorStop(.6,'#17283726');lightPool.addColorStop(1,'#111b32a0');
   ctx.fillStyle=lightPool;ctx.fillRect(0,0,vw,vh);ctx.restore();
  }
  weather(map,time);
  if(shadowAnchors){
   const [a,b]=shadowAnchors;ctx.save();ctx.setTransform(1,0,0,1,0,0);
   ctx.lineWidth=2;ctx.strokeStyle='#0c3333';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
   for(const p of [a,b]){ctx.fillStyle='#ffdf70';ctx.fillRect(Math.round(p.x)-3,Math.round(p.y)-3,6,6);ctx.strokeRect(Math.round(p.x)-3,Math.round(p.y)-3,6,6);}
   ctx.restore();
  }
  if(map.gallery||overview)minimap(map,c.position,residentObjects(map));
 }
 function drawDynamicTerrain(map,time){
  // Revised battles expose a material revision. The tile atlas is recomposed
  // only when actual surface types change, independently of their lifetimes.
  const revision=map.dynamicRevision;
  let signature=revision,active=null;
  if(revision==null){active=Object.entries(map.dynamic||{}).filter(([,field])=>field.until>time);signature=active.map(([i,field])=>i+':'+field.kind).join(';');}
  if(dynamicVisual?.map!==map||dynamicVisual.signature!==signature){
   active??=Object.entries(map.dynamic||{}).filter(([,field])=>field.until>time);
   if(!active.length){dynamicVisual={map,signature,empty:true};return;}
   const grid=map.grid.slice(),affected=new Set();
   for(const [index,field] of active){
    const i=Number(index),x=i%map.width,y=Math.floor(i/map.width);
    grid[i]=field.kind;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     const nx=x+dx,ny=y+dy;
     if(nx>=0&&ny>=0&&nx<map.width&&ny<map.height)affected.add(ny*map.width+nx);
    }
   }
   const xs=[...affected].map(i=>i%map.width),ys=[...affected].map(i=>Math.floor(i/map.width));
   const originX=Math.min(...xs),originY=Math.min(...ys),width=Math.max(...xs)-originX+1,height=Math.max(...ys)-originY+1;
   dynamicVisual={map,signature,grid,affected,originX,originY,width,height,layout:compileLayoutFragment({...map,grid},{x:originX,y:originY,width,height}),frames:new Map()};
  }
  const visual=dynamicVisual;if(visual.empty)return;const phase=Math.floor(time*6)%LIQUID_FRAMES;
  let frame=visual.frames.get(phase);
  if(!frame){
   const surface=document.createElement('canvas');surface.width=visual.width*TILE;surface.height=visual.height*TILE;
   const target=surface.getContext('2d');
   for(const index of visual.affected){
    const x=index%map.width,y=Math.floor(index/map.width),kind=visual.grid[index];
    const localX=x-visual.originX,localY=y-visual.originY,offset=localY*visual.width+localX;
    const sprite=['water','deep','lava'].includes(kind)?terrainTile(kind,(phase+x*3+y)%LIQUID_FRAMES,0,0,TILE):tileCanvas(visual.layout.base[offset],TILE,kind);
    target.drawImage(sprite,localX*TILE,localY*TILE);drawEdges(target,visual.layout,offset,localX*TILE,localY*TILE);
   }
   frame=surface;visual.frames.set(phase,frame);
  }
  projection.plane(ctx,frame,visual.originX*TILE,visual.originY*TILE);
 }
 function battle(b,localSide=0,aim=null){
  adaptive.pause();detail=2;
  fit();const local=b.actors[localSide],enemy=b.actors[1-localSide];
  const sizes=b.actors.map(a=>creatureMetrics(a.species,a.individual));
  const lights=collectBattleLights(b);
  const beamEmitters=new Set([...b.actors.filter(a=>a.cast?.move.shape==='beam'),...(b.beams||[]).map(fx=>fx.source),...(b.pilotEffects||[]).filter(fx=>fx.kind==='solar').map(fx=>fx.source)]);
  const pose=a=>({angle:a.angle,time:b.time,action:a.hitFlash>0?'hurt':a.action,actionAge:a.cast?.move.pilot&&a.cast.initial>.55?a.actionAge%.333:a.actionAge,mode:a.mode,status:a.status?.kind,groundShadow:false});
  const seen=b.actors.filter(a=>combatVisible(b,local,a));
  const smallest=Math.min(...sizes.map(s=>Math.max(s.width,s.height))),biggest=Math.max(...sizes.map(s=>s.height));
  const preferred=b.practice?clamp(5.8*magnification,1.7,7.5):clamp(clamp(40/smallest,2.2,5.5)*magnification,1.5,8),sizeLimit=Math.max(1,vh*.48/biggest);
  const left=Math.min(...seen.map(a=>a.x*TILE-sizes[a.side].width/2)),right=Math.max(...seen.map(a=>a.x*TILE+sizes[a.side].width/2));
  const top=Math.min(...seen.map(a=>a.y*TILE-sizes[a.side].height)),bottom=Math.max(...seen.map(a=>a.y*TILE+8));
  const both=Math.min(vw/(right-left+48),vh/(bottom-top+68)),target=Math.min(preferred,sizeLimit);
  const shared=b.mode==='local-pvp'||Boolean(b.practice),focus=!shared&&both<target*.75;
  const shake=globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches?{x:0,y:0}:practiceShake(b);
  if(!start(b.arena,focus?local.x:(left+right)/(2*TILE),focus?local.y-sizes[localSide].height/(3*TILE):(top+bottom)/(2*TILE),focus?target:Math.min(target,both),shake))return;
  scenery(b.arena,b.time);
  if(b.terrain){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=.12;ctx.fillStyle=paletteColor({electric:'#f5db65',grassy:'#74c35b',misty:'#ead2e9',psychic:'#d19bd6'}[b.terrain.kind]);ctx.fillRect(0,0,vw,vh);ctx.restore();}
  drawDynamicTerrain(b.arena,b.time);
  drawBulbasaurGround(ctx,b,projection,TILE);
  drawElementalGroundLights(ctx,lights,projection,TILE);
  for(const cover of b.arena.cover||[]){if(cover.hp>0&&cover.hp<cover.maxHp){const x=cover.x*TILE,y=cover.y*TILE;projection.billboard(ctx,x,y);pixel(ctx,x-9,y-22,18,3,'#26343b');pixel(ctx,x-9,y-22,18*cover.hp/cover.maxHp,3,'#d4b984');}}
  for(const f of b.fields){if(b.practice||elementalEnabled(b))continue;const color=fieldColors[f.kind]||'#d9c8ed',x=f.x*TILE,y=f.y*TILE;groundAt(x,y);if(f.moveId)drawCombatSprite(ctx,f.moveId,'loop',(b.time*.8)%1,x,y,Math.min(100,f.radius*TILE*1.5));
   if(f.pending){
    const radius=f.radius*TILE,warning=paletteColor(f.kind==='doom-desire'?'#f4df9c':'#d2a5dc');
    ctx.save();ctx.fillStyle=warning;ctx.strokeStyle=warning;ctx.globalAlpha=.14+.12*Math.sin(b.time*8)**2;
    ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.92;ctx.lineWidth=2/cam.scale;ctx.setLineDash([5/cam.scale,4/cam.scale]);ctx.stroke();ctx.setLineDash([]);
    ctx.translate(x,y);ctx.scale(1/cam.scale,1/cam.scale);ctx.textAlign='center';ctx.font='bold 12px monospace';ctx.fillText(Math.max(0,f.life).toFixed(1)+'s',0,4);ctx.restore();continue;
   }
   if(Array.isArray(f.cells)&&f.cells.length){
    ctx.save();ctx.globalAlpha=.22+.09*Math.sin(b.time*12);
    for(const index of f.cells){const xx=(index%b.arena.width)*TILE,yy=Math.floor(index/b.arena.width)*TILE;pixel(ctx,xx,yy,TILE,TILE,color);}
    ctx.globalAlpha=.75;for(let i=0;i<f.cells.length;i+=3){const index=f.cells[i],xx=index%b.arena.width*TILE,yy=Math.floor(index/b.arena.width)*TILE;const phase=Math.floor(b.time*12+i)%9;poly(ctx,[[xx+4,yy+phase],[xx+8,yy+phase-4],[xx+7,yy+phase+2],[xx+12,yy+phase-1]],color);}
    ctx.restore();continue;
   }
   circle(ctx,x,y,f.radius*TILE,color,.25);ctx.strokeStyle=color;ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(x,y,f.radius*TILE,0,Math.PI*2);ctx.stroke();for(let i=0;i<12;i++){const a=i*.524+b.time*1.7;const r=f.radius*TILE*(.5+.35*Math.sin(i*2+b.time*3));pixel(ctx,x+Math.cos(a)*r,y+Math.sin(a)*r,3,3,color);}}
  for(const a of seen){if(a.decoy?.until>b.time){const t=2.8-(a.decoy.until-b.time),x=(a.decoy.x+Math.cos(a.decoy.dir)*t)*TILE,y=(a.decoy.y+Math.sin(a.decoy.dir)*t)*TILE;groundAt(x,y);ctx.save();ctx.globalAlpha=.35;ctx.fillStyle='#d5c5b5';for(let j=0;j<5;j++)ctx.fillRect(x-Math.cos(a.decoy.dir)*j*4,y-Math.sin(a.decoy.dir)*j*4,3,2);ctx.restore();}}
  for(const o of b.arena.objectives){groundAt(o.x*TILE,o.y*TILE);objectiveIcon(ctx,o,b.time);}
  for(const a of seen)if(a.cast&&!a.cast.move.pilot&&(!elementalEnabled(b)||a.cast.move.shape!=='area')){groundAt(a.x*TILE,a.y*TILE);drawTelegraph(ctx,a,projection.project(a.x*TILE,a.y*TILE).scale);}
  beginElementalFrame(ctx,vw,vh);
  beginShadows(b.arena,b.context?.sunHour??dayHour(b.time));
  const depth=terrainDepth(b.arena);
  for(const o of depth)terrainShadow(shadowContext,projection,b.arena,o.cliff,TILE,light,contactContext);
  if(b.arena.plants){for(const plant of b.arena.plants)depth.push({x:plant.x,y:plant.y,plant});}
  for(const f of visibleFeatures){
   if(f.destroyed||!projection.visible(f.x*TILE,f.y*TILE,64))continue;
   worldShadow(b.arena,{...f,treeVisual:forest.get(f),layer:"feature"},b.time);
   depth.push({x:f.x,y:f.y,feature:f});
  }
  for(const a of seen){
   actorShadow(b.arena,a.x,a.y,sizes[a.side],(c,ax,ay)=>drawCreature(c,a.species,a.individual,ax,ay,pose(a)));
   depth.push({x:a.x,y:a.y,actor:a});
  }
  finishShadows();
  depth.sort((a,c)=>order(b.arena,a)-order(b.arena,c));
  for(const entry of depth){
   if(entry.plant){spriteAt(b.arena,entry.x,entry.y);drawSolarLitSprite(ctx,b,projection,TILE,entry.x,entry.y,TILE,TILE,c=>drawPracticePlant(c,entry.plant,b.time,b.arena.weather,TILE),lights);drawObjectCondition(ctx,b,projection,TILE,entry.plant);continue;}
   if(entry.cliff){drawCliff(ctx,projection,b.arena,entry.cliff.x,entry.cliff.y,TILE);continue;}
   if(entry.feature){
    const f=entry.feature,tree=forest.get(f);spriteAt(b.arena,f.x,f.y);
    if(f.kind==='stone'&&b.arena.reactiveObjects){
     const rock=battleRockSprite(b.arena.id,f.variant||0),scale=TILE/20*(f.scale||1);
     drawSolarLitSprite(ctx,b,projection,TILE,f.x,f.y,rock.width*scale,rock.height*scale,c=>drawBattleRock(c,f,TILE,b.arena.id),lights);
     drawObjectCondition(ctx,b,projection,TILE,f);continue;
    }
    const illumination=spriteIllumination(lights,f.x,f.y);
    if(!illumination.length){feature(ctx,f,b.time,b.arena,tree);drawObjectCondition(ctx,b,projection,TILE,f);continue;}
    const asset=tree?.sprite||f.asset||naturalAsset(b.arena,f),image=asset?prefabImage(asset,b.time):null,scale=tree?.scale||f.scale||1;
    drawSolarLitSprite(ctx,b,projection,TILE,f.x,f.y,Math.max(TILE*2,(image?.width||TILE*2)*scale),Math.max(TILE*2,(image?.height||TILE*2)*scale),c=>feature(c,f,b.time,b.arena,tree),lights,illumination);drawObjectCondition(ctx,b,projection,TILE,f);
    continue;
   }
   const a=entry.actor,x=a.x*TILE,y=a.y*TILE,color=a.side?'#ff8f83':'#a3ebc3';
   groundAt(x,y,elevation(b.arena,a.x,a.y));
   if(!b.practice){ctx.strokeStyle=paletteColor(color);ctx.lineWidth=1.5/cam.scale;ctx.beginPath();ctx.ellipse(x,y+3,Math.max(3,a.radius*TILE),Math.max(2,a.radius*TILE*.45),0,0,Math.PI*2);ctx.stroke();}
   spriteAt(b.arena,a.x,a.y);
   if(b.tactical&&a.dodge>0){
    ctx.save();
    for(let i=3;i>=1;i--){ctx.globalAlpha=.13+i*.025;drawCreature(ctx,a.species,a.individual,x-a.dodgeX*i*4,y-a.dodgeY*i*4,pose(a));}
    ctx.restore();
   }
   drawSolarLitSprite(ctx,b,projection,TILE,a.x,a.y,sizes[a.side].width+TILE,sizes[a.side].height+TILE*2,c=>{
    c.save();if(b.practice&&concealedByPlants(b.arena,a)&&!a.cast&&!a.volatile.revealed)c.globalAlpha=.55;
    drawCreature(c,a.species,a.individual,x,y-(a.volatile.jump?Math.sin(Math.PI*a.volatile.jump/.43)*TILE*.9:0),pose(a));c.restore();
   },lights);
   if(a.shield>0){ctx.strokeStyle=paletteColor('#7ce2ff');ctx.beginPath();ctx.ellipse(x,y-sizes[a.side].height*.45,Math.max(5,sizes[a.side].width*.55+3),Math.max(6,sizes[a.side].height*.55+3),0,0,Math.PI*2);ctx.stroke();}
  }
  drawPracticeLighting(ctx,b,projection,TILE,vw,vh);
  drawPracticeMobility(ctx,b,projection,TILE,seen);
  drawBulbasaurEffects(ctx,b,projection,TILE);
  drawCommonBeams(ctx,b,projection,TILE,seen);
  drawElementalLightPools(ctx,lights,projection,TILE);
  for(const actor of seen)drawActorConditions(ctx,b,projection,TILE,actor,sizes[actor.side]);
  if(b.arena.plants){drawPlantBursts(ctx,b.arena,projection,TILE,b.time);drawPlantProgress(ctx,b.arena,projection,TILE);}
  // Draw over the depth-sorted terrain so health remains readable at every size.
  if(!b.practice)for(const a of seen){
   const x=a.x*TILE,y=a.y*TILE,h=sizes[a.side].height+(a.mode==='fly'?12:0),color=a.side?'#ff8f83':'#a3ebc3';
   spriteAt(b.arena,a.x,a.y);
   const factor=projection.project(x,y).scale,barWidth=clamp(sizes[a.side].width,14/factor,38/factor),barHeight=3/factor;
   const top=y-h-5/cam.scale;
   ctx.fillStyle=paletteColor('#26343b');ctx.fillRect(x-barWidth/2,top,barWidth,barHeight);ctx.fillStyle=paletteColor(color);ctx.fillRect(x-barWidth/2,top,barWidth*clamp(a.hp/a.maxHp,0,1),barHeight);
   if(a.status||a.volatile.confusion||a.volatile.trap){ctx.save();ctx.translate(x,top);ctx.scale(1/cam.scale,1/cam.scale);drawStatus(ctx,a.status?.kind||(a.volatile.confusion?'confusion':'trap'),0,0,b.time);ctx.restore();}
  }
  for(const p of b.projectiles){if(!projection.visible(p.x*TILE,p.y*TILE,TILE*5))continue;projection.billboard(ctx,p.x*TILE,p.y*TILE);drawProjectile(ctx,p,TILE,b.time);}
  for(const e of b.events){
   const age=b.time-e.t;if(age>.65||!Number.isFinite(e.x))continue;
   const x=e.x*TILE,y=e.y*TILE;projection.billboard(ctx,x,y);
   if(e.type==='effect'&&!e.pilotFx)drawEffect(ctx,e,age,TILE);
   if(e.type==='clash')drawClash(ctx,e,age,TILE);
   if(e.type==='technique'){const move=moveProfile(e.move);if(move)drawTechniqueCue(ctx,{...move,power:e.power??move.power},x,y,TILE*(e.radius||1),1-age/.65,b.time);}
  }
  flushElementalFrame(ctx);
  // Preserve the caster's crisp silhouette through the intense bloom.
  // Keep the two active bodies readable through the beam. The directional
  // light still affects both their pixels and nearby environmental sprites.
  for(const source of seen.filter(actor=>beamEmitters.has(actor)||actor.hitFlash>0&&(b.beams?.length||b.pilotEffects?.some(fx=>fx.kind==='solar')))){
   spriteAt(b.arena,source.x,source.y);
   drawSolarLitSprite(ctx,b,projection,TILE,source.x,source.y,sizes[source.side].width+TILE,sizes[source.side].height+TILE*2,c=>{
    drawCreature(c,source.species,source.individual,source.x*TILE,source.y*TILE,pose(source));
   },lights);
   drawActorConditions(ctx,b,projection,TILE,source,sizes[source.side]);
  }
  // Combat feedback is drawn in screen space so it remains readable at every zoom.
  const feedback=b.events.filter(e=>['hit','immune','miss'].includes(e.type)&&b.time-e.t<=1.05&&Number.isFinite(e.x));
  for(const [index,e] of feedback.entries()){
   const age=b.time-e.t,p=projection.project(e.x*TILE,e.y*TILE),actorSize=sizes[e.side];
   const offset=feedback.slice(index+1).filter(other=>other.side===e.side).length;
   const x=clamp(p.x+(offset%2?1:-1)*Math.ceil(offset/2)*34,48,vw-48);
   const baseY=p.y-Math.min(65,(actorSize?.height||12)*p.scale*.85)-14-age*65-offset*10;
   const mobile=vw<600,numberSize=e.critical?(mobile?31:38):(mobile?26:32);
   const color=COLORS[e.element]||'#fff1b7',labels=[];
   if(e.type==='hit'&&(!e.totalStrikes||e.totalStrikes<=3||offset===0)){
    const mult=e.typeMultiplier??e.effectiveness??1;
    if(mult>1.001)labels.push({text:'SUPER ×'+Number(mult.toFixed(2)),color:'#ffd16f'});
    if(mult<.999)labels.push({text:'RESIST ×'+Number(mult.toFixed(2)),color:'#9fd8ff'});
    if(e.critical)labels.push({text:'CRITICAL',color:'#ffe38a'});
    const boost=(e.powerModifier??1)*(e.passiveAttack??1),reduction=e.passiveDefense??1;
    if(boost>1.06)labels.push({text:'BOOST +'+Math.round((boost-1)*100)+'%',color:'#aef3bc'});
    else if(boost<.94)labels.push({text:'POWER −'+Math.round((1-boost)*100)+'%',color:'#b6d9ed'});
    if(reduction<.999)labels.push({text:'DEFENSE −'+Math.round((1-reduction)*100)+'%',color:'#9fd8ff'});
    if(e.absorbed>0)labels.push({text:'SHIELD '+Math.round(e.absorbed),color:'#a6efff'});
   }
   const y=clamp(baseY-Math.max(0,labels.length-1)*14,82,vh-30);
   ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=Math.min(1,(1.05-age)/.25);ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
   const paint=(text,px,py,size,fill,italic=false)=>{
    ctx.font=(italic?'italic ':'')+'900 '+size+'px system-ui';ctx.strokeStyle='#111820';ctx.lineWidth=italic?7:4;ctx.strokeText(text,px,py);
    if(italic){ctx.strokeStyle='#ffffff';ctx.lineWidth=2.5;ctx.strokeText(text,px,py);}
    ctx.fillStyle=fill;ctx.fillText(text,px,py);
   };
   const label=e.type==='immune'?'IMMUNE':e.type==='miss'?'MISS':(e.critical?'!':'')+Math.round(e.damage);
   paint(label,x,y,e.type==='hit'?numberSize:mobile?18:21,e.type==='hit'?color:'#e0e6ee',e.type==='hit');
   for(const [i,label] of labels.entries())paint(label.text,x,y+numberSize*.55+8+i*14,mobile?11:13,label.color);
   ctx.restore();
  }
  atmosphere();weather(b.arena,b.time);
  if(aim){
   const rect=canvas.getBoundingClientRect(),point=aim.world?projection.project(aim.world.x*TILE,aim.world.y*TILE):null,x=point?point.x:aim.x-rect.left,y=point?point.y:aim.y-rect.top;
   if(x>=0&&x<vw&&y>=0&&y<vh){
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.strokeStyle=paletteColor('#fff0a8');ctx.lineWidth=1.5;
    ctx.beginPath();if(!b.practice)ctx.arc(x,y,7,0,Math.PI*2);ctx.moveTo(x-11,y);ctx.lineTo(x-4,y);ctx.moveTo(x+4,y);ctx.lineTo(x+11,y);ctx.moveTo(x,y-11);ctx.lineTo(x,y-4);ctx.moveTo(x,y+4);ctx.lineTo(x,y+11);ctx.stroke();ctx.restore();
   }
  }
  if(b.mode==='network'&&!b.tactical)minimap(b.arena,local,[{x:enemy.x,y:enemy.y,kind:'opponent'}]);
  const {x:sx,y:sy}=projection.project(enemy.x*TILE,enemy.y*TILE);
  if(!b.practice&&(sx<8||sx>vw-8||sy<40||sy>vh-90)){
   ctx.save();ctx.setTransform(1,0,0,1,0,0);
   const x=clamp(sx,24,vw-24),y=clamp(sy,100,vh-130),ang=Math.atan2(sy-y,sx-x);
   ctx.translate(x,y);ctx.rotate(ang);poly(ctx,[[9,0],[-6,-6],[-6,6]],'#f38e7c');ctx.restore();
  }
 }
 return {world,battle,prepareWorld,ready:groundReady,renderStats(){return {detail,chunks:chunks.length,visible:shownChunks.length,prepared:chunks.filter(chunk=>chunk.cells).length,cacheBytes:rasters.bytes,rasters:rasters.count};},setOverview(value){overview=Boolean(value);},zoomBy(factor){magnification=clamp(magnification*factor,.44,1.8);},point(clientX,clientY){const r=canvas.getBoundingClientRect();const p=projection?.unproject(clientX-r.left,clientY-r.top);return p?{x:p.x/TILE,y:p.y/TILE}:{x:cam.x/TILE,y:cam.y/TILE};}};
}
