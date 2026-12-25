import {BIOMES,REGIONAL_BIOMES,ecologicalAge,localBiome,localBiomeId} from './ecology.js';
import data from './tile-data.js';
import {featureAllowed,propPlacementAllowed} from './generation-rules.js';

const {treeFamilies,plantFamilies,propVariants}=data.environment;
export function environmentHash(seed,x,y,salt=0){
 let value=(seed^Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^salt)>>>0;
 value=Math.imul(value^(value>>>13),1274126177)>>>0;
 return (value^(value>>>16))>>>0;
}
function choose(values,hash){return values?.[hash%values.length];}
function vegetationSeason(map,x,y){
 const ground=map.grid?.[Math.floor(y)*map.width+Math.floor(x)];
 if(ground==='mud')return 'wet';
 if(ground==='sand'||ground==='rock')return 'dry';
 const season=map.ecology?.calendar.season||climate(map);
 const biome=map.ecology?.biomes?localBiome(map,x,y):null;
 if(!biome||biome.temperature<8)return season;
 const regional=BIOMES[REGIONAL_BIOMES[map.region]];
 if(Math.max(biome.temperature,regional?.temperature||0)<20)return season;
 if(season==='winter')return 'spring';
 if(season==='autumn'&&Math.max(biome.moisture,regional?.moisture||0)>=48)return 'summer';
 return season;
}
export function climate(map){
 if(map.zoneClimate)return map.zoneClimate;
 if(map.id==='frost')return 'winter';
 if(map.id==='volcano'||map.id==='crag'||map.weather==='sandstorm')return 'dry';
 if(map.id==='marsh')return 'wet';
 if(map.id==='ruins')return 'autumn';
 if(map.id==='coast')return 'spring';
 return 'summer';
}
export function visualSurface(map,x,y,kind){
 // Tiny isolated test maps and legacy layouts use the basic material names.
 if(!map.id||map.gallery)return kind;
 const passageTrail=map.passageTrail?.[
  Math.max(0,Math.min(y,map.height-1))*map.width+Math.max(0,Math.min(x,map.width-1))
 ];
 if(kind==='path'&&passageTrail)return passageTrail;
 const seed=map.seed||1;
 // Interpolate seeded surface patches so their borders follow organic curves.
 const gx=Math.floor(x/5),gy=Math.floor(y/5);
 const fx=x/5-gx,fy=y/5-gy,tx=fx*fx*(3-2*fx),ty=fy*fy*(3-2*fy);
 const sample=(a,b)=>environmentHash(seed,a,b,715)%8;
 const north=sample(gx,gy)*(1-tx)+sample(gx+1,gy)*tx;
 const south=sample(gx,gy+1)*(1-tx)+sample(gx+1,gy+1)*tx;
 const patch=Math.floor(north*(1-ty)+south*ty);
 if(kind==='rock'&&passageTrail==='volcanic-ash')return patch<4?'volcanic-basalt':'slate';
 if(map.passageTheme){
  const index=Math.max(0,Math.min(y,map.height-1))*map.width+Math.max(0,Math.min(x,map.width-1));
  if(kind==='forest'&&map.passageGround?.[index]==='mud')return 'woodland-humus';
  if(kind==='mud')return 'wet-peat';
 }
 if(kind==='tilefloor'&&map.townCells?.[y*map.width+x])return seed%3===0?'marble':'tilefloor';
 if(map.interior){
  if(kind==='woodfloor')return 'floorboards';
  if(kind==='tilefloor')return map.id.includes('tower')?'mosaic':'marble';
  if(kind==='carpet')return 'rugpattern';
  return kind;
 }
 if(map.geography&&!map.authoredDistrict){
  const index=y*map.width+x,bank=map.hydrology?.bank[index],event=map.disturbance?.marks[index];
  const region=map.region,season=map.ecology?.calendar.season;
  const relief=map.geography.at(x,y);
  if(kind==='sand'&&bank===3)return relief.slope>=7?'wave-polished-sand':'washed-sand';
  if(kind==='rock'&&bank===3)return 'tidal-rock';
  if(kind==='rock'&&bank===1)return 'river-gravel';
  if(kind==='mud'&&bank===4)return 'reed-bank';
  if(kind==='mud'&&bank===1)return 'river-silt';
  if(kind==='ice'&&event===3)return 'lake-edge-ice';
  if(kind==='mud'&&(region===7||relief.moisture>=80))return 'wet-peat';
  if(kind==='forest'&&season==='autumn'&&patch<5)return 'autumn-leafbed';
  if(kind==='forest'&&relief.moisture>=69&&patch<5)return 'woodland-humus';
  if(kind==='snow'&&relief.slope<9&&patch<5)return 'packed-snow';
  if(kind==='rock'&&region===4&&patch<5)return 'volcanic-basalt';
  if(kind==='sand'&&region===4&&patch<4)return 'volcanic-ash';
  if(kind==='rock'&&region===2&&patch<4)return 'quarry-floor';
  if(kind==='rock'&&relief.slope>=12)return 'weathered-ridge';
  if(kind==='sand'&&bank===2&&patch<5)return 'damp-dune';
  const roadside=!map.townCells?.[index]&&[x>0?index-1:-1,x+1<map.width?index+1:-1,index-map.width,index+map.width].some(i=>map.roadCells?.[i]);
  if(roadside&&patch<5){
   if(kind==='grass')return 'short-pasture';
   if(kind==='forest')return 'woodland-humus';
   if(kind==='sand'&&region===3)return 'dunes';
  }
  if(kind==='path'&&!map.townCells?.[index]){
   if((region===5||region===8)&&patch<4)return 'packed-snow';
   if(region===4&&patch<4)return 'volcanic-ash';
   if(region===3&&patch<4)return 'dunes';
   if(region===2&&patch<4)return 'gravel';
  }
  if(kind==='grass'&&region===0&&season==='spring'&&patch<4)return 'wildflower-meadow';
  if(kind==='grass'&&relief.moisture<49&&patch<5)return 'short-pasture';
 }
 const choices={
  grass:climate(map)==='wet'?['grass','wetgrass','meadow']:['dry','burned'].includes(climate(map))?['grass','drygrassfloor','meadow']:['grass','grass','meadow'],
  forest:map.id==='marsh'?['forest','mossfloor','underbrush']:['forest','underbrush','leaflitter'],
  path:map.id==='crag'?['path','gravel','dusttrail']:['path','path','dusttrail'],
  sand:map.id==='crag'?['sand','redclay','dunes']:['sand','sand','dunes'],
  rock:map.id==='volcano'?['rock','shale','slate']:['rock','rock','slate'],
  mud:map.weather==='rain'?['mud','wetmud','wetmud']:['mud','wetmud','saltflat'],
  snow:['snow','snowcrust','frostgrass'],ice:['ice','ice','icecrack'],
  ruins:['ruins','oldpavers','ruinsmoss'],tilefloor:['tilefloor','tilefloor','marble'],
 }[kind];
 return choices&&patch<3?choices[patch]:kind;
}
export function plantAsset(map,feature,base){
 const family=plantFamilies[base];if(!family)return base;
 const calendar=map.ecology?.calendar;
 const skin=family[vegetationSeason(map,feature.x,feature.y)]||family.summer;
 if(Number.isInteger(feature.stage)&&skin[feature.stage])return skin[feature.stage];
 const x=Math.floor(feature.x),y=Math.floor(feature.y);
 if(calendar&&skin.length===3){
  const age=ecologicalAge(map.seed||1,x,y,calendar.day);
  return skin[age==='sprout'?0:age==='young'?1:2];
 }
 return choose(skin,environmentHash(map.seed||1,x,y,feature.variant||0))||base;
}
// The canopy palette follows the regional landscape. Small ecological pockets
// retain their fauna and hydrology without introducing unrelated tree shapes.
const arenaTreeBiome={meadow:'meadow',marsh:'wetland',coast:'coast',crag:'steppe',volcano:'volcanic',frost:'boreal',ruins:'urban',hybrid:'woodland'};
export function treeBiomeId(map,x,y){
 const regional=REGIONAL_BIOMES[map?.region]||arenaTreeBiome[map?.id]||'meadow';
 const local=map?.ecology?.biomes?localBiomeId(map,x,y):undefined;
 if(local==='alpine'&&['boreal','alpine'].includes(regional))return 'alpine';
 if(regional==='meadow'&&['meadow','woodland','riparian','wetland','urban'].includes(local))return local;
 return regional;
}
function treeFinish(map,tree,base){
 const biome=treeBiomeId(map,tree.x,tree.y);
 if(biome==='volcanic'||base==='dead-oak')return 'burned';
 if(biome==='steppe'||biome==='coast')return 'dry';
 if(biome==='wetland'||biome==='rainforest'||biome==='riparian')return 'wet';
 if(biome==='alpine'||base==='snow-pine'||base==='snowtree')return 'winter';
 if(biome==='boreal')return vegetationSeason(map,tree.x,tree.y)==='winter'?'winter':'summer';
 return vegetationSeason(map,tree.x,tree.y);
}
export function treeAsset(map,tree,base,stage='mature'){
 const family=treeFamilies[base];if(!family)return base;
 const variants=family[treeFinish(map,tree,base)]||family.summer;
 return variants.find(asset=>asset.endsWith('-'+stage))||variants.at(-1)||base;
}
export function forestArchetype(name=''){
 if(/snow.*pine|snowtree|ice-pine/.test(name))return 'snowtree';
 for(const type of ['palm','willow','blossom','maple','pine','acacia'])if(name.includes(type))return type;
 return 'oak';
}
export function forestStageAsset(map,tree,stage){
 const species=treeSpecies(map,tree),type=forestArchetype(species);
 if(species==='dead-oak')return treeAsset(map,tree,species,stage==='mature'||stage==='old'?'mature':'young');
 const season=treeFinish(map,tree,species);
 const id='forest-'+type+'-'+season+'-'+stage;
 return data.objects[id]?id:null;
}

export function propAsset(map,base,x,y,state='active'){
 if(['stump','fresh-stump','fallen-log'].includes(base)&&!map.gallery){
  const family=forestArchetype(treeSpecies(map,{x,y}));
  const id='forest-'+family+'-'+(base==='fallen-log'?'log':'stump');
  if(data.objects[id])return id;
 }
 const variants=propVariants[base];if(!variants)return base;
 const original=variants[0];
 if(state==='off')return original;
 const zone=climate(map);
 if(base==='windmill'||base==='watermill'){
  const finish=zone==='wet'?'wet':zone==='dry'?'dry':zone==='winter'?'slate':'original';
  return variants.find(asset=>asset.endsWith('-'+finish))||original;
 }
 const preferred=zone==='wet'?'wet':zone==='dry'?'dry':zone==='winter'?'whitewash':null;
 if(preferred){const match=variants.find(v=>v.endsWith('-'+preferred));if(match)return match;}
 if(workLabels.has(base))return zone==='autumn'?variants.find(v=>v.endsWith('-moss'))||original:original;
 return choose(variants,environmentHash(map.seed||1,Math.floor(x),Math.floor(y),77))||original;
}
const vegetation={
 meadow:['round-shrub','hedge','sunflower','redflower','crop','tiny-bloom','green-sprout','wildgrass'],
 marsh:['bamboo','reedclump','fernbush','leafshrub','moss-bush','longgrass'],
 coast:['sawgrass','grass-tuft','seedling','gold-leaves'],
 crag:['drygrass','seedling','round-shrub','brown-leaves'],
 frost:['snow-grass','white-bloom','longgrass','whitedaisy'],
 volcano:['brown-leaves','reedclump','seedling','wildgrass'],
 ruins:['moss-sprout','moss-bush','leafshrub','fern','tiny-bloom'],
 hybrid:['round-shrub','sunflower','whitedaisy','green-sprout','fernbush','wildgrass'],
};
export function naturalAsset(map,feature){
 if(!featureAllowed(map,feature))return false;
 const choices=localBiome(map,feature.x,feature.y)?.plants||vegetation[map.id]||vegetation.meadow;
 const salt=environmentHash(map.seed||1,feature.habitat?Math.floor(feature.x/5):Math.floor(feature.x),feature.habitat?Math.floor(feature.y/5):Math.floor(feature.y),17);
 if(['flowers','tuft','tallgrass'].includes(feature.kind)){
  const ground=map.grid?.[Math.floor(feature.y)*map.width+Math.floor(feature.x)];
  const allowed=['grass','forest','mud','sand','snow','rock','ruins'];
  if(ground&&!allowed.includes(ground))return false;
  let variants=choices;
  if(feature.kind==='tallgrass'){
   if(feature.habitat){
    const x=Math.floor(feature.x),y=Math.floor(feature.y),index=y*map.width+x;
    const border=[index-1,index+1,index-map.width,index+map.width].some(i=>!map.habitatCells?.[i]);
    const base=ground==='snow'?'snow-grass':ground==='sand'||ground==='rock'?'sawgrass':ground==='mud'?'wildgrass':border&&environmentHash(map.seed,x,y,22)%9===0?'round-shrub':'longgrass';
    const family=plantFamilies[base],skins=family?.[vegetationSeason(map,x,y)]||family?.summer;
    return skins?.at(-1)||base;
   }
   variants=ground==='snow'?['snow-grass']:ground==='sand'||ground==='rock'?['grass-tuft','sawgrass']:['longgrass','wildgrass'];
  }
  else if(feature.kind==='tuft')variants=ground==='snow'?['snow-grass']:ground==='sand'||ground==='rock'?['grass-tuft','sawgrass']:ground==='mud'?['reedclump','wildgrass']:['grass-tuft','wildgrass','green-sprout'];
  else if(ground==='snow')variants=['white-bloom','whitedaisy'];
  else if(ground==='sand'||ground==='rock')variants=['seedling','grass-tuft'];
  else if((ground==='grass'||ground==='forest')&&!map.ecology)variants=['tiny-bloom','redflower','whitedaisy','sunflower'];
  return plantAsset(map,feature.habitat?{...feature,x:Math.floor(feature.x/5)*5,y:Math.floor(feature.y/5)*5}:feature,choose(variants,salt));
 }
 if(feature.kind==='stone'){
  const stones=map.id==='coast'?['sand-boulder','stone-stack','amber-crystal']:map.id==='frost'?['ice-rock','large-boulder','jade-crystal']:map.id==='volcano'?['copper-deposit','ore-stone','rose-crystal']:['large-boulder','stone-stack','rubble','ore-stone'];
  return propAsset(map,choose(stones,salt),feature.x,feature.y);
 }
 return null;
}
export function treeSpecies(map,tree){
 const id=treeBiomeId(map,tree.x,tree.y),families=BIOMES[id].trees;
 // Repeated crowns form coherent groves, with a minority of related species
 // and deterministic variation by patch rather than every individual cell.
 const patch=environmentHash(map.seed||1,Math.floor(tree.x/7),Math.floor(tree.y/7),311);
 const detail=environmentHash(map.seed||1,Math.floor(tree.x),Math.floor(tree.y),3);
 if(families.length<=1)return families[0]||'oak';
 return patch%5<3?families[0]:families[1+detail%(families.length-1)];
}

// District-specific scenery makes the new catalog visible in normal play. These
// are compact props placed away from doors, roads, large resources and NPCs.
const stationProps=['flag','signpost','market-basket','flower-pot','barrel','mailbox','bench','closed-chest'];
const fieldProps={meadow:['stump','fresh-stump','fallen-log','flower-pot','rose-crystal','windmill'],marsh:['mossy-pot','fallen-log','jade-crystal','watermill','waterfall'],coast:['covered-cart','well','sand-boulder','flag'],crag:['mine-mouth','ore-stone','gold-deposit','stone-stack','quicksand'],volcano:['copper-pipe','pipe-joint','copper-deposit','conveyor'],frost:['ice-rock','stone-stack','flag','small-statue'],ruins:['broken-pillar','stone-statue','rubble','broken-cache'],hybrid:['stump','rose-crystal','jade-crystal','small-statue']};
const workProps={
 meadow:['grain-sacks','harvest-rack','seed-sorter'],
 marsh:['reed-bundles','water-sampler','survey-float'],
 crag:['ore-hopper','sample-shelf','assay-sifter'],
 coast:['net-rack','mooring-post','tide-buoy'],
 volcano:['pressure-manifold','heat-shield','steam-vent'],
 frost:['sled-cache','trail-ice-axe','wind-gauge'],
 ruins:['restoration-crate','fragment-table','survey-beacon'],
 hybrid:['sample-cases','field-ladder','portable-lantern']
};
const workNotes={
 'grain-sacks':'Milled grain is packed into sacks for the next delivery.',
 'harvest-rack':'Cut plants dry in the open air before processing.',
 'seed-sorter':'The drum separates seed from loose chaff.',
 'reed-bundles':'Dried reeds are tied for repairs along the bank.',
 'water-sampler':'The marked tube collects a sample below the surface.',
 'survey-float':'The float marks the position of a wetland survey.',
 'ore-hopper':'Crushed stone is held here before sorting.',
 'sample-shelf':'Each shelf holds rock samples from a different seam.',
 'assay-sifter':'The shifting tray separates sand from ore.',
 'net-rack':'Fishing nets dry here between trips.',
 'mooring-post':'Boats are tied here while their cargo is unloaded.',
 'tide-buoy':'The buoy rises with the current near the shore.',
 'pressure-manifold':'The pipes route hot water around the work area.',
 'heat-shield':'The angled panel shields equipment from heat.',
 'steam-vent':'A short plume escapes between pressure cycles.',
 'sled-cache':'The sled holds supplies for exposed mountain routes.',
 'trail-ice-axe':'The guide uses this tool to check the ice.',
 'wind-gauge':'The rotating cups show the strength of the wind.',
 'restoration-crate':'Padded crates protect fragments found nearby.',
 'fragment-table':'The table holds sorted pieces awaiting restoration.',
 'survey-beacon':'The light marks the edge of the survey plot.',
 'sample-cases':'The field kits hold specimens for later cataloguing.',
 'field-ladder':'The ladder lets surveyors reach raised observation points.',
 'portable-lantern':'The lantern keeps the work area visible after sunset.',
};
const workLabels=new Map(Object.entries(workNotes).map(([id,note])=>[
 id,[id.replace(/-/g,' ').replace(/^./,letter=>letter.toUpperCase()),note]
]));
export function ambientProp(map,x,y,hash){
 const choices=(fieldProps[map.id]||fieldProps.meadow).filter(base=>!environmentInteraction(base));
 const base=choose(choices,hash);
 if(!base||!propPlacementAllowed(map,base,x,y))return null;
 const asset=propAsset(map,base,x,y);
 return data.objects[asset]?{kind:'environment',base,asset,x,y,variant:hash%8}:null;
}
export function decorateEnvironment(map,sector,objects){
 if(map.authoredProps)return map.authoredProps.filter(f=>!map.fieldBarrier?.[Math.floor(f.y)*map.width+Math.floor(f.x)]);
 const choices=sector===0?stationProps:(fieldProps[map.id]||fieldProps.meadow);
 const occupied=[...objects,...map.features.filter(f=>['tree','stone','fence'].includes(f.kind))];
 const placements=[];
 const safe=(x,y)=>{const i=y*map.width+x;return !map.blocked?.[i]&&!map.fieldBarrier?.[i]&&!map.habitatCells?.[i]&&!map.roadCells?.[i]&&!["water","deep","lava","wall","bridge"].includes(map.grid[i])&&!occupied.some(o=>Math.hypot(o.x-x,o.y-y)<1.5);};
 const add=(base,x,y,hash)=>{const asset=propAsset(map,base,x,y);if(!data.objects[asset]||!propPlacementAllowed(map,base,x+.5,y+.6))return;const prop={kind:"environment",base,asset,x:x+.5,y:y+.6,variant:hash%8};placements.push(prop);occupied.push(prop);};
 const landmark=sector===0?"flag":map.id==="volcano"?"conveyor":map.id==="marsh"?"watermill":map.id==="meadow"?"windmill":"signpost";
 const machinery=sector===2?{marsh:'bank-pump',coast:'bank-pump',crag:'ore-winch',volcano:'ore-winch'}[map.id]:null;
 const candidates=[];
 for(let y=3;y<map.height-3;y++)for(let x=3;x<map.width-3;x++){
  const i=y*map.width+x;if(!safe(x,y)||sector===0&&!map.townCells?.[i])continue;
  if([i-1,i+1,i-map.width,i+map.width].some(j=>map.roadCells?.[j]))candidates.push([x,y]);
 }
 const eligible=candidates.filter(([x,y])=>propPlacementAllowed(map,landmark,x+.5,y+.6));
 const site=choose(eligible.length?eligible:candidates,environmentHash(map.seed||1,sector,0,919));
 if(site)add(eligible.length?landmark:'signpost',...site,0);
 if(machinery){
  const positions=candidates.filter(([x,y])=>safe(x,y)&&propPlacementAllowed(map,machinery,x+.5,y+.6));
  const machineSite=choose(positions,environmentHash(map.seed||1,sector,0,920));
  if(machineSite)add(machinery,...machineSite,0);
 }
 for(let y=3;y<map.height-3;y++)for(let x=3;x<map.width-3;x++){
  const index=y*map.width+x,hash=environmentHash(map.seed||1,x,y,633);
  if(hash%29!==0||map.habitatCells?.[index]||map.blocked?.[index]||map.fieldBarrier?.[index]||['water','deep','lava','wall','bridge'].includes(map.grid[index]))continue;
  if(sector===0&&!map.townCells?.[index])continue;
  if(map.roadCells?.[index]||occupied.some(o=>Math.hypot(o.x-x,o.y-y)<1.5))continue;
  add(choose(choices,hash>>>4),x,y,hash);
 }
 const jobSite=workProps[map.id]||workProps.hybrid;
 for(const [index,base] of jobSite.entries()){
  const available=candidates.filter(([x,y])=>safe(x,y)&&propPlacementAllowed(map,base,x+.5,y+.6));
  const point=choose(available,environmentHash(map.seed||1,sector,index,923));
  if(point)add(base,...point,index);
 }
 return placements;
}

// Each district has two optional destinations with their own furniture and facade.
const roomEntries=[
 ['residence','Garden residence','cottage-stone','woodfloor','bed-green','vase','chair'],
 ['inn','Meadow inn','inn','woodfloor','bed-double','small-table','stove'],
 ['herbalist','Herbalist','moss-cottage','woodfloor','laboratory-vessel','vase','cupboard'],
 ['greenhouse','Greenhouse','round-cabin','tilefloor','flower-pot','watering-can','work-table'],
 ['dockhouse','Harbour house','cottage-clay','woodfloor','storage-chest','barrel','chair'],
 ['market','Coastal market','warehouse','tilefloor','counter-long','weighing-scale','market-basket'],
 ['forge','Forge','adobe-house','tilefloor','stove','work-table','storage-panel'],
 ['workshop','Workshop','carpentry-shop','woodfloor','work-table','drawer-short','instrument'],
 ['power','Power station','sand-tower','tilefloor','terminal-red','glowing-terminal','storage-panel'],
 ['storage','Equipment depot','adobe-fort','tilefloor','storage-chest','crate','supply-sack'],
 ['lodge','Snow lodge','ice-lodge','woodfloor','bed-red','stove','chair'],
 ['shelter','Winter shelter','igloo','tilefloor','bed-blue','small-lamp','cupboard'],
 ['archive','Ruins archive','moss-warehouse','tilefloor','bookshelf','book','painting'],
 ['museum','Relic museum','ruin-shrine','tilefloor','stone-statue','vase','broken-cache'],
 ['observatory','Observatory','moss-tower','tilefloor','terminal-blue','instrument','glowing-terminal'],
 ['shrine','Field shrine','ruin-gate','tilefloor','floor-cushion','small-statue','small-lamp'],
 ['library','Library','sand-lodge','woodfloor','bookshelf','book','wall-clock'],
 ['guild','Expedition guild','adobe-inn','woodfloor','counter-long','instrument','storage-chest'],
];
export const ENV_ROOMS=Object.fromEntries(roomEntries.map(([id,name,facade,floor,a,b,d])=>[id,{
 name,facade,floor,assistant:[14,7],areas:[[2,3,4,6,'woodfloor'],[12,3,4,6,'tilefloor'],[7,7,4,4,'carpet']],partitions:[],
 props:[['shelf',2,2,'bookshelf'],['shelf',15,2,'cabinet'],['desk',5,2,'work-table'],['counter',9,2,'counter-long'],
 ['decor',3,5,a],['decor',5,8,b],['decor',13,5,d],['decor',15,9,a],['decor',3,10,d],['decor',12,10,b],['planter',16,11,'flower-pot']]
}]));
export function districtRooms(region){return roomEntries.slice(region*2,region*2+2).map(([id])=>id);}
export function interiorAsset(map,kind,x,y,base){
 const variants={bed:['bed-green','bed-red','bed-blue','bed-stone'],shelf:['bookshelf','empty-shelf','cabinet'],console:['terminal-red','terminal-blue','glowing-terminal'],counter:['counter-long'],desk:['work-table','dark-table'],crate:['storage-chest','closed-chest'],planter:['flower-pot']};
 const clinic=map.id==='interior-clinic',lab=map.id==='interior-lab';
 const preferred=clinic?{bed:'bed-blue',shelf:'cabinet',console:'terminal-blue',counter:'counter-long',desk:'work-table'}:lab?{console:'glowing-terminal',shelf:'bookshelf',desk:'work-table'}:{};
 const family=base||preferred[kind]||choose(variants[kind],environmentHash(map.seed,x,y,83))||kind;
 const skins=propVariants[family];
 if(!skins)return family;
 const finish=clinic&&['shelf','counter','desk'].includes(kind)?'whitewash':clinic||lab?'original':environmentHash(map.seed,x,y,117)%3===0?'oak':'original';
 return skins.find(id=>id.endsWith('-'+finish))||skins[0];
}

const interactiveProps={flag:['Signal flag','The flag marks a safe expedition route.'],signpost:['Trail sign','Follow the marked road to reach the next district.'],well:['Water well','Fresh water is available here.'],watermill:['Watermill','The wheel drives the local machinery.'],conveyor:['Conveyor','The belt carries equipment between the stations.'],windmill:['Windmill','The blades power the surrounding buildings.'],'bank-pump':['Bank pump','The pump draws water from the bank.'],'ore-winch':['Ore winch','The winch lifts loads from the quarry.']};
export function environmentInteraction(base){return interactiveProps[base]||workLabels.get(base);}

const poweredProps=new Set(['watermill','windmill','conveyor','bank-pump','ore-winch']);
export function poweredEnvironmentProp(base){return poweredProps.has(base);}

const disturbanceMotes=[null,['river-ripple','mud-splash'],['heat-shimmer','sand-drift'],
 ['ice-glint','frost-mist'],['ash-drift','smoke-curl'],['shore-foam'],['pollen']];
export function eventMote(map,index,variant){
 const mark=map.disturbance?.marks[index];
 const effects=disturbanceMotes[mark];
 if(effects)return choose(effects,variant);
 const event=map.ecology?.event?.id,ground=map.grid[index];
 if(map.roadCells?.[index]||map.townCells?.[index])return null;
 if(event==='bloom'&&(ground==='grass'||ground==='forest'))return 'pollen';
 if(event==='migration'&&map.hydrology?.bank[index]===3)return 'shore-foam';
 return null;
}
