import {SPECIES,MOVES,makeIndividual,availableMoves,calculateStats} from './rules.js';
import {HELD_ITEMS} from './held-items.js';
export {HELD_ITEMS};
export const EV_PROFILES={balanced:[84,84,84,84,84,84],physical:[4,252,0,0,0,252],special:[4,0,0,252,0,252],tank:[252,0,128,0,128,0],fast:[4,0,0,128,124,252]};
export const NATURES=['Hardy','Lonely','Adamant','Naughty','Brave','Bold','Docile','Impish','Lax','Relaxed','Modest','Mild','Bashful','Rash','Quiet','Calm','Gentle','Careful','Quirky','Sassy','Timid','Hasty','Jolly','Naive','Serious'];
export function legalMoves(id,level=50,{original=true}={}){return availableMoves(SPECIES.get(id),level,{tm:true,original}).sort((a,b)=>a.name.localeCompare(b.name));}
export function buildIndividual(id,seed,config={},options={}){
 const v=makeIndividual(id,50,seed),species=SPECIES.get(id),allowed=new Set(legalMoves(id,50,options).map(m=>m.id));
 // Arena builds use the same stats and size in the editor and every match.
 v.iv=Array(6).fill(31);v.ev=[...EV_PROFILES.balanced];v.nature=0;v.size=1;v.shiny=config.shiny===true;
 v.ability=species.classicAbilities[0]||species.abilities[0]||0;
 v.gender=species.gender<0?'none':species.gender===8?'female':species.gender>0&&config.gender==='female'?'female':'male';
 const moves=Array.isArray(config.moves)?[...new Set(config.moves.filter(mid=>allowed.has(mid)))].slice(0,4):[];
 for(const mid of [...v.moves,...allowed])if(moves.length<4&&allowed.has(mid)&&!moves.includes(mid))moves.push(mid);
 v.moves=moves;v.pp=moves.map(mid=>MOVES.get(mid).pp);
 if(Number.isInteger(config.nature)&&config.nature>=0&&config.nature<25)v.nature=config.nature;
 if(species.abilities.includes(config.ability))v.ability=config.ability;
 if(Object.hasOwn(EV_PROFILES,config.ev))v.ev=[...EV_PROFILES[config.ev]];
 if(HELD_ITEMS.includes(config.held))v.held=config.held;
 v.hp=calculateStats(species,v)[0];return v;
}
