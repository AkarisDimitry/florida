import {originalTechniquesFor} from './original-techniques.js';
import {streamFieldEntities,residentObjects,entitiesNear} from './entity-fragments.js';
import {createGeography,sculptRegionalGround,carveRegionalRiver} from './geography.js';
import {createDecoration} from './decoration.js';
import {planNpcRoutine,planIndoorRoutine,advanceNpcRoutines as moveNpcRoutines,preserveNpcRoutines} from './npc-routines.js';
export {preserveNpcRoutines};
export function advanceNpcRoutines(map,playtime,player){return moveNpcRoutines(map,playtime,player,fieldPassable);}
import {buildCanopyCover,mapEcology,habitatParcels,habitatParcelAt,fieldCalendar,REGIONAL_ROLES,restorationSites,canRestore,restoreHabitat,localBiome,recordWildCapture,regionalWeather,fieldShift,localClimate,ecologicalEvent,reshapeEventTerrain,fieldObservation,recordObservation} from './ecology.js';
export {fieldCalendar,canRestore,restoreHabitat,restorationSites,localBiome,recordWildCapture,regionalWeather,fieldShift,localClimate,ecologicalEvent,fieldObservation,recordObservation};
import {buildHydrology,shapeShoreline,shoreAt,isWater,WATER_KIND,WATER_NAMES,tideLevel,shoreDescription} from './hydrology.js';
export {shoreAt,shoreDescription,tideLevel};
import {SITES,siteKey,siteProgress,createSiteMap,siteSpawn} from './sites.js';
export {SITES,siteProgress};
import {encounterTable,rollEncounter,advanceEncounter,localEncounterConditions,FIELD_ITEMS} from './encounters.js';
export {encounterTable,FIELD_ITEMS};
export {localResidents,migrationSurvey,recordMigrationSurvey} from './encounters.js';
import {ENV_ROOMS,interiorAsset,decorateEnvironment,environmentInteraction,poweredEnvironmentProp,plantAsset,propAsset,forestStageAsset,environmentHash} from './environment.js';
import {SPECIES,MOVES,ITEMS,STAT_NAMES,makeIndividual,calculateStats,xpFor,random,clamp,defaultMoves} from './rules.js';
import {makeArena,ARENAS,HEIGHT,WIDTH,passable,cellAt} from './arena.js';
import {HELD_ITEMS,NATURES} from './loadout.js';
import {createBattle,battleTeam} from './battle.js';
import {captureChance} from './capture.js';
import {STATION_TRIALS,CHAPTER_ENDS,CHAPTER_BRIEFINGS,FIELD_REPORTS,HABITAT_SPECIES,POSTGAME_GOALS,DISTRICT_DISCS} from './story.js';
import {prepareOverworldTerrain,designDistrict,designGateApproach,shapeLandscapeMasses,designSurveySite,SURVEY_MODES,placeFieldObjects,designHabitats,blockLargeResourceFootprints,arrivalClear,LARGE_RESOURCE_MATERIALS} from './world-layout.js';
import {connectBiomeBorders,enforceTerrainNeighbors,featureAllowed} from './generation-rules.js';
import {lazyLayout} from './tile-layout.js';
export const REGIONS=[
 {id:0,name:'Harbor Reach',arena:'meadow',level:8,types:[1,7,12,3],boss:[16,19,25],chapter:'First expedition',intro:'The observatory has detected unstable elemental currents. Meet the field captain, recover the first beacon and train a companion.'},
 {id:1,name:'Greenveil',arena:'marsh',level:14,types:[12,7,4],boss:[43,46,69],chapter:'The living forest',intro:'The forest is spreading across the road. Reconnect the survey stations and investigate the growth.'},
 {id:2,name:'Ironstone Ridge',arena:'crag',level:19,types:[5,6,9],boss:[74,95,111],chapter:'Deep currents',intro:'Unusual tremors have opened tunnels in the ridge. Recover samples before taking on the keeper.'},
 {id:3,name:'Azure Strait',arena:'coast',level:24,types:[11,3,15],boss:[54,61,120],chapter:'Tidal locks',intro:'A surge has flooded the coastal trading lanes. Find three tide regulators and challenge the harbor keeper.'},
 {id:4,name:'Cinder Uplands',arena:'volcano',level:30,types:[10,6,5],boss:[37,77,58],chapter:'Cinder watch',intro:'Geothermal pressure is rising. Restore the cooling stations and stop the heat from spreading.'},
 {id:5,name:'Glacier Crossing',arena:'frost',level:35,types:[15,11,3],boss:[86,91,124],chapter:'The frozen relay',intro:'A storm has cut the mountain relay. The keeper trains in the icy ruins.'},
 {id:6,name:'Circuit Vale',arena:'ruins',level:41,types:[13,9,14],boss:[26,82,101],chapter:'Lost transmissions',intro:'The ancient circuit has awakened. Decode its signal and hold the relay against challengers.'},
 {id:7,name:'Twilight Basin',arena:'hybrid',level:47,types:[8,14,16,18],boss:[94,65,149],chapter:'The quiet frontier',intro:'Strange energy has altered the edges of the basin. Bring the beacons together.'},
 {id:8,name:'Summit League',arena:'hybrid',level:55,types:[1,2,16,14],boss:[59,130,149,143,65,150],chapter:'The league trials',intro:'The eight keepers have opened the final challenge. Assemble a team and compete for the expedition championship.'}
];
import {DISTRICTS,WORLD_REGIONS,EXPANSION,districtLinks} from './world-structure.js';
export {DISTRICTS,WORLD_REGIONS,EXPANSION};
const SPECIES_HABITATS=new Map(HABITAT_SPECIES.flatMap((district,region)=>district.flatMap((species,sector)=>species.map(id=>[id,{region,sector,name:DISTRICTS[region][sector],regionName:REGIONS[region].name}]))));
export function speciesHabitat(id){return SPECIES_HABITATS.get(Number(id))||null;}
const STORIES=[
 ['Mara, the survey captain, needs help establishing a safe route.','The failed survey equipment is scattered along the coast. Its strange readings point toward Greenveil.','Recover the command beacon and qualify for a field license.'],
 ['Tess is cultivating plants to restore the trail after a growth surge.','Aggressive vines have overrun the old survey route. Gather fiber and learn how fire clears vegetation.','The keeper has found a pulse beneath the roots, coming from Ironstone.'],
 ['Rex is studying cracks in the mountainside. The tremors have stranded prospectors.','Follow the survey markers through the canyon. Ore can be used to manufacture capture balls.','The quarry relay points to a disturbance under the coastline.'],
 ['Jun’s fishing village is cut off by an unusual tide.','Cross the flooded flats and use a water companion to reach the far side safely.','The tide regulator reveals a heat signature from Cinder Uplands.'],
 ['Lina is coordinating supplies for the overheated outpost.','Follow the cooling pipes through the volcanic terrain. Camp before the final climb.','The keeper has traced the disturbance to a failed weather relay high in the mountains.'],
 ['Iris wants to restart the weather relay and reopen the trade road.','The ice changes movement; prepare companions with suitable abilities.','The relay logs reveal ancient circuitry in the valley below.'],
 ['Niko is decoding the electrical pulses that disrupted the relay network.','Find the damaged conduits. Electricity interacts with water, ice and metal.','The activated core indicates a resonance in Twilight Basin.'],
 ['Sam is studying the resonance before it spreads to populated areas.','Recover the isolated measurements and prepare a balanced team.','The final data reveals a natural elemental cycle amplified by old survey equipment.'],
 ['Mara is gathering the regional keepers for a coordinated expedition.','Bring your team to the summit and prove that you understand the elements.','Win the championship and help establish a stable network of new field stations.']
];
const NPC_NAMES=['Mara','Jun','Tess','Iris','Sam','Lina','Rex','Niko'];
export const MATERIALS=['wood','stone','fiber','ore','food','water'];
export const RECIPES=[{id:'camp',name:'Camp',cost:{wood:5,stone:3},uses:'Rest and restore the team'},{id:'workbench',name:'Workbench',cost:{wood:4,ore:2},uses:'Craft field items'},{id:'shelter',name:'Shelter',cost:{wood:6,fiber:4},uses:'Reduce fatigue and weather exposure'},{id:'collector',name:'Water collector',cost:{stone:4,fiber:3},uses:'Produces water at camp'},{id:'potion',name:'Potion',cost:{fiber:2,water:1},item:17},{id:'poke-ball',name:'Capture ball',cost:{ore:2,fiber:1},item:4},{id:'food',name:'Travel ration',cost:{food:2,water:1},ration:true},{id:'great-ball',name:'Great Ball',cost:{ore:4,fiber:2},item:3,requires:'workbench'},{id:'super-potion',name:'Super Potion',cost:{fiber:4,water:2},item:26,requires:'workbench'}];
export const TRAINING_ITEMS={
 ...Object.fromEntries(STAT_NAMES.slice(0,6).map((label,stat)=>[146+stat,{kind:'berry',stat,cost:400,unlock:2,description:'Reduces '+label+' effort by up to 10 and raises friendship'}])),
 ...Object.fromEntries([1,2,3,4,5,7,8,9,10,11,13,14,15,16,17,19,20,21,22,23,24].map((nature,i)=>[1289+i,{kind:'mint',nature,cost:3500,unlock:5,description:'Applies '+NATURES[nature]+' nature stat modifiers'}])),
 685:{kind:'capsule',cost:7000,unlock:5,description:'Switches between regular abilities'},
 1657:{kind:'patch',cost:12000,unlock:9,description:'Switches between a hidden and a regular ability'},
 836:{kind:'hyper',cost:5000,unlock:7,description:'Hyper trains one IV to an effective 31 from level 50'},
 837:{kind:'gold',cost:15000,unlock:9,description:'Hyper trains all remaining IVs from level 50'}
};
const SHOP_IDS=[...Object.keys(FIELD_ITEMS).map(Number),4,3,2,6,7,8,9,10,11,12,13,14,15,17,26,25,24,23,28,29,18,19,20,21,22,27,38,39,40,41,50,45,46,47,48,49,52,81,82,83,84,85,2160,...Object.keys(TRAINING_ITEMS).map(Number),...HELD_ITEMS];

// Level-up, machine, tutor and inherited moves are distinct learning methods.
const LEARNING_METHODS=new Map();
function earliestLevel(levels){const natural=levels.filter(n=>n>=0);return natural.length?Math.min(...natural):null;}
function speciesLearning(species){
 if(LEARNING_METHODS.has(species.id))return LEARNING_METHODS.get(species.id);
 const current=new Map(species.learn),classic=new Map(species.classicLearn),methods=new Map();
 for(const id of new Set([...current.keys(),...classic.keys()])){
  const levels=[...new Set([...(current.get(id)||[]),...(classic.get(id)||[])])];
  methods.set(id,{level:earliestLevel(levels),classicLevel:earliestLevel(classic.get(id)||[]),machine:levels.includes(-4),tutor:levels.includes(-3),egg:levels.includes(-2),special:levels.some(n=>n<0&&n!==-2&&n!==-3&&n!==-4)});
 }
 for(const move of originalTechniquesFor(species,100))methods.set(move.id,{level:move.level,classicLevel:null,machine:false,tutor:false,egg:false,special:false});
 LEARNING_METHODS.set(species.id,methods);return methods;
}
const MACHINE_MOVES=new Set([...SPECIES.values()].flatMap(s=>[...speciesLearning(s)].filter(([,rule])=>rule.machine).map(([id])=>id)));
export function levelLearnset(species){
 return [...speciesLearning(species)].filter(([,rule])=>rule.level!==null).map(([id,rule])=>({id,level:rule.level})).sort((a,b)=>a.level-b.level||a.id-b.id);
}
function naturalMoveIds(v){return [...speciesLearning(SPECIES.get(v.id))].filter(([,rule])=>rule.level!==null&&rule.level<=v.level).map(([id])=>id);}
function rememberMoves(v){
 v.knownMoves=[...new Set([...(v.knownMoves||[]),...v.moves,...naturalMoveIds(v)])].filter(id=>MOVES.has(id));
 v.movePP??={};
 for(const id of v.knownMoves)if(!Number.isFinite(v.movePP[id]))v.movePP[id]=MOVES.get(id).pp;
 for(const [i,id] of v.moves.entries())if(MOVES.has(id)&&Number.isFinite(v.pp[i]))v.movePP[id]=v.pp[i];
 return v.knownMoves;
}
export function makeCampaignIndividual(id,level=8,seed=1){
 const v=makeIndividual(id,level,seed),natural=naturalMoveIds(v);
 v.moves=[...new Set([...v.moves.filter(id=>natural.includes(id)),...natural])].slice(0,4);
 v.pp=v.moves.map(id=>MOVES.get(id).pp);v.knownMoves=natural;
 rememberMoves(v);return v;
}
function teachingTerms(move){
 const power=move.class===1?0:(move.power||80)*Math.max(1,(move.minHits+move.maxHits)/2);
 const unlock=move.class===1?3:power<=40?1:power<=65?2:power<=90?4:power<=110?6:8;
 const cost=Math.ceil((400+unlock*200+Math.min(power,150)*8)/50)*50;
 return {unlock,cost,materials:{ore:2+Math.floor(unlock/2),fiber:2+Math.ceil(unlock/3)},tutorCost:Math.ceil(cost*.55/50)*50,tutorMaterials:{fiber:1+Math.ceil(unlock/2),food:1+Math.floor(unlock/3)}};
}
const hasMaterials=(c,materials)=>Object.entries(materials).every(([kind,count])=>(c.materials[kind]||0)>=count);
function spendMaterials(c,materials){for(const [kind,count] of Object.entries(materials))c.materials[kind]-=count;}
function techniqueUnlocked(c,unlock){return (c.finished?9:c.medals.length)>=unlock;}
function giveMoveDiscs(c,discs={}){
 c.moveDiscs??={};for(const [id,count] of Object.entries(discs))c.moveDiscs[id]=(c.moveDiscs[id]||0)+count;
}
export function moveDiscOffer(c,id){
 id=Number(id);if(!MACHINE_MOVES.has(id))return null;
 const move=MOVES.get(id),terms=teachingTerms(move),unlocked=techniqueUnlocked(c,terms.unlock);
 return {id,move,...terms,unlocked,discs:c.moveDiscs?.[id]||0,canBuy:unlocked&&c.money>=terms.cost,canCraft:unlocked&&!c.inside&&hasStructure(c,'workbench',true)&&hasMaterials(c,terms.materials)};
}
export function buyMoveDisc(c,id,count=1){
 const offer=moveDiscOffer(c,id);
 if(!offer?.unlocked||!Number.isInteger(count)||count<1||c.money<offer.cost*count)return false;
 c.money-=offer.cost*count;giveMoveDiscs(c,{[offer.id]:count});return true;
}
export function craftMoveDisc(c,id){
 const offer=moveDiscOffer(c,id);if(!offer?.canCraft)return false;
 spendMaterials(c,offer.materials);giveMoveDiscs(c,{[offer.id]:1});recordProgress(c,'crafts');return true;
}
export function moveLibrary(c,uid){
 const v=companionByUid(c,uid);if(!v)return [];
 const knownIds=new Set(rememberMoves(v)),methods=speciesLearning(SPECIES.get(v.id)),rows=[];
 for(const id of new Set([...methods.keys(),...knownIds])){
  const move=MOVES.get(id),rule=methods.get(id)||{level:null,classicLevel:null,machine:false,tutor:false,egg:false,special:false};
  const terms=teachingTerms(move),unlocked=techniqueUnlocked(c,terms.unlock),known=knownIds.has(id),slot=v.moves.indexOf(id),discs=c.moveDiscs?.[id]||0;
  rows.push({id,move,...rule,...terms,unlocked,known,equipped:slot>=0,slot,pp:known?v.movePP[id]:null,discs,
   canBuy:!known&&rule.machine&&unlocked&&c.money>=terms.cost,
   canCraft:!known&&rule.machine&&unlocked&&!c.inside&&hasStructure(c,'workbench',true)&&hasMaterials(c,terms.materials),
   canLearn:!known&&rule.machine&&discs>0,
   canTutor:!known&&rule.tutor&&unlocked&&c.money>=terms.tutorCost&&hasMaterials(c,terms.tutorMaterials)});
 }
 return rows.sort((a,b)=>Number(b.known)-Number(a.known)||Number(b.equipped)-Number(a.equipped)||a.move.name.localeCompare(b.move.name));
}
export function learnMove(c,uid,id,method='disc'){
 const v=companionByUid(c,uid),row=moveLibrary(c,uid).find(entry=>entry.id===Number(id));
 if(!v||!row||row.known)return false;
 if(method==='disc'&&row.canLearn)c.moveDiscs[row.id]--;
 else if(method==='tutor'&&row.canTutor){c.money-=row.tutorCost;spendMaterials(c,row.tutorMaterials);}
 else return false;
 v.knownMoves.push(row.id);v.movePP[row.id]=row.move.pp;return true;
}
export function createCampaign(starter=1,seed=14327){const initial=makeCampaignIndividual(starter,8,seed+1);return {version:1,seed,region:0,sector:0,structures:[],position:{x:6,y:16},team:[initial],storage:[],dex:{[starter]:{seen:true,caught:true,count:1}},money:1200,inventory:{4:12,17:6,18:2,22:2},moveDiscs:{},materials:{wood:0,stone:0,fiber:0,ore:0,food:5,water:5},survival:{hunger:100,thirst:100,energy:100},built:[],collected:{},missions:{},medals:[],chapter:0,finished:false,tower:0,wins:0,losses:0,captures:1,playtime:0,encounterCounter:0,worldTick:0,travelMode:'walk',displayMode:'walk',travelModeTime:0,travelUid:null};}
export function regionUnlocked(c,id){return Number.isInteger(id)&&id>=0&&id<=c.medals.length&&id<REGIONS.length;}
function clearTravel(c){c.travelMode=c.displayMode='walk';c.travelModeTime=0;c.travelUid=null;}
export function changeRegion(c,id){if(!regionUnlocked(c,id))return false;if(c.region!==id){for(const key of Object.keys(c.collected))if(key.startsWith(id+':')&&(/:wild-/).test(key))delete c.collected[key];}c.region=id;c.sector=0;c.inside=null;delete c.site;c.position={x:6,y:16};delete c.encounterWalk;clearTravel(c);return true;}
function regionSeed(c,id=c.region){return (c.seed+id*7919+(c.sector||0)*100003)>>>0;}
export function serializeCampaign(c){
 const now=c.playtime||0,day=fieldCalendar(now).day,save={...c};
 // Only numeric deposit timers expire. Legacy boolean deposits are migrated
 // on first visit and permanent mission flags share the collected table.
 save.collected=Object.fromEntries(Object.entries(c.collected||{}).filter(([key,value])=>
  !/^\d+:\d+:resource-\d+$/.test(key)||typeof value!=='number'||value>now));
 if(save.marketSupply&&save.marketSupply.day<day)delete save.marketSupply;
 if(c.routeEncounters)save.routeEncounters=Object.fromEntries(Object.entries(c.routeEncounters).filter(([key])=>Number(key.split('-')[3])>=day));
 if(c.shoreCooldown)save.shoreCooldown=Object.fromEntries(Object.entries(c.shoreCooldown).filter(([,until])=>until>now));
 if(c.ecologyObservations)save.ecologyObservations=Object.fromEntries(Object.entries(c.ecologyObservations).filter(([,recorded])=>recorded>=day));
 if(c.wildPressure){
  const active=entry=>entry&&day-entry.day<entry.pressure;
  save.wildPressure=Object.fromEntries(Object.entries(c.wildPressure).filter(([key,entry])=>{
   if(active(entry))return true;
   // An older parcel record can mask a still-active district record.
   const districtKey=key.split(':',3).join(':');
   return districtKey!==key&&active(c.wildPressure[districtKey]);
  }));
 }
 return JSON.stringify(save);
}
const locationKey=(c,id)=>c.region+':'+(c.sector||0)+':'+id;
const trackerObjectId=id=>'wild-tracked-'+id;
const trackerLocationKey=(id,home)=>home.region+':'+home.sector+':'+trackerObjectId(id);
export function trackedSpecies(c){
 const id=Number(c.trackedSpecies),home=speciesHabitat(id);
 if(!c.finished||!home)return null;
 const here=c.region===home.region&&(c.sector||0)===home.sector;
 return {id,species:id,speciesName:SPECIES.get(id).name,...home,here,status:c.collected[trackerLocationKey(id,home)]?'retry':here?'available':'travel'};
}
export function trackSpecies(c,id){
 id=Number(id);const home=speciesHabitat(id);
 if(!c.finished||!home)return false;
 c.trackedSpecies=id;
 delete c.collected[trackerLocationKey(id,home)];
 return true;
}
export function clearTracker(c){if(!c.trackedSpecies)return false;delete c.trackedSpecies;return true;}
// Seconds of active exploration before a deposit replenishes.
const RESOURCE_RENEWAL={wood:180,stone:240,fiber:90,ore:300,food:120,water:45};
function resourceReadyAt(c,object){
 const key=locationKey(c,object.id),value=c.collected[key];
 if(value===true)c.collected[key]=(c.playtime||0)+RESOURCE_RENEWAL[object.material];
 return Number(c.collected[key])||0;
}
export function updateLocalResources(c,map){
 map.entityFragments?.update(c.playtime||0);
}
export function depleteLocalResource(c,map,object){
 if(object.kind!=='resource'||LARGE_RESOURCE_MATERIALS.has(object.material))return false;
 return map.entityFragments?.deplete(object.id,c.collected[locationKey(c,object.id)])||false;
}
export function resourcesDue(c,map){return !map.interior&&map.nextResourceAt<=(c.playtime||0);}
export function solidResourcesDue(c,map){return !map.interior&&map.nextSolidResourceAt<=(c.playtime||0);}

export function sectorName(c){return c.site?SITES[c.region].name+' · '+SITES[c.region].floors[c.site.floor]:DISTRICTS[c.region][c.sector||0];}
export function changeSector(c,id){if(!Number.isInteger(id)||id<0||id>2)return false;c.sector=id;c.inside=null;delete c.site;c.position={x:6,y:16};delete c.encounterWalk;clearTravel(c);return true;}
export function arriveThroughGate(c,region,sector,prepared){
 const backwards=region<c.region||region===c.region&&sector<(c.sector||0);
 if(region!==c.region&&!changeRegion(c,region))return false;
 if(!changeSector(c,sector))return false;
 if(prepared){
  c.collected=prepared.collected;
  c.position=prepared.position;
  return prepareArrivalView(prepared,c.seed,region,sector,c.playtime);
 }
 const map=makeWorld(c);
 placeAtGate(c,map,backwards);
 return map;
}
function placeAtGate(c,map,backwards){
 const residents=residentObjects(map);
 const entrance=residents.find(o=>backwards?o.id==='gate-next'||o.id==='region-next':o.id==='gate-prev'||o.id==='region-prev');
 let fallback=null;
 if(entrance)for(const [distance,lateral] of [[1,0],[1.8,0],[0,2],[0,-2]]){
  const axis=gateDirection(entrance.direction);
  const x=entrance.x-distance*axis.x+lateral*axis.y,y=entrance.y-distance*axis.y-lateral*axis.x;
  const nearby=[...residents,...entitiesNear(map,x,y,2)];
  const gateDistance=Math.hypot(entrance.x-x,entrance.y-y);
  if(!fieldPassable(map,x,y)||nearby.some(o=>Math.hypot(o.x-x,o.y-y)<.75))continue;
  fallback??={x,y};
  if(!nearby.some(o=>o!==entrance&&Math.hypot(o.x-x,o.y-y)<gateDistance&&o.kind!=='wild'&&!o.indoors)&&
   (gateDistance<1.15||!shoreAt(map,{x,y}))){
   c.position={x,y};return;
  }
 }
 if(fallback)c.position=fallback;
}

export function gateDirection(direction){
 const angle=direction*Math.PI/4;
 return {x:Math.cos(angle),y:Math.sin(angle)};
}
export function approachedGate(map,c,dx,dy){
 if(c.travelMode!=='walk'||!dx&&!dy)return null;
 return residentObjects(map).find(o=>{
  if(o.kind!=='gate'||o.regionTarget!=null&&!regionUnlocked(c,o.regionTarget))return false;
  const axis=gateDirection(o.direction),x=c.position.x-o.x,y=c.position.y-o.y;
  const forward=x*axis.x+y*axis.y;
  return forward>=-.25&&forward<=.9&&Math.abs(x*axis.y-y*axis.x)<.65&&dx*axis.x+dy*axis.y>.25;
 })||null;
}
const passageScenery={
 meadow:['grass','forest',['forest-oak-summer-mature','forest-oak-summer-young','forest-oak-summer-old'],'veg-fernbush-summer-mature','forest-oak-log'],
 marsh:['mud','forest',['forest-willow-wet-mature','forest-willow-wet-old','forest-willow-wet-young'],'veg-reedclump-wet-mature','scenery-reed-bundles-original'],
 coast:['sand','rock',['forest-palm-dry-mature','forest-palm-dry-young','forest-palm-dry-old'],'veg-sawgrass-dry-mature','scenery-sand-boulder-original','washed-sand'],
 crag:['rock','sand',['forest-acacia-dry-mature','forest-acacia-dry-young','forest-acacia-dry-old'],'veg-grass-tuft-dry-mature','scenery-ore-stone-original','weathered-ridge'],
 volcano:['rock','ruins',['veg-dead-oak-burned-mature','veg-dead-oak-burned-young'],'veg-succulent-dry-mature','scenery-rubble-original','volcanic-ash'],
 frost:['snow','rock',['forest-snowtree-winter-mature','forest-snowtree-winter-young','forest-snowtree-winter-old'],'veg-snow-grass-winter-mature','scenery-ice-rock-original','packed-snow'],
 ruins:['ruins','grass',['forest-oak-wet-mature','forest-oak-wet-old','forest-oak-wet-young'],'veg-moss-bush-wet-mature','scenery-broken-pillar-original','oldpavers'],
 twilight:['mud','ruins',['forest-willow-wet-mature','forest-willow-wet-old','forest-willow-wet-young'],'veg-heather-wet-mature','scenery-mossy-pot-original','wet-peat'],
 summit:['rock','snow',['forest-snowtree-winter-mature','forest-snowtree-winter-old','forest-snowtree-winter-young'],'veg-heather-winter-mature','scenery-stone-stack-original','weathered-ridge']
};
export function passageSeedFor(seed,edge){return (seed^Math.imul(edge+1,1640531527))>>>0;}
export function passageBiome(region){
 return (region===7?'twilight':region===8?'summit':REGIONS[region]?.arena)||'meadow';
}
export const PASSAGE_WIDTH=27,PASSAGE_HEIGHT=19;
export function passageEntrance(east=false){return east?{x:PASSAGE_WIDTH-2.3,y:5.5}:{x:2.2,y:13.5};}
export function makeGatePassage(source,destination=source?.id,gate){
 const theme=gate?.passageTheme||source?.id||'meadow';
 const local=passageScenery[theme]||passageScenery.meadow;
 const remote=passageScenery[destination]||local;
 const [west,east]=gate?.id.endsWith('prev')?[remote,local]:[local,remote];
 const width=PASSAGE_WIDTH,height=PASSAGE_HEIGHT,seed=gate?.passageSeed??source?.seed??743;
 const grid=new Array(width*height),blocked=new Uint8Array(grid.length),features=[],passageWallTop=[],passageGround=[],passageTrail=[],passageCliffPlants=[];
 const centerline=[[0,13,13,14],[12,5,13,14],[12,5,width-1,6]];
 const distance=(x,y)=>Math.min(...centerline.map(([l,t,r,b])=>Math.max(l-x,0,x-r)+Math.max(t-y,0,y-b)));
 const profileAt=(x,y)=>x+y/2<18+Math.sin((y+seed%17)*.55)*1.7?west:east;
 const mineralAsset=(ground,asset,hash)=>ground==='rock'||ground==='ruins'?(hash%3===0?'scenery-ore-stone-original':'pebbles'):ground==='sand'&&asset?.startsWith('veg-')?'veg-marram-dry-mature':asset;
 const pockets=[[4,15],[9,15],[18,4],[22,4]],pocket=pockets[seed%pockets.length];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x,edge=distance(x,y),hash=environmentHash(seed,x,y,743);
  const [ground,slope,trees,understory,prop,trail]=profileAt(x,y);
  passageGround[i]=ground;
  passageTrail[i]=trail;
  const bluffEdge=Math.round(Math.sin(y*.9+(seed%19)*.3));
  const sightBarrier=x>=5+Math.min(0,bluffEdge)&&x<=10+Math.max(0,bluffEdge)&&y>=5&&y<=12||x>=15+Math.min(0,bluffEdge)&&x<=21+Math.max(0,bluffEdge)&&y>=7&&y<=14;
  if(edge===0){
   grid[i]='path';
   continue;
  }
  const verge=x>=2&&x<=9&&y>=14||x>=17&&x<=24&&y<=5;
  const clearing=!sightBarrier&&x>1&&x<width-2&&y>1&&y<height-2&&((x<=10&&y>=14)||(x>=17&&y<=5));
  const alcove=!sightBarrier&&(x<=10||x>=17)&&x>0&&x<width-1&&y>0&&y<height-1&&Math.hypot(x-pocket[0],y-pocket[1])<=2.3;
  if(clearing||edge<=2&&(edge===1&&verge||alcove)){
   grid[i]=hash%5?ground:'path';
   if(hash%2)features.push({kind:'environment',asset:mineralAsset(grid[i],understory,hash),x:x+.53,y:y+.63,variant:hash%8,scale:.72});
   continue;
  }
  blocked[i]=1;
  const outcrop=edge===2&&x>1&&x<width-2&&y>1&&y<height-2&&hash%7===0;
  if(sightBarrier||edge===1&&hash%5!==0||outcrop){
   grid[i]='wall';
   const mass=environmentHash(seed,Math.floor(x/5),Math.floor(y/5),217)%10;
   if(ground==='snow'||slope==='snow'&&mass<3)passageWallTop[i]='snow';
   else if(trail==='volcanic-ash')passageWallTop[i]='volcanic-basalt';
   else passageWallTop[i]=ground==='grass'||ground==='forest'?'woodland-humus':ground==='mud'?'wet-peat':ground==='sand'?'weathered-ridge':'rock';
   if(edge>1&&mass<7&&hash%3===0&&['woodland-humus','wet-peat','snow'].includes(passageWallTop[i])){
    const tall=hash%4===0&&!passageCliffPlants[i-1]?.tall&&!passageCliffPlants[i-width]?.tall&&!passageCliffPlants[i-width-1]?.tall;
    passageCliffPlants[i]={asset:tall?trees[(hash>>>8)%trees.length]:understory,scale:tall?.83+hash%3*.08:.55+hash%4*.08,tall};
   }
   continue;
  }
  const outer=x===0||x===width-1||y===0||y===height-1;
  const ledge=2.25+Math.sin(x*.61+y*.84+(seed%29)*.31)*.68;
  grid[i]=!outer&&edge<=ledge?slope:ground;
  if(outer)continue;
  if(edge>1&&hash%7===0)
   features.push({kind:'environment',asset:mineralAsset(grid[i],trees[(hash>>>8)%trees.length],hash),x:x+.55,y:y+.75,variant:hash%8,scale:.85});
  else if(hash%2===0){
   const log=prop.endsWith('-log');
   const repeated=features.some(f=>f.asset===prop&&Math.hypot(f.x-x,f.y-y)<(log?3.5:2.4));
   const asset=mineralAsset(grid[i],hash%2||repeated?understory:prop,hash);
   const scale=asset===prop&&trail==='washed-sand'?.52:asset.endsWith('-log')?.58+((hash>>>16)%5)*.07:.76;
   features.push({kind:'environment',asset,x:x+.45,y:y+.61,variant:(hash>>>8)%8,scale});
  }
 }
 // Light pools and stepping stones identify the approach and the inside bend.
 for(const [x,y] of [[4,15],[11,15],[14,4],[22,4]]){
  const index=y*width+x;if(grid[index]==='wall'||grid[index]==='path')continue;
  features.push({kind:'environment',asset:'scenery-portable-lantern-original',x:x+.5,y:y+.6,scale:.85,lantern:true});
 }
 const backdropPlants=[];
 for(let y=-7;y<height+7;y++)for(let x=0;x<width;x++){
  if(y>=0&&y<height)continue;
  const hash=environmentHash(seed,x,y,929);
  if(hash%7>(environmentHash(seed,Math.floor(x/4),Math.floor(y/4),1663)%3))continue;
  const [, ,trees,understory]=profileAt(x,clamp(y,0,height-1));
  const px=x+.18+(hash%11)*.06,py=y+.17+((hash>>>16)%11)*.06;
  const tall=hash%3===0&&!backdropPlants.some(plant=>plant.tall&&Math.hypot(plant.x-px,plant.y-py)<2.8);
  const ground=profileAt(x,clamp(y,0,height-1))[0];
  const asset=mineralAsset(ground,tall?trees[(hash>>>8)%trees.length]:understory,hash);
  const scale=(tall?.75:.58)+((hash>>>20)%5)*.05;
  backdropPlants.push({kind:'environment',asset,x:px,y:py,variant:hash%8,scale,tall});
 }
 // Cluster low plants around the tall vegetation without crowding the entrances.
 const crowns=backdropPlants.filter(plant=>plant.tall);
 for(const crown of crowns){
  const bx=Math.floor(crown.x),by=Math.floor(crown.y);
  const hash=environmentHash(seed,bx,by,1181);
  const turn=(hash%24)*Math.PI/12;
  for(let sprout=0;sprout<3;sprout++){
   const angle=turn+sprout*2.1,radius=1+((hash>>>(sprout*4))&3)*.22;
   const x=crown.x+Math.cos(angle)*radius,y=crown.y+Math.sin(angle)*radius;
   if(x<.25||x>width-.25||y>-.35&&y<height+.35||
      backdropPlants.some(plant=>Math.hypot(plant.x-x,plant.y-y)<.7))continue;
   const [ground, , ,understory]=profileAt(Math.floor(x),clamp(Math.floor(y),0,height-1));
   backdropPlants.push({kind:'environment',asset:mineralAsset(ground,understory,hash),x,y,variant:(hash+sprout)%8,scale:.55+sprout*.07});
  }
 }
 // The central bluff stays between the mouths from either side.
 const gateVoids=new Uint8Array(grid.length);
 for(const [column,row] of [[0,13],[width-1,5]])for(let dy=-2;dy<=2;dy++)gateVoids[(row+dy)*width+column]=1;
 const exits=[{id:'passage-west',kind:'gate',x:1,y:13.5,direction:4,passageTheme:gate?.id.endsWith('prev')?destination:theme},{id:'passage-east',kind:'gate',x:width-2,y:5.5,direction:0,passageTheme:gate?.id.endsWith('prev')?theme:destination}];
 const map={id:'passage',gateEdges:{west:true,east:true},gateVoids,passageTheme:theme,passageWallTop,passageGround,passageTrail,passageCliffPlants,backdropPlants,seed,width,height,grid,blocked,objects:exits,features,weather:source?.weather||'clear',sunHour:source?.sunHour??17};
 map.layout=lazyLayout(map);
 return map;
}
// The route shares the two neighbouring districts' encounter tables. Each
// optional clearing contains a visible encounter, independent of travel direction.
export function populatePassage(map,c,edge){
 const day=fieldCalendar(c.playtime).day;
 const anchors=[[5.5,15.5],[9.5,15.5],[18.5,3.5],[22.5,3.5]];
 for(const [index,[x,y]] of anchors.entries()){
  if(!fieldPassable(map,x,y))continue;
  const district=edge+(index>=2?1:0),region=Math.floor(district/3),sector=district%3;
  const roll=rollEncounter(region,sector,environmentHash(map.seed,x,y,day+191),c.finished,{hour:map.sunHour,medium:'land'});
  if(!roll)continue;
  const id='random-route-'+edge+'-'+day+'-'+index;
  if(c.routeEncounters?.[id])continue;
  map.objects.push({id,kind:'wild',tracked:true,x,y,species:roll.id,level:roll.level,name:'Wild encounter'});
 }
 return map;
}
export function passageEncounter(map,position){
 return map.objects.find(o=>o.kind==='wild'&&Math.hypot(o.x-position.x,o.y-position.y)<.7)||null;
}
export function walkGatePassage(map,position,dx,dy,dt){
 const length=Math.hypot(dx,dy);
 if(!length)return null;
 const x=position.x+dx/length*5*dt,y=position.y+dy/length*5*dt;
 if(fieldPassable(map,x,position.y))position.x=x;
 if(fieldPassable(map,position.x,y))position.y=y;
 if(position.x<1.5&&position.y>=13&&position.y<15&&dx<0)return 'west';
 if(position.x>map.width-1.65&&position.y>=5&&position.y<7&&dx>0)return 'east';
 return null;
}

export function story(c){return STORIES[c.region][c.sector||0];}
export function enterInterior(c,kind,world){
 if(c.site||c.inside||(!['clinic','shop','tower','lab'].includes(kind)&&!Object.hasOwn(ENV_ROOMS,kind)))return false;
 const visitors=(world?.routineNpcs||[]).filter(npc=>npc.indoors&&npc.homeRoom===kind).map(({id,name,index,role,outfit})=>({id,name,index,role,outfit}));
 c.inside={kind,returnPosition:{...c.position},...(visitors.length?{visitors}:{})};c.position={x:9.5,y:10.5};clearTravel(c);return true;
}
export function leaveInterior(c){if(!c.inside)return false;c.position=c.inside.returnPosition;c.inside=null;clearTravel(c);return true;}
const INTERIORS={
 clinic:{
  floor:'tilefloor',name:'Medic',assistant:[14,7],
  areas:[[2,3,4,6,'woodfloor'],[12,3,4,6,'woodfloor'],[7,7,4,4,'carpet']],
  partitions:[[6,2,1,3],[6,7,1,3],[11,2,1,3],[11,7,1,3]],
  props:[['shelf',2,2],['shelf',4,2],['console',7,2],['counter',9,2],['console',12,2],['shelf',14,2],['shelf',16,2],
   ['bed',3,4],['bed',3,7],['bed',14,4],['bed',14,9],['desk',5,8],['desk',12,6],
   ['planter',2,10],['crate',4,10],['planter',15,11]]
 },
 shop:{
  floor:'woodfloor',name:'Supplier',assistant:[14,9],
  areas:[[2,2,14,3,'tilefloor'],[7,7,4,4,'carpet']],
  partitions:[[6,2,1,2],[11,2,1,2]],
  props:[['crate',2,2],['shelf',4,2],['shelf',7,2],['counter',9,2],['shelf',12,2],['shelf',14,2],['crate',16,2],
   ['shelf',3,5],['shelf',5,5],['shelf',12,5],['shelf',14,5],['shelf',3,8],['shelf',5,8],['shelf',12,8],['shelf',15,8],
   ['desk',2,10],['crate',5,11],['planter',12,11],['planter',16,11]]
 },
 tower:{
  floor:'tilefloor',name:'Tower official',assistant:[14,7],
  areas:[[7,2,4,9,'carpet'],[2,5,4,5,'woodfloor'],[12,5,4,5,'woodfloor']],
  partitions:[[6,2,1,2],[11,2,1,2]],
  props:[['shelf',3,2],['console',5,2],['counter',9,2],['console',12,2],['shelf',15,2],
   ['pillar',6,5],['pillar',11,5],['pillar',6,8],['pillar',11,8],
   ['desk',3,5],['desk',4,8],['desk',13,5],['desk',15,9],
   ['planter',2,10],['crate',5,11],['crate',12,11],['planter',16,10]]
 },
 lab:{
  floor:'tilefloor',name:'Researcher',assistant:[14,8],
  areas:[[2,3,5,6,'woodfloor'],[11,3,5,6,'tilefloor'],[7,7,4,3,'carpet']],
  partitions:[[6,2,1,3],[6,8,1,2],[11,2,1,3],[11,9,1,2]],
  props:[['shelf',2,2],['console',4,2],['console',7,2],['counter',9,2],['console',12,2],['shelf',14,2],['console',16,2],
   ['console',3,4],['desk',5,5],['console',3,7],['desk',4,9],['console',14,4],
   ['desk',13,6],['console',15,6],['desk',12,8],['crate',3,11],['planter',5,11],['crate',15,10],['planter',16,11]]
 }
};
export function makeInterior(c){
 const kind=c.inside.kind,width=18,height=13,seed=regionSeed(c)+kind.length*133,room=INTERIORS[kind]||ENV_ROOMS[kind];
 const grid=Array.from({length:width*height},(_,i)=>{
  const x=i%width,y=Math.floor(i/width);
  return x===0||y===0||x===width-1||y===height-1?'wall':room.floor;
 });
 for(const [x,y,w,h,floor] of room.areas)
  for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)grid[(y+dy)*width+x+dx]=floor;
 for(const [x,y,w,h] of room.partitions)
  for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)grid[(y+dy)*width+x+dx]='wall';
 const objects=[
  {id:'door',kind:'exit-interior',name:'Exit to '+sectorName(c),x:9.5,y:height-1-.001},
  {id:'service',kind:ENV_ROOMS[kind]?'npc':kind,name:room.name,x:9,y:4,inside:true},
  {id:'assistant',kind:'npc',name:'Station assistant',x:room.assistant[0],y:room.assistant[1],index:c.region%8,inside:true,outfit:c.region,role:REGIONAL_ROLES[c.region]}
 ];
 const blocked=new Uint8Array(width*height),features=room.props.map(([kind,x,y,base],i)=>({kind,x:x+.5,y:y+.5,variant:i%8,asset:interiorAsset({seed,id:'interior-'+c.inside.kind},kind,x,y,base)}));
 for(const f of features){
  const x=Math.floor(f.x),y=Math.floor(f.y);
  blocked[y*width+x]=1;
  if((f.kind==='bed'||f.asset?.includes('-bed-'))&&y>1)blocked[(y-1)*width+x]=1;
 }
 const map={id:'interior-'+kind,seed,width,height,weather:'clear',grid,blocked,objects,features,interior:true,name:objects[1].name};
 map.layout=lazyLayout(map);
 const occupied=new Set(objects.map(o=>Math.floor(o.x)+':'+Math.floor(o.y)));
 for(const visitor of c.inside.visitors||[]){
  let seat=null;
  for(let y=6;y<=9&&!seat;y++)for(const x of [4,6,12,15,3]){
   const key=x+':'+y;
   if(!occupied.has(key)&&fieldPassable(map,x+.5,y+.5)){seat={x:x+.5,y:y+.5};occupied.add(key);break;}
  }
  if(seat)objects.push({...visitor,...seat,kind:'npc',inside:true,visitor:true});
 }
 map.routineNpcs=[];
 for(const object of objects.filter(o=>o.id==='assistant'||o.visitor)){
  if(!fieldPassable(map,object.x,object.y))continue;
  const routine=planIndoorRoutine(map,object,occupied,fieldPassable);
  if(routine.route.length<2)continue;
  Object.assign(object,routine,{layer:'object'});map.routineNpcs.push(object);
  for(const [x,y] of routine.route)occupied.add(Math.floor(x)+':'+Math.floor(y));
 }
 advanceNpcRoutines(map,c.playtime,c.position);
 return map;
}
const districtPlans=new Map();
const DISTRICT_PLAN_LIMIT=7;
export const districtPlanKey=({seed,region,sector=0})=>[seed>>>0,region,sector].join(':');
export function hasDistrictPlan(request){return districtPlans.has(districtPlanKey(request));}
export function rememberDistrictPlan(key,plan){
 districtPlans.delete(key);
 districtPlans.set(key,plan);
 if(districtPlans.size>DISTRICT_PLAN_LIMIT)districtPlans.delete(districtPlans.keys().next().value);
}
export function planDistrictTerrain({seed,region:regionId,sector=0}){
 const c={seed,region:regionId,sector},region=REGIONS[c.region];
 const m=makeArena(region.arena,regionSeed(c),{layout:false,ambientPlants:false,width:56,height:38});
 const objects=[{id:'camp',kind:'camp',x:18,y:26,name:'Campground'}];
 m.region=c.region;m.zoneClimate=WORLD_REGIONS[c.region].climate;
 prepareOverworldTerrain(m);
 m.geography=createGeography(m,c.seed,c.region,sector);
 sculptRegionalGround(m,c.region,sector);
 objects.push(...designDistrict(m,c.region,sector));
 connectBiomeBorders(m,c.region,sector,REGIONS,c.seed);
 carveRegionalRiver(m,c.seed,c.region,sector);
 if(sector===2)objects.push({id:'captain',kind:'captain',x:38,y:7,name:'Regional keeper'});
 for(const link of districtLinks(c.region,sector,m.width)){
  designGateApproach(m,link);
  objects.push({
  id:link.id,kind:'gate',name:DISTRICTS[link.region][link.sector],
  target:link.sector,regionTarget:link.region===c.region?undefined:link.region,direction:link.id.endsWith('prev')?4:0,x:link.x,y:link.y
  });
 }
 shapeLandscapeMasses(m);
 if(m.secondaryTrail){
  const [x,y]=m.secondaryTrail.waypoint;
  objects.push({id:'trail-viewpoint',kind:'trail-viewpoint',name:m.secondaryTrail.name,x,y});
 }
 objects.push({id:'beacon-'+sector,kind:'beacon',name:'Survey beacon '+(sector+1),x:28,y:sector===1?26:8});
 const samples=m.geography.exportSamples();
 delete m.geography;
 return {map:m,objects,samples};
}
export function makeWorld(c){
 if(c.site)return createSiteMap(c);
 if(c.inside)return makeInterior(c);
 return buildDistrict(c).map;
}
function buildDistrict(c,transfer=false){
 const canClone=typeof structuredClone==='function';
 const key=districtPlanKey(c),cached=canClone?districtPlans.get(key):null;
 const plan=cached||planDistrictTerrain(c);
 // A map can acquire terrain edits, traps, objects and schedules after load.
 // Only the initial plan is cached and every live map gets its own copy.
 const {map:m,objects,samples}=canClone?structuredClone(plan):plan;
 if(canClone)rememberDistrictPlan(key,plan);
 const region=REGIONS[c.region],sector=c.sector||0,rng=random(regionSeed(c)+41);
 m.geography=createGeography(m,c.seed,c.region,sector,samples);
 for(const b of c.structures||[])if(b.region===c.region&&b.sector===sector)objects.push({id:'structure-'+b.id,kind:'structure',structure:b.id,name:b.name,x:b.x,y:b.y});
 if(sector===1){
  const entranceCandidates=[];
  for(let y=4;y<m.height-4;y++)for(let x=9;x<m.width-4;x++){
   const index=y*m.width+x;
   if(m.roadCells?.[index]&&!objects.some(o=>Math.hypot(o.x-x,o.y-y)<3))entranceCandidates.push({x,y});
  }
  const entry=entranceCandidates.sort((a,b)=>Math.hypot(a.x-24,a.y-16)-Math.hypot(b.x-24,b.y-16))[0];
  if(entry)objects.push({id:'site-entry',kind:'site-gate',name:'Explore '+SITES[c.region].name,target:'enter',...entry});
 }
 m.layout=null;
 const surveySite=designSurveySite(m,c.region,sector,objects),fixedCount=objects.length;
 shapeShoreline(m);
 enforceTerrainNeighbors(m);m.features=m.features.filter(f=>featureAllowed(m,f));
 if(m.authoredProps)m.authoredProps=m.authoredProps.filter(f=>featureAllowed(m,f));
 for(let i=0;i<8;i++){
  const [x,y]=m.habitatAnchors?.npc[i]||[7+Math.floor(rng.next()*34),4+Math.floor(rng.next()*24)];
  objects.push({id:'npc-'+i,kind:'npc',name:NPC_NAMES[i],x,y,index:i});
 }
 if(sector>0){
  const titles=['Trail scout','Canopy ranger','Prospector','Dock runner','Furnace guard','Mountain guide','Relay engineer','Night surveyor','League hopeful'];
  for(let i=0;i<(sector===1?2:1);i++){
   const id='trainer-'+i,challenged=Boolean(c.collected[locationKey(c,id)]);
   objects.push({id,kind:'npc',trainer:true,defeated:challenged,name:sector===2?'Iona · Survey rival':titles[c.region]+' '+(i+1),index:i,x:sector===2?32:12+i*22,y:sector===2?11:14});
  }
 }
 for(let i=0;i<42;i++){
  const material=MATERIALS[i%6],[x,y]=m.habitatAnchors?.resource[material][Math.floor(i/6)]||[4+Math.floor(rng.next()*40),3+Math.floor(rng.next()*26)];
  const visualScale=m.habitatAnchors&&['food','water','fiber'].includes(material)? .72:1;
  objects.push({id:'resource-'+i,kind:'resource',name:material,material,x,y,visualScale});
 }
 const lead=c.team.find(v=>v.hp>0)||c.team[0],wildCount=lead.ability===35?18:lead.ability===1?10:14;
 if(Array.from({length:wildCount},(_,i)=>c.collected[locationKey(c,'wild-'+i)]).every(Boolean)){for(let i=0;i<18;i++)delete c.collected[locationKey(c,'wild-'+i)];}
 for(let i=0;i<wildCount;i++){const [x,y]=m.habitatAnchors?.wild[i]||[7+Math.floor(rng.next()*34),3+Math.floor(rng.next()*26)];objects.push({id:'wild-'+i,kind:'wild',name:'Wild encounter',x,y,species:wildSpecies(c,i)});}
 const tracker=trackedSpecies(c);
 if(tracker?.here&&tracker.status==='available'){
  const targetRng=random(regionSeed(c)+tracker.id*739);
  objects.push({id:trackerObjectId(tracker.id),kind:'wild',name:'Tracked encounter',tracked:true,x:9+Math.floor(targetRng.next()*30),y:5+Math.floor(targetRng.next()*22),species:tracker.id});
 }
 const fixed=objects.slice(0,fixedCount),dynamic=objects.slice(fixedCount);
 const used=new Set();for(const o of fixed){
  const reserved=(x,y)=>used.has(x+':'+y)||m.fieldBarrier?.[y*m.width+x];
  if(reserved(o.x,o.y)){
   const cx=o.x,cy=o.y;
   let found=false;
   for(let radius=1;radius<m.width&&!found;radius++)for(let dy=-radius;dy<=radius&&!found;dy++)for(let dx=-radius;dx<=radius;dx++){
    if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
    const x=cx+dx,y=cy+dy;
    if(x<3||y<3||x>=m.width-3||y>=m.height-3||reserved(x,y))continue;
    o.x=x;o.y=y;found=true;break;
   }
  }
  used.add(o.x+':'+o.y);const i=Math.floor(o.y)*m.width+Math.floor(o.x),tile=m.grid[i];
 if(tile==='wall'||['captain','clinic','shop','tower','lab','environment-building','camp','structure','gate','beacon','site-gate'].includes(o.kind))m.grid[i]=m.townCells?.[i]?'tilefloor':'path';
 if(['clinic','shop','tower','lab','captain','environment-building'].includes(o.kind)){for(let dx=-1;dx<=1;dx++)for(let dy=0;dy<=1;dy++)if(o.x+dx>0&&o.x+dx<m.width-1&&o.y+dy<m.height-1){const index=(o.y+dy)*m.width+o.x+dx;m.grid[index]=m.townCells?.[index]?'tilefloor':'path';}}}

 m.blocked=new Uint8Array(m.width*m.height);
 for(const o of fixed){
  if(!['clinic','shop','tower','lab','captain','structure','camp','environment-building'].includes(o.kind))continue;
  const span=o.kind==='lab'?2:1;
  for(let dy=['structure','camp'].includes(o.kind)?-1:-2;dy<0;dy++)for(let dx=-span;dx<=span;dx++){
   const x=o.x+dx,y=o.y+dy;if(x<1||y<1||x>=m.width-1||y>=m.height-1)continue;
   const index=y*m.width+x;m.grid[index]=m.townCells?.[index]?'tilefloor':'path';m.blocked[index]=1;
  }
 }
 for(const o of fixed){
  if(!m.blocked[o.y*m.width+o.x])continue;
  const candidates=[[0,1],[1,0],[-1,0],[0,2],[2,0],[-2,0],[0,-3]];
  for(const [dx,dy] of candidates){const x=o.x+dx,y=o.y+dy;if(x<1||y<1||x>=m.width-1||y>=m.height-1||m.blocked[y*m.width+x]||m.fieldBarrier?.[y*m.width+x]||used.has(x+':'+y))continue;o.x=x;o.y=y;used.add(x+':'+y);if(m.grid[y*m.width+x]==='wall')m.grid[y*m.width+x]='path';break;}
 }
 m.features=m.features.filter(f=>featureAllowed(m,f));
 for(const f of [...m.features,...(m.authoredProps||[])])if(f.kind==='fence'||f.kind==='bench'||f.solid){const i=Math.floor(f.y)*m.width+Math.floor(f.x);m.blocked[i]=1;}
 designHabitats(m,dynamic,fixed);
 placeFieldObjects(m,dynamic,fixed);
 m.features=m.features.filter(f=>{
  if(f.kind==='fence'||f.authored&&f.solid)return true;
  if((f.kind!=='fence'&&m.blocked[Math.floor(f.y)*m.width+Math.floor(f.x)])||arrivalClear(f.x,f.y)&&['tree','stone'].includes(f.kind))return false;
  if(f.habitat)return true;
  return !objects.some(o=>Math.hypot(f.x-o.x,f.y-o.y)<(o.kind==='resource'&&LARGE_RESOURCE_MATERIALS.has(o.material)?1.45:.8));
 });
 for(const o of objects){
  if(o.kind!=='wild')continue;
  const arena=ENCOUNTER_ARENAS[cellAt(m,o.x,o.y)]||region.arena;
  o.name=(o.tracked?'Tracked: ':'')+SPECIES.get(o.species).name+' · '+ARENAS.find(a=>a.id===arena).name;
 }
 if(surveySite){m.surveySite=surveySite;objects.push(surveySite);}
 m.nextSolidResourceAt=Infinity;
 const pendingResources=[],woodRecovery=[];
 m.treeReservations=objects.filter(o=>o.kind==='resource'&&o.material==='wood').map(({x,y})=>({x,y}));
 m.objects=objects.filter(o=>{
  if(o.kind==='resource'){
   const readyAt=resourceReadyAt(c,o);
   if(readyAt<=(c.playtime||0)){delete c.collected[locationKey(c,o.id)];return true;}
   if(LARGE_RESOURCE_MATERIALS.has(o.material)){
    m.nextSolidResourceAt=Math.min(m.nextSolidResourceAt,readyAt);
    if(o.material==='wood')woodRecovery.push({x:o.x,y:o.y,readyAt,scale:o.visualScale||1});
   }else pendingResources.push({...o,readyAt});
   return false;
  }
  return !c.collected[locationKey(c,o.id)]||!['beacon','wild','cache'].includes(o.kind);
 });blockLargeResourceFootprints(m,m.objects);
 for(const f of decorateEnvironment(m,sector,objects)){
  m.features=m.features.filter(other=>!['flowers','tuft','tallgrass'].includes(other.kind)||Math.hypot(other.x-f.x,other.y-f.y)>.7);
  const info=environmentInteraction(f.base);
  if(info){
   const id='scenery-'+Math.floor(f.x)+'-'+Math.floor(f.y);
   m.objects.push({...f,id,kind:'environment-prop',name:info[0],active:c.environmentStates?.[locationKey(c,id)]!==false});
  }else m.features.push(f);
 }
 m.hydrology=buildHydrology(m);
 const event=ecologicalEvent(c.seed,c.region,c.playtime);
 m.disturbance=reshapeEventTerrain(c,m,event,pendingResources);
 if(m.disturbance.changed){
  m.hydrology=buildHydrology(m);
  m.features=m.features.filter(f=>featureAllowed(m,f));
 }
 m.ecology=mapEcology(m,c.region,c.playtime,c.seed,sector);
 m.weather=regionalWeather(c.seed,c.region,c.playtime);
 m.ecology.event=event;
 for(const tree of woodRecovery){
  const ground=cellAt(m,tree.x,tree.y);
  if(['ice','ruins'].includes(ground)||ground==='rock'&&!['frost','crag','volcano'].includes(m.id))continue;
  const remaining=tree.readyAt-(c.playtime||0);
  const phase=remaining>90?'cut':remaining>35?'sprout':'young';
  const asset=phase==='cut'?propAsset(m,'fresh-stump',tree.x,tree.y):forestStageAsset(m,tree,phase);
  const x=tree.x,y=tree.y;
  m.features.push({kind:'environment',asset,x,y,scale:tree.scale*.75,woodRecovery:phase});
  const next=phase==='cut'?tree.readyAt-90:phase==='sprout'?tree.readyAt-35:tree.readyAt;
  m.nextSolidResourceAt=Math.min(m.nextSolidResourceAt,next);
 }

 if(m.secondaryTrail){
  const trail=m.secondaryTrail;
  const wet=event?.id==='flood'||event?.id==='storm';
  const frozen=event?.id==='frost';
  trail.conditions=Uint8Array.from(trail.cells,(marked,i)=>{
   if(!marked)return 0;
   if(wet&&m.hydrology.bank[i])return 1;
   if(frozen&&m.geography.at(i%m.width,Math.floor(i/m.width)).altitude>900)return 2;
   return 0;
  });
  const sign=m.objects.find(o=>o.kind==='trail-viewpoint');
  if(sign)sign.advisory=trail.conditions.includes(1)?'Wet sections slow foot travel.':
   trail.conditions.includes(2)?'Icy sections slow foot travel.':'';
 }
 for(const object of [...m.objects,...pendingResources]){
  if(object.kind!=='resource')continue;
  if(event?.id==='drought'&&object.material==='food')object.yield=1;
  else if(event?.id==='bloom'&&object.material==='food'||event?.id==='flood'&&object.material==='water')object.yield=3;
 }
 const established=[];
 for(const {x,y,growth} of restorationSites(c,m)){
  const index=y*m.width+x;
  if(!['grass','forest','mud'].includes(m.grid[index])||m.blocked[index]||m.roadCells[index]||m.fieldBarrier?.[index])continue;
  const biome=localBiome(m,x,y);
  const flowering=biome?.plants.find(plant=>['lupine','heather','fireweed','tiny-bloom'].includes(plant));
  const base=flowering||biome?.plants[0]||'wildgrass';
  const feature={kind:flowering&&growth>=8?'flowers':'tuft',x:x+.5,y:y+.65,variant:index%5,stage:growth<3?0:growth<8?1:2,scale:growth<3?.55:growth<8?.8:1};
  feature.asset=plantAsset(m,feature,base);
  if(!featureAllowed(m,feature))continue;
  m.features.push(feature);
  if(growth>=8)established.push({x,y,biome,base});
 }
 if(established.length){
  const occupiedCells=new Set([...m.features,...m.objects,...pendingResources].map(
   ({x,y})=>Math.floor(y)*m.width+Math.floor(x)
  ));
  established.sort((a,b)=>a.y-b.y||a.x-b.x);
  for(const site of established){
   const offset=environmentHash(m.seed,site.x,site.y,431)%8;
   let sprouts=0;
   for(let attempt=0;attempt<8&&sprouts<2;attempt++){
    const axis=gateDirection((offset+attempt)%8);
    const x=site.x+Math.round(axis.x),y=site.y+Math.round(axis.y),i=y*m.width+x;
    if(x<1||y<1||x>=m.width-1||y>=m.height-1||occupiedCells.has(i)||
       m.blocked[i]||m.roadCells[i]||m.fieldBarrier?.[i]||m.townCells?.[i]||
       m.seamCells?.[i]||m.sceneryReserved?.[i]||arrivalClear(x+.5,y+.5)||
       localBiome(m,x,y)!==site.biome)continue;
    const feature={kind:'tuft',x:x+.5,y:y+.65,variant:i%5,stage:0,scale:.53};
    feature.asset=plantAsset(m,feature,site.base);
    if(!featureAllowed(m,feature))continue;
    m.features.push(feature);
    occupiedCells.add(i);
    sprouts++;
   }
  }
 }
 m.ecology.canopy=buildCanopyCover(m);
 m.ecology.parcels=habitatParcels(c,m);

 m.region=c.region;m.district=WORLD_REGIONS[c.region].districts[sector];m.name=sectorName(c);
 const occupied=new Set(m.objects.map(o=>Math.floor(o.x)+':'+Math.floor(o.y)));
 m.routineNpcs=[];
 for(const object of m.objects){
  if(object.kind!=='npc'||object.trainer)continue;
  object.role=REGIONAL_ROLES[c.region];object.outfit=c.region;
  if(object.index===FIELD_REPORTS[c.region][sector].npc)continue;
  const routine=planNpcRoutine(m,object,occupied,(map,x,y)=>!arrivalClear(x,y)&&fieldPassable(map,x,y));
  if(routine.route.length<2)continue;
  Object.assign(object,routine,{layer:'object'});m.routineNpcs.push(object);
  for(const point of routine.route)occupied.add(point.join(':'));
 }
 advanceNpcRoutines(m,c.playtime,c.position);
 for(const gate of m.objects.filter(o=>o.kind==='gate')){
  gate.passageTheme=passageBiome(c.region);
  const axis=gateDirection(gate.direction),profile=passageScenery[gate.passageTheme];
  for(const side of [-1,1])for(const length of [1.65,2.5]){
   const x=gate.x-axis.x*.9+axis.y*side*length,y=gate.y-axis.y*.9-axis.x*side*length;
   const index=Math.floor(y)*m.width+Math.floor(x);
   if(!fieldPassable(m,x,y)||m.roadCells?.[index]||m.objects.some(o=>Math.hypot(o.x-x,o.y-y)<1.15)||
       m.features.some(f=>Math.hypot(f.x-x,f.y-y)<.65))continue;
   const garnish={kind:'environment',asset:length<2?'scenery-portable-lantern-original':'scenery-stone-pile-original',x,y,variant:side+1,scale:.82,lantern:length<2};
   if(featureAllowed(m,garnish))m.features.push(garnish);
  }
 }
 const district={map:m,pendingResources};
 if(transfer){
  district.samples=m.geography.exportSamples();
  delete m.geography;
  delete m.ecology.geography;
 }else hydrateDistrict(district,c);
 return district;
}
function hydrateDistrict({map,pendingResources,samples},c){
 if(samples){
  map.geography=createGeography(map,c.seed,c.region,c.sector||0,samples);
  map.ecology.geography=map.geography;
 }
 map.layout=lazyLayout(map);
 map.decoration=createDecoration(map,pendingResources);
 streamFieldEntities(map,{pending:pendingResources,playtime:c.playtime||0});
 return map;
}
export function prepareArrivalView(arrival,seed,region,sector,playtime){
 return arrival.world??=hydrateDistrict(arrival.district,{seed,region,sector,playtime});
}
export function prepareGateArrival(c,region,sector){
 const backwards=region<c.region||region===c.region&&sector<(c.sector||0);
 if(region!==c.region&&!changeRegion(c,region))return null;
 if(!changeSector(c,sector))return null;
 const district=buildDistrict(c,true);
 placeAtGate(c,district.map,backwards);
 return {district,position:c.position,collected:c.collected};
}
export function wildSpecies(c,index=0){
 const seed=regionSeed(c)+index*943+(c.encounterCounter||0)*61;
 return rollEncounter(c.region,c.sector||0,seed,c.finished)?.id||HABITAT_SPECIES[c.region][c.sector||0][0];
}
function progressFor(c){c.regionStats??={};return c.regionStats[c.region]??={wins:0,captures:0,resources:{},reactions:0,crafts:0};}
function sectorProgressFor(c){
 c.sectorStats??={};
 return c.sectorStats[c.region+':'+(c.sector||0)]??={wins:0,captures:0,resources:{},reactions:0,crafts:0,rests:0};
}
function recordProgress(c,key,amount=1,local=true){
 const region=progressFor(c);region[key]=(region[key]||0)+amount;
 if(local){const sector=sectorProgressFor(c);sector[key]=(sector[key]||0)+amount;}
}
function recordResource(c,material,amount){
 for(const progress of [progressFor(c),sectorProgressFor(c)])
  progress.resources[material]=(progress.resources[material]||0)+amount;
}

const TRIAL_TASKS=[
 {name:'Win a wild encounter',key:'wins',target:1},
 {name:'Harvest six fiber',key:'fiber',target:6},
 {name:'Mine six ore',key:'ore',target:6},
 {name:'Train a water companion',key:'water-team',target:1},
 {name:'Construct a shelter',key:'shelter',target:1},
 {name:'Win two encounters in the frozen region',key:'wins',target:2},
 {name:'Create two elemental reactions in battle',key:'reactions',target:2},
 {name:'Capture two new companions in the basin',key:'captures',target:2},
 {name:'Prepare a team of four',key:'team',target:4}
];
function taskValue(c,key,local=false){
 const p=local?sectorProgressFor(c):progressFor(c);
 if(key==='beacon')return Number(Boolean(c.collected[locationKey(c,'beacon-'+(c.sector||0))]||c.collected[c.region+':beacon-'+(c.sector||0)]));
 if(key==='cache')return Number(Boolean(c.collected[locationKey(c,'survey-cache')]));
 if(key==='medal')return Number(c.medals.includes(c.region));
 if(key.startsWith('structure:'))return Number(hasStructure(c,key.slice(10)));
 if(key==='water-team')return c.team.filter(v=>SPECIES.get(v.id).types.includes(11)).length;
 if(key==='team')return c.team.length;
 if(key==='shelter')return Number(c.built.includes('shelter'));
 if(MATERIALS.includes(key))return p.resources[key]||0;
 return p[key]||0;
}
function objective(c,task,local=false){const value=taskValue(c,task.key,local);return {...task,done:value>=task.target,value:Math.min(value,task.target)+'/'+task.target};}
function reportClaimed(c,region,sector){
 const report=FIELD_REPORTS[region][sector];
 return Boolean(c.missions?.[region+':'+sector+':quest-'+report.npc]);
}
export function reportContact(c,map){
 if(c.site)return null;
 if(c.inside){
  const door=residentObjects(map).find(o=>o.kind==='exit-interior');
  return door?{...door,landmark:'District entrance'}:null;
 }
 const report=FIELD_REPORTS[c.region][c.sector||0];
 const objects=residentObjects(map);
 const contact=objects.find(o=>o.kind==='npc'&&!o.trainer&&o.index===report.npc);
 if(!contact)return null;
 const locations=objects.filter(o=>['clinic','shop','lab','tower','camp','environment-building','trail-viewpoint','gate'].includes(o.kind));
 const landmark=locations.reduce((near,o)=>
  !near||Math.hypot(o.x-contact.x,o.y-contact.y)<Math.hypot(near.x-contact.x,near.y-contact.y)?o:near,null);
 return {...contact,landmark:landmark?.name||map.name};
}
export function reportRoute(c,map,contact=reportContact(c,map)){
 if(!contact)return [];
 const {width,height}=map;
 const start=Math.floor(c.position.y)*width+Math.floor(c.position.x);
 const parent=new Int32Array(width*height).fill(-1);
 const queue=[start];parent[start]=start;
 for(let i=0;i<queue.length;i++){
  const index=queue[i],x=index%width,y=Math.floor(index/width);
  if(Math.hypot(x+.5-contact.x,y+.5-contact.y)<1.35){
   const steps=[];
   for(let cell=index;cell!==start;cell=parent[cell])steps.push({x:cell%width+.5,y:Math.floor(cell/width)+.5});
   return steps.reverse();
  }
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
   const nx=x+dx,ny=y+dy,next=ny*width+nx;
   if(!fieldPassable(map,nx+.5,ny+.5)||parent[next]>=0)continue;
   parent[next]=index;queue.push(next);
  }
 }
 return [];
}
export function researchProgress(c){
 const counts=FIELD_REPORTS.map((district,region)=>district.filter((_,sector)=>reportClaimed(c,region,sector)).length);
 return {completed:counts.reduce((n,count)=>n+count,0),total:FIELD_REPORTS.length*3,districts:counts.filter(count=>count===3).length,current:counts[c.region]};
}
const habitatRewardKey=(region,sector)=>'habitat-'+region+':'+sector;
function habitatStatus(c,region,sector){
 const species=HABITAT_SPECIES[region]?.[sector];if(!species)return null;
 const missing=species.filter(id=>!c.dex[id]?.caught),total=species.length;
 return {region,sector,name:DISTRICTS[region][sector],regionName:REGIONS[region].name,species:[...species],missing,total,caught:total-missing.length,seen:species.filter(id=>c.dex[id]?.seen||c.dex[id]?.caught).length,
  complete:!missing.length,claimed:Boolean(c.missions?.[habitatRewardKey(region,sector)]),reward:750+region*100,items:{2:3,15:2}};
}
export function collectionProgress(c){
 const habitats=HABITAT_SPECIES.flatMap((district,region)=>district.map((_,sector)=>habitatStatus(c,region,sector)));
 return {caught:habitats.reduce((n,h)=>n+h.caught,0),seen:habitats.reduce((n,h)=>n+h.seen,0),total:SPECIES.size,habitats,completedHabitats:habitats.filter(h=>h.complete).length,claimedHabitats:habitats.filter(h=>h.claimed).length,tracker:trackedSpecies(c)};
}
function claimCollectionReward(c,key,reward,items,discs={}){
 if(!c.finished||c.missions?.[key])return false;
 c.missions??={};c.missions[key]=true;c.money+=reward;
 for(const [id,count] of Object.entries(items))c.inventory[id]=(c.inventory[id]||0)+count;
 giveMoveDiscs(c,discs);
 return true;
}
export function claimHabitatReward(c,region,sector){
 region=Number(region);sector=Number(sector);
 const h=habitatStatus(c,region,sector);
 return Boolean(h?.complete&&claimCollectionReward(c,habitatRewardKey(region,sector),h.reward,h.items));
}
export function postgameObjectives(c){
 const collection=collectionProgress(c),values={caught:collection.caught,habitats:collection.completedHabitats,reports:researchProgress(c).completed,caches:explorationProgress(c).found,tower:c.tower||0};
 return POSTGAME_GOALS.map(goal=>({...goal,done:Boolean(c.finished&&values[goal.key]>=goal.target),value:Math.min(values[goal.key],goal.target)+'/'+goal.target,claimed:Boolean(c.missions?.['postgame-'+goal.id])}));
}
export function claimPostgameReward(c,id){
 const goal=postgameObjectives(c).find(g=>g.id===id);
 return Boolean(goal?.done&&claimCollectionReward(c,'postgame-'+id,goal.reward,goal.items,goal.discs));
}
export function sideQuest(c,index){
 const sector=c.sector||0,id=c.region+':'+sector+':quest-'+index,claimed=Boolean(c.missions?.[id]);
 const report=FIELD_REPORTS[c.region][sector];
 if(report.npc===index){
  const tasks=report.tasks.map(task=>objective(c,task,true)),done=tasks.every(task=>task.done);
  const bonusKey='research-bonus-'+c.region;
  const finishesDistrict=!claimed&&!c.missions?.[bonusKey]&&[0,1,2].filter(s=>s!==sector).every(s=>reportClaimed(c,c.region,s));
  const bonus=finishesDistrict?500+c.region*150:0,reward=300+c.region*120+bonus;
  const items={...report.items};if(bonus)items[2]=(items[2]||0)+3;
  const discs=bonus?{[DISTRICT_DISCS[c.region].research]:1}:{};
  return {...report,id,report:true,person:NPC_NAMES[report.npc],claimed,done,tasks,value:tasks.map(task=>task.name+' '+task.value).join(' · '),reward,items,bonus,discs};
 }
 const choices=[
  {name:'Field supplies',key:MATERIALS[(c.region+index)%6],target:4,description:'Collect supplies for the outpost.'},
  {name:'Wildlife survey',key:'captures',target:1,description:'Capture a companion in this district.'},
  {name:'Training exercise',key:'wins',target:2,description:'Win two field encounters.'},
  {name:'Elemental research',key:'reactions',target:1,description:'Trigger an elemental reaction during a duel.'}
 ];
 const task=choices[(index+c.region+sector)%choices.length];
 return {...objective(c,task),id,claimed,reward:180+c.region*90,items:{4:2}};
}
// Research, discoveries and station restoration contribute to campaign
// progression. Awards stop once a companion is well ahead of the region.
export function fieldXPPreview(c,fraction){
 const target=REGIONS[c.region].level+3;
 return c.team.reduce((sum,v)=>sum+fieldXPAmount(v,target,fraction),0);
}
function fieldXPAmount(v,target,fraction){
 if(v.level>=target||v.level>=100)return 0;
 const species=SPECIES.get(v.id),next=xpFor(species,v.level+1)-xpFor(species,v.level);
 const catchUp=1+Math.max(0,target-v.level-3)*.08;
 return Math.min(xpFor(species,target)-v.experience,Math.max(1,Math.round(next*fraction*catchUp)));
}
function awardFieldXP(c,fraction){
 let total=0;const target=REGIONS[c.region].level+3;
 for(const v of c.team){
  const xp=fieldXPAmount(v,target,fraction);
  if(xp>0){gainXP(c,v,xp);total+=xp;}
 }
 return total;
}
export function claimQuest(c,index){
 const q=sideQuest(c,index);if(!q.done||q.claimed)return false;
 c.missions??={};c.missions[q.id]=true;c.money+=q.reward;
 for(const [id,count] of Object.entries(q.items))c.inventory[id]=(c.inventory[id]||0)+count;
 giveMoveDiscs(c,q.discs);
 awardFieldXP(c,q.report?.65:.15);
 if(q.bonus)c.missions['research-bonus-'+c.region]=true;
 return true;
}
export function briefing(c){
 const data=CHAPTER_BRIEFINGS[c.region];
 const choice=c.missions?.['briefing-'+c.region];
 return {...data,choice:typeof choice==='string'?choice:null};
}
export function chooseBriefing(c,choice){
 if(!['research','logistics'].includes(choice)||c.missions?.['briefing-'+c.region])return false;
 c.missions??={};c.missions['briefing-'+c.region]=choice;
 const data=CHAPTER_BRIEFINGS[c.region];
 c.storyLog??={};c.storyLog[c.region]={...c.storyLog[c.region],briefing:data.text,approach:data[choice]};
 if(choice==='research'){c.inventory[4]=(c.inventory[4]||0)+3;c.inventory[1036]=(c.inventory[1036]||0)+1;}
 else {c.inventory[17]=(c.inventory[17]||0)+3;c.materials.food+=2;c.materials.water+=2;}
 return true;
}
export function getMission(c){
 const region=REGIONS[c.region],progress=[0,1,2].filter(i=>c.collected[c.region+':'+i+':beacon-'+i]||c.collected[c.region+':beacon-'+i]).length;
 const task=objective(c,TRIAL_TASKS[c.region]),won=c.medals.includes(c.region);
 return {title:region.chapter,description:story(c),progress,required:3,won,ready:progress>=3&&task.done,research:sideQuest(c,FIELD_REPORTS[c.region][c.sector||0].npc),tasks:[{name:'Recover survey beacons',done:progress>=3,value:progress+'/3'},task,{name:'Defeat the regional keeper',done:won}]};
}
const dialogues=[['Check terrain before you commit to a fight. Water carries electrical attacks further.','Use the supply post to prepare your team.'],['Your companion grows through training. Try different abilities and moves.','You can change your active companion before a match.'],['The terrain reacts to elemental attacks. Fire and water create steam, and ice can freeze streams.','Use your surroundings to win.'],['Capture a weakened opponent with a ball. Status conditions help.','Your field journal records every species you meet.'],['Collect wood, fiber and ore. Build a camp when the team is tired.','A shelter makes expeditions more sustainable.'],['Fast companions can dodge projectiles and capture power-ups.','Try the battle tower after some training.'],['Use Field Travel to call a companion when a survey route requires flight, swimming or digging.','Survey caches reward supplies and capture balls. Follow the route symbol to find the required mode.'],['Each regional keeper is studying a different element.','Collect three beacons to unlock their challenge.']];
const INTERIOR_DIALOGUE={
 clinic:['Welcome to the field clinic. Our exam rooms restore companions after hard battles.','Keep enough healing items for excursions beyond the station.'],
 shop:['Check the supply counter for balls, medicine and battle equipment.','The workbench at your camp can help make basic field supplies.'],
 tower:['The battle tower gets harder as you climb. Each floor tests a larger, stronger opposing team.','Prepare a balanced group and replenish supplies between trials.'],
 lab:['The research station maintains the expedition archive.','Complete the three local field reports in each district to earn the research bonus.']
};
export function travelSite(c,target){
 if(target==='enter'){
  if(c.inside||c.site||(c.sector||0)!==1)return false;
  c.site={floor:0,returnPosition:{...c.position},sequence:[]};
  c.position=siteSpawn(c.region,0);
 }else{
  if(!c.site)return false;
  if(target==='exit'&&c.site.floor===0){c.position=c.site.returnPosition;delete c.site;}
  else if(target==='down'&&c.site.floor===0){c.site.floor=1;c.position=siteSpawn(c.region,1);}
  else if(target==='up'&&c.site.floor===1){c.site.floor=0;c.position=siteSpawn(c.region,0,'below');}
  else return false;
 }
 delete c.encounterWalk;clearTravel(c);return true;
}
function interactSite(c,object){
 const site=SITES[c.region];
 if(object.kind==='site-gate')return {kind:'site-travel',target:object.target};
 if(!c.site)return null;
 if(object.kind==='site-landmark')return {kind:'message',title:object.name,text:object.note};
 if(object.kind==='site-clue')return {kind:'dialog',person:'Survey record',lines:[site.clue,'Find the two control panels in the lower chamber.']};
 if(object.kind==='site-switch'){
  if(c.missions?.[siteKey(c.region)])return {kind:'message',title:'Panel online',text:'The archive has been recovered.'};
  const sequence=c.site.sequence??=[];
  if(sequence.includes(object.name))return {kind:'message',title:'Panel online',text:'The control is already active.'};
  if(object.name!==site.order[sequence.length]){c.site.sequence=[];return {kind:'message',title:'Interlock reset',text:site.clue};}
  sequence.push(object.name);
  return {kind:'message',title:'Control activated',text:sequence.length===2?'The vault is unlocked.':object.name+' is online.'};
 }
 if(object.kind==='site-relic'){
  if(c.missions?.[siteKey(c.region)])return {kind:'message',title:site.relic,text:'The archive has already been documented.'};
  if(c.site.sequence?.length!==2)return {kind:'message',title:'Vault locked',text:site.clue};
  c.missions??={};c.missions[siteKey(c.region)]=true;
  const researchBonus=c.missions['briefing-'+c.region]==='research'?150+c.region*30:0;
  const reward=450+c.region*130+researchBonus;c.money+=reward;
  c.storyLog??={};c.storyLog[c.region]={...c.storyLog[c.region],archive:site.relic+' documented at '+site.name+'.'};c.inventory[3]=(c.inventory[3]||0)+3;
  const xp=awardFieldXP(c,1.15);
  return {kind:'message',title:site.relic+' recovered',text:'Archive documented · +'+reward+' credits · +3 Great Balls · +'+xp+' team EXP'};
 }
 return null;
}
export function useShore(c,map,action){
 const shore=shoreAt(map,c.position);if(!shore||c.travelMode!=='walk')return null;
 const ocean=shore.type===WATER_KIND.ocean,marsh=shore.type===WATER_KIND.marsh;
 if(action==='fish'){
  const seed=(regionSeed(c)+Math.imul((c.shoreCounter||0)+1,3187)+Math.floor(c.playtime||0))>>>0;
  c.shoreCounter=(c.shoreCounter||0)+1;
  c.shoreCooldown??={};const key=locationKey(c,'fish-'+shore.id);
  if((c.shoreCooldown[key]||0)>(c.playtime||0))return {kind:'message',title:'Wait for a bite',text:'Try another bank or return when the fish have settled.'};
  c.shoreCooldown[key]=(c.playtime||0)+12;
  const rng=random(seed),chance=ocean?(tideLevel(c.playtime)>.5?.85:.55):marsh?.65:.8;
  if(rng.next()>=chance*(shore.storm?.5:1))return {kind:'message',title:'No bite',text:'The water is quiet. Try fishing again elsewhere.'};
  const result=rollEncounter(c.region,c.sector||0,seed+17,c.finished,localEncounterConditions(c,map,shore.waterX,shore.waterY,ocean?'ocean':'freshwater'));
  if(!result)return null;
  const battle=beginWild(c,result.id,'random-shore-'+c.shoreCounter,{x:shore.waterX,y:shore.waterY,level:result.level,random:true});
  return battle?{kind:'battle',battle}:null;
 }
 if(action!=='collect')return null;
 if(!ocean&&!marsh&&shore.salinity>0)return {kind:'message',title:'Brackish water',text:'Collect freshwater farther upstream.'};
 if(shore.storm)return {kind:'message',title:'Rough surf',text:'Return to collect supplies after the storm.'};
 if(ocean&&tideLevel(c.playtime)>.5)return {kind:'message',title:'High tide',text:'The shells and stones are submerged. Return at low tide.'};
 if(ocean&&shore.cliff)return {kind:'message',title:'Rocky coast',text:'The cliff is too steep to collect beach supplies.'};
 const key=locationKey(c,'supply-'+shore.id);c.shoreCooldown??={};
 if((c.shoreCooldown[key]||0)>(c.playtime||0))return {kind:'message',title:'Bank surveyed',text:'Return later for more supplies.'};
 const material=ocean?'stone':marsh?'fiber':'water';c.materials[material]+=2;recordResource(c,material,2);
 c.shoreCooldown[key]=(c.playtime||0)+90;
 return {kind:'message',title:ocean?'Beachcombing':marsh?'Wetland plants':'Freshwater collected',text:'+2 '+material};
}
export function interact(c,object){if(!object)return null;if(object.kind==='trail-viewpoint'){
 const key=locationKey(c,object.id),first=!c.collected[key];
 if(first){c.collected[key]=true;c.money+=40;}
 return {kind:'message',title:object.name,text:(first?'Viewpoint documented · +40 credits':'Viewpoint already documented.')+(object.advisory?' '+object.advisory:'')};
}if(object.kind==='shore')return {kind:'shore',shore:object};if(object.kind.startsWith('site-'))return interactSite(c,object);const key=locationKey(c,object.id);if(object.trainer){if(c.collected[key])return {kind:'dialog',person:object.name,lines:['Good work. The trail ahead is yours to explore.']};if((c.sector||0)===2)return {kind:'rival-challenge',objectId:object.id,text:CHAPTER_BRIEFINGS[c.region].rival};return {kind:'battle',battle:beginRouteTrainer(c,object)};}if(object.kind==='environment-building')return {kind:'enter-interior',target:object.room};
 if(object.kind==='environment-prop'){
  const [title,description]=environmentInteraction(object.base);
  if(poweredEnvironmentProp(object.base)){
   c.environmentStates??={};
   c.environmentStates[key]=object.active===false;
   return {kind:'message',title,text:c.environmentStates[key]?'Machinery started.':'Machinery stopped.'};
  }
  return {kind:'message',title,text:description};
 }
 if(object.kind==='exit-interior')return {kind:'exit-interior'};if(!object.inside&&['clinic','shop','tower','lab'].includes(object.kind))return {kind:'enter-interior',target:object.kind};switch(object.kind){case 'cache':return claimSurveyCache(c,object);case 'gate':{if(object.regionTarget==null)return {kind:'gate',target:object.target};if(!regionUnlocked(c,object.regionTarget))return {kind:'message',title:'Road closed',text:'Complete this regional trial to unlock the next settlement.'};return {kind:'region-gate',region:object.regionTarget,target:object.target};}case 'structure':return {kind:'craft',title:'Field camp'};case 'resource':{if(resourceReadyAt(c,object)>(c.playtime||0))return null;c.collected[key]=(c.playtime||0)+RESOURCE_RENEWAL[object.material];const amount=object.yield??2;c.materials[object.material]+=amount;recordResource(c,object.material,amount);return {kind:'message',title:'Resource collected',text:`+${amount} ${object.material}`};}case 'beacon':{if(c.collected[key])return null;if((c.sector||0)===2)return {kind:'station',...STATION_TRIALS[c.region],id:object.id};c.collected[key]=true;c.money+=150;return {kind:'message',title:'Beacon recovered',text:'Survey data logged. +150 credits.'};}case 'wild':return null;case 'captain':{const m=getMission(c);if(!m.ready&&!m.won)return {kind:'dialog',person:'Field captain',lines:[REGIONS[c.region].intro,`${m.progress} of 3 survey beacons recovered.`,...m.tasks.filter(t=>!t.done).map(t=>t.name+' · '+(t.value||'Pending'))]};return {kind:'challenge',title:'Regional challenge',text:'The keeper is ready. Win the trial to unlock the next district.'};}case 'clinic':return {kind:'clinic',title:'Field clinic'};case 'shop':return {kind:'shop',title:'Supply post'};case 'camp':return {kind:'craft',title:'Campground'};case 'tower':return {kind:'tower',title:'Battle tower'};case 'lab':return {kind:'dialog',person:'Researcher',lines:['The field journal can store the traits of every captured species.','Shiny coloration, gender, ability and size are retained for each individual.']};case 'npc':{if(object.inside){
 const lines=object.visitor?['I am taking a break indoors.']:INTERIOR_DIALOGUE[c.inside?.kind]||
  ['Welcome to '+(ENV_ROOMS[c.inside?.kind]?.name||'the station')+'.','Explore the district and discover its routes and resources.'];
 return {kind:'dialog',person:object.name,role:object.role,lines:object.activity?[object.activity+'.',...lines]:lines};
}const q=sideQuest(c,object.index);const lines=q.report?[q.intro,q.name+' · '+q.value,q.claimed?q.ending:q.done?q.ending+(q.bonus?' District research completed: +'+q.bonus+' bonus credits and 3 Ultra Balls.':''):'Complete the reported objectives and return for your expedition reward.']:[story(c),...dialogues[object.index%dialogues.length],q.claimed?'Thank you for your help.':q.description+' '+q.value];return {kind:'dialog',person:object.name,role:object.role,lines,quest:q,index:object.index};}default:return null;}}
export function resolveStation(c,choice){
 const id='beacon-2',key=locationKey(c,id),station=STATION_TRIALS[c.region];
 if((c.sector||0)!==2||c.collected[key]||!Number.isInteger(choice)||!station.choices[choice])return {ok:false,text:'Station unavailable'};
 if(choice!==station.correct){c.survival.energy=Math.max(0,c.survival.energy-2);return {ok:false,text:station.hint};}
 c.collected[key]=true;c.money+=250;c.storyLog??={};c.storyLog[c.region]={...c.storyLog[c.region],station:station.result};
 const xp=awardFieldXP(c,.5);
 return {ok:true,text:station.result+' +'+xp+' team EXP.'};
}
export function chapterEnding(region){return CHAPTER_ENDS[region]||'';}
const MARKET_STOCK_IDS=new Set([39,40,41,81,82,83,84,85]);
const MARKET_LOCAL=[
 [39,85],[40,85],[81,83],[39,84],[40,82],[41,84],[41,81],[40,84],[41,83]
];
const MARKET_SEASON={spring:85,summer:82,autumn:81,winter:84};
export function marketSupply(c){
 const {day,season}=fieldCalendar(c.playtime);
 const weather=regionalWeather(c.seed,c.region,c.playtime);
 const event=ecologicalEvent(c.seed,c.region,c.playtime)?.id;
 return {day,local:MARKET_LOCAL[c.region]||[],seasonal:MARKET_SEASON[season],
  delayed:weather==='sandstorm'||weather==='snow'||event==='storm'||event==='flood'};
}
function limitedStock(c,id,supply){
 const local=supply.local.includes(id),seasonal=supply.seasonal===id;
 const capacity=local?3+Number(seasonal):seasonal&&!supply.delayed?2:1;
 const sold=c.marketSupply?.day===supply.day?c.marketSupply.sold?.[c.region+':'+id]||0:0;
 return {stock:Math.max(0,capacity-sold),local,seasonal};
}
function shopItem(id,c){
 const item=ITEMS.get(id),training=TRAINING_ITEMS[id]||FIELD_ITEMS[id];
 if(!item||training&&c&&(c.finished?9:c.medals.length)<training.unlock)return null;
 if(training)return {...item,cost:training.cost};
 if(c&&MARKET_STOCK_IDS.has(id)){
  const supply=marketSupply(c),{stock,local,seasonal}=limitedStock(c,id,supply);
  const price=local ? .9 : seasonal&&!supply.delayed ? .95 : 1;
  return {...item,cost:Math.round(item.cost*price),stock,regional:local,seasonal:!local&&seasonal&&!supply.delayed};
 }
 const seasonal={spring:[17,38],summer:[22,26],autumn:[18,41],winter:[19,27]};
 if(c&&seasonal[fieldCalendar(c.playtime).season].includes(id)&&item.cost>0)return {...item,cost:Math.round(item.cost*.85),seasonal:true};
 const specials=[[4,17],[79,17],[17,22],[449,26],[19,26],[21,26],[38,41],[18,27],[24,28]];
 if(c&&specials[c.region]?.includes(id)&&item.cost>0)return {...item,cost:Math.round(item.cost*.9),regional:true};
 return item;
}
export const shopItems=(c=null)=>[...new Set(SHOP_IDS)].map(id=>shopItem(id,c)).filter(Boolean);
export function buy(c,id,count=1){
 const item=shopItem(id,c);
 if(!item||!SHOP_IDS.includes(id)||count<1||!Number.isInteger(count)||c.money<item.cost*count||item.stock!==undefined&&count>item.stock)return false;
 c.money-=item.cost*count;
 c.inventory[id]=(c.inventory[id]||0)+count;
 if(item.stock!==undefined){
  const day=fieldCalendar(c.playtime).day,key=c.region+':'+id;
  if(c.marketSupply?.day!==day)c.marketSupply={day,sold:{}};
  c.marketSupply.sold[key]=(c.marketSupply.sold[key]||0)+count;
 }
 return true;
}
export function healTeam(c){for(const v of c.team){v.hp=calculateStats(SPECIES.get(v.id),v)[0];v.status=null;rememberMoves(v);for(const id of v.knownMoves)v.movePP[id]=MOVES.get(id).pp;v.pp=v.moves.map(id=>v.movePP[id]||0);}c.survival.energy=100;}
export function trainingOptions(c,id,index=0){
 const v=c.team[index];if(!v||Number(id)!==836)return [];
 return STAT_NAMES.slice(0,6).map((label,i)=>({value:i,label:label+' · IV '+v.iv[i]+(v.hyperTrained?.[i]?' (trained)':' → 31'),available:v.level>=50&&v.iv[i]<31&&!v.hyperTrained?.[i]}));
}
function trainWithItem(c,v,id,option){
 const training=TRAINING_ITEMS[id],species=SPECIES.get(v.id),oldMax=calculateStats(species,v)[0];
 if(training.kind==='berry'){
  if(v.ev[training.stat]===0&&v.friendship>=255)return false;
  v.ev[training.stat]=Math.max(0,v.ev[training.stat]-10);v.friendship=Math.min(255,(v.friendship||0)+10);
 }else if(training.kind==='mint'){
  if((v.mintNature??v.nature)===training.nature)return false;
  v.mintNature=training.nature;
 }else if(training.kind==='capsule'){
  const abilities=species.normalAbilities;
  if(abilities.length<2||v.ability===species.hiddenAbility)return false;
  v.ability=abilities[(abilities.indexOf(v.ability)+1)%abilities.length];
 }else if(training.kind==='patch'){
  if(!species.hiddenAbility)return false;
  v.ability=v.ability===species.hiddenAbility?species.normalAbilities[0]:species.hiddenAbility;
 }else{
  const choices=trainingOptions(c,836,c.team.indexOf(v)).filter(x=>x.available);
  if(!choices.length)return false;
  if(training.kind==='hyper'){
   const stat=option===undefined?choices.sort((a,b)=>v.iv[a.value]-v.iv[b.value])[0].value:Number(option);
   if(!choices.some(x=>x.value===stat))return false;
   v.hyperTrained=Array.from({length:6},(_,i)=>i===stat||Boolean(v.hyperTrained?.[i]));
  }else v.hyperTrained=Array.from({length:6},(_,i)=>v.iv[i]<31||Boolean(v.hyperTrained?.[i]));
 }
 const max=calculateStats(species,v)[0];if(v.hp>0)v.hp=Math.max(1,Math.min(max,v.hp+max-oldMax));
 return true;
}
export function useItem(c,id,index=0,option=undefined){
 const v=c.team[index];if(!v||!(c.inventory[id]>0))return false;
 const species=SPECIES.get(v.id),max=calculateStats(species,v)[0],healing={17:20,26:60,25:120,24:max,23:max};
 if(FIELD_ITEMS[id]){
  const effect=FIELD_ITEMS[id];
  if(c.fieldEffect?.mode===effect.mode&&c.fieldEffect.remaining>=effect.distance)return false;
  c.fieldEffect={mode:effect.mode,remaining:effect.distance};
 }else if(TRAINING_ITEMS[id]){if(!trainWithItem(c,v,id,option))return false;}
 else if(HELD_ITEMS.includes(id)){if(v.held)c.inventory[v.held]=(c.inventory[v.held]||0)+1;v.held=id;}
 else if(id in healing){if(v.hp<=0||v.hp>=max&&!(id===23&&v.status))return false;v.hp=Math.min(max,v.hp+healing[id]);if(id===23)v.status=null;}
 else if([28,29].includes(id)){if(v.hp>0)return false;v.hp=id===29?max:Math.floor(max*.5);v.status=null;}
 else if([18,19,20,21,22,27].includes(id)){const expected={18:'poison',19:'burn',20:'freeze',21:'sleep',22:'paralysis'};if(!v.status||id!==27&&v.status!==expected[id])return false;v.status=null;}
 else if([38,39,40,41].includes(id)){v.pp=v.moves.map((m,i)=>Math.min(MOVES.get(m).pp,v.pp[i]+([39,41].includes(id)?99:10)));rememberMoves(v);}
 else if(id===50){if(v.level>=100)return false;gainXP(c,v,xpFor(species,v.level+1)-v.experience);}
 else if([45,46,47,48,49,52].includes(id)){const stat={45:0,46:1,47:2,49:3,52:4,48:5}[id],amount=Math.min(10,252-v.ev[stat],510-v.ev.reduce((a,b)=>a+b,0));if(amount<=0)return false;v.ev[stat]+=amount;if(v.hp>0)v.hp=Math.min(calculateStats(species,v)[0],v.hp+Math.max(0,calculateStats(species,v)[0]-max));}
 else{const evolution=evolutionOptions(c,v.uid).find(e=>e.ready&&e.item===id);return Boolean(evolution&&evolveCompanion(c,v.uid,evolution.target));}
 c.inventory[id]--;return true;
}
export function unequipItem(c,index=0){
 const v=c.team[index];if(!v?.held)return false;
 c.inventory[v.held]=(c.inventory[v.held]||0)+1;v.held=null;return true;
}
export function hasStructure(c,id,near=false){
 return (!near||!c.site)&&(c.structures||[]).some(s=>s.id===id&&s.region===c.region&&s.sector===(c.sector||0)&&(!near||Math.hypot(s.x-c.position.x,s.y-c.position.y)<=4));
}
export function findBuildSite(c,map=makeWorld(c)){
 if(c.inside||c.site)return null;
 const cx=Math.floor(c.position.x),cy=Math.floor(c.position.y),candidates=[];
 for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
  const x=cx+dx,y=cy+dy,d=Math.hypot(x+.5-c.position.x,y+.5-c.position.y);
  if(d<1.15||d>3.8||x<2||y<3||x>=map.width-2||y>=map.height-2)continue;
  if(['water','deep','lava','bridge','wall'].includes(cellAt(map,x+.5,y+.5))||!fieldPassable(map,x+.5,y+.5)||!fieldPassable(map,x+.5,y-.5))continue;
  if(map.surveySite&&Math.max(Math.abs(map.surveySite.x-x),Math.abs(map.surveySite.y-y))<=4)continue;
  if([...residentObjects(map),...entitiesNear(map,x,y,2)].some(o=>Math.hypot(o.x-x,o.y-y)<1.8)||map.features.some(f=>['tree','stone','pillar'].includes(f.kind)&&Math.hypot(f.x-x,f.y-y)<1.2))continue;
  candidates.push({x,y,d});
 }
 candidates.sort((a,b)=>a.d-b.d||a.y-b.y||a.x-b.x);return candidates[0]||null;
}
export function canCraft(c,id){
 const recipe=RECIPES.find(r=>r.id===id);
 return recipe&&!c.inside&&!c.site&&!hasStructure(c,id)&&(!recipe.requires||hasStructure(c,recipe.requires,true))&&Object.entries(recipe.cost).every(([k,n])=>(c.materials[k]||0)>=n);
}
export function craft(c,id){
 const recipe=RECIPES.find(r=>r.id===id);if(!recipe||!canCraft(c,id))return false;const site=!recipe.item&&!recipe.ration?findBuildSite(c):null;if(!recipe.item&&!recipe.ration&&!site)return false;
 recordProgress(c,'crafts');for(const [k,n] of Object.entries(recipe.cost))c.materials[k]-=n;
 if(recipe.item)c.inventory[recipe.item]=(c.inventory[recipe.item]||0)+1;
 else if(recipe.ration)c.survival.hunger=100;
 else{if(!c.built.includes(id))c.built.push(id);c.structures??=[];c.structures.push({id,name:recipe.name,region:c.region,sector:c.sector||0,x:site.x,y:site.y});}
 return true;
}
export function consume(c,kind){const k=kind==='water'?'water':'food';if(c.materials[k]<1)return false;c.materials[k]--;c.survival[k==='water'?'thirst':'hunger']=100;return true;}
export function rest(c){if(!hasStructure(c,'camp',true))return false;c.survival.energy=100;if(hasStructure(c,'collector',true))c.materials.water+=2;recordProgress(c,'rests');healTeam(c);return true;}
// Only native mobility or an equipped field power enables assistance. The
// broader combat capability catalog still applies inside the arena.
const FIELD_TYPE={swim:11,dig:5,fly:3},FIELD_POWER={swim:'surf',dig:'dig',fly:'fly'};
const LEVITATING_SPECIES=new Set([92,93,94,109,110,137,150]);
function canAssist(v,mode){
 if(v.hp<=0||!FIELD_TYPE[mode])return false;
 const species=SPECIES.get(v.id);
 return species.types.includes(FIELD_TYPE[mode])||
  mode==='fly'&&LEVITATING_SPECIES.has(v.id)||
  v.moves.some(id=>MOVES.get(id)?.slug===FIELD_POWER[mode]);
}
export function travelCompanion(c){
 if(!SURVEY_MODES.includes(c.travelMode))return null;
 return c.team.find(v=>v.uid===c.travelUid&&canAssist(v,c.travelMode))||c.team.find(v=>canAssist(v,c.travelMode))||null;
}
export function travelOptions(c,map){
 const options=[{mode:'walk',companion:null}];
 if(c.inside||c.site)return options;
 const {x,y}=c.position,nw=[[0,0],[1,0],[-1,0],[0,1],[0,-1]];
 const nearWater=nw.some(([dx,dy])=>['water','deep'].includes(cellAt(map,x+dx,y+dy)));
 for(const mode of SURVEY_MODES){
  if(mode==='swim'&&(!nearWater||shoreAt(map,c.position)?.cliff))continue;
  const companion=c.team.find(v=>canAssist(v,mode));
  if(companion)options.push({mode,companion});
 }
 return options;
}
export function fieldPassable(map,x,y,mode='walk'){
 const ix=Math.floor(x),iy=Math.floor(y),index=iy*map.width+ix;
 if(ix<1||iy<1||ix>=map.width-1||iy>=map.height-1||map.blocked?.[index])return false;
 const barrier=map.fieldBarrier?.[index];
 if(barrier&&SURVEY_MODES[barrier-1]!==mode)return false;
 const tile=cellAt(map,x,y);
 if(mode==='walk'&&(isWater(tile)||tile==='lava'))return false;
 if(mode==='dig'&&['water','deep','lava'].includes(tile))return false;
 if(mode==='swim'&&tile==='lava')return false;
 return passable(map,x,y,mode);
}
function dismount(c,map){
 if(!fieldPassable(map,c.position.x,c.position.y)){
  const cx=Math.floor(c.position.x),cy=Math.floor(c.position.y);
  let best=null;
  for(let radius=1;radius<=Math.max(map.width,map.height)&&!best;radius++){
   for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
    if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
    const x=cx+dx+.5,y=cy+dy+.5;
    if(!fieldPassable(map,x,y))continue;
    const distance=Math.hypot(x-c.position.x,y-c.position.y);
    if(!best||distance<best.distance)best={x,y,distance};
   }
  }
  c.position=best?{x:best.x,y:best.y}:{x:6,y:16};
 }
 clearTravel(c);
}
export function setTravelMode(c,map,mode){
 if(mode==='walk'){dismount(c,map);return true;}
 if(c.inside||c.site||!SURVEY_MODES.includes(mode)||c.survival.energy<5)return false;
 if(c.travelMode===mode&&travelCompanion(c))return true;
 const option=travelOptions(c,map).find(o=>o.mode===mode);
 if(!option)return false;
 if(c.travelMode&&c.travelMode!=='walk'){dismount(c,map);}
 if(!travelOptions(c,map).some(o=>o.mode===mode))return false;
 c.travelUid=option.companion.uid;c.travelMode=c.displayMode=mode;
 c.travelModeTime=mode==='swim'?25:mode==='fly'?13:16;c.survival.energy-=4;
 return true;
}
export function toggleTravelMode(c,map){
 const options=travelOptions(c,map),current=c.travelMode||'walk';
 const index=options.findIndex(o=>o.mode===current);
 const mode=options[(index+1)%options.length].mode;
 return mode!==current&&setTravelMode(c,map,mode);
}
const WALK_SPEED={grass:1,path:1.12,bridge:1.05,forest:.85,rock:.78,sand:.8,mud:.65,ice:.7,water:.55};
export function travel(c,map,dx,dy,dt,{running=false}={}){
 c.travelModeTime=Math.max(0,(c.travelModeTime||0)-dt);
 if(c.travelMode&&c.travelMode!=='walk'){
  if(!c.travelModeTime||c.inside||!travelCompanion(c)||c.survival.energy<=0)dismount(c,map);
 }else if(!fieldPassable(map,c.position.x,c.position.y)){dismount(c,map);}
 const mode=c.travelMode||'walk',tile=cellAt(map,c.position.x,c.position.y),l=Math.hypot(dx,dy);
 const sprint=Boolean(running&&l&&mode==='walk'&&c.survival.energy>10),startX=c.position.x,startY=c.position.y;
 c.displayMode=mode;
 const movement=mode==='fly'?1.55:mode==='dig'?1.05:mode==='swim'&&['water','deep'].includes(tile)?1.3:WALK_SPEED[tile]||1;
 const index=Math.floor(c.position.y)*map.width+Math.floor(c.position.x),hydro=map.hydrology;
 const flow=mode==='swim'?(hydro?.flowStrength[index]||0)*.008:0;
 if(l||flow){
  const companion=travelCompanion(c),agility=companion?.id?(.8+clamp(SPECIES.get(companion.id).stats[5],20,140)/250):1;
  const trailCondition=mode==='walk'?map.secondaryTrail?.conditions[index]:0;
  const speed=l?4.6*movement*(trailCondition ? .78 : 1)*agility*(sprint?1.5:1)*(c.survival.energy<20?.62:1)*(c.survival.hunger<15?.8:1)*(c.survival.thirst<15?.8:1)/l:0;
  const x=c.position.x+(dx*speed+flow*(hydro?.flowX[index]||0))*dt,y=c.position.y+(dy*speed+flow*(hydro?.flowY[index]||0))*dt;
  // Characters occupy a small ground footprint. Sliding around an NPC
  // remains possible, including when loading a save directly on their tile.
  const people=mode==='walk'?residentObjects(map).filter(o=>!o.indoors&&(o.kind==='npc'||o.inside)):[];
  const canStep=(nx,ny)=>(l||isWater(cellAt(map,nx,ny)))&&fieldPassable(map,nx,ny,mode)&&people.every(o=>{
   const distance=Math.hypot(nx-o.x,ny-o.y);
   return distance>=.72||distance>Math.hypot(c.position.x-o.x,c.position.y-o.y);
  });
  if(canStep(x,c.position.y))c.position.x=x;
  if(canStep(c.position.x,y))c.position.y=y;
 }
 const sprinting=sprint&&(startX!==c.position.x||startY!==c.position.y);
 const exposure=hasStructure(c,'shelter',true)?.5:1,effort=l?1:.25;
 c.survival.hunger=clamp(c.survival.hunger-dt*.12*effort*(sprinting?1.65:1),0,100);
 const drought=map.weather==='sun'?.6:map.weather==='sandstorm'?.35:0;
 c.survival.thirst=clamp(c.survival.thirst-dt*.18*effort*(sprinting?1.6:1)*(1+drought*exposure),0,100);
 const waterType=map.hydrology?.kind[Math.floor(c.position.y)*map.width+Math.floor(c.position.x)];
 const assistance=mode==='walk'?1:mode==='swim'?(waterType===WATER_KIND.ocean?2.1:waterType===WATER_KIND.river?1.65:1.35):2;
 const cold=map.weather==='snow'?.25:map.weather==='rain'?.12:0;
 c.survival.energy=clamp(c.survival.energy-dt*.19*exposure*effort*assistance*(sprinting?3.1:1)*(1+cold*exposure),0,100);
 c.playtime+=dt;
 // Exposure depletes the explorer's supplies; ordinary walking never harms
 // the team's health. At zero food or water a rescue returns the explorer home.
 if(c.survival.thirst===0||c.survival.hunger===0){
  const cost=Math.min(c.money,150+c.region*50);c.money-=cost;c.rescues=(c.rescues||0)+1;
  c.sector=0;c.inside=null;delete c.site;c.position={x:6,y:16};clearTravel(c);
  healTeam(c);c.survival.hunger=Math.max(35,c.survival.hunger);c.survival.thirst=Math.max(35,c.survival.thirst);
  return {rescued:true,cost,running:false};
 }
 const encounter=advanceEncounter(c,map,Math.hypot(c.position.x-startX,c.position.y-startY));
 return {running:sprinting,encounter};
}
function claimSurveyCache(c,object){
 const key=locationKey(c,object.id);
 if(c.collected[key])return null;
 if(c.travelMode!==object.mode||!travelCompanion(c)||Math.hypot(c.position.x-object.x,c.position.y-object.y)>2)
  return {kind:'message',title:'Special route',text:'Bring a companion who can '+object.mode+' and approach the cache using F.'};
 const rewards={swim:{water:6,food:3},dig:{ore:6,stone:4},fly:{fiber:6,food:3}};
 const supplies=rewards[object.mode];
 for(const [material,amount] of Object.entries(supplies)){
  c.materials[material]+=amount;
  recordResource(c,material,amount);
 }
 const credits=250+c.region*100;
 c.money+=credits;c.inventory[3]=(c.inventory[3]||0)+2;
 c.collected[key]=true;
 return {kind:'message',title:'Survey cache recovered',text:Object.entries(supplies).map(([name,n])=>'+'+n+' '+name).join(', ')+' · +2 Great Balls · +'+credits+' credits'};
}
export function explorationProgress(c){
 const byMode=Object.fromEntries(SURVEY_MODES.map(mode=>[mode,0]));
 for(let region=0;region<REGIONS.length;region++)for(let sector=0;sector<3;sector++)
  if(c.collected[region+':'+sector+':survey-cache'])byMode[SURVEY_MODES[(region+sector)%3]]++;
 return {found:Object.values(byMode).reduce((a,b)=>a+b,0),total:REGIONS.length*3,byMode};
}
function activeTeam(c){const team=c.team.filter(v=>v.hp>0);for(const v of team)rememberMoves(v);return team;}
const ENCOUNTER_ARENAS={grass:'meadow',forest:'marsh',mud:'marsh',sand:'coast',water:'coast',deep:'coast',rock:'crag',lava:'volcano',ice:'frost'};
export function beginWild(c,id,objectId,object=null,encounterMap=null){
 const team=activeTeam(c);if(!team.length)return null;
 const region=REGIONS[c.region],map=encounterMap||makeWorld(c);
 const encounter=object||residentObjects(map).find(o=>o.id===objectId&&o.kind==='wild')||map.objects.find(o=>o.id===objectId&&o.kind==='wild');
 const terrain=encounter?cellAt(map,encounter.x,encounter.y):null;
 const arena=ENCOUNTER_ARENAS[terrain]||region.arena;
 const seed=regionSeed(c)+1009*(++c.encounterCounter);
 const species=SPECIES.get(id),residentLevel=Math.max(3,region.level-3+(seed%5));
 const trackedLevel=encounter?.tracked?Math.min(75,Math.floor(Math.max(...team.map(v=>v.level))*.85)+(seed%5)):residentLevel;
 const wild=makeCampaignIndividual(id,encounter?.level??Math.max(residentLevel,trackedLevel,c.finished&&species.legendary?55:3),seed);
 c.dex[id]={...(c.dex[id]||{}),seen:true};
 const battle=createBattle({teams:[team,[wild]],arena,weather:map.weather,seed,mode:'solo',size:'compact',limit:90});
 const parcel=encounter&&habitatParcelAt(map,encounter.x,encounter.y);
 battle.context={kind:'wild',objectId,terrain,parcelKey:parcel?.key};
 return battle;
}
export function beginRouteTrainer(c,object){
 const team=activeTeam(c);if(!team.length||!object?.trainer||c.collected[locationKey(c,object.id)])return null;
 const seed=regionSeed(c)+Math.imul(++c.encounterCounter,1013)+object.index*883;
 const count=Math.min(3,1+Math.floor(c.region/3)+Number((c.sector||0)===2&&c.region>0));
 const rivals=Array.from({length:count},(_,i)=>{
  const row=rollEncounter(c.region,c.sector||0,regionSeed(c)+object.index*617+i*397+17,c.finished);
  const level=Math.min(100,Math.max(row.level,REGIONS[c.region].level-2)+Number((c.sector||0)===2));
  return makeCampaignIndividual(row.id,level,seed+i);
 });
 for(const v of rivals)c.dex[v.id]={...(c.dex[v.id]||{}),seen:true};
 const battle=createBattle({teams:[team,rivals],arena:REGIONS[c.region].arena,seed,mode:'solo',limit:240});
 battle.context={kind:'trainer',objectId:object.id,trainer:object.name};
 return battle;
}
export function beginChallenge(c){const r=REGIONS[c.region];if(!getMission(c).ready&&!getMission(c).won||!activeTeam(c).length)return null;const seed=regionSeed(c)+2000+(++c.encounterCounter);const rivals=r.boss.map((id,i)=>makeCampaignIndividual(id,r.level+(i%3),seed+i));for(const v of rivals)c.dex[v.id]={...(c.dex[v.id]||{}),seen:true};const battle=createBattle({teams:[activeTeam(c),rivals],arena:r.arena,seed,mode:'solo',size:'guardian',limit:240});battle.context={kind:'challenge',region:c.region};return battle;}
export function beginTower(c){if(!activeTeam(c).length)return null;const seed=c.seed+0x739a+(c.tower+1)*7919,rng=random(seed);const level=Math.min(100,Math.max(...c.team.map(v=>v.level))+c.tower);const team=Array.from({length:Math.min(6,2+Math.floor(c.tower/3))},(_,i)=>makeIndividual(1+Math.floor(rng.next()*151),level,seed+i));const arena=REGIONS[(c.tower)%REGIONS.length].arena;const battle=createBattle({teams:[activeTeam(c),team],arena,seed,mode:'solo',limit:240});battle.context={kind:'tower'};return battle;}
function companionByUid(c,uid){return [...c.team,...c.storage].find(v=>v.uid===uid);}
function evolutionChoices(c,v){
 if(!v)return [];
 return SPECIES.get(v.id).evolutions.map(e=>{
  const item=e.trigger===2?2160:e.item||null,method=item?(e.trigger===2?'trade':'item'):e.friendship?'friendship':'level';
  const owned=item?c.inventory[item]||0:0;
  const requirement=item?ITEMS.get(item).name:e.friendship?'Friendship '+e.friendship:'Level '+e.level;
  const ready=item?owned>0:e.friendship?v.friendship>=e.friendship:e.level>0&&v.level>=e.level;
  return {target:e.to,method,requirement,ready,item,owned,level:e.level||0,friendship:e.friendship||0};
 });
}
export function evolutionOptions(c,uid){return evolutionChoices(c,companionByUid(c,uid));}
export function setEvolutionPaused(c,uid,paused){
 const v=companionByUid(c,uid);if(!v||!SPECIES.get(v.id).evolutions.length)return false;
 v.evolutionPaused=Boolean(paused);return true;
}
export function evolveCompanion(c,uid,target){
 const v=companionByUid(c,uid),choice=evolutionChoices(c,v).find(e=>e.target===Number(target)&&e.ready);
 if(!choice)return false;
 if(choice.item)c.inventory[choice.item]--;
 evolveIndividual(c,v,choice.target);return true;
}
export function evolveIndividual(c,v,target){
 const prevSpecies=SPECIES.get(v.id),nextSpecies=SPECIES.get(target),old=calculateStats(prevSpecies,v)[0];
 rememberMoves(v);const hidden=prevSpecies.hiddenAbility===v.ability,abilitySlot=prevSpecies.normalAbilities.indexOf(v.ability),oldMoves=[...v.moves];v.id=target;
 const max=calculateStats(nextSpecies,v)[0];v.hp=v.hp>0?Math.max(1,Math.min(max,v.hp+max-old)):0;
 v.ability=hidden&&nextSpecies.hiddenAbility?nextSpecies.hiddenAbility:nextSpecies.normalAbilities[abilitySlot]||nextSpecies.normalAbilities[0]||0;
 // Moves learned before evolution stay available; additional powers fill empty slots.
 rememberMoves(v);const natural=naturalMoveIds(v);
 const learned=[...new Set([...oldMoves,...defaultMoves(nextSpecies,v.level).filter(id=>natural.includes(id)),...natural])].filter(id=>MOVES.has(id)).slice(0,4);
 v.moves=learned;v.pp=learned.map(id=>v.movePP[id]);
 c.dex[target]={seen:true,caught:true,count:(c.dex[target]?.count||0)+1};
}
function gainXP(c,v,xp){const species=SPECIES.get(v.id);v.experience+=xp;let old=v.level;while(v.level<100&&v.experience>=xpFor(species,v.level+1))v.level++;rememberMoves(v);if(v.level>old){const prev=calculateStats(species,{...v,level:old})[0],now=calculateStats(species,v)[0];if(v.hp>0)v.hp=Math.min(now,v.hp+now-prev);for(const id of naturalMoveIds(v)){if(v.moves.length===4)break;if(!v.moves.includes(id)){v.moves.push(id);v.pp.push(v.movePP[id]);}}}v.friendship=Math.min(255,v.friendship+(v.ball===11?2:1));const e=!v.evolutionPaused&&evolutionChoices(c,v).find(e=>!e.item&&e.ready);if(e)evolveIndividual(c,v,e.target);}
// Base experience and level scaling follow the species data. The 2.4 expedition
// multiplier and shared reserve awards are tuned for a continuous campaign.
export function expeditionXP(recipient,rival,{trainer=false,capture=false,active=true}={}){
 const base=SPECIES.get(rival.id).baseExperience||64;
 const scaled=Math.pow((2*rival.level+10)/(rival.level+recipient.level+10),2.5);
 return Math.max(1,Math.floor(base*rival.level/7*scaled*(trainer?1.5:1)*(capture?.75:1)*(active?1:.8)*(recipient.held===208?1.5:1)*2.4*(1+rival.level/65)));
}
function awardXP(c,rivals,activeUid,trainer=false,capture=false){
 let total=0;
 for(const v of c.team.filter(v=>v.hp>0)){
  const n=rivals.reduce((xp,r)=>xp+expeditionXP(v,r,{trainer,capture,active:v.uid===activeUid}),0);
  if(!capture)for(const r of rivals){const ev=SPECIES.get(r.id).ev;for(let i=0;i<6;i++)v.ev[i]+=Math.max(0,Math.min(ev[i]||0,252-v.ev[i],510-v.ev.reduce((a,b)=>a+b,0)));}
  gainXP(c,v,n);total+=n;
 }
 return total;
}
function mergeBattleTeam(c,b){for(const v of battleTeam(b,0)){const original=c.team.find(x=>x.uid===v.uid);if(original){Object.assign(original,v);rememberMoves(original);}}}
export function catchWild(c,b,ballId=4){
 const chance=captureChance(c,b,ballId);if(!chance)return {ok:false,reason:'No valid capture ball'};
 const a=b.actors[1];c.inventory[ballId]--;
 if(b.rng.next()>chance)return {ok:false,reason:'The creature broke free',chance};
 const v={...battleTeam(b,1)[a.index],hp:Math.max(1,Math.round(a.hp)),status:a.status?.kind||null,ball:ballId};
 if(ballId===14){v.hp=a.maxHp;v.status=null;v.pp=v.moves.map(id=>MOVES.get(id).pp);}
 if(ballId===454)v.friendship=Math.max(v.friendship,150);if(ballId===11)v.friendship=Math.min(255,v.friendship+20);
 rememberMoves(v);
 mergeBattleTeam(c,b);b.context.capturedXP=awardXP(c,[v],b.actors[0].individual.uid,false,true);if(c.team.length<6)c.team.push(v);else c.storage.push(v);
 c.dex[v.id]={seen:true,caught:true,count:(c.dex[v.id]?.count||0)+1};c.captures++;recordProgress(c,'captures');if(b.context.parcelKey)recordWildCapture(c,v.id,{key:b.context.parcelKey});if(!b.context.objectId?.startsWith('random-'))c.collected[locationKey(c,b.context.objectId)]=true;b.winner=0;b.context.captured=true;
 if(Number(c.trackedSpecies)===v.id)clearTracker(c);
 return {ok:true,reason:'Captured '+SPECIES.get(v.id).name,chance};
}
export function completeBattle(c,b){if(b.context.completedResult)return b.context.completedResult;const result=applyBattleResult(c,b);b.context.completedResult=result;return result;}
function applyBattleResult(c,b){if(b.context?.captured)return {won:true,captured:true,reward:0,xp:b.context.capturedXP||0};if(b.context?.kind==='pvp')return {won:b.winner===0,reward:0};mergeBattleTeam(c,b);if(b.winner!==0){c.losses++;if(!activeTeam(c).length)healTeam(c);return {won:false,reward:0};}c.wins++;if(b.context.kind==='wild')recordProgress(c,'wins');if(b.context.kind==='trainer')recordProgress(c,'trainerWins');recordProgress(c,'reactions',Math.max(b.metrics?.reactions||0,b.events.filter(e=>e.type==='field'&&['shock','steam','frozen','wildfire','mud','toxic-smoke','growth','molten','heat-metal','toxic-water','toxic-growth','mist','dust','brittle','rubble','flood','hail-field','dispel'].includes(e.kind)).length),b.context.kind!=='tower');const mentor=b.context.kind==='challenge';let xp=awardXP(c,b.teams[1],b.actors[0].individual.uid,mentor||b.context.kind==='tower'||b.context.kind==='trainer');let reward=mentor?600+c.region*120:100+Math.floor(b.teams[1].reduce((n,r)=>n+r.level,0)*3);c.money+=reward;if(b.context.kind==='trainer'){
 c.collected[locationKey(c,b.context.objectId)]=true;
 if((c.sector||0)===2){c.storyLog??={};c.storyLog[c.region]={...c.storyLog[c.region],rival:CHAPTER_BRIEFINGS[c.region].rival+' You won the survey duel.'};}
 if(c.missions?.['briefing-'+c.region]==='logistics'&&!c.missions?.['logistics-delivery-'+c.region]){
  c.missions['logistics-delivery-'+c.region]=true;const bonus=150+c.region*30;c.money+=bonus;reward+=bonus;
 }
}if(b.context.kind==='wild'&&!b.context.objectId?.startsWith('random-'))c.collected[locationKey(c,b.context.objectId)]=true;if(mentor&&!c.medals.includes(c.region)){xp+=awardFieldXP(c,.9);c.medals.push(c.region);c.medals.sort((a,b)=>a-b);c.chapter=c.medals.length;const bonus=[15,6,452,449,453,617,451,454,1][c.region];c.inventory[bonus]=(c.inventory[bonus]||0)+(bonus===1?1:2);c.storyLog??={};c.storyLog[c.region]={...c.storyLog[c.region],ending:CHAPTER_ENDS[c.region]};if(c.region===8)c.finished=true;}if(b.context.kind==='tower')c.tower++;let pickup=null;if(c.team.some(v=>v.ability===53&&v.hp>0)&&b.rng.next()<.3){pickup=[17,38,4,132][Math.floor(b.rng.next()*4)];c.inventory[pickup]=(c.inventory[pickup]||0)+1;}return {won:true,reward,xp,pickup,medal:mentor,ending:mentor?CHAPTER_ENDS[c.region]:null,champion:mentor&&c.region===8};}
export function retreatBattle(c,b){
 if(b.context?.kind==='wild'&&b.actors[0].individual.ability===50){mergeBattleTeam(c,b);b.winner=1;return {escaped:true};}
 b.winner=1;completeBattle(c,b);return {escaped:false};
}
export function equipMove(c,uid,slot,id){const v=c.team.find(p=>p.uid===uid);id=Number(id);if(!v||!Number.isInteger(slot)||slot<0||slot>3||slot>v.moves.length||!rememberMoves(v).includes(id)||v.moves.includes(id))return false;v.moves[slot]=id;v.pp[slot]=v.movePP[id];return true;}
export function moveToStorage(c,uid){if(c.team.length<=1)return false;const i=c.team.findIndex(v=>v.uid===uid);if(i<0)return false;c.storage.push(c.team.splice(i,1)[0]);return true;}
export function moveToTeam(c,uid){if(c.team.length>=6)return false;const i=c.storage.findIndex(v=>v.uid===uid);if(i<0)return false;c.team.push(c.storage.splice(i,1)[0]);return true;}
