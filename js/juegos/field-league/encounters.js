import {residentObjects} from './entity-fragments.js';
import {faunaProfile,activityWeight,climateSuitability,foodWeb} from './fauna.js';
import {seasonWeight,fieldCalendar,localBiomeId,localClimate,habitatWeight,populationWeight,eventWeight,habitatParcelAt,residentPopulation,BIOMES} from './ecology.js';
import {SPECIES,random,clamp} from './rules.js';
import {SITES} from './sites.js';
import {HABITAT_SPECIES} from './story.js';

// Original district tables derived from the existing resident atlas. Earlier
// routes favor unevolved residents; evolved and legendary residents are rare.
const parents=new Map();
for(const species of SPECIES.values())for(const evolution of species.evolutions)parents.set(evolution.to,{species,evolution});
function minimumLevel(id){
 const parent=parents.get(id);
 if(!parent)return 3;
 return Math.max(minimumLevel(parent.species.id)+4,parent.evolution.level||16);
}
export const FIELD_ITEMS={
 79:{mode:'repel',distance:100,cost:150,unlock:0},76:{mode:'repel',distance:200,cost:275,unlock:2},77:{mode:'repel',distance:350,cost:450,unlock:4},
 1036:{mode:'lure',distance:100,cost:180,unlock:0},1037:{mode:'lure',distance:200,cost:320,unlock:2},1038:{mode:'lure',distance:350,cost:500,unlock:4}
};
const LEVEL_BANDS=[[3,7],[8,13],[14,18],[19,23],[24,29],[30,34],[35,40],[41,46],[47,55]];
export function encounterTable(region,sector,finished=false,{medium='land',hour=12,weather='clear',season,biome,climate:microclimate,availability,event,crossing}={}){
 const district=HABITAT_SPECIES[region]?.[sector]||[];
 const aquatic=id=>faunaProfile(id).freshwater||faunaProfile(id).ocean;
 const filter=id=>medium==='water'?aquatic:faunaProfile(id)[medium];
 const residents=district.filter(filter);
 if(!residents.length){
  const nearby=HABITAT_SPECIES[region]?.flat().filter(filter)||[];
  residents.push(...(nearby.length?nearby:medium==='ocean'?[72,120]:medium==='freshwater'||medium==='water'?[129,60]:[16]));
 }
 const [low,high]=LEVEL_BANDS[region]||[3,7];
 const ceiling=high+sector*2;
 const rows=residents.filter(id=>{
  const species=SPECIES.get(id);
  return species.legendary?finished:minimumLevel(id)<=ceiling||finished;
 }).map(id=>{
  const species=SPECIES.get(id),parent=parents.get(id);
  const min=Math.max(low+sector,minimumLevel(id),species.legendary?55:3);
  const profile=faunaProfile(id);
  const climate=weather==='rain'&&aquatic(id)||weather==='snow'&&species.types.includes(15)||weather==='sun'&&species.types.includes(10);
  const weight=(species.legendary?1:parent?5:species.capture<60?9:24)*activityWeight(profile,hour)*climateSuitability(profile,microclimate)*(climate?1.4:1)*seasonWeight(species,season)*habitatWeight(species,biome)*eventWeight(event,biome,species)*(availability?.(id)??1);
  return {id,min,max:Math.max(min,ceiling),weight};
 });
 // Some districts are home to evolved forms only. Their young relatives can
 // inhabit the same area until those forms reach their normal level range.
 if(!rows.length)for(const id of residents){
  let base=id;
  while(parents.has(base))base=parents.get(base).species.id;
  if(!SPECIES.get(base).legendary&&!rows.some(row=>row.id===base))rows.push({id:base,min:low,max:ceiling,weight:24*(availability?.(base)??1)});
 }
 if(crossing&&!rows.some(row=>row.id===crossing.id)){
  const min=Math.max(low,minimumLevel(crossing.id));
  if(min<=ceiling)rows.push({id:crossing.id,min,max:ceiling,weight:24*(availability?.(crossing.id)??1)});
 }
 return rows;
}
export function borderMigration(c,map,parcel){
 if(!parcel?.border)return null;
 const {interfaceId,west,band}=parcel.border;
 const {season,day}=map.ecology.calendar;
 if(season==='winter'&&parcel.medium==='ocean')return null;
 const seed=(c.seed^Math.imul(interfaceId+1,73856093)^Math.imul(band+1,19349663)^Math.imul(Math.floor(day/5)+1,83492791))>>>0;
 if(seed%3!==0)return null;
 const source=interfaceId+(season==='spring'||season==='summer'?0:1);
 const arrival=source===interfaceId?interfaceId+1:interfaceId;
 const originRows=encounterTable(Math.floor(source/3),source%3,false,{medium:parcel.medium});
 const destinationCeiling=LEVEL_BANDS[Math.floor(arrival/3)][1]+arrival%3*2;
 const residents=new Set(encounterTable(Math.floor(arrival/3),arrival%3,true,{medium:parcel.medium}).map(row=>row.id));
 const candidates=originRows.filter(({id})=>!residents.has(id)&&!SPECIES.get(id).legendary&&minimumLevel(id)<=destinationCeiling);
 if(!candidates.length)return null;
 const aligned=candidates.filter(({id})=>habitatWeight(SPECIES.get(id),parcel.biome)>1);
 const pool=aligned.length?aligned:candidates;
 const local=c.region*3+(c.sector||0);
 return {id:pool[(seed>>>8)%pool.length].id,amount:local===source?-2:2,
  biome:BIOMES[parcel.biome].name,x:west?map.width-2:1,y:parcel.y,key:parcel.key,
  fromSector:source,toSector:arrival};
}
export function localEncounterConditions(c,map,x,y,medium){
 const parcel=habitatParcelAt(map,x,y),biome=localBiomeId(map,x,y);
 const event=map.ecology?.event,season=fieldCalendar(c.playtime).season,crossing=borderMigration(c,map,parcel);
 const climate=localClimate(map,x,y),hour=(9+(c.playtime||0)/30)%24,weather=map.weather;
 let web=null;
 const populations=new Map();
 if(parcel){
  const residents=encounterTable(c.region,c.sector,c.finished,{medium,hour,weather,season,biome,climate,event,crossing});
  const census=residents.map(({id})=>({id,...residentPopulation(c,SPECIES.get(id),parcel,map,crossing)}));
  web=foodWeb(parcel,census,season,event);
 }
 const population=id=>{
  if(!populations.has(id))populations.set(id,residentPopulation(c,SPECIES.get(id),parcel,map,crossing,web));
  return populations.get(id);
 };
 const availability=id=>parcel?population(id).population/Math.max(1,parcel.capacity):populationWeight(c,id);
 return {medium,hour,weather,season,event,biome,climate,availability,crossing,web,population};
}
export function localResidents(c,map){
 const {x,y}=c.position,parcel=habitatParcelAt(map,x,y);
 if(!parcel)return null;
 const conditions=localEncounterConditions(c,map,x,y,parcel.medium);
 const rows=encounterTable(c.region,c.sector,c.finished,conditions).map(({id})=>({
  id,...conditions.population(id)
 }));
 return {parcel,rows,web:conditions.web};
}

export function rollEncounter(region,sector,seed,finished=false,conditions){
 const rows=encounterTable(region,sector,finished,conditions),rng=random(seed);
 const total=rows.reduce((sum,row)=>sum+row.weight,0);
 if(total<=0)return null;
 let ticket=rng.next()*total;
 const row=rows.find(row=>(ticket-=row.weight)<0)||rows.findLast(row=>row.weight>0);
 return row?{id:row.id,level:row.min+Math.floor(rng.next()*(row.max-row.min+1))}:null;
}
// One roll per metre walked in encounter ground, with a short grace distance
// after a duel or transition. The state lives with the expedition save.
export function advanceEncounter(c,map,distance){
 if(distance<=0||map.interior)return null;
 const fieldEffect=c.fieldEffect?.remaining>0?c.fieldEffect.mode:null;
 if(c.fieldEffect){c.fieldEffect.remaining=Math.max(0,c.fieldEffect.remaining-distance);if(!c.fieldEffect.remaining)delete c.fieldEffect;}
 if(['fly','dig'].includes(c.travelMode))return null;
 const key=c.region+':'+(c.sector||0)+(c.site?':site:'+c.site.floor:'');
 if(c.encounterWalk?.key!==key)c.encounterWalk={key,distance:0,grace:5,roll:0};
 const state=c.encounterWalk;
 if(state.grace>0){state.grace=Math.max(0,state.grace-distance);return null;}
 const x=Math.floor(c.position.x),y=Math.floor(c.position.y),index=y*map.width+x;
 const water=['water','deep'].includes(map.grid[index])&&c.travelMode==='swim';
 const parcel=habitatParcelAt(map,x,y);
 if(!map.habitatCells?.[index]&&!water&&!borderMigration(c,map,parcel)){state.distance=0;return null;}
 state.distance+=distance;
 if(state.distance<1)return null;
 state.distance-=1;
 const seed=(c.seed+Math.imul(++state.roll,7919)+Math.imul((c.encounterCounter||0)+1,1009)+c.region*100003+(c.sector||0)*7919)>>>0;
 const rng=random(seed),lead=c.team.find(v=>v.hp>0);
 const rate=(water?.085:.13)*(lead?.ability===35?1.4:lead?.ability===1?.7:1)*(fieldEffect==='lure'?1.7:1);
 if(!lead||rng.next()>=rate)return null;
 const tracked=residentObjects(map).find(o=>o.tracked&&Math.hypot(o.x-c.position.x,o.y-c.position.y)<3.5);
 const siteRows=c.site?SITES[c.region].species.filter(id=>faunaProfile(id).land):null;
 const siteWild=siteRows?.length?{id:siteRows[Math.floor(rng.next()*siteRows.length)],level:LEVEL_BANDS[c.region][0]+3+c.site.floor*3+Math.floor(rng.next()*4)}:null;
 const medium=water?(parcel?.medium||(map.hydrology?.kind[index]===3?'ocean':'freshwater')):'land';
 const result=tracked?{id:tracked.species,level:undefined}:siteWild||
  rollEncounter(c.region,c.sector,seed+41,c.finished,localEncounterConditions(c,map,x,y,medium));
 if(!result||fieldEffect==='repel'&&!tracked&&result.level<lead.level)return null;
 state.grace=7;state.distance=0;
 return {id:tracked?.id||'random-'+(c.encounterCounter+1),species:result.id,level:result.level,x:c.position.x,y:c.position.y,tracked:Boolean(tracked),random:true};
}

export function migrationSurvey(c,map){
 const local=localResidents(c,map);
 if(!local)return [];
 return local.rows.filter(row=>row.migration).map(({id,migration})=>{
  const current={key:local.parcel.key,x:local.parcel.x,y:local.parcel.y};
  const [from,to]=migration.amount>0?[migration,current]:[current,migration];
  const crossing=migration.fromSector!=null;
  const key=crossing?['border',migration.fromSector,migration.toSector,id,local.parcel.key].join('|'):
   [c.region,c.sector||0,id,from.key,to.key].join('|');
  return {key,id,from:[from.x,from.y],to:[to.x,to.y],fromSector:migration.fromSector,toSector:migration.toSector,season:map.ecology.calendar.season};
 });
}
export function recordMigrationSurvey(c,map){
 const entries=migrationSurvey(c,map);
 if(!entries.length)return false;
 c.migrationDiscoveries??={};
 for(const {key,...entry} of entries)c.migrationDiscoveries[key]={...entry,day:map.ecology.calendar.day};
 return true;
}

const SIGHTING_DIRECTIONS=[[1,0],[0,1],[-1,0],[0,-1]];
function sightingRoute(map,index,parcel,profile,hash){
 const {width,height,ecology,hydrology}=map;
 const aquatic=parcel.medium!=='land',route=[index];
 for(let step=0;step<3;step++){
  const at=route.at(-1),x=at%width,y=Math.floor(at/width);
  let best=-1,bestScore=-Infinity;
  for(let direction=0;direction<SIGHTING_DIRECTIONS.length;direction++){
   const [dx,dy]=SIGHTING_DIRECTIONS[direction],nx=x+dx,ny=y+dy,i=ny*width+nx;
   if(nx<1||ny<1||nx>=width-1||ny>=height-1||route.includes(i)||ecology.parcels[i]!==parcel||
      map.blocked?.[i]||map.fieldBarrier?.[i]||map.roadCells?.[i])continue;
   const ground=map.grid[i];
   if(aquatic?!['water','deep'].includes(ground):!map.habitatCells?.[i])continue;
   let score=((hash>>>((direction+step)*4))&15)/16;
   if(aquatic&&hydrology){
    score+=(dx*hydrology.flowX[at]+dy*hydrology.flowY[at])*2;
   }else if(profile.diet==='browse'||profile.diet==='insect'){
    score+=(ecology.canopy?.[i]||0)/64+(ground==='forest'?1:0);
   }
   if(score>bestScore){best=i;bestScore=score;}
  }
  if(best<0)break;
  route.push(best);
 }
 return route.map(i=>({x:i%width+.5,y:Math.floor(i/width)+.5}));
}

export function projectSighting(group,player,time){
 const steps=group.route.length-1;
 const phase=steps?(time*(group.aquatic?.71:.52)+group.hash%29)%(steps*2):0;
 const back=phase>steps,progress=back?steps*2-phase:phase;
 const index=Math.min(Math.floor(progress),Math.max(0,steps-1));
 const a=group.route[index],b=group.route[Math.min(index+1,steps)];
 const dx=b.x-a.x,dy=b.y-a.y,fraction=progress-index;
 const baseX=a.x+dx*fraction,baseY=a.y+dy*fraction;
 const distance=Math.hypot(baseX-player.x,baseY-player.y);
 const alert=clamp((4-distance)/2,0,1);
 const profile=faunaProfile(group.species),burrows=!group.aquatic&&profile.mobility==='Burrowing';
 const territorial=!group.aquatic&&profile.diet==='hunt';
 const away=Math.sign(dx*(baseX-player.x)+dy*(baseY-player.y));
 // The offset vanishes at each waypoint, keeping retreat continuous across turns.
 const offset=burrows||territorial?0:away*alert*fraction*(1-fraction);
 const retreating=alert>.4&&away!==0&&!burrows&&!territorial;
 const reverse=retreating?away<0:back;
 const angle=territorial&&alert>.3?Math.atan2(player.y-baseY,player.x-baseX):
  Math.atan2(dy,dx)+(reverse?Math.PI:0);
 return {...group,x:baseX+dx*offset,y:baseY+dy*offset,angle,sink:burrows?alert*6:0,
  opacity:clamp((distance-1.3)/1.8,0,1)*(burrows?1-alert:1)};
}

// Scenic sightings use the encounter census without consuming an encounter,
// altering population pressure, or instantiating persistent roaming actors.
export function createFaunaSightings(){
 let previous=null,checked=-Infinity,groups=[];
 return (c,map,time)=>{
  if(map!==previous){previous=map;checked=-Infinity;groups=[];}
  if(!map.ecology?.parcels||map.interior)return [];
  const {x,y}=c.position,{width,height}=map;
  const {parcels,calendar}=map.ecology;
  if(time-checked>=1){
   checked=time;
   const anchors=new Map();
   const left=Math.max(1,Math.floor(x)-8),right=Math.min(width-2,Math.floor(x)+8);
   const top=Math.max(1,Math.floor(y)-8),bottom=Math.min(height-2,Math.floor(y)+8);
   for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
    const index=row*width+col,parcel=parcels[index];
    if(!parcel||map.blocked?.[index]||map.fieldBarrier?.[index]||map.roadCells?.[index])continue;
    const aquatic=parcel.medium!=='land',ground=map.grid[index];
    if(aquatic?!['water','deep'].includes(ground):!map.habitatCells?.[index])continue;
    const hash=(Math.imul(index+11,2654435761)^map.seed)>>>0;
    if(hash%13!==0)continue;
    const score=hash%4096;
    if(score<(anchors.get(parcel.key)?.score??Infinity))anchors.set(parcel.key,{index,parcel,hash,score});
   }
   groups=[];
   for(const anchor of [...anchors.values()].sort((a,b)=>a.score-b.score)){
    if(groups.length>=3)break;
    const {index,parcel,hash}=anchor,ax=index%width,ay=Math.floor(index/width);
    const census=localResidents({...c,position:{x:ax+.5,y:ay+.5}},map);
    const weights=(census?.rows||[]).filter(({id,population})=>population>0&&!SPECIES.get(id).legendary);
    const hour=(9+(c.playtime||0)/30)%24;
    const total=weights.reduce((sum,row)=>sum+row.population*activityWeight(faunaProfile(row.id),hour),0);
    let ticket=random((hash^calendar.day)>>>0).next()*total;
    const species=weights.find(row=>(ticket-=row.population*activityWeight(faunaProfile(row.id),hour))<0)?.id;
    if(!species)continue;
    const aquatic=parcel.medium!=='land';
    const route=sightingRoute(map,index,parcel,faunaProfile(species),hash);
    groups.push({id:'sighting-'+index,kind:'wild',sighting:true,layer:'object',species,ax:ax+.5,ay:ay+.5,route,hash,aquatic});
   }
  }
  return groups.map(group=>projectSighting(group,c.position,time)).filter(group=>group.opacity>0);
 };
}
