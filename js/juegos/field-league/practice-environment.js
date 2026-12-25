import {compileLayout} from './tile-layout.js';
// Natural resources are channeled by either combatant and regrow independently.
export const PRACTICE_BIOMES={
 meadow:{name:'Meadow',surface:'grass',weather:'clear',cover:'round-shrub'},
 marsh:{name:'Marsh',surface:'mud',weather:'rain',cover:'veg-reedclump-wet-mature'},
 crag:{name:'Dry ridge',surface:'sand',weather:'sandstorm',cover:'veg-sawgrass-dry-mature'},
 frost:{name:'Frozen woodland',surface:'snow',weather:'snow',cover:'veg-snow-grass-winter-mature'}
};
export const PLANT_COLORS={fruit:'#65e5a1',burst:'#ffad54',reveal:'#cf9aff'};
export const PLANT_CHANNEL_TIME=.9;
const CHANNEL_RADIUS=1.0;
const nodes=[['fruit',4,7],['fruit',17,9],['burst',9,5],['burst',13,10],['reveal',11,4],['reveal',11,11]];
export function setupPracticeEnvironment(map){
 map.plants=nodes.map(([kind,x,y],id)=>({id,kind,x:x+.5,y:y+.5,ready:0}));
 for(const plant of map.plants)map.grid[Math.floor(plant.y)*map.width+Math.floor(plant.x)]=PRACTICE_BIOMES[map.id].surface;
 map.plantBursts=[];map.pickups=[null,null];
 map.concealment=new Uint8Array(map.width*map.height);
 for(const feature of map.features.filter(f=>f.kind==='tallgrass'&&f.concealment)){
  map.concealment[Math.floor(feature.y)*map.width+Math.floor(feature.x)]=1;
 }
}
function closestSite(map,x,y,accept,limit=5){
 const candidates=[];
 for(let dy=-limit;dy<=limit;dy++)for(let dx=-limit;dx<=limit;dx++){
  const tx=Math.round(x)+dx,ty=Math.round(y)+dy;
  if(tx<2||ty<2||tx>=map.width-2||ty>=map.height-2)continue;
  if(accept(tx,ty))candidates.push({x:tx,y:ty,d:dx*dx+dy*dy});
 }
 candidates.sort((a,b)=>a.d-b.d||a.y-b.y||a.x-b.x);return candidates[0];
}
export function setupCombatEnvironment(map){
 map.plantBursts=[];map.pickups=[null,null];map.plants=[];
 map.concealment=Uint8Array.from(map.grid,t=>t==='forest'?1:0);
 const used=new Set(map.features.map(f=>Math.floor(f.y)*map.width+Math.floor(f.x)));
 const dry=(x,y)=>{const i=y*map.width+x,ground=map.grid[i];return !map.blocked?.[i]&&!used.has(i)&&!['wall','water','deep','lava'].includes(ground)&&!map.objectives.some(o=>Math.hypot(o.x-x-.5,o.y-y-.5)<1.4);};
 const spots=[['fruit',.22,.34],['fruit',.77,.66],['burst',.40,.30],['burst',.60,.70],['reveal',.55,.22],['reveal',.45,.78]];
 for(const [kind,x,y] of spots){
  const site=closestSite(map,map.width*x,map.height*y,dry);if(!site)continue;
  used.add(site.y*map.width+site.x);map.plants.push({id:map.plants.length,kind,x:site.x+.5,y:site.y+.5,ready:0});
 }
 const type=map.id==='frost'?{surface:'snow',asset:'veg-snow-grass-winter-mature'}:['coast','crag','volcano'].includes(map.id)?{surface:'sand',asset:'veg-sawgrass-dry-mature'}:map.id==='marsh'?{surface:'mud',asset:'veg-reedclump-wet-mature'}:{surface:'grass',asset:'round-shrub'};
 for(const [x,y] of [[.33,.20],[.67,.78],[.27,.76],[.72,.24]]){
  const site=closestSite(map,map.width*x,map.height*y,(x,y)=>dry(x,y)&&map.grid[y*map.width+x]!=='path',4);if(!site)continue;
  for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
   const tx=site.x+dx,ty=site.y+dy;if(!dry(tx,ty)||map.grid[ty*map.width+tx]==='path')continue;
   const index=ty*map.width+tx;used.add(index);map.grid[index]=type.surface;map.concealment[index]=1;
   map.features.push({kind:'tallgrass',asset:type.asset,x:tx+.5,y:ty+.5,variant:(tx+ty)%4,scale:1,concealment:true});
  }
 }
 map.layout=compileLayout(map);
}
export function concealedByPlants(map,actor){
 const index=Math.floor(actor.y)*map.width+Math.floor(actor.x);
 return !map.burnedConcealment?.has(index)&&Boolean(map.concealment?.[index]||map.grid[index]==='forest');
}
export function plantProperties(weather,kind){
 if(kind==='fruit')return {heal:weather==='rain'?.15:.10,stamina:weather==='sun'?28:20,regrow:weather==='rain'?9:14,shield:weather==='snow'?.05:0};
 if(kind==='burst')return {radius:1.8,distance:weather==='sun'||weather==='sandstorm'?3.4:2.5,regrow:16};
 return {range:weather==='sandstorm'||weather==='snow'?7:5,duration:weather==='rain'?5:3.5,regrow:15};
}
function activatePlant(s,plant,source,heal,shift){
 const props=plantProperties(s.arena.weather,plant.kind);
 plant.ready=s.time+props.regrow;
 plant.progress=0;plant.contested=false;plant.channeling=false;
 const effect={kind:plant.kind,x:plant.x,y:plant.y,start:s.time,until:s.time+.85,angle:source.angle,radius:props.radius||props.range||1.4};
 if(plant.kind==='fruit'){
  const hp=source.hp,stamina=source.stamina,shield=source.shield;
  heal(source,source.maxHp*props.heal);source.stamina=Math.min(100,source.stamina+props.stamina);
  if(props.shield)source.shield=Math.min(source.maxHp*.45,source.shield+source.maxHp*props.shield);
  Object.assign(effect,{recipientX:source.x,recipientY:source.y,healed:Math.round(source.hp-hp),stamina:Math.round(source.stamina-stamina),shield:Math.round(source.shield-shield)});
 }else if(plant.kind==='burst'){
  for(const actor of s.actors){
   const dx=actor.x-plant.x,dy=actor.y-plant.y;
   if(actor.hp>0&&Math.hypot(dx,dy)<=props.radius)shift(actor,Math.hypot(dx,dy)<.05?source.angle:Math.atan2(dy,dx),props.distance);
  }
 }else{
  for(const actor of s.actors){
   const dx=actor.x-plant.x,dy=actor.y-plant.y,d=Math.hypot(dx,dy);
   if(actor!==source&&d<=props.range&&(d<=1.3||Math.cos(Math.atan2(dy,dx)-source.angle)>.5))actor.volatile.revealed=Math.max(actor.volatile.revealed||0,props.duration);
  }
 }
 s.arena.plantBursts.push(effect);
}
export function updatePracticeEnvironment(s,heal,shift,dt){
 const map=s.arena;
 map.plantBursts=map.plantBursts.filter(f=>f.until>s.time);
 for(const plant of map.plants){plant.progress=0;plant.contested=false;plant.channeling=false;}
 for(const actor of s.actors){
  const prev=map.pickups[actor.side];
  const eligible=actor.hp>0&&actor.mode==='walk'&&!actor.cast&&!(actor.beamUntil>s.time)&&!(actor.pilotLockUntil>s.time)&&!actor.dodge&&!actor.volatile.jump&&!actor.volatile.trainingRoot&&!actor.volatile.stun&&!actor.hitFlash&&!['sleep','freeze'].includes(actor.status?.kind);
  const plant=eligible?map.plants.filter(p=>p.ready<=s.time&&!(p.elementalBlockedUntil>s.time)&&Math.hypot(actor.x-p.x,actor.y-p.y)<CHANNEL_RADIUS).sort((a,b)=>Math.hypot(actor.x-a.x,actor.y-a.y)-Math.hypot(actor.x-b.x,actor.y-b.y))[0]:null;
  if(!plant){map.pickups[actor.side]=null;continue;}
  const rival=s.actors[1-actor.side];
  if(rival.hp>0&&rival.mode==='walk'&&Math.hypot(rival.x-plant.x,rival.y-plant.y)<CHANNEL_RADIUS){
   plant.contested=true;map.pickups[actor.side]=null;continue;
  }
  const stable=prev?.plant===plant&&Math.hypot(actor.x-prev.x,actor.y-prev.y)<.035&&actor.hp>=prev.hp;
  const progress=stable?prev.progress+dt:0;
  map.pickups[actor.side]={plant,x:actor.x,y:actor.y,hp:actor.hp,progress};
  plant.progress=Math.min(1,progress/PLANT_CHANNEL_TIME);plant.channeling=stable;
  if(progress+1e-9<PLANT_CHANNEL_TIME)continue;
  activatePlant(s,plant,actor,heal,shift);map.pickups[actor.side]=null;
 }
}

// Compact original pixel-art silhouettes. The palette changes with the arena.
export function drawPracticePlant(ctx,plant,time,weather,tile){
 const x=plant.x*tile,y=plant.y*tile,scale=tile/24,ready=plant.ready<=time&&!(plant.elementalBlockedUntil>time);
 const color=plant.kind==='fruit'?(weather==='snow'?'#8bcdeb':'#ed7660'):plant.kind==='burst'?(weather==='sun'||weather==='sandstorm'?'#f5bd65':'#dd855b'):'#bd9ce7';
 ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
 const pixels=[];
 const px=(a,b,w,h,c)=>pixels.push([a,b,w,h,c]);
 px(-5,-2,10,2,'#263d2a');px(-4,-3,8,1,'#4d6941');px(-1,-10,2,9,'#456a45');px(-5,-7,4,3,'#315d44');px(1,-5,4,3,'#315d44');
 px(-5,-8,4,2,'#83ae69');px(1,-6,4,2,'#83ae69');
 if(ready){
  if(plant.kind==='fruit'){
   for(const [a,b] of [[-5,-12],[1,-12],[-2,-15]]){px(a+1,b,3,5,'#383a32');px(a,b+1,5,3,'#383a32');px(a+1,b+1,3,3,color);px(a+1,b+1,1,1,'#fff2c8');}
  }else if(plant.kind==='burst'){
   px(-4,-14,8,8,'#5c4535');px(-3,-15,6,2,color);px(-4,-12,8,4,color);px(-2,-13,2,3,'#ffe6aa');px(1,-8,2,2,'#a45b3a');
  }else{
   px(-2,-16,4,11,'#e3d5ad');px(-6,-13,12,4,color);px(-4,-15,8,8,color);px(-2,-12,4,4,'#ffedaa');
  }
 }else{px(-2,-10,4,3,'#8a9261');}
 const outline=ready?PLANT_COLORS[plant.kind]:'#737c76';
 ctx.fillStyle='#14251f';for(const [a,b,w,h] of pixels)ctx.fillRect(a-1.5,b-1.5,w+3,h+3);
 ctx.fillStyle=outline;for(const [a,b,w,h] of pixels)ctx.fillRect(a-.8,b-.8,w+1.6,h+1.6);
 for(const [a,b,w,h,c] of pixels){ctx.fillStyle=c;ctx.fillRect(a,b,w,h);}
 ctx.restore();
}
export function drawPlantProgress(ctx,map,projection,tile){
 ctx.save();ctx.setTransform(1,0,0,1,0,0);
 for(const plant of map.plants){
  if(!plant.channeling&&!plant.contested)continue;
  const p=projection.project(plant.x*tile,plant.y*tile),width=46,height=7,x=p.x-width/2,y=p.y-tile*p.scale*.67-14;
  ctx.fillStyle='#14251f';ctx.fillRect(x-2,y-2,width+4,height+4);
  ctx.fillStyle=plant.contested?'#f18b76':'#71837a';ctx.fillRect(x,y,width,height);
  ctx.fillStyle=PLANT_COLORS[plant.kind];ctx.fillRect(x,y,width*(plant.progress||0),height);
 }
 ctx.restore();
}
export function drawPlantBursts(ctx,map,projection,tile,time){
 ctx.save();ctx.setTransform(1,0,0,1,0,0);
 for(const burst of map.plantBursts||[]){
  const progress=Math.min(1,(time-burst.start)/.65),color=PLANT_COLORS[burst.kind];
  ctx.fillStyle=color;ctx.globalAlpha=1-progress;
  if(burst.kind==='fruit'){
   const target=projection.project(burst.recipientX*tile,burst.recipientY*tile);
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6+progress*2,r=(1-progress)*18+5,size=3;
    ctx.fillRect(Math.round(target.x+Math.cos(a)*r),Math.round(target.y-12+Math.sin(a)*r),size,size);
   }
   ctx.textAlign='center';ctx.font='900 20px system-ui';ctx.lineWidth=4;ctx.strokeStyle='#14251f';ctx.lineJoin='round';
   const values=[burst.healed?['+'+burst.healed+' HP','#65e5a1']:null,burst.stamina?['+'+burst.stamina+' STAMINA','#8ad9ff']:null,burst.shield?['+'+burst.shield+' SHIELD','#c8ecff']:null].filter(Boolean);
   if(!values.length)values.push(['FULL','#b5e8bd']);
   for(const [i,[text,fill]] of values.entries()){const y=target.y-28-progress*28-i*20;ctx.strokeText(text,target.x,y);ctx.fillStyle=fill;ctx.fillText(text,target.x,y);}
   continue;
  }
  const origin=projection.project(burst.x*tile,burst.y*tile);
  ctx.textAlign='center';ctx.font='900 16px system-ui';ctx.lineWidth=4;ctx.strokeStyle='#14251f';
  const label=burst.kind==='burst'?'KNOCKBACK':'REVEAL',labelY=origin.y-24-progress*20;
  ctx.strokeText(label,origin.x,labelY);ctx.fillText(label,origin.x,labelY);
  for(let i=0;i<22;i++){
   const angle=burst.kind==='reveal'?burst.angle+(i/21-.5)*Math.PI/1.5:i*2.399;
   const length=burst.radius*progress*(.45+(i%4)*.17),p=projection.project((burst.x+Math.cos(angle)*length)*tile,(burst.y+Math.sin(angle)*length)*tile);
   const size=Math.max(2,Math.round(p.scale*.6));
   ctx.fillRect(Math.round(p.x),Math.round(p.y-size*2),size,size);
  }
 }
 ctx.restore();
}
