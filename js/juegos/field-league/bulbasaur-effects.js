import {fieldCells} from './arena.js';
import {elementalEnabled} from './elemental-rules.js';
import {ELEMENT_VFX,elementalBurst,elementalTrail,elementalFlare,elementalGlow,drawTechniqueCue,spriteIllumination,reserveElementalParticles,moveVisualProfile} from './elemental-vfx.js';
import {drawRangedShot,drawRangedBeam,drawRangedImpact,drawReactionBurst} from './ranged-effects.js';
import {drawRangedGlyph,rangedPalette} from './ranged-glyphs.js';
import {fieldInfoV6,elementalPowerScale,nominalEnergy} from './elemental-rules-v6.js';
import {creatureMetrics} from './art.js';
import {clamp,moveProfile} from './rules.js';
import {paletteColor} from './palette.js';
import {seedCells,tracePracticeLine,vinePaths} from './bulbasaur-practice.js';

const LEAF=[
 '.......dd..',
 '.....ddggd.',
 '...ddgggggd',
 '..dgglgggdd',
 'ddgglvggd..',
 '.dggvggd...',
 '..dvgdd....',
 '.ddddd.....',
 'dd.........'
];
const leafColors={d:'#203c2a',g:'#559d3d',l:'#a3d765',v:'#d3e291'};
const SPROUT=['..d...d..','.dld.dld.','dggldlggd','.dggdggd.','..ddgdd..','....g....','....g....','...bgb...','..bbbbb..'];
const sproutColors={d:'#31512c',g:'#649745',l:'#afcc69',b:'#79603c'};
const soilTextures=new Map();

function projected(projection,tile,x,y,z=0){
 const p=projection.project(x*tile,y*tile);return {...p,y:p.y-z*tile*p.scale};
}
function bulbAnchor(projection,tile,a,angle=a.angle){
 const p=projected(projection,tile,a.x,a.y),m=creatureMetrics(a.species,a.individual),facing=Math.sin(angle);
 return {...p,x:p.x+Math.cos(angle)*m.width*(a.pilot==='bulbasaur'?-.22:.28)*p.scale,y:p.y-m.height*(.73+.10*facing)*p.scale};
}
function pixelSize(projection){return Math.max(1,Math.min(6,Math.round(projection.scale)));}
function block(ctx,x,y,size,color,alpha=1){
 ctx.globalAlpha=alpha;ctx.fillStyle=paletteColor(color);ctx.fillRect(Math.round(x/size)*size,Math.round(y/size)*size,size,size);
}
function stroke(ctx,points,size,width,color,alpha=1,taper=false){
 if(points.length<2)return;
 ctx.globalAlpha=alpha;ctx.fillStyle=paletteColor(color);
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=(b.x-a.x)/size,dy=(b.y-a.y)/size,n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
  for(let j=0;j<=n;j++){
   const t=j/n,p=(i-1+t)/(points.length-1),w=Math.max(1,Math.round(width*(taper?1-p*.58:1)))*size;
   const x=Math.round((a.x+(b.x-a.x)*t)/size)*size,y=Math.round((a.y+(b.y-a.y)*t)/size)*size;
   ctx.fillRect(x-Math.floor(w/(2*size))*size,y-Math.floor(w/(2*size))*size,w,w);
  }
 }
}
function stamp(ctx,shape,colors,x,y,unit,angle,alpha=1){
 const c=Math.cos(angle),s=Math.sin(angle),ox=(shape[0].length-1)/2,oy=(shape.length-1)/2;
 for(let py=0;py<shape.length;py++)for(let px=0;px<shape[py].length;px++){
  const color=colors[shape[py][px]];if(!color)continue;
  const dx=px-ox,dy=py-oy;
  block(ctx,x+(dx*c-dy*s)*unit,y+(dx*s+dy*c)*unit,unit,color,alpha);
 }
}
function screenAngle(projection,tile,x,y,angle){
 const a=projected(projection,tile,x,y),b=projected(projection,tile,x+Math.cos(angle),y+Math.sin(angle));return Math.atan2(b.y-a.y,b.x-a.x);
}
function cellHash(index,salt){let n=Math.imul(index+31,374761393)^Math.imul(salt+7,668265263);n=Math.imul(n^(n>>>13),1274126177);return (n^(n>>>16))>>>0;}

function soilTexture(index,tile,edges){
 const variant=cellHash(index,0)%20,key=variant+':'+tile+':'+edges;
 if(soilTextures.has(key))return soilTextures.get(key);
 const c=document.createElement('canvas');c.width=c.height=tile;const p=c.getContext('2d');
 const colors=['#a68653','#8e7048','#b49a65','#786044','#9b8055'];
 for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
  const h=cellHash(variant*tile*tile+y*tile+x,21),distance=Math.min(edges&1?x:tile,edges&2?tile-1-x:tile,edges&4?y:tile,edges&8?tile-1-y:tile);
  const density=clamp((distance+(h%5-2)*.65)/4,0,1);
  if(density<.02)continue;
  p.globalAlpha=clamp(density*1.8,.16,.76);p.fillStyle=colors[h%colors.length];p.fillRect(x,y,1,1);
 }
 p.globalAlpha=.70;
 for(let j=0;j<8;j++){
  const h=cellHash(variant,j+50),x=3+h%(tile-6),y=3+(h>>>10)%(tile-6);
  p.fillStyle=j%3?'#72573a':'#d1b77b';p.fillRect(x,y,1+j%3,1);
  if(j%2===0)p.fillRect(x+1,y+1,1,1);
 }
 soilTextures.set(key,c);return c;
}

const memberships=new WeakMap();
function cellEdges(map,index,cells){
 let set=cells;
 if(Array.isArray(cells)){set=memberships.get(cells);if(!set){set=new Set(cells);memberships.set(cells,set);}}
 return (index%map.width===0||!set?.has(index-1)?1:0)|(index%map.width===map.width-1||!set?.has(index+1)?2:0)|(!set?.has(index-map.width)?4:0)|(!set?.has(index+map.width)?8:0);
}
const residueTextures=new Map();
function residueTexture(tile,index,edges,color){
 const variant=index%5,key=tile+':'+edges+':'+color+':'+variant;
 if(residueTextures.has(key))return residueTextures.get(key);
 const image=document.createElement('canvas');image.width=image.height=tile;const c=image.getContext('2d');c.fillStyle=paletteColor(color);
 for(let py=0;py<tile;py++)for(let px=0;px<tile;px++){
  const h=cellHash(variant*tile*tile+py*tile+px,86),dist=Math.min(edges&1?px:tile,edges&2?tile-1-px:tile,edges&4?py:tile,edges&8?tile-1-py:tile);
  const alpha=clamp((dist+(h%5-2)*.6)/3.5,0,1);if(alpha<.02)continue;
  c.globalAlpha=alpha*(.55+(h%7)*.06);c.fillRect(px,py,1,1);
 }
 if(residueTextures.size>=360)residueTextures.delete(residueTextures.keys().next().value);residueTextures.set(key,image);return image;
}
// Actual tile-aligned soil, debris and sprouts. The same list is used for the hit check.
function paintCell(ctx,projection,tile,map,index,phase,kind,color=null,cells=null){
 const x=index%map.width,y=Math.floor(index/map.width),wx=x*tile,wy=y*tile;
 if(!projection.visible(wx+tile/2,wy+tile/2,tile*2))return;
 projection.ground(ctx,wx+tile/2,wy+tile/2);
 ctx.save();
 if(kind==='flame-field'){
  const edges=cellEdges(map,index,cells);
  const key='fire:'+tile+':'+edges+':'+(index%9);
  if(!soilTextures.has(key)){
   const image=document.createElement('canvas');image.width=image.height=tile;const c=image.getContext('2d');
   for(let py=0;py<tile;py++)for(let px=0;px<tile;px++){
    const h=cellHash((index%9)*tile*tile+py*tile+px,62),dist=Math.min(edges&1?px:tile,edges&2?tile-1-px:tile,edges&4?py:tile,edges&8?tile-1-py:tile);
    const alpha=clamp((dist+(h%5-2)*.55)/4,0,1);
    if(alpha<.02)continue;c.globalAlpha=alpha*.84;c.fillStyle=['#694436','#8c5136','#b46c3c','#a2764f'][h%4];c.fillRect(px,py,1,1);
   }
   soilTextures.set(key,image);
  }
  ctx.globalAlpha=.78*phase;ctx.imageSmoothingEnabled=false;ctx.drawImage(soilTextures.get(key),wx,wy);
 }else if(kind==='residue'){ctx.globalAlpha=Math.min(.53,.34*phase);ctx.imageSmoothingEnabled=false;ctx.drawImage(residueTexture(tile,index,cellEdges(map,index,cells),color||'#a7b580'),wx,wy);}
 else if(kind==='warning'||kind==='solar-warning'){
  const sun=kind==='solar-warning';ctx.globalAlpha=(sun?.10:.16)+.12*Math.sin(phase*Math.PI*2)**2;ctx.fillStyle=paletteColor(color||(sun?'#fff6be':'#e8c878'));ctx.fillRect(wx+1,wy+1,tile-2,tile-2);
  ctx.globalAlpha=.52;ctx.fillStyle=paletteColor(color||(sun?'#f5e7a1':'#af873e'));
  for(const [dx,dy] of [[2,2],[tile-4,2],[2,tile-4],[tile-4,tile-4]])ctx.fillRect(wx+dx,wy+dy,2,2);
 }else{
  ctx.globalAlpha=Math.min(1,phase*2+.25);ctx.imageSmoothingEnabled=false;const edges=cellEdges(map,index,cells);ctx.drawImage(soilTexture(index,tile,edges),wx,wy);
 }
 ctx.restore();
 if(kind==='growth'){
  const alpha=clamp(phase*3,0,1);
  // Actual paired leaves and stems emerge from the disturbed soil on each cell.
  for(let j=0;j<2;j++){
   const h=cellHash(index,j+42),sx=x+.26+(h%5)*.08+j*.20,sy=y+.36+((h>>>8)%5)*.07;
   const p=projected(projection,tile,sx,sy),unit=Math.max(1,Math.round(p.scale*(j?.40:.53)*(.70+alpha*.30)));
   ctx.save();ctx.setTransform(1,0,0,1,0,0);stamp(ctx,SPROUT,sproutColors,p.x,p.y-3.5*unit,unit,0,.97*alpha);ctx.restore();
  }
 }
}
export function drawBulbasaurGround(ctx,battle,projection,tile){
 if(!battle.practice&&!elementalEnabled(battle))return;
 for(const actor of battle.actors){const cast=actor.cast;
 if(elementalEnabled(battle)&&cast&&!cast.move.pilot&&cast.move.shape==='area'){
  const move=cast.move,x=actor.x+(move.range>4?Math.cos(cast.angle)*move.range:0),y=actor.y+(move.range>4?Math.sin(cast.angle)*move.range:0);
  const color=(ELEMENT_VFX[move.type]||ELEMENT_VFX[1]).color;
  for(const index of fieldCells(battle.arena,x,y,move.radius))paintCell(ctx,projection,tile,battle.arena,index,battle.time*3,'warning',color);
 }
 if(cast?.move.pilot==='seed'){
  const cells=seedCells(battle.arena,cast.target,cast.move.pilotKit.radius);
  for(const index of cells)paintCell(ctx,projection,tile,battle.arena,index,battle.time*3,'warning',cast.move.type===10?'#ff9f53':cast.move.type===11?'#65cafa':null);
 }
 if(cast?.move.pilot==='solar'){
  const end=tracePracticeLine(battle.arena,actor,cast.angle,cast.move.range,cast.move.radius*.5),cells=new Set();
  for(let d=.7;d<end.length;d+=.2){
   for(let offset=-cast.move.radius;offset<=cast.move.radius+.01;offset+=cast.move.radius/2){
    const x=Math.floor(actor.x+Math.cos(cast.angle)*d-Math.sin(cast.angle)*offset),y=Math.floor(actor.y+Math.sin(cast.angle)*d+Math.cos(cast.angle)*offset);
    if(x>0&&y>0&&x<battle.arena.width-1&&y<battle.arena.height-1)cells.add(y*battle.arena.width+x);
   }
  }
  for(const index of cells)paintCell(ctx,projection,tile,battle.arena,index,battle.time*2,'solar-warning',cast.move.type===10?'#ffa04e':cast.move.type===11?'#65cafa':null);
 }
 }
 for(const fx of battle.pilotEffects||[])if(fx.kind==='seed')for(const index of fx.cells)paintCell(ctx,projection,tile,battle.arena,index,battle.time*4,'warning',fx.move.type===10?'#ff9251':fx.move.type===11?'#65cafa':null);
 for(const f of battle.fields){
  if(f.pilot){const phase=Math.max(0,Math.min((f.initialLife-f.life)*2,f.life/.36,1));for(const index of f.cells)paintCell(ctx,projection,tile,battle.arena,index,phase,f.kind==='flame'?'flame-field':f.kind==='wet'?'residue':'growth',f.kind==='wet'?'#63b6e8':null,f.cells);}
  else{
   const cells=f.cells||fieldCells(battle.arena,f.x,f.y,f.radius),type=fieldInfoV6(f.kind)?.type||1,profile=ELEMENT_VFX[type],phase=Math.min(1.2,Math.min(1,f.life)*Math.sqrt(f.energy??1)),growth=['growth','root-patch','bulba-seeds'].includes(f.kind);
   for(const index of cells){
    if(!projection.visible((index%battle.arena.width+.5)*tile,(Math.floor(index/battle.arena.width)+.5)*tile,tile*2))continue;
    paintCell(ctx,projection,tile,battle.arena,index,f.pending?battle.time*2:phase,f.pending?'warning':type===10?'flame-field':growth?'growth':'residue',profile.color,cells);
    if(f.pending)continue;
    const x=index%battle.arena.width,y=Math.floor(index/battle.arena.width),h=cellHash(index,73),t=(battle.time*(type===13?5:1.8)+(h%100)/100)%1;
    projection.ground(ctx,(x+.5)*tile,(y+.5)*tile);ctx.save();ctx.globalAlpha=phase*(.22+.38*(1-t));ctx.fillStyle=profile.core;
    if(type===11){ctx.fillRect(x*tile+2+(h%5),y*tile+2+Math.floor(t*(tile-4)),tile*.43,1);if(f.kind==='current'){ctx.fillRect(x*tile+2,y*tile+tile*.7,tile*.65,1);}}
    else if(type===13){const xx=x*tile+3,yy=y*tile+4+(h%5);ctx.strokeStyle=profile.core;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(xx,yy+3);ctx.lineTo(xx+4,yy-2);ctx.lineTo(xx+5,yy+2);ctx.lineTo(xx+10,yy-3);ctx.stroke();}
    else if(type===15){ctx.fillRect(x*tile+5,y*tile+3,1,6);ctx.fillRect(x*tile+3,y*tile+5,5,1);}
    else if(['fracture','rubble','splinters','cooled-rock','metal-shards'].includes(f.kind)){const xx=x*tile+3+h%4,yy=y*tile+3;ctx.strokeStyle=f.kind==='metal-shards'?profile.core:'#5f584e';ctx.lineWidth=1.25;ctx.beginPath();ctx.moveTo(xx,yy);ctx.lineTo(xx+3,yy+3);ctx.lineTo(xx+1,yy+6);ctx.lineTo(xx+7,yy+10);ctx.stroke();}
    else if(type===7){ctx.strokeStyle=profile.core;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x*tile+2,y*tile+tile-2);ctx.lineTo(x*tile+tile-2,y*tile+2);ctx.moveTo(x*tile+2,y*tile+2);ctx.lineTo(x*tile+tile-2,y*tile+tile-2);ctx.stroke();}
    else{const xx=x*tile+2+h%(tile-4),yy=y*tile+tile-2-Math.floor(t*(tile-4));ctx.fillRect(xx,yy,2,2);ctx.fillRect(x*tile+tile-4,y*tile+4+(h%5),1,2);}
    ctx.restore();
   }
   if(f.pending){
    const p=projection.project(f.x*tile,f.y*tile);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.textAlign='center';ctx.font='bold 13px system-ui';ctx.lineWidth=3;ctx.strokeStyle='#18242e';ctx.fillStyle=profile.core;ctx.strokeText(f.life.toFixed(1)+'s',p.x,p.y);ctx.fillText(f.life.toFixed(1)+'s',p.x,p.y);ctx.restore();
   }
  }
 }
}

function charge(ctx,projection,tile,actor,time){
 const cast=actor.cast;if(!cast?.move.pilot)return;
 const p=clamp(1-cast.t/cast.initial,0,1),a=bulbAnchor(projection,tile,actor,cast.angle),size=pixelSize(projection)*(.64+.36*elementalPowerScale(cast.move));
 if(cast.move.type!==12){
  const ultimate=cast.move.pilot==='solar',radius=size*(ultimate?6+p*16:3+p*4);
  const type=cast.move.type,color=ELEMENT_VFX[type]||ELEMENT_VFX[1];
  glow(ctx,a.x,a.y,radius*2,color.color,p*.62);
  elementalFlare(ctx,type,a.x,a.y,radius*.55,p*.85,time);
  const count=reserveElementalParticles(ctx,Math.round((ultimate?30:13)*elementalPowerScale(cast.move)));
  for(let i=0;i<count;i++){
   const q=(time*2+i/count)%1,angle=i*2.399+time*2.2,r=(1-q)*radius;
   spark(ctx,a.x+Math.cos(angle)*r,a.y+Math.sin(angle)*r*.7,angle+Math.PI,size*(1+q*4),Math.max(1,size*.4),i%3?color.color:color.core,p*q);
  }
  return;
 }

 if(cast.move.pilot==='solar'){
  const colors=['#79ab50','#c6d86b','#ffe6a0','#fff8d6'];
  for(let i=0;i<28;i++){
   const t=(p*2.2+i/28)%1,angle=i*2.399+time*1.5,r=(1-t)*(12+12*p)*size;
   block(ctx,a.x+Math.cos(angle)*r,a.y+Math.sin(angle)*r*.6,size,colors[i%colors.length],.5+t*.5);
  }
  glow(ctx,a.x,a.y,size*(14+p*22),'#fff1a1',p*.88);
  for(let i=0;i<36;i++){const q=(time*1.8+i/36)%1,angle=i*2.399+time*1.6,r=(1-q)*size*(18+p*16);spark(ctx,a.x+Math.cos(angle)*r,a.y+Math.sin(angle)*r*.65,angle+Math.PI,size*(2+q*3),Math.max(1,size*.35),'#fff6c7',p*q);}
  for(let i=0;i<3;i++){
   const phase=(time*1.4+i/3)%1;
   shockwave(ctx,projection,tile,actor.x,actor.y,.18+(1-phase)*(.7+p*.85),'#d8f1a3',p*phase*.45,Math.max(1,size*.42));
  }
  elementalFlare(ctx,12,a.x,a.y,size*(2+p*4),p*.84,time);
  const core=Math.max(1,Math.round(1+p*4))*size;ctx.globalAlpha=.85;ctx.fillStyle='#fff7c4';ctx.fillRect(Math.round(a.x-core/2),Math.round(a.y-core/2),core,core);
 }else{
  // A slight rustle at the bulb anticipates a physical attack. No detached emblem.
  for(let i=0;i<3;i++){
   const x=a.x+(i-1)*size*2,y=a.y-size*(1+Math.sin(time*22+i)*p*1.5);
   block(ctx,x,y,size,i===1?'#c7dc80':'#629744',.6+p*.4);
  }
 }
}
function whip(ctx,projection,tile,fx){
 // Broad tapered stems extend from the two sides of the bulb.
 const size=Math.max(1,Math.round(pixelSize(projection)*.8*(.65+.35*elementalPowerScale(fx.move)))),anchor=bulbAnchor(projection,tile,fx.source,fx.angle),paths=vinePaths(fx);
 for(const [i,path] of paths.entries()){
  const points=path.map(p=>projected(projection,tile,p.x,p.y,p.z));
  points[0]={...anchor,x:anchor.x+(i?1:-1)*size,y:anchor.y};
  if(points.length>1){points[1].x=points[0].x*.48+points[1].x*.52;points[1].y=points[0].y*.48+points[1].y*.52;}
  stroke(ctx,points,size,4,'#23492f',1,true);
  stroke(ctx,points,size,3,'#68a044',1,true);
  for(let j=2;j<points.length-2;j+=3){const p=points[j];block(ctx,p.x,p.y-size,size,'#b5d976',.88);if(j%2===0)stamp(ctx,LEAF,leafColors,p.x+Math.sin(fx.age*20+j)*size*2,p.y-size*2,Math.max(1,Math.round(size*.26)),fx.age*7+j,.8);}
  const tip=points.at(-1),before=points.at(-2);
  stroke(ctx,[before,tip],size,1,'#365d31');
 }
}
function pilotShot(ctx,projection,tile,fx){
 const arc=fx.kind==='seed',progress=clamp(fx.age/fx.duration,0,1),x=arc?fx.x+(fx.target.x-fx.x)*progress:fx.x,y=arc?fx.y+(fx.target.y-fx.y)*progress:fx.y;
 const z=arc?.50*(1-progress)+Math.sin(Math.PI*progress)*1.35:.50+Math.sin(fx.age*12)*.035;
 const p=projected(projection,tile,x,y,z),size=pixelSize(projection),angle=screenAngle(projection,tile,x,y,fx.angle),power=elementalPowerScale(fx.move);
 const radius=arc?size*(2.75+power*.72):Math.max(size*1.5,(fx.move.pilotKit?.radius??fx.move.radius)*tile*p.scale*.78);
 if(arc){const ground=projected(projection,tile,x,y);ctx.globalAlpha=.23;ctx.fillStyle='#39432f';ctx.fillRect(Math.round(ground.x-radius*.5),Math.round(ground.y-radius*.12),radius,radius*.24);}
 const authored=moveProfile(fx.move.id),move={...fx.move,visualTypeChanged:!!authored&&authored.type!==fx.move.type};
 const length=arc?Math.hypot(x-fx.x,y-fx.y)*tile*p.scale:Math.max(0,fx.move.range-fx.rangeLeft)*tile*p.scale;
 if(!drawRangedShot(ctx,move,p.x,p.y,angle,radius,length,fx.age,{residual:fx.scale,progress,projectedArc:arc,single:!arc,infusion:fx.infusion})){
  elementalFlare(ctx,move.type,p.x,p.y,radius,power*.64,fx.age);elementalTrail(ctx,move.type,p.x,p.y,Math.cos(angle),Math.sin(angle),Math.min(length,radius*4),radius,fx.age,.8);
 }
}
function fireFang(ctx,projection,tile,fx){
 const progress=clamp(fx.age/fx.duration,0,1),reach=fx.length*Math.sin(Math.PI*progress),p=projected(projection,tile,fx.x+Math.cos(fx.angle)*reach,fx.y+Math.sin(fx.angle)*reach,.38);
 const anchor=bulbAnchor(projection,tile,fx.source,fx.angle),size=pixelSize(projection)*(.65+.35*elementalPowerScale(fx.move)),angle=screenAngle(projection,tile,fx.x,fx.y,fx.angle);
 const aperture=(.25+.75*Math.sin(Math.PI*progress))*size*3.3,fade=Math.sin(Math.PI*progress);
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
 for(const side of [-1,1]){
  const points=[{x:-size*3,y:0},{x:-size*1.7,y:side*aperture},{x:size*2,y:side*aperture*.8},{x:size*3.9,y:side*size*.8}];
  stroke(ctx,points,Math.max(1,Math.round(size*.65)),3,'#b64324',fade);
  stroke(ctx,points,Math.max(1,Math.round(size*.65)),2,'#ff8f39',fade);
  for(let i=0;i<3;i++){ctx.globalAlpha=fade;ctx.fillStyle='#fff2a8';ctx.beginPath();ctx.moveTo(-size+i*size*1.4,side*aperture*.8);ctx.lineTo(size*.15+i*size*1.4,side*aperture*.8);ctx.lineTo(-size*.4+i*size*1.4,side*aperture*.3);ctx.closePath();ctx.fill();}
 }
 ctx.restore();
 elementalTrail(ctx,10,p.x,p.y,Math.cos(angle),Math.sin(angle),Math.hypot(p.x-anchor.x,p.y-anchor.y),size*2,fx.age,fade);
 elementalFlare(ctx,10,p.x,p.y,size*3,fade*.72,progress);
}
const fieldParticles={flame:'ember',wildfire:'flame-fan',molten:'ember','heat-metal':'ember',scorch:'ember',steam:'cloud',mist:'clear-cloud','water-mist':'water-drop','toxic-smoke':'gas-burst','shadow-mist':'mirage',dust:'cloud',pollen:'pollen-puff',frozen:'ice-shard','hail-field':'ice-prism',brittle:'ice-shard',rime:'ice-shard',shock:'bolt',static:'electric-dart',swarm:'swarm',haunt:'mirage','toxic-residue':'venom-orb','toxic-water':'sludge','toxic-growth':'sludge',corrosion:'sludge',current:'water-ring',splinters:'mirror-shard','metal-shards':'mirror-shard','cooled-rock':'stone',distortion:'mind-ring',dispel:'star',wind:'gust'};
function drawFieldParticles(ctx,battle,projection,tile){
 let budget=130;if(!battle.fields.length)return;
 const map=battle.arena;
 for(const field of battle.fields){
  const glyph=fieldParticles[field.kind],type=fieldInfoV6(field.kind)?.type;if(!glyph||!type||budget<=0)continue;
  const fire=type===10,cloud=['steam','mist','water-mist','toxic-smoke','shadow-mist','dust','pollen','swarm','haunt'].includes(field.kind),electric=type===13,energy=Math.sqrt(field.energy??1),palette=rangedPalette({type},{});
  const intensity=clamp(Math.min(1,field.life/.4,field.initialLife?(field.initialLife-field.life)*5:1)*(.55+.45*energy),0,1);
  const cells=field.cells||fieldCells(map,field.x,field.y,field.radius),stride=Math.max(1,Math.ceil(cells.length/(8+Math.round(9*energy))));
  for(let j=0;j<cells.length&&budget>0;j+=stride){
   const cell=cells[j],x=cell%map.width,y=Math.floor(cell/map.width);
   if(!projection.visible((x+.5)*tile,(y+.5)*tile,tile*2))continue;
   for(let i=0;i<(fire&&field.kind!=='scorch'?2:1)&&budget>0;i++){
    if(!reserveElementalParticles(ctx,1))return;budget--;const h=cellHash(cell,i+21),phase=(battle.time*(fire?3:electric?5:1.6)+(h%100)/100)%1;
    const lift=field.kind==='scorch'?.08:cloud?.75:fire?.43:electric?.14:.26,p=projected(projection,tile,x+.22+(h%6)*.1,y+.22+((h>>>8)%6)*.1,.08+phase*lift),unit=Math.max(2,p.scale*(cloud?4.8:fire?5.6:electric?4.7:3.6)*energy);
    const alpha=intensity*(1-phase)*(cloud?.46:field.kind==='scorch'?.43:.94);
    drawRangedGlyph(ctx,glyph,palette,p.x,p.y,unit*(cloud?1.5:1),unit,cloud||fire||electric?0:phase*.6,alpha);
    if(i===0&&(fire||electric||type===15)&&j%2===0)elementalGlow(ctx,type,p.x,p.y,unit*2,alpha*.32);
   }
  }
 }
}
function solar(ctx,projection,tile,fx,time){
 const a=bulbAnchor(projection,tile,fx.source,fx.angle),t=clamp(fx.age/fx.duration,0,1),length=fx.length*Math.min(1,fx.age/.075);
 const end=projected(projection,tile,fx.x+Math.cos(fx.angle)*length,fx.y+Math.sin(fx.angle)*length,.38),fade=clamp(Math.min(fx.age/.075,(1-t)*6+.08),0,1);
 const midX=fx.x+Math.cos(fx.angle)*length*.5,midY=fx.y+Math.sin(fx.angle)*length*.5,r=fx.move.radius??.5;
 const center=projected(projection,tile,midX,midY,.38),edge=projected(projection,tile,midX-Math.sin(fx.angle)*r,midY+Math.cos(fx.angle)*r,.38);
 const beamWidth=Math.max(pixelSize(projection)*1.35,Math.hypot(edge.x-center.x,edge.y-center.y));
 const power=elementalPowerScale(fx.move),residual=(fx.clashScale??fx.scale??1)*(fx.mediumScale??1);
 drawRangedBeam(ctx,fx.move,a,end,beamWidth,time,fade,residual,fx.infusion);
 if(fx.age<.38&&power>1.03){const release=fx.age/.38,color=ELEMENT_VFX[fx.move.type]?.core||'#fff';shockwave(ctx,projection,tile,fx.x,fx.y,.15+release*(1.6*power),color,(1-release)*.55,Math.max(1,pixelSize(projection)*.55));}
}
function impact(ctx,projection,tile,battle,fx){
 const size=pixelSize(projection),p=clamp(fx.age/fx.duration,0,1),alpha=1-p;
 if(fx.style==='seed'){
  for(const cell of fx.cells||[]){
   const x=cell%battle.arena.width,y=Math.floor(cell/battle.arena.width);
   for(let j=0;j<7;j++){
    const h=cellHash(cell,j+61),angle=h%628/100,r=p*(.18+(h%11)*.025),lift=Math.sin(p*Math.PI)*.43;
    const point=projected(projection,tile,x+.5+Math.cos(angle)*r,y+.5+Math.sin(angle)*r,lift);
    block(ctx,point.x,point.y,size,j%3===0?'#a5bf63':j%2?'#986a40':'#d0b275',alpha);if(j%3===0&&p<.65)block(ctx,point.x-size,point.y,size,'#c9d18a',alpha*.8);
   }
  }
 }else{
  const base=projected(projection,tile,fx.x,fx.y,.35),color=fx.style==='solar'?'#fff0b0':'#b9d876';
  for(let j=0;j<10;j++){
   const angle=fx.angle+(j-4.5)*.52,r=(1+p*6+j%3)*size,x=base.x+Math.cos(angle)*r,y=base.y+Math.sin(angle)*r-p*size*2;
   const next={x:x+Math.cos(angle)*size*2,y:y+Math.sin(angle)*size*2};stroke(ctx,[{x,y},next],size,1,j%2?color:fx.style==='solar'?'#ebc765':'#548b3e',alpha);
  }
 }
}
export function drawBulbasaurEffects(ctx,battle,projection,tile){
 if(!battle.practice&&!elementalEnabled(battle))return;
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
 drawFieldParticles(ctx,battle,projection,tile);
 for(const actor of battle.actors)charge(ctx,projection,tile,actor,battle.time);
 for(const actor of battle.actors){
  if(!(actor.volatile.trainingRoot>0)||actor.hp<=0)continue;
  const point=projected(projection,tile,actor.x,actor.y),metrics=creatureMetrics(actor.species,actor.individual);
  const x=point.x,y=point.y-metrics.height*point.scale-14;
  ctx.globalAlpha=1;ctx.fillStyle='#192b23';ctx.beginPath();ctx.arc(x,y,12,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#d6f5b1';ctx.lineWidth=2;ctx.lineCap='round';ctx.beginPath();
  ctx.moveTo(x,y-7);ctx.lineTo(x,y+6);ctx.moveTo(x,y-1);ctx.lineTo(x-6,y-5);ctx.moveTo(x,y-1);ctx.lineTo(x+6,y-5);
  ctx.moveTo(x,y+2);ctx.lineTo(x-6,y+7);ctx.moveTo(x,y+2);ctx.lineTo(x+6,y+7);ctx.stroke();
 }

 for(const fx of battle.pilotEffects||[]){
  if(fx.kind==='fang')fireFang(ctx,projection,tile,fx);
  else if(fx.kind==='vine')whip(ctx,projection,tile,fx);
  else if(fx.kind==='leaf'||fx.kind==='seed')pilotShot(ctx,projection,tile,fx);
  else if(fx.kind==='solar')solar(ctx,projection,tile,fx,battle.time);
  else if(fx.kind==='impact'){
   if(fx.style==='seed'&&(!fx.element||fx.element===12))impact(ctx,projection,tile,battle,fx);
   burstParticles(ctx,projection,tile,fx);
  }
 }
 ctx.restore();
}

// Screen-space lighting and deterministic pixel particles, evaluated from
// battle time. No particle allocations or random simulation state per frame.
export function drawCommonBeams(ctx,battle,projection,tile,seen){
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
 for(const beam of battle.beams||[])solar(ctx,projection,tile,beam,battle.time);
 for(const actor of seen){
  const cast=actor.cast;if(!cast||cast.move.pilot)continue;
  const p=bulbAnchor(projection,tile,actor,cast.angle),progress=Math.max(0,1-cast.t/cast.initial);
  drawTechniqueCue(ctx,cast.move,p.x,p.y,Math.max(10,p.scale*(cast.move.shape==='beam'?8:4)),progress,battle.time);
 }
 for(const clash of battle.beamClashes||[]){
  const p=projected(projection,tile,clash.x,clash.y,.38),power=elementalPowerScale({power:clash.power??95}),size=Math.max(8,p.scale*(6+5*power));
  const phase=(clash.age*.9)%1;
  drawReactionBurst(ctx,{...clash,reaction:clash.kind,t:battle.time},p.x,p.y,size,phase*.65);
  elementalFlare(ctx,clash.element,p.x,p.y,size*.63,.8,battle.time);
  elementalFlare(ctx,clash.otherElement,p.x,p.y,size*.48,.67,-battle.time);
 }
 ctx.restore();
}
const glowSurfaces=new Map();
function glow(ctx,x,y,radius,color,alpha){
 if(radius<1||alpha<=0)return;
 let image=glowSurfaces.get(color);
 if(!image){image=document.createElement('canvas');image.width=image.height=72;const c=image.getContext('2d'),g=c.createRadialGradient(36,36,0,36,36,36);g.addColorStop(0,color);g.addColorStop(.32,color+'88');g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(0,0,72,72);glowSurfaces.set(color,image);}
 ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=clamp(alpha,0,1);ctx.imageSmoothingEnabled=true;ctx.drawImage(image,x-radius,y-radius,radius*2,radius*2);ctx.restore();
}
function spark(ctx,x,y,angle,length,size,color,alpha){
 ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=size;ctx.lineCap='square';
 ctx.beginPath();ctx.moveTo(Math.round(x),Math.round(y));ctx.lineTo(Math.round(x+Math.cos(angle)*length),Math.round(y+Math.sin(angle)*length));ctx.stroke();
}
function shockwave(ctx,projection,tile,x,y,radius,color,alpha,width=2){
 ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
 for(let i=0;i<=32;i++){
  const a=i*Math.PI/16,p=projected(projection,tile,x+Math.cos(a)*radius,y+Math.sin(a)*radius,.025);
  if(i)ctx.lineTo(Math.round(p.x),Math.round(p.y));else ctx.moveTo(Math.round(p.x),Math.round(p.y));
 }
 ctx.stroke();
}
function burstParticles(ctx,projection,tile,fx){
 const progress=clamp(fx.age/fx.duration,0,1),origin=projected(projection,tile,fx.x,fx.y,.25),scale=Math.max(1,origin.scale),power=elementalPowerScale({power:fx.power??65});
 const authored=fx.move!=null?moveProfile(fx.move):null,move=authored?{...authored,type:fx.element||authored.type,power:fx.power??authored.power,visualTypeChanged:authored.type!==fx.element}:null;
 const radius=scale*(fx.style==='seed'?tile*1.15:fx.style==='solar'?tile*.65:tile*.64)*(.58+.42*power);
 if(move&&drawRangedImpact(ctx,move,origin.x,origin.y,radius,progress,fx.angle,{infusion:fx.infusion,alpha:fx.style==='solar'?.72:1}))return;
 elementalBurst(ctx,fx.element||12,origin.x,origin.y,radius,progress,Math.floor(fx.x*19+fx.y*31),.85,Math.round(14+22*power));
}
export function practiceShake(battle){
 if(!battle.tactical)return {x:0,y:0};
 let strength=0;
 const cast=battle.actors[0].cast;
 if(cast?.move.pilot==='solar'){const charge=1-cast.t/cast.initial;strength=charge*charge*3.8;}
 for(const fx of battle.pilotEffects||[]){
  if(fx.kind==='impact')strength=Math.max(strength,Math.max(0,1-fx.age/.18)*(fx.style==='seed'?6.5:fx.style==='solar'?4.5:2.8)*elementalPowerScale({power:fx.power??65}));
  if(fx.kind==='solar')strength=Math.max(strength,(3.5+Math.sin(fx.age*37)*1.15+Math.max(0,1-fx.age/.28)*9)*elementalPowerScale(fx.move));
 }
 for(const beam of battle.beams||[])strength=Math.max(strength,(1.6+Math.max(0,1-beam.age/.23)*4.8)*elementalPowerScale(beam.move));
 for(const clash of battle.beamClashes||[])strength=Math.max(strength,5.5*elementalPowerScale({power:clash.power??90}));
 for(const event of battle.events.slice(-12)){
  const age=battle.time-event.t;
  if(event.type==='jump'&&age>.40&&age<.58)strength=Math.max(strength,2.4*(1-(age-.40)/.18));
  if(event.type==='clash'&&age<.18)strength=Math.max(strength,4.5*elementalPowerScale({power:event.power??65})*(1-age/.18));
  if(event.type==='hit'&&event.critical&&age<.15)strength=Math.max(strength,4*(1-age/.15));
 }
 return {x:Math.sin(battle.time*81)*strength,y:Math.cos(battle.time*103)*strength*.65};
}
let vignetteSurface;
export function drawPracticeLighting(ctx,battle,projection,tile,width,height){
 let beam=null;
 const pick=fx=>{if(!beam||nominalEnergy(fx.move)>nominalEnergy(beam.move))beam=fx;};
 for(const fx of battle.beams||[])pick(fx);for(const fx of battle.pilotEffects||[])if(fx.kind==='solar')pick(fx);
 const caster=beam?.source||battle.actors.find(a=>a.cast?.move.shape==='beam'),cast=caster?.cast;
 ctx.save();ctx.setTransform(1,0,0,1,0,0);
 if(beam||cast?.move.shape==='beam'){
  const move=beam?.move??cast.move,colors=ELEMENT_VFX[move.type]||ELEMENT_VFX[1],visual=moveVisualProfile(move);
  const fade=Math.max(0,beam?Math.min(1,beam.age/.12,(beam.duration-beam.age)/.3):1-cast.t/cast.initial),power=fade*visual.intensity;
  ctx.globalAlpha=power*(beam?.32:.23);ctx.fillStyle=move.type===10?'#35202b':'#15283a';ctx.fillRect(0,0,width,height);
  if(!vignetteSurface){vignetteSurface=document.createElement('canvas');vignetteSurface.width=vignetteSurface.height=128;const v=vignetteSurface.getContext('2d'),g=v.createRadialGradient(64,64,14,64,64,91);g.addColorStop(0,'#13251c05');g.addColorStop(.55,'#13251c45');g.addColorStop(1,'#101b2bce');v.fillStyle=g;v.fillRect(0,0,128,128);}
  ctx.globalAlpha=.64*power;ctx.imageSmoothingEnabled=true;ctx.drawImage(vignetteSurface,0,0,width,height);
  const p=bulbAnchor(projection,tile,caster,beam?.angle??cast.angle);
  glow(ctx,p.x,p.y,Math.max(16,p.scale*22*visual.radius),colors.color,.52*power);
  if(beam){const end=projected(projection,tile,beam.x+Math.cos(beam.angle)*beam.length,beam.y+Math.sin(beam.angle)*beam.length,.38);glow(ctx,end.x,end.y,Math.max(14,end.scale*16*visual.radius),colors.core,.32*power);}
 }
 for(const actor of battle.actors)if(actor.hitFlash>0){const p=projected(projection,tile,actor.x,actor.y,.25);glow(ctx,p.x,p.y,Math.max(12,p.scale*9),'#fff0bf',actor.hitFlash*.75);}
 ctx.restore();
}
export function drawPracticeMobility(ctx,battle,projection,tile,seen){
 if(!battle.tactical)return;
 ctx.save();ctx.setTransform(1,0,0,1,0,0);
 for(const actor of seen){
  const point=projected(projection,tile,actor.x,actor.y),size=Math.max(1,Math.min(5,point.scale));
  if(actor.dodge>0){
   const progress=1-actor.dodge/.30,dir=Math.atan2(actor.dodgeY,actor.dodgeX);
   for(let i=0;i<18;i++){
    const phase=(progress+i/14)%1,side=i%2?-1:1,back=.15+phase*1.6,across=side*(.06+(i%5)*.075);
    const p=projected(projection,tile,actor.x-Math.cos(dir)*back-Math.sin(dir)*across,actor.y-Math.sin(dir)*back+Math.cos(dir)*across,.08+(i%3)*.08);
    const a=screenAngle(projection,tile,actor.x,actor.y,dir);
    spark(ctx,p.x,p.y,a+Math.PI,size*(3+i%5),Math.max(1,Math.round(size*.50)),i%3===0?'#e6f7ff':'#a8d5e4',(1-phase)*.82);
   }
  }
  if(actor.volatile.jump>0){
   const t=1-actor.volatile.jump/.43;
   const airborne=projected(projection,tile,actor.x,actor.y,Math.sin(t*Math.PI)*.9);
   for(let i=0;i<4;i++){const x=airborne.x+(i-1.5)*size*1.5; spark(ctx,x,airborne.y+size*2,Math.PI/2,size*(3+i%2),Math.max(1,size*.35),'#e6f4da',Math.sin(t*Math.PI)*.55);}

   shockwave(ctx,projection,tile,actor.x,actor.y,.22+.4*Math.sin(t*Math.PI),'#dcebc9',.36,Math.max(1,size*.35));
   for(let i=0;i<8;i++){
    const a=i*Math.PI/4,spread=.2+t*.35,p=projected(projection,tile,actor.x+Math.cos(a)*spread,actor.y+Math.sin(a)*spread,.08);
    block(ctx,p.x,p.y,Math.max(1,Math.round(size*.38)),'#e2d2ab',.5*(1-t));
   }
  }
 }
 for(const event of battle.events.slice(-24)){
  if(!['jump','dodge'].includes(event.type)||!seen.some(a=>a.side===event.side))continue;
  const age=battle.time-event.t,landing=event.type==='jump'&&age>=.43,t=landing?age-.43:age;
  if(t<0||t>.36)continue;
  const actor=battle.actors[event.side],x=landing?actor.x:event.x,y=landing?actor.y:event.y,fade=1-t/.36;
  shockwave(ctx,projection,tile,x,y,.18+t*1.8,event.type==='dodge'?'#c2ecff':'#ded3ad',fade*.7,2);
  for(let i=0;i<12;i++){
   const angle=i*2.399,r=.1+t*(.7+i%4*.25),p=projected(projection,tile,x+Math.cos(angle)*r,y+Math.sin(angle)*r,Math.sin(t/.36*Math.PI)*.17);
   const unit=Math.max(1,Math.round(p.scale*.65));block(ctx,p.x,p.y,unit*2,i%2?'#b99d76':'#e6d2ab',fade*.74);block(ctx,p.x+unit,p.y-unit,unit,'#f5e5c6',fade*.8);
  }
 }
 ctx.restore();
}

// A bounded transparent scratch surface preserves the sprite's actual alpha
// silhouette, allowing directional illumination without painting its background.
let lightSurface;
export function drawSolarLitSprite(ctx,battle,projection,tile,x,y,width,height,draw,lights=[],knownSources=null){
 const sources=knownSources??spriteIllumination(lights,x,y);
 if(!sources.length){draw(ctx);return;}
 const base=projection.project(x*tile,y*tile),t=ctx.getTransform(),scale=Math.hypot(t.a,t.b),factor=Math.max(1,scale/1.5);
 const sw=Math.ceil((width+12)*scale/factor),sh=Math.ceil((height+12)*scale/factor),destW=sw*factor,destH=sh*factor;
 const left=Math.floor(base.x-destW/2),top=Math.floor(base.y-destH+6*scale);
 if(sw<1||sh<1||sw>800||sh>800){draw(ctx);return;}
 lightSurface??=document.createElement('canvas');
 if(lightSurface.width<sw||lightSurface.height<sh){lightSurface.width=Math.max(sw,lightSurface.width);lightSurface.height=Math.max(sh,lightSurface.height);}
 const buffer=lightSurface.getContext('2d');
 buffer.setTransform(1,0,0,1,0,0);buffer.globalCompositeOperation='source-over';buffer.globalAlpha=1;buffer.clearRect(0,0,sw,sh);
 buffer.setTransform(t.a/factor,t.b/factor,t.c/factor,t.d/factor,(t.e-left)/factor,(t.f-top)/factor);buffer.imageSmoothingEnabled=false;
 draw(buffer);
 buffer.setTransform(1,0,0,1,0,0);buffer.globalCompositeOperation='source-atop';
 for(const source of sources){
  const light=projected(projection,tile,source.x,source.y,.55),intensity=source.intensity,color=ELEMENT_VFX[source.type]||ELEMENT_VFX[1];
  const cx=(base.x-left)/factor,cy=(base.y-top-height*scale*.48)/factor,dx=(light.x-left)/factor-cx,dy=(light.y-top)/factor-cy,d=Math.hypot(dx,dy)||1,r=Math.max(5,Math.min(sw,sh)*.56),nx=dx/d,ny=dy/d;
  const shade=buffer.createLinearGradient(cx-nx*r,cy-ny*r,cx+nx*r,cy+ny*r),alpha=value=>Math.round(Math.min(1,value)*255).toString(16).padStart(2,'0');
  shade.addColorStop(0,color.color+'00');shade.addColorStop(.42,color.color+alpha(intensity*.11));shade.addColorStop(.77,color.color+alpha(intensity*.27));shade.addColorStop(1,color.core+alpha(intensity*.43));
  buffer.fillStyle=shade;buffer.fillRect(0,0,sw,sh);
 }
 buffer.globalCompositeOperation='source-over';
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(lightSurface,0,0,sw,sh,left,top,destW,destH);ctx.restore();
}
