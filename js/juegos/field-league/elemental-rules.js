import {TYPES,matchup} from './rules.js';

export const ELEMENTAL_ENGINE_VERSION=5;
export const elementalEnabled=s=>s.tactical&&(s.mode!=='network'||s.engineVersion>=ELEMENTAL_ENGINE_VERSION);

// Explicit materials, including both arena and exploration floor families.
// Every type/material combination has an intentional result.
export const MATERIALS=['earth','vegetation','wood','stone','water','ice','fire','metal','sand','paving','fabric','air'];
const surfaceMaterial={
 grass:'vegetation',forest:'vegetation',mud:'earth',path:'earth',rock:'stone',wall:'stone',sand:'sand',
 water:'water',deep:'water',ice:'ice',snow:'ice',lava:'fire',bridge:'wood',woodfloor:'wood',tilefloor:'paving',carpet:'fabric',
 ruins:'stone',gravel:'stone',meadow:'vegetation',frostgrass:'ice',metal:'metal',air:'air'
};
export function materialForSurface(surface){return surfaceMaterial[surface]||'earth';}
const terrainRows={
 1:['dust',null,null,'rubble',null,null,null,null,'dust',null,null,null],
 2:['rubble',null,'rubble','rubble',null,'brittle',null,'metal-shards','dust','rubble',null,null],
 3:['dust','pollen','pollen','dust','mist','hail-field','wildfire','dust','dust',null,'dust','wind'],
 4:['toxic-growth','toxic-growth','toxic-growth',null,'toxic-water','toxic-water','toxic-smoke','corrosion','toxic-smoke','toxic-smoke','toxic-smoke','toxic-smoke'],
 5:['dust','root-patch','rubble','rubble','mud','mud','rubble','grounded','dust','rubble',null,'dust'],
 6:['rubble','rubble','rubble','rubble','mud','brittle','rubble','metal-shards','rubble','rubble',null,'rubble'],
 7:['sticky-web','sticky-web','sticky-web','sticky-web',null,'sticky-web',null,'sticky-web','sticky-web','sticky-web','sticky-web','sticky-web'],
 8:['shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist'],
 9:['metal-shards','metal-shards','rubble','metal-shards','metal-shards','brittle','heat-metal','metal-shards','metal-shards','metal-shards',null,'metal-shards'],
 10:['flame','wildfire','wildfire','molten','steam','steam','wildfire','heat-metal','flame','flame','wildfire','flame'],
 11:['mud','growth','wet','wet','flood','wet','steam','wet','mud','wet','wet','water-mist'],
 12:['growth','growth','growth','root-patch','growth','growth','flame','root-patch','growth','root-patch','growth','pollen'],
 13:['grounded','shock','shock','grounded','shock','shock','shock','shock','grounded','shock','shock','shock'],
 14:['distortion','distortion','distortion','distortion','distortion','distortion','distortion','distortion','distortion','distortion','distortion','distortion'],
 15:['frozen','frozen','frozen','brittle','frozen','frozen','steam','brittle','frozen','frozen','frozen','hail-field'],
 16:['fracture','pollen','rubble','fracture','mist','brittle','wildfire','metal-shards','dust','fracture','rubble','shockwave'],
 17:['shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist','shadow-mist'],
 18:['dispel','mending-circle','dispel','dispel','dispel','dispel','dispel','dispel','dispel','dispel','dispel','dispel']
};
export const TERRAIN_REACTIONS=Object.freeze(Object.fromEntries(Object.entries(terrainRows).map(([type,row])=>[type,Object.freeze(Object.fromEntries(MATERIALS.map((m,i)=>[m,row[i]])))])));
export const terrainReaction=(type,material)=>TERRAIN_REACTIONS[type]?.[material]??null;

// The rule matrix is symmetric; relative power and elemental effectiveness
// decide the survivor of a physical clash. Specific pairs create real fields.
const pairs=new Map(),key=(a,b)=>a<b?a+':'+b:b+':'+a;
function pair(a,b,mode,field=null){pairs.set(key(a,b),Object.freeze({mode,field}));}
for(const [a,b,field] of [
 [10,11,'steam'],[10,15,'steam'],[10,12,'wildfire'],[10,7,'wildfire'],[10,4,'toxic-smoke'],[10,3,'wildfire'],[10,6,'molten'],[10,9,'heat-metal'],
 [13,11,'shock'],[13,15,'shock'],[13,9,'shock'],[11,15,'frozen'],[11,5,'mud'],[11,6,'mud'],[11,12,'growth'],[11,4,'toxic-water'],
 [12,4,'toxic-growth'],[3,4,'toxic-smoke'],[3,11,'mist'],[3,5,'dust'],[3,15,'hail-field'],[15,9,'brittle'],[15,5,'frozen'],
 [2,6,'rubble'],[2,5,'rubble'],[18,17,'dispel'],[18,4,'dispel'],[18,8,'dispel'],[12,7,'sticky-web'],[9,6,'metal-shards'],
 [16,10,'wildfire'],[16,13,'shock'],[16,15,'hail-field'],[14,17,'shadow-mist'],[8,17,'shadow-mist'],[4,8,'toxic-smoke']
])pair(a,b,'field',field);
pair(13,5,'ground','grounded');pair(1,8,'pass');pair(2,8,'pass');pair(5,8,'pass');pair(6,8,'pass');
for(const type of [1,2,3,5,6,7,9])if(!pairs.has(key(type,14)))pair(type,14,'deflect');
for(const [type,field] of [[3,'wind'],[4,'toxic-smoke'],[5,'dust'],[6,'rubble'],[7,'sticky-web'],[8,'shadow-mist'],[9,'metal-shards'],[10,'wildfire'],[11,'flood'],[12,'growth'],[13,'shock'],[14,'distortion'],[15,'frozen'],[16,'shockwave'],[17,'shadow-mist'],[18,'dispel']])pair(type,type,'field',field);
const ordinary=Object.freeze({mode:'clash',field:null});
export const ATTACK_REACTIONS=Object.freeze(Object.fromEntries(Object.keys(TYPES).map(a=>[a,Object.freeze(Object.fromEntries(Object.keys(TYPES).map(b=>[b,pairs.get(key(Number(a),Number(b)))||ordinary])))])));
export function attackReaction(a,b){return ATTACK_REACTIONS[a]?.[b]||ordinary;}
export function clashPower(move,against,scale=1){
 return Math.max(1,move.tacticalPotency||move.power||20)*scale*Math.max(.55,Math.min(1.5,Math.sqrt(matchup(move.type,[against]))));
}
export function materialForObject(feature){
 if(MATERIALS.includes(feature.material))return feature.material;
 if(feature.kind==='tree'||feature.kind==='log'||feature.kind==='fence'||feature.kind==='bench')return 'wood';
 if(feature.kind==='stone')return 'stone';
 if(['tallgrass','flowers','tuft','fruit','burst','reveal'].includes(feature.kind))return 'vegetation';
 if(feature.kind==='metal')return 'metal';
 return 'paving';
}
export function objectReaction(type,material){
 const field=terrainReaction(type,material);
 const condition={wildfire:'burning',flame:'burning',wet:'soaked',growth:'overgrown','root-patch':'overgrown',frozen:'frozen',brittle:'frozen',shock:'charged','toxic-growth':'poisoned','toxic-water':'poisoned','toxic-smoke':'poisoned',corrosion:'corroded','heat-metal':'heated',molten:'heated','shadow-mist':'shadowed',dispel:'cleansed',distortion:'distorted','sticky-web':'webbed',rubble:'cracked',fracture:'cracked',dust:'dusty',pollen:'overgrown','metal-shards':'cracked'}[field]||null;
 const structural=material==='stone'||material==='metal'||material==='paving';
 const damage=type===10&&['wood','vegetation','fabric'].includes(material)?2.25:[2,5,6,9,16].includes(type)&&structural?1.6:type===11&&material==='stone'?.75:.8;
 return {field,condition,damage};
}
// Actor exposure is separate from the principal ailment slot, so wetness,
// heat, poison and frost can react to one another instead of overwriting HP.
export const EXPOSURES={
 1:{key:'staggered',duration:.35},2:{key:'staggered',duration:.65},3:{key:'gusted',duration:1.3},4:{key:'tainted',duration:4},
 5:{key:'dusty',duration:2.4},6:{key:'bruised',duration:2},7:{key:'webbed',duration:2.2},8:{key:'haunted',duration:3},
 9:{key:'bruised',duration:2.6},10:{key:'heated',duration:3},11:{key:'soaked',duration:4},12:{key:'entangled',duration:1.6},
 13:{key:'charged',duration:2.4},14:{key:'disoriented',duration:2},15:{key:'chilled',duration:3.2},16:{key:'staggered',duration:.85},
 17:{key:'shadowed',duration:2.8},18:{key:'purified',duration:2}
};
export function exposureSpeed(actor){
 const v=actor.volatile;
 return (v.entangled>0||v.webbed>0?.83:1)*(v.chilled>0&&!actor.species.types.includes(15)?.88:1)*(v.staggered>0?.92:1)*(v.gusted>0?.91:1);
}
export function exposureDamage(attacker,target,type){
 const a=attacker.volatile,b=target.volatile;
 let factor=1;
 if(b.soaked>0){if(type===13)factor*=1.25;if(type===10)factor*=.80;if(type===15)factor*=1.12;}
 if(b.heated>0&&type===11)factor*=1.12;
 if(b.bruised>0&&[1,2,6,9,16].includes(type))factor*=1.08;
 if(a.disoriented>0)factor*=.92;
 if(a.shadowed>0&&[1,2,3,7].includes(type))factor*=.94;
 return factor;
}
