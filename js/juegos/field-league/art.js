import manifest,{faces,faceRows} from './art-data.js';
import worldSprites,{pages as worldPages} from './world-art.js';
import {paletteColor} from './palette.js';
const root=new URL('../../../img/field-league/',import.meta.url);
const cache=new Map(),recolors=new Map(),worldCache=new Map();
const budget=96*1024*1024;
let bytes=0,worldBytes=0,recolorBytes=0,portraitImage,shinyPortraitImage;
export const artURL=name=>new URL(name,root).href;
function load(page){
  if(!page)return null;
  const key=page.file;
  if(cache.has(key)){const entry=cache.get(key);cache.delete(key);cache.set(key,entry);return entry.image;}
  const image=new Image();image.decoding='async';image.src=artURL(key);
  const size=page.width*page.height*4;cache.set(key,{image,size});bytes+=size;
  while(bytes>budget&&cache.size>3){const [id,old]=cache.entries().next().value;cache.delete(id);bytes-=old.size;}
  return image;
}
function loadWorld(page){
 if(!page)return null;
 const key=page.file,previous=worldCache.get(key);
 if(previous){worldCache.delete(key);worldCache.set(key,previous);return previous.image;}
 const image=new Image();image.decoding='async';image.src=artURL(key);
 const size=page.width*page.height*4;
 worldCache.set(key,{image,size});worldBytes+=size;
 while(worldBytes>9*1024*1024&&worldCache.size>1){
  const [id,old]=worldCache.entries().next().value;
  worldCache.delete(id);worldBytes-=old.size;
 }
 return image;
}
export function prefetch(ids){for(const id of new Set(ids)){const entry=manifest[id];if(entry?.pages?.length)load(entry.pages[0]);}}
export function clearArt(){cache.clear();recolors.clear();worldCache.clear();bytes=0;worldBytes=0;recolorBytes=0;}
export function drawPortrait(ctx,id,x,y,size=30,shiny=false){
  if(shiny&&!shinyPortraitImage){shinyPortraitImage=new Image();shinyPortraitImage.src=artURL('portraits-shiny.webp');}
  if(!portraitImage){portraitImage=new Image();portraitImage.src=artURL('portraits.webp');}
  const image=shiny?shinyPortraitImage:portraitImage;
  if(image.complete&&image.naturalWidth){const i=id-1;ctx.imageSmoothingEnabled=false;ctx.drawImage(image,i%16*64,Math.floor(i/16)*64,64,64,x-size/2,y-size/2,size,size);}
}
export function portrait(id,shiny=false,gender='none'){
  const index=id-1;
  return '<span class="fl-portrait'+(shiny?' shiny':'')+(gender==='female'?' female':'')+'" style="--portrait-x:'+((index%16)*100/15)+'%;--portrait-y:'+Math.floor(index/16)*100/9+'%"></span>';
}
export function face(id,expression='normal',female=false){
  const group=faces[id+(female?'f':'')]||faces[id];
  const index=group?.[expression]??group?.normal;
  if(index==null)return portrait(id);
  return '<span class="fl-creature-face" style="--face-x:'+((index%32)*100/31)+'%;--face-y:'+(Math.floor(index/32)*100/Math.max(1,faceRows-1))+'%;--face-size:'+(faceRows*100)+'%"></span>';
}
function frameAt(pose,seconds,loop){
  const lengths=pose.durations,total=lengths.reduce((a,b)=>a+b,0)||pose.cols*5;
  let tick=Math.max(0,seconds*60);tick=loop?tick%total:Math.min(tick,total-.01);
  for(let f=0;f<pose.cols;f++){tick-=lengths[f]||5;if(tick<0)return f;}
  return pose.cols-1;
}
function getRecolored(image,p,frame,row,palette){
  const key=p.file+':'+p.x+':'+p.y+':'+frame+':'+row;
  if(recolors.has(key)){const frame=recolors.get(key);recolors.delete(key);recolors.set(key,frame);return frame;}
  const canvas=document.createElement('canvas');canvas.width=p.w;canvas.height=p.h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,p.x+frame*p.w,p.y+row*p.h,p.w,p.h,0,0,p.w,p.h);
  const pixels=ctx.getImageData(0,0,p.w,p.h),d=pixels.data;
  for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const code=(d[i]<<16)|(d[i+1]<<8)|d[i+2];const color=palette[code];if(color!=null){d[i]=color>>16;d[i+1]=(color>>8)&255;d[i+2]=color&255;}}
  ctx.putImageData(pixels,0,0);recolors.set(key,canvas);recolorBytes+=p.w*p.h*4;
  while(recolorBytes>2*1024*1024&&recolors.size>1){const [k,c]=recolors.entries().next().value;recolors.delete(k);recolorBytes-=c.width*c.height*4;}
  return canvas;
}
// A world tile represents one metre. Height is the canonical body length
// for long-bodied creatures; the largest idle dimension establishes the scale.
export const PIXELS_PER_METRE=16;
function idlePose(species,individual){
 const base=manifest[species.id],variant=individual?.gender==='female'&&base?.female?base.female:base;
 return variant?.poses.idle||base?.poses.idle||base?.poses.walk;
}
export function creatureMetrics(species,individual={},zoom=1){
 const idle=idlePose(species,individual),w=idle?.w||22,h=idle?.h||20;
 const factor=PIXELS_PER_METRE*species.height*(individual.size||1)*zoom/Math.max(w,h);
 return {factor,width:w*factor,height:h*factor};
}
function directionRow(p,direction){return p.dirs===1?0:Math.round(direction/2)%p.dirs;}
function frameBottom(p,row,frame){return p.bottoms?.[row*p.cols+frame]??p.h;}
// Small shared atlases for map encounters, leaving full combat sheets unloaded.
export function drawWild(ctx,species,x,y,time,angle=Math.PI/2){
 const p=worldSprites[species.id];if(!p)return;
 const page=worldPages.find(q=>q.file===p.file),im=loadWorld(page);
 if(!im?.complete||!im.naturalWidth)return;
 const direction=((Math.round((Math.PI/2-angle)/(Math.PI/8))%16)+16)%16,row=directionRow(p,direction);
 const f=frameAt(p,time,true),{factor}=creatureMetrics(species);
 ctx.save();ctx.translate(x,y);ctx.imageSmoothingEnabled=false;
 if(direction%2&&p.dirs>1)ctx.transform(1,0,direction%4===1?.085:-.085,1,0,0);
 ctx.drawImage(im,p.x+f*p.w,p.y+row*p.h,p.w,p.h,-Math.round(p.anchorX*factor),-Math.round(frameBottom(p,row,f)*factor),Math.max(1,Math.round(p.w*factor)),Math.max(1,Math.round(p.h*factor)));ctx.restore();
}
export function drawCreature(ctx,species,individual,x,y,options={}){
  const {angle=Math.PI/2,time=0,action='idle',actionAge=0,zoom=1,mode='walk',status=null,groundShadow=true}=options;
  const base=manifest[species.id],meta=individual.gender==='female'&&base?.female?base.female:base;
  const idle=idlePose(species,individual);
  let name=status==='sleep'?'sleep':action==='strike'?'strike':action;
  if(action==='walk'||action==='idle'){
    if(mode==='fly')name=meta.poses.hover?'hover':meta.poses.float?'float':action;
    if(mode==='dig')name=meta.poses.sink?'sink':action;
    if(mode==='swim')name=meta.poses.float?'float':action;
  }
  let source=meta;let p=meta?.poses[name]||meta?.poses[action==='strike'?'attack':name];
  if(!p){source=base;p=base?.poses[name]||base?.poses[action==='strike'?'attack':name]||base?.poses.walk||idle;}
  const page=source?.pages.find(q=>q.file===p?.file),image=load(page);
  const metrics=creatureMetrics(species,individual,zoom),factor=metrics.factor;
  const height=mode==='fly'?(10+Math.sin(time*8)*2)*zoom:0;
  ctx.save();ctx.translate(x,y);
  if(groundShadow){ctx.fillStyle='rgba(16,21,28,.36)';ctx.beginPath();ctx.ellipse(0,4*zoom,Math.max(2,metrics.width*.34),Math.max(1.5,Math.min(10,metrics.width*.14)),0,0,Math.PI*2);ctx.fill();}
  if(mode==='dig'&&action!=='hop'){
    const pulse=1+Math.sin(time*9)*.16,r=Math.max(4,metrics.width*.3);
    ctx.fillStyle=paletteColor('#795e42');ctx.fillRect(Math.round(-r),0,Math.round(r*2),3*zoom);
    ctx.fillStyle=paletteColor('#b49a67');ctx.fillRect(Math.round(-r*.7),-3*zoom,Math.round(r*1.4),5*zoom);
    ctx.fillStyle=paletteColor('#d4be8a');ctx.fillRect(Math.round(-r*.38),-5*zoom,Math.round(r*.76),3*zoom);
    for(let i=0;i<8;i++){const phase=time*6+i*.79,xx=Math.cos(phase)*r*pulse,yy=Math.sin(phase)*4*zoom;
      ctx.fillStyle=paletteColor(i%2?'#e1c994':'#8e7452');ctx.fillRect(Math.round(xx),Math.round(yy),Math.max(1,3*zoom),Math.max(1,2*zoom));}
    ctx.restore();return;
  }
  if(mode==='swim'){ctx.save();ctx.beginPath();ctx.rect(-200*zoom,-220*zoom,400*zoom,220*zoom-metrics.height*.32);ctx.clip();}
  if(image?.complete&&image.naturalWidth&&p){
    const direction=((Math.round((Math.PI/2-angle)/(Math.PI/8))%16)+16)%16;
    const row=directionRow(p,direction);
    const looping=['idle','walk','sleep','shake','hover','float'].includes(name);
    const f=frameAt(p,looping?time:actionAge,looping);
    ctx.imageSmoothingEnabled=false;
    if(direction%2&&p.dirs>1)ctx.transform(1,0,((direction%4)===1?.085:-.085),1,0,0);
    // Grounded loops use actual opaque frame bounds. Attacks retain the authored
    // pose offsets relative to the facing idle frame, including jumps and recoil.
    const idleFoot=frameBottom(idle,directionRow(idle,direction),0)-idle.anchorY;
    const bottom=p.bottoms?frameBottom(p,row,f):p.anchorY+idleFoot;
    const dx=-Math.round(p.anchorX*factor),dy=-Math.round(bottom*factor+height-(mode==='swim'?metrics.height*.18:0)),dw=Math.max(1,Math.round(p.w*factor)),dh=Math.max(1,Math.round(p.h*factor));
    if(individual.shiny&&Object.keys(source.palette||{}).length){
      const recolored=getRecolored(image,p,f,row,source.palette);ctx.drawImage(recolored,dx,dy,dw,dh);
    }else ctx.drawImage(image,p.x+f*p.w,p.y+row*p.h,p.w,p.h,dx,dy,dw,dh);
  }else{ctx.fillStyle='#d5e7cc';ctx.fillRect(-metrics.width/2,-metrics.height-height,metrics.width,metrics.height);}
  if(mode==='swim'){
    ctx.restore();const ripple=Math.max(4,metrics.width*.4);
    ctx.strokeStyle=paletteColor('#c0e4eb');ctx.globalAlpha=.65;ctx.lineWidth=Math.max(1,zoom);
    for(let j=0;j<2;j++){const phase=(time*1.6+j*.5)%1;ctx.beginPath();ctx.ellipse(0,3*zoom,ripple*(.8+phase*.6),Math.max(2,3*zoom+phase*2),0,0,Math.PI*2);ctx.stroke();}
    ctx.globalAlpha=1;
  }
  ctx.restore();
}
