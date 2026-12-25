import {PRACTICE_BIOMES,setupPracticeEnvironment} from './practice-environment.js';
import {MOVES,SPECIES,clamp,moveProfile,makeIndividual,calculateStats} from './rules.js';
import {cellAt,passable} from './arena.js';
import {compileLayout} from './tile-layout.js';
import {featureAllowed} from './generation-rules.js';

// First creature-specific combat kit. Durations are in seconds and distances in metres.
export const BULBASAUR_KIT=Object.freeze([
 Object.freeze({id:22,kind:'vine',label:'Close · lash',windup:.24,active:.44,recovery:.18,chargeMove:0,releaseMove:0,range:3.6,radius:.25,potency:66,focus:10,cooldown:2.1,body:'shoot'}),
 Object.freeze({id:75,kind:'leaves',label:'Ranged · volley',windup:.29,active:.16,recovery:.18,chargeMove:0,releaseMove:0,range:7.0,radius:.34,potency:90,focus:15,cooldown:3.4,body:'shoot',speed:12.5}),
 Object.freeze({id:402,kind:'seed',label:'Ground · impact',windup:.64,active:.18,recovery:.22,chargeMove:.12,releaseMove:0,range:6.5,radius:1.65,potency:115,focus:21,cooldown:5.6,body:'shoot',flight:.54,fieldLife:2.4}),
 Object.freeze({id:76,kind:'solar',label:'Long · sustained beam',windup:1.26,active:3,pulsesPerSecond:6,recovery:.38,chargeMove:0,releaseMove:0,range:8.8,radius:.70,potency:560,focus:38,cooldown:17,body:'shoot',ultimate:true})
]);

export const CHARMANDER_KIT=Object.freeze([
 Object.freeze({id:424,kind:'fang',label:'Close · fire bite',windup:.22,active:.32,recovery:.20,chargeMove:0,releaseMove:0,range:2.9,radius:.40,potency:78,focus:10,cooldown:2.2,body:'strike'}),
 Object.freeze({id:52,kind:'leaves',label:'Ranged · embers',windup:.28,active:.18,recovery:.18,chargeMove:0,releaseMove:0,range:7,radius:.32,potency:92,focus:14,cooldown:3.2,body:'shoot',speed:12}),
 Object.freeze({id:481,kind:'seed',label:'Ground · flame burst',windup:.60,active:.18,recovery:.24,chargeMove:.12,releaseMove:0,range:6.5,radius:1.65,potency:115,focus:21,cooldown:5.8,body:'shoot',flight:.48,fieldLife:2.4}),
 Object.freeze({id:53,kind:'solar',label:'Sustained flame jet',windup:1.1,active:3,pulsesPerSecond:6,recovery:.38,chargeMove:0,releaseMove:0,range:8.4,radius:.73,potency:560,focus:38,cooldown:17,body:'shoot',ultimate:true})
]);
export const SQUIRTLE_KIT=Object.freeze([
 Object.freeze({id:55,kind:'solar',label:'Short water jet',windup:.20,active:.5,pulsesPerSecond:6,recovery:.18,chargeMove:0,releaseMove:0,range:4.5,radius:.36,potency:80,focus:9,cooldown:2.2,body:'shoot'}),
 Object.freeze({id:145,kind:'leaves',label:'Bubble volley',windup:.27,active:.18,recovery:.18,chargeMove:0,releaseMove:0,range:7,radius:.36,potency:90,focus:14,cooldown:3.3,body:'shoot',speed:11}),
 Object.freeze({id:250,kind:'seed',label:'Whirlpool · water field',windup:.55,active:.18,recovery:.22,chargeMove:.12,releaseMove:0,range:6.5,radius:1.65,potency:110,focus:21,cooldown:5.6,body:'shoot',flight:.48,fieldLife:3}),
 Object.freeze({id:56,kind:'solar',label:'Sustained high-pressure jet',windup:1.1,active:3,pulsesPerSecond:6,recovery:.38,chargeMove:0,releaseMove:0,range:8.6,radius:.73,potency:560,focus:38,cooldown:17,body:'shoot',ultimate:true})
]);
export const PILOT_KITS={bulbasaur:BULBASAUR_KIT,charmander:CHARMANDER_KIT,squirtle:SQUIRTLE_KIT};
const speciesBySlug=new Map([...SPECIES.values()].map(species=>[species.slug,species]));
export function pilotMove(pilot,slot){
 const kit=PILOT_KITS[pilot]?.[slot-1];if(!kit)return null;
 const move=moveProfile(kit.id);
 return {...move,shape:['vine','fang'].includes(kit.kind)?'reach':kit.kind==='seed'?'area':kit.kind==='solar'?'beam':'projectile',pilot:kit.kind,pilotKit:kit,pilotUltimate:!!kit.ultimate,
  range:kit.range,radius:kit.radius,tacticalPotency:kit.potency,fatigue:kit.focus,cooldown:kit.cooldown,windup:kit.windup,recovery:kit.recovery,preparation:kit.windup,body:kit.body,
  accuracy:100,ailment:'none',ailmentChance:0,chance:0,statChanges:[],flinch:0,priority:0,minHits:1,maxHits:1,resolved:true};
}

export const bulbasaurMove=slot=>pilotMove('bulbasaur',slot);

export const PRACTICE_DISTANCES=Object.freeze({near:2.65,mid:4.8,far:7.6});
export function practiceSettings(settings={}){
 const pilot=speciesBySlug.has(settings.pilot)?settings.pilot:'bulbasaur';
 const kit=settings.kit==='custom'||!PILOT_KITS[pilot]?'custom':'signature';
 const validMove=id=>MOVES.has(Number(id))?Number(id):0;
 return {pilot,kit,target:SPECIES.has(Number(settings.target))?Number(settings.target):pilot==='charmander'?1:pilot==='squirtle'?4:7,
  behavior:['still','moving','sparring','clash'].includes(settings.behavior)?settings.behavior:'still',
  distance:Object.hasOwn(PRACTICE_DISTANCES,settings.distance)?settings.distance:'mid',biome:Object.hasOwn(PRACTICE_BIOMES,settings.biome)?settings.biome:'meadow',weather:['auto','clear','rain','sun','sandstorm','snow'].includes(settings.weather)?settings.weather:'auto',
  move1:validMove(settings.move1),move2:validMove(settings.move2),move3:validMove(settings.move3),move4:validMove(settings.move4),opponentBeam:moveProfile(validMove(settings.opponentBeam))?.shape==='beam'&&moveProfile(validMove(settings.opponentBeam))?.class===3?validMove(settings.opponentBeam):0};
}
export function practiceIndividuals(settings){
 const player=makeIndividual(speciesBySlug.get(settings.pilot)?.id||1,50,4171),target=makeIndividual(settings.target,50,4172);
 for(const individual of [player,target]){
  individual.size=1;individual.iv=Array(6).fill(24);individual.ev=Array(6).fill(0);individual.ability=SPECIES.get(individual.id).normalAbilities[0];individual.held=null;individual.status=null;individual.shiny=false;
  individual.hp=calculateStats(SPECIES.get(individual.id),individual)[0];
 }
 if(settings.kit==='signature')player.moves=PILOT_KITS[settings.pilot].map(move=>move.id);
 else player.moves=Array.from({length:4},(_,i)=>settings['move'+(i+1)]||player.moves[i]||0);
 player.pp=player.moves.map(id=>MOVES.get(id)?.pp||0);
 const targetKit=PILOT_KITS[SPECIES.get(target.id).slug];
 if(settings.behavior==='clash'&&settings.opponentBeam)target.moves=[settings.opponentBeam];
 else if(settings.behavior==='clash'||settings.behavior==='sparring'){
  if(targetKit)target.moves=targetKit.map(move=>move.id);
  else if(settings.behavior==='clash')target.moves=[53];
 }else target.moves=[];
 target.pp=target.moves.map(id=>MOVES.get(id)?.pp||0);
 return [[player],[target]];
}

export function practiceArena(settings={}){
 const biome=settings.biome||"meadow",theme=PRACTICE_BIOMES[biome];
 const width=22,height=16,grid=[],features=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const border=x===0||y===0||x===width-1||y===height-1;
  const outside=x<3||x>18||y<3+Math.round(Math.sin(x*.75))||y>12+Math.round(Math.cos(x*.55));
  grid.push(border?'wall':outside?theme.surface:'path');
 }
 // Side pockets are deliberately away from the open firing lane.
 for(const [x,y] of [[8,4],[14,11],[17,5]]){
  grid[y*width+x]=theme.surface;features.push({kind:'stone',x:x+.5,y:y+.5,variant:2,battleCover:true,scale:.9});
 }
 for(const [x,y] of [[2,3],[3,2],[7,2],[11,2],[15,2],[19,3],[2,12],[4,13],[10,13],[18,13],[20,10]]){
  grid[y*width+x]=theme.surface;features.push({kind:'tree',x:x+.5,y:y+.5,variant:(x+y)%8,scale:1});
 }
 for(const [x,y] of [[3,5],[4,4],[5,3],[6,12],[5,11],[9,13],[16,3],[17,3],[19,6],[17,12],[18,12],[2,8],[5,5],[6,5],[5,6],[6,6],[15,6],[16,6],[15,7],[16,7],[8,11],[9,11],[8,12],[9,12]]){
  grid[y*width+x]=theme.surface;features.push({kind:'tallgrass',asset:theme.cover,concealment:true,x:x+.5,y:y+.5,variant:x%4,scale:1.05});
 }
 const map={id:biome,name:(speciesBySlug.get(settings.pilot)?.name||'Creature')+' Practice Grounds · '+theme.name,seed:4170,width,height,weather:settings.weather&&settings.weather!=='auto'?settings.weather:theme.weather,grid,features,objectives:[],practice:true};
 map.features=features.filter(f=>featureAllowed(map,f));
 map.blocked=new Uint8Array(width*height);
 for(const tree of map.features.filter(f=>f.kind==="tree"))map.blocked[Math.floor(tree.y)*width+Math.floor(tree.x)]=1;
 setupPracticeEnvironment(map);
 map.layout=compileLayout(map);
 return map;
}
export function positionPractice(s){
 const a=s.actors[0],b=s.actors[1];a.x=6.5;a.y=8.5;a.angle=0;
 b.x=a.x+PRACTICE_DISTANCES[s.practice.distance];b.y=a.y;b.angle=Math.PI;
 s.practice.anchor={x:b.x,y:b.y};
}

// The same world-space geometry drives collision and drawing.
export function practiceAim(map,actor,move,angle,point){
 const dx=point&&Number.isFinite(point.x)?point.x-actor.x:Math.cos(angle)*move.range;
 const dy=point&&Number.isFinite(point.y)?point.y-actor.y:Math.sin(angle)*move.range;
 const distance=Math.hypot(dx,dy),scale=distance?Math.min(1,move.range/distance):0;
 return {x:clamp(actor.x+dx*scale,1.5,map.width-1.5),y:clamp(actor.y+dy*scale,1.5,map.height-1.5)};
}
export function seedCells(map,target,radius){
 const cells=[],cx=Math.floor(target.x),cy=Math.floor(target.y);
 for(let y=Math.max(1,cy-1);y<=Math.min(map.height-2,cy+1);y++){
  for(let x=Math.max(1,cx-1);x<=Math.min(map.width-2,cx+1);x++){
   if(map.grid[y*map.width+x]!=='wall')cells.push(y*map.width+x);
  }
 }
 return cells;
}
export function onSeedTiles(map,cells,x,y){return cells.includes(Math.floor(y)*map.width+Math.floor(x));}

export function distanceToSegment(x,y,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
 return Math.hypot(x-a.x-dx*t,y-a.y-dy*t);
}
// Return the first solid contact, with a sub-tile sampling interval.
export function tracePracticeLine(map,origin,angle,length,padding=0){
 const ux=Math.cos(angle),uy=Math.sin(angle),steps=Math.max(1,Math.ceil(length/.08));
 for(let i=1;i<=steps;i++){
  const d=length*i/steps,x=origin.x+ux*d,y=origin.y+uy*d;
  const cover=map.cover?.find(o=>o.hp>0&&Math.hypot(x-o.x,y-o.y)<=o.radius+padding);
  if(x<1||x>=map.width-1||y<1||y>=map.height-1||cellAt(map,x,y)==='wall'||map.blocked?.[Math.floor(y)*map.width+Math.floor(x)]||cover){return {x,y,length:d,coverId:cover?.id??null,blocked:true};}
 }
 return {x:origin.x+ux*length,y:origin.y+uy*length,length,coverId:null,blocked:false};
}
export function vinePaths(effect,age=effect.age){
 const p=clamp(age/effect.duration,0,1);
 const contacted=Number.isFinite(effect.contactAge);
 const length=contacted?effect.contactLength:effect.length;
 const retractAt=contacted?effect.contactAge+.055:effect.duration*.62;
 const extent=contacted?Math.cos(clamp((age-retractAt)/Math.max(.04,effect.duration-retractAt),0,1)*Math.PI/2):p<.40?Math.sin(p/.40*Math.PI/2):p<.62?1:Math.cos((p-.62)/.38*Math.PI/2);
 const ux=Math.cos(effect.angle),uy=Math.sin(effect.angle),paths=[];
 for(const side of [-1,1]){
  const points=[];
  for(let i=0;i<=20;i++){
   const t=i/20,forward=length*extent*t-.16*(1-t),swing=side*(.14*(1-t)+.07*t+Math.sin(Math.PI*t)*(.10+.24*Math.sin(p*Math.PI)));
   const ripple=Math.sin(t*8-p*13)*.13*Math.sin(Math.PI*t)*extent;
   points.push({x:effect.x+ux*forward-uy*(swing+ripple),y:effect.y+uy*forward+ux*(swing+ripple),z:.50*(1-t)+.24*t+Math.sin(t*Math.PI)*.15*extent});
  }
  paths.push(points);
 }
 return paths;
}
export function pathTouches(paths,target,width){
 return paths.some(points=>points.slice(1).some((p,i)=>distanceToSegment(target.x,target.y,points[i],p)<=target.radius+width));
}
export function movingPracticeTarget(s,b){
 // A predictable figure-eight strafe makes it possible to test lead and timing.
 const anchor=s.practice.anchor,t=s.time*.9;
 const goal={x:anchor.x+Math.sin(t)*1.0,y:anchor.y+Math.sin(t*1.5)*2.0};
 if(!passable(s.arena,goal.x,goal.y))return {};
 const dx=goal.x-b.x,dy=goal.y-b.y,d=Math.hypot(dx,dy);
 return d<.06?{}:{x:dx/Math.max(1,d),y:dy/Math.max(1,d)};
}
