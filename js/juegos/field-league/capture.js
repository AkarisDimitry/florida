// Capture ball conditions adapted to a real-time expedition. The underlying
// capture rate comes from the species catalogue.
import {captureProbability,SPECIES} from './rules.js';
import {cellAt} from './arena.js';
export const BALLS=[1,2,3,4,6,7,8,9,10,11,12,13,14,15,449,450,451,452,453,454,455,617];
export const BALL_INFO={
 1:'Guaranteed capture',2:'2× capture strength',3:'1.5× capture strength',4:'Standard capture ball',
 6:'Stronger against water and bug species',7:'Stronger when the target is in water',8:'Stronger against lower-level species',
 9:'Stronger against already registered captures',10:'Improves as the duel continues',11:'Raised friendship after capture',
 12:'Standard capture ball',13:'Stronger in caves, ruins and twilight',14:'Heals the newly captured creature',15:'Strongest during the opening seconds',
 449:'Stronger against water species',450:'Stronger when your companion has a level advantage',451:'Stronger on moon-stone evolution lines',
 452:'Stronger against heavy creatures',453:'Stronger against fast species',454:'High friendship after capture',455:'Stronger against a matching species with opposite gender',
 617:'Stronger against sleeping creatures'
};
export function ballMultiplier(c,b,id){
 const target=b.actors[1],player=b.actors[0],s=SPECIES.get(target.transformedOriginal?.id||target.species.id),tile=cellAt(b.arena,target.x,target.y);
 switch(id){
  case 2:return 2;case 3:return 1.5;
  case 6:return s.types.some(t=>t===7||t===11)?3.5:1;
  case 7:return ['water','deep'].includes(tile)?3.5:1;
  case 8:return Math.max(1,(41-target.level)/10);
  case 9:return c.dex[s.id]?.caught?3.5:1;
  case 10:return Math.min(4,1+b.time/10);
  case 13:return ['crag','ruins','hybrid'].includes(b.arena.id)?3:1;
  case 15:return b.time<=5?5:1;
  case 449:return s.types.includes(11)?3:1;
  case 450:return player.level>=target.level*4?8:player.level>=target.level*2?4:player.level>target.level?2:1;
  case 451:return s.evolutions.some(e=>e.item===81)?4:1;
  case 452:return s.weight>=300?2.5:s.weight>=200?2:s.weight>=100?1.4:.8;
  case 453:return s.stats[5]>=100?4:1;
  case 455:return player.species.id===s.id&&player.individual.gender!=='none'&&target.individual.gender!=='none'&&player.individual.gender!==target.individual.gender?8:1;
  case 617:return target.status?.kind==='sleep'?4:1;
  default:return 1;
 }
}
export function captureChance(c,b,id){
 if(b?.context?.kind!=='wild'||b.winner!==null||!BALLS.includes(id)||!(c.inventory[id]>0)||b.actors[1].hp<=0)return 0;
 if(id===1)return 1;
 const a=b.actors[1];
 return captureProbability(SPECIES.get(a.transformedOriginal?.id||a.species.id),a.hp,a.maxHp,a.status?.kind,ballMultiplier(c,b,id));
}
