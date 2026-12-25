import data from './tile-data.js';
import {shadowFootFromPixels} from './scene3d.js';
import {METATILES,metatileId,EMPTY_TILE} from './tile-layout.js';
import {treeAsset,treeSpecies} from './environment.js';
export const TILE_FILE='tiles.webp?v='+data.revision;
export const DIALOGUE_FILE='dialogue-portraits.webp?v='+data.faceAtlas.revision;
const regionalFiles=Object.fromEntries(Object.entries(data.regionalPages).map(([name,page])=>[name,page.file+'?v='+page.revision]));
export const REGIONAL_TILE_FILES=Object.values(regionalFiles);
export const LIQUID_FRAMES=data.metatiles.water.length;
export const PALETTES=Object.fromEntries(Object.entries(data.palettes).map(([k,bank])=>[k,bank.map(rgb=>'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join(''))]));
let atlas,dialogueAtlas;
const dialogueCache=new Map(),regionalImages=new Map();
const cache=new Map();
const prefabCache=new Map(),humanCache=new Map(),finishCache=new Map();
const shoreEdges=new Set(Object.entries(data.transitions).filter(([pair])=>{
 const [outer,inner]=pair.split(':');
 return ['water','deep'].includes(outer)&&!['water','deep','lava'].includes(inner);
}).flatMap(([,quadrants])=>quadrants.flat()));
const palettePagePixels=new WeakMap();
// Human frames are 16 × 24 RGBA: 256 live frames use at most 384 KiB of pixels.
const HUMAN_CACHE_LIMIT=256;
function image(){if(!atlas){atlas=new Image();atlas.src=new URL('../../../img/field-league/'+TILE_FILE,import.meta.url).href;}return atlas;}
function dialogueImage(){
 if(!dialogueAtlas){
  dialogueAtlas=new Image();
  dialogueAtlas.src=new URL('../../../img/field-league/'+DIALOGUE_FILE,import.meta.url).href;
 }
 return dialogueAtlas;
}
function dialoguePrefab(name,[x,y,width,height]){
 if(dialogueCache.has(name))return dialogueCache.get(name);
 const image=dialogueImage();
 if(!image.complete||!image.naturalWidth)return null;
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 ctx.drawImage(image,x,y,width,height,0,0,width,height);
 dialogueCache.set(name,canvas);
 return canvas;
}
export function groundState(){const im=image();return !im.complete?'loading':im.naturalWidth>0?'ready':'error';}
export function groundReady(){return groundState()==='ready';}
function regionalImage(page){
 let result=regionalImages.get(page);
 if(!result){
  result=new Image();
  result.src=new URL('../../../img/field-league/'+regionalFiles[page],import.meta.url).href;
  regionalImages.set(page,result);
 }
 return result;
}
function drawTile(ctx,id,x,y,scale=1,im=image(),cols=data.cols){
 if(!im.complete||!im.naturalWidth)return;
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(im,id%cols*8,Math.floor(id/cols)*8,8,8,Math.round(x),Math.round(y),8*scale,8*scale);
}
function nativeFrame(frame,width,height,frames,limit=0,im=image(),cols=data.cols){
 let canvas=frames.get(frame);
 if(canvas){
  if(limit){frames.delete(frame);frames.set(frame,canvas);}
  return canvas;
 }
 canvas=document.createElement('canvas');canvas.width=width*8;canvas.height=height*8;
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 frame.forEach((id,i)=>drawTile(ctx,id,i%width*8,Math.floor(i/width)*8,1,im,cols));
 frames.set(frame,canvas);
 if(limit&&frames.size>limit)frames.delete(frames.keys().next().value);
 return canvas;
}
export function terrainTile(kind,variant,edge,season,size=16){return tileCanvas(metatileId(kind,variant),size,kind);}
export function tileCanvas(id,size=16,kind='grass'){
 const key=id+':'+size+':'+groundReady();if(cache.has(key))return cache.get(key);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d');
 if(groundReady())METATILES[id].forEach((id,i)=>drawTile(ctx,id,i%2*size/2,Math.floor(i/2)*size/2,size/16));
 else{ctx.fillStyle=PALETTES[kind]?.[0]||'#759853';ctx.fillRect(0,0,size,size);}
 cache.set(key,canvas);return canvas;
}
const junctionCache=new Map(),junctionPixels=new Map();
function nativeTilePixels(id){
 let pixels=junctionPixels.get(id);
 if(!pixels){
  pixels=new Uint8ClampedArray(16*16*4);
  // Reuse the atlas pixel buffer already shared by palette variants; avoid
  // a separate GPU/canvas readback for every terrain tile.
  copyPalettePixels(pixels,METATILES[id],2,image(),data.cols);
  junctionPixels.set(id,pixels);
 }
 return pixels;
}
export function terrainPixelData(kind,variant){return nativeTilePixels(metatileId(kind,variant));}
// Bilinear weights match at shared vertices and along tile borders. At the
// centre the original art is preserved; only a narrow native-pixel band blends.
export function junctionWeights(q,x,y){
 const dx=q%2?7-x:x,dy=q>=2?7-y:y;
 const curve=d=>{const t=Math.max(0,1-d/5);return t*t*(3-2*t)*.5;};
 const h=curve(dx),v=curve(dy);
 return [(1-h)*(1-v),h*(1-v),(1-h)*v,h*v];
}
const junctionWeightTable=Array.from({length:4},(_,q)=>Array.from({length:64},(_,i)=>junctionWeights(q,i%8,Math.floor(i/8))));
function junctionTile(materials,base,q){
 const key=[base,q,...materials].join(':');let tile=junctionCache.get(key);
 if(tile){junctionCache.delete(key);junctionCache.set(key,tile);return tile;}
 const sources=materials.map(material=>nativeTilePixels(material===materials[0]?base:metatileId(material,0)));
 tile=document.createElement('canvas');tile.width=tile.height=8;
 const ctx=tile.getContext('2d'),image=ctx.createImageData(8,8);
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const weights=junctionWeightTable[q][y*8+x],px=(q%2)*8+x,py=Math.floor(q/2)*8+y,src=(py*16+px)*4,dst=(y*8+x)*4;
  // A stable pixel-grain mask retains crisp texture detail inside the blend.
  // Every material has a chance proportional to its vertex weight.
  let grain=(Math.imul(px+1,374761393)^Math.imul(py+1,668265263))>>>0;
  grain=Math.imul(grain^(grain>>>13),1274126177)>>>0;
  let threshold=(grain+.5)/4294967296,selected=0;
  while(selected<3&&threshold>=weights[selected])threshold-=weights[selected++];
  for(let channel=0;channel<3;channel++){
   const mixed=sources[0][src+channel]*weights[0]+sources[1][src+channel]*weights[1]+sources[2][src+channel]*weights[2]+sources[3][src+channel]*weights[3];
   image.data[dst+channel]=Math.round(mixed*.42+sources[selected][src+channel]*.58);
  }
  image.data[dst+3]=255;
 }
 ctx.putImageData(image,0,0);junctionCache.set(key,tile);
 if(junctionCache.size>512)junctionCache.delete(junctionCache.keys().next().value);
 return tile;
}
export function drawEdges(ctx,layout,index,x,y,shoreOnly=false){
 if(!groundReady())return;
 for(let q=0;q<4;q++){
  const junction=!shoreOnly&&layout.junctions?.[index*4+q];
  if(junction){ctx.drawImage(junctionTile(junction,layout.base[index],q),x+(q%2)*8,y+Math.floor(q/2)*8);continue;}
  for(let layer=0;layer<2;layer++){
   const id=layout.overlays[index*8+q*2+layer];if(id===EMPTY_TILE||shoreOnly&&!shoreEdges.has(id))continue;
   const frame=data.edgeFrames[id];
   if(frame)drawTile(ctx,frame[0],x+(q%2)*8,y+Math.floor(q/2)*8);
  }
 }
}
// Palette finishes are recipes, not extra atlas frames. Recolour the native
// pixels once per visible frame and retain a bounded runtime cache.
function copyPalettePixels(target,frame,width,atlas,cols){
 let pixels=palettePagePixels.get(atlas);
 if(!pixels){
  const canvas=document.createElement('canvas');
  canvas.width=atlas.naturalWidth;canvas.height=atlas.naturalHeight;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(atlas,0,0);
  pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  palettePagePixels.set(atlas,pixels);
 }
 const atlasStride=atlas.naturalWidth*4,frameStride=width*8*4;
 for(let index=0;index<frame.length;index++){
  const tile=frame[index];
  const from=(Math.floor(tile/cols)*8)*atlasStride+(tile%cols)*32;
  const to=(Math.floor(index/width)*8)*frameStride+(index%width)*32;
  for(let row=0;row<8;row++){
   const offset=from+row*atlasStride;
   target.set(pixels.subarray(offset,offset+32),to+row*frameStride);
  }
 }
}
function applyPalette(pixels,finish,factors){
 if(!factors||finish==='original')return;
 const seasonal=['spring','summer','autumn','winter'].includes(finish);
 for(let i=0;i<pixels.length;i+=4){
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
  if(!pixels[i+3]||Math.max(r,g,b)<43||seasonal&&!(g>r*.95&&g>b*1.08))continue;
  if(finish==='autumn'){pixels[i]=Math.trunc(g*1.29);pixels[i+1]=Math.trunc(g*.88);pixels[i+2]=Math.trunc(b*.7);}
  else if(finish==='winter'){pixels[i]=Math.trunc(r*.55+112);pixels[i+1]=Math.trunc(g*.55+112);pixels[i+2]=Math.trunc(b*.55+132);}
  else if((finish==='wet'||finish==='dry')&&g>r*1.05&&g>b*1.10){
   // Muted silt greens and ochre dune grasses share the same source frames.
   const luminance=r*.28+g*.55+b*.17;
   pixels[i]=Math.round(r*.40+luminance*.60+(finish==='dry'?15:0));
   pixels[i+1]=Math.round(g*.50+luminance*.50-(finish==='dry'?9:14));
   pixels[i+2]=Math.round(b*.40+luminance*.60-(finish==='dry'?18:8));
  }else{pixels[i]=Math.trunc(r*factors[0]);pixels[i+1]=Math.trunc(g*factors[1]);pixels[i+2]=Math.trunc(b*factors[2]);}
 }
}
const habitatSourcePixels=new WeakMap(),habitatGrassFrames=new WeakMap();
function finishedFrame(source,key,finish,frame,width,atlas,cols,forHabitat){
 const factors=data.environment.finishes?.[finish],colored=Boolean(factors&&finish!=='original');
 let canvas=colored?finishCache.get(key):source;
 if(canvas){
  if(colored){finishCache.delete(key);finishCache.set(key,canvas);}
  if(forHabitat&&!habitatGrassFrames.has(canvas)&&!habitatSourcePixels.has(canvas)){
   const pixels=new Uint8ClampedArray(canvas.width*canvas.height*4);
   copyPalettePixels(pixels,frame,width,atlas,cols);
   applyPalette(pixels,finish,factors);
   habitatSourcePixels.set(canvas,pixels);
  }
  return canvas;
 }
 canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
 const ctx=canvas.getContext('2d');
 const image=ctx.createImageData(canvas.width,canvas.height),pixels=image.data;
 copyPalettePixels(pixels,frame,width,atlas,cols);
 applyPalette(pixels,finish,factors);
 if(forHabitat)habitatSourcePixels.set(canvas,pixels);
 ctx.putImageData(image,0,0);canvas.shadowSource=source;finishCache.set(key,canvas);
 if(finishCache.size>1024)finishCache.delete(finishCache.keys().next().value);
 return canvas;
}
// Mesh colours use the same named palette finishes as their textures.
export function prefabColor(hex,name){
 const finish=data.objects[name]?.finish,factors=data.environment.finishes?.[finish];
 if(!factors)return hex;
 const rgb=[1,3,5].map((i,j)=>Math.max(0,Math.min(255,Math.trunc(parseInt(hex.slice(i,i+2),16)*factors[j]))));
 return '#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('');
}
export function prefabImage(name,time=0,x=0,y=0,forHabitat=false){
 const variant=data.objects[name];if(!variant)return null;
 if(variant.portrait)return dialoguePrefab(name,variant.portrait);
 if(!groundReady())return null;
 const source=data.objects[variant.source||name];
 let frame=source.tiles,index=0;
 if(source.frames){
  const phase=Math.abs(Math.imul(Math.floor(x/16),17)+Math.imul(Math.floor(y/16),31));
  index=(Math.floor(Math.max(0,time)*source.fps)+phase)%source.frames.length;
  frame=source.frames[index];
 }
 const page=source.page,im=page?regionalImage(page):image();
 if(!im.complete||!im.naturalWidth)return null;
 const cols=page?data.regionalPages[page].cols:data.cols;
 const sprite=nativeFrame(frame,source.width,source.height,prefabCache,1024,im,cols);
 const support=source.shadowFeet?.[index];
 if(support&&!sprite.shadowFoot){
  const [left,right,y,band,top,minX,maxX]=support;
  sprite.shadowFoot={left,right,y,band,top,minX,maxX};
 }
 return finishedFrame(sprite,name+':'+index,variant.finish,frame,source.width,im,cols,forHabitat);
}
export function drawPrefab(ctx,name,x,y,flip=false,time=0){
 const sprite=prefabImage(name,time,x,y);if(!sprite)return false;
 ctx.imageSmoothingEnabled=false;
 if(flip){
  ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(-1,1);
  ctx.drawImage(sprite,-sprite.width/2,-sprite.height);ctx.restore();
 }else ctx.drawImage(sprite,Math.round(x)-sprite.width/2,Math.round(y)-sprite.height);
 return true;
}
// A continuous vegetation field needs soft, colored edges where the same
// upright grass tile meets its neighbor. Cache by resolved atlas frame.
export function drawHabitatGrass(ctx,name,x,y,flip,time){
 const source=prefabImage(name,time,x,y,true);if(!source)return false;
 let sprite=habitatGrassFrames.get(source);
 if(!sprite){
  sprite=document.createElement('canvas');sprite.width=source.width;sprite.height=source.height;
  const surface=sprite.getContext('2d');
  const image=surface.createImageData(sprite.width,sprite.height),pixels=image.data;
  pixels.set(habitatSourcePixels.get(source));
  habitatSourcePixels.delete(source);
  let red=0,green=0,blue=0,count=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]&&Math.max(pixels[i],pixels[i+1],pixels[i+2])>95){
   red+=pixels[i];green+=pixels[i+1];blue+=pixels[i+2];count++;
  }
  if(count)for(let i=0;i<pixels.length;i+=4){
   if(!pixels[i+3]||Math.max(pixels[i],pixels[i+1],pixels[i+2])>=75)continue;
   pixels[i]=Math.round(red/count*.55);pixels[i+1]=Math.round(green/count*.58);pixels[i+2]=Math.round(blue/count*.55);
  }
  surface.putImageData(image,0,0);habitatGrassFrames.set(source,sprite);
 }
 ctx.save();ctx.translate(Math.round(x),Math.round(y));if(flip)ctx.scale(-1,1);
 ctx.drawImage(sprite,-sprite.width/2,-sprite.height);ctx.restore();return true;
}
const scenery=['oak','pine','willow','blossom','palm','maple','snowtree','acacia','boulder','sandstone','crystal','basalt','flowers','reeds','berries','fern'];
const furniture=['clinic','shop','captain','tower','lab','camp','shelter','collector','bed','shelf','console','pillar','counter','desk','crate','planter'];
const decorativePlants=[
 ['flowers','lowflowers','clover','mushrooms'],
 ['reeds','tallgrass','drygrass','twig'],
 ['berries','leafpile','lowflowers','clover'],
 ['fern','lowgrass','pebbles','leafpile']
];
export function drawScenerySprite(ctx,index,x,y,options={}){
 const variants=decorativePlants[index-12];
 const detail=(Math.imul(Math.floor(x/16),17)+Math.imul(Math.floor(y/16),31))>>>0;
 const name=variants?variants[detail%variants.length]:scenery[index];
 return drawPrefab(ctx,name,x,y,options.flip,options.time);
}
export function drawFurniture(ctx,index,x,y,options={}){return drawPrefab(ctx,furniture[index],x,y,options.flip,options.time);}
export function drawBuilding(ctx,x,y,kind,time=0){
 return drawPrefab(ctx,kind,x,y,false,time);
}
export function resourceAsset(kind,map,ground,position){
 if(kind==='wood'&&(['ice','ruins'].includes(ground)||ground==='rock'&&!['frost','crag','volcano'].includes(map?.id)))return 'scenery-wood-stack-original';
 if(kind==='fiber'&&(['ice','ruins'].includes(ground)||ground==='rock'&&!['crag','volcano','frost'].includes(map?.id)))return 'scenery-supply-sack-original';
 if(kind==='food'&&['ice','snow','rock','sand','ruins'].includes(ground))return 'scenery-market-basket-original';
 if(kind==='wood'){
  const base=map?.id==='frost'?'snowtree':map?.id==='coast'?'palm':['crag','volcano'].includes(map?.id)?'acacia':'oak';
  if(!map||!position)return base;
  const mature=treeAsset(map,position,treeSpecies(map,position),'mature');
  return data.objects[mature]?mature:base;
 }
 if(kind==='fiber')return map?.id==='frost'?'veg-snow-grass-winter-mature':['coast','crag','volcano'].includes(map?.id)?'drygrass':'reeds';
 if(map&&position&&(kind==='stone'||kind==='ore')){
  const variation=(Math.imul(Math.floor(position.x),17)+Math.imul(Math.floor(position.y),31)+(map.seed||0))>>>0;
  const stones=map.id==='frost'?['scenery-ice-rock-original','boulder']:map.id==='volcano'?['basalt','scenery-stone-stack-stone']:map.id==='coast'||map.id==='crag'?['sandstone','scenery-stone-stack-dry']:['boulder','scenery-stone-stack-moss','scenery-stone-stack-stone'];
  const ores=map.id==='volcano'?['scenery-rose-crystal-original','scenery-gold-deposit-original']:map.id==='frost'?['crystal','scenery-jade-crystal-original']:map.id==='coast'||map.id==='crag'?['scenery-amber-crystal-original','scenery-gold-deposit-original']:['crystal','scenery-jade-crystal-original','scenery-ore-stone-original'];
  const options=kind==='stone'?stones:ores;
  return options[variation%options.length];
 }
 return {stone:'boulder',ore:'crystal',food:'berrybush',water:'spring',cache:'cache',gate:'gate',door:'door',beacon:'beacon'}[kind];
}
export function drawResource(ctx,kind,x,y,time=0,map,ground,position){
 const name=resourceAsset(kind,map,ground,position);
 return name?drawPrefab(ctx,name,x,y+2,false,time):false;
}
function direction8(angle){return ((Math.round((angle-Math.PI/2)/(Math.PI/4))%8)+8)%8;}
function drawHumanFrame(ctx,frame,x,y){
 if(!groundReady())return false;
 const sprite=nativeFrame(frame,2,3,humanCache,HUMAN_CACHE_LIMIT);
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(sprite,x-8,y-24);
 return true;
}
function motionFrame(person,angle,time,moving,running){
 const direction=direction8(angle);
 if(!moving)return person.idleFrames[direction];
 running=running||moving==='run';
 const step=Math.floor(Math.max(0,time)*(running?14:9))%person.steps;
 return (running?person.runFrames:person.frames)[direction*person.steps+step];
}
export function trainerImage(angle,time,moving,running){
 if(!groundReady())return null;
 const frame=motionFrame(data.trainer,angle,time,moving,running);
 const sprite=nativeFrame(frame,2,3,humanCache,HUMAN_CACHE_LIMIT);
 return withHumanShadow(sprite,frame);
}
// Compose the independently packed workwear on the same source pose used
// for selection outlines and shadows. Numeric outfit IDs support older saves.
const outfitNames=Object.keys(data.workwear);
const outfitFrames=new WeakMap();
const humanPixels=new WeakMap();
function pixelsForHuman(sprite,frame){
 let pixels=humanPixels.get(sprite);
 if(!pixels){
  pixels=new Uint8ClampedArray(sprite.width*sprite.height*4);
  copyPalettePixels(pixels,frame,2,image(),data.cols);
  humanPixels.set(sprite,pixels);
 }
 return pixels;
}
function withHumanShadow(sprite,frame){
 sprite.shadowFoot??=shadowFootFromPixels(pixelsForHuman(sprite,frame),sprite.width,sprite.height);
 return sprite;
}
function addOutfit(sprite,frame,outfit,direction,pose){
 const name=Number.isInteger(outfit)?outfitNames[outfit]:outfit;
 const design=data.workwear[name];
 if(!design)return withHumanShadow(sprite,frame);
 let variants=outfitFrames.get(sprite);
 if(!variants){variants=new Map();outfitFrames.set(sprite,variants);}
 const key=name+':'+direction+':'+pose;
 if(variants.has(key))return variants.get(key);
 const canvas=document.createElement('canvas');
 canvas.width=sprite.width;canvas.height=sprite.height;
 const draw=canvas.getContext('2d');draw.drawImage(sprite,0,0);
 const pixels=pixelsForHuman(sprite,frame).slice();
 const stride=canvas.width*4;
 let head=0;
 while(head<canvas.height&&!pixels.subarray(head*stride,(head+1)*stride).some((alpha,i)=>i%4===3&&alpha>128))head++;
 const outfitFrame=design[direction*9+pose];
 const overlay=nativeFrame(outfitFrame,2,3,humanCache,HUMAN_CACHE_LIMIT);
 const offset=Math.max(0,head-2);
 draw.drawImage(overlay,0,offset);
 const overlayPixels=pixelsForHuman(overlay,outfitFrame);
 // Source-over alpha of the two atlas layers supplies the same support bounds.
 for(let i=3,j=offset*stride+3;j<pixels.length;i+=4,j+=4){
  const alpha=overlayPixels[i];
  pixels[j]=alpha+Math.round(pixels[j]*(255-alpha)/255);
 }
 canvas.shadowFoot=shadowFootFromPixels(pixels,canvas.width,canvas.height);
 variants.set(key,canvas);
 return canvas;
}
export function personImage(name,angle,outfit,step=0,running=false){
 if(!groundReady())return null;
 const person=data.people[name]||data.people['Station assistant'];
 const direction=direction8(angle),stride=Math.min(person.steps,Math.floor(step));
 const frame=stride>0?(running?person.runFrames:person.frames)[direction*person.steps+stride-1]:person.idleFrames[direction];
 const pose=stride>0?stride+(running?4:0):0;
 return addOutfit(nativeFrame(frame,2,3,humanCache,HUMAN_CACHE_LIMIT),frame,outfit??name,direction,pose);
}
export function drawTrainer(ctx,x,y,angle=Math.PI/2,time=0,moving=false,running=false){
 return drawHumanFrame(ctx,motionFrame(data.trainer,angle,time,moving,running),x,y);
}
export function drawPerson(ctx,name,x,y,angle=Math.PI/2,step=0,running=false,outfit){
 const sprite=personImage(name,angle,outfit,step,running);
 if(!sprite)return false;
 ctx.imageSmoothingEnabled=false;ctx.drawImage(sprite,x-8,y-24);
 return true;
}
export function drawPersonMotion(ctx,name,x,y,angle=Math.PI/2,time=0,moving=false,running=false){
 const person=data.people[name]||data.people['Station assistant'];
 return drawHumanFrame(ctx,motionFrame(person,angle,time,moving,running),x,y);
}
export function personPortrait(name,expression='neutral',role){
 const regional=data.regionalPortraits[role]||data.regionalPortraits[name];
 const portraits=regional||(data.people[name]||data.people['Station assistant']).portraits;
 const [x,y,w,h]=portraits[expression]||portraits.neutral;
 const url=new URL('../../../img/field-league/'+DIALOGUE_FILE,import.meta.url).href;
 const {width,height}=data.faceAtlas;
 return '<svg class="fl-face" width="100" height="100" viewBox="'+x+' '+y+' '+w+' '+h+'" shape-rendering="crispEdges" aria-hidden="true" style="image-rendering:pixelated"><image href="'+url+'" width="'+width+'" height="'+height+'" style="image-rendering:pixelated"/></svg>';
}
export function clearScenery(){cache.clear();prefabCache.clear();finishCache.clear();humanCache.clear();dialogueCache.clear();regionalImages.clear();atlas=null;dialogueAtlas=null;}
