// Field League wildlife profiles. Forms share a diet where their niche agrees;
// the evolved hunters and filter feeders with distinct niches have their own rows.
import {SPECIES} from './rules.js';

const DIETS={
 browse:{name:'Leaves, shoots and fruit',ids:[1,2,3,10,11,13,14,25,26,29,30,31,32,33,34,35,36,39,40,43,44,45,64,65,77,78,102,103,111,112,113,114,127,128,143]},
 nectar:{name:'Nectar and pollen',ids:[12,15,49]},
 insect:{name:'Insects and small invertebrates',ids:[16,17,21,27,28,41,42,48,50,51,54,55,63,69,70,71,83,104,105,108,123]},
 hunt:{name:'Small animals and fish',ids:[4,5,6,18,22,23,24,37,38,52,53,58,59,86,87,116,117,130,134,141,142,144,146,147,148,149,150]},
 filter:{name:'Plankton and aquatic plants',ids:[60,61,72,73,90,91,118,119,120,121,129,131,138,139,140]},
 aquatic:{name:'Aquatic plants and invertebrates',ids:[7,8,9,62,79,80,98,99]},
 detritus:{name:'Fungi and decaying material',ids:[46,47,88,89,109,110]},
 mineral:{name:'Minerals and ambient energy',ids:[74,75,76,81,82,92,93,94,95,100,101,125,126,137,145]},
 mixed:{name:'Seeds, fruit and small prey',ids:[19,20,56,57,66,67,68,84,85,96,97,106,107,115,122,124,132,133,135,136,151]}
};
const dietById=new Map();
for(const [diet,{ids}] of Object.entries(DIETS))for(const id of ids){
 if(dietById.has(id))throw Error('Duplicate wildlife diet for '+id);
 dietById.set(id,diet);
}

const HABITATS={
 1:{biomes:['alpine','volcanic','steppe'],range:[350,1800],temp:[-6,32]},
 2:{biomes:['meadow','steppe'],range:[0,900],temp:[2,36]},
 3:{biomes:['woodland','rainforest','boreal'],range:[50,1500],temp:[-1,30]},
 4:{biomes:['meadow','urban'],range:[0,850],temp:[3,34]},
 5:{biomes:['alpine','boreal'],range:[500,1950],temp:[-18,19]},
 6:{biomes:['steppe','volcanic','coast'],range:[0,1250],temp:[7,40]},
 7:{biomes:['ocean','coast'],range:[0,100],temp:[4,33]},
 8:{biomes:['urban'],range:[0,800],temp:[0,36]},
 9:{biomes:['riparian','wetland'],range:[0,1150],temp:[1,32]}
};
const NIGHT=new Set([41,42,48,49,63,79,80,88,89,92,93,94,96,97,109,110,124,151]);
const TWILIGHT=new Set([16,17,18,23,24,37,38,52,53,54,55,58,59,86,87,104,105,133,134,135,136,147,148]);
const FLIGHT=new Set([6,12,15,16,17,18,21,22,41,42,49,83,84,85,123,142,144,145,146,149]);
const BURROW=new Set([27,28,50,51,74,75,76,95,111,112]);
const WATER_ONLY=new Set([72,73,90,91,116,117,118,119,120,121,129,130,131]);
const SCHOOL=new Set([60,61,72,73,86,87,116,117,118,119,129,131]);
const FLOCK=new Set([12,16,17,18,21,22,41,42,83,84,85]);
export const FAUNA=new Map([...SPECIES.values()].map(species=>{
 const {id,habitat}=species,site=HABITATS[habitat]||HABITATS[2],diet=dietById.get(id);
 if(!diet)throw Error('Missing wildlife diet for '+id);
 const aquatic=species.types.includes(11)||[7,9].includes(habitat);
 const freshwater=aquatic&&habitat!==7,ocean=aquatic&&habitat===7;
 const activity=NIGHT.has(id)?'Night':TWILIGHT.has(id)?'Dawn and dusk':'Day';
 const mobility=WATER_ONLY.has(id)?'Swimming':FLIGHT.has(id)?'Flight or gliding':BURROW.has(id)?'Burrowing':
  aquatic?'Shore and shallow water':'Overland';
 const group=SCHOOL.has(id)?'Schools or pods':FLOCK.has(id)?'Loose flocks or colonies':species.weight>=35?'Usually solitary':'Solitary or small groups';
 const breeding=ocean?'summer':site.temp[0]<-10?'summer':diet==='nectar'||diet==='browse'?'spring':'summer';
 const rarity=species.legendary?'Exceptional':species.capture<60?'Rare':species.capture<120?'Uncommon':'Common';
 const response=species.legendary?'Keeps its distance':diet==='hunt'?'Territorial when approached':
  mobility==='Burrowing'?'Retreats underground':group==='Schools or pods'?'Moves with the group':'Wary of sudden movement';
 return [id,{...site,diet,dietName:DIETS[diet].name,activity,mobility,group,breeding,rarity,response,
  land:!WATER_ONLY.has(id),freshwater,ocean}];
}));
export const faunaProfile=id=>FAUNA.get(id);

export function isFaunaActive(profile,hour){
 if(profile.activity==='Night')return hour<6||hour>=19;
 if(profile.activity==='Dawn and dusk')return hour>=5&&hour<8||hour>=17&&hour<20;
 return hour>=6&&hour<19;
}
export function activityWeight(profile,hour){
 const active=isFaunaActive(profile,hour);
 if(profile.activity==='Night')return active?1.8:.5;
 if(profile.activity==='Dawn and dusk')return active?1.45:.83;
 return active?1.1:.85;
}
export function climateSuitability(profile,climate){
 if(!climate)return 1;
 const outside=(value,[low,high])=>Math.max(0,low-value,value-high);
 return Math.max(.55,1-outside(climate.temperature,profile.temp)*.022-outside(climate.altitude,profile.range)*.00024);
}

// The prey pool is estimated from producers and invertebrate feeders after
// capture pressure. Predators read that pool once, avoiding circular counts.
export function foodWeb(parcel,census,season,event){
 const forage=Math.min(2,parcel.food/Math.max(1,parcel.area*1.5));
 const cover=Math.min(2,parcel.shelter/Math.max(1,parcel.area*1.5));
 const prey=census.reduce((sum,{id,population})=>{
  const diet=FAUNA.get(id).diet;
  return sum+(['browse','nectar','insect','filter','aquatic'].includes(diet)?population:0);
 },0);
 const hunters=census.filter(({id})=>FAUNA.get(id).diet==='hunt').length;
 const flowers=season==='spring'?1.3:season==='winter'?.65:1;
 const bloomDensity=Math.min(.45,(parcel.flowering||0)/Math.max(4,parcel.area)*2);
 const disturbance=event?.habitats.includes(parcel.biome)?event.id:'';
 return {forage,cover,prey,hunters,flowers:flowers*(1+bloomDensity)*(disturbance==='bloom'?1.45:disturbance==='wildfire'?.7:1),
  aquatic:parcel.medium!=='land',water:disturbance==='flood'?1.35:1,capacity:parcel.capacity};
}
export function trophicWeight(profile,web){
 if(!web)return 1;
 const {forage,cover,prey,hunters,flowers,aquatic,water,capacity}=web;
 const pressure=Math.min(.24,hunters/(prey+4)*.16)/Math.max(.8,cover);
 const support={
  browse:.55+forage*.45-pressure,nectar:.5+flowers*forage*.45-pressure,
  insect:.72+cover*.28-pressure*.75,hunt:.62+Math.min(1.1,prey/Math.max(2,capacity))*.6,
  filter:(aquatic?.74:.54)+.24*water+forage*.12-pressure,
  aquatic:(aquatic?.62:.46)+.28*forage+.15*water-pressure*.6,
  detritus:.8+cover*.22,mineral:1,mixed:.7+forage*.28+Math.min(.14,prey*.015)-pressure*.4
 };
 return Math.min(1.55,Math.max(.45,support[profile.diet]));
}
