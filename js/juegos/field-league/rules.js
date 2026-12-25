import {ORIGINAL_TECHNIQUES,originalTechniquesFor} from './original-techniques.js';
import {TACTICAL_PROFILES} from './tactical-profiles.js';
import data from './data.js';
import {TYPE_BOOST} from './held-items.js';
export const SPECIES=new Map(data.species.map(s=>[s.id,s]));
export const MOVES=new Map([...data.moves,...ORIGINAL_TECHNIQUES].map(m=>[m.id,m]));
export const ITEMS=new Map(data.items.map(i=>[i.id,i]));
export const TYPES=data.types;
export const ABILITIES=data.abilities;
export const COLORS=['','#a9ab9b','#d36449','#9d9ce8','#b06fca','#d5ad60','#a79c68','#a0bd4e','#8465ae','#9caeb7','#f57845','#52abe8','#71c65b','#efd65a','#e782ad','#8bdeee','#8581f5','#897174','#f4a8d2'];
export const STAT_NAMES=['HP','Attack','Defense','Sp. Attack','Sp. Defense','Speed','Accuracy','Evasion'];
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
// Estimate the horizontal body radius in metres from height and bulk.
// Long species can be many metres tall without blocking every narrow passage.
export function bodyRadius(species,size=1){return clamp(Math.min(species.height*.48,.12+.3*Math.cbrt(species.weight/8)),.12,1.15)*size;}
export function random(seed,offset=0){let a=((seed>>>0||1)+Math.imul(offset,0x6D2B79F5))>>>0;return {next(){a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;},get seed(){return a;}};}
export function xpFor(species,level){return data.growth[species.growth]?.[clamp(Math.floor(level),1,100)]??Math.floor(level**3);}
export function matchup(type,targets){return targets.reduce((n,t)=>n*(data.efficacy[type-1]?.[t-1]??100)/100,1);}
export function moveMatchup(move,targetTypes,ability=0){if(ability===113&&[1,2].includes(move.type))targetTypes=targetTypes.filter(t=>t!==8);if(move.slug==='freeze-dry')return targetTypes.reduce((m,t)=>m*(t===11?2:matchup(move.type,[t])),1);if(move.slug==='flying-press')return matchup(move.type,targetTypes)*matchup(3,targetTypes);return matchup(move.type,targetTypes);}
export function natureMultipliers(nature){const result=Array(6).fill(1);const up=Math.floor(nature/5)+1,down=(nature%5)+1;if(up!==down){result[up]=1.1;result[down]=.9;}return result;}
export function calculateStats(species,individual){const l=clamp(individual.level||5,1,100),n=natureMultipliers(individual.mintNature??individual.nature??0);return species.stats.map((v,i)=>{const raw=Math.floor((v*2+(individual.hyperTrained?.[i]?31:(individual.iv?.[i]||0))+Math.floor((individual.ev?.[i]||0)/4))*l/100);return i===0?raw+l+10:Math.floor((raw+5)*n[i]);});}
export function stageFactor(stage){return stage>=0?(2+stage)/2:2/(2-stage);}
export function availableMoves(species,level,{modern=true,tm=false,original=true}={}){
 const list=modern?species.learn:species.classicLearn;
 const learned=list.map(([id,levels])=>({move:MOVES.get(id),levels})).filter(({move,levels})=>move&&levels.some(l=>l>=0&&l<=level||tm&&l<0)).map(x=>x.move);
 return original?[...learned,...originalTechniquesFor(species,level)]:learned;
}
export function defaultMoves(species,level){
 const learned=availableMoves(species,level,{original:false});const ranked=[...learned].sort((a,b)=>scoreMove(b,species)-scoreMove(a,species));
 const pool=[];for(const m of ranked){if(pool.length===4)break;if(m.class===1&&pool.filter(x=>x.class===1).length>=1)continue;pool.push(m);}
 if(pool.length<4){for(const m of availableMoves(species,Math.min(100,level+5),{original:false})){if(!pool.some(x=>x.id===m.id))pool.push(m);if(pool.length===4)break;}}
 if(pool.length<4){for(const m of availableMoves(species,level,{tm:true,original:false}).sort((a,b)=>scoreMove(b,species)-scoreMove(a,species))){if(!pool.some(x=>x.id===m.id))pool.push(m);if(pool.length===4)break;}}
 return pool.slice(0,4).map(m=>m.id);
}
function scoreMove(m,s){return m.class===1?35+(m.healing?20:0)+(m.ailment!=='none'?12:0):(m.power||45)*(s.types.includes(m.type)?1.3:1)*(m.accuracy/100);}
export function makeIndividual(id,level=8,seed=1){const s=SPECIES.get(id);if(!s)throw Error('Unknown species');const rng=random(seed);const iv=Array.from({length:6},()=>Math.floor(rng.next()*32));const female=s.gender>=0&&rng.next()<s.gender/8;const moves=defaultMoves(s,level);const individual={id,uid:`${id}-${seed>>>0}`,level,experience:xpFor(s,level),iv,ev:[0,0,0,0,0,0],nature:Math.floor(rng.next()*25),gender:s.gender<0?'none':female?'female':'male',shiny:rng.next()<1/4096,size:.92+rng.next()*.16,ability:(s.classicAbilities.length?s.classicAbilities:s.abilities)[Math.floor(rng.next()*Math.max(1,(s.classicAbilities.length?s.classicAbilities:s.abilities).length))]||0,held:null,friendship:s.friendship,hp:0,moves,pp:moves.map(mid=>MOVES.get(mid).pp),status:null};individual.hp=calculateStats(s,individual)[0];return individual;}
export function capabilities(species){const t=species.types,has=(...v)=>t.some(x=>v.includes(x));const names=new Set(species.learn.map(([id])=>MOVES.get(id)?.slug));return {fly:has(3)||names.has('fly')||[92,93,94,109,110,137,150].includes(species.id),swim:has(11)||names.has('surf')||[143,149].includes(species.id),dig:has(5)||names.has('dig'),climb:has(7,6)||names.has('rock-climb')};}
const rangedTypes=new Set([10,11,12,13,14,15,16,18,4,8]);
const beam=/beam|ray|laser|cannon|hydro-pump|solar|flamethrower|thunderbolt|thunder-wave|water-gun|dragon-breath|aurora|power-gem/;
const area=/quake|magnitude|fissure|eruption|explosion|self-destruct|surf|discharge|blizzard|heat-wave|whirlpool|tornado|storm|hail|rain-dance|sandstorm|rock-slide|bulldoze|sludge-wave|psychic-noise/;
const leap=/fly|bounce|dig|dive|phantom-force|shadow-force|sky-attack|skull-bash|head-smash|giga-impact|final-gambit|quick-attack|extreme-speed|volt-tackle|flame-charge|u-turn|aqua-jet|body-slam|take-down|double-edge/;
const extended=/whip|lash|vine|tail|tongue|tentacle|bind|wrap/;
const soundMoves=new Set(['growl','roar','sing','supersonic','screech','snore','perish-song','heal-bell','uproar','hyper-voice','metal-sound','grass-whistle','howl','bug-buzz','chatter','round','echoed-voice','relic-song','snarl','noble-roar','disarming-voice','parting-shot','boomburst','confide','sparkling-aria','clanging-scales','clangorous-soul','overdrive','eerie-spell','torch-song','dragon-cheer','alluring-voice','psychic-noise']);
const windMoves=new Set(['gust','whirlwind','blizzard','aeroblast','icy-wind','sandstorm','twister','heat-wave','air-cutter','tailwind','hurricane','petal-blizzard','fairy-wind','springtide-storm','bleakwind-storm','wildbolt-storm','sandsear-storm']);
const hazardMoves=new Set(['spikes','stealth-rock','toxic-spikes','sticky-web']);
const rectified=new Map();
export function moveProfile(id,{tactical=true}={}){const cacheKey=tactical?id:-id;if(rectified.has(cacheKey))return rectified.get(cacheKey);const m=MOVES.get(id);if(!m)return null;if(m.original)return tactical?m:null;let shape='melee';if(m.class===1){shape=[4,7,12,13,14,6].includes(m.target)||m.healing||['protect','ingrain','silence'].includes(m.ailment)?'self':area.test(m.slug)?'area':'status';}else if(area.test(m.slug))shape='area';else if(leap.test(m.slug))shape='lunge';else if(extended.test(m.slug))shape='reach';else if(beam.test(m.slug))shape='beam';else if(['smack-down','thousand-arrows','pin-missile','twineedle','barrage','icicle-spear','rock-blast','bonemerang','metal-burst'].includes(m.slug))shape='projectile';else if(m.class===3||rangedTypes.has(m.type)&&/shot|bullet|ball|seed|spike|blast|wind|powder|sting|throw|shard|wave/.test(m.slug))shape='projectile';
 if(m.slug==='counter')shape='reach';
 if(m.slug==='bide')shape='beam';
 if(hazardMoves.has(m.slug))shape='status';
 const power=m.power||(m.class===1?0:45),range={melee:1.45,lunge:6,reach:3.6,beam:10,projectile:10,area:4.2,status:7,self:0}[shape];
 const preparation={ 'razor-wind':1.1,'skull-bash':1.25,'sky-attack':1.25,'solar-beam':1.35,'solar-blade':1.35,'meteor-beam':1.35,'focus-punch':1.05,'bide':1.7 }[m.slug]||0;
 const windup=preparation||clamp(.16+power/290-(m.priority||0)*.045+(shape==='area'?.21:0),.10,1.5);
 const recharge=m.effect===81?1.25:0;
 const expectedHits=m.slug==='uproar'?3:m.effect===28||m.slug==='raging-fury'?2.5:m.minHits===2&&m.maxHits===5?3.1:Math.max(1,(m.minHits+m.maxHits)/2);
 const effort=Math.min(200,power*expectedHits);
 const cooldown=m.slug==='bide'?3.8:clamp(.70+effort/36+(shape==='area'?.7:0)+(m.class===1?1.0:0)-(m.priority||0)*.15,.45,7);
 const fatigue=clamp(7+effort*.10+(shape==='lunge'?5:0),6,30);
 const p={...m,shape,range,windup,cooldown,fatigue,preparation,recharge,expectedHits,sound:soundMoves.has(m.slug),wind:windMoves.has(m.slug),speed:shape==='beam'?36:shape==='projectile'?13:0,radius:shape==='area'?3.1:shape==='beam'?.43:.48,body:shape==='self'||shape==='status'?'charge':shape==='lunge'||shape==='melee'?'strike':shape==='reach'?'swing':'shoot'};
 const proposed=TACTICAL_PROFILES[id];
 if(proposed){
  p.role=proposed.role;
  if(tactical){
   p.cooldown=proposed.cooldown;p.fatigue=proposed.focus;p.recovery=proposed.recovery;p.tacticalPotency=proposed.potency;
   if(!preparation)p.windup=proposed.windup;
   // Keep bespoke shapes for charge attacks, counters and delayed effects.
   if(m.class!==1&&!preparation&&proposed.role!=='Specialist'&&proposed.shape&&!hazardMoves.has(m.slug)){
    p.shape=proposed.shape;p.range=proposed.range;p.radius=proposed.radius;
    p.speed=proposed.velocity||({beam:36,projectile:13}[p.shape]||0);
    p.body=p.shape==='melee'||p.shape==='lunge'?'strike':p.shape==='reach'?'swing':'shoot';
   }
  }
 }
 rectified.set(cacheKey,p);return p;}

export const BASIC={id:0,name:'Basic attack',slug:'basic',type:1,power:28,pp:9999,accuracy:100,priority:0,class:2,shape:'melee',range:1.5,windup:.13,cooldown:.62,fatigue:3,radius:.65,body:'strike',ailment:'none',minHits:1,maxHits:1,statChanges:[]};
// The universal field command behaves differently by the current creature's element.
// Values are original real-time tuning; each profile shares the standard move engine.
const BASIC_TYPES={
 1:{name:'Tackle',shape:'melee',power:28,range:1.5,cooldown:.62},
 2:{name:'Jab',shape:'melee',power:30,range:1.55,cooldown:.58},
 3:{name:'Gust',shape:'projectile',power:22,range:5.5,speed:15,cooldown:.82},
 4:{name:'Toxic sting',shape:'projectile',power:22,range:4.3,speed:13,cooldown:.88},
 5:{name:'Ground pulse',shape:'area',power:25,range:2.6,radius:1.9,cooldown:1.08,windup:.28},
 6:{name:'Stone shard',shape:'projectile',power:29,range:5,speed:10,cooldown:1.05,windup:.22},
 7:{name:'Nip',shape:'melee',power:25,range:1.6,cooldown:.56},
 8:{name:'Wisp',shape:'projectile',power:24,range:5.5,speed:11,cooldown:.89},
 9:{name:'Metal strike',shape:'melee',power:31,range:1.6,cooldown:.82,windup:.2},
 10:{name:'Ember',shape:'projectile',power:23,range:5.2,speed:14,cooldown:.8},
 11:{name:'Water dart',shape:'projectile',power:22,range:5.8,speed:16,cooldown:.8},
 12:{name:'Vine flick',shape:'reach',power:25,range:2.8,cooldown:.84},
 13:{name:'Spark',shape:'beam',power:22,range:5.1,speed:26,cooldown:.85},
 14:{name:'Mind pulse',shape:'projectile',power:24,range:5.6,speed:12,cooldown:.94},
 15:{name:'Ice chip',shape:'projectile',power:23,range:5.5,speed:15,cooldown:.89},
 16:{name:'Dragon pulse',shape:'projectile',power:27,range:5.4,speed:13,cooldown:1.05},
 17:{name:'Shadow slash',shape:'lunge',power:24,range:2.5,cooldown:.94},
 18:{name:'Fairy spark',shape:'projectile',power:23,range:5.1,speed:14,cooldown:.84}
};
export function basicProfile(species){
 const type=species.types[0],profile=BASIC_TYPES[type]||BASIC_TYPES[1];
 const ranged=['projectile','beam'].includes(profile.shape);
 const heavy=species.weight>=200&&profile.shape==='melee';
 return {...BASIC,...profile,type,slug:'basic',wind:type===3,class:ranged&&[3,4,8,10,11,13,14,15,16,18].includes(type)?3:2,radius:profile.radius??(ranged?.38:.65),fatigue:heavy?5:3,
  windup:profile.windup??(heavy?.25:.15),body:ranged?'shoot':profile.shape==='reach'?'swing':'strike'};
}
export function damage(attacker,defender,move,rng,mod=1){const type=move.type,m=moveMatchup(move,defender.species.types,attacker.individual.ability);if(!m)return 0;const special=move.class===3;const attacking=move.slug==='body-press'?2:special?3:1,defending=special&&!['psyshock','psystrike','secret-sword'].includes(move.slug)?4:2;let attack=attacker.stats[attacking]*(defender.individual.ability===109?1:stageFactor(attacker.stages[attacking]))*(attacker.status?.kind==='burn'&&!special&&move.slug!=='facade'&&attacker.individual.ability!==62 ? .5 : 1);let defense=defender.stats[defending]*(attacker.individual.ability===109?1:stageFactor(defender.stages[defending]));if(defender.individual.ability===63&&defender.status&&!special)defense*=1.5;if(attacker.individual.ability===55&&!special)attack*=1.5;if(attacker.individual.held===(special?274:197))attack*=1.5;if(attacker.individual.held===213&&attacker.species.id===25)attack*=2;if(attacker.individual.held===235&&!special&&[104,105].includes(attacker.species.id))attack*=2;if(attacker.individual.held===(special?244:243))attack*=1.1;if(TYPE_BOOST[attacker.individual.held]===type)attack*=1.2;if(defender.individual.held===581&&defender.species.evolutions.length)defense*=1.5;if(defender.individual.held===683&&special)defense*=1.5;if([37,74].includes(attacker.individual.ability)&&!special)attack*=2;if(attacker.individual.ability===62&&attacker.status&&!special)attack*=1.5;if(attacker.individual.ability===89&&/punch|hammer|fist/.test(move.slug))attack*=1.2;if(attacker.individual.ability===120&&move.drain<0)attack*=1.2;if(attacker.individual.ability===79&&attacker.individual.gender!=='none'&&defender.individual.gender!=='none')attack*=attacker.individual.gender===defender.individual.gender?1.25:.75;const stab=attacker.species.types.includes(type)?(attacker.individual.ability===91?2:1.5):1;const variation=.85+rng.next()*.15;const critRate=(move.crit||0)+([209,303].includes(attacker.individual.held)?1:0)+(attacker.volatile?.['focus-energy']>0?2:0);const guaranteed=['storm-throw','frost-breath'].includes(move.slug)||attacker.volatile?.['laser-focus']>0;const critical=![4,75].includes(defender.individual.ability)&&(guaranteed||rng.next()<(critRate>=3?1:critRate===2?.5:critRate===1?.125:1/24))?(attacker.individual.ability===97?2.25:1.5):1;attacker.lastCritical=critical>1;const base=((2*attacker.level/5+2)*Math.max(1,move.power)*(attacker.individual.ability===101&&move.power<=60?1.5:1)*attack/Math.max(1,defense))/50+2;return Math.max(1,Math.floor(base*stab*m*(attacker.individual.ability===110&&m<1?2:1)*variation*critical*mod));}
export const AILMENT_SECONDS={sleep:4.5,paralysis:12,poison:18,burn:16,freeze:3.4,confusion:7,trap:4,'leech-seed':12,yawn:3,disable:4,torment:6,infatuation:5,nightmare:8,'heal-block':8,'perish-song':12,ingrain:10,silence:4,'tar-shot':8,embargo:6};
export function immuneStatus(types,kind){return kind==='burn'&&types.includes(10)||kind==='freeze'&&types.includes(15)||kind==='paralysis'&&types.includes(13)||kind==='poison'&&(types.includes(4)||types.includes(9))||kind==='leech-seed'&&types.includes(12);}
export function captureProbability(species,hp,max,status,ball=1){const bonus=status==='sleep'||status==='freeze'?2:status?1.5:1;return clamp((3*max-2*hp)*species.capture*ball*bonus/(3*max*255),.01,.98);}
