// Factual variable-power formulas adapted to the engine's continuous clock,
// with the same HP, mass, speed and stage relationships as the source games.
import {clamp,stageFactor,ITEMS} from './rules.js';
const speed=a=>Math.max(1,a.stats[5]*stageFactor(a.stages[5])*(a.status?.kind==='paralysis'?.5:1));
const hp=a=>a.hp/a.maxHp;
const stages=a=>a.stages.reduce((n,v)=>n+Math.max(0,v),0);
const weight=a=>Math.max(.1,a.species.weight*(a.individual.size||1)-(a.weightReduction||0));
const lowWeight=w=>w>=200?120:w>=100?100:w>=50?80:w>=25?60:w>=10?40:20;
const heavy=(a,b)=>{const r=weight(a)/weight(b);return r>=5?120:r>=4?100:r>=3?80:r>=2?60:40;};
const reversal=a=>{const p=hp(a);return p<=.04?200:p<=.10?150:p<=.20?100:p<=.35?80:p<=.70?40:20;};
const boost=(m,yes)=>m.power*(yes?2:1);
export const RETALIATION=new Set(['counter','mirror-coat','metal-burst']);
export const CHAIN_ATTACKS=new Set(['fury-cutter','rollout','ice-ball']);
export function revengeDamage(s,a,b,slug){
 const previous=a.lastDamage;
 if(!previous||previous.countered||s.time-previous.time>2.5||previous.source!==b.individual.uid||previous.spawnTick!==b.spawnTick)return 0;
 if(slug==='counter'&&previous.class!==2||slug==='mirror-coat'&&previous.class!==3)return 0;
 return Math.floor(previous.amount*(slug==='metal-burst'?1.5:2));
}
const formulas={
 'low-kick':(a,b)=>lowWeight(weight(b)),'grass-knot':(a,b)=>lowWeight(weight(b)),
 'heavy-slam':heavy,'heat-crash':heavy,
 'gyro-ball':(a,b)=>clamp(Math.floor(25*speed(b)/speed(a))+1,1,150),
 'electro-ball':(a,b)=>{const r=speed(a)/speed(b);return r>=4?150:r>=3?120:r>=2?80:r>=1?60:40;},
 'eruption':a=>Math.max(1,Math.floor(150*hp(a))),'water-spout':a=>Math.max(1,Math.floor(150*hp(a))),
 'flail':reversal,'reversal':reversal,'wring-out':(a,b)=>Math.max(1,Math.floor(120*hp(b))),
 'crush-grip':(a,b)=>Math.max(1,Math.floor(120*hp(b))),
 'hard-press':(a,b)=>Math.max(1,Math.floor(100*hp(b))),
 'spit-up':a=>100*(a.stockpile||0),
 'return':a=>Math.max(1,Math.floor((a.individual.friendship||0)/2.5)),
 'frustration':a=>Math.max(1,Math.floor((255-(a.individual.friendship||0))/2.5)),
 'stored-power':a=>20+20*stages(a),'power-trip':a=>20+20*stages(a),
 'punishment':(a,b)=>Math.min(200,60+20*stages(b)),
 'acrobatics':(a,b,m)=>boost(m,!a.individual.held),
 'hex':(a,b,m)=>boost(m,Boolean(b.status)),'venoshock':(a,b,m)=>boost(m,b.status?.kind==='poison'),
 'brine':(a,b,m)=>boost(m,hp(b)<=.5),'facade':(a,b,m)=>boost(m,['burn','poison','paralysis'].includes(a.status?.kind)),
 'wake-up-slap':(a,b,m)=>boost(m,b.status?.kind==='sleep'),'smelling-salts':(a,b,m)=>boost(m,b.status?.kind==='paralysis'),
 'payback':(a,b,m,s)=>boost(m,s.time-(a.lastDamage?.time??-99)<2),'revenge':(a,b,m,s)=>boost(m,s.time-(a.lastDamage?.time??-99)<2),
 'avalanche':(a,b,m,s)=>boost(m,s.time-(a.lastDamage?.time??-99)<2),'assurance':(a,b,m,s)=>boost(m,s.time-(b.lastDamage?.time??-99)<1.2),
 'lash-out':(a,b,m)=>boost(m,a.stages.some(v=>v<0)),
 'rising-voltage':(a,b,m,s)=>boost(m,s.terrain?.kind==='electric'&&b.mode!=='fly'),
 'expanding-force':(a,b,m,s)=>m.power*(s.terrain?.kind==='psychic'&&a.mode!=='fly'?1.5:1),
 'fling':a=>ITEMS.get(a.individual.held)?.fling||0,
 'knock-off':(a,b,m,s)=>m.power*(b.individual.held&&s.room?.kind!=='magic-room'?1.5:1),
 'trump-card':(a,b,m)=>{const pp=a.individual.pp[a.lastSlot-1]||0;return pp===0?200:pp===1?80:pp===2?60:pp===3?50:40;},
 'magnitude':(a,b,m,s)=>{const roll=s.rng.next()*100;return roll<5?10:roll<15?30:roll<35?50:roll<65?70:roll<85?90:roll<95?110:150;},
 'present':(a,b,m,s)=>[40,40,80,120][Math.floor(s.rng.next()*4)],
 'fury-cutter':(a,b,m,s)=>Math.min(160,m.power*2**Math.min(2,chainCount(s,a,m))),
 'rollout':(a,b,m,s)=>Math.min(480,m.power*2**Math.min(4,chainCount(s,a,m)))*(a.volatile['defense-curl']>0?2:1),
 'ice-ball':(a,b,m,s)=>Math.min(480,m.power*2**Math.min(4,chainCount(s,a,m)))*(a.volatile['defense-curl']>0?2:1)
};
function chainCount(s,a,m){return a.chain?.slug===m.slug&&a.chain.until>s.time?a.chain.count:0;}
const weatherTypes={rain:11,sun:10,sandstorm:6,snow:15};
const terrainTypes={electric:13,grassy:12,misty:18,psychic:14};
export function contextualMove(s,a,b,move){
 let type=move.type,power=formulas[move.slug]?.(a,b,move,s)??move.power,accuracy=move.accuracy;
 if(RETALIATION.has(move.slug))power=revengeDamage(s,a,b,move.slug);
 const weather=[a,b].some(v=>[13,76].includes(v.individual.ability))?'clear':s.arena.weather;
 if(['solar-beam','solar-blade'].includes(move.slug)&&['rain','snow','sandstorm'].includes(weather))power*=.5;
 if(move.slug==='weather-ball'&&weatherTypes[weather]){type=weatherTypes[weather];power=100;}
 if(move.slug==='terrain-pulse'&&s.terrain&&a.mode!=='fly'){type=terrainTypes[s.terrain.kind]||type;power=100;}
 if(['thunder','hurricane'].includes(move.slug))accuracy=weather==='rain'?100:weather==='sun'?50:accuracy;
 if(move.slug==='blizzard'&&weather==='snow')accuracy=100;
 if(move.slug==='hidden-power')type=Number(Math.floor((a.individual.iv||[]).reduce((n,v,i)=>n+(v%2)*2**i,0)*15/63))+2;
 if(move.slug==='sucker-punch'&&b.cast?.move.class===1)power=0;
 return {...move,type,power:Math.max(0,power),accuracy};
}
export const TERRAIN_POWER={electric:13,grassy:12,psychic:14,misty:18};
export function terrainBoost(s,a,b,m){
 const kind=s.terrain?.kind;if(!kind)return 1;
 let multiplier=a.mode!=='fly'&&TERRAIN_POWER[kind]===m.type&&kind!=='misty'?1.3:1;
 if(b.mode!=='fly'&&kind==='misty'&&m.type===16)multiplier*=.5;
 if(b.mode!=='fly'&&kind==='grassy'&&['earthquake','magnitude','bulldoze'].includes(m.slug))multiplier*=.5;
 return multiplier;
}
