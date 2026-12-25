import {SPECIES,MOVES,ITEMS,makeIndividual,calculateStats,random,availableMoves} from './rules.js';

// The field nursery uses the factual egg groups and genetics in the catalogue.
// Incubation distances and prices are tuned for exploration in real time.
export const EGG_GROUPS=['','Monster','Water I','Bug','Flying','Field','Fairy','Grass','Human-like','Water III','Mineral','Amorphous','Water II','Ditto','Dragon','Undiscovered'];
export const NURSERY_GEAR={
 206:{cost:900,description:'Passes the parent’s natural personality to its offspring.'},
 257:{cost:2200,description:'Increases inherited individual values from three to five.'},
 266:{cost:1200,stat:1,description:'Inherits this parent’s Attack IV.'},
 267:{cost:1200,stat:2,description:'Inherits this parent’s Defense IV.'},
 268:{cost:1200,stat:3,description:'Inherits this parent’s Special Attack IV.'},
 269:{cost:1200,stat:4,description:'Inherits this parent’s Special Defense IV.'},
 270:{cost:1200,stat:5,description:'Inherits this parent’s Speed IV.'},
 271:{cost:1200,stat:0,description:'Inherits this parent’s HP IV.'}
};
export const NURSERY_FEE=350,MAX_INCUBATORS=3;
const DITTO=132,UNDISCOVERED=15,HATCH_BOOST=new Set([40,49,243]);
const previousEvolution=new Map();
for(const s of SPECIES.values())for(const branch of s.evolutions)previousEvolution.set(branch.to,s.id);

function baseSpecies(id){
 // Some species gained pre-evolutions after the original regional catalogue.
 // Stop at the earliest species available in this particular region.
 while(previousEvolution.has(id))id=previousEvolution.get(id);
 return id;
}
function breedingParent(a,b){return a.id===DITTO?b:b.id===DITTO?a:a.gender==='female'?a:b;}
const owned=c=>[...(c.team||[]),...(c.storage||[])];
export function nurseryUnlocked(c){return Boolean(c.finished||(c.medals?.length||0)>=2);}
export function nurseryState(c){return c.nursery||{serial:0,hatched:0,eggs:[]};}
export function nurseryParents(c){return owned(c).filter(v=>SPECIES.has(v.id)&&!SPECIES.get(v.id).eggs.includes(UNDISCOVERED));}

export function breedCompatibility(a,b){
 if(!a||!b||a.uid===b.uid)return {ok:false,reason:'Choose two different companions.'};
 const sa=SPECIES.get(a.id),sb=SPECIES.get(b.id);
 if(!sa||!sb||sa.eggs.includes(UNDISCOVERED)||sb.eggs.includes(UNDISCOVERED))return {ok:false,reason:'This species cannot produce eggs.'};
 if(a.id===DITTO&&b.id===DITTO)return {ok:false,reason:'Two Ditto cannot produce eggs.'};
 if(a.id!==DITTO&&b.id!==DITTO){
  if(a.gender==='none'||b.gender==='none'||a.gender===b.gender)return {ok:false,reason:'This pair requires a different-gender companion or Ditto.'};
  if(!sa.eggs.some(group=>sb.eggs.includes(group)))return {ok:false,reason:'These companions share no compatible egg group.'};
 }
 const source=breedingParent(a,b),base=baseSpecies(source.id);
 const species=base===29||base===32?[29,32]:[base];
 const distance=Math.max(60,...species.map(id=>SPECIES.get(id).hatch*12));
 return {ok:true,species,distance,sourceUid:source.uid};
}
function gearAvailable(c,a,b){
 if(!Number.isInteger(a)||a<0||!Number.isInteger(b)||b<0)return false;
 if(a&&!NURSERY_GEAR[a]||b&&!NURSERY_GEAR[b])return false;
 for(const id of new Set([a,b].filter(Boolean)))if((c.inventory?.[id]||0)<Number(a===id)+Number(b===id))return false;
 return true;
}
export function nurseryPreview(c,uidA,uidB,gearA=0,gearB=0){
 const a=owned(c).find(v=>v.uid===uidA),b=owned(c).find(v=>v.uid===uidB),preview=breedCompatibility(a,b);
 if(!preview.ok)return preview;
 const equipment=[Number(gearA),Number(gearB)];
 if(!gearAvailable(c,...equipment))return {ok:false,reason:'The selected nursery equipment is unavailable.'};
 if(!nurseryUnlocked(c))return {ok:false,reason:'Earn two keeper medals to unlock the nursery.'};
 if(nurseryState(c).eggs.length>=MAX_INCUBATORS)return {ok:false,reason:'All incubators are occupied.'};
 if(c.money<NURSERY_FEE||!(c.materials?.food>=1))return {ok:false,reason:'One ration and '+NURSERY_FEE+' credits are required.'};
 return {...preview,ivCount:equipment.includes(257)?5:3,natureInherited:equipment.includes(206),gear:equipment};
}
export function buyNurseryGear(c,id){
 const item=NURSERY_GEAR[id];if(!nurseryUnlocked(c)||!item||c.money<item.cost)return false;
 c.money-=item.cost;c.inventory??={};c.inventory[id]=(c.inventory[id]||0)+1;return true;
}
function childSeed(c,serial,a,b){
 let seed=(c.seed^Math.imul(serial,0x9e3779b1))>>>0;
 // Stable across reloads and independent of the computer clock.
 for(const character of a.uid+'|'+b.uid)seed=Math.imul(seed^character.charCodeAt(0),16777619)>>>0;
 return seed||1;
}
const choose=(array,rng)=>array[Math.floor(rng.next()*array.length)];
function inheritIndividual(c,serial,a,b,preview){
 const rng=random(childSeed(c,serial,a,b)),id=choose(preview.species,rng),species=SPECIES.get(id);
 const parents=[a,b],gear=preview.gear,source=breedingParent(a,b),sourceSpecies=SPECIES.get(source.id);
 const offspring=makeIndividual(id,1,Math.floor(rng.next()*0x100000000));
 offspring.uid='nursery-'+(c.seed>>>0)+'-'+serial;
 const powerParents=gear.map((item,index)=>({index,stat:NURSERY_GEAR[item]?.stat})).filter(p=>Number.isInteger(p.stat));
 const inherited=new Set();
 if(powerParents.length){const chosen=choose(powerParents,rng);offspring.iv[chosen.stat]=parents[chosen.index].iv[chosen.stat];inherited.add(chosen.stat);}
 while(inherited.size<preview.ivCount){
  const stat=choose([0,1,2,3,4,5].filter(i=>!inherited.has(i)),rng);
  offspring.iv[stat]=choose(parents,rng).iv[stat];inherited.add(stat);
 }
 const natureParents=parents.filter((_,index)=>gear[index]===206);
 if(natureParents.length)offspring.nature=choose(natureParents,rng).nature;
 const regular=species.normalAbilities?.length?species.normalAbilities:species.classicAbilities;
 const abilitySlot=sourceSpecies.normalAbilities?.indexOf(source.ability)??-1;
 if(sourceSpecies.hiddenAbility===source.ability&&sourceSpecies.hiddenAbility&&species.hiddenAbility&&rng.next()<.6)offspring.ability=species.hiddenAbility;
 else if(abilitySlot>=0&&regular[abilitySlot]!=null&&rng.next()<.8)offspring.ability=regular[abilitySlot];
 else offspring.ability=choose(regular,rng)||0;
 const eggMoves=species.learn.filter(([,levels])=>levels.includes(-2)).map(([move])=>move);
 const eggInherited=[...new Set(parents.flatMap(v=>v.moves||[]).filter(move=>eggMoves.includes(move)&&MOVES.has(move)))];
 const natural=availableMoves(species,1).map(m=>m.id);
 offspring.knownMoves=[...new Set([...eggInherited,...natural])];
 offspring.moves=offspring.knownMoves.slice(0,4);offspring.pp=offspring.moves.map(move=>MOVES.get(move).pp);
 offspring.movePP=Object.fromEntries(offspring.knownMoves.map(move=>[move,MOVES.get(move).pp]));
 const ball=source.ball;
 offspring.ball=ball&&ball!==1&&ball!==16&&ITEMS.has(ball)?ball:4;
 offspring.hp=calculateStats(species,offspring)[0];
 return {offspring,inheritedIVs:[...inherited].sort((x,y)=>x-y),inheritedMoves:eggInherited};
}
export function startIncubation(c,uidA,uidB,gearA=0,gearB=0){
 const preview=nurseryPreview(c,uidA,uidB,gearA,gearB);if(!preview.ok)return preview;
 c.nursery??={serial:0,hatched:0,eggs:[]};
 const serial=(c.nursery.serial||0)+1,parents=owned(c),a=parents.find(v=>v.uid===uidA),b=parents.find(v=>v.uid===uidB);
 const genetics=inheritIndividual(c,serial,a,b,preview);
 const egg={id:serial,species:preview.species,distance:0,required:preview.distance,parents:[a.id,b.id],...genetics};
 // Commit the complete egg before the player resumes exploration. Reopening the
 // game or hatching a ready egg cannot reroll the inherited values.
 c.money-=NURSERY_FEE;c.materials.food--;c.nursery.serial=serial;c.nursery.eggs.push(egg);
 return {ok:true,id:egg.id};
}
export function nurseryWarmth(c){return (c.team||[]).some(v=>v.hp>0&&HATCH_BOOST.has(v.ability))?2:1;}
export function advanceNursery(c,distance){
 const eggs=c.nursery?.eggs;if(!eggs?.length||!(distance>0)||!Number.isFinite(distance))return [];
 const step=distance*nurseryWarmth(c),ready=[];
 for(const egg of eggs){
  if(egg.distance>=egg.required)continue;
  egg.distance=Math.min(egg.required,egg.distance+step);
  if(egg.distance>=egg.required)ready.push(egg.id);
 }
 return ready;
}
export function claimNurseryEgg(c,id){
 const nursery=c.nursery,index=nursery?.eggs.findIndex(egg=>egg.id===Number(id))??-1;
 if(index<0)return {ok:false};
 const egg=nursery.eggs[index],child=egg.offspring;
 if(egg.distance<egg.required||!child||!SPECIES.has(child.id))return {ok:false};
 // Guard old/retried saves against duplicating the same creature.
 if(owned(c).some(v=>v.uid===child.uid))return {ok:false};
 const toTeam=c.team.length<6;
 if(toTeam)c.team.push(child);else{c.storage??=[];c.storage.push(child);}
 c.dex??={};const entry=c.dex[child.id]||{};c.dex[child.id]={...entry,caught:true,seen:true,count:(entry.count||0)+1};
 nursery.eggs.splice(index,1);nursery.hatched=(nursery.hatched||0)+1;
 return {ok:true,creature:child,location:toTeam?'team':'storage',inheritedIVs:egg.inheritedIVs,inheritedMoves:egg.inheritedMoves};
}
