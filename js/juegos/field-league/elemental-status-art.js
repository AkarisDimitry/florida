import {ELEMENT_VFX,elementalGlow} from './elemental-vfx.js';
import {EXPOSURES} from './elemental-rules.js';
const statusType={burn:10,poison:4,paralysis:13,freeze:15,sleep:14,confusion:14,trap:12};
const objectType={burning:10,soaked:11,frozen:15,charged:13,poisoned:4,overgrown:12,corroded:4,heated:10,shadowed:17,distorted:14,webbed:7,cracked:6,dusty:5,haunted:8,infested:7};
const exposureType=Object.fromEntries(Object.entries(EXPOSURES).map(([type,p])=>[p.key,Number(type)]));
function point(ctx,x,y,size,color,alpha=1){ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(size)),Math.max(1,Math.round(size)));}
function trail(ctx,x,y,dx,dy,size,color,alpha){
 ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,size);ctx.beginPath();ctx.moveTo(Math.round(x),Math.round(y));ctx.lineTo(Math.round(x+dx),Math.round(y+dy));ctx.stroke();
}
function orbit(ctx,x,y,r,type,time,scale,intensity=1){
 const p=ELEMENT_VFX[type],n=type===10?12:type===13?9:7;
 if(!p)return;
 for(let i=0;i<n;i++){
  const phase=(time*(type===10?2.2:1.4)+i/n)%1,angle=i*2.399+time*.7;
  const px=x+Math.cos(angle)*r*(.55+.45*phase),py=y+Math.sin(angle)*r*.25-(type===11?-1:1)*phase*r*.8,size=Math.max(1,scale*(.44+(i%3)*.15));
  if(type===13){trail(ctx,px,py,Math.cos(angle)*size*3,Math.sin(angle)*size*3,size*.6,p.color,intensity*(1-phase));point(ctx,px,py,size,p.core,intensity);}
  else if(type===10){point(ctx,px-size*.45,py,size*1.9,'#c44722',intensity*(1-phase));point(ctx,px,py-size*1.2,size*1.3,p.color,intensity*(1-phase));point(ctx,px+size*.2,py-size*.3,size*.7,p.core,intensity*(1-phase));}
  else if(type===11){point(ctx,px,py-size,size*.65,p.core,intensity*(1-phase));point(ctx,px-size*.35,py,size*1.45,p.color,intensity*(1-phase));point(ctx,px,py,size*.6,p.core,intensity*(1-phase));}
  else if(type===4){ctx.strokeStyle=p.color;ctx.globalAlpha=intensity*(1-phase);ctx.lineWidth=Math.max(1,size*.5);ctx.beginPath();ctx.arc(Math.round(px),Math.round(py),Math.max(2,size*1.4),0,Math.PI*2);ctx.stroke();point(ctx,px-size*.5,py-size*.7,size*.65,p.core,intensity*(1-phase));}
  else if(type===15){ctx.globalAlpha=intensity*.85;ctx.fillStyle=p.color;ctx.beginPath();ctx.moveTo(px,py-size*2);ctx.lineTo(px+size,py);ctx.lineTo(px,py+size*2);ctx.lineTo(px-size,py);ctx.closePath();ctx.fill();}
  else{point(ctx,px,py,size,type===11?p.core:p.color,intensity*(1-phase));}
 }
 if([10,13,15,4].includes(type))elementalGlow(ctx,type,x,y,r*1.7,intensity*.26);
}
export function drawActorConditions(ctx,battle,projection,tile,actor,metrics){
 if(actor.hp<=0)return;
 const v=actor.volatile,types=new Set();
 if(actor.status&&statusType[actor.status.kind])types.add(statusType[actor.status.kind]);
 for(const [key,type] of Object.entries(exposureType))if(v[key]>0)types.add(actor.exposureTypes?.[key]||type);
 if(v.trainingRoot>0||v.trap>0)types.add(12);
 if(v.dazzled>0)types.add(18);
 if(!types.size)return;
 const p=projection.project(actor.x*tile,actor.y*tile),scale=Math.max(1,Math.min(6,p.scale)),radius=Math.max(7,metrics.width*p.scale*.46);
 ctx.save();ctx.setTransform(1,0,0,1,0,0);
 for(const type of types){
  if(type===12&&(v.trainingRoot>0||v.entangled>0||v.trap>0)){
   const color='#7ba84f';for(let i=0;i<6;i++){const a=i*Math.PI/3,x=p.x+Math.cos(a)*radius*.65,y=p.y+Math.sin(a)*radius*.26;trail(ctx,x,y,Math.cos(a)*radius*.7,-scale*(2+i%2),Math.max(1,scale*.6),color,.9);}
  }
  orbit(ctx,p.x,p.y-metrics.height*p.scale*.38,radius,type,battle.time+type*.12,scale,.85);
 }
 ctx.restore();
}
export function drawObjectCondition(ctx,battle,projection,tile,object){
 const condition=object.elemental;if(!condition||condition.until<=battle.time)return;
 const type=objectType[condition.kind];if(!type)return;
 const p=projection.project(object.x*tile,object.y*tile),scale=Math.max(1,Math.min(6,p.scale)),r=tile*p.scale*(object.kind==='tree'?1.15:.63);
 ctx.save();ctx.setTransform(1,0,0,1,0,0);
 if(condition.kind==='cracked'){
  for(let i=0;i<3;i++)trail(ctx,p.x-r*.3+i*r*.2,p.y-r*.47+i*2,r*.18,r*.12,scale*.22,'#3d3029',.8);
 }else if(condition.kind==='frozen'){
  for(let i=0;i<7;i++){const phase=i/7;point(ctx,p.x-r*.6+phase*r*1.2,p.y-r*.2-Math.sin(phase*Math.PI)*r*.6,scale*.8,'#d4f6fb',.9);}
  orbit(ctx,p.x,p.y-r*.35,r,type,battle.time,scale,.5);
 }else orbit(ctx,p.x,p.y-r*.4,r,type,battle.time,scale,Math.min(1,.5+.3*(condition.intensity??1)));
 ctx.restore();
}
