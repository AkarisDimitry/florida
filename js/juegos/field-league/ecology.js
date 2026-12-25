import {residentObjects} from './entity-fragments.js';
import {createGeography,disturbanceExposure} from './geography.js';
import {faunaProfile,trophicWeight} from './fauna.js';
export const DAY_SECONDS=720;
export const SEASON_DAYS=5;
export const SEASONS=['spring','summer','autumn','winter'];
export const BIOMES={
 meadow:{name:'Temperate grassland',temperature:16,moisture:52,trees:['oak','gold-oak','moss-oak'],plants:['longgrass','lupine','wildgrass']},
 woodland:{name:'Temperate woodland',temperature:12,moisture:67,trees:['oak','moss-oak','gold-oak'],plants:['fernbush','heather','wildgrass']},
 rainforest:{name:'Humid forest',temperature:22,moisture:83,trees:['willow','moss-oak'],plants:['bamboo','fernbush','moss-bush']},
 wetland:{name:'Wetland',temperature:18,moisture:94,trees:['willow','moss-oak'],plants:['cattail','sedge','water-lily']},
 riparian:{name:'Freshwater bank',temperature:16,moisture:78,trees:['willow','moss-oak'],plants:['sedge','cattail','leafshrub']},
 coast:{name:'Coast and dunes',temperature:21,moisture:48,trees:['palm'],plants:['marram','saltbush']},
 ocean:{name:'Ocean shelf',temperature:18,moisture:100,trees:[],plants:['kelp']},
 steppe:{name:'Dry steppe',temperature:24,moisture:26,trees:['acacia','olive-oak'],plants:['succulent','grass-tuft']},
 volcanic:{name:'Volcanic upland',temperature:25,moisture:22,trees:['dead-oak','acacia'],plants:['fireweed','succulent']},
 boreal:{name:'Boreal forest',temperature:4,moisture:60,trees:['pine','snow-pine'],plants:['dwarf-juniper','moss-bush']},
 alpine:{name:'Alpine tundra',temperature:-4,moisture:42,trees:['snow-pine','snowtree'],plants:['lichen','dwarf-juniper','snow-grass']},
 urban:{name:'Settlements and ruins',temperature:15,moisture:45,trees:['oak','moss-oak'],plants:['moss-sprout','tiny-bloom']}
};
export const REGIONAL_BIOMES=['meadow','rainforest','steppe','coast','volcanic','boreal','urban','wetland','alpine'];
export const REGIONAL_ROLES=['Miller','Forest ranger','Prospector','Harbor fisher','Geothermal technician','Mountain guide','Archivist','Wetland surveyor','Expedition guide'];
const IDS=Object.keys(BIOMES);
export function fieldCalendar(playtime=0){
 const day=Math.floor(Math.max(0,playtime)/DAY_SECONDS);
 const seasonIndex=Math.floor(day/SEASON_DAYS);
 return {day,season:SEASONS[seasonIndex%4],year:1+Math.floor(seasonIndex/4),dayInSeason:1+day%SEASON_DAYS};
}
function biomeAt(map,region,i){
 const ground=map.grid[i],hydro=map.hydrology;
 if(map.seamCells?.[i])return {deep:'ocean',water:'riparian',sand:'coast',mud:'wetland',rock:'steppe',snow:'alpine'}[ground]||'meadow';
 if(hydro?.kind[i]===3)return 'ocean';
 if(hydro?.kind[i]===4||ground==='mud')return 'wetland';
 if(hydro?.kind[i]||hydro?.bank[i]===1||hydro?.bank[i]===2)return 'riparian';
 if(hydro?.bank[i]===3||region===3&&ground==='sand')return 'coast';
 if(ground==='lava'||region===4&&ground==='rock')return 'volcanic';
 if(ground==='ice'||ground==='snow')return 'alpine';
 if(map.townCells?.[i]||ground==='ruins')return 'urban';
 if(ground==='forest')return region===1?'rainforest':region===5||region===8?'boreal':'woodland';
 return REGIONAL_BIOMES[region]||'meadow';
}
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const CLIMATE_SIZE=32;
const seasonTemperature={spring:1,summer:6,autumn:-2,winter:-8};
export function mapEcology(map,region,playtime,seed=map.seed,sector=0){
 const calendar=fieldCalendar(playtime);
 const biomes=Uint8Array.from(map.grid,(_,i)=>IDS.indexOf(biomeAt(map,region,i)));
 return {calendar,biomes,geography:map.geography||createGeography(map,seed,region,sector),chunks:new Map()};
}
export function buildCanopyCover(map){
 const {width,height}=map,cover=new Uint8Array(width*height);
 const {day,season}=map.ecology.calendar;
 const trees=map.features.filter(feature=>feature.kind==='tree');
 const wood=map.objects.filter(object=>object.kind==='resource'&&object.material==='wood'&&
  ['grass','forest','mud','snow','sand'].includes(map.grid[Math.floor(object.y)*width+Math.floor(object.x)]));
 for(const tree of [...trees,...wood]){
  const {x,y}=tree,anchor=Math.floor(y)*width+Math.floor(x);
  if(map.disturbance?.marks[anchor]===4)continue;
  const age=tree.kind==='resource'||tree.authored||tree.solid?'adult':ecologicalAge(map.seed,Math.floor(x),Math.floor(y),day);
  const radius={sprout:.8,young:1.6,adult:2.5,old:2.7,resting:2}[age];
  const evergreen=map.id==='frost'||/pine|palm/.test(tree.asset||'');
  const opacity=season==='winter'&&!evergreen ? .6 : 1;
  for(let py=Math.max(0,Math.floor(y-radius));py<Math.min(height,Math.ceil(y+radius));py++){
   for(let px=Math.max(0,Math.floor(x-radius));px<Math.min(width,Math.ceil(x+radius));px++){
    const index=py*width+px;
    if(map.seamCells?.[index])continue;
    const distance=Math.hypot(px+.5-x,py+.5-y);
    if(distance>=radius)continue;
    const intensity=Math.round(85*opacity*(1-distance/radius));
    cover[index]=Math.min(100,cover[index]+intensity);
   }
  }
 }
 return cover;
}
function climateChunk(map,x,y){
 const {chunks,calendar,biomes,geography}=map.ecology;
 const key=x+':'+y;
 if(chunks.has(key))return chunks.get(key);
 const width=Math.min(CLIMATE_SIZE,map.width-x),height=Math.min(CLIMATE_SIZE,map.height-y),size=width*height;
 const altitude=new Uint16Array(size),moisture=new Uint8Array(size),temperature=new Int8Array(size);
 const seasonal=seasonTemperature[calendar.season],dry=calendar.season==='summer'?7:0;
 const slope=new Uint8Array(size);
 for(let i=0;i<size;i++){
  const px=x+i%width,py=y+Math.floor(i/width),index=py*map.width+px;
  const edge=map.seamCells?.[index],point=geography.at(px,py);
  const profile=BIOMES[IDS[biomes[index]]],water=map.hydrology?.kind[index];
  const ocean=edge?map.grid[index]==='deep':water===3;
  const cover=water?0:map.ecology.canopy?.[index]||0;
  altitude[i]=ocean?0:point.altitude;slope[i]=ocean?0:point.slope;
  temperature[i]=clamp(Math.round(profile.temperature+seasonal-(ocean?0:(point.altitude-point.mean)/95)-cover*.035),-40,55);
  moisture[i]=(edge?ocean||map.grid[index]==='water':water)?100:clamp(Math.round(profile.moisture*.62+point.moisture*.38-dry+cover*.12),0,100);
 }
 const chunk={x,y,width,height,altitude,moisture,temperature,slope};
 chunks.set(key,chunk);
 return chunk;
}
export function localBiome(map,x,y){
 const id=localBiomeId(map,x,y);
 return id?BIOMES[id]:null;
}
export function localClimate(map,x,y){
 if(!map.ecology||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=map.width||y>=map.height)return null;
 const chunk=climateChunk(map,Math.floor(x/CLIMATE_SIZE)*CLIMATE_SIZE,Math.floor(y/CLIMATE_SIZE)*CLIMATE_SIZE);
 const i=(Math.floor(y)-chunk.y)*chunk.width+Math.floor(x)-chunk.x;
 return {altitude:chunk.altitude[i],moisture:chunk.moisture[i],temperature:chunk.temperature[i],slope:chunk.slope[i],canopy:map.ecology.canopy?.[Math.floor(y)*map.width+Math.floor(x)]||0};
}
export function ecologicalAge(seed,x,y,day){
 const offset=((Math.imul(x+1,31)^Math.imul(y+1,73)^seed)>>>0)%80;
 const age=(day+offset)%80;
 return age<5?'sprout':age<18?'young':age<64?'adult':age<75?'old':'resting';
}
export function seasonWeight(species,season){
 if(!season)return 1;
 if(species.types.includes(15))return season==='winter'?1.65:.85;
 if(species.types.includes(7)||species.types.includes(12))return season==='spring'?1.45:season==='winter'?.55:1;
 if(species.types.includes(10))return season==='summer'?1.35:season==='winter'?.8:1;
 return 1;
}

export function restorationKey(region,sector,x,y){
 return [region,sector,Math.floor(x),Math.floor(y)].join(':');
}
const RESTORATION_GROWTH={bloom:1.25,flood:.75,frost:.5,drought:.5,wildfire:.25,storm:.75};
export function restorationSites(c,map){
 const today=map.ecology.calendar.day;
 const dailyRates=new Map();
 const prefix=c.region+':'+(c.sector||0)+':';
 return Object.entries(c.restoration||{}).filter(([key,day])=>key.startsWith(prefix)&&Number.isInteger(day)).map(([key,day])=>{
  const [, ,x,y]=key.split(':').map(Number);
  let growth=0;
  for(let date=Math.max(0,day);date<today&&growth<8;date++){
   if(!dailyRates.has(date)){
    const event=ecologicalEvent(c.seed,c.region,date*DAY_SECONDS);
    dailyRates.set(date,RESTORATION_GROWTH[event?.id]??1);
   }
   growth+=dailyRates.get(date);
  }
  return {x,y,day,growth:Math.min(8,growth)};
 });
}
export function canRestore(c,map){
 if(!map.ecology||c.site||c.inside)return false;
 const x=Math.floor(c.position.x),y=Math.floor(c.position.y),i=y*map.width+x;
 const key=restorationKey(c.region,c.sector||0,x,y);
 return (c.materials?.fiber||0)>=2&&['grass','forest','mud'].includes(map.grid[i])&&
  !map.roadCells?.[i]&&!map.townCells?.[i]&&!map.blocked?.[i]&&!map.fieldBarrier?.[i]&&
  !Object.hasOwn(c.restoration||{},key)&&
  !map.features.some(f=>Math.hypot(f.x-x-.5,f.y-y-.5)<.8)&&
  !map.decoration?.near(x+.5,y+.5,.8).length&&
  !map.entityFragments?.reservedNear(x+.5,y+.5,.8)&&
  !residentObjects(map).some(o=>Math.hypot(o.x-x-.5,o.y-y-.5)<.8);
}
export function restoreHabitat(c,map){
 if(!canRestore(c,map))return false;
 c.restoration??={};
 const {x,y}=c.position;
 c.restoration[restorationKey(c.region,c.sector||0,x,y)]=map.ecology.calendar.day;
 c.materials.fiber-=2;
 return true;
}

export function habitatWeight(species,biome){
 return biome&&faunaProfile(species.id)?.biomes.includes(biome)?1.65:1;
}
export function localBiomeId(map,x,y){
 if(!map.ecology||x<0||y<0||x>=map.width||y>=map.height)return undefined;
 return IDS[map.ecology.biomes[Math.floor(y)*map.width+Math.floor(x)]];
}
const PARCEL_SIZE=8;
export function habitatParcels(c,map){
 const cells=new Array(map.grid.length),parcels=new Map();
 for(let i=0;i<cells.length;i++){
  const ground=map.grid[i],aquatic=ground==='water'||ground==='deep';
  const x=i%map.width,y=Math.floor(i/map.width),biome=IDS[map.ecology.biomes[i]];
  const border=map.seamCells?.[i]&&ground!=='path'&&y>=4&&y<map.height-4;
  if(!aquatic&&!map.habitatCells?.[i]&&!border)continue;
  const medium=aquatic?(map.hydrology?.kind[i]===3||border&&ground==='deep'?'ocean':'freshwater'):'land';
  const west=x===1;
  const interfaceId=c.region*3+(c.sector||0)-(west?1:0);
  const band=Math.floor(y/4);
  const key=border?['border',interfaceId,band,biome,medium].join(':'):
   [Math.floor(x/PARCEL_SIZE),Math.floor(y/PARCEL_SIZE),biome,medium].join(':');
  if(!parcels.has(key))parcels.set(key,{key,biome,medium,area:0,food:0,shelter:0,flowering:0,x,y,
   neighbors:new Set(),border:border?{interfaceId,west,band}:null});
  const parcel=parcels.get(key);
  parcel.area++;
  parcel.food+=['grass','forest','mud','water'].includes(ground)?2:1;
  parcel.shelter+=['forest','mud','rock','deep'].includes(ground)?2:1;
  if(!aquatic&&(map.ecology.canopy?.[i]||0)>=42)parcel.shelter++;
  cells[i]=parcel;
 }
 for(const feature of map.features){
  if(feature.kind!=='flowers'||feature.stage===0)continue;
  const x=Math.floor(feature.x),y=Math.floor(feature.y),nearby=new Set();
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   if(x+dx<0||x+dx>=map.width||y+dy<0||y+dy>=map.height)continue;
   const parcel=cells[(y+dy)*map.width+x+dx];
   if(parcel?.medium==='land'&&!parcel.border)nearby.add(parcel);
  }
  for(const parcel of nearby)parcel.flowering++;
 }
 for(const {x,y,growth} of restorationSites(c,map)){
  if(growth<3)continue;
  // An established planting supports wildlife in the immediate surroundings.
  const neighbors=new Set();
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   if(x+dx<0||x+dx>=map.width||y+dy<0||y+dy>=map.height)continue;
   const parcel=cells[(y+dy)*map.width+x+dx];
   if(parcel?.medium==='land')neighbors.add(parcel);
  }
  for(const parcel of neighbors){parcel.food+=growth>=8?4:2;parcel.shelter+=growth>=8?2:1;}
 }
 for(let i=0;i<cells.length;i++){
  const parcel=cells[i];
  if(!parcel)continue;
  for(const j of [i%map.width<map.width-1?i+1:-1,i+map.width]){
   const other=cells[j];
   if(!other||other===parcel||other.medium!==parcel.medium||parcel.border||other.border)continue;
   parcel.neighbors.add(other.key);
   other.neighbors.add(parcel.key);
  }
 }
 map.ecology.habitatIndex=parcels;
 map.ecology.migrations=new Map();
 for(const parcel of parcels.values())parcel.capacity=Math.max(parcel.border?4:2,Math.round((parcel.food+parcel.shelter)/6));
 return cells;
}
export function habitatParcelAt(map,x,y){
 const col=Math.floor(x),row=Math.floor(y);
 if(col<0||row<0||col>=map.width||row>=map.height)return null;
 return map.ecology?.parcels?.[row*map.width+col]||null;
}
const populationKey=(c,id,parcel)=>[c.region,c.sector||0,id,...(parcel?[parcel.key]:[])].join(':');
function populationPressure(c,id,parcel){
 const entry=c.wildPressure?.[populationKey(c,id,parcel)]||c.wildPressure?.[populationKey(c,id)];
 if(!entry)return 0;
 const day=fieldCalendar(c.playtime).day;
 return Math.max(0,entry.pressure-Math.max(0,day-entry.day));
}
export function recordWildCapture(c,id,parcel){
 const pressure=Math.min(5,populationPressure(c,id,parcel)+1),day=fieldCalendar(c.playtime).day;
 c.wildPressure??={};
 for(const [key,entry] of Object.entries(c.wildPressure))if(day-entry.day>=entry.pressure)delete c.wildPressure[key];
 c.wildPressure[populationKey(c,id,parcel)]={pressure,day};
}
function carryingPopulation(species,parcel,season,event){
 const rarity=species.legendary ? .15 : species.capture<60 ? .35 : .65;
 return Math.max(1,Math.round(parcel.capacity*rarity*habitatWeight(species,parcel.biome)*
  seasonWeight(species,season)*(faunaProfile(species.id)?.breeding===season?1.12:1)*eventWeight(event,parcel.biome,species)));
}
function migrationSuitability(species,parcel,season,event){
 const {biome,food,shelter,area}=parcel;
 const affinity=habitatWeight(species,biome);
 let score=affinity+(food+shelter)/(area*10);
 if(season==='winter'){
  if(biome==='woodland'||biome==='boreal')score+=.5;
  if(biome==='alpine'&&affinity===1)score-=.55;
 }
 if(season==='summer'&&biome==='riparian')score+=.45;
 if(event?.habitats.includes(biome)){
  if(eventWeight(event,biome,species)>1)score+=.65;
  else if(['flood','frost','drought','wildfire','storm'].includes(event.id))score-=.55;
 }
 return score;
}
export function migrationFlows(map,species,medium){
 const {calendar,event,habitatIndex,migrations}=map.ecology;
 const key=medium+':'+species.id;
 if(migrations.has(key))return migrations.get(key);
 const season=calendar.season;
 const scores=new Map();
 for(const p of habitatIndex.values())if(p.medium===medium)scores.set(p,migrationSuitability(species,p,season,event));
 const candidates=[];
 if(season!=='spring'||event)for(const [from,score] of scores){
  for(const neighbor of from.neighbors){
   const to=habitatIndex.get(neighbor);
   const advantage=scores.get(to)-score;
   if(advantage<.35||from.biome===to.biome)continue;
   const source=carryingPopulation(species,from,season,event);
   const destination=carryingPopulation(species,to,season,event);
   const count=Math.min(source-1,Math.max(0,to.capacity-destination),Math.ceil(source/4));
   if(count>0)candidates.push({from,to,count,advantage});
  }
 }
 candidates.sort((a,b)=>b.advantage-a.advantage||a.from.key.localeCompare(b.from.key)||a.to.key.localeCompare(b.to.key));
 const flows=new Map();
 for(const {from,to,count} of candidates){
  if(flows.has(from.key)||flows.has(to.key))continue;
  flows.set(from.key,{amount:-count,other:to});
  flows.set(to.key,{amount:count,other:from});
 }
 migrations.set(key,flows);
 return flows;
}
export function residentPopulation(c,species,parcel,map,crossing,web){
 const season=map.ecology.calendar.season,event=map.ecology.event;
 if(crossing?.id===species.id){
  const potential=crossing.amount>0?crossing.amount:Math.max(3,carryingPopulation(species,parcel,season,event))+crossing.amount;
  return {capacity:parcel.capacity,potential,
   population:Math.max(crossing.amount>0?0:1,potential-populationPressure(c,species.id,parcel)),migration:crossing};
 }
 const migration=migrationFlows(map,species,parcel.medium).get(parcel.key);
 const support=trophicWeight(faunaProfile(species.id),web);
 const potential=Math.max(1,Math.round(carryingPopulation(species,parcel,season,event)*support)+(migration?.amount||0));
 return {capacity:parcel.capacity,potential,population:Math.max(1,potential-populationPressure(c,species.id,parcel)),
  migration:migration?{amount:migration.amount,biome:BIOMES[migration.other.biome].name,x:migration.other.x,y:migration.other.y,key:migration.other.key}:null};
}
export function populationWeight(c,id){
 return 1-populationPressure(c,id)*.12;
}

export function regionalWeather(seed,region,playtime){
 const {day,season}=fieldCalendar(playtime);
 const roll=(((Math.imul(day+1,1597334677)^Math.imul(region+1,747796405)^seed)>>>0)%100);
 if(region===3&&season==='autumn'&&(day+(seed>>>0)%3)%3===0)return 'rain';
 if(region===5||region===8)return season==='winter'||roll<20?'snow':'clear';
 if(region===2||region===4)return season==='summer'&&roll<25?'sandstorm':roll<60?'sun':'clear';
 const rainy=region===1||region===7?48:region===3?34:20;
 return roll<rainy+(season==='spring'?12:0)?'rain':roll>=82?'sun':'clear';
}
export function fieldShift(playtime){
 const hour=(9+Math.max(0,playtime||0)/30)%24;
 return hour<6||hour>=20?'shelter':hour>=16?'return':'work';
}

const FIELD_EVENTS={
 bloom:{name:'Wildflower bloom',hint:'Look in grassy clearings and woodland.',habitats:['meadow','woodland','rainforest'],types:[7,12]},
 flood:{name:'Rising waters',hint:'Survey a wetland or freshwater bank.',habitats:['wetland','riparian'],types:[11,4]},
 migration:{name:'Coastal migration',hint:'Watch from the coast and its shallows.',habitats:['coast','ocean'],types:[3,11]},
 frost:{name:'Winter tracks',hint:'Search alpine terrain or boreal woodland.',habitats:['alpine','boreal'],types:[15,1]},
 wildfire:{name:'Wildfire recovery',hint:'Look for charred woodland and new shoots in the burn scar.',habitats:['meadow','woodland','rainforest','wetland'],types:[7,10,12]},
 storm:{name:'Coastal storm',hint:'Survey the saltwater shore where the storm has exposed rock.',habitats:['coast','ocean'],types:[3,11,13]},
 drought:{name:'Dry spell',hint:'Look for activity in dry or volcanic terrain.',habitats:['steppe','volcanic'],types:[5,6,10]}
};
export function ecologicalEvent(seed,region,playtime){
 const {day,season}=fieldCalendar(playtime);
 const roll=(Math.imul(seed^region,48271)^Math.imul(day+1,1597334677))>>>0;
 const primary=REGIONAL_BIOMES[region];
 const weather=regionalWeather(seed,region,playtime);
 const id=primary==='coast'?(season==='autumn'&&weather==='rain'?'storm':'migration'):
  ['boreal','alpine'].includes(primary)&&weather==='snow'?'frost':
  ['steppe','volcanic'].includes(primary)&&season==='summer'?'drought':
  ['wetland','rainforest'].includes(primary)&&season==='summer'&&weather==='sun'?'wildfire':
  ['wetland','rainforest'].includes(primary)&&weather==='rain'?'flood':
  ['meadow','rainforest','urban','wetland'].includes(primary)&&season==='spring'&&roll%3!==1?'bloom':null;
 return id?{id,day,...FIELD_EVENTS[id]}:null;
}
export function reshapeEventTerrain(c,map,event,pending=[]){
 const {width,height,grid,hydrology}=map;
 const marks=new Uint8Array(grid.length);
 const durations={flood:1,drought:1,frost:1,wildfire:4,storm:2};
 const disturbances=new Map();
 for(let age=0;age<=4&&c.playtime-age*DAY_SECONDS>=0;age++){
  const candidate=age===0?event:ecologicalEvent(c.seed,c.region,c.playtime-age*DAY_SECONDS);
  if(candidate&&Object.hasOwn(durations,candidate.id)&&age<=durations[candidate.id]&&!disturbances.has(candidate.id))
   disturbances.set(candidate.id,age);
 }
 const observed=new Map();
 if(!disturbances.size)return {marks,changed:0,recovering:false,observed};
 const occupied=new Set([...map.objects,...pending,...map.features.filter(f=>f.authored||f.solid)]
  .map(o=>Math.floor(o.y)*width+Math.floor(o.x)));
 for(const key of Object.keys(c.restoration||{})){
  const [region,sector,x,y]=key.split(':').map(Number);
  if(region===c.region&&sector===(c.sector||0))occupied.add(y*width+x);
 }
 let changed=0;
 for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
  const i=y*width+x,tile=grid[i],bank=hydrology.bank[i];
  if(occupied.has(i)||map.blocked?.[i]||map.seamCells?.[i]||map.roadCells?.[i]||map.townCells?.[i]||
   map.sceneryReserved?.[i]||map.fieldBarrier?.[i])continue;
  const exposure=disturbanceExposure(c.seed^0x513d,x+(c.region*3+(c.sector||0))*width,y);
  for(const [id,age] of disturbances){
   if(exposure<.35+age*.085)continue;
   let next=tile,mark=0;
   if(id==='flood'&&(bank===1||bank===4)&&['grass','sand','mud'].includes(tile)){
    next='mud';mark=1;
   }else if(id==='drought'&&['mud','grass','sand','rock'].includes(tile)){
    if(tile==='mud'||tile==='grass')next='sand';
    mark=2;
   }else if(id==='frost'&&tile==='water'&&hydrology.kind[i]===2&&hydrology.depth[i]<=60){
    if(age===0)next='ice';
    mark=3;
   }else if(id==='wildfire'&&['forest','grass'].includes(tile)){
    if(tile==='forest'&&age<3)next='grass';
    mark=age<3?4:6;
   }else if(id==='storm'&&bank===3&&(tile==='sand'||tile==='rock')){
    if(tile==='sand'&&age<2&&exposure>.57)next='rock';
    mark=5;
   }
   if(!mark)continue;
   marks[i]=mark;
   observed.set(id,age);
   if(next!==tile){grid[i]=next;changed++;}
   break;
  }
 }
 return {marks,changed,recovering:[...observed.values()].some(age=>age>0),observed};
}

export function eventWeight(event,biome,species){
 return event?.habitats.includes(biome)&&species.types.some(type=>event.types.includes(type))?1.5:1;
}
export function fieldObservation(c,map){
 const event=map.ecology?.event;
 if(!event)return null;
 const key=[c.region,c.sector||0,event.id].join(':');
 const recorded=c.ecologyObservations?.[key]===event.day;
 const eligible=!recorded&&event.habitats.includes(localBiomeId(map,c.position.x,c.position.y));
 return {...event,key,recorded,eligible};
}
export function recordObservation(c,map){
 const observation=fieldObservation(c,map);
 if(!observation?.eligible)return false;
 c.ecologyObservations??={};
 c.ecologyObservations[observation.key]=observation.day;
 c.ecologyReports=(c.ecologyReports||0)+1;
 c.money+=30;
 return true;
}
