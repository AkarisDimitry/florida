import {refinedElementalEnabled,nominalEnergy,refinedMoveGeometry,terrainResult,resolveElementalContact,fieldContactV6,fieldInfoV6,HOT_FIELDS,WET_FIELDS,COLD_FIELDS} from './elemental-rules-v6.js';
import {traceBattleLine,fieldsAlongPath,opposingShotPairs,sweptContact,circleEntry,sweptTileEntry,segmentTime,capsuleContact,cellsAlongLine,invalidateFieldIndex,distanceSquaredToSegment,fieldsAtCell} from './battle-spatial.js';
import {addFieldV6,rebuildDynamicV6,terrainImpactV6,consumeFieldAtV6} from './battle-fields-v6.js';
import {elementalEnabled,materialForSurface,materialForObject,terrainReaction,objectReaction,attackReaction,clashPower,EXPOSURES,exposureSpeed,exposureDamage} from './elemental-rules.js';
import {passiveFactor} from './passives.js';
import {concealedByPlants,updatePracticeEnvironment,setupCombatEnvironment} from './practice-environment.js';
import {PILOT_KITS,pilotMove,practiceSettings,practiceIndividuals,practiceArena,positionPractice,practiceAim,seedCells,onSeedTiles,distanceToSegment,tracePracticeLine,vinePaths,pathTouches,movingPracticeTarget} from './bulbasaur-practice.js';
import {SPECIES,MOVES,ITEMS,TYPES,basicProfile,AILMENT_SECONDS,clamp,random,calculateStats,capabilities,moveProfile,matchup,moveMatchup,damage,immuneStatus,stageFactor,bodyRadius} from './rules.js';
import {RESIST_BERRIES,STATUS_BERRIES,WEATHER_ROCK} from './held-items.js';
import {prepareCover,damageCover} from './obstacles.js';
import {contextualMove,terrainBoost,RETALIATION,CHAIN_ATTACKS} from './combat-power.js';
import {hazardCosts,pathTo,tacticalGoal} from './tactics.js';
import {makeArena,cellAt,passable,terrainModifier,tileInteraction,landingSpot,conductiveCells,fieldContains,fieldCells} from './arena.js';
const DT=1/30,MAX_PROJECTILES=96,MAX_FIELDS=48,MAX_EVENTS=100;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x), len=(x,y)=>Math.hypot(x,y), radians=a=>Math.atan2(Math.sin(a),Math.cos(a));
const REACTION_FIELDS=new Set(['distortion','shadow-mist','metal-shards','fracture','sticky-web','pollen','corrosion','shockwave','wind','water-mist','shock','steam','frozen','wildfire','mud','toxic-smoke','growth','molten','heat-metal','toxic-water','toxic-growth','mist','dust','brittle','rubble','flood','hail-field','dispel','scorch','rime','static','swarm','haunt','current','cooled-rock','splinters','toxic-residue']);
const newMetrics=()=>({casts:0,hits:0,damage:0,shieldDamage:0,switches:0,powerups:0});
function emit(s,event){
 const side=event.type==='hit'?event.sourceSide:event.side,stats=s.metrics?.sides[side];
 if(stats){
  if(event.type==='cast')stats.casts++;
  else if(event.type==='hit'){if(event.damage>0||event.absorbed>0)stats.hits++;stats.damage+=event.damage||0;stats.shieldDamage+=event.absorbed||0;}
  else if(event.type==='switch')stats.switches++;
  else if(event.type==='powerup')stats.powerups++;
 }
 if(s.metrics&&event.type==='field'&&REACTION_FIELDS.has(event.kind))s.metrics.reactions++;
 if(s.metrics&&event.type==='clash')s.metrics.clashes++;
 if(refinedElementalEnabled(s)&&event.move!=null&&event.power==null&&['cast','effect','technique','hit'].includes(event.type)){
  const move=MOVES.get(event.move);if(move)event.power=nominalEnergy(move);
 }
 s.events.push({...event,t:s.time});if(s.events.length>MAX_EVENTS)s.events.shift();
}
const ability=(s,a)=>a.volatile['gastro-acid']>0||s.actors[1-a.side]?.individual.ability===256&&a.individual.ability!==256?0:a.individual.ability;
const weatherOf=s=>s.actors.some(a=>[13,76].includes(ability(s,a)))?'clear':s.arena.weather;
const held=(s,a)=>s.room?.kind==='magic-room'||a.volatile.embargo>0?null:a.individual.held;
const isBerry=id=>ITEMS.get(id)?.slug.endsWith('-berry')===true;
const SLEEP_ATTACKS=new Set(['snore','sleep-talk']);
const TRAP_MOVES=new Set(['mean-look','spider-web','block']);
const DELAYED_ATTACKS=new Set(['future-sight','doom-desire']);
const HAZARDS=new Set(['stealth-rock','spikes','toxic-spikes','sticky-web']);
const PIVOTS=new Set(['u-turn','volt-switch','flip-turn','parting-shot']);
const FORCED_SWITCH=new Set(['roar','whirlwind','dragon-tail','circle-throw']);
const BREAK_SCREENS=new Set(['brick-break','psychic-fangs','raging-bull']);
const REFLECTABLE=new Set(['attract','baby-doll-eyes','block','captivate','charm','confide','confuse-ray','corrosive-gas','cotton-spore','defog','disable','eerie-impulse','embargo','encore','entrainment','fake-tears','feather-dance','flash','flatter','foresight','gastro-acid','glare','grass-whistle','growl','heal-block','hypnosis','kinesis','leech-seed','leer','lovely-kiss','mean-look','metal-sound','miracle-eye','noble-roar','odor-sleuth','parting-shot','play-nice','poison-gas','poison-powder','roar','sand-attack','scary-face','screech','simple-beam','sing','sleep-powder','smokescreen','soak','spider-web','spikes','spite','spore','stealth-rock','sticky-web','string-shot','stun-spore','supersonic','swagger','sweet-kiss','sweet-scent','tail-whip','tar-shot','taunt','tearful-look','telekinesis','thunder-wave','tickle','torment','toxic','toxic-spikes','venom-drench','whirlwind','will-o-wisp','worry-seed','yawn']);
const IGNORE_SUBSTITUTE=new Set(['roar','whirlwind','defog','psych-up','lock-on','mind-reader']);
const HEALING_MOVES=new Set(['rest','synthesis','morning-sun','moonlight','wish','roost','shore-up','recover','soft-boiled','milk-drink']);
function healActor(a,amount){
 if(a.hp>0&&amount>0&&!a.volatile['heal-block'])a.hp=Math.min(a.maxHp,a.hp+amount*(a.overtime?.5:1)*(a.passiveHealing??1));
}
function lockMatches(s,mark,target){return mark&&mark.until>s.time&&mark.target===target.individual.uid&&mark.spawnTick===target.spawnTick;}

const TRAVEL_ATTACKS={dig:'dig',fly:'fly',bounce:'fly'};
const UNDERGROUND_COUNTERS=new Set(['earthquake','magnitude','fissure','bulldoze']);
const AIR_COUNTERS=new Set(['gust','thunder','twister','sky-uppercut','smack-down','hurricane','thousand-arrows','whirlwind']);
function canHitMode(target,move){
 if(target.volatile.jump>.08&&target.volatile.jump<.35&&UNDERGROUND_COUNTERS.has(move.slug))return false;
 if(target.mode==='dig')return UNDERGROUND_COUNTERS.has(move.slug);
 if(target.mode==='fly'){
  if(move.slug==='air-hook'||AIR_COUNTERS.has(move.slug))return true;
  return move.type!==5&&(!['melee','area','reach'].includes(move.shape)||[13,15].includes(move.type));
 }
 return true;
}
function forcedGround(s,a){return a.volatile.grounded>0||a.volatile.ingrain>0||held(s,a)===255||s.gravityUntil>s.time;}
export function isGrounded(s,a){return forcedGround(s,a)||!(a.mode==='fly'||a.species.types.includes(3)||ability(s,a)===26||held(s,a)===584||a.volatile['magnet-rise']>0||a.volatile.telekinesis>0);}
function groundedFor(s,target,move){return move.type===5&&(forcedGround(s,target)||move.slug==='thousand-arrows');}
function attackTypes(s,target,move){return groundedFor(s,target,move)?target.species.types.filter(t=>t!==3):target.species.types;}
function land(s,a){
 Object.assign(a,landingSpot(s.arena,a.x,a.y));a.mode='walk';a.modeTimer=0;
}
function clearLevitation(a){delete a.volatile['magnet-rise'];delete a.volatile.telekinesis;}
function reflects(s,a,b,move){return move.class===1&&!move.reflected&&REFLECTABLE.has(move.slug)&&(b.volatile['magic-coat']>0||ability(s,a)!==104&&ability(s,b)===156);}
function clearBind(a){delete a.bound;delete a.volatile.bound;}

function consume(a){a.lastConsumed=a.individual.held;a.individual.held=null;a.choiceSlot=null;}
function eatBerry(a,id){
 if(id===132)healActor(a,10);
 if(id===135||[136,137,138,139,140].includes(id))healActor(a,a.maxHp*(id===135?.25:1/3));
 const cure=STATUS_BERRIES[id];
 if(cure&&(cure==='any'||a.status?.kind===cure))a.status=null;
 if(cure==='any'||cure==='confusion')delete a.volatile.confusion;
 if(id===131){const slot=a.individual.pp.findIndex((pp,i)=>pp<(MOVES.get(a.individual.moves[i])?.pp||0));if(slot>=0)a.individual.pp[slot]=Math.min(a.individual.pp[slot]+10,MOVES.get(a.individual.moves[slot])?.pp||10);}
}

function actor(individual,side,index=0){const species=SPECIES.get(individual.id),stats=calculateStats(species,individual),cap=capabilities(species);return {side,index,spawnTick:0,individual:{...individual,moves:[...individual.moves],pp:[...individual.pp]},species,stats,level:individual.level,startedHeld:Boolean(individual.held),hp:clamp(individual.hp??stats[0],0,stats[0]),maxHp:stats[0],x:side?42:6,y:16,angle:side?Math.PI:0,radius:bodyRadius(species,individual.size),stamina:100,stages:Array(8).fill(0),status:individual.status?{kind:individual.status,time:10,tick:1}:null,volatile:{},cap,mode:'walk',modeTimer:0,cd:[0,0,0,0,0],cast:null,dodge:0,guard:0,invuln:0,hitFlash:0,action:'idle',actionTime:0,actionAge:0,aiTimer:0,aiChoice:0,boost:0,shield:0,travel:0};}
export function createBattle(config){const tactical=config.mode!=='network'||config.engineVersion>=3;const size=config.size==='compact'?{width:24,height:16}:config.size==='guardian'?{width:34,height:24}:{width:28,height:20};const teams=config.teams.map(t=>t.map(x=>({...x,moves:[...x.moves],pp:[...x.pp]})));const seed=config.seed>>>0||1;const state={seed,rng:random(seed),arena:config.practice?practiceArena(config.practice):makeArena(config.arena,seed,tactical?{...size,tactical:true}:{}),teams,reserveState:teams.map(t=>t.map(()=>null)),actors:[actor(teams[0][0],0),actor(teams[1][0],1)],time:0,tick:0,projectiles:[],fields:[],events:[],metrics:{sides:[newMetrics(),newMetrics()],reactions:0,clashes:0},score:[0,0],switchCooldown:[0,0],wishes:[null,null],gravityUntil:0,room:null,winner:null,mode:config.mode||'solo',engineVersion:config.engineVersion,tactical,limit:config.limit||180,paused:false};for(const a of state.actors){a.tactical=state.tactical;a.refined=refinedElementalEnabled(state);if(a.tactical){a.x=a.side?state.arena.width-Math.round(state.arena.width*.28):Math.round(state.arena.width*.28);a.y=Math.floor(state.arena.height/2);}}if(config.weather)state.arena.weather=config.weather;prepareCover(state.arena,elementalEnabled(state));if(elementalEnabled(state)){state.beams=[];state.beamClashes=[];state.nextFieldId=1;if(!config.practice)setupCombatEnvironment(state.arena);prepareReactiveObjects(state.arena);}state.arena.dynamic={};if(refinedElementalEnabled(state))state.arena.dynamicRevision=0;state.arena.time=0;state.baseWeather=state.arena.weather;state.weatherUntil=0;state.terrain=null;for(const actor of state.actors){actor.passiveHealing=passiveFactor(state,actor,'heal');enterAbility(state,actor);}return state;}
// A practice session is a disposable battle, using the normal collision and damage rules.
export function createBulbasaurPractice(settings={}){
 const practice=practiceSettings(settings),s=createBattle({teams:practiceIndividuals(practice),arena:'meadow',seed:4170,mode:'practice',practice,limit:Infinity});
 s.practice={...practice,respawn:[null,null],knockouts:0};s.context={kind:'practice',sunHour:12};s.pilotEffects=[];
 s.actors[0].practicePilot=true;if(practice.kit==='signature')s.actors[0].pilot=practice.pilot;
 s.actors[1].practiceTarget=true;s.actors[1].practicePilot=true;
 if(['sparring','clash'].includes(practice.behavior)&&!practice.opponentBeam&&PILOT_KITS[s.actors[1].species.slug])s.actors[1].pilot=s.actors[1].species.slug;
 positionPractice(s);
 return s;
}
function restorePracticeActor(a){
 a.hp=a.maxHp;a.stamina=100;a.shield=0;a.status=null;a.volatile={};a.elementDose={};a.exposureTypes={};a.stages.fill(0);a.cd.fill(0);
 a.cast=null;a.volley=null;a.dodge=0;a.invuln=0;a.guard=0;a.hitFlash=0;a.boost=0;a.pilotLockUntil=0;a.beamUntil=0;a.action='idle';a.actionTime=0;a.actionAge=0;a.mode='walk';a.modeTimer=0;
 a.individual.pp=a.individual.moves.map(id=>MOVES.get(id)?.pp||0);
}
export function refillBulbasaurPractice(s){
 if(!s.practice)return false;
 for(const a of s.actors)restorePracticeActor(a);
 s.practice.respawn=[null,null];s.arena.pickups=[null,null];s.projectiles=[];s.pilotEffects=[];s.beams=[];s.beamClashes=[];s.fields=[];if(refinedElementalEnabled(s))invalidateFieldIndex(s);rebuildDynamic(s);
 return true;
}
function updatePracticeFaints(s){
 for(const a of s.actors){
  if(a.hp>0){s.practice.respawn[a.side]=null;continue;}
  if(s.practice.respawn[a.side]===null){s.practice.respawn[a.side]=s.time+.75;if(a.side===1)s.practice.knockouts++;}
  if(s.time<s.practice.respawn[a.side])continue;
  restorePracticeActor(a);s.practice.respawn[a.side]=null;
  if(a.side===1)Object.assign(a,s.practice.anchor);else {a.x=6.5;a.y=8.5;}
 }
}
export function opponent(s,a){return s.actors[1-a.side];}
function enterAbility(s,a){
 const ab=ability(s,a),b=opponent(s,a);
 if(ab===150&&b)transform(s,a,b);
 if(ab===22&&b)changeStages(b,[[2,-1]],true,ability(s,b));
 if(ab===36&&b&&b.individual.ability!==36&&b.individual.ability!==256){a.originalAbility=a.individual.ability;a.individual.ability=b.individual.ability;}
 if(ab===88&&b)changeStages(a,[[b.stats[2]<b.stats[4]?2:4,1]]);
 if([107,108,119].includes(ab)&&b){const warning=ab===119?(ITEMS.get(b.individual.held)?.name||'No held item'):b.individual.moves.map(id=>MOVES.get(id)).filter(Boolean).sort((x,y)=>(y.power||0)-(x.power||0))[0]?.name;emit(s,{type:'ability',side:a.side,name:ab===119?'Frisk':ab===107?'Anticipation':'Forewarn',kind:warning||'No signal'});}
 const weather={2:'rain',45:'sandstorm',70:'sun',117:'snow'}[ab];if(weather){s.arena.weather=weather;s.weatherUntil=s.time+(held(s,a)===WEATHER_ROCK[weather]?32:20);}
 const terrain={226:'electric',227:'psychic',228:'misty',229:'grassy'}[ab];if(terrain)s.terrain={kind:terrain,until:s.time+(held(s,a)===896?28:18)};
}
function persistent(a){
 const original=a.transformedOriginal;
 return original?{...original,hp:Math.max(0,Math.round(a.hp)),held:a.individual.held,status:a.status?.kind||null}:{...a.individual,ability:a.originalAbility??a.individual.ability,hp:Math.max(0,Math.round(a.hp)),status:a.status?.kind||null};
}
function transform(s,a,b){
 if(a.transformedOriginal||b.transformedOriginal||b.hp<=0||b.species.id===132)return false;
 a.transformedOriginal={...a.individual,moves:[...a.individual.moves],pp:[...a.individual.pp]};
 a.species=b.species;a.radius=bodyRadius(b.species,a.individual.size);a.stats=[a.maxHp,...b.stats.slice(1)];a.cap={...b.cap};a.stages=[...b.stages];
 a.individual={...a.individual,moves:[...b.individual.moves],pp:b.individual.moves.map(id=>Math.min(5,MOVES.get(id)?.pp||5)),ability:b.individual.ability};
 a.cd.fill(0);a.mode='walk';a.modeTimer=0;a.choiceSlot=null;a.action='charge';a.actionTime=.4;
 emit(s,{type:'transform',side:a.side,id:b.species.id,x:a.x,y:a.y});return true;
}
function action(a,name,time=.4){if(a.action!==name||a.actionTime<=0)a.actionAge=0;a.action=name;a.actionTime=time;}
export function setMode(s,a,mode){if(a.beamUntil>s.time||a.pilot&&a.pilotLockUntil>s.time||a.pilot&&mode!=='walk'||a.hp<=0||a.cast||a.volley||a.volatile.recharge>0||['sleep','freeze'].includes(a.status?.kind))return false;if(mode==='walk'){Object.assign(a,landingSpot(s.arena,a.x,a.y));a.mode='walk';a.modeTimer=0;return true;}if(mode==='swim'&&a.cap.swim&&['water','deep'].includes(cellAt(s.arena,a.x,a.y))){a.mode='swim';return true;}if((mode==='fly'||mode==='dig')&&!(mode==='fly'&&forcedGround(s,a))&&a.cap[mode]&&a.stamina>=12){a.mode=mode;a.modeTimer=mode==='fly'?4.5:3.5;a.stamina-=8;action(a,'hop',.4);emit(s,{type:'mode',side:a.side,mode,x:a.x,y:a.y});return true;}return false;}
export function dodge(s,a,dx,dy){if(a.beamUntil>s.time)return false;const cost=(a.tactical===false?17:25)*passiveFactor(s,a,'dash');if(a.pilot&&a.pilotLockUntil>s.time||a.dodge>0||a.volatile.trainingRoot>0||a.volatile.jump>0||a.volatile.dashCooldown>0||a.volley?.rampage||a.volatile.recharge>0||a.stamina<cost||a.status?.kind==='sleep'||a.status?.kind==='freeze'||a.hp<=0)return false;if(a.tactical&&a.cast&&!cancelCast(s,a))return false;const l=len(dx,dy)||1;const x=dx/l,y=dy/l;a.dodge=a.tactical===false?.26:.30;a.invuln=a.tactical===false?.25:0;a.dodgeX=x;a.dodgeY=y;a.stamina-=cost;if(a.tactical!==false){a.volatile.dashCooldown=1.4;a.volatile.focusDelay=.65;}a.cast=null;a.volley=null;if(a.mode==='walk'){a.angle=Math.atan2(y,x);action(a,'walk',a.dodge);}else action(a,'hop',.35);emit(s,{type:'dodge',side:a.side,x:a.x,y:a.y});return true;}
export function jump(s,a){
 if(!a.tactical||a.beamUntil>s.time||a.pilot&&a.pilotLockUntil>s.time||a.volatile.trainingRoot>0||a.mode!=='walk'||a.cast||a.volley||a.dodge>0||a.volatile.dashCooldown>0||a.volatile.jumpCooldown>0||a.volatile.stun>0||a.volatile.recharge>0||a.hp<=0||a.stamina<18||['sleep','freeze'].includes(a.status?.kind))return false;
 a.stamina-=18;a.volatile.focusDelay=.65;a.volatile.jump=.43;a.volatile.jumpCooldown=1.2;
 action(a,'hop',.43);emit(s,{type:'jump',side:a.side,x:a.x,y:a.y});return true;
}
export function cancelCast(s,a){
 const cast=a.cast;if(!a.tactical||!cast||cast.t<cast.initial*.45||a.volatile.recharge>0)return false;
 a.stamina=Math.min(100,a.stamina+cast.move.fatigue*.7);
 if(cast.slot>0&&Number.isFinite(cast.ppBefore))a.individual.pp[cast.slot-1]=cast.ppBefore;
 a.cd[cast.slot]=Math.max(a.cd[cast.slot],cast.move.cooldown*.5);
 a.cast=null;a.volatile.recovery=.12;action(a,'idle',.12);
 if(TRAVEL_ATTACKS[cast.move.slug])land(s,a);
 emit(s,{type:'status',side:a.side,kind:'feint',x:a.x,y:a.y});return true;
}
export function struggle(s,a){
 if(!a.tactical||a.individual.moves.length!==4||a.individual.pp.some(pp=>pp>0)||a.cast||a.volley||a.dodge>0||a.volatile.recovery>0||a.volatile.struggleCooldown>0||a.hp<=0||['sleep','freeze'].includes(a.status?.kind))return false;
 const move={...basicProfile(a.species),id:165,name:'Struggle',slug:'struggle',type:1,class:2,power:32,range:1.3,radius:.55,shape:'melee',windup:.27,recovery:.27,cooldown:2.8,fatigue:0,drain:0,body:'strike'};
 a.cast={slot:0,move,angle:a.angle,t:.27,initial:.27,damageTaken:0};a.volatile.struggleCooldown=2.8;a.volatile.revealed=1.6;
 action(a,'strike',.54);emit(s,{type:'cast',side:a.side,move:165,name:move.name,x:a.x,y:a.y,element:1,angle:a.angle,range:1.3});return true;
}
function chooseMove(a,slot){
 let move=a.pilot?pilotMove(a.pilot,slot):slot===0?(a.tactical?{...basicProfile(a.species),fatigue:0,cooldown:.9}:basicProfile(a.species)):moveProfile(a.individual.moves[slot-1],{tactical:a.tactical!==false});
 if(a.refined&&move)move=refinedMoveGeometry(move);
 return move;
}
export function combatMoveProfile(a,slot){return chooseMove(a,slot);}
function usableMove(s,a,slot,move){
 if(!move||a.volatile.trainingRoot>0&&move.role==='Mobility'||a.volley||a.volatile.recharge>0||a.cd[slot]>0||a.stamina<move.fatigue||(slot>0&&a.individual.pp[slot-1]<=0))return false;
 if((a.status?.kind==='sleep')!==SLEEP_ATTACKS.has(move.slug))return false;
 if(a.volatile.silence>0&&move.sound||a.volatile.taunt>0&&move.class===1||a.volatile.disable>0&&slot===a.disabledSlot||a.volatile.torment>0&&slot===a.lastSlot)return false;
 if(a.volatile.encore>0&&slot!==a.encoredSlot)return false;
 const item=held(s,a);
 if(item&&[197,264,274].includes(item)&&a.choiceSlot!=null&&slot>0&&slot!==a.choiceSlot||item===683&&move.class===1)return false;
 if(move.slug==='fling'&&!ITEMS.get(item)?.fling||move.slug==='rest'&&s.actors.some(v=>v.volatile.uproar>0)||DELAYED_ATTACKS.has(move.slug)&&s.fields.some(f=>f.pending&&f.owner===a.side))return false;
 if(move.slug==='destiny-bond'&&a.lastDestiny||move.slug==='stockpile'&&a.stockpile>=3||['spit-up','swallow'].includes(move.slug)&&!a.stockpile)return false;
 if(TRAVEL_ATTACKS[move.slug]==='fly'&&forcedGround(s,a))return false;
 if(move.slug==='substitute'&&(a.substituteHp>0||a.hp<=Math.floor(a.maxHp*.25)))return false;
 if(move.slug==='magnet-rise'&&(a.volatile['magnet-rise']>0||forcedGround(s,a))||move.slug==='aurora-veil'&&weatherOf(s)!=='snow')return false;
 return !(a.volatile['heal-block']>0&&move.class===1&&(move.healing||HEALING_MOVES.has(move.slug)));
}
function readyMove(s,a,slot){
 if(s.winner!==null||s.paused||a.hp<=0||a.pilot&&(slot===0||a.pilotLockUntil>s.time||a.volatile.jump>0)||!Number.isInteger(slot)||slot<0||slot>4||a.cast||a.volatile.recovery>0||a.dodge>0||a.volatile.stun>0||a.status?.kind==='freeze')return null;
 const move=chooseMove(a,slot);return usableMove(s,a,slot,move)?move:null;
}
export function canUseMove(s,a,slot){return Boolean(readyMove(s,a,slot));}
export function attack(s,a,slot,targetAngle=a.angle,targetPoint=null){
 const move=readyMove(s,a,slot);if(!move)return false;
 if(a.volatile.infatuation>0&&s.rng.next()<.35)return false;if(!a.tactical&&a.status?.kind==='paralysis'&&s.rng.next()<.18){a.cd[slot]=.45;emit(s,{type:'status',side:a.side,kind:'paralysis',x:a.x,y:a.y});return false;}if(a.volatile.confusion>0&&s.rng.next()<.22){a.hp=Math.max(0,a.hp-Math.max(1,Math.round(a.maxHp*.045)));a.cd[slot]=.5;emit(s,{type:'hit',side:a.side,damage:Math.round(a.maxHp*.045),x:a.x,y:a.y,element:14});return false;}
 if([197,264,274].includes(held(s,a))&&slot>0)a.choiceSlot=slot;
 let windup=move.windup*passiveFactor(s,a,'windup',{move,other:opponent(s,a)});
 if(!move.pilot&&['solar-beam','solar-blade'].includes(move.slug)&&weatherOf(s)==='sun')windup=.24;
 if(held(s,a)===194&&s.rng.next()<.2)windup*=.5;
 if(held(s,a)===248&&move.preparation&&windup>.7&&!['focus-punch','bide'].includes(move.slug)){windup=.24;consume(a);}
 if(move.slug==='skull-bash')changeStages(a,[[3,1]]);
 if(move.slug==='meteor-beam')changeStages(a,[[4,1]]);
 if(move.slug!=='destiny-bond'){a.lastDestiny=false;delete a.volatile['destiny-bond'];}
 if(a.chain?.slug!==move.slug)delete a.chain;
 const travelMode=TRAVEL_ATTACKS[move.slug];
 if(travelMode){
  // The charge phase briefly takes the creature above or below the terrain.
  if(a.mode!==travelMode)emit(s,{type:'mode',side:a.side,mode:travelMode,x:a.x,y:a.y});
  a.mode=travelMode;a.modeTimer=Math.max(a.modeTimer,windup+.1);
 }else if(a.mode==='dig')land(s,a);
 if(a.volatile.tempoLink>0&&move.slug!=='tempo-link'){windup=Math.max(.1,windup-.1);delete a.volatile.tempoLink;a.volatile.tempoReward=2;}
 a.cast={slot,move,angle:targetAngle,t:windup,initial:windup,damageTaken:0,ppBefore:slot?a.individual.pp[slot-1]:null};if(move.pilot){a.cast.target=practiceAim(s.arena,a,move,targetAngle,targetPoint);a.actionAge=0;}a.consecutive=a.lastSlot===slot?(a.consecutive||0)+1:0;a.lastSlot=slot;a.angle=targetAngle;a.stamina-=move.fatigue;if(a.tactical!==false)a.volatile.revealed=1.6;if(a.tactical!==false&&move.fatigue>0)a.volatile.focusDelay=.65;a.cd[slot]=move.cooldown*passiveFactor(s,a,'cooldown',{move,other:opponent(s,a)});(a.cdMax??=[])[slot]=a.cd[slot];if(slot&&!a.pilot&&!a.practicePilot)a.individual.pp[slot-1]=Math.max(0,a.individual.pp[slot-1]-(opponent(s,a).individual.ability===46?2:1));action(a,move.preparation?'charge':move.body,windup+.4);emit(s,{type:'cast',side:a.side,move:move.id,name:move.name,x:a.x,y:a.y,element:move.type,angle:targetAngle,range:move.range});return true;}
function rebuildDynamic(s){
 if(refinedElementalEnabled(s))return rebuildDynamicV6(s);
 const map=s.arena,dynamic={};
 for(const f of s.fields){
  const terrain={frozen:'ice',mud:'mud',wildfire:elementalEnabled(s)?null:'lava',wet:'water',flood:'water',molten:'lava','toxic-water':'water',rubble:'rock'}[f.kind];if((!terrain&&f.kind!=='steam')||f.life<=0)continue;
  const indices=f.cells||[];
  if(!f.cells)for(let ty=Math.floor(f.y-f.radius);ty<=Math.ceil(f.y+f.radius);ty++)for(let tx=Math.floor(f.x-f.radius);tx<=Math.ceil(f.x+f.radius);tx++){
   if(tx>0&&ty>0&&tx<map.width-1&&ty<map.height-1&&Math.hypot(tx+.5-f.x,ty+.5-f.y)<=f.radius)indices.push(ty*map.width+tx);
  }
  for(const i of indices){
   const underlying=dynamic[i]?.kind||map.grid[i];
   const kind=f.kind==='steam'?({lava:'rock',ice:'water'}[underlying]):terrain;
   if(kind&&map.grid[i]&&map.grid[i]!=='wall')dynamic[i]={kind,until:s.time+f.life};
  }
 }
 map.dynamic=dynamic;map.trainingBarriers=s.fields.filter(f=>f.kind==='stone-baffle'&&f.life>0);
}
function addField(s,kind,x,y,radius=2.3,life=4,owner=-1,moveId=null,options={}){
 if(refinedElementalEnabled(s))return addFieldV6(s,kind,x,y,radius,life,owner,moveId,options,event=>emit(s,event));
 const conductive=kind==='shock'?conductiveCells(s.arena,x,y,radius):null;
 const cells=conductive||(elementalEnabled(s)?fieldCells(s.arena,x,y,radius):null);
 const existing=s.fields.find(f=>f.life>0&&f.kind===kind&&Boolean(f.cells)===Boolean(cells)&&(!elementalEnabled(s)||Boolean(f.conductive)===Boolean(conductive))&&distance(f,{x,y})<1.2);
 if(existing){existing.life=Math.max(existing.life,life);existing.radius=Math.max(existing.radius,radius);if(moveId)existing.moveId=moveId;if(cells)existing.cells=[...new Set([...existing.cells,...cells])].slice(0,kind==='shock'?80:120);rebuildDynamic(s);return;}
 if(s.fields.length>=MAX_FIELDS)s.fields.shift();
 s.fields.push({id:elementalEnabled(s)?s.nextFieldId++:s.tick*100+s.fields.length,kind,x,y,radius,life,owner,moveId,pulse:0,...(cells?{cells}:{}) ,...(elementalEnabled(s)&&conductive?{conductive:true}:{})});rebuildDynamic(s);emit(s,{type:'field',kind,x,y,radius});
}
function hitCover(s,o,move,owner){
 if(!o||o.hp<=0)return;
 const refined=refinedElementalEnabled(s);
 if(elementalEnabled(s))markObject(s,o.feature,move.type,owner,move);
 const reaction=refined?terrainResult(move,materialForObject(o.feature)):elementalEnabled(s)?objectReaction(move.type,materialForObject(o.feature)):null;
 const destroyed=refined&&[8,14,18].includes(move.type)&&move.class===3?false:damageCover(s.arena,o,move,reaction?.damage);
 if(refined&&destroyed)s.arena.coverRevision=(s.arena.coverRevision||0)+1;
 emit(s,{type:'effect',kind:destroyed?'cover-break':'cover-hit',x:o.x,y:o.y,element:move.type,shape:'impact',radius:destroyed?1.5:.7,pilotFx:!!move.pilot,...(refined?{power:nominalEnergy(move),move:move.id}:{})});
 if(destroyed){
  if(s.practice&&!elementalEnabled(s))return;
  if(o.material==='wood'&&move.type===10)addField(s,'flame',o.x,o.y,1.8,4,owner);
  if(!s.practice&&o.id%3===0)s.arena.objectives.push({id:'cover-'+o.id,x:o.x,y:o.y,kind:o.material==='rock'?'shield':'energy',ready:s.time,oneShot:true});
 }
}
const FIELD_ELEMENTS={wet:'water',flood:'water',flame:'fire',wildfire:'fire',molten:'fire','heat-metal':'fire',frozen:'ice',growth:'grass','toxic-smoke':'poison','toxic-water':'poison','toxic-growth':'poison',shock:'electric',mud:'ground',rubble:'rock',brittle:'ice'};
const FIELD_TYPES={...Object.fromEntries(Object.entries(FIELD_ELEMENTS).map(([kind,name])=>[kind,Number(Object.keys(TYPES).find(k=>TYPES[k]===name))])), 'water-mist':11,'root-patch':12,'bulba-seeds':12,'sticky-web':7,'shadow-mist':8,distortion:14,corrosion:4,'metal-shards':9,fracture:16,'hail-field':15,wind:3,pollen:12,dust:5,shockwave:16,'mending-circle':18};
function prepareReactiveObjects(map){
 map.concealment??=Uint8Array.from(map.grid,t=>t==='forest'?1:0);
 map.reactiveObjects=[...map.features,...(map.plants||[]),...(map.objects||[])];map.burnedConcealment=new Set();
 map.reactiveCells=new Map();
 for(const feature of map.reactiveObjects){
  const key=Math.floor(feature.y)*map.width+Math.floor(feature.x);
  if(!map.reactiveCells.has(key))map.reactiveCells.set(key,[]);
  map.reactiveCells.get(key).push(feature);
  if(feature.kind==='tallgrass'&&(feature.tacticalBush||feature.concealment))map.concealment[key]=1;
 }
}
function objectsNear(map,x,y,radius){
 const objects=[];
 for(let ty=Math.max(0,Math.floor(y-radius));ty<=Math.min(map.height-1,Math.floor(y+radius));ty++){
  for(let tx=Math.max(0,Math.floor(x-radius));tx<=Math.min(map.width-1,Math.floor(x+radius));tx++){
   for(const object of map.reactiveCells?.get(ty*map.width+tx)||[])if(!object.destroyed&&distance(object,{x,y})<=radius)objects.push(object);
  }
 }
 return objects;
}
function markRevisedObject(s,object,move,owner){
 if(!object||object.destroyed)return;
 const power=nominalEnergy(move),type=move.type,material=materialForObject(object),reaction=terrainResult(move,material,power),old=object.elemental;
 let condition=reaction.condition;
 const intensity=clamp(power/75,.25,2);
 if(type===18){
  delete object.elemental;delete object.elementalBlockedUntil;
  if(old?.kind==='burning'&&object.kind==='tallgrass'){
   const index=Math.floor(object.y)*s.arena.width+Math.floor(object.x);
   s.arena.concealment[index]=1;s.arena.burnedConcealment?.delete(index);
  }
  return;
 }
 if(type===11&&['burning','heated'].includes(old?.kind)){
  condition='soaked';addField(s,'steam',object.x,object.y,1,1.8,owner,move.id,{energy:intensity});
  if(object.kind==='tallgrass'){
   const index=Math.floor(object.y)*s.arena.width+Math.floor(object.x);
   s.arena.concealment[index]=1;s.arena.burnedConcealment?.delete(index);
  }
 }
 if(type===10&&['frozen','soaked'].includes(old?.kind)){
  condition=power>=85?'heated':'soaked';addField(s,'steam',object.x,object.y,.8,1.5,owner,move.id,{energy:intensity});
 }
 if(type===13&&old?.kind==='soaked'){
  condition='charged';addField(s,'shock',object.x,object.y,1.1,2.1,owner,move.id,{energy:intensity});
 }
 if(type===15&&old?.kind==='soaked')condition='frozen';
 if(type===10&&old?.kind==='poisoned')addField(s,'toxic-smoke',object.x,object.y,1.1,2,owner,move.id,{energy:intensity});
 if(!condition||condition==='cleansed')return;
 const duration=(condition==='burning'?4.2:condition==='frozen'?3.4:condition==='cracked'?6:3.2)*clamp(.65+intensity*.35,.75,1.35);
 object.elemental={kind:condition,until:s.time+duration,owner,type,intensity,next:old?.kind===condition?old.next:s.time+.6};
 if(condition==='burning'&&object.kind==='tallgrass'&&power>=30){
  const index=Math.floor(object.y)*s.arena.width+Math.floor(object.x);
  s.arena.concealment[index]=0;s.arena.burnedConcealment?.add(index);
 }
 if(['fruit','burst','reveal'].includes(object.kind)){
  if(['burning','frozen','poisoned','corroded','infested'].includes(condition))object.elementalBlockedUntil=s.time+duration;
  else if(['soaked','cleansed'].includes(condition))delete object.elementalBlockedUntil;
 }
}
function markObject(s,object,type,owner,move=null){
 if(refinedElementalEnabled(s))return markRevisedObject(s,object,move||{type,class:3,power:65},owner);
 if(!object||object.destroyed)return;
 const reaction=objectReaction(type,materialForObject(object)),old=object.elemental;
 let condition=reaction.condition;
 if(type===11&&old?.kind==='burning'){condition='soaked';addField(s,'steam',object.x,object.y,1.1,2,owner);}
 if(type===10&&['frozen','soaked'].includes(old?.kind)){condition='soaked';addField(s,'steam',object.x,object.y,.9,1.8,owner);}
 if(type===13&&old?.kind==='soaked'){condition='charged';addField(s,'shock',object.x,object.y,1.3,2.4,owner);}
 if(type===15&&old?.kind==='soaked')condition='frozen';
 if(type===10&&old?.kind==='poisoned')addField(s,'toxic-smoke',object.x,object.y,1.2,2.2,owner);
 if(type===18)condition=null;
 if(!condition){if(type===18)delete object.elemental;return;}
 const duration=condition==='burning'?5:condition==='frozen'?3.5:condition==='cracked'?7:4;
 object.elemental={kind:condition,until:s.time+duration,owner,type,next:old?.kind===condition?old.next:s.time+.7};
 if(condition==='burning'&&object.kind==='tallgrass'){const index=Math.floor(object.y)*s.arena.width+Math.floor(object.x);s.arena.concealment[index]=0;s.arena.burnedConcealment?.add(index);}
 if(['fruit','burst','reveal'].includes(object.kind)&&['burning','frozen','poisoned','corroded'].includes(condition))object.ready=Math.max(object.ready,s.time+duration);
}
function updateReactiveObjects(s,dt){
 for(const object of s.arena.reactiveObjects||[]){
  const effect=object.elemental;if(!effect||object.destroyed)continue;
  if(effect.kind==='burning'&&effect.next<=s.time){
   effect.next=s.time+.7;
   const cover=s.arena.cover.find(c=>c.feature===object&&c.hp>0);
   if(cover){
    const destroyed=damageCover(s.arena,cover,{class:3,power:refinedElementalEnabled(s)?7*(effect.intensity||1):7,type:10},1.25);
    if(destroyed&&refinedElementalEnabled(s))s.arena.coverRevision=(s.arena.coverRevision||0)+1;
    if(destroyed)emit(s,{type:'effect',kind:'cover-break',x:object.x,y:object.y,element:10,shape:'impact',radius:1.2});
   }
  }
  if(effect.until>s.time)continue;
  if(effect.kind==='burning'&&['tallgrass','flowers','tuft'].includes(object.kind)){object.destroyed=true;continue;}
  delete object.elemental;if(refinedElementalEnabled(s))delete object.elementalBlockedUntil;
 }
}
function consumeFieldCells(s,field,x,y,radius){
 if(refinedElementalEnabled(s))return consumeFieldAtV6(s,field,x,y,radius);
 if(!field.cells){field.life=0;return;}
 field.cells=field.cells.filter(index=>Math.hypot(index%s.arena.width+.5-x,Math.floor(index/s.arena.width)+.5-y)>radius);
 if(!field.cells.length)field.life=0;
}
function elementalEnvironment(s,move,x,y,owner,options={}){
 if(refinedElementalEnabled(s))return terrainImpactV6(s,move,x,y,owner,options,event=>emit(s,event),(object,attack,side)=>markRevisedObject(s,object,attack,side));
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<1||y<1||x>=s.arena.width-1||y>=s.arena.height-1)return null;
 const type=move.type,ground=cellAt(s.arena,x,y),radius=Math.min(move.shape==='area'?4:2.1,Math.max(.85,(move.radius||.5)*(move.shape==='area'?1:1.1)));
 if(ground==='wall')return null;
 let reaction=terrainReaction(type,materialForSurface(ground)),changed=false;
 for(const f of s.fields){
  if(!fieldContains(f,s.arena,x,y)||f.pending)continue;
  if(type===18&&f.owner!==owner&&f.kind!=='mending-circle'){consumeFieldCells(s,f,x,y,radius);changed=true;reaction='dispel';continue;}
  if(type===3&&['steam','mist','dust','toxic-smoke','shadow-mist','pollen','water-mist'].includes(f.kind)){consumeFieldCells(s,f,x,y,radius);changed=true;reaction='wind';continue;}
  const baseType=FIELD_TYPES[f.kind];
  if(baseType&&baseType!==type){
   const interaction=attackReaction(baseType,type);
   if(interaction.mode==='field'&&interaction.field){reaction=interaction.field;consumeFieldCells(s,f,x,y,radius);changed=true;break;}
   if(interaction.mode==='ground'){reaction='grounded';consumeFieldCells(s,f,x,y,radius);changed=true;break;}
  }
 }
 if(changed)rebuildDynamic(s);
 const life=move.slug==='basic'?1.4:3.2;
 for(const object of objectsNear(s.arena,x,y,radius+.15))markObject(s,object,type,owner);
 if(reaction&&reaction!=='grounded')addField(s,reaction,x,y,radius,life,owner,move.id);
 return reaction;
}
function cleanseExposure(actor){
 for(const {key} of Object.values(EXPOSURES))delete actor.volatile[key];
 actor.elementDose={};actor.exposureTypes={};
}
function exposeActor(s,target,type,dose,source){
 if(refinedElementalEnabled(s)){
  const v=target.volatile;
  if(type===18){
   if(source?.side===target.side){cleanseExposure(target);v.purified=2;delete v.dazzled;}
   else if(source&&dose>0){v.dazzled=Math.max(v.dazzled||0,1.1);emit(s,{type:'exposure',side:target.side,x:target.x,y:target.y,element:18,kind:'dazzled'});}
   return;
  }
  if(type===11){
   if(target.status?.kind==='burn'){
    target.status.time-=Math.max(.25,dose*14);if(target.status.time<=0)target.status=null;
   }
   if(v.heated>0){delete v.heated;if(source)addField(s,'steam',target.x,target.y,.9,1.8,source.side,null,{energy:clamp(dose*5,.35,1.3)});}
  }
  if(type===10){
   if(target.status?.kind==='freeze')target.status=null;
   if(v.chilled>0){delete v.chilled;if(source)addField(s,'steam',target.x,target.y,.9,1.8,source.side);}
   if(v.soaked>0){delete v.soaked;if(source)addField(s,'steam',target.x,target.y,1.05,2,source.side);dose*=.55;if(dose<.025)return;}
  }
  if(type===15&&v.heated>0){delete v.heated;v.soaked=Math.max(v.soaked||0,1.5);dose*=.6;}
  if(type===3&&v.dusty>0){delete v.dusty;delete v.obscured;}
 }
 const rule=EXPOSURES[type];if(!rule||target.hp<=0||target.volatile.purified>0&&type!==18)return;
 if(type===18){cleanseExposure(target);target.volatile.purified=rule.duration;return;}
 if((type===10&&target.species.types.includes(10))||(type===15&&target.species.types.includes(15))||(type===4&&target.species.types.some(t=>t===4||t===9))||(type===13&&target.species.types.includes(5))||(type===12&&target.species.types.includes(12)))return;
 const v=target.volatile;
 const wet=v.soaked>0,hot=v.heated>0;
 if(!refinedElementalEnabled(s)&&((type===10&&wet)||(type===11&&hot))){
  delete v.heated;delete v.soaked;if(source)addField(s,'steam',target.x,target.y,1.25,2,source.side);return;
 }
 const duration=rule.duration*Math.max(.45,Math.min(1,dose*8+.4));
 const initial=!v[rule.key];v[rule.key]=Math.max(v[rule.key]||0,duration);(target.exposureTypes??={})[rule.key]=type;
 if(type===5)target.volatile.obscured=Math.max(target.volatile.obscured||0,.65);
 if(initial)emit(s,{type:'exposure',side:target.side,x:target.x,y:target.y,element:type,kind:rule.key});
 target.elementDose??={};
 const ailment={4:'poison',10:'burn',13:'paralysis',15:'freeze'}[type];
 if(!ailment)return;
 const state=target.elementDose[type]??={value:0,last:s.time};
 if(s.time-state.last>4)state.value=0;
 state.value+=dose*(wet&&[13,15].includes(type)?1.7:1);state.last=s.time;
 const threshold=type===15?.30:type===13?.28:.24;
 if(state.value>=threshold){state.value=0;applyAilment(s,target,ailment,undefined,source);}
}
function environment(s,move,x,y,owner,options={}){
 if(elementalEnabled(s))return elementalEnvironment(s,move,x,y,owner,options);
 const ground=cellAt(s.arena,x,y),type=TYPES[move.type];
 const tileType={water:'water',deep:'water',lava:'fire',ice:'ice',forest:'grass',grass:'grass',mud:'ground',rock:'rock',sand:'ground'}[ground];
 let reaction=tileType&&tileInteraction(tileType,type);
 for(const f of s.fields){
  if(!fieldContains(f,s.arena,x,y))continue;
  // Wind scatters existing clouds. Electricity can still shock water beneath them.
  if(type==='flying'&&['steam','mist','dust','toxic-smoke'].includes(f.kind)){
   f.life=0;rebuildDynamic(s);emit(s,{type:'effect',kind:'dispersed',x,y,element:move.type,shape:'area',radius:f.radius});continue;
  }
  const base=FIELD_ELEMENTS[f.kind],r=base&&tileInteraction(base,type,true);
  if(r){reaction=r;f.life=0;rebuildDynamic(s);break;}
 }
 if(reaction&&reaction!=='grounded')addField(s,reaction,x,y,move.id===0?1.65:2.2,move.id===0?2.7:4,owner,move.id);
 else if(!reaction){const kind={water:'wet',fire:'flame',ice:'frozen',poison:'toxic-smoke',grass:'growth',electric:['water','deep'].includes(ground)?'shock':null}[type];if(kind)addField(s,kind,x,y,move.id===0?.9:1.35,move.id===0?1.4:2.6,owner,move.id);}
 return reaction;
}
function applyAilment(s,target,kind,duration,source=null,toxic=false){
 const ab=ability(s,target);
 if(kind==='sleep'&&s.actors.some(v=>v.volatile.uproar>0))return;
 if(target.volatile.safeguard>0&&['sleep','paralysis','poison','burn','freeze','confusion'].includes(kind))return;
 if(target.mode!=='fly'&&(s.terrain?.kind==='misty'&&['sleep','paralysis','poison','burn','freeze','confusion'].includes(kind)||s.terrain?.kind==='electric'&&kind==='sleep'))return;
 if(target.volatile.thermalMantle>0&&['burn','freeze'].includes(kind)&&s.rng.next()<.6)return;
 if(ab===102&&weatherOf(s)==='sun'||kind==='sleep'&&[15,72].includes(ab)||kind==='paralysis'&&ab===7||kind==='burn'&&ab===41||kind==='freeze'&&ab===40||kind==='poison'&&ab===17||kind==='confusion'&&ab===20||['infatuation','taunt'].includes(kind)&&ab===12)return;
 if(!kind||kind==='none'||kind==='unknown'||immuneStatus(target.species.types,kind))return;
 if(kind==='infatuation'&&(!source||target.individual.gender==='none'||source.individual.gender==='none'||target.individual.gender===source.individual.gender))return;
 const principal=['sleep','paralysis','poison','burn','freeze'];
 if(principal.includes(kind)){
  if(target.status&&!(kind==='poison'&&toxic&&target.status.kind==='poison'&&!target.status.toxic))return;
  const requested=duration||AILMENT_SECONDS[kind]||6;const localLimit={sleep:1.2,freeze:.7,paralysis:4,burn:5,poison:6}[kind];
  const time=(target.tactical&&localLimit?Math.min(requested,localLimit):requested)*(kind==='sleep'&&ab===48?.5:1)*passiveFactor(s,target,'status',{other:source});target.status={kind,time,tick:1,...(kind==='poison'&&toxic?{toxic:true,counter:0}:{})};
  if(ab===28&&source&&['paralysis','poison','burn'].includes(kind))applyAilment(s,source,kind,time,null,toxic);
 }else if(kind==='nightmare'&&target.status?.kind!=='sleep')return;
 else if(kind==='confusion')target.volatile.confusion=(target.tactical?Math.min(duration||2,2):duration||7)*passiveFactor(s,target,'status',{other:source});
 else if(AILMENT_SECONDS[kind])target.volatile[kind]=duration||AILMENT_SECONDS[kind];
 emit(s,{type:'status',side:target.side,kind,x:target.x,y:target.y});
}
function changeStages(a,changes,external=false,ab=a.individual.ability){
 let lowered=false;
 for(const [stat,change] of changes){
  if(change<0&&external&&(a.volatile.mist>0||[29,73].includes(ab)||stat===7&&ab===51||stat===2&&ab===52||stat===3&&ab===145))continue;
  const index=stat-1;if(index<0||index>=a.stages.length)continue;
  const old=a.stages[index];a.stages[index]=clamp(old+change,-6,6);if(a.stages[index]<old)lowered=true;
 }
 if(external&&lowered&&ab===128)a.stages[1]=clamp(a.stages[1]+2,-6,6);
 if(external&&lowered&&ab===172)a.stages[3]=clamp(a.stages[3]+2,-6,6);
}
function clearSpinningHazards(s,a){
 s.fields=s.fields.filter(f=>!HAZARDS.has(f.kind)||f.owner===a.side);
 clearBind(a);delete a.volatile.trap;delete a.volatile['leech-seed'];rebuildDynamic(s);
}
function hit(s,a,b,move,scale=1){if(!move.resolved)move=contextualMove(s,a,b,move);const aa=ability(s,a),ba=aa===104?0:ability(s,b),weather=weatherOf(s);if(move.class!==1&&move.power<=0)return 0;
 if(b.hp<=0||b.invuln>0||b.guard>0&&!['feint','phantom-force','shadow-force'].includes(move.slug)||b.volatile['wide-guard']>0&&move.shape==='area'||b.volatile['quick-guard']>0&&move.priority>0)return 0;
 if(move.slug==='feint'){b.guard=0;delete b.volatile['wide-guard'];delete b.volatile['quick-guard'];}
 const locked=lockMatches(s,move.lockOn,b);if(!locked&&!canHitMode(b,move))return 0;
 if(reflects(s,a,b,move)){emit(s,{type:'status',side:b.side,kind:'reflected',x:b.x,y:b.y});return hit(s,b,a,{...move,reflected:true},scale);}
 if(ba===43&&move.sound||ba===283&&move.class===1)return 0;
 if(ba===274&&move.wind&&move.slug!=='sandstorm'){changeStages(b,[[2,1]]);return 0;}
 if((held(s,b)===690||ba===142||b.species.types.includes(12))&&/powder|spore/.test(move.slug))return 0;
 const grounded=groundedFor(s,b,move),defenderTypes=attackTypes(s,b,move);
 if(move.type===5&&!grounded&&(b.volatile['magnet-rise']>0||b.volatile.telekinesis>0||held(s,b)===584||ba===26))return 0;const effectiveness=a.tactical&&['basic','struggle'].includes(move.slug)?1:moveMatchup(move,defenderTypes,aa);if(!effectiveness&&(move.class!==1||move.slug==='thunder-wave')){emit(s,{type:'immune',side:b.side,x:b.x,y:b.y,element:move.type});return 0;}
 const accuracy=clamp((move.class===1&&ba===147?Math.min(50,move.accuracy??100):move.accuracy??100)*(held(s,a)===242?1.1:held(s,a)===253&&s.time-(a.lastDamage?.time??-99)<1.2?1.2:1)*(s.gravityUntil>s.time?1.4:1)*(refinedElementalEnabled(s)&&a.volatile.dazzled>0?.86:1)*((a.volatile.obscured>0||b.volatile.obscured>0)&&move.shape!=='area'&&aa!==51?.7:1)*(aa===14?1.3:1)*(aa===55&&move.class===2?.8:1)*(ba===8&&weather==='sandstorm'||ba===81&&weather==='snow'||ba===77&&b.volatile.confusion>0?.8:1)*([aa,ba].includes(99)?10:1)*stageFactor(a.stages[6])/stageFactor(b.stages[7]),15,100);const series=move.series;
 if(series?.stopped)return 0;
 if(!series?.accuracyChecked||series.perStrike){
  if(!move.pilot&&!locked&&!(b.volatile.telekinesis>0&&!['guillotine','horn-drill','fissure','sheer-cold'].includes(move.slug))&&!(move.slug==='toxic'&&a.species.types.includes(4))&&s.rng.next()*100>accuracy){
   if(series&&!series.rampage)series.stopped=true;
   emit(s,{type:'miss',side:b.side,x:b.x,y:b.y});return 0;
  }
  if(series)series.accuracyChecked=true;
 }
 // Targeted utility powers resolve after range, protection and accuracy checks.
 const hitsSubstitute=b.substituteHp>0&&aa!==151&&!move.sound&&!IGNORE_SUBSTITUTE.has(move.slug);
 if(hitsSubstitute&&move.class===1){emit(s,{type:'status',side:b.side,kind:'substitute-block',x:b.x,y:b.y});return 0;}
 if(move.class===1&&FORCED_SWITCH.has(move.slug)){forceSwitch(s,b,a);return 0;}
 if(move.slug==='telekinesis'){
  if(!forcedGround(s,b)&&!b.volatile.telekinesis){b.volatile.telekinesis=6;emit(s,{type:'status',side:b.side,kind:'telekinesis',x:b.x,y:b.y});}
  return 0;
 }
 if(move.slug==='gastro-acid'){b.volatile['gastro-acid']=12;return 0;}
 if(['lock-on','mind-reader'].includes(move.slug)){
  a.lockOn={target:b.individual.uid,spawnTick:b.spawnTick,until:s.time+6};
  emit(s,{type:'status',side:b.side,kind:'marked',x:b.x,y:b.y});return 0;
 }
 if(TRAP_MOVES.has(move.slug)){
  if(!b.species.types.includes(8)&&held(s,b)!==272){b.trappedBy={uid:a.individual.uid,spawnTick:a.spawnTick};b.volatile['switch-lock']=12;emit(s,{type:'status',side:b.side,kind:'switch-lock',x:b.x,y:b.y});}
  return 0;
 }
 if(['taunt','encore','disable'].includes(move.slug)){
  const slot=b.lastSlot;
  if(move.slug==='taunt'){if(ba!==12&&ba!==165)b.volatile.taunt=5;}
  else if(ba!==165&&Number.isInteger(slot)&&(slot===0||b.individual.pp[slot-1]>0)){
   b.volatile[move.slug]=5;
   if(move.slug==='disable')b.disabledSlot=slot;
   else b.encoredSlot=slot;
  }
  if(b.volatile[move.slug])emit(s,{type:'status',side:b.side,kind:move.slug,x:b.x,y:b.y});
  return 0;
 }
 if(move.slug==='spite'){const i=b.lastSlot-1;if(i>=0&&i<b.individual.pp.length){b.individual.pp[i]=Math.max(0,b.individual.pp[i]-4);emit(s,{type:'status',side:b.side,kind:'spite',x:b.x,y:b.y});}return 0;}
 if(move.slug==='defog'){
  s.fields=s.fields.filter(f=>!HAZARDS.has(f.kind)&&!['steam','mist','dust','toxic-smoke'].includes(f.kind));rebuildDynamic(s);
  s.terrain=null;for(const v of s.actors){delete v.volatile.reflect;delete v.volatile.screen;delete v.volatile.safeguard;}
 }
 if(move.slug==='pain-split'){
  const average=Math.floor((a.hp+b.hp)/2);
  a.hp=Math.min(a.maxHp,average);b.hp=Math.min(b.maxHp,average);return 0;
 }
 if(move.slug==='psych-up'){a.stages=[...b.stages];return 0;}
 const swap={ 'power-swap':[1,3], 'guard-swap':[2,4] }[move.slug];
 if(swap){for(const i of swap)[a.stages[i],b.stages[i]]=[b.stages[i],a.stages[i]];return 0;}
 const split={ 'power-split':[1,3], 'guard-split':[2,4] }[move.slug];
 if(split){for(const i of split)a.stats[i]=b.stats[i]=Math.floor((a.stats[i]+b.stats[i])/2);return 0;}
 if(move.slug==='speed-swap'){[a.stats[5],b.stats[5]]=[b.stats[5],a.stats[5]];return 0;}
 if(move.slug==='curse'&&a.species.types.includes(8)){
  if(a.hp>a.maxHp*.5&&!b.volatile.curse){a.hp-=a.maxHp*.5;b.volatile.curse=16;}
  return 0;
 }
 let amount=0,typeMultiplier=1,powerModifier=1,passiveAttack=1,passiveDefense=1;a.lastCritical=false;if(move.class!==1){const at=terrainModifier(a,s.arena),bt=terrainModifier(b,s.arena);let modifier=scale*terrainBoost(s,a,b,move)*(a.volatile.charge>0&&move.type===13?1.7:1)*(b.mode==='dig'&&['earthquake','magnitude','bulldoze'].includes(move.slug)?2:1)*(b.mode==='fly'&&['gust','twister'].includes(move.slug)?2:1)*(b.mode==='swim'&&move.type===13?1.3:1)*at.attack/bt.defense*(a.boost>0?1.2:1)*(b.volatile.brittle>0?1.18:1);if(held(s,a)===247)modifier*=1.3;if(move.sound&&aa===244)modifier*=1.3;if(move.sound&&ba===244)modifier*=.5;if(aa===94&&weather==='sun'&&move.class===3)modifier*=1.5;if(aa===159&&weather==='sandstorm'&&[5,6,9].includes(move.type))modifier*=1.3;if(aa===125&&(move.chance||move.ailmentChance||move.statChance))modifier*=1.3;if(aa===148&&s.time-(a.lastDamage?.time??-99)<1.0)modifier*=1.3;if(held(s,a)===245&&effectiveness>1)modifier*=1.2;if(weather==='rain')modifier*=move.type===11?1.35:move.type===10?.7:1;if(weather==='sun')modifier*=move.type===10?1.35:move.type===11?.7:1;if(a.hp<a.maxHp/3&&((aa===65&&move.type===12)||(aa===66&&move.type===10)||(aa===67&&move.type===11)||(aa===68&&move.type===7)))modifier*=1.5;
  const fixed={'guillotine':a.level>=b.level?b.hp:0,'horn-drill':a.level>=b.level?b.hp:0,'fissure':a.level>=b.level?b.hp:0,'sheer-cold':a.level>=b.level?b.hp:0,'counter':move.power,'mirror-coat':move.power,'metal-burst':move.power,'bide':move.power,'psywave':move.slug==='psywave'?Math.max(1,Math.floor(a.level*(.5+s.rng.next()))):0,'final-gambit':a.hp,'endeavor':Math.max(0,b.hp-a.hp),'seismic-toss':a.level,'night-shade':a.level,'sonic-boom':20,'dragon-rage':40,'super-fang':Math.floor(b.hp/2),'ruination':Math.floor(b.hp/2)};
  if(Object.hasOwn(fixed,move.slug))amount=Math.max(0,Math.round(fixed[move.slug]*(refinedElementalEnabled(s)?clamp(scale,0,1):1)));
  else {const attacker={...a,individual:{...a.individual,ability:aa,held:held(s,a)}};let defender={...b,species:{...b.species,types:defenderTypes},individual:{...b.individual,ability:ba,held:held(s,b)}};if(s.room?.kind==='wonder-room'){const stats=[...defender.stats];[stats[2],stats[4]]=[stats[4],stats[2]];defender={...defender,stats};}amount=damage(attacker,defender,move,s.rng,modifier*(move.strikeScale||1));a.lastCritical=attacker.lastCritical;if(!a.tactical){typeMultiplier=effectiveness;powerModifier=modifier;}}
  if(a.tactical){
   const maxFraction=move.pilotUltimate?.81:['explosion','self-destruct','final-gambit','misty-explosion'].includes(move.slug)?.30:.24;
   if(!Object.hasOwn(fixed,move.slug)){
    const physical=move.class===2,attackIndex=physical?1:3,defenseIndex=physical?2:4;
    const offense=a.stats[attackIndex]*stageFactor(a.stages[attackIndex]),defense=b.stats[defenseIndex]*stageFactor(b.stages[defenseIndex]);
    const statFactor=clamp(Math.sqrt(offense/Math.max(1,defense)),.65,1.45);
    const originalPower=MOVES.get(move.id)?.power||move.power||1;
    const potency=move.slug==='basic'?20:move.slug==='struggle'?32:move.original?move.power:(move.tacticalPotency??move.power)*clamp(move.power/Math.max(1,originalPower),.4,2);
    const affinity=move.slug==='basic'||move.slug==='struggle'?1:a.species.types.includes(move.type)?1.2:1;
    const typed=effectiveness===1?1:effectiveness===0?0:clamp(Math.sqrt(effectiveness),.65,1.65);
    typeMultiplier=typed;powerModifier=clamp(modifier,.65,1.35);
    const critical=a.lastCritical?1.25:1;
    const punish=b.volatile.recovery>=.12?1.1:1;
    amount=Math.max(1,Math.round((2.81*a.level+10)*potency/1000*statFactor*affinity*typed*clamp(modifier,.65,1.35)*critical*punish/Math.max(1,series?.count||1)));
   }
   passiveAttack=passiveFactor(s,a,'damage',{move,other:b});passiveDefense=passiveFactor(s,b,'defense',{move,other:a});
   if(elementalEnabled(s))powerModifier*=exposureDamage(a,b,move.type);
   amount=Math.round(amount*passiveAttack*passiveDefense*(elementalEnabled(s)?exposureDamage(a,b,move.type):1));
   const remaining=Math.max(0,Math.floor(b.maxHp*maxFraction)-(series?.tacticalDamage||0));
   amount=Math.min(amount,remaining,move.pilotUltimate?Math.max(1,Math.floor(b.maxHp*.81/(series?.count||1))):Infinity);
   if(series)series.tacticalDamage=(series.tacticalDamage||0)+amount;
  }
  if(b.volatile.stonebound>0)amount=Math.round(amount*.92);
  const frontal=Math.abs(radians(angle(b,a)-b.angle))<1.05;
  if(b.volatile.anchoredGuard>0&&frontal){const absorbed=Math.min(b.guardBudget||0,amount*.65);b.guardBudget-=absorbed;amount=Math.max(0,Math.round(amount-absorbed));}
  if(b.volatile.crossGuard>0&&frontal&&['melee','reach','lunge'].includes(move.shape)){delete b.volatile.crossGuard;a.hp=Math.max(0,a.hp-Math.ceil(a.maxHp*.032));amount=0;}
  if(b.volatile.thermalMantle>0&&[10,15].includes(move.type))amount=Math.round(amount*.6);
  if(a.volatile.tempoReward>0&&amount>0){a.stamina=Math.min(100,a.stamina+5);delete a.volatile.tempoReward;}
  if([111,116].includes(ba)&&effectiveness>1)amount=Math.ceil(amount*.75);
  if((ba===10&&move.type===13)||([11,87].includes(ba)&&move.type===11)){healActor(b,b.maxHp*.25);return 0;}
  if(ba===31&&move.type===13){changeStages(b,[[4,1]]);return 0;}if(ba===87&&move.type===10)amount=Math.ceil(amount*1.25);if(ba===136&&b.hp===b.maxHp)amount=Math.floor(amount*.5);if(ba===18&&move.type===10){b.boost=8;return 0;}
  if(ba===26&&move.type===5&&!grounded)return 0;
  if(ba===47&&[10,15].includes(move.type))amount=Math.floor(amount*.5);
  if(BREAK_SCREENS.has(move.slug)){delete b.volatile.reflect;delete b.volatile.screen;delete b.volatile['aurora-veil'];}
  if(aa!==151&&((move.class===2&&b.volatile.reflect>0)||(move.class===3&&b.volatile.screen>0)))amount=Math.floor(amount*.55);
  if(hitsSubstitute){
   const absorbed=Math.min(b.substituteHp,amount);b.substituteHp-=absorbed;
   emit(s,{type:'hit',side:b.side,sourceSide:a.side,x:b.x,y:b.y,damage:0,absorbed,element:move.type,effectiveness,typeMultiplier,powerModifier,passiveAttack,passiveDefense,substitute:true,...(refinedElementalEnabled(s)?{move:move.id,power:nominalEnergy(move)*scale}:{}),...(series?{strike:move.strike,totalStrikes:series.count}:{})});
   if(b.substituteHp<=0){b.substituteHp=0;emit(s,{type:'status',side:b.side,kind:'substitute-break',x:b.x,y:b.y});}
   if(absorbed>0){
    if(move.drain>0&&move.slug!=='dream-eater')healActor(a,absorbed*move.drain/100);
    if(move.drain<0&&aa!==69)a.hp=Math.max(0,a.hp+absorbed*move.drain/100);
    if(held(s,a)===247&&!series?.lifeOrbSpent){a.hp=Math.max(0,a.hp-a.maxHp*.1);if(series)series.lifeOrbSpent=true;}
    if(move.slug==='rapid-spin')clearSpinningHazards(s,a);
    if(PIVOTS.has(move.slug))a.volatile['free-switch']=3;
    if(move.slug==='final-gambit')a.hp=0;
   }
   return absorbed;
  }
  if(RESIST_BERRIES[held(s,b)]===move.type&&(effectiveness>1||move.type===1)){amount=Math.floor(amount*.5);consume(b);}
  if((ba===5||held(s,b)===252)&&b.hp===b.maxHp&&amount>=b.hp){amount=b.hp-1;if(held(s,b)===252)consume(b);}
  let absorbed=aa===151?0:Math.min(b.shield,amount);b.shield-=absorbed;if(b.trainingShieldRemaining)b.trainingShieldRemaining=Math.max(0,b.trainingShieldRemaining-absorbed);amount-=absorbed;if(b.volatile.endure>0)amount=Math.min(amount,Math.max(0,b.hp-1));if(move.slug==='false-swipe')amount=Math.min(amount,Math.max(0,b.hp-1));amount=Math.min(b.hp,amount);b.hp=Math.max(0,b.hp-amount);
 if(amount>0){
  if(elementalEnabled(s)&&!['basic','struggle'].includes(move.slug))exposeActor(s,b,move.type,amount/b.maxHp,a);
  b.lastDamage={amount,class:move.class,time:s.time,source:a.individual.uid,spawnTick:a.spawnTick};
  if(b.cast?.move.slug==='bide')b.cast.damageTaken+=amount;
  if(CHAIN_ATTACKS.has(move.slug)){
   const count=(move.chainCount||0)+1;
   if(count<5)a.chain={slug:move.slug,count,until:s.time+move.cooldown+1.5};
   else delete a.chain;
  }
  if(b.hp===0&&b.volatile['destiny-bond']>0){
   const source=s.actors[a.side];if(source.individual.uid===a.individual.uid&&source.spawnTick===a.spawnTick)source.hp=0;
   emit(s,{type:'status',side:a.side,kind:'destiny-bond',x:a.x,y:a.y});
  }
 }
 if(move.slug==='final-gambit')a.hp=0;
 if(amount>0&&ba===83&&a.lastCritical)changeStages(b,[[2,6]]);if(amount>0&&ba===154&&move.type===17)changeStages(b,[[2,1]]);if(amount>0&&ba===155&&[7,8,17].includes(move.type))changeStages(b,[[6,1]]);if(amount>0&&ba===133&&move.class===2)changeStages(b,[[3,-1],[6,2]]);if(amount>0&&ba===130&&s.rng.next()<.3){a.volatile.disable=4;a.disabledSlot=a.lastSlot;}if(amount>0&&aa===143&&move.class===2&&s.rng.next()<.3)applyAilment(s,b,'poison',8,a);if(amount>0&&held(s,b)===584)consume(b);if(amount>0&&effectiveness>1&&held(s,b)===682){consume(b);changeStages(b,[[2,2],[4,2]]);}if(amount>0&&held(s,a)===230)healActor(a,amount/8);if(a.volatile['laser-focus'])delete a.volatile['laser-focus'];a.lastHitTime=s.time;if(move.type===13&&a.volatile.charge>0)delete a.volatile.charge;if(amount>0&&b.cast?.move.slug==='focus-punch'){b.cast=null;emit(s,{type:'status',side:b.side,kind:'interrupted',x:b.x,y:b.y});}if(move.slug==='wake-up-slap'&&b.status?.kind==='sleep'||move.slug==='smelling-salts'&&b.status?.kind==='paralysis')b.status=null;if(move.slug==='clear-smog')b.stages.fill(0);if(amount>0&&ba!==60&&held(s,b)){
 const id=held(s,b),berry=isBerry(id),steal=['thief','covet'].includes(move.slug)&&!a.individual.held;
 if(steal||move.slug==='knock-off'||move.slug==='incinerate'&&berry||['pluck','bug-bite'].includes(move.slug)&&berry){
  b.individual.held=null;b.choiceSlot=null;
  if(steal){a.individual.held=id;a.choiceSlot=null;}
  if(['pluck','bug-bite'].includes(move.slug))eatBerry(a,id);
  emit(s,{type:'ability',side:a.side,name:move.name,kind:ITEMS.get(id)?.name||'Item'});
 }
}if(amount>0&&['smack-down','thousand-arrows'].includes(move.slug)){
 if(b.mode==='fly'){land(s,b);if(TRAVEL_ATTACKS[b.cast?.move.slug]==='fly')b.cast=null;}
 clearLevitation(b);b.volatile.grounded=8;
}if(move.slug==='struggle'&&amount>0)a.hp=Math.max(0,a.hp-Math.ceil(a.maxHp*.03));if(move.slug==='fling'&&move.thrownItem&&isBerry(move.thrownItem))eatBerry(b,move.thrownItem);if(amount>0&&held(s,a)===247&&!series?.lifeOrbSpent){a.hp=Math.max(0,a.hp-a.maxHp*.1);if(series)series.lifeOrbSpent=true;}if(amount>0&&move.class===2&&held(s,b)===583)a.hp=Math.max(0,a.hp-a.maxHp/6);b.hitFlash=.16;if(b.tactical!==false)b.volatile.revealed=1.6;action(b,'hurt',.27);emit(s,{type:'hit',side:b.side,sourceSide:a.side,x:b.x,y:b.y,damage:amount,absorbed,element:move.type,effectiveness,typeMultiplier,powerModifier,passiveAttack,passiveDefense,critical:a.lastCritical,...(refinedElementalEnabled(s)?{move:move.id,power:nominalEnergy(move)*scale}:{}),...(series?{strike:move.strike,totalStrikes:series.count}:{})});if(move.drain>0){if(ba===64)a.hp=Math.max(0,a.hp-amount*move.drain/100);else healActor(a,amount*move.drain/100);}if(move.drain<0&&aa!==69)a.hp=Math.max(0,a.hp+amount*move.drain/100);if(move.class===2&&s.rng.next()<.22){const contact={9:'paralysis',38:'poison',49:'burn',27:'sleep'}[ba];if(contact)applyAilment(s,a,contact,undefined,b);if(ba===56&&a.individual.gender!=='none'&&b.individual.gender!=='none'&&a.individual.gender!==b.individual.gender)applyAilment(s,a,'infatuation',5,b);}if(b.status?.kind==='sleep'&&s.rng.next()<.25)b.status=null;if(b.status?.kind==='freeze'&&move.type===10)b.status=null;}
 if(move.healing>0)healActor(a,a.maxHp*move.healing/100);
 const secondary=move.class===1||ba!==19&&aa!==125&&held(s,b)!==1701,bonus=aa===32?2:1,chance=move.class===1?100:(move.ailmentChance||move.chance||0)*bonus;
 if(amount>0&&move.ailment==='trap'&&!b.bound){
  const duration=held(s,a)===263?8:5;
  b.bound={uid:a.individual.uid,spawnTick:a.spawnTick,damage:held(s,a)===587?.04:.03};b.volatile.bound=duration;
  emit(s,{type:'status',side:b.side,kind:'bound',x:b.x,y:b.y});
 }else if(secondary&&chance&&move.ailment!=='trap'){
  if(a.tactical&&move.class!==1&&['sleep','freeze','paralysis','burn','poison','confusion'].includes(move.ailment)){
   if(!series?.ailmentContributed&&amount>0){
    if(series)series.ailmentContributed=true;
    b.buildup??={};const value=b.buildup[move.ailment]??={value:0,last:0};
    value.value+=chance;value.last=s.time;
    if(value.value>=100){value.value=0;applyAilment(s,b,move.ailment,AILMENT_SECONDS[move.ailment],a,['toxic','poison-fang'].includes(move.slug));}
   }
  }else if(s.rng.next()*100<chance)applyAilment(s,b,move.ailment,AILMENT_SECONDS[move.ailment],a,['toxic','poison-fang'].includes(move.slug));
 }
 if(move.statChanges?.length&&(!series?.beam||!series.statChangesChecked)){if(series?.beam)series.statChangesChecked=true;if(move.class===1||secondary&&s.rng.next()*100<(move.statChance||move.chance||100)*bonus){const target=move.target===7||move.metaCategory===7?a:b;changeStages(target,move.statChanges,target===b,target===b?ba:aa);}}
 if(secondary&&move.flinch&&ba!==39&&s.rng.next()*100<move.flinch*bonus){b.volatile.stun=.5;if(ba===80)changeStages(b,[[6,1]]);}
 if(amount>0&&move.slug==='rapid-spin')clearSpinningHazards(s,a);
 if(amount>0&&move.slug==='scale-shot'&&series&&!series.scaleApplied){changeStages(a,[[3,-1],[6,1]]);series.scaleApplied=true;}
 if(amount>0&&move.slug==='psychic-noise')applyAilment(s,b,'heal-block',8,a);
 if(amount>0&&move.slug==='clear-smog')b.stages.fill(0);
 if(amount>0&&FORCED_SWITCH.has(move.slug)&&b.hp>0&&a.hp>0)forceSwitch(s,b,a);
 if(amount>0&&PIVOTS.has(move.slug))a.volatile['free-switch']=3;
 return amount;}
function spendStockpile(a){
 const stages=a.stockpileStages||[0,0];
 a.stages[2]=clamp(a.stages[2]-stages[0],-6,6);a.stages[4]=clamp(a.stages[4]-stages[1],-6,6);
 a.stockpile=0;a.stockpileStages=[0,0];
}
function finishCast(s,a,cast){
 let m=cast.move,dir=cast.angle;const b=opponent(s,a);a.cast=null;a.volatile.recovery=(m.recovery||0)*passiveFactor(s,a,'recovery',{move:m,other:b});
 if(m.pilot){releaseBulbasaur(s,a,cast);return;}
 if(m.slug==='sleep-talk'){
  if(a.status?.kind!=='sleep')return;
  const choices=a.individual.moves.map(id=>moveProfile(id,{tactical:a.tactical!==false})).filter(v=>v&&!['sleep-talk','rest','metronome','copycat','mirror-move'].includes(v.slug)&&!TRAVEL_ATTACKS[v.slug]&&!v.preparation);
  if(!choices.length)return;m=choices[Math.floor(s.rng.next()*choices.length)];
 }else if(m.slug==='snore'&&a.status?.kind!=='sleep')return;

 if(m.slug==='metronome'){const candidates=[...MOVES.values()].filter(v=>v.class!==1&&(a.tactical!==false||!v.original));m=moveProfile(candidates[Math.floor(s.rng.next()*candidates.length)].id,{tactical:a.tactical!==false});}
 if(m.slug==='copycat'&&b.lastSlot)m=chooseMove(b,b.lastSlot)||m;
 m={...contextualMove(s,a,b,m),resolved:true};
 if(elementalEnabled(s)&&(m.class===1||m.shape==='self'))emit(s,{type:'technique',side:a.side,x:a.x,y:a.y,element:m.type,angle:dir,shape:m.shape,move:m.id,radius:Math.min(2,m.radius||1)});
 if(m.slug==='bide')m.power=Math.floor(cast.damageTaken*2);
 if(refinedElementalEnabled(s)){m=refinedMoveGeometry(m);if(cast.clashScale!=null)m.contactScale=cast.clashScale;}
 if(RETALIATION.has(m.slug)&&m.power>0)a.lastDamage.countered=true;
 if((RETALIATION.has(m.slug)||m.slug==='bide')&&m.power===0){emit(s,{type:'status',side:a.side,kind:'failed-counter',x:a.x,y:a.y});return;}
 if(m.slug==='spit-up')spendStockpile(a);
 if(CHAIN_ATTACKS.has(m.slug)){m.chainCount=a.chain?.slug===m.slug&&a.chain.until>s.time?a.chain.count:0;delete a.chain;}
 if(m.class!==1&&lockMatches(s,a.lockOn,b)){m.lockOn=a.lockOn;delete a.lockOn;dir=angle(a,b);}
 if(m.slug==='fling'){const id=held(s,a);if(!ITEMS.get(id)?.fling)return;m.thrownItem=id;consume(a);}
 const fieldTerrain={'electric-terrain':'electric','grassy-terrain':'grassy','misty-terrain':'misty','psychic-terrain':'psychic'}[m.slug];
 if(fieldTerrain){s.terrain={kind:fieldTerrain,until:s.time+(held(s,a)===896?28:18)};emit(s,{type:'terrain',kind:fieldTerrain,side:a.side});return;}
 if(m.slug==='gravity'){s.gravityUntil=s.time+14;for(const p of s.actors)if(p.mode==='fly'){land(s,p);if(TRAVEL_ATTACKS[p.cast?.move.slug]==='fly')p.cast=null;}return;}
 if(['trick-room','wonder-room','magic-room'].includes(m.slug)){s.room=s.room?.kind===m.slug?null:{kind:m.slug,until:s.time+14};return;}
 if(m.slug==='mist'){a.volatile.mist=14;return;}
 if(m.slug==='defense-curl')a.volatile['defense-curl']=18;
 if(m.slug==='destiny-bond'){a.volatile['destiny-bond']=3;a.lastDestiny=true;emit(s,{type:'status',side:a.side,kind:'destiny-bond',x:a.x,y:a.y});return;}
 if(m.slug==='perish-song'){
  for(const v of s.actors)if((v===a||ability(s,v)!==43)&&!v.volatile['perish-song']){
   v.perishUntil=s.time+AILMENT_SECONDS['perish-song'];v.volatile['perish-song']=AILMENT_SECONDS['perish-song'];
   emit(s,{type:'status',side:v.side,kind:'perish-song',x:v.x,y:v.y});
  }
  return;
 }
 if(DELAYED_ATTACKS.has(m.slug)){
  const range=clamp(distance(a,b),2,m.range),x=clamp(a.x+Math.cos(dir)*range,1,s.arena.width-1),y=clamp(a.y+Math.sin(dir)*range,1,s.arena.height-1),radius=refinedElementalEnabled(s)?2.8*(.62+.38*Math.sqrt(nominalEnergy(m)/75)):2.8,life=2.5;
  if(s.fields.length>=MAX_FIELDS)s.fields.shift();
  if(refinedElementalEnabled(s))invalidateFieldIndex(s);
  const source={...a,individual:{...a.individual},stages:[...a.stages],volatile:{...a.volatile}};
  s.fields.push({id:elementalEnabled(s)?s.nextFieldId++:s.tick*100+s.fields.length,kind:m.slug,x,y,radius,life,owner:a.side,...(elementalEnabled(s)?{cells:fieldCells(s.arena,x,y,radius)}:{}),pending:{move:{...m,shape:'area'},source}});
  emit(s,{type:'field',kind:m.slug,x,y,radius});return;
 }
 if(m.slug==='stockpile'){
  const before=[a.stages[2],a.stages[4]];
  changeStages(a,[[3,1],[5,1]]);
  const previous=a.stockpileStages||[0,0];a.stockpileStages=[previous[0]+a.stages[2]-before[0],previous[1]+a.stages[4]-before[1]];
  a.stockpile=Math.min(3,(a.stockpile||0)+1);return;
 }
 if(m.slug==='swallow'){healActor(a,a.maxHp*[0,.25,.5,1][a.stockpile||0]);spendStockpile(a);return;}
 if(m.slug==='belly-drum'){if(a.hp>a.maxHp*.5&&a.stages[1]<6){a.hp-=a.maxHp*.5;a.stages[1]=6;}return;}
 if(m.slug==='curse'&&!a.species.types.includes(8)){changeStages(a,[[2,1],[3,1],[6,-1]]);return;}
 if(m.slug==='recycle'){if(!a.individual.held&&a.lastConsumed){a.individual.held=a.lastConsumed;a.lastConsumed=null;}return;}
 if(m.slug==='wish'){s.wishes[a.side]={due:s.time+3,amount:a.maxHp*.5};return;}
 if(['roar','whirlwind'].includes(m.slug)){if(distance(a,b)<8)forceSwitch(s,b);return;}
 if(m.slug==='baton-pass'){a.volatile['free-switch']=3;a.batonStages=[...a.stages];return;}
 if(m.slug==='refresh'||['heal-bell','aromatherapy'].includes(m.slug)){a.status=null;if(m.slug!=='refresh')for(const v of s.teams[a.side])v.status=null;return;}

 if(m.slug==='transform'){if(distance(a,b)<=m.range+a.radius+b.radius)transform(s,a,b);return;}
 if(['self-destruct','explosion','misty-explosion'].includes(m.slug)&&s.actors.some(p=>ability(s,p)===6))return;if(m.slug==='splash'){emit(s,{type:'effect',side:a.side,x:a.x,y:a.y,element:11,shape:'self',radius:.8});return;}
 if(m.slug==='dream-eater'&&b.status?.kind!=='sleep')return;
 if(m.slug==='trick'||m.slug==='switcheroo'){if(distance(a,b)<8&&ability(s,b)!==60){[a.individual.held,b.individual.held]=[b.individual.held,a.individual.held];a.choiceSlot=null;b.choiceSlot=null;}return;}
 if(m.slug==='corrosive-gas'){if(distance(a,b)<m.range&&ability(s,b)!==60&&held(s,b)){b.individual.held=null;b.choiceSlot=null;}return;}
 if(m.slug==='teleport'){const x=clamp(a.x+Math.cos(dir)*6,1,s.arena.width-2),y=clamp(a.y+Math.sin(dir)*6,1,s.arena.height-2);if(passable(s.arena,x,y,a.mode)){a.x=x;a.y=y;a.invuln=.5;}return;}
 if(['stealth-rock','spikes','toxic-spikes','sticky-web'].includes(m.slug)){addField(s,m.slug,b.x,b.y,3.5,14,a.side);return;}
 if(m.recharge){a.volatile.recharge=m.recharge;emit(s,{type:'status',side:a.side,kind:'recharge',x:a.x,y:a.y});}
 const uproar=m.slug==='uproar',rampage=m.effect===28||m.slug==='raging-fury'||uproar;
 if(rampage||m.maxHits>1){
  const ab=ability(s,a),minimum=clamp(m.minHits||1,1,6),maximum=clamp(m.maxHits||minimum,minimum,6);
  const triple=['triple-axel','triple-kick'].includes(m.slug);
  let count=maximum,powers=null;
  if(m.slug==='beat-up'){
   powers=s.teams[a.side].map((v,i)=>i===a.index?{...a.individual,hp:a.hp,status:a.status}:v).filter(v=>v.hp>0&&!v.status).map(v=>5+Math.floor(SPECIES.get(v.id).stats[1]/10));count=powers.length;
  }else if(uproar){count=3;a.volatile.uproar=1.5;for(const v of s.actors)if(v.status?.kind==='sleep')v.status=null;}
  else if(rampage)count=2+Math.floor(s.rng.next()*2);
  else if(ab!==92&&minimum!==maximum){const roll=s.rng.next();count=minimum===2&&maximum===5?(roll<.35?2:roll<.70?3:roll<.85?4:5):minimum+Math.floor(roll*(maximum-minimum+1));}
  if(!count)return;
  a.volley={move:m,angle:dir,count,powers,index:0,timer:0,rampage,uproar,triple,perStrike:rampage||triple&&ab!==92,accuracyChecked:false,stopped:false};
  releaseVolley(s,a);return;
 }
 releaseMove(s,a,m,dir);
}
function releaseVolley(s,a){
 const series=a.volley;
 if(!series||series.stopped){a.volley=null;delete a.volatile.uproar;return;}
 const strike=series.index+1,m=series.move;
 const power=series.powers?.[series.index]??m.power*(series.triple?strike:1);
 releaseMove(s,a,{...m,power,strike,series,strikeScale:series.rampage?.66:1},series.angle);
 series.index++;series.timer=series.rampage?.55:.15;
 if(series.index===series.count||series.stopped){a.volley=null;delete a.volatile.uproar;if(series.rampage&&!series.uproar&&!series.stopped)applyAilment(s,a,'confusion',4,a);}
}
// Original training techniques use the same clock, hit checks and field system.
function shiftActor(s,a,dir,length){
 const x=a.x,y=a.y,steps=Math.ceil(length*8);
 for(let i=1;i<=steps;i++){
  const nx=x+Math.cos(dir)*length*i/steps,ny=y+Math.sin(dir)*length*i/steps;
  if(!passable(s.arena,nx,ny,a.mode)||distance({x:nx,y:ny},opponent(s,a))<a.radius+opponent(s,a).radius)break;
  a.x=nx;a.y=ny;
 }
}
function castOriginal(s,a,b,m,dir){
 const target={x:clamp(a.x+Math.cos(dir)*m.range,1,s.arena.width-2),y:clamp(a.y+Math.sin(dir)*m.range,1,s.arena.height-2)};
 const inRange=distance(a,b)<=m.range+a.radius+b.radius&&Math.abs(radians(angle(a,b)-dir))<.75&&!strikeBlocked(s,a,b);
 const field=(kind,life=m.duration,radius=m.radius)=>{
  const owned=s.fields.filter(f=>f.owner===a.side&&f.moveId>=10001&&f.life>0);
  if(owned.length>=3)owned[0].life=0;
  addField(s,kind,target.x,target.y,Math.max(.6,radius),life||3,a.side,m.id);
 };
 const shield=(fraction,duration)=>{const gain=Math.min(a.maxHp*.3-a.shield,a.maxHp*fraction);a.shield+=Math.max(0,gain);a.trainingShieldRemaining=(a.trainingShieldRemaining||0)+Math.max(0,gain);a.volatile.trainingShield=duration;};
 switch(m.slug){
  case 'lateral-feint':shiftActor(s,a,dir,m.travel);break;
  case 'root-vault':case 'stonebound':case 'slipstream':
   shiftActor(s,a,dir,m.travel);a.volatile.jump=.43;action(a,'hop',.43);if(m.slug==='stonebound')a.volatile.stonebound=1;break;
  case 'bank-step':shiftActor(s,a,dir,['water','deep'].includes(cellAt(s.arena,a.x,a.y))?m.travel:1.8);break;
  case 'phase-retreat':shiftActor(s,a,dir+Math.PI,m.travel);break;
  case 'anchored-guard':a.volatile.anchoredGuard=.8;a.guardBudget=a.maxHp*.2;break;
  case 'cross-guard':a.volatile.crossGuard=.23;break;
  case 'prism-screen':field('prism-screen',3,1);break;
  case 'impact-lattice':shield(.12,4);break;
  case 'thermal-mantle':a.volatile.thermalMantle=5;shield(.08,5);break;
  case 'rebound-shell':a.volatile.reboundShell=.35;break;
  case 'steady-breath':a.stamina=Math.min(100,a.stamina+26);break;
  case 'mending-circle':field('mending-circle',4,1.6);break;
  case 'clean-wake':a.status=null;delete a.volatile.trap;delete a.volatile.confusion;break;
  case 'tempo-link':a.volatile.tempoLink=8;break;
  case 'relay-pulse':a.volatile.relayPulse=8;break;
  case 'anchor-snare':field('anchor-snare',4,1);break;
  case 'sunder-line':if(inRange){b.shield=Math.max(0,b.shield-a.maxHp*.05);hit(s,a,b,m);}break;
  case 'counter-beat':if(inRange){if(b.cast){b.cast=null;b.volatile.stun=.35;}hit(s,a,b,m);}break;
  case 'air-hook':return false;
  case 'tide-check':if(inRange){hit(s,a,b,m);shiftActor(s,b,dir,1.1);b.volatile.tideSlow=2;}break;
  case 'trail-sense':if(distance(a,b)<=4.5)b.volatile.revealed=2;break;
  case 'dust-veil':field('dust',3,1.6);break;
  case 'echo-marker':if(inRange)b.volatile.revealed=2;break;
  case 'decoy-trace':a.decoy={x:a.x,y:a.y,dir,until:s.time+2.8};break;
  case 'underleaf-veil':if(cellAt(s.arena,a.x,a.y)==='forest'){delete a.volatile.revealed;a.volatile.underleafVeil=3;}break;
  case 'mud-ring':field('mud',4.5,1.8);break;
  case 'root-patch':field('root-patch',4.5,1.7);break;
  case 'conductive-pool':field('wet',4,1.8);break;
  case 'stone-baffle':if(s.actors.every(v=>distance(v,target)>v.radius+1.2)&&passable(s.arena,target.x,target.y))field('stone-baffle',5,1.1);break;
  case 'gale-sweep':for(const f of s.fields)if(['mist','steam','dust','root-patch','toxic-smoke'].includes(f.kind)&&distance(a,f)<=m.range&&Math.abs(radians(angle(a,f)-dir))<.9)f.life=0;break;
  case 'opening-jab':if(inRange)hit(s,a,b,{...m,power:m.power*(b.volatile.dashCooldown>0&&b.dodge<=0?1.15:1)});break;
  case 'raking-arc':if(inRange)hit(s,a,b,{...m,power:m.power*(b.volatile.recovery>0&&Math.abs(radians(angle(b,a)-b.angle))>1?1.2:1)});break;
  case 'arcing-pellet':if(refinedElementalEnabled(s)){
   const length=distance(a,target),heading=angle(a,target);if(length>.05){
    if(s.projectiles.length>=MAX_PROJECTILES)s.projectiles.shift();
    s.projectiles.push({side:a.side,sourceIndex:a.index,sourceSpawnTick:a.spawnTick,source:{...a,individual:{...a.individual},stages:[...a.stages],volatile:{...a.volatile}},move:{...m,range:length},x:a.x,y:a.y,vx:Math.cos(heading)*m.speed,vy:Math.sin(heading)*m.speed,life:length/m.speed,radius:m.radius,element:m.type,angle:heading});
   }return true;
  }else if(!wallOnSegment(s.arena,a.x,a.y,target.x,target.y)){
   if(distance(target,b)<=m.radius+b.radius)hit(s,a,b,m);emit(s,{type:'effect',x:target.x,y:target.y,element:m.type,shape:'impact',radius:m.radius,move:m.id});
  }break;
  case 'return-shard':if(s.projectiles.length<MAX_PROJECTILES)s.projectiles.push({side:a.side,sourceIndex:a.index,sourceSpawnTick:a.spawnTick,source:{...a,individual:{...a.individual},stages:[...a.stages],volatile:{...a.volatile}},move:{...m,power:32},x:a.x+Math.cos(dir)*a.radius,y:a.y+Math.sin(dir)*a.radius,vx:Math.cos(dir)*m.speed,vy:Math.sin(dir)*m.speed,life:m.range/m.speed,radius:m.radius,element:m.type,angle:dir,returnShard:true,legHit:false});break;
  default:return false;
 }
 emit(s,{type:'effect',side:a.side,x:m.role==='Terrain'||m.slug==='mending-circle'?target.x:a.x,y:m.role==='Terrain'||m.slug==='mending-circle'?target.y:a.y,angle:dir,element:m.type,shape:m.shape==='self'?'self':'impact',radius:Math.max(.6,m.radius),move:m.id});
 return true;
}
// Bulbasaur's authored abilities use live world-space effects and the shared hit resolver.
function releaseBulbasaur(s,a,cast){
 const move=cast.move,kit=move.pilotKit,dir=cast.angle,origin={x:a.x,y:a.y};
 a.pilotLockUntil=s.time+kit.active;a.volatile.recovery=kit.active+kit.recovery*passiveFactor(s,a,'recovery',{move,other:opponent(s,a)});
 a.actionAge=0;action(a,kit.body,kit.active+.12);
 const effect={kind:kit.kind,side:a.side,source:a,move,angle:dir,x:a.x,y:a.y,age:0,duration:kit.active,...(refinedElementalEnabled(s)&&cast.clashScale!=null?{scale:cast.clashScale}:{})};
 if(['vine','fang','solar'].includes(kit.kind)){
  const trace=refinedElementalEnabled(s)?traceBattleLine(s.arena,origin,dir,kit.range,kit.radius*.45,{side:a.side}):tracePracticeLine(s.arena,origin,dir,kit.range,kit.radius*.45);
  effect.length=trace.length;effect.coverId=trace.coverId;
  if(kit.kind==='solar'){effect.pulse=0;effect.series={count:Math.round(kit.active*kit.pulsesPerSecond)};}
  s.pilotEffects.push(effect);return;
 }
 if(kit.kind==='leaves'){
  const series={count:3},ux=Math.cos(dir),uy=Math.sin(dir);
  for(let i=0;i<3;i++){
   const spread=(i-1)*.16,lateral=(i-1)*.14,x=a.x-ux*.17-uy*lateral,y=a.y-uy*.17+ux*lateral;
   s.pilotEffects.push({...effect,kind:'leaf',angle:dir+spread,x,y,prevX:x,prevY:y,move:{...move,series,strike:i+1},rangeLeft:kit.range,duration:kit.range/kit.speed,speed:kit.speed});
  }
  return;
 }
 const target=cast.target||practiceAim(s.arena,a,move,dir,null);
 effect.target=target;effect.cells=seedCells(s.arena,target,kit.radius);effect.duration=kit.flight;
 effect.x=a.x-Math.cos(dir)*.15;effect.y=a.y-Math.sin(dir)*.15;
 s.pilotEffects.push(effect);
}
function bulbasaurImpact(next,x,y,kind,angle,extra={}){
 next.push({kind:'impact',style:kind,x,y,angle,age:0,duration:kind==='seed'?.72:.34,...extra});
}
function updateBulbasaurEffects(s,dt){
 const next=[];
 for(const fx of s.pilotEffects){
  if(fx.elementRemoved)continue;
  const previous=fx.age,advance=fx.stepRemaining??dt;fx.age+=advance;delete fx.stepRemaining;
  if(fx.kind==='impact'){if(fx.age<fx.duration)next.push(fx);continue;}
  const target=s.actors[1-fx.side],source=fx.source,move=fx.move,kit=move.pilotKit,fire=move.type===10,water=move.type===11;
  if(fx.kind==='fang'){
   if(!fx.hit&&fx.age>=fx.duration*.38){
    if(elementalEnabled(s)){const scale=interceptCloseAttack(s,source,move,fx.angle,kit.range);if(refinedElementalEnabled(s))fx.scale=(fx.scale||1)*(scale??1);}
    fx.hit=true;const end=tracePracticeLine(s.arena,fx,fx.angle,kit.range,kit.radius*.4);
    if(target.hp>0&&distanceToSegment(target.x,target.y,fx,end)<=target.radius+kit.radius){
     hit(s,source,target,move,fx.scale||1);if(elementalEnabled(s))environment(s,move,target.x,target.y,source.side);bulbasaurImpact(next,target.x,target.y,'fang',fx.angle,{element:10,move:move.id,power:nominalEnergy(move)*(fx.scale??1)});
    }else{
     const cover=s.arena.cover.find(o=>o.id===end.coverId&&o.hp>0);
     if(cover)hitCover(s,cover,move,source.side);
     bulbasaurImpact(next,end.x,end.y,'fang',fx.angle,{element:10,move:move.id,power:nominalEnergy(move)*(fx.scale??1)});
    }
   }
   if(fx.age<fx.duration)next.push(fx);continue;
  }
  if(fx.kind==='vine'){
   if(elementalEnabled(s)&&previous<fx.duration*.4&&fx.age>=fx.duration*.4){const scale=interceptCloseAttack(s,source,move,fx.angle,fx.length);if(refinedElementalEnabled(s))fx.scale=(fx.scale||1)*(scale??1);}
   if(!fx.hit&&fx.age<fx.duration&&target.hp>0&&pathTouches(vinePaths(fx),target,kit.radius)){
    fx.hit=true;fx.contactAge=fx.age;fx.contactLength=Math.min(fx.length,Math.max(.15,distance(fx,target)-target.radius*.25));fx.coverHit=true;hit(s,source,target,move,fx.scale||1);if(elementalEnabled(s))environment(s,move,target.x,target.y,source.side);bulbasaurImpact(next,target.x,target.y,'vine',fx.angle,{element:move.type,move:move.id,power:nominalEnergy(move)*(fx.scale??1)});
   }
   if(!fx.coverHit&&fx.coverId!==null&&fx.age>=fx.duration*.4){
    fx.coverHit=true;const cover=s.arena.cover.find(o=>o.id===fx.coverId&&o.hp>0);
    if(cover){hitCover(s,cover,move,source.side);bulbasaurImpact(next,cover.x,cover.y,'vine',fx.angle,{element:move.type,move:move.id,power:nominalEnergy(move)*(fx.scale??1)});}
   }
   if(fx.age<fx.duration)next.push(fx);continue;
  }
  if(fx.kind==='leaf'){
   const from={x:fx.x,y:fx.y},travel=Math.min(fx.rangeLeft,fx.speed*advance);
   const path=refinedElementalEnabled(s)?s.projectilePaths?.get(fx)||projectilePathV6(s,fx,advance):null,to=path?.trace||tracePracticeLine(s.arena,from,fx.angle,travel,kit.radius*.55);
   fx.prevX=fx.x;fx.prevY=fx.y;fx.x=path?.endX??to.x;fx.y=path?.endY??to.y;fx.rangeLeft-=Math.hypot(fx.x-from.x,fx.y-from.y);
   const t=path?circleEntry(path.x,path.y,path.fullEndX-path.x,path.fullEndY-path.y,target.x,target.y,target.radius+kit.radius):Infinity;
   const reached=path?target.invuln<=0&&Number.isFinite(t)&&t<=(path.limitT??1)+1e-8&&(!to.blocked||t<to.t-1e-6):distanceToSegment(target.x,target.y,from,to)<=target.radius+kit.radius;
   if(target.hp>0&&reached){
    const damage=hit(s,source,target,move,fx.scale||1);if(refinedElementalEnabled(s)&&damage>0&&fx.infusion&&fx.infusion!==move.type)exposeActor(s,target,fx.infusion,.045,source);if(elementalEnabled(s))environment(s,move,target.x,target.y,source.side,refinedElementalEnabled(s)?{power:nominalEnergy(move)*(fx.scale||1)}:{});bulbasaurImpact(next,target.x,target.y,'leaf',fx.angle,{element:move.type,move:move.id,power:nominalEnergy(move)*(fx.scale??fx.clashScale??1)*(fx.mediumScale??1),infusion:fx.infusion});continue;
   }
   if(to.blocked){
    if(elementalEnabled(s))environment(s,move,fx.x,fx.y,source.side);
    const cover=s.arena.cover.find(o=>o.id===to.coverId&&o.hp>0);
    if(cover)hitCover(s,cover,{...move,power:move.power/3},source.side);
    if(refinedElementalEnabled(s)&&to.barrier)damageAttackBarrier(s,to.barrier,move);
    bulbasaurImpact(next,fx.x,fx.y,'leaf',fx.angle,{element:move.type,move:move.id,power:nominalEnergy(move)*(fx.scale??fx.clashScale??1)*(fx.mediumScale??1),infusion:fx.infusion});continue;
   }
   if(fx.rangeLeft>1e-6&&fx.age<fx.duration)next.push(fx);else{if(elementalEnabled(s))environment(s,move,fx.x,fx.y,source.side);bulbasaurImpact(next,fx.x,fx.y,'leaf',fx.angle,{element:move.type,move:move.id,power:nominalEnergy(move)*(fx.scale??fx.clashScale??1)*(fx.mediumScale??1),infusion:fx.infusion});}
   continue;
  }
  if(fx.kind==='seed'){
   if(fx.age<fx.duration){next.push(fx);continue;}
   let fieldTiles=fx.cells;
   if(refinedElementalEnabled(s)){
    fx.scale=(fx.scale||1)*interceptCloseAttack(s,source,move,fx.angle,kit.range,fx.target,fx.cells);
    elementalEnvironment(s,move,fx.target.x,fx.target.y,source.side,{cells:fx.cells,radius:kit.radius,pilotKind:fire?'flame':water?'wet':'bulba-seeds'});
    fieldTiles=[];
   }else if(elementalEnabled(s)){
    interceptCloseAttack(s,source,move,fx.angle,kit.range,fx.target);
    for(const object of objectsNear(s.arena,fx.target.x,fx.target.y,kit.radius))markObject(s,object,move.type,source.side);
    fieldTiles=fx.cells.filter(index=>{
     const x=index%s.arena.width+.5,y=Math.floor(index/s.arena.width)+.5;
     const other=s.fields.find(f=>fieldContains(f,s.arena,x,y)&&FIELD_TYPES[f.kind]&&FIELD_TYPES[f.kind]!==move.type&&attackReaction(move.type,FIELD_TYPES[f.kind]).mode==='field');
     if(!other)return true;
     const reaction=attackReaction(move.type,FIELD_TYPES[other.kind]);
     consumeFieldCells(s,other,x,y,.71);addField(s,reaction.field,x,y,.85,2.8,source.side);return false;
    });
   }
   const airborne=target.mode==='fly'||target.mode==='dig'||target.volatile.jump&&Math.sin(Math.PI*target.volatile.jump/.43)*.9>.42;
   if(target.hp>0&&!airborne&&onSeedTiles(s.arena,fx.cells,target.x,target.y)){hit(s,source,target,move,fx.scale||1);if(target.hp>0&&!fire&&!water){target.volatile.trainingRoot=1.2;target.dodge=0;}else if(target.hp>0&&water)target.volatile.tideSlow=1.2;}
   for(const cover of s.arena.cover)if(cover.hp>0&&fx.cells.includes(cover.index))hitCover(s,cover,move,source.side);
   if(fieldTiles.length){
    if(s.fields.length>=MAX_FIELDS)s.fields.shift();
    s.fields.push({id:elementalEnabled(s)?s.nextFieldId++:s.tick*100+s.fields.length,kind:fire?'flame':water?'wet':'bulba-seeds',pilot:true,moveId:move.id,x:fx.target.x,y:fx.target.y,cells:fieldTiles,radius:kit.radius,life:kit.fieldLife,initialLife:kit.fieldLife,owner:source.side,pulse:0});
    rebuildDynamic(s);emit(s,{type:'field',kind:fire?'flame':water?'wet':'bulba-seeds',side:source.side,x:fx.target.x,y:fx.target.y,radius:kit.radius,pilotFx:true});
   }
   bulbasaurImpact(next,fx.target.x,fx.target.y,'seed',fx.angle,{cells:fx.cells,element:move.type,move:move.id,power:nominalEnergy(move)*(fx.scale??1)});continue;
  }
  if(fx.kind==='solar'){
   if(source.hp<=0||source.stamina<=0||source.volatile.stun>0||['sleep','freeze'].includes(source.status?.kind)||distance(source,fx)>.18){
    source.pilotLockUntil=s.time;source.volatile.recovery=Math.min(source.volatile.recovery||0,kit.recovery);continue;
   }
   const end=beamEnd(s,fx);fx.length=end.length;fx.coverId=end.coverId;
   if(elementalEnabled(s))applyBeamTerrain(s,fx,end);
   const nextPulse=()=>.08+fx.pulse/kit.pulsesPerSecond;
   while(fx.pulse<fx.series.count&&previous<nextPulse()&&fx.age>=nextPulse()){
    if(beamTouchesActor(s,fx,end,target,kit.radius)){
     const amount=hit(s,source,target,{...move,series:fx.series,strike:fx.pulse+1},(fx.clashScale??1)*(fx.mediumScale??1));if(refinedElementalEnabled(s)&&amount>0&&fx.infusion&&fx.infusion!==move.type)exposeActor(s,target,fx.infusion,.026,source);bulbasaurImpact(next,target.x,target.y,'solar',fx.angle,{element:move.type,move:move.id,power:nominalEnergy(move)*(fx.scale??fx.clashScale??1)*(fx.mediumScale??1),infusion:fx.infusion});
    }
    const cover=s.arena.cover.find(o=>o.id===end.coverId&&o.hp>0);
    if(cover){hitCover(s,cover,{...move,power:move.power/fx.series.count},source.side);bulbasaurImpact(next,cover.x,cover.y,'solar',fx.angle,{element:move.type,move:move.id,power:nominalEnergy(move)*(fx.scale??fx.clashScale??1)*(fx.mediumScale??1),infusion:fx.infusion});}
    if(refinedElementalEnabled(s)&&end.barrier)damageAttackBarrier(s,end.barrier,{...move,power:move.power/fx.series.count});
    fx.pulse++;
   }
   if(fx.age<fx.duration)next.push(fx);
  }
 }
 s.pilotEffects=next;
}
function releaseMove(s,a,m,dir){
 if(refinedElementalEnabled(s))m=refinedMoveGeometry(m);
 const b=opponent(s,a);
 if(elementalEnabled(s)&&m.shape==='beam'&&m.class===3&&!m.series){startBeam(s,a,m,dir);return;}
 action(a,m.body,.42);if(m.original&&castOriginal(s,a,b,m,dir)){
  if(elementalEnabled(s)&&m.class!==1&&m.power>0&&['melee','reach','lunge','area'].includes(m.shape)){const reach=Math.min(m.range,distance(a,b)),target={x:a.x+Math.cos(dir)*reach,y:a.y+Math.sin(dir)*reach};interceptCloseAttack(s,a,m,dir,m.range,m.shape==='area'?target:null);environment(s,m,target.x,target.y,a.side);}
  return;
 }const v={x:Math.cos(dir),y:Math.sin(dir)};const target={x:a.x+v.x*m.range,y:a.y+v.y*m.range};
 if(m.shape==='self'){if(m.slug==='focus-energy')a.volatile['focus-energy']=20;if(m.slug==='laser-focus')a.volatile['laser-focus']=8;if(m.slug==='charge')a.volatile.charge=8;if(m.slug==='tailwind')a.volatile.tailwind=10;if(m.slug==='endure')a.volatile.endure=2;if(['ingrain','aqua-ring'].includes(m.slug))a.volatile.ingrain=14;if(m.slug==='safeguard')a.volatile.safeguard=12;if(m.healing&&!['synthesis','morning-sun','moonlight'].includes(m.slug))healActor(a,a.maxHp*m.healing/100);if(m.statChanges?.length)changeStages(a,m.statChanges);if(m.ailment==='protect'||/protect|detect|endure|shield|barrier|reflect|screen/.test(m.slug)){a.guard=.9;a.shield=Math.min(a.maxHp*.45,a.shield+a.maxHp*.14);}if(m.slug==='reflect')a.volatile.reflect=10;if(m.slug==='light-screen')a.volatile.screen=10;if(m.slug==='haze'){a.stages.fill(0);b.stages.fill(0);}if(m.slug==='substitute'&&a.hp>a.maxHp*.25){a.hp-=a.maxHp*.25;a.shield+=a.maxHp*.25;}if(m.slug==='rest'&&!a.volatile['heal-block']&&!s.actors.some(v=>v.volatile.uproar>0)){a.hp=a.maxHp;a.status={kind:'sleep',time:4,tick:1};}const weather={'rain-dance':'rain','sunny-day':'sun','sandstorm':'sandstorm',hail:'snow',snowscape:'snow'}[m.slug];if(weather){s.arena.weather=weather;s.weatherUntil=s.time+(held(s,a)===WEATHER_ROCK[weather]?32:20);}if(['synthesis','morning-sun','moonlight'].includes(m.slug))healActor(a,a.maxHp*(s.arena.weather==='sun'?.66:s.arena.weather==='clear'?.5:.25));emit(s,{type:'effect',side:a.side,x:a.x,y:a.y,element:m.type,shape:'self',radius:1.4,move:m.id});return;}
 if(m.shape==='lunge'){
  const dx=b.x-a.x,dy=b.y-a.y,reach=a.radius+b.radius;
  const along=dx*v.x+dy*v.y,across=Math.abs(dx*v.y-dy*v.x);
  const step=across<reach&&along>0?Math.min(m.range,Math.max(0,along-Math.sqrt(reach*reach-across*across)+.2)):m.range;
  const steps=Math.max(1,Math.ceil(step*4)),startX=a.x,startY=a.y;
  for(let i=1;i<=steps;i++){
   const x=startX+v.x*step*i/steps,y=startY+v.y*step*i/steps;
   if(!passable(s.arena,x,y,a.mode))break;
   a.x=x;a.y=y;
  }
  if(TRAVEL_ATTACKS[m.slug])land(s,a);
 }
 if(['melee','reach','lunge'].includes(m.shape)){
  const d=distance(a,b),reach=m.shape==='lunge'?1.5:m.range;
  const contactScale=(m.contactScale??1)*(elementalEnabled(s)?interceptCloseAttack(s,a,m,dir,reach)??1:1);
  if(d<reach+a.radius+b.radius&&Math.abs(radians(angle(a,b)-dir))<1.25&&!strikeBlocked(s,a,b))hit(s,a,b,m,contactScale);
  for(const o of s.arena.cover)if(o.hp>0&&distance(a,o)<reach+a.radius+o.radius&&Math.abs(radians(angle(a,o)-dir))<.9&&!wallOnSegment(s.arena,a.x,a.y,o.x,o.y))hitCover(s,o,m,a.side);
  environment(s,m,a.x+v.x*Math.min(reach,d),a.y+v.y*Math.min(reach,d),a.side,refinedElementalEnabled(s)?{power:nominalEnergy(m)*contactScale}:{});
  emit(s,{type:'effect',side:a.side,x:a.x,y:a.y,angle:dir,element:m.type,shape:m.shape,radius:reach,move:m.id,...(refinedElementalEnabled(s)?{power:nominalEnergy(m)}:{})});
 }
 else if(m.shape==='area'){
  const p=m.range>4?target:a,cells=elementalEnabled(s)?fieldCells(s.arena,p.x,p.y,m.radius):null;
  const contactScale=(m.contactScale??1)*(cells?interceptCloseAttack(s,a,m,dir,m.range,p,cells)??1:1);
  if(cells?onSeedTiles(s.arena,cells,b.x,b.y):distance(p,b)<m.radius+b.radius)hit(s,a,b,m,contactScale);
  for(const o of s.arena.cover)if(o.hp>0&&(cells?cells.includes(o.index):distance(p,o)<m.radius+o.radius))hitCover(s,o,m,a.side);
  environment(s,m,p.x,p.y,a.side,refinedElementalEnabled(s)?{cells,radius:m.radius,power:nominalEnergy(m)*contactScale}:{});if(['self-destruct','explosion','misty-explosion'].includes(m.slug))a.hp=0;
  emit(s,{type:'effect',side:a.side,x:p.x,y:p.y,element:m.type,shape:'area',radius:m.radius,move:m.id,...(refinedElementalEnabled(s)?{power:nominalEnergy(m)}:{})});
 }
 else if(m.shape==='status'){if(distance(a,b)<=m.range+b.radius&&Math.abs(radians(angle(a,b)-dir))<.75)hit(s,a,b,m);emit(s,{type:'effect',side:a.side,x:b.x,y:b.y,element:m.type,shape:'status',radius:1.15,move:m.id});}
 else{if(s.projectiles.length>=MAX_PROJECTILES)s.projectiles.shift();s.projectiles.push({side:a.side,sourceIndex:a.index,sourceSpawnTick:a.spawnTick,source:{...a,individual:{...a.individual},stages:[...a.stages],volatile:{...a.volatile}},move:m,x:a.x+v.x*a.radius,y:a.y+v.y*a.radius,vx:v.x*m.speed,vy:v.y*m.speed,life:m.range/m.speed,radius:m.radius,element:m.type,angle:dir});}
}
function canStep(s,a,x,y){
 if(passable(s.arena,x,y,a.mode))return true;
 if(!a.tactical||!a.volatile.jump||Math.sin(Math.PI*a.volatile.jump/.43)*.9<.55||cellAt(s.arena,x,y)==='wall')return false;
 const index=Math.floor(y)*s.arena.width+Math.floor(x);
 return s.arena.cover.some(o=>o.hp>0&&o.material==='rock'&&o.index===index);
}
function moveActor(s,a,dx,dy,dt){if(a.beamUntil>s.time||a.hp<=0||a.volatile.trainingRoot>0||a.status?.kind==='sleep'||a.status?.kind==='freeze'||a.volatile.stun>0)return;const pilotFactor=a.pilot?(a.cast?.move.pilotKit?.chargeMove??(a.pilotLockUntil>s.time?0:1))*(a.dodge>0?1:.76):a.dodge>0?1:a.practiceTarget?.82:elementalEnabled(s)?.82:1;if(pilotFactor===0)return;const seedSlow=s.practice&&s.fields.some(f=>f.kind==='bulba-seeds'&&f.owner!==a.side&&fieldContains(f,s.arena,a.x,a.y))?.68:1;const ab=ability(s,a),weather=weatherOf(s),weatherBoost=ab===33&&weather==='rain'||ab===34&&weather==='sun'||ab===146&&weather==='sandstorm';const speedStat=a.stats[5]*stageFactor(a.stages[5])*(held(s,a)===264?1.5:1)*(weatherBoost?1.6:1)*(ab===95&&a.status?1.5:1)*(ab===84&&!a.individual.held&&a.startedHeld?1.5:1);const terr=terrainModifier(a,s.arena);const l=len(dx,dy);if(a.dodge>0){dx=a.dodgeX;dy=a.dodgeY;}else if(l>1){dx/=l;dy/=l;}if(!dx&&!dy)return;const castingMovement=elementalEnabled(s)&&!a.pilot?(a.cast?(a.cast.move.windup>.7?.12:.24):a.volley?.rampage?.5:a.volley?.move?.class===2?.35:1):1;const speed=castingMovement*(elementalEnabled(s)?exposureSpeed(a):1)*passiveFactor(s,a,'speed',{other:opponent(s,a)})*pilotFactor*seedSlow*(a.tactical&&a.dodge>0?7.67/2.5:(2.7+Math.min(3.3,Math.sqrt(speedStat)*.29)))*terr.speed*(a.status?.kind==='paralysis' ? (a.tactical?.82:.62) : 1)*(a.cast?.move.shape==='self'?.25:a.cast?.move.shape==='lunge'?.55:a.cast?.move.shape==='melee'?.62:1)*(a.dodge>0?2.5:1)*(a.volatile.recharge>0?.35:a.cast?.move.slug==='bide'?.24:a.volley?.rampage?.6:a.volley?.move?.class===2?.75:1)*(a.volatile.trap>0 ? .35 : 1)*(a.volatile.tideSlow>0?.8:1)*(a.volatile.tailwind>0?1.4:1)*(s.room?.kind==='trick-room'?(speedStat>opponent(s,a).stats[5]?.8:1.25):1);const x=clamp(a.x+dx*speed*dt,1,s.arena.width-1),y=clamp(a.y+dy*speed*dt,1,s.arena.height-1);const oldX=a.x,oldY=a.y;if(canStep(s,a,x,a.y))a.x=x;if(canStep(s,a,a.x,y))a.y=y;a.travel+=Math.hypot(a.x-oldX,a.y-oldY);if(!a.cast&&a.dodge<=0&&!a.volatile.jump&&!(a.pilot&&a.pilotLockUntil>s.time)){a.angle=Math.atan2(dy,dx);action(a,a.mode==='fly'||a.mode==='swim'?'walk':'walk',.17);}const b=opponent(s,a),d=distance(a,b),required=a.radius+b.radius;if(d<required&&a.mode!== 'fly'&&b.mode!=='fly'&&a.mode!=='dig'&&b.mode!=='dig'){const u=angle(b,a);const qx=b.x+Math.cos(u)*required,qy=b.y+Math.sin(u)*required;if(passable(s.arena,qx,qy,a.mode)){a.x=qx;a.y=qy;}}}
function tacticalUtility(s,a,b,m){
 switch(m.slug){
  case 'pain-split':return b.hp>a.hp?Math.min(140,(b.hp-a.hp)*1.6):0;
  case 'psych-up':return Math.max(0,b.stages.reduce((sum,v,i)=>sum+v-a.stages[i],0))*18;
  case 'power-swap':return Math.max(0,b.stages[1]+b.stages[3]-a.stages[1]-a.stages[3])*30;
  case 'guard-swap':return Math.max(0,b.stages[2]+b.stages[4]-a.stages[2]-a.stages[4])*25;
  case 'power-split':return b.stats[1]+b.stats[3]>(a.stats[1]+a.stats[3])*1.4?65:0;
  case 'guard-split':return b.stats[2]+b.stats[4]>(a.stats[2]+a.stats[4])*1.4?65:0;
  case 'speed-swap':return b.stats[5]>a.stats[5]*1.4?75:0;
  case 'belly-drum':return a.hp>a.maxHp*.8&&a.stages[1]<2?65:0;
  case 'curse':return a.species.types.includes(8)?a.hp>a.maxHp*.8&&!b.volatile.curse?70:0:a.stages[1]<2?50:0;
  case 'mist':return a.volatile.mist?0:24;
  case 'recycle':return !a.individual.held&&a.lastConsumed?55:0;
  case 'sleep-talk':return a.status?.kind==='sleep'?85:0;
  case 'nightmare':return b.status?.kind==='sleep'&&!b.volatile.nightmare?70:0;
  case 'heal-block':return b.volatile['heal-block']?0:b.individual.moves.some(id=>{const m=MOVES.get(id);return m?.healing||HEALING_MOVES.has(m?.slug);})?70:20;
  case 'rest':return a.hp<a.maxHp*.35?120:0;
  case 'lock-on':case 'mind-reader':return a.lockOn?0:30;
  case 'torment':return b.volatile.torment?0:45;
  case 'embargo':return b.individual.held&&!b.volatile.embargo?55:0;
  case 'destiny-bond':return a.hp<a.maxHp*.22?75:0;
  case 'perish-song':return !b.volatile['perish-song']&&s.teams[a.side].some((v,i)=>i!==a.index&&v.hp>0)?b.volatile['switch-lock']?90:45:0;
  case 'spite':return b.lastSlot>0&&b.individual.pp[b.lastSlot-1]>0?38:0;
  case 'stockpile':return a.stockpile?28:42;
  case 'swallow':return a.hp<a.maxHp*.65?110+(a.stockpile||0)*20:0;
  case 'bide':return a.hp>a.maxHp*.5&&b.cast?.move.class>1?75:0;
  case 'final-gambit':return s.teams[a.side].some((v,i)=>i!==a.index&&v.hp>0)&&a.hp>0&&b.hp<=a.hp&&a.hp<a.maxHp*.6?b.hp:0;
  case 'taunt':case 'encore':case 'disable':return b.volatile[m.slug]?0:Number.isInteger(b.lastSlot)?50:10;
  case 'toxic':return b.status?.kind==='poison'&&!b.status.toxic?60:b.status?0:65;
  default:return null;
 }
}
function evadeProjectile(s,a){
 if(a.dodge>0||a.stamina<=35||a.cast?.t<.18)return false;
 for(const p of s.projectiles){
  if(p.side===a.side||!canHitMode(a,p.move)||!moveMatchup(p.move,a.species.types))continue;
  const dx=a.x-p.x,dy=a.y-p.y,speed2=p.vx*p.vx+p.vy*p.vy;
  const arrival=(dx*p.vx+dy*p.vy)/Math.max(1,speed2);
  if(arrival<0||arrival>.3||Math.hypot(dx-p.vx*arrival,dy-p.vy*arrival)>p.radius+a.radius+.3)continue;
  if(s.rng.next()>.45)continue;
  const speed=Math.sqrt(speed2)||1,x=-p.vy/speed,y=p.vx/speed;
  const choices=[{x,y},{x:-x,y:-y}].filter(v=>passable(s.arena,a.x+v.x*1.5,a.y+v.y*1.5,a.mode));
  choices.sort((u,v)=>terrainModifier({...a,x:a.x+u.x*1.5,y:a.y+u.y*1.5},s.arena).damage-terrainModifier({...a,x:a.x+v.x*1.5,y:a.y+v.y*1.5},s.arena).damage);
  if(choices.length){const dir=choices[0];return dodge(s,a,dir.x,dir.y);}
 }
 return false;
}
// Shared perception rule for solo rendering and AI. Local two-player screens remain public.
export function combatVisible(s,observer,target){
 if(!s.tactical||s.mode==='local-pvp'||observer===target||distance(observer,target)<=(observer.overtime?3.4:2.2)||target.volatile.revealed>0||target.cast||target.beamUntil>s.time||target.pilotLockUntil>s.time||target.mode!=='walk')return true;
 const concealed=(s.practice||elementalEnabled(s)?concealedByPlants(s.arena,target):cellAt(s.arena,target.x,target.y)==='forest')&&!s.fields.some(f=>['flame','wildfire'].includes(f.kind)&&fieldContains(f,s.arena,target.x,target.y))||s.fields.some(f=>['mist','steam','dust','growth','root-patch','shadow-mist','water-mist'].includes(f.kind)&&fieldContains(f,s.arena,target.x,target.y));
 return !concealed&&!target.volatile.underleafVeil;
}
export function aiInput(s,a,b){
 if(!combatVisible(s,a,b)){
  evadeProjectile(s,a);
  if(b.decoy?.until>s.time){const elapsed=2.8-(b.decoy.until-s.time);a.lastSeenOpponent={x:clamp(b.decoy.x+Math.cos(b.decoy.dir)*elapsed,1,s.arena.width-2),y:clamp(b.decoy.y+Math.sin(b.decoy.dir)*elapsed,1,s.arena.height-2)};}
  const patrol=s.arena.plants?.length?s.arena.plants:s.arena.objectives;
  const goal=a.lastSeenOpponent||patrol[(a.patrolIndex||0)%patrol.length];
  if(!goal)return {x:0,y:0};
  if(distance(a,goal)<.5){a.lastSeenOpponent=null;a.patrolIndex=(a.patrolIndex||0)+1;a.aiPoint=null;return {x:0,y:0};}
  if(!a.aiPoint||s.time>=a.aiTimer||distance(a,a.aiPoint)<.35){
   a.aiTimer=s.time+.25;
   a.aiPoint=pathTo(s.arena,a,goal,hazardCosts(s.arena,a,s.fields));
  }
  const dx=a.aiPoint.x-a.x,dy=a.aiPoint.y-a.y,dist=Math.hypot(dx,dy)||1;
  return {x:dx/dist,y:dy/dist};
 }
 a.lastSeenOpponent={x:b.x,y:b.y};
 if(s.arena.plants&&(a.hp<a.maxHp*.72||a.stamina<40)){
  const goal=s.arena.plants.filter(p=>p.kind==='fruit'&&p.ready<=s.time&&!(p.elementalBlockedUntil>s.time)).sort((x,y)=>distance(a,x)-distance(a,y))[0];
  if(goal&&distance(a,goal)<6){
   if(distance(a,goal)<.8)return {};
   const point=pathTo(s.arena,a,goal,hazardCosts(s.arena,a,s.fields)),dx=point.x-a.x,dy=point.y-a.y,length=Math.hypot(dx,dy)||1;
   return {x:dx/length,y:dy/length};
  }
 }
 const d=distance(a,b),theta=angle(a,b),forecast={...s,rng:{next:()=>.5}};
 let chosen=0,chosenMove=null,range=a.volley?.move.range||1.4,best=-Infinity;
 for(let i=0;i<5;i++){
  const base=chooseMove(a,i);if(!usableMove(s,a,i,base))continue;
  const m=contextualMove(forecast,a,b,base),self=m.shape==='self';
  if(!self&&!canHitMode(b,m)&&!(m.class!==1&&lockMatches(s,a.lockOn,b)))continue;
  if(!self&&m.class===1&&immuneStatus(b.species.types,m.ailment))continue;
  const groundImmune=m.type===5&&!groundedFor(s,b,m)&&(ability(s,b)===26||held(s,b)===584);
  const effective=a.tactical&&m.slug==='basic'?1:groundImmune?0:moveMatchup(m,attackTypes(s,b,m),ability(s,a));
  const originalUtility=m.original?(m.role==='Defense'?(b.cast?100:5):m.slug==='steady-breath'?100-a.stamina:m.slug==='mending-circle'?(1-a.hp/a.maxHp)*120:m.role==='Mobility'?(d>4?50:8):m.role==='Stealth / Recon'?12:m.role==='Terrain'?25:m.role==='Support'?30:null):null;
  const utility=originalUtility??tacticalUtility(s,a,b,m)??(m.slug==='transform'&&!a.transformedOriginal?120:self?(m.healing&&a.hp<a.maxHp*.55?160:m.statChanges?.length&&a.stages[1]<2?48:0):m.class===1?(b.status?8:45):m.power*(m.expectedHits||1)*(m.effect===28||m.slug==='uproar'||m.slug==='raging-fury'?.66:1)*effective*(a.species.types.includes(m.type)?1.5:1));
  const effectiveRange=m.shape==='area'&&m.range<=4.2?m.radius:m.range;
  const sacrifice=['explosion','self-destruct','misty-explosion','final-gambit'].includes(m.slug);
  if(a.tactical&&sacrifice&&(a.hp/a.maxHp>.35||d>effectiveRange+b.radius||strikeBlocked(s,a,b)))continue;
  const value=utility-(self?0:Math.max(0,d-effectiveRange)*9)+s.rng.next()*6;
  if(value>best){chosen=i;chosenMove=m;range=self?1.4:effectiveRange;best=value;}
 }
 if(a.cap.swim&&['water','deep'].includes(cellAt(s.arena,a.x,a.y)))setMode(s,a,'swim');
 const evaded=evadeProjectile(s,a);
 if(!evaded&&b.cast&&b.cast.t<.2&&d<4&&a.stamina>35){
  if(a.tactical&&UNDERGROUND_COUNTERS.has(b.cast.move.slug))jump(s,a);
  else if(s.rng.next()<(a.tactical?.22:.06))dodge(s,a,Math.cos(theta+1.57),Math.sin(theta+1.57));
 }
 if(chosenMove&&(chosenMove.shape==='self'||d<=range+(chosenMove.shape==='area'?0:a.radius)+b.radius)&&best>2)attack(s,a,chosen,theta);
 if(a.mode==='walk'&&d>range&&a.stamina>50){
  const terr=terrainModifier(a,s.arena);
  if(terr.speed<.8){if(a.cap.fly)setMode(s,a,'fly');else if(a.cap.dig)setMode(s,a,'dig');}
 }
 if(!a.aiPoint||s.time>=a.aiTimer||distance(a,a.aiPoint)<.4){
  a.aiTimer=s.time+.25;
  const risks=hazardCosts(s.arena,a,s.fields);
  a.aiPoint=pathTo(s.arena,a,tacticalGoal(s,a,b,range,risks),risks);
 }
 const dir=angle(a,a.aiPoint),speed=d>range*.75?1:.55;
 return {x:Math.cos(dir)*speed,y:Math.sin(dir)*speed};
}
function aiChooseReserve(s){
 if(s.mode!=='solo'||s.time<(s.aiSwitchAt||0)||s.switchCooldown[1]>0)return;
 const a=s.actors[1],b=s.actors[0];s.aiSwitchAt=s.time+4;if(a.cast||a.volley||a.dodge>0||a.hp<=0)return;
 if(a.volatile['perish-song']>0&&a.volatile['perish-song']<5){const next=s.teams[1].findIndex((v,i)=>i!==a.index&&v.hp>0);if(next>=0&&switchActor(s,1,next))return;}
 const score=(sp,moves,hp,max)=>{
  const offence=Math.max(...moves.map(id=>{const m=MOVES.get(id);return m&&m.class!==1?moveMatchup(m,b.species.types):.4;}),.4);
  const defence=Math.max(...b.individual.moves.map(id=>{const m=MOVES.get(id);return m&&m.class!==1?moveMatchup(m,sp.types):.4;}),.4);
  return offence*.55-defence*.25+hp/Math.max(1,max)*1.25;
 };
 let best=score(a.species,a.individual.moves,a.hp,a.maxHp)+.6,index=-1;
 for(const [i,v] of s.teams[1].entries()){if(i===a.index||v.hp<=0)continue;const sp=SPECIES.get(v.id),value=score(sp,v.moves,v.hp,calculateStats(sp,v)[0]);if(value>best){best=value;index=i;}}
 if(index>=0)switchActor(s,1,index);
}
function contactExposure(s,a,weather){
 if((a.nextTerrainExposure??0)>s.time||a.mode==='fly'||a.mode==='dig'||a.volatile.jump>0)return;
 a.nextTerrainExposure=s.time+.5;
 const ground=s.arena.grid[Math.floor(a.y)*s.arena.width+Math.floor(a.x)];
 if(ground==='lava')exposeActor(s,a,10,.055,null);
 else if(['water','deep'].includes(ground)||weather==='rain')exposeActor(s,a,11,.045,null);
 else if(ground==='ice'||ground==='snow')exposeActor(s,a,15,.018,null);
 else if(ground==='sand'&&weather==='sandstorm')exposeActor(s,a,5,.012,null);
}
function tickActor(s,a,dt,input){if(a.hp<=0)return;a.passiveHealing=passiveFactor(s,a,'heal');a.overtime=Boolean(a.tactical&&s.time>=s.limit*.8);for(const v of Object.values(a.buildup||{}))if(s.time-v.last>2)v.value=Math.max(0,v.value-15*dt);const ab=ability(s,a),weather=weatherOf(s);if(ab===3&&s.tick%180===0)changeStages(a,[[6,1]]);if((ab===44||ab===87)&&weather==='rain')healActor(a,a.maxHp*.009*dt);if(ab===115&&weather==='snow')healActor(a,a.maxHp*.009*dt);if((ab===87||ab===94)&&weather==='sun')a.hp=Math.max(0,a.hp-a.maxHp*.007*dt);if(ab===93&&weather==='rain'&&s.tick%90===0)a.status=null;if(ab===139&&!a.individual.held&&a.lastConsumed&&isBerry(a.lastConsumed)&&s.tick%180===0&&(weather==='sun'||s.rng.next()<.5)){a.individual.held=a.lastConsumed;a.lastConsumed=null;}if(ab===61&&a.status&&s.tick%120===0&&s.rng.next()<.3)a.status=null;if(held(s,a)===211)healActor(a,a.maxHp*.012*dt);if(!a.volatile['heal-block']&&ability(s,opponent(s,a))!==127&&[132,135].includes(held(s,a))&&a.hp<a.maxHp*(ab===82?.6:.5)){a.hp=Math.min(a.maxHp,a.hp+(held(s,a)===132?10:a.maxHp*.25));consume(a);}const heldId=ability(s,opponent(s,a))===127&&[...Object.keys(STATUS_BERRIES).map(Number),132,135,131,136,137,138,139,140].includes(held(s,a))?null:held(s,a),cure=STATUS_BERRIES[heldId];
 if(cure&&(a.status&&(cure==='any'||a.status.kind===cure)||a.volatile.confusion&&(cure==='any'||cure==='confusion'))){if(cure&&(cure==='any'||a.status?.kind===cure))a.status=null;if(cure==='any'||cure==='confusion')delete a.volatile.confusion;consume(a);}
 if(heldId===131){const slot=a.individual.pp.findIndex(pp=>pp===0);if(slot>=0){a.individual.pp[slot]=Math.min(10,MOVES.get(a.individual.moves[slot])?.pp||10);consume(a);}}
 if(!a.volatile['heal-block']&&[136,137,138,139,140].includes(heldId)&&a.hp/a.maxHp<(ab===82?.5:.25)){a.hp=Math.min(a.maxHp,a.hp+a.maxHp/3);consume(a);}
 if(heldId===191&&a.stages.some(v=>v<0)){a.stages=a.stages.map(v=>Math.max(0,v));consume(a);}
 if(heldId===196&&['taunt','encore','disable','torment','infatuation'].some(k=>a.volatile[k])){for(const k of ['taunt','encore','disable','torment','infatuation'])delete a.volatile[k];consume(a);}
 const rival=opponent(s,a);
 if(a.lockOn&&!lockMatches(s,a.lockOn,rival))delete a.lockOn;
 if(a.volatile.encore>0&&a.encoredSlot>0&&a.individual.pp[a.encoredSlot-1]===0)delete a.volatile.encore;
 if(a.trappedBy&&(a.trappedBy.uid!==rival.individual.uid||a.trappedBy.spawnTick!==rival.spawnTick)){delete a.trappedBy;delete a.volatile['switch-lock'];}
 for(let i=0;i<a.cd.length;i++)a.cd[i]=Math.max(0,a.cd[i]-dt);for(const k of ['dodge','invuln','guard','hitFlash','actionTime','boost','modeTimer'])a[k]=Math.max(0,a[k]-dt);for(const k of Object.keys(a.volatile)){a.volatile[k]=k==='perish-song'?a.perishUntil-s.time:a.volatile[k]-dt;if(a.volatile[k]<=1e-9){delete a.volatile[k];if(k==='trainingShield'){a.shield=Math.max(0,a.shield-(a.trainingShieldRemaining||0));a.trainingShieldRemaining=0;}if(k==='jump'&&!passable(s.arena,a.x,a.y,a.mode))Object.assign(a,landingSpot(s.arena,a.x,a.y));if(k==='yawn')applyAilment(s,a,'sleep',4);if(k==='perish-song'){delete a.perishUntil;a.hp=0;}}}if(a.tactical&&a.dodge<=.23&&a.dodge>.10)a.invuln=Math.max(a.invuln,dt*1.1);if(a.actionTime===0)a.action='idle';a.actionAge+=dt;if((a.mode==='dig'||a.mode==='fly')&&a.modeTimer===0){Object.assign(a,landingSpot(s.arena,a.x,a.y));a.mode='walk';}if(a.mode==='swim'&&!['water','deep'].includes(cellAt(s.arena,a.x,a.y)))a.mode='walk';if(a.mode==='walk'&&a.cap.swim&&['water','deep'].includes(cellAt(s.arena,a.x,a.y)))a.mode='swim';const terr=terrainModifier(a,s.arena);const regen=a.tactical!==false&&(a.volatile.focusDelay>0||a.cast?.move.slug==='steady-breath')?0:10*terr.regen*(elementalEnabled(s)&&a.volatile.haunted>0?.80:1)*passiveFactor(s,a,'regen',{other:opponent(s,a)});a.stamina=clamp(a.stamina+dt*(a.mode==='fly'||a.mode==='dig'?-4/passiveFactor(s,a,'regen',{other:opponent(s,a)}):regen),0,100);if(s.terrain?.kind==='grassy'&&a.mode!=='fly')healActor(a,a.maxHp*.01*dt);if(a.stamina===0&&a.mode!=='walk'){Object.assign(a,landingSpot(s.arena,a.x,a.y));a.mode='walk';}if(a.volatile.curse>0)a.hp=Math.max(0,a.hp-a.maxHp*.025*dt);if(a.volatile['leech-seed']>0){const lost=Math.min(a.hp,a.maxHp*.035*dt);a.hp-=lost;const b=opponent(s,a);if(ability(s,a)===64)b.hp=Math.max(0,b.hp-lost);else healActor(b,lost);}if(a.volatile.ingrain>0)healActor(a,a.maxHp*.024*dt);if(a.volatile.nightmare>0&&a.status?.kind==='sleep')a.hp=Math.max(0,a.hp-a.maxHp*.035*dt);else delete a.volatile.nightmare;if(weather==='sandstorm'&&ab!==142&&held(s,a)!==690&&!a.species.types.some(t=>[5,6,9].includes(t)))a.hp=Math.max(0,a.hp-a.maxHp*.003*dt);if(terr.damage&&ab!==98)a.hp=Math.max(0,a.hp-a.maxHp*terr.damage*dt);if(elementalEnabled(s))contactExposure(s,a,weather);if(a.status){a.status.time-=dt;a.status.tick-=dt;if(a.status.tick<=0){
 a.status.tick+=1;
 if(a.status.kind==='poison'&&ab===90)healActor(a,a.maxHp*.025);
 else if(ab!==98&&(a.status.kind==='burn'||a.status.kind==='poison')){
  let fraction=a.tactical?(a.status.kind==='poison'?.008:.009):(a.status.kind==='poison'?.025:.018);
  if(a.status.toxic){a.status.counter=Math.min(8,(a.status.counter||0)+1);fraction=(a.tactical?.003:.0125)*a.status.counter;}
  a.hp=Math.max(0,a.hp-a.maxHp*fraction);
 }
}if(a.status.time<=0)a.status=null;}
 if(input.mode)setMode(s,a,input.mode);if(input.cancel)cancelCast(s,a);if(input.struggle)struggle(s,a);if(input.jump)jump(s,a);if(input.dodge){const moving=Math.hypot(input.x||0,input.y||0)>.01;dodge(s,a,moving?input.x||0:Math.cos(a.angle),moving?input.y||0:Math.sin(a.angle));}if(Number.isInteger(input.attack))attack(s,a,input.attack,Number.isFinite(input.angle)?input.angle:combatVisible(s,a,opponent(s,a))?angle(a,opponent(s,a)):a.angle,input.target||(a.pilot&&combatVisible(s,a,opponent(s,a))?opponent(s,a):null));moveActor(s,a,input.x||0,input.y||0,dt);if(a.cast){
 if(a.volatile.stun>0||a.status?.kind==='freeze'||a.status?.kind==='sleep'&&!SLEEP_ATTACKS.has(a.cast.move.slug)){if(TRAVEL_ATTACKS[a.cast.move.slug])land(s,a);a.cast=null;emit(s,{type:'status',side:a.side,kind:'interrupted',x:a.x,y:a.y});}
 else {a.cast.t-=dt;if(a.cast.t<=0)finishCast(s,a,a.cast);}
 }
 if(a.volley){
  if(a.hp<=0||a.status?.kind==='freeze'||a.status?.kind==='sleep'||a.volatile.stun>0||a.volley.stopped){a.volley=null;delete a.volatile.uproar;}
  else {a.volley.timer-=dt;if(a.volley.timer<=0)releaseVolley(s,a);}
 }
 for(const o of s.arena.objectives){
  if(a.tactical){
   o.capture??=[0,0];
   if(o.ready>s.time||distance(a,o)>=1.1||distance(opponent(s,a),o)<1.1){o.capture[a.side]=0;continue;}
   o.capture[a.side]+=dt;if(o.capture[a.side]<.6-1e-9)continue;o.capture[a.side]=0;
  }
  if(o.ready<=s.time&&distance(a,o)<1.1){
   o.ready=o.oneShot?Infinity:s.time+(a.tactical?15:13);
   if(o.kind==='shield')a.shield=Math.min(a.maxHp*.5,a.shield+a.maxHp*(a.tactical?.08:.22));
   else if(o.kind==='energy')a.stamina=a.tactical?Math.min(100,a.stamina+20):100;
   else a.boost=8;
   s.score[a.side]++;emit(s,{type:'powerup',kind:o.kind,side:a.side,x:o.x,y:o.y});
  }
 }
}
function segmentDistance(x0,y0,x1,y1,x,y){
 const dx=x1-x0,dy=y1-y0,t=clamp(((x-x0)*dx+(y-y0)*dy)/(dx*dx+dy*dy||1),0,1);
 return Math.hypot(x0+t*dx-x,y0+t*dy-y);
}
function wallOnSegment(map,x0,y0,x1,y1){
 const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)*5));
 for(let i=1;i<=n;i++){const x=x0+(x1-x0)*i/n,y=y0+(y1-y0)*i/n;if(x<0||y<0||x>=map.width||y>=map.height||cellAt(map,x,y)==='wall')return {x,y};}
 return null;
}
function strikeBlocked(s,a,b){
 if(wallOnSegment(s.arena,a.x,a.y,b.x,b.y))return true;
 return a.mode!=='fly'&&b.mode!=='fly'&&s.arena.cover.some(o=>o.hp>0&&segmentDistance(a.x,a.y,b.x,b.y,o.x,o.y)<o.radius);
}
function startBeam(s,actor,move,dir){
 const sustained=['flamethrower','hydro-pump','ice-beam','psybeam','solar-beam','thunderbolt','hyper-beam','dragon-breath','hydro-cannon','steel-beam','meteor-beam'].includes(move.slug);
 const duration=sustained?Math.max(1,Math.min(2.5,(move.tacticalPotency||move.power)/65)):.5;
 const count=Math.max(1,Math.round(duration*6)),active=count/6;
 actor.beamUntil=s.time+active;actor.volatile.recovery=Math.max(actor.volatile.recovery||0,active+(move.recovery||.2));
 action(actor,move.body,active+.08);
 const beam={kind:'beam',id:s.tick*2+actor.side,side:actor.side,source:actor,move,angle:dir,x:actor.x,y:actor.y,age:0,duration:active,pulse:0,series:{count,beam:true},range:move.range};
 const end=beamEnd(s,beam);beam.length=end.length;s.beams.push(beam);
}
function liveBeams(s){
 const beams=[...(s.beams||[]),...(s.pilotEffects||[]).filter(f=>f.kind==='solar')];
 return beams.filter(f=>f.source.hp>0&&!f.elementRemoved&&(!refinedElementalEnabled(s)||f.source===s.actors[f.side]&&f.source.stamina>0&&!f.source.volatile.stun&&!['sleep','freeze'].includes(f.source.status?.kind)&&distance(f.source,f)<=.18));
}
function beamMediumV6(s,beam,length){
 const revision=s.fieldRevision??0,cached=beam.mediumTrace;
 if(cached?.tick===s.tick&&cached.revision===revision&&cached.length===length)return cached;
 const path={x:beam.x,y:beam.y,endX:beam.x+Math.cos(beam.angle)*length,endY:beam.y+Math.sin(beam.angle)*length,radius:beam.move.radius,limitT:1};
 let remaining=1,limit=length,infusion=null;
 if(s.fields.length&&length>.01){
  const contacts=[];
  for(const field of fieldsAlongPath(s,path)){const point=fieldTouchPoint(s,field,path);if(point)contacts.push({field,point});}
  contacts.sort((a,b)=>a.point.t-b.point.t||a.field.id-b.field.id);
  for(const {field,point} of contacts){
   const reaction=fieldContactV6(beam.move.type,field.kind,nominalEnergy(beam.move)*remaining,field.energy??1);if(!reaction)continue;
   if(reaction.scale)remaining=Math.min(1.20,remaining*reaction.scale);
   if(reaction.stop){limit=length*point.t;remaining*=.65;break;}
   if(reaction.consume)remaining*=clamp(1-(field.energy??1)*.12,.68,.94);
   if(reaction.infusion&&reaction.pass)infusion=reaction.infusion;
  }
 }
 return (beam.mediumTrace={tick:s.tick,revision,length,limit,scale:Math.max(.30,remaining),infusion});
}
function beamEnd(s,beam){
 const range=beam.range||beam.move.pilotKit?.range||beam.move.range,radius=beam.move.radius||.4;
 let trace;
 if(refinedElementalEnabled(s)){
  const revision=s.arena.coverRevision||0,barrierRevision=s.arena.attackBarrierRevision||0;
  if(beam.rawTrace?.tick===s.tick&&beam.rawTrace.revision===revision&&beam.rawTrace.barrierRevision===barrierRevision)trace=beam.rawTrace.trace;
  else{
   trace=traceBattleLine(s.arena,beam,beam.angle,range,radius*.54,{phaseCover:beam.move.type===8&&beam.move.class===3,side:beam.side});
   beam.rawTrace={tick:s.tick,revision,barrierRevision,trace};
  }
 }else trace=tracePracticeLine(s.arena,beam,beam.angle,range,radius*.45);
 let cutoff=Math.min(beam.clashLength??Infinity,beam.interceptUntil>s.time?beam.interceptLength:Infinity);
 if(refinedElementalEnabled(s)){
  const medium=beamMediumV6(s,beam,Math.min(trace.length,cutoff));
  cutoff=Math.min(cutoff,medium.limit);beam.mediumScale=medium.scale;beam.infusion=medium.infusion;
 }
 if(cutoff<trace.length){
  const length=Math.max(0,cutoff);
  return {x:beam.x+Math.cos(beam.angle)*length,y:beam.y+Math.sin(beam.angle)*length,length,coverId:null,barrier:null,blocked:true};
 }
 return trace;
}
function applyBeamTerrain(s,beam,end){
 if((beam.nextTerrain??0)>s.time)return;
 beam.nextTerrain=s.time+.6;
 if(refinedElementalEnabled(s)){
  const start=Math.min(.55,end.length),x=beam.x+Math.cos(beam.angle)*start,y=beam.y+Math.sin(beam.angle)*start;
  const cells=cellsAlongLine(s.arena,x,y,end.x,end.y,Math.min(1.1,beam.move.radius*.8+.24));
  if(cells.length)elementalEnvironment(s,beam.move,end.x,end.y,beam.side,{cells,radius:beam.move.radius,power:nominalEnergy(beam.move)*.72*(beam.clashScale??1)*(beam.mediumScale??1)});
  return;
 }
 const step=1.55;
 for(let d=.8;d<end.length;d+=step)environment(s,{...beam.move,radius:.65},beam.x+Math.cos(beam.angle)*d,beam.y+Math.sin(beam.angle)*d,beam.side);
 if(end.coverId!==null)environment(s,beam.move,end.x,end.y,beam.side);
}
function beamTouchesActor(s,beam,end,target,radius){
 if(target.hp<=0)return false;
 if(refinedElementalEnabled(s)&&end.blocked){
  const along=(target.x-beam.x)*Math.cos(beam.angle)+(target.y-beam.y)*Math.sin(beam.angle);
  if(along>end.length+target.radius*.1)return false;
 }
 return segmentDistance(beam.x,beam.y,end.x,end.y,target.x,target.y)<=target.radius+radius;
}
function damageAttackBarrier(s,barrier,move){
 if(!barrier||barrier.life<=0)return;
 barrier.hp??=barrier.kind==='prism-screen'?25:65;
 barrier.hp-=Math.max(1,nominalEnergy(move)*.42);
 if(barrier.hp<=0){barrier.life=0;s.arena.attackBarrierRevision=(s.arena.attackBarrierRevision||0)+1;invalidateFieldIndex(s);rebuildDynamicV6(s);}
}
function finishBeam(s,beam){
 if(beam.source.beamUntil>s.time)beam.source.beamUntil=s.time;
 if(beam.source.pilotLockUntil>s.time)beam.source.pilotLockUntil=s.time;
 beam.source.volatile.recovery=Math.min(beam.source.volatile.recovery||0,beam.move.recovery||.2);
}
function updateBeams(s,dt){
 const next=[];
 for(const beam of s.beams||[]){
  const a=beam.source,b=s.actors[1-beam.side];
  if(beam.elementRemoved||s.actors[beam.side]!==a||a.hp<=0||a.stamina<=0||a.volatile.stun>0||['sleep','freeze'].includes(a.status?.kind)||distance(a,beam)>.18){finishBeam(s,beam);continue;}
  beam.age+=dt;const end=beamEnd(s,beam);beam.length=end.length;applyBeamTerrain(s,beam,end);
  while(beam.pulse<beam.series.count&&beam.age+1e-8>=.07+beam.pulse/6){
   const move={...beam.move,resolved:true,series:beam.series,strike:beam.pulse+1};
   if(beamTouchesActor(s,beam,end,b,move.radius)){const amount=hit(s,a,b,move,(beam.clashScale??1)*(beam.mediumScale??1));if(refinedElementalEnabled(s)&&amount>0&&beam.infusion&&beam.infusion!==move.type)exposeActor(s,b,beam.infusion,.026,a);}
   const cover=s.arena.cover.find(o=>o.id===end.coverId&&o.hp>0);
   if(cover)hitCover(s,cover,{...move,power:move.power/beam.series.count},beam.side);
   if(refinedElementalEnabled(s)&&end.barrier)damageAttackBarrier(s,end.barrier,{...move,power:move.power/beam.series.count});
   beam.pulse++;
  }
  if(beam.age<beam.duration-1e-8)next.push(beam);else finishBeam(s,beam);
 }
 s.beams=next;
}
function beamMeeting(a,b,ea,eb,weights=null){
 const ax=ea.x-a.x,ay=ea.y-a.y,bx=eb.x-b.x,by=eb.y-b.y,deltaX=b.x-a.x,deltaY=b.y-a.y;
 const al=Math.hypot(ax,ay),bl=Math.hypot(bx,by);if(al<.05||bl<.05)return null;
 const det=ax*by-ay*bx;
 if(Math.abs(det)>al*bl*.12){
  const t=(deltaX*by-deltaY*bx)/det,u=(deltaX*ay-deltaY*ax)/det;
  if(t>=0&&t<=1&&u>=0&&u<=1)return {x:a.x+ax*t,y:a.y+ay*t,alongA:t*al,alongB:u*bl};
 }else if((ax*bx+ay*by)<0){
  const ux=ax/al,uy=ay/al,offset=Math.abs(deltaX*uy-deltaY*ux);
  if(offset>(a.move.radius+b.move.radius)*.9)return null;
  const s=deltaX*ux+deltaY*uy,e=(eb.x-a.x)*ux+(eb.y-a.y)*uy;
  const low=Math.max(0,Math.min(s,e)),high=Math.min(al,Math.max(s,e));
  if(low>high)return null;
  const powerA=weights?.powerA??clashPower(a.move,b.move.type)*(.45+.55*(a.source?.stamina??100)/100),powerB=weights?.powerB??clashPower(b.move,a.move.type)*(.45+.55*(b.source?.stamina??100)/100),q=low+(high-low)*powerA/(powerA+powerB);
  return {x:a.x+ux*q,y:a.y+uy*q,alongA:q,alongB:Math.max(0,Math.min(bl,Math.abs(s-q)))};
 }
 return null;
}
function encounterBeams(a,b,endA,endB,weights){
 const crossing=beamMeeting(a,b,endA,endB,weights);
 if(crossing)return crossing;
 // Thick beams can graze each other even when the centre lines do not cross.
 const dx=endA.x-a.x,dy=endA.y-a.y,ex=endB.x-b.x,ey=endB.y-b.y;
 const lengths=[Math.hypot(dx,dy),Math.hypot(ex,ey)];
 if(lengths[0]<.05||lengths[1]<.05)return null;
 let nearest=null;
 const inspect=(pa,pb,ta,tb)=>{
  const d=(pa.x-pb.x)**2+(pa.y-pb.y)**2;
  if(!nearest||d<nearest.d)nearest={x:(pa.x+pb.x)/2,y:(pa.y+pb.y)/2,alongA:ta*lengths[0],alongB:tb*lengths[1],d};
 };
 for(const t of [0,1]){
  const pa={x:a.x+dx*t,y:a.y+dy*t},tb=segmentTime(b.x,b.y,ex,ey,pa.x,pa.y);
  inspect(pa,{x:b.x+ex*tb,y:b.y+ey*tb},t,tb);
  const pb={x:b.x+ex*t,y:b.y+ey*t},ta=segmentTime(a.x,a.y,dx,dy,pb.x,pb.y);
  inspect({x:a.x+dx*ta,y:a.y+dy*ta},pb,ta,t);
 }
 return nearest?.d<=(a.move.radius+b.move.radius)**2?nearest:null;
}
function reactionField(s,outcome,x,y,radius,owner=-1){
 if(!outcome.field||outcome.field==='grounded')return;
 const power=clamp(Math.sqrt(outcome.powerA*outcome.powerB),12,220),energy=clamp(power/75,.28,2);
 const r=clamp((radius+.55)*(.65+energy*.35),.6,2.6),life=(fieldInfoV6(outcome.field)?.life??2.7)*clamp(.75+.25*energy,.8,1.3);
 addField(s,outcome.field,x,y,r,life,owner,null,{energy});
}
function emitContact(s,outcome,a,b,x,y,radius,sustained=false){
 emit(s,{type:'clash',x,y,element:a.type,otherElement:b.type,radius,reaction:outcome.kind,mode:outcome.rule.mode,power:Math.round(Math.max(outcome.powerA,outcome.powerB)),powerA:Math.round(outcome.powerA),powerB:Math.round(outcome.powerB),residualA:outcome.scaleA,residualB:outcome.scaleB,sustained});
}
function resolveBeamClashesV6(s,dt){
 const beams=liveBeams(s),old=s.beamClashes||[],clashes=[];
 s.activeBeams=beams;
 for(const beam of beams){delete beam.clashLength;beam.clashScale=1;beam.length=beamEnd(s,beam).length;}
 for(let i=0;i<beams.length;i++)for(let j=i+1;j<beams.length;j++){
  const a=beams[i],b=beams[j];if(a.side===b.side)continue;
  // Beam pressure depends on remaining focus. A major advantage can push
  // through; otherwise both streams meet and their contact shifts continuously.
  const outcome=resolveElementalContact(a.move,b.move,(.48+.52*a.source.stamina/100)*(a.mediumScale??1),(.48+.52*b.source.stamina/100)*(b.mediumScale??1));
  if(outcome.pass)continue;
  const meeting=encounterBeams(a,b,beamEnd(s,a),beamEnd(s,b),outcome);if(!meeting)continue;
  const ratio=Math.max(outcome.powerA,outcome.powerB)/Math.max(1,Math.min(outcome.powerA,outcome.powerB));
  const directional=['ground','deflect','disperse','purify'].includes(outcome.rule.mode);
  const breakthrough=directional||ratio>outcome.rule.ratio*1.45;
  for(const [beam,along,residual] of [[a,meeting.alongA,outcome.scaleA],[b,meeting.alongB,outcome.scaleB]]){
   if(!breakthrough||residual<=0||outcome.deflect===(beam===a?'a':'b')){
    beam.clashLength=Math.min(beam.clashLength??Infinity,along);beam.length=beam.clashLength;
   }else beam.clashScale=Math.min(beam.clashScale,residual);
  }
  const previous=old.find(c=>c.a===a&&c.b===b);
  const clash={...meeting,a,b,element:a.move.type,otherElement:b.move.type,kind:outcome.kind,age:(previous?.age||0)+dt,next:previous?.next??s.time,power:Math.max(outcome.powerA,outcome.powerB),powerA:outcome.powerA,powerB:outcome.powerB};
  const load=clamp(Math.sqrt(Math.min(outcome.powerA,outcome.powerB)/70),.55,1.35);
  a.source.stamina=Math.max(0,a.source.stamina-5*load*dt);b.source.stamina=Math.max(0,b.source.stamina-5*load*dt);
  if(clash.next<=s.time){
   clash.next=s.time+.48;
   const radius=Math.max(a.move.radius,b.move.radius);
   emitContact(s,outcome,a.move,b.move,meeting.x,meeting.y,radius,true);
   reactionField(s,outcome,meeting.x,meeting.y,radius);
  }
  clashes.push(clash);
 }
 s.beamClashes=clashes;
}
function resolveBeamClashes(s,dt){
 if(refinedElementalEnabled(s))return resolveBeamClashesV6(s,dt);
 const beams=liveBeams(s),previous=s.beamClashes||[],clashes=[];
 for(const b of beams){delete b.clashLength;b.length=beamEnd(s,b).length;}
 for(let i=0;i<beams.length;i++)for(let j=i+1;j<beams.length;j++){
  const a=beams[i],b=beams[j];if(a.side===b.side)continue;
  const reaction=attackReaction(a.move.type,b.move.type);
  if(reaction.mode==='pass')continue;
  const meeting=beamMeeting(a,b,beamEnd(s,a),beamEnd(s,b));if(!meeting)continue;
  if(reaction.mode!=='ground'||a.move.type===13)a.clashLength=Math.min(a.clashLength??Infinity,meeting.alongA);
  if(reaction.mode!=='ground'||b.move.type===13)b.clashLength=Math.min(b.clashLength??Infinity,meeting.alongB);
  a.length=a.clashLength??a.length;b.length=b.clashLength??b.length;
  const prior=previous.find(c=>c.a===a&&c.b===b),field= reaction.field==='grounded'?null:reaction.field;
  const clash={...meeting,a,b,element:a.move.type,otherElement:b.move.type,kind:field||reaction.mode,age:(prior?.age||0)+dt,next:prior?.next??s.time};
  a.source.stamina=Math.max(0,a.source.stamina-5*dt);b.source.stamina=Math.max(0,b.source.stamina-5*dt);
  if(clash.next<=s.time){
   clash.next=s.time+.45;
   emit(s,{type:'clash',x:meeting.x,y:meeting.y,element:a.move.type,otherElement:b.move.type,radius:Math.max(a.move.radius,b.move.radius),reaction:clash.kind,sustained:true});
   if(field)addField(s,field,meeting.x,meeting.y,1.7,2.8,-1);
  }
  clashes.push(clash);
 }
 s.beamClashes=clashes;
}
function seedPosition(p,age=p.age){
 const t=clamp(age/p.duration,0,1);
 return {x:p.x+(p.target.x-p.x)*t,y:p.y+(p.target.y-p.y)*t,z:.5*(1-t)+Math.sin(Math.PI*t)*1.35};
}
function attackProjectiles(s){
 return [...s.projectiles,...(s.pilotEffects||[]).filter(f=>f.kind==='leaf'||f.kind==='seed'&&seedPosition(f).z<.75)].filter(p=>!p.elementRemoved);
}
function projectilePathV6(s,p,dt){
 if(p.kind==='seed'){
  const a=seedPosition(p),b=seedPosition(p,p.age+dt);
  return {x:a.x,y:a.y,endX:b.x,endY:b.y,fullEndX:b.x,fullEndY:b.y,limitT:1,radius:Math.min(.42,p.move.radius*.24),dt};
 }
 const vx=p.vx??Math.cos(p.angle)*p.speed,vy=p.vy??Math.sin(p.angle)*p.speed;
 const speed=Math.hypot(vx,vy),travel=Math.min(speed*dt,p.rangeLeft??Infinity,(Number.isFinite(p.life)?speed*Math.max(0,p.life):Infinity));
 const radius=p.radius??p.move.radius??.4,dir=speed>.001?Math.atan2(vy,vx):p.angle||0;
 const phaseCover=p.move.type===8&&p.move.class===3||p.move.slug==='arcing-pellet'&&p.life>dt*2;
 const trace=traceBattleLine(s.arena,p,dir,travel,radius*.7,{phaseCover,side:p.side});
 const dx=Math.cos(dir)*travel,dy=Math.sin(dir)*travel,target=s.actors[1-p.side];
 const targetT=target.hp>0&&!p.legHit&&target.invuln<=0&&!(p.move.slug==='arcing-pellet'&&p.life>dt*2)?circleEntry(p.x,p.y,dx,dy,target.x,target.y,radius+target.radius):Infinity;
 const limitT=Math.min(trace.t,targetT);
 return {x:p.x,y:p.y,endX:p.x+dx*limitT,endY:p.y+dy*limitT,fullEndX:p.x+dx,fullEndY:p.y+dy,limitT,radius,trace,dt,targetT};
}
function projectilePath(s,p,dt){
 if(refinedElementalEnabled(s))return projectilePathV6(s,p,dt);
 if(p.kind==='seed'){
  const a=seedPosition(p),b=seedPosition(p,p.age+dt);
  return {x:a.x,y:a.y,endX:b.x,endY:b.y,radius:Math.min(.4,p.move.radius*.24)};
 }
 const vx=p.vx??Math.cos(p.angle)*p.speed,vy=p.vy??Math.sin(p.angle)*p.speed,travel=Math.min(Math.hypot(vx,vy)*dt,p.rangeLeft??Infinity);
 const end=tracePracticeLine(s.arena,p,Math.atan2(vy,vx),travel,(p.radius??p.move.radius)*.45);
 return {x:p.x,y:p.y,endX:end.x,endY:end.y,radius:p.radius??p.move.radius};
}
function deflectProjectile(s,p,angle){
 if(p.kind==='seed'){
  const at=seedPosition(p),range=Math.max(.8,distance(at,p.target)),remaining=Math.max(.18,p.duration-p.age);
  p.x=at.x;p.y=at.y;p.age=0;p.duration=remaining;
  p.target={x:clamp(at.x+Math.cos(angle)*range,1,s.arena.width-2),y:clamp(at.y+Math.sin(angle)*range,1,s.arena.height-2)};
  p.cells=seedCells(s.arena,p.target,p.move.pilotKit.radius);p.angle=angle;p.scale=(p.scale||1)*.8;return;
 }
 const velocity=Math.hypot(p.vx??0,p.vy??0);
 p.angle=angle;
 if(Number.isFinite(p.vx)){p.vx=Math.cos(angle)*velocity;p.vy=Math.sin(angle)*velocity;}
 p.scale=(p.scale||1)*.8;
}
function projectileField(s,p,path){
 if(p.kind==='seed')return;
 const fields=s.fields.filter(f=>f.life>0&&!f.pending&&(f.cells?f.cells.some(index=>segmentDistance(path.x,path.y,path.endX,path.endY,index%s.arena.width+.5,Math.floor(index/s.arena.width)+.5)<.71+path.radius):segmentDistance(path.x,path.y,path.endX,path.endY,f.x,f.y)<f.radius+path.radius));
 for(const field of fields){
  if(p.touchedFields?.includes(field.id))continue;
  const base=FIELD_TYPES[field.kind];
  if(!base||base===p.move.type)continue;
  (p.touchedFields??=[]).push(field.id);
  const type=p.move.type,reaction=attackReaction(type,base);
  if(reaction.mode==='ground'){p.elementRemoved=true;return;}
  if(reaction.mode!=='field')continue;
  const transformed=type===12&&base===10?10:type===11&&base===13?13:type===11&&base===15?15:null;
  if(transformed){
   p.element=transformed;p.move={...p.move,type:transformed,resolved:true};p.scale=(p.scale||1)*.85;
   emit(s,{type:'effect',kind:'transformed',x:p.x,y:p.y,element:transformed,shape:'impact',radius:.65});
  }else if(reaction.field==='steam'||reaction.field==='dispel'){
   consumeFieldCells(s,field,p.x,p.y,1.2);p.elementRemoved=true;addField(s,reaction.field,p.x,p.y,1.4,2.8,-1);return;
  }
 }
}
function fieldTouchPoint(s,field,path){
 const dx=(path.fullEndX??path.endX)-path.x,dy=(path.fullEndY??path.endY)-path.y,map=s.arena;
 let t=Infinity;
 if(field.cells){for(const index of field.cells)t=Math.min(t,sweptTileEntry(path.x,path.y,dx,dy,index%map.width,Math.floor(index/map.width),path.radius));}
 else t=circleEntry(path.x,path.y,dx,dy,field.x,field.y,field.radius+path.radius);
 if(!Number.isFinite(t)||t>(path.limitT??1)+1e-8)return null;
 return {x:path.x+dx*t,y:path.y+dy*t,t};
}
function applyFieldContactV6(s,p,path,field,point){
 if(field.life<=0||p.elementRemoved||p.fieldContacts?.has(field.id))return;
 const power=nominalEnergy(p.move)*(p.scale??1),reaction=fieldContactV6(p.move.type,field.kind,power,field.energy??1);if(!reaction)return;
 (p.fieldContacts??=new Set()).add(field.id);
 if(reaction.consume)consumeFieldAtV6(s,field,point.x,point.y,Math.max(.7,path.radius+.35));
 if(reaction.field&&reaction.field!=='grounded')addField(s,reaction.field,point.x,point.y,Math.max(.75,path.radius+.45),fieldInfoV6(reaction.field)?.life??2.1,-1,p.move.id,{energy:clamp(power/75,.3,1.65)});
 if(reaction.scale)p.scale=Math.min(1.25,(p.scale??1)*reaction.scale);
 if(reaction.infusion&&reaction.pass){
  const converted=reaction.convert??(p.move.type===12&&reaction.infusion===10||p.move.type===11&&reaction.infusion===15);
  if(converted){p.element=reaction.infusion;p.move={...p.move,type:reaction.infusion,resolved:true,visualTypeChanged:true};}else p.infusion=reaction.infusion;
  p.scale=(p.scale??1)*.93;
  emit(s,{type:'effect',kind:'transformed',reaction:reaction.field,x:point.x,y:point.y,element:reaction.infusion,shape:'impact',radius:.6,power,move:p.move.id});
 }
 if(reaction.stop){p.elementRemoved=true;emit(s,{type:'effect',kind:'absorbed',reaction:reaction.field,x:point.x,y:point.y,element:p.move.type,shape:'impact',radius:.6,power,move:p.move.id});}
}
function redirectShot(s,p,path,other,contact){
 const heading=p.angle??Math.atan2(p.vy,p.vx),sign=p.side===0?1:-1;
 const offset=Math.PI*(.42+.12*Math.abs(Math.sin(heading-(other.angle||0))));
 const saved=p.scale??1,t=contact.t??0,travel=path.dt??0;
 if(p.kind==='seed')p.age+=travel*t;
 else{p.x=path.x+((path.fullEndX??path.endX)-path.x)*t;p.y=path.y+((path.fullEndY??path.endY)-path.y)*t;if(Number.isFinite(p.rangeLeft))p.rangeLeft-=Math.hypot(p.x-path.x,p.y-path.y);}
 if(travel>0)p.stepRemaining=travel*(1-t);
 deflectProjectile(s,p,heading+sign*offset);
 p.scale=saved;
 s.projectilePaths?.delete(p);
}
function applyShotResult(s,p,path,residual,deflect,other,contact){
 if(residual<=1e-6){p.elementRemoved=true;return;}
 if(residual<1)p.scale=(p.scale||1)*residual;
 if(deflect)redirectShot(s,p,path,other,contact);
}
function conductiveContactV6(s,p,path){
 if((p.element??p.move.type)!==13||p.conducted)return null;
 const map=s.arena,dx=(path.fullEndX??path.endX)-path.x,dy=(path.fullEndY??path.endY)-path.y,radius=Math.max(.12,path.radius*.7);
 let first=null;
 for(const index of cellsAlongLine(map,path.x,path.y,path.endX,path.endY,radius)){
  const tx=index%map.width,ty=Math.floor(index/map.width),kind=materialForSurface(cellAt(map,tx+.5,ty+.5));
  const object=(map.reactiveCells?.get(index)||[]).some(o=>!o.destroyed&&(materialForObject(o)==='metal'||o.elemental?.kind==='soaked'));
  if(kind!=='water'&&kind!=='metal'&&!object&&!fieldsAtCell(s,index).some(f=>WET_FIELDS.has(f.kind)))continue;
  const t=sweptTileEntry(path.x,path.y,dx,dy,tx,ty,radius);
  if(t<=(path.limitT??1)&&(!first||t<first.t))first={t,index,x:path.x+dx*t,y:path.y+dy*t};
 }
 return first;
}
function depositConductionV6(s,p,path,point){
 if(p.conducted)return;p.conducted=true;
 const map=s.arena,index=point.index,x=index%map.width+.5,y=Math.floor(index/map.width)+.5;
 addField(s,'shock',x,y,Math.max(1,path.radius*2.4),2.8,p.side,p.move.id,{cells:[index],energy:clamp(nominalEnergy(p.move)*(p.scale??1)/75,.28,2)});
}
function resolveElementalProjectilesV6(s,dt){
 const shots=attackProjectiles(s),paths=new Map();s.projectilePaths=paths;
 if(!shots.length)return;
 const contacts=[],beams=s.activeBeams||liveBeams(s);
 for(let i=0;i<shots.length;i++){
  const p=shots[i],path=projectilePathV6(s,p,dt);paths.set(p,path);
  if(p.kind!=='seed')for(const field of fieldsAlongPath(s,path)){
   if(p.fieldContacts?.has(field.id))continue;
   const point=fieldTouchPoint(s,field,path);if(point)contacts.push({kind:0,i,order:field.id??0,point,field});
  }
  const conductor=conductiveContactV6(s,p,path);if(conductor)contacts.push({kind:1,i,order:conductor.index,point:conductor});
  for(let j=0;j<beams.length;j++){
   const beam=beams[j];if(beam.side===p.side||beam.elementRemoved)continue;
   const end=beamEnd(s,beam),point=capsuleContact(path,beam.x,beam.y,end.x,end.y,path.radius+beam.move.radius);
   if(point)contacts.push({kind:3,i,order:j,point,beam});
  }
 }
 for(const [i,j] of opposingShotPairs(s.arena,paths,shots)){
  const point=sweptContact(paths.get(shots[i]),paths.get(shots[j]));if(point)contacts.push({kind:2,i,order:j,point});
 }
 contacts.sort((a,b)=>a.point.t-b.point.t||a.kind-b.kind||a.i-b.i||a.order-b.order);
 for(const contact of contacts){
  const {kind,i,order,point,field,beam}=contact,p=shots[i],path=paths.get(p);
  if(p.elementRemoved||!path)continue;
  if(kind===0){applyFieldContactV6(s,p,path,field,point);continue;}
  if(kind===1){depositConductionV6(s,p,path,point);continue;}
  if(kind===2){
   const q=shots[order],other=paths.get(q);if(q.elementRemoved||!other)continue;
   const outcome=resolveElementalContact(p.move,q.move,p.scale??1,q.scale??1);if(outcome.pass)continue;
   const radius=Math.max(path.radius,other.radius);emitContact(s,outcome,p.move,q.move,point.x,point.y,radius);reactionField(s,outcome,point.x,point.y,radius);
   applyShotResult(s,p,path,outcome.scaleA,outcome.deflect==='a',q,point);applyShotResult(s,q,other,outcome.scaleB,outcome.deflect==='b',p,point);continue;
  }
  // Earlier contacts can have shortened the beam. Recheck its live end.
  const end=beamEnd(s,beam);if(point.along>end.length+path.radius||beam.elementRemoved)continue;
  const outcome=resolveElementalContact(beam.move,p.move,(beam.clashScale??1)*(beam.mediumScale??1),p.scale??1);if(outcome.pass)continue;
  const radius=Math.max(path.radius,beam.move.radius);emitContact(s,outcome,beam.move,p.move,point.x,point.y,radius);reactionField(s,outcome,point.x,point.y,radius);
  if(outcome.scaleA<=1e-6||outcome.deflect==='a'){
   beam.interceptLength=Math.min(beam.interceptUntil>s.time?beam.interceptLength:Infinity,point.along);beam.interceptUntil=s.time+.22;beam.clashLength=Math.min(beam.clashLength??Infinity,point.along);
  }else beam.clashScale=Math.min(beam.clashScale??1,outcome.scaleA);
  applyShotResult(s,p,path,outcome.scaleB,outcome.deflect==='b',beam,point);
 }
 s.projectiles=s.projectiles.filter(p=>!p.elementRemoved);if(s.pilotEffects)s.pilotEffects=s.pilotEffects.filter(p=>!p.elementRemoved);
}
function resolveElementalProjectiles(s,dt){
 if(refinedElementalEnabled(s))return resolveElementalProjectilesV6(s,dt);
 const shots=attackProjectiles(s),paths=new Map(shots.map(p=>[p,projectilePath(s,p,dt)]));
 for(const p of shots)projectileField(s,p,paths.get(p));
 for(let i=0;i<shots.length;i++){
  const p=shots[i],a=paths.get(p);if(p.elementRemoved)continue;
  for(let j=i+1;j<shots.length;j++){
   const q=shots[j],b=paths.get(q);if(q.side===p.side||q.elementRemoved)continue;
   if(segmentDistance(a.x-b.x,a.y-b.y,a.endX-b.endX,a.endY-b.endY,0,0)>a.radius+b.radius+.12)continue;
   const reaction=attackReaction(p.move.type,q.move.type);if(reaction.mode==='pass')continue;
   const x=(a.endX+b.endX)/2,y=(a.endY+b.endY)/2;
   emit(s,{type:'clash',x,y,element:p.move.type,otherElement:q.move.type,radius:Math.max(a.radius,b.radius),reaction:reaction.field||reaction.mode});
   if(reaction.mode==='field'){p.elementRemoved=q.elementRemoved=true;addField(s,reaction.field,x,y,1.7,3.5,-1);break;}
   if(reaction.mode==='ground'){(p.move.type===13?p:q).elementRemoved=true;if(p.elementRemoved)break;continue;}
   if(reaction.mode==='deflect'){
    const shot=p.move.type===14?q:p;deflectProjectile(s,shot,(shot.angle??Math.atan2(shot.vy,shot.vx))+Math.PI*.62);continue;
   }
   const pa=clashPower(p.move,q.move.type,p.scale||1),pb=clashPower(q.move,p.move.type,q.scale||1);
   if(pa>pb*1.45){q.elementRemoved=true;p.scale=(p.scale||1)*.72;}
   else if(pb>pa*1.45){p.elementRemoved=true;q.scale=(q.scale||1)*.72;break;}
   else{p.elementRemoved=q.elementRemoved=true;break;}
  }
 }
 for(const p of shots){
  if(p.elementRemoved)continue;const path=paths.get(p);
  for(const beam of liveBeams(s)){
   if(beam.side===p.side)continue;const end=beamEnd(s,beam);
   const probe={x:path.x,y:path.y,move:{...p.move,radius:path.radius}},probeEnd={x:path.endX,y:path.endY};
   const intersect=beamMeeting(beam,probe,end,probeEnd);
   const near=segmentDistance(beam.x,beam.y,end.x,end.y,path.endX,path.endY)<=path.radius+beam.move.radius;
   if(!intersect&&!near)continue;
   const reaction=attackReaction(beam.move.type,p.move.type);if(reaction.mode==='pass')continue;
   const x=intersect?.x??path.endX,y=intersect?.y??path.endY;
   emit(s,{type:'clash',x,y,element:beam.move.type,otherElement:p.move.type,radius:beam.move.radius,reaction:reaction.field||reaction.mode});
   if(reaction.mode==='deflect'&&beam.move.type===14)deflectProjectile(s,p,(p.angle||0)+Math.PI*.7);
   else if(reaction.mode==='ground'&&beam.move.type===13){beam.clashLength=Math.min(beam.clashLength??Infinity,distance(beam,{x,y}));beam.length=beam.clashLength;}
   else{p.elementRemoved=true;if(reaction.mode==='field')addField(s,reaction.field,x,y,1.4,2.8,-1);}
   break;
  }
 }
 s.projectiles=s.projectiles.filter(p=>!p.elementRemoved);
 if(s.pilotEffects)s.pilotEffects=s.pilotEffects.filter(p=>!p.elementRemoved);
}
function interceptCloseAttackV6(s,actor,move,dir,range,area=null,cells=null){
 let remaining=1;
 const contactInside=(point,radius=0)=>area?(cells?onSeedTiles(s.arena,cells,point.x,point.y):distance(area,point)<=move.radius+radius):distance(actor,point)<=range+radius&&Math.abs(radians(angle(actor,point)-dir))<1;
 for(const beam of liveBeams(s)){
  if(beam.side===actor.side)continue;
  const end=beamEnd(s,beam),dx=end.x-beam.x,dy=end.y-beam.y,length=end.length;
  if(length<.05)continue;
  const center=area||{x:actor.x+Math.cos(dir)*range*.52,y:actor.y+Math.sin(dir)*range*.52};
  const q=segmentTime(beam.x,beam.y,dx,dy,center.x,center.y),point={x:beam.x+dx*q,y:beam.y+dy*q};
  if(!contactInside(point,beam.move.radius)||wallOnSegment(s.arena,actor.x,actor.y,point.x,point.y))continue;
  const outcome=resolveElementalContact(move,beam.move,remaining,(beam.clashScale??1)*(beam.mediumScale??1));
  if(outcome.pass)continue;
  if(outcome.scaleB<=.01||outcome.deflect==='b'){
   beam.interceptLength=length*q;beam.interceptUntil=s.time+.36;
   beam.clashLength=Math.min(beam.clashLength??Infinity,beam.interceptLength);
  }else beam.clashScale=Math.min(beam.clashScale??1,outcome.scaleB);
  remaining*=Math.max(.30,outcome.scaleA);
  emitContact(s,outcome,move,beam.move,point.x,point.y,Math.max(.55,beam.move.radius));
  reactionField(s,outcome,point.x,point.y,Math.max(.55,beam.move.radius));
 }
 for(const p of attackProjectiles(s)){
  if(p.side===actor.side)continue;
  const path=projectilePathV6(s,p,0),point={x:path.x,y:path.y};
  if(!contactInside(point,path.radius)||wallOnSegment(s.arena,actor.x,actor.y,point.x,point.y))continue;
  const outcome=resolveElementalContact(move,p.move,remaining,p.scale||1);if(outcome.pass)continue;
  remaining*=Math.max(.30,outcome.scaleA);
  emitContact(s,outcome,move,p.move,point.x,point.y,path.radius);
  reactionField(s,outcome,point.x,point.y,path.radius);
  applyShotResult(s,p,path,outcome.scaleB,outcome.deflect==='b',actor,point);
 }
 return remaining;
}
function interceptCloseAttack(s,actor,move,dir,range,area=null,cells=null){
 if(refinedElementalEnabled(s))return interceptCloseAttackV6(s,actor,move,dir,range,area,cells);
 for(const beam of liveBeams(s)){
  if(beam.side===actor.side)continue;
  const end=beamEnd(s,beam),dx=end.x-beam.x,dy=end.y-beam.y,length=Math.hypot(dx,dy);
  if(length<.05)continue;
  const center=area||{x:actor.x+Math.cos(dir)*range*.52,y:actor.y+Math.sin(dir)*range*.52},q=clamp(((center.x-beam.x)*dx+(center.y-beam.y)*dy)/(length*length),0,1);
  const x=beam.x+dx*q,y=beam.y+dy*q;
  if(area?distance(center,{x,y})>move.radius+beam.move.radius:distance(actor,{x,y})>range+beam.move.radius||Math.abs(radians(angle(actor,{x,y})-dir))>1)continue;
  if(wallOnSegment(s.arena,actor.x,actor.y,x,y))continue;
  const reaction=attackReaction(move.type,beam.move.type);
  if(reaction.mode==='pass'||reaction.mode==='ground'&&beam.move.type!==13)continue;
  if(reaction.mode==='field'||reaction.mode==='ground'||reaction.mode==='deflect'&&move.type===14||clashPower(move,beam.move.type)>clashPower(beam.move,move.type)*.85){
   beam.interceptLength=length*q;beam.interceptUntil=s.time+.42;
   emit(s,{type:'clash',x,y,element:move.type,otherElement:beam.move.type,radius:Math.max(.8,beam.move.radius),reaction:reaction.field||reaction.mode});
   if(reaction.mode==='field')addField(s,reaction.field,x,y,1.3,2.8,-1);
  }
 }
 for(const p of attackProjectiles(s)){
  if(p.side===actor.side)continue;
  const path=projectilePath(s,p,0),point={x:path.x,y:path.y};
  const nearby=area?distance(point,area)<=move.radius+path.radius:distance(actor,point)<=range+path.radius&&Math.abs(radians(angle(actor,point)-dir))<1;
  if(!nearby)continue;
  const reaction=attackReaction(move.type,p.move.type);if(reaction.mode==='pass')continue;
  if(reaction.mode==='deflect'&&move.type===14){deflectProjectile(s,p,(p.angle||0)+Math.PI*.65);continue;}
  if(reaction.mode==='field'||reaction.mode==='ground'&&p.move.type===13||clashPower(move,p.move.type)>clashPower(p.move,move.type,p.scale||1)*.78){
   p.elementRemoved=true;emit(s,{type:'clash',x:point.x,y:point.y,element:move.type,otherElement:p.move.type,radius:.8,reaction:reaction.field||reaction.mode});
   if(reaction.mode==='field')addField(s,reaction.field,point.x,point.y,1.5,3,-1);
  }
 }
}
function impactRevisedProjectile(s,p,x,y,cover=null){
 const energy=clamp(nominalEnergy(p.move)*(p.scale||1)/75,.26,2);
 const impactRadius=Math.max(.58,p.radius*1.25+.30,p.move.impactRadius||0);
 environment(s,p.move,x,y,p.side,{power:nominalEnergy(p.move)*(p.scale||1),radius:impactRadius});
 if(p.infusion&&p.infusion!==p.move.type){
  const kind={13:'shock',4:'toxic-residue',10:'flame',15:'rime'}[p.infusion];
  if(kind)addField(s,kind,x,y,Math.max(.75,p.radius+.4),fieldInfoV6(kind)?.life??2.2,p.side,p.move.id,{energy});
 }
 emit(s,{type:'effect',x,y,side:p.side,element:p.element,shape:'impact',radius:Math.max(.55,p.radius*1.6,p.move.impactRadius||0),move:p.move.id,power:nominalEnergy(p.move)*(p.scale||1),infusion:p.infusion,cover:Boolean(cover),angle:p.angle});
}
function projectileDamageV6(s,p,target,active,scale){
 const caster=active.index===p.sourceIndex&&active.spawnTick===p.sourceSpawnTick?active:p.source||active;
 const before=caster.hp,amount=hit(s,caster,target,p.move,scale);
 if(amount>0&&p.infusion&&p.infusion!==p.move.type)exposeActor(s,target,p.infusion,.045*Math.min(1,scale),caster);
 if(caster!==active&&s.teams[p.side][p.sourceIndex]?.hp>0){const reserve=s.teams[p.side][p.sourceIndex];reserve.hp=clamp(reserve.hp+caster.hp-before,0,caster.maxHp);}
 return {caster,amount};
}
function splashProjectile(s,p,target,active){
 const radius=p.move.impactRadius||0;if(radius<=0||target.hp<=0||p.legHit||target.invuln>0)return;
 const d=distance(p,target);if(d>radius+target.radius)return;
 if(d>.05){const aim=angle(p,target),trace=traceBattleLine(s.arena,p,aim,d,0,{side:p.side});if(trace.blocked&&trace.length<d-target.radius*.4)return;}
 const remaining=clamp(1-d/(radius+target.radius+.01)*.6,.35,.85);
 projectileDamageV6(s,p,target,active,(p.scale??1)*remaining);
}
function conductAlongPath(s,p,path){
 const contact=conductiveContactV6(s,p,path);if(contact)depositConductionV6(s,p,path,contact);
}
function updateProjectilesV6(s,dt){
 const live=[];
 for(const p of s.projectiles){
  if(p.elementRemoved)continue;
  const path=s.projectilePaths?.get(p)||projectilePathV6(s,p,p.stepRemaining??dt);delete p.stepRemaining;
  const target=s.actors[1-p.side],active=s.actors[p.side];
  const dx=path.fullEndX-path.x,dy=path.fullEndY-path.y;
  const t=path.targetT??(target.hp>0&&!p.legHit&&target.invuln<=0?circleEntry(path.x,path.y,dx,dy,target.x,target.y,p.radius+target.radius):Infinity);
  const canHit=t<Infinity&&t<=(path.limitT??1)+1e-8&&(!path.trace?.blocked||t<path.trace.t-1e-6);
  const endX=canHit?path.x+dx*t:path.endX,endY=canHit?path.y+dy*t:path.endY;
  p.prevX=p.x;p.prevY=p.y;p.x=endX;p.y=endY;p.life-=dt;
  conductAlongPath(s,p,{...path,endX,endY});
  if(canHit){
   if(target.volatile.reboundShell>0){
    delete target.volatile.reboundShell;const vx=p.vx;p.vx=-p.vy;p.vy=vx;p.angle+=Math.PI/2;p.legHit=true;p.life=Math.min(p.life,.25);live.push(p);continue;
   }
   const {caster,amount}=projectileDamageV6(s,p,target,active,p.scale??1);
   if(amount>0&&p.move.slug==='air-hook'){if(target.mode==='fly')land(s,target);target.volatile.grounded=2;shiftActor(s,target,angle(target,caster),1.1);}
   impactRevisedProjectile(s,p,p.x,p.y);
   if(!p.returnShard)continue;
   p.legHit=true;
  }else if(path.trace?.blocked){
   const cover=s.arena.cover.find(o=>o.id===path.trace.coverId&&o.hp>0);
   if(cover)hitCover(s,cover,{...p.move,power:nominalEnergy(p.move)*(p.scale||1)},p.side);
   if(path.trace.barrier)damageAttackBarrier(s,path.trace.barrier,{...p.move,power:nominalEnergy(p.move)*(p.scale||1)});
   splashProjectile(s,p,target,active);impactRevisedProjectile(s,p,p.x,p.y,cover);continue;
  }
  if(p.life<=1e-8){
   if(p.returnShard&&!p.returning){p.returning=true;p.legHit=false;p.vx=-p.vx;p.vy=-p.vy;p.angle+=Math.PI;p.life=p.move.range/Math.max(1,p.move.speed);live.push(p);}
   else if(!canHit){splashProjectile(s,p,target,active);impactRevisedProjectile(s,p,p.x,p.y);}
  }else live.push(p);
 }
 s.projectiles=live;
}
function updateProjectiles(s,dt){
 if(refinedElementalEnabled(s))return updateProjectilesV6(s,dt);
 s.projectiles=s.projectiles.filter(p=>!p.elementRemoved);
 for(const p of s.projectiles){p.life-=dt;p.prevX=p.x;p.prevY=p.y;p.x+=p.vx*dt;p.y+=p.vy*dt;}
 const removed=new Set(),neutralized=new Set();
 for(const p of s.projectiles){
  const wall=wallOnSegment(s.arena,p.prevX,p.prevY,p.x,p.y);
  if(wall){p.x=wall.x;p.y=wall.y;removed.add(p);continue;}
  const barrier=s.fields.find(f=>(f.kind==='stone-baffle'||f.kind==='prism-screen'&&f.owner!==p.side)&&f.life>0&&segmentDistance(p.prevX,p.prevY,p.x,p.y,f.x,f.y)<f.radius+p.radius);
  if(barrier){barrier.hp??=barrier.kind==='prism-screen'?25:65;barrier.hp-=p.move.power*.42;if(barrier.hp<=0)barrier.life=0;removed.add(p);continue;}
  const cover=s.arena.cover.filter(o=>o.hp>0&&segmentDistance(p.prevX,p.prevY,p.x,p.y,o.x,o.y)<p.radius+o.radius).sort((a,b)=>Math.hypot(a.x-p.prevX,a.y-p.prevY)-Math.hypot(b.x-p.prevX,b.y-p.prevY))[0];
  if(cover){hitCover(s,cover,p.move,p.side);p.x=cover.x;p.y=cover.y;removed.add(p);continue;}
 }
 if(!elementalEnabled(s))for(const p of s.projectiles){
  if(removed.has(p))continue;
  // Compare relative swept paths to catch fast beams crossing between simulation steps.
  for(const q of s.projectiles){
   if(p===q||q.side===p.side||removed.has(q))continue;
   if(segmentDistance(p.prevX-q.prevX,p.prevY-q.prevY,p.x-q.x,p.y-q.y,0,0)>p.radius+q.radius+.15)continue;
   emit(s,{type:'clash',x:(p.x+q.x)/2,y:(p.y+q.y)/2,element:p.element,otherElement:q.element,radius:Math.max(p.radius,q.radius)});
   const reaction=tileInteraction(TYPES[p.element],TYPES[q.element],true);
   if(reaction&&reaction!=='grounded'){const strength=Math.max(p.move.power||0,q.move.power||0);addField(s,reaction,(p.x+q.x)/2,(p.y+q.y)/2,2.1+Math.min(1.5,strength/100),4);removed.add(p);removed.add(q);neutralized.add(p);neutralized.add(q);break;}
   if(reaction==='grounded'){const electric=p.element===13?p:q;removed.add(electric);neutralized.add(electric);if(electric===p)break;continue;}
   // Unrelated powers clash; a substantially stronger projectile survives at reduced strength.
   const powerP=p.move.power*(p.scale||1),powerQ=q.move.power*(q.scale||1);
   if(powerP>powerQ*1.5){removed.add(q);neutralized.add(q);p.scale=(p.scale||1)*.72;}
   else if(powerQ>powerP*1.5){removed.add(p);neutralized.add(p);q.scale=(q.scale||1)*.72;break;}
   else{removed.add(p);removed.add(q);neutralized.add(p);neutralized.add(q);break;}
  }
 }
 for(const p of s.projectiles){
  if(!removed.has(p)){
   const target=s.actors[1-p.side],active=s.actors[p.side];
   if(target.volatile.reboundShell>0&&segmentDistance(p.prevX,p.prevY,p.x,p.y,target.x,target.y)<p.radius+target.radius){delete target.volatile.reboundShell;const vx=p.vx;p.vx=-p.vy;p.vy=vx;p.angle+=Math.PI/2;p.x+=p.vx*dt;p.y+=p.vy*dt;p.legHit=true;p.life=Math.min(p.life,.25);continue;}
   if(!p.legHit&&target.invuln<=0&&segmentDistance(p.prevX,p.prevY,p.x,p.y,target.x,target.y)<p.radius+target.radius){
    // A projectile keeps its original caster's stats after a team switch.
    const caster=active.index===p.sourceIndex&&active.spawnTick===p.sourceSpawnTick?active:p.source;
    const hpBefore=caster.hp;const actual=hit(s,caster,target,p.move,p.scale||1);if(actual>0&&p.move.slug==='air-hook'){if(target.mode==='fly')land(s,target);target.volatile.grounded=2;shiftActor(s,target,angle(target,caster),1.1);}
    if(caster!==active&&s.teams[p.side][p.sourceIndex]?.hp>0){
     const reserve=s.teams[p.side][p.sourceIndex];reserve.hp=clamp(reserve.hp+caster.hp-hpBefore,0,caster.maxHp);
    }
    if(p.returnShard)p.legHit=true;else removed.add(p);
   }
   if(p.life<=0){
    if(p.returnShard&&!p.returning){p.returning=true;p.legHit=false;p.vx=-p.vx;p.vy=-p.vy;p.angle+=Math.PI;p.life=p.move.range/p.move.speed;}
    else removed.add(p);
   }
  }
  if(!neutralized.has(p)&&p.element===13&&!p.conducted){
   // Check the swept segment so fast beams cannot skip a one-tile channel.
   const steps=Math.max(1,Math.ceil(Math.hypot(p.x-p.prevX,p.y-p.prevY)*4));
   for(let i=0;i<=steps;i++){
    const x=p.prevX+(p.x-p.prevX)*i/steps,y=p.prevY+(p.y-p.prevY)*i/steps;
    if(!['water','deep'].includes(cellAt(s.arena,x,y)))continue;
    p.conducted=true;addField(s,'shock',x,y,p.move.id===0?1.65:2.4,3,p.side);break;
   }
  }
  if(removed.has(p)){
   if(!neutralized.has(p))environment(s,p.move,p.x,p.y,p.side);
   emit(s,{type:'effect',x:p.x,y:p.y,side:p.side,element:p.element,shape:'impact',radius:1.1,move:p.move.id});
  }
 }
 s.projectiles=s.projectiles.filter(p=>!removed.has(p));
}
function immuneField(actor,kind,type){
 const own=actor.species.types;
 if(type===13)return own.includes(5)||own.includes(13);
 if(type===10)return own.includes(10);
 if(type===4)return own.includes(4)||own.includes(9);
 if(type===15)return own.includes(15);
 if(type===8)return own.includes(8);
 if(type===17)return own.includes(8)||own.includes(17);
 if(type===7)return own.includes(7);
 if(['rubble','fracture','metal-shards','splinters'].includes(kind))return own.some(t=>[5,6,9].includes(t));
 return false;
}
function updateFieldsV6(s,dt){
 const weather=weatherOf(s),expired=[],active=[];
 for(const field of s.fields){
  const fire=HOT_FIELDS.has(field.kind),cold=COLD_FIELDS.has(field.kind);
  const decay=weather==='rain'&&fire?1.85:weather==='sun'&&(cold||WET_FIELDS.has(field.kind))?1.5:1;
  field.life-=dt*decay;
  if(field.life<=1e-9)expired.push(field);else active.push(field);
 }
 if(expired.length){s.fields=active;invalidateFieldIndex(s);rebuildDynamicV6(s);}
 for(const field of expired){
  if(!field.pending)continue;
  const target=s.actors[1-field.owner],source=field.pending.source,move=field.pending.move;
  if(field.cells?onSeedTiles(s.arena,field.cells,target.x,target.y):distance(field,target)<field.radius+target.radius)hit(s,source,target,move);
  environment(s,move,field.x,field.y,field.owner,{cells:field.cells,radius:field.radius});
  emit(s,{type:'effect',side:field.owner,x:field.x,y:field.y,element:move.type,shape:'area',radius:field.radius,move:move.id,power:nominalEnergy(move)});
 }
 // Overlapping tiles of the same reaction do not multiply damage by the
 // number of field objects. This also limits the cost of a long beam path.
 const effects=s.actors.map(()=>({damage:new Map(),exposures:new Map(),slow:0,obscure:0,heal:0,push:null}));
 for(const field of s.fields.slice()){
  if(field.pending||field.life<=0)continue;
  field.pulse=(field.pulse??0)-dt;if(field.pulse>0)continue;field.pulse=.65;
  const info=fieldInfoV6(field.kind);if(!info)continue;
  const strength=clamp(field.energy??1,.22,2.2),type=info.type;
  for(const actor of s.actors){
   if(actor.hp<=0||actor.mode==='fly'||actor.mode==='dig'||!fieldContains(field,s.arena,actor.x,actor.y))continue;
   const acc=effects[actor.side],friendly=field.owner===actor.side;
   if(field.kind==='dispel'){
    if(friendly||field.owner===-1){cleanseExposure(actor);delete actor.volatile.dazzled;}
    else{actor.boost=0;actor.guard=0;}
    continue;
   }
   if(field.kind==='mending-circle'){if(friendly)acc.heal=Math.max(acc.heal,.014*strength);continue;}
   if(field.kind==='growth'){if(actor.species.types.includes(12))acc.heal=Math.max(acc.heal,.009*strength);continue;}
   if(field.kind==='anchor-snare'){if(!friendly){actor.volatile.trainingRoot=1.1;field.life=0;}continue;}
   if(field.kind==='spikes'||field.kind==='stealth-rock'){if(!friendly)acc.damage.set(field.kind,.018);continue;}
   if(field.kind==='toxic-spikes'){if(!friendly)applyAilment(s,actor,'poison',8);continue;}
   if(immuneField(actor,field.kind,type))continue;
   if(friendly&&['sticky-web','swarm','root-patch','bulba-seeds','wind','distortion','haunt','shadow-mist'].includes(field.kind))continue;
   if(info.damage){
    const key=HOT_FIELDS.has(field.kind)?10:field.kind==='shock'||field.kind==='static'?13:type;
    let amount=info.damage*strength;
    if(field.kind==='shock'&&field.conductive)amount*=1.35;
    if(type===13&&actor.volatile.soaked>0)amount*=1.18;
    acc.damage.set(key,Math.max(acc.damage.get(key)||0,amount));
   }
   if(info.exposure)acc.exposures.set(info.exposure,Math.max(acc.exposures.get(info.exposure)||0,.034*strength));
   if(info.slow&&!((type===5||field.kind==='mud')&&actor.species.types.includes(5)))acc.slow=Math.max(acc.slow,info.slow*clamp(strength,.6,1.3));
   if(info.obscure)acc.obscure=Math.max(acc.obscure,info.obscure*clamp(strength,.6,1.4));
   if(field.kind==='brittle'&&actor.species.types.includes(9))actor.volatile.brittle=1.4;
   if(field.kind==='current'&&strength>.9&&!friendly&&actor.mode==='walk'&&!actor.species.types.includes(11)){
    if(!acc.push||strength>acc.push.strength)acc.push={dir:angle(field,actor),strength};
   }
  }
 }
 for(const actor of s.actors){
  const acc=effects[actor.side];
  if(actor.hp<=0)continue;
  if(acc.obscure)actor.volatile.obscured=Math.max(actor.volatile.obscured||0,acc.obscure);
  if(acc.slow)actor.volatile.trap=Math.max(actor.volatile.trap||0,acc.slow);
  for(const [type,dose] of acc.exposures)exposeActor(s,actor,type,dose,null);
  if(acc.heal)healActor(actor,actor.maxHp*acc.heal);
  if(acc.push)shiftActor(s,actor,acc.push.dir,Math.min(.34,.16*acc.push.strength));
  if(acc.damage.size&&ability(s,actor)!==98)actor.hp=Math.max(0,actor.hp-actor.maxHp*Math.min(.065,[...acc.damage.values()].reduce((a,b)=>a+b,0)));
 }
}
function updateFields(s,dt){
 if(refinedElementalEnabled(s))return updateFieldsV6(s,dt);
 let changed=false;
 const weather=weatherOf(s);
 for(let i=s.fields.length-1;i>=0;i--){
  const f=s.fields[i],fire=['flame','wildfire','molten','heat-metal'].includes(f.kind);
  const decay=weather==='rain'&&fire?1.8:weather==='sun'&&f.kind==='frozen'?1.6:1;
  f.life-=dt*decay;
  if(f.life<=1e-9){
   s.fields.splice(i,1);changed=true;
   if(f.pending){const target=s.actors[1-f.owner],source=f.pending.source;if(f.cells?onSeedTiles(s.arena,f.cells,target.x,target.y):distance(f,target)<f.radius+target.radius)hit(s,source,target,f.pending.move);if(elementalEnabled(s))environment(s,{...f.pending.move,radius:f.radius},f.x,f.y,f.owner);emit(s,{type:'effect',side:f.owner,x:f.x,y:f.y,element:f.pending.move.type,shape:'area',radius:f.radius,move:f.pending.move.id});}
   continue;
  }
  if(f.pending)continue;
  f.pulse-=dt;if(f.pulse>0)continue;
  f.pulse=.65;
  for(const a of s.actors){
   if(a.hp<=0||!fieldContains(f,s.arena,a.x,a.y)||a.mode==='dig'||a.mode==='fly')continue;
   const t=a.species.types;
   let damage=0;
   if(f.kind==='shock'&&!t.includes(5)&&!t.includes(13)){
    damage=(elementalEnabled(s)?f.conductive:f.cells?.length) ? .033 : .025;
    if(s.rng.next()<.22)applyAilment(s,a,'paralysis',2);
   }
   if(fire&&!t.includes(10)){damage=.025;if(s.rng.next()<.18)applyAilment(s,a,'burn',4);}
   if(['toxic-smoke','toxic-growth','toxic-water'].includes(f.kind)&&!t.includes(4)&&!t.includes(9)){
    damage=.015;if(s.rng.next()<.12)applyAilment(s,a,'poison',5);
   }
   if(f.kind==='frozen'&&!t.includes(15))a.volatile.trap=.8;
   if(['steam','mist','dust'].includes(f.kind))a.volatile.obscured=.85;
   if(f.kind==='hail-field'&&!t.includes(15))damage+=.018;
   if(f.kind==='brittle'&&t.includes(9))a.volatile.brittle=1.3;
   if(f.kind==='rubble'&&!t.some(v=>[5,6].includes(v)))a.volatile.trap=.7;
   if(f.kind==='dispel'){a.boost=0;a.guard=0;}
   if(f.kind==='mud'&&!t.includes(5))a.volatile.trap=.6;
   if(f.kind==='growth'&&t.includes(12))healActor(a,a.maxHp*.014);
   if(f.kind==='mending-circle'&&f.owner===a.side)healActor(a,a.maxHp*.014);
   if(elementalEnabled(s)){
    if(['wet','flood','water-mist','toxic-water'].includes(f.kind))exposeActor(s,a,11,.035,null);
    if(fire&&!t.includes(10))exposeActor(s,a,10,.035,null);
    if(['toxic-smoke','toxic-water','toxic-growth','corrosion'].includes(f.kind)&&!t.includes(4)&&!t.includes(9))exposeActor(s,a,4,.03,null);
    if(['frozen','hail-field'].includes(f.kind))exposeActor(s,a,15,.035,null);
    if(f.kind==='shock'&&!t.includes(5)&&!t.includes(13))exposeActor(s,a,13,.035,null);
    if(f.kind==='sticky-web'&&f.owner!==a.side&&!t.includes(7))a.volatile.webbed=1.1;
    if(f.kind==='distortion'&&f.owner!==a.side&&!t.includes(14))a.volatile.disoriented=1;
    if(f.kind==='shadow-mist'&&f.owner!==a.side&&!t.includes(8)&&!t.includes(17))a.volatile.haunted=1;
    if(['metal-shards','fracture'].includes(f.kind)&&f.owner!==a.side&&!t.some(v=>[5,6,9].includes(v)))damage+=.012;
    if(f.kind==='pollen'&&f.owner!==a.side&&!t.includes(12))a.volatile.obscured=.8;
    if(f.kind==='wind'&&f.owner!==a.side&&!t.includes(3))a.volatile.gusted=.85;
    if(f.kind==='shockwave'&&f.owner!==a.side)a.volatile.staggered=.65;
    if(f.kind==='corrosion'&&f.owner!==a.side&&!t.some(v=>v===4||v===9))damage+=.01;
    if(f.kind==='dispel')cleanseExposure(a);
   }
   if(f.kind==='anchor-snare'&&f.owner!==a.side){a.volatile.trainingRoot=1.1;f.life=0;}

   if(f.owner!==a.side){
    if(f.kind==='stealth-rock'||f.kind==='spikes')damage+=.018;
    if(f.kind==='toxic-spikes')applyAilment(s,a,'poison',8);
    if(f.kind==='sticky-web')a.volatile.trap=.8;
   }
   if(damage&&ability(s,a)!==98)a.hp=Math.max(0,a.hp-a.maxHp*damage);
  }
 }
 if(changed)rebuildDynamic(s);
}
function reserveActor(s,side,index){
 const target=s.teams[side][index],a=actor(target,side,index),memory=s.reserveState[side][index];
 a.tactical=s.tactical;a.refined=refinedElementalEnabled(s);
 if(memory){
  a.lastConsumed=memory.lastConsumed;
  if(target.status&&memory.status)a.status={...memory.status};
  if(a.status?.toxic)a.status.counter=0;
 }
 return a;
}
function resolveFaint(s){for(const a of s.actors){if(a.hp>0||a.afterFaintApplied)continue;a.afterFaintApplied=true;const b=opponent(s,a);if(b.hp>0&&ability(s,a)===106&&a.lastDamage?.class===2)b.hp=Math.max(0,b.hp-b.maxHp*.25);if(b.hp>0&&ability(s,b)===153)changeStages(b,[[2,1]]);}const eliminated=s.actors.map(a=>a.hp<=0&&!s.teams[a.side].some((v,i)=>i!==a.index&&v.hp>0));if(eliminated[0]&&eliminated[1]){for(const a of s.actors)s.teams[a.side][a.index]={...persistent(a),hp:0,status:null};s.winner=-1;emit(s,{type:'end',winner:-1});return;}for(const a of s.actors){if(a.hp>0)continue;s.teams[a.side][a.index]={...persistent(a),hp:0,status:null};const next=s.teams[a.side].findIndex((v,i)=>i!==a.index&&v.hp>0);if(next===-1){s.winner=1-a.side;emit(s,{type:'end',winner:s.winner});return;}const replacement=reserveActor(s,a.side,next);replacement.x=a.x;replacement.y=a.y;replacement.spawnTick=s.tick;replacement.invuln=1;if(replacement.tactical)replacement.stamina=a.stamina;s.actors[a.side]=replacement;enterAbility(s,replacement);emit(s,{type:'switch',side:a.side,id:replacement.species.id,x:a.x,y:a.y});}}
function forceSwitch(s,a){const index=s.teams[a.side].findIndex((v,i)=>i!==a.index&&v.hp>0);if(index>=0)switchActor(s,a.side,index,true);}
export function switchActor(s,side,index,forced=false){const a=s.actors[side],target=s.teams[side][index],enemy=opponent(s,a),trap=ability(s,enemy);if(!forced&&a.volatile['switch-lock']>0&&a.trappedBy?.uid===enemy.individual.uid&&a.trappedBy.spawnTick===enemy.spawnTick&&held(s,a)!==272&&!a.species.types.includes(8))return false;if(!forced&&held(s,a)!==272&&(trap===42&&a.species.types.includes(9)||trap===71&&!a.species.types.some(t=>[3,8].includes(t))&&a.mode!=='fly'&&ability(s,a)!==26))return false;if(!target||target.hp<=0||index===a.index||(!forced&&(a.cast||a.volley||a.volatile.recharge>0))||(!forced&&s.switchCooldown[side]>0&&!a.volatile['free-switch'])||s.winner!==null)return false;s.teams[side][a.index]={...persistent(a),status:a.individual.ability===30?null:a.status?.kind||null};if(a.individual.ability===144)s.teams[side][a.index].hp=Math.min(a.maxHp,a.hp+a.maxHp/3);s.reserveState[side][a.index]={lastConsumed:a.lastConsumed??null,status:a.individual.ability===30?null:a.status&&{...a.status}};
 const b=reserveActor(s,side,index);
 b.x=a.x;b.y=a.y;b.spawnTick=s.tick;b.invuln=.55;if(b.tactical)b.stamina=Math.min(100,a.stamina+(a.volatile.relayPulse>0?12:0));if(a.batonStages){b.stages=[...a.batonStages];if(a.volatile['perish-song']){b.volatile['perish-song']=a.volatile['perish-song'];b.perishUntil=a.perishUntil;}}s.switchCooldown[side]=b.tactical?8:4;s.actors[side]=b;enterAbility(s,b);emit(s,{type:'switch',side,id:b.species.id,x:b.x,y:b.y});return true;}
function resolveCloseCasts(s,dt){
 const [a,b]=s.actors,one=a.cast,two=b.cast;
 if(!one||!two||one.clashResolved||two.clashResolved||Math.min(one.t,two.t)>dt||Math.abs(one.t-two.t)>.10||one.move.class===1||two.move.class===1)return;
 const near=(actor,cast,rival)=>{
  const m=cast.move;
  if(!['melee','reach','lunge','area'].includes(m.shape)||m.pilotKit?.kind==='seed')return false;
  if(m.shape==='area'){
   const center=m.range>4?{x:actor.x+Math.cos(cast.angle)*m.range,y:actor.y+Math.sin(cast.angle)*m.range}:actor;
   return refinedElementalEnabled(s)?onSeedTiles(s.arena,fieldCells(s.arena,center.x,center.y,m.radius),rival.x,rival.y):distance(center,rival)<=m.radius+rival.radius;
  }
  return distance(actor,rival)<=m.range+actor.radius+rival.radius&&Math.abs(radians(angle(actor,rival)-cast.angle))<=1.1;
 };
 if(!near(a,one,b)||!near(b,two,a)||strikeBlocked(s,a,b))return;
 if(refinedElementalEnabled(s)){
  const outcome=resolveElementalContact(one.move,two.move);if(outcome.pass)return;
  one.clashResolved=two.clashResolved=true;one.clashScale=Math.max(.30,outcome.scaleA);two.clashScale=Math.max(.30,outcome.scaleB);
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  emitContact(s,outcome,one.move,two.move,x,y,1);reactionField(s,outcome,x,y,1);return;
 }
 const reaction=attackReaction(one.move.type,two.move.type);
 if(reaction.mode==='pass')return;
 const pa=clashPower(one.move,two.move.type),pb=clashPower(two.move,one.move.type);
 const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
 for(const [cast,power,other] of [[one,pa,pb],[two,pb,pa]]){
  cast.clashResolved=true;
  const scale=reaction.mode==='ground'&&cast.move.type!==13?1:reaction.mode==='deflect'&&cast.move.type===14?.9:reaction.mode==='field'?.58:power>other*1.45?.85:.50;
  cast.move={...cast.move,power:Math.max(1,cast.move.power*scale),tacticalPotency:(cast.move.tacticalPotency||cast.move.power)*scale};
 }
 emit(s,{type:'clash',x,y,element:one.move.type,otherElement:two.move.type,radius:1,reaction:reaction.field||reaction.mode});
 if(reaction.mode==='field')addField(s,reaction.field,x,y,1.4,2.8,-1);
}
export function stepBattle(s,inputs=[{},{}],dt=DT){
 if(s.paused||s.winner!==null)return;
 s.time+=dt;s.arena.time=s.time;s.tick++;if(refinedElementalEnabled(s))invalidateFieldIndex(s);
 if(s.weatherUntil&&s.time>=s.weatherUntil){s.arena.weather=s.baseWeather;s.weatherUntil=0;}
 if(s.terrain&&s.time>=s.terrain.until)s.terrain=null;
 if(s.room&&s.time>=s.room.until)s.room=null;
 for(let i=0;i<2;i++){
  s.switchCooldown[i]=Math.max(0,s.switchCooldown[i]-dt);
  const wish=s.wishes[i];if(wish&&s.time>=wish.due){const a=s.actors[i];if(a.hp>0)healActor(a,wish.amount);s.wishes[i]=null;}
 }
 for(let i=0;i<2;i++)if(Number.isInteger(inputs[i]?.switch))switchActor(s,i,inputs[i].switch);
 if(elementalEnabled(s))resolveCloseCasts(s,dt);
 tickActor(s,s.actors[0],dt,inputs[0]||{});
 if(!s.practice)aiChooseReserve(s);
 const a=s.actors[0],b=s.actors[1];
 let enemyInput;
 if(s.practice){
  if(s.practice.behavior==='clash'){
   const slot=b.pilot?4:1,move=chooseMove(b,slot);
   const launching=a.cast?.move.shape==='beam'||liveBeams(s).some(beam=>beam.side===0);
   enemyInput=launching&&move&&canUseMove(s,b,slot)?{attack:slot,angle:angle(b,a),target:a}:{};
  }else enemyInput=s.practice.behavior==='sparring'?aiInput(s,b,a):s.practice.behavior==='moving'?movingPracticeTarget(s,b):{};
 }else enemyInput=s.mode==='local-pvp'||s.mode==='network'?inputs[1]||{}:aiInput(s,b,a);
 tickActor(s,b,dt,enemyInput);
 if(elementalEnabled(s)){resolveBeamClashes(s,dt);resolveElementalProjectiles(s,dt);updateBeams(s,dt);}
 updateProjectiles(s,dt);if(s.practice)updateBulbasaurEffects(s,dt);updateFields(s,dt);if(elementalEnabled(s))updateReactiveObjects(s,dt);
 if(s.arena.plants)updatePracticeEnvironment(s,healActor,(actor,dir,length)=>shiftActor(s,actor,dir,length),dt);
 if(s.practice){updatePracticeFaints(s);return;}
 resolveFaint(s);
 if(s.winner===null&&s.time+1e-9>=s.limit){const ratio=s.actors.map((v,i)=>(v.hp/v.maxHp)+(s.teams[i].filter((t,j)=>j!==v.index&&t.hp>0).length)+s.score[i]*.01);s.winner=ratio[0]===ratio[1]?-1:ratio[0]>ratio[1]?0:1;emit(s,{type:'end',winner:s.winner});}
}
export function battleTeam(s,side){const a=s.actors[side];return s.teams[side].map((v,i)=>i===a.index?persistent(a):v);}
