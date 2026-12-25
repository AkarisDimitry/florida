import {nominalEnergy,elementalPowerScale,fieldInfoV6} from './elemental-rules-v6.js';
import {rangedVisualFor} from './ranged-visuals.js';
// Shared elemental rendering. The glow atlas and low-resolution bloom surface
// are reused; particles are sampled from fixed typed arrays, not allocated.
const profiles={
 1:['#aebcc6','#f4ead2','spark'],2:['#d96b50','#ffcf9b','spark'],
 3:['#a2c9e0','#e9fcff','wind'],4:['#b16ae2','#efb9ff','mote'],
 5:['#b58a50','#e9ca91','shard'],6:['#a69b84','#e9d6ae','shard'],
 7:['#7aa33b','#dbef86','leaf'],8:['#8569d3','#d6c4ff','mote'],
 9:['#8aafc0','#e1f4ff','shard'],10:['#ff7131','#ffe3a1','ember'],
 11:['#349dff','#d7faff','drop'],12:['#74f338','#e7ffa7','leaf'],
 13:['#ffd529','#fffac6','bolt'],14:['#d276ff','#f9c9ff','mote'],
 15:['#62d8f4','#e9fbff','shard'],16:['#8b77ff','#d8c8ff','spark'],
 17:['#9b82bc','#dbc5ed','mote'],18:['#ff8ec8','#fff0fa','star']
};
export const ELEMENT_VFX=Object.freeze(Object.fromEntries(Object.entries(profiles).map(([type,[color,core,shape]])=>[type,Object.freeze({color,core,shape})])));
const profile=type=>ELEMENT_VFX[type]||ELEMENT_VFX[1];
const layers=new WeakMap(),glows=new Map();
const samples=new Float32Array(1024);
let random=0x61db4137;
for(let i=0;i<samples.length;i++){random=(Math.imul(random,1664525)+1013904223)>>>0;samples[i]=random/4294967296;}
const sample=(i,salt=0)=>samples[(i+salt*17)&1023];
const canvas=(width,height)=>{const c=document.createElement('canvas');c.width=width;c.height=height;return c;};
function glowTexture(type){
 if(glows.has(type))return glows.get(type);
 const c=canvas(96,96),ctx=c.getContext('2d'),p=profile(type),g=ctx.createRadialGradient(48,48,0,48,48,48);
 g.addColorStop(0,p.core);g.addColorStop(.19,p.color+'e0');g.addColorStop(.46,p.color+'70');g.addColorStop(1,p.color+'00');
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96);glows.set(type,c);return c;
}
export function beginElementalFrame(ctx,width,height){
 let layer=layers.get(ctx);
 const divisor=width<700?4:3,w=Math.ceil(width/divisor),h=Math.ceil(height/divisor);
 if(!layer){const surface=canvas(w,h);layer={surface,ctx:surface.getContext('2d')};layers.set(ctx,layer);}
 if(layer.surface.width!==w||layer.surface.height!==h){layer.surface.width=w;layer.surface.height=h;}
 layer.ctx.setTransform(1,0,0,1,0,0);layer.ctx.globalAlpha=1;layer.ctx.globalCompositeOperation='source-over';layer.ctx.clearRect(0,0,w,h);
 Object.assign(layer,{width,height,divisor,budget:width<700?320:640,lights:width<700?38:72,active:true});
}
export function flushElementalFrame(ctx){
 const layer=layers.get(ctx);if(!layer?.active)return;
 layer.active=false;
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='screen';ctx.globalAlpha=.66;ctx.imageSmoothingEnabled=true;
 ctx.drawImage(layer.surface,0,0,layer.width,layer.height);ctx.restore();
}
export function reserveElementalParticles(ctx,count){
 const layer=layers.get(ctx);if(!layer?.active)return Math.min(count,32);
 const n=Math.min(count,layer.budget);layer.budget-=n;return n;
}
export function elementalGlow(ctx,type,x,y,radius,alpha=.65){
 const layer=layers.get(ctx);if(!layer?.active||layer.lights<=0||alpha<=0)return;
 const m=ctx.getTransform(),scale=Math.hypot(m.a,m.b),r=radius*scale/layer.divisor,px=(m.a*x+m.c*y+m.e)/layer.divisor,py=(m.b*x+m.d*y+m.f)/layer.divisor;
 if(r<1||px+r<0||py+r<0||px-r>layer.surface.width||py-r>layer.surface.height)return;
 layer.lights--;
 const target=layer.ctx;target.globalCompositeOperation='lighter';target.globalAlpha=Math.min(.9,alpha);target.imageSmoothingEnabled=true;
 target.drawImage(glowTexture(type),px-r,py-r,r*2,r*2);
}
function line(ctx,x,y,dx,dy,width,color,alpha){
 ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='square';ctx.beginPath();ctx.moveTo(Math.round(x),Math.round(y));ctx.lineTo(Math.round(x+dx),Math.round(y+dy));ctx.stroke();
}
function particle(ctx,p,x,y,size,angle,alpha,index){
 ctx.globalAlpha=alpha;ctx.fillStyle=index%4===0?p.core:p.color;
 x=Math.round(x);y=Math.round(y);size=Math.max(1,Math.round(size));
 if(p.shape==='leaf'||p.shape==='shard'){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillRect(-size*1.5,-size*.55,size*3,size);ctx.fillStyle=p.core;ctx.fillRect(-size*.5,-size*.55,size,Math.max(1,size*.4));ctx.restore();
 }else if(p.shape==='bolt'||p.shape==='spark'||p.shape==='wind'){
  line(ctx,x,y,Math.cos(angle)*size*3,Math.sin(angle)*size*3,Math.max(1,size*.55),index%3?p.color:p.core,alpha);
 }else if(p.shape==='star'){
  ctx.fillRect(x-size*2,y-size*.5,size*4,size);ctx.fillRect(x-size*.5,y-size*2,size,size*4);
 }else{
  ctx.fillRect(x-size/2,y-size/2,size,p.shape==='drop'||p.shape==='ember'?size*1.7:size);
  if(index%3===0){ctx.fillStyle=p.core;ctx.fillRect(x-size*.25,y-size*.25,Math.max(1,size*.5),Math.max(1,size*.5));}
 }
}
export function elementalFlare(ctx,type,x,y,radius,intensity=1,rotation=0){
 const p=profile(type),r=Math.max(2,radius),size=Math.max(1,r*.075);
 elementalGlow(ctx,type,x,y,r*2.5,intensity*.75);
 ctx.save();
 for(let i=0;i<8;i++){
  const a=rotation+i*Math.PI/4,length=r*(i%2?.48:1.35)*(i%3===0?1.22:1);
  line(ctx,x,y,Math.cos(a)*length,Math.sin(a)*length,size,p.color,intensity*.85);
  line(ctx,x,y,Math.cos(a)*length*.56,Math.sin(a)*length*.56,Math.max(1,size*.55),p.core,intensity);
 }
 ctx.globalAlpha=intensity;ctx.fillStyle=p.core;ctx.fillRect(Math.round(x-r*.18),Math.round(y-r*.18),r*.36,r*.36);ctx.restore();
}
export function elementalBurst(ctx,type,x,y,radius,progress,salt=0,intensity=1,count=48){
 const p=profile(type),t=Math.max(0,Math.min(1,progress)),fade=(1-t)*intensity,n=reserveElementalParticles(ctx,count);
 if(fade<=0)return;
 elementalGlow(ctx,type,x,y,radius*(.65+t*.8),fade*.66);
 ctx.save();
 for(let i=0;i<n;i++){
  const angle=sample(i*4,salt)*Math.PI*2,velocity=.35+sample(i*4+1,salt)*.95,spread=radius*(.08+t*velocity);
  const px=x+Math.cos(angle)*spread,py=y+Math.sin(angle)*spread*.78-Math.sin(t*Math.PI)*radius*.25*sample(i*4+2,salt);
  const size=Math.max(1,radius*(.015+sample(i*4+3,salt)*.035)*(1-t*.7));
  particle(ctx,p,px,py,size,angle+t*5,fade,i);
 }
 if(t<.31)elementalFlare(ctx,type,x,y,radius*.41,fade*(1-t/.31),salt*.12);
 ctx.restore();
}
export function elementalTrail(ctx,type,x,y,dx,dy,length,radius,time,intensity=1){
 if(length<=0)return;
 const p=profile(type),count=reserveElementalParticles(ctx,18),angle=Math.atan2(dy,dx);
 elementalGlow(ctx,type,x,y,radius*2.7,intensity*.55);
 ctx.save();
 for(let i=0;i<count;i++){
  const q=(time*2.1+i/count)%1,offset=(sample(i,3)-.5)*radius*(1+q),px=x-dx*length*q-dy*offset,py=y-dy*length*q+dx*offset;
  particle(ctx,p,px,py,Math.max(1,radius*(.12+(1-q)*.18)),angle,(1-q)*intensity,i);
 }
 ctx.restore();
}
// Stable, per-technique variations augment the authored move geometry.
// Names select semantic motifs shared across the catalogue, while IDs keep
// cadence, density and trajectory distinct even within the same family.
const techniqueVisuals=new Map();
export function moveVisualProfile(move){
 const slug=move.slug||'',id=move.id||0,type=move.type||1,power=nominalEnergy(move),key=id+':'+type+':'+Math.round(power*10)+':'+(move.shape||'')+':'+slug;
 if(techniqueVisuals.has(key))return techniqueVisuals.get(key);
 const recipe=rangedVisualFor(move),radius=elementalPowerScale(move);
 const motif=/fang|bite|crunch/.test(slug)?'fang':/claw|slash|blade|cut/.test(slug)?'slash':/punch|kick|tackle|slam/.test(slug)?'impact':/powder|spore|mist|gas|smog/.test(slug)?'cloud':/heal|recover|synthesis|refresh|wish/.test(slug)?'heal':/shield|guard|protect|screen|reflect/.test(slug)?'shield':/wave|pulse|sound|voice|song/.test(slug)?'wave':/ball|bomb|orb|seed|sphere/.test(slug)?'orb':/dance|focus|charge/.test(slug)?'charge':move.shape||'impact';
 const visual={type,motif,seed:id,power,radius,recipe,frequency:2.1+(recipe?.flow||1)*.42,particles:Math.round(9+18*radius),intensity:Math.min(1,.26+radius*.42),lightRadius:radius*(1.2+radius*.35)};
 if(techniqueVisuals.size>=768)techniqueVisuals.delete(techniqueVisuals.keys().next().value);techniqueVisuals.set(key,visual);return visual;
}
export function drawTechniqueCue(ctx,move,x,y,radius,progress,time){
 const v=moveVisualProfile(move),p=profile(v.type),t=Math.max(0,Math.min(1,progress)),r=radius*v.radius*(.36+t*.64),strength=v.intensity*(.25+t*.75);
 elementalGlow(ctx,v.type,x,y,Math.max(5,r*1.8),strength*.40);
 ctx.save();ctx.imageSmoothingEnabled=false;
 const n=reserveElementalParticles(ctx,v.particles);
 for(let i=0;i<n;i++){
  const q=(time*v.frequency+i/Math.max(1,n))%1,angle=sample(i,v.seed)*Math.PI*2+time*.6,spread=r*(.45+q*.55);
  const px=x+Math.cos(angle)*spread,py=y+Math.sin(angle)*spread*.65;
  particle(ctx,p,px,py,Math.max(1,r*.11*(1-q*.4)),angle,(1-q)*strength,i);
 }
 ctx.strokeStyle=p.color;ctx.globalAlpha=strength*.70;ctx.lineWidth=Math.max(1,r*.07);
 if(v.motif==='shield'){
  for(let i=0;i<2;i++){ctx.beginPath();for(let j=0;j<=6;j++){const a=j*Math.PI/3+time*.7,xp=x+Math.cos(a)*r*(1-i*.18),yp=y+Math.sin(a)*r*.65*(1-i*.18);j?ctx.lineTo(xp,yp):ctx.moveTo(xp,yp);}ctx.stroke();}
 }else if(v.motif==='heal'){
  for(let i=0;i<4;i++){const a=i*Math.PI/2+time,pX=x+Math.cos(a)*r*.65,pY=y+Math.sin(a)*r*.45-t*r*.4;line(ctx,pX-r*.12,pY,r*.24,0,r*.07,p.core,strength);line(ctx,pX,pY-r*.12,0,r*.24,r*.07,p.color,strength);}
 }else if(v.motif==='cloud'){
  for(let i=0;i<7;i++){const a=i*2.399+v.seed,q=(time*.7+i/7)%1;ctx.fillStyle=i%2?p.color:p.core;ctx.globalAlpha=strength*(1-q)*.25;ctx.fillRect(Math.round(x+Math.cos(a)*r*q-r*.23),Math.round(y+Math.sin(a)*r*q*.65-r*.2),r*.46,r*.40);}
 }else if(v.motif==='slash'||v.motif==='fang'){
  const count=v.motif==='fang'?2:3;
  for(let i=0;i<count;i++){const a=v.seed*.23+i*.55+time*.4,dx=Math.cos(a)*r,dy=Math.sin(a)*r;line(ctx,x-dx,y-dy,dx*2,dy*2,r*.11,p.color,strength);line(ctx,x-dx*.75,y-dy*.75,dx*1.5,dy*1.5,r*.045,p.core,strength);}
 }else if(v.motif==='impact'){
  for(let i=0;i<5;i++){const a=i*1.257+v.seed;line(ctx,x+Math.cos(a)*r*.32,y+Math.sin(a)*r*.32,Math.cos(a)*r*.65,Math.sin(a)*r*.65,r*.12,p.color,strength);}
 }else if(v.motif==='orb'){
  ctx.fillStyle=p.color;ctx.globalAlpha=strength*.4;ctx.beginPath();ctx.arc(x,y,r*.35,0,Math.PI*2);ctx.fill();ctx.fillStyle=p.core;ctx.fillRect(Math.round(x-r*.10),Math.round(y-r*.20),r*.14,r*.14);
 }else if(['charge','wave'].includes(v.motif)){
  for(let i=0;i<(v.motif==='wave'?3:1);i++){ctx.beginPath();ctx.ellipse(x,y,r*(1-i*.25),r*.62*(1-i*.25),time*.4,0,Math.PI*2);ctx.stroke();}
 }
 ctx.restore();
}
export function collectBattleLights(battle){
 const lights=[];
 const add=(type,x,y,radius,intensity,end=null)=>{
  if(Number.isFinite(x)&&Number.isFinite(y)&&intensity>.025&&radius>0)lights.push({type,x,y,radius,intensity:Math.min(1,intensity),end});
 };
 const beamLight=beam=>{
  const length=beam.length||0,v=moveVisualProfile(beam.move),residual=Math.sqrt((beam.clashScale??beam.scale??1)*(beam.mediumScale??1)),fade=Math.max(0,Math.min(1,beam.age/.10,(beam.duration-beam.age)/.3));
  add(beam.move.type,beam.x,beam.y,1.1+2.1*v.radius*residual,fade*v.intensity*residual,{x:beam.x+Math.cos(beam.angle)*length,y:beam.y+Math.sin(beam.angle)*length});
 };
 for(const beam of battle.beams||[])beamLight(beam);
 for(const fx of battle.pilotEffects||[])if(fx.kind==='solar')beamLight(fx);
 for(const actor of battle.actors){
  if(actor.cast){const p=Math.max(0,1-actor.cast.t/actor.cast.initial),v=moveVisualProfile(actor.cast.move);add(v.type,actor.x,actor.y,v.lightRadius*(actor.cast.move.shape==='beam'?1.55:1),p*v.intensity*.74);}
  if(actor.status?.kind==='burn')add(10,actor.x,actor.y,1.1,.42);
  if(actor.volatile.charged>0||actor.status?.kind==='paralysis')add(13,actor.x,actor.y,1.2,.32);
  if(actor.volatile.soaked>0)add(11,actor.x,actor.y,.85,.22);
  if(actor.volatile.chilled>0||actor.status?.kind==='freeze')add(15,actor.x,actor.y,1.1,.38);
  if(actor.volatile.tainted>0||actor.status?.kind==='poison')add(4,actor.x,actor.y,1.1,.30);
  if(actor.volatile.haunted>0)add(8,actor.x,actor.y,.9,.24);
 }
 for(const object of battle.arena.reactiveObjects||[]){
  if(object.destroyed||!object.elemental||object.elemental.until<=battle.time)continue;
  const {type,intensity=.75}=object.elemental;if([4,10,11,13,15,18].includes(type))add(type,object.x,object.y,.8+.43*intensity,.18+.12*intensity);
 }
 const shotLight=projectile=>{
  const q=projectile.kind==='seed'?Math.min(1,projectile.age/projectile.duration):0,v=moveVisualProfile(projectile.move),residual=Math.sqrt(projectile.scale??1);
  const x=projectile.x+(projectile.target?projectile.target.x-projectile.x:0)*q,y=projectile.y+(projectile.target?projectile.target.y-projectile.y:0)*q;
  add(projectile.element||v.type,x,y,v.lightRadius*residual,v.intensity*.59*residual);
  if(projectile.infusion)add(typeof projectile.infusion==='number'?projectile.infusion:projectile.infusion.type,x,y,v.lightRadius*.75,v.intensity*.32);
 };
 for(const p of battle.projectiles)shotLight(p);
 for(const f of battle.pilotEffects||[])if(['leaf','seed'].includes(f.kind))shotLight(f);
 for(const field of battle.fields){
  const type=fieldInfoV6(field.kind)?.type,energy=Math.sqrt(field.energy??1);
  if(type&&[4,8,10,11,12,13,14,15,16,18].includes(type))add(type,field.x,field.y,Math.min(2.8,(field.radius+1)*energy),Math.min(.30,field.life*.12)*energy);
 }
 for(const f of battle.pilotEffects||[])if(f.kind==='impact'){const scale=elementalPowerScale({power:f.power??65});add(f.element||12,f.x,f.y,1.6*scale,(1-f.age/f.duration)*.7*scale);}
 for(const event of battle.events.slice(-20)){
  const age=battle.time-event.t,scale=elementalPowerScale({power:event.power??(Math.max(event.powerA||0,event.powerB||0)||65)});
  if(event.type==='hit'&&age<.20)add(event.element,event.x,event.y,1.2*scale,(1-age/.20)*.45*scale);
  if(event.type==='clash'&&age<.40){for(const type of [event.element,event.otherElement])add(type,event.x,event.y,1.7*scale,(1-age/.40)*.62*scale);}
 }
 lights.sort((a,b)=>b.intensity*b.radius-a.intensity*a.radius);return lights.slice(0,24);
}
export function spriteIllumination(lights,x,y){
 let first=null,second=null;
 for(const light of lights){
  let lx=light.x,ly=light.y;
  if(light.end){const dx=light.end.x-lx,dy=light.end.y-ly,q=Math.max(0,Math.min(1,((x-lx)*dx+(y-ly)*dy)/(dx*dx+dy*dy||1)));lx+=dx*q;ly+=dy*q;}
  const dx=x-lx,dy=y-ly,d2=dx*dx+dy*dy;
  if(d2>=light.radius*light.radius)continue;
  const intensity=Math.pow(1-Math.sqrt(d2)/light.radius,1.25)*light.intensity;
  if(intensity<=.025||second&&intensity<=second.intensity)continue;
  const hit={x:lx,y:ly,intensity,type:light.type};
  if(!first||intensity>first.intensity){second=first;first=hit;}else second=hit;
 }
 return second?[first,second]:first?[first]:[];
}
// Ground reflection is projected separately from the bloom. Its elongated
// footprint stays on the arena floor, underneath any actors and cover.
export function drawElementalGroundLights(ctx,lights,projection,tile){
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='screen';ctx.imageSmoothingEnabled=true;
 let budget=44;
 for(const light of lights){
  const length=light.end?Math.hypot(light.end.x-light.x,light.end.y-light.y):0;
  const count=Math.min(budget,length?Math.max(3,Math.min(12,Math.ceil(length/1.2))):1);
  if(!count)break;
  for(let i=0;i<count;i++){
   const q=count===1?0:i/(count-1),x=light.x+(light.end?light.end.x-light.x:0)*q,y=light.y+(light.end?light.end.y-light.y:0)*q;
   if(!projection.visible(x*tile,y*tile,light.radius*tile))continue;
   const p=projection.project(x*tile,y*tile),r=Math.max(8,light.radius*tile*p.scale*.58);
   ctx.globalAlpha=light.intensity*(length?.23:.32);ctx.drawImage(glowTexture(light.type),p.x-r,p.y-r*.48,r*2,r*.96);
  }
  budget-=count;
 }
 ctx.restore();
}
export function drawElementalLightPools(ctx,lights,projection,tile){
 for(const light of lights){
  if(light.end)continue;const p=projection.project(light.x*tile,light.y*tile);
  elementalGlow(ctx,light.type,p.x,p.y,Math.max(9,light.radius*tile*p.scale*.66),light.intensity*.54);
 }
}
