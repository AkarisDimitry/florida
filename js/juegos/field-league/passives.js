import {ABILITIES,TYPES} from './rules.js';
import {cellAt} from './arena.js';

// Each species has a fixed, individually tuned specialization of its familiar
// ability. These are percentage modifiers; the ordinary ability still resolves
// using its existing rules. Evolutions can change triggers as well as strength.
const speciesRows=[
 ['Seed Reserves','regen','vegetation',18], // Bulbasaur
 ['Bud Reserve','regen','sun',22],
 ['Flower Canopy','heal','vegetation',22],
 ['Ember Heart','damage','low',10],
 ['Rising Flame','damage','targetLow',11],
 ['Scorching Wings','speed','sun',12],
 ['Shell Tuck','defense','frontal',9],
 ['Tidal Shell','defense','wet',12],
 ['Pressure Jets','windup','wet',13],
 ['Silk Shelter','defense','full',10],
 ['Hardened Cocoon','defense','stationary',15],
 ['Wing Scales','cooldown','air',11],
 ['Needle Defense','damage','statusTarget',9],
 ['Amber Shell','defense','full',13],
 ['Twin Stingers','damage','close',10],
 ['Tailwind Scout','speed','air',9],
 ['Updraft Hunter','windup','air',10],
 ['Sky Patrol','regen','air',13],
 ['Nimble Escape','dash','low',15],
 ['Gnawing Pursuit','damage','targetLow',10],
 ['Quick Peck','recovery','close',10],
 ['Piercing Dive','damage','air',12],
 ['Coiling Grip','damage','close',8],
 ['Threat Display','defense','frontal',11],
 ['Static Fur','regen','moving',12],
 ['Lightning Sprint','dash','always',11],
 ['Sand Burrow','speed','dry',13],
 ['Sand Claws','damage','dry',11],
 ['Toxic Quills','defense','close',8],
 ['Protective Spines','defense','low',12],
 ['Royal Armor','defense','frontal',12],
 ['Venom Spur','damage','statusTarget',10],
 ['Horn Charge','damage','moving',10],
 ['Royal Assault','damage','close',12],
 ['Moonlight Grace','heal','low',15],
 ['Moonveil','status','always',14],
 ['Ember Coat','regen','sun',16],
 ['Foxfire','damage','sun',12],
 ['Lullaby Breath','windup','stationary',9],
 ['Resonant Voice','cooldown','statusMove',15],
 ['Cave Echo','speed','hidden',14],
 ['Night Pursuit','damage','hidden',11],
 ['Rooted Leaves','regen','vegetation',14],
 ['Drowsy Pollen','status','sun',16],
 ['Bloom Surge','damage','sun',13],
 ['Spore Shelter','defense','vegetation',11],
 ['Fungal Renewal','heal','wet',19],
 ['Night Sight','damage','far',9],
 ['Moth Powder','windup','statusMove',14],
 ['Soft Earth','speed','dry',16],
 ['Triple Tunnel','dash','dry',15],
 ['Scavenger','heal','always',10],
 ['Pouncing Finesse','recovery','close',12],
 ['Waterhead','defense','status',10],
 ['Clear Flow','regen','wet',17],
 ['Restless Fist','damage','status',11],
 ['Rage Momentum','damage','low',13],
 ['Watchdog','defense','frontal',10],
 ['Flame Stride','speed','sun',13],
 ['Pond Swimmer','speed','wet',11],
 ['Spiral Current','regen','wet',14],
 ['Torrent Punch','damage','wet',11],
 ['Blink Reflex','dash','always',14],
 ['Mind Focus','windup','stationary',12],
 ['Thought Mastery','windup','psychicMove',16],
 ['Training Grip','damage','close',9],
 ['Iron Grip','defense','close',11],
 ['Fourfold Strength','damage','heavyMove',12],
 ['Flexible Stem','speed','vegetation',10],
 ['Digestive Nectar','heal','vegetation',16],
 ['Snap Trap','damage','statusTarget',13],
 ['Drifting Tentacles','speed','wet',12],
 ['Venom Current','damage','wet',13],
 ['Pebble Guard','defense','stationary',12],
 ['Rolling Boulder','speed','dry',12],
 ['Granite Bastion','defense','full',15],
 ['Galloping Flame','speed','sun',10],
 ['Blazing Gallop','dash','sun',16],
 ['Unhurried Mind','regen','stationary',15],
 ['Shell Companion','defense','stationary',14],
 ['Magnetic Charge','windup','electricMove',10],
 ['Triad Circuit','regen','stationary',17],
 ['Leek Precision','damage','far',10],
 ['Twin Runner','speed','moving',9],
 ['Triple Sprint','dash','moving',14],
 ['Insulating Blubber','defense','wet',10],
 ['Polar Current','speed','cold',13],
 ['Viscous Body','defense','close',9],
 ['Sticky Recovery','heal','wet',17],
 ['Closed Shell','defense','full',12],
 ['Spiked Carapace','defense','frontal',14],
 ['Mist Drift','speed','hidden',11],
 ['Haunting Reach','damage','far',11],
 ['Shadow Ambush','damage','hidden',14],
 ['Stone Spine','defense','dry',13],
 ['Dream Scent','windup','statusMove',12],
 ['Hypnotic Focus','cooldown','statusMove',17],
 ['Pincer Grip','damage','close',11],
 ['Crushing Claw','damage','heavyMove',13],
 ['Charge Sphere','regen','moving',15],
 ['Rapid Circuit','dash','always',16],
 ['Cluster Growth','regen','vegetation',16],
 ['Solar Crown','windup','sun',15],
 ['Bone Guard','defense','frontal',13],
 ['Bone Mastery','damage','far',12],
 ['Elastic Kick','recovery','close',14],
 ['Counter Punch','damage','targetCasting',13],
 ['Long Tongue','damage','far',8],
 ['Gas Float','speed','hidden',12],
 ['Dense Fumes','defense','status',13],
 ['Heavy Charge','damage','moving',12],
 ['Horn Armor','defense','dry',15],
 ['Caregiver','heal','always',23],
 ['Vine Network','regen','vegetation',20],
 ['Protective Parent','defense','low',14],
 ['Current Rider','speed','wet',14],
 ['Precise Jet','damage','far',13],
 ['River Dancer','speed','wet',15],
 ['River Spear','damage','wet',14],
 ['Star Recovery','heal','wet',18],
 ['Starlight Spin','cooldown','wet',13],
 ['Invisible Wall','defense','far',12],
 ['Blade Dash','dash','moving',17],
 ['Frost Song','windup','cold',12],
 ['Live Wire','damage','electricMove',11],
 ['Magma Core','damage','sun',14],
 ['Vice Grip','damage','close',13],
 ['Stampede','damage','moving',14],
 ['Determined Flop','regen','low',25],
 ['Raging Current','damage','low',15],
 ['Ocean Shelter','defense','wet',15],
 ['Elastic Form','status','always',18],
 ['Adaptive Instinct','recovery','always',9],
 ['Water Form','heal','wet',25],
 ['Lightning Form','dash','always',18],
 ['Flame Form','damage','sun',16],
 ['Data Optimization','cooldown','always',10],
 ['Ancient Shell','defense','full',14],
 ['Coiled Fortress','defense','stationary',16],
 ['Fossil Guard','defense','frontal',15],
 ['Ancient Blades','damage','close',15],
 ['Fossil Flight','speed','air',16],
 ['Deep Rest','regen','stationary',22],
 ['Glacial Wings','defense','cold',15],
 ['Storm Wings','regen','rain',20],
 ['Solar Wings','speed','sun',17],
 ['Shed Scales','status','always',12],
 ['Mystic Scales','defense','status',14],
 ['Guardian Flight','defense','low',16],
 ['Psychic Pressure','damage','heavyMove',14],
 ['Versatile Mind','windup','always',11]
];
const hookText={damage:'damage',defense:'incoming damage reduction',speed:'movement speed',regen:'stamina regeneration',cooldown:'cooldown reduction',windup:'charge time reduction',dash:'dash stamina cost reduction',heal:'healing received',status:'ailment duration reduction',recovery:'recovery time reduction'};
const conditionText={always:'',vegetation:' in vegetation',sun:' in strong sunlight',low:' below 35% HP',targetLow:' against targets below 35% HP',frontal:' against frontal attacks',wet:' in water or rain',full:' above 90% HP',stationary:' while stationary',air:' while flying',close:' within 2.5 m',statusTarget:' against afflicted targets',moving:' while moving',dry:' on sand or rock',cold:' on snow, ice or during snowfall',hidden:' while concealed',status:' while afflicted',far:' beyond 4 m',statusMove:' for status techniques',psychicMove:' for Psychic techniques',electricMove:' for Electric techniques',heavyMove:' for high-power techniques',targetCasting:' against charging targets',rain:' in rain',physical:' against physical attacks',lightMove:' for low-power techniques',burnTarget:' against burning targets'};
const profile=([name,hook,condition,percent])=>({name,hook,condition,percent,description:percent+'% '+(hook==='regen'&&condition==='air'?'better stamina efficiency':hookText[hook])+conditionText[condition]+'.'});
export const SPECIES_PASSIVES=new Map(speciesRows.map((row,index)=>[index+1,profile(row)]));
export const TYPE_PASSIVES={
 1:profile(['Endurance','regen','always',8]),
 2:profile(['Close Quarters','damage','close',10]),
 3:profile(['Air Current','speed','air',15]),
 4:profile(['Venom Exploit','damage','statusTarget',9]),
 5:profile(['Firm Footing','speed','dry',12]),
 6:profile(['Stone Hide','defense','physical',8]),
 7:profile(['Rapid Cycle','cooldown','lightMove',10]),
 8:profile(['Shadow Drift','speed','hidden',15]),
 9:profile(['Metal Guard','defense','frontal',9]),
 10:profile(['Heat Pressure','damage','burnTarget',10]),
 11:profile(['Water Flow','regen','wet',15]),
 12:profile(['Photosynthesis','regen','vegetation',12]),
 13:profile(['Quick Discharge','dash','always',12]),
 14:profile(['Mental Focus','windup','statusMove',12]),
 15:profile(['Cold Resistance','status','cold',20]),
 16:profile(['Draconic Force','damage','heavyMove',10]),
 17:profile(['Opportunist','damage','targetCasting',12]),
 18:profile(['Purifying Aura','status','always',15])
};
// Additional predicates for elemental identities.
TYPE_PASSIVES[6].description='8% reduction to physical attack damage.';
TYPE_PASSIVES[7].description='10% shorter cooldown for low-power techniques.';
TYPE_PASSIVES[10].description='10% bonus damage against burning opponents.';
export function passiveInfo(species,ability=species.normalAbilities?.[0]){
 return {species:SPECIES_PASSIVES.get(species.id),ability:ABILITIES[ability]||'Trait',types:species.types.map(type=>({type,name:TYPES[type],...TYPE_PASSIVES[type]}))};
}
export function passiveRulesEnabled(s){return s.tactical&&(s.mode!=='network'||s.engineVersion>=4);}
function matches(s,a,condition,{move,other}={}){
 const ground=cellAt(s.arena,a.x,a.y),weather=s.arena.weather,dist=other?Math.hypot(a.x-other.x,a.y-other.y):Infinity;
 switch(condition){
  case 'always':return true;
  case 'vegetation':return ['grass','forest','mud'].includes(ground);
  case 'sun':return weather==='sun';
  case 'rain':return weather==='rain';
  case 'low':return a.hp<a.maxHp*.35;
  case 'targetLow':return other&&other.hp<other.maxHp*.35;
  case 'full':return a.hp>a.maxHp*.9;
  case 'frontal':return other&&Math.cos(Math.atan2(other.y-a.y,other.x-a.x)-a.angle)>.5;
  case 'wet':return ['water','deep','mud'].includes(ground)||weather==='rain';
  case 'dry':return ['sand','rock'].includes(ground)||weather==='sandstorm';
  case 'cold':return ['snow','ice'].includes(ground)||weather==='snow';
  case 'air':return a.mode==='fly';
  case 'stationary':return a.action!=='walk'&&!a.dodge;
  case 'moving':return a.action==='walk'||a.dodge>0;
  case 'close':return dist<=2.5;
  case 'far':return dist>=4&&other;
  case 'status':return !!a.status;
  case 'statusTarget':return !!other?.status;
  case 'burnTarget':return other?.status?.kind==='burn';
  case 'hidden':return a.volatile.underleafVeil>0||!a.volatile.revealed&&(ground==='forest'||s.arena.concealment?.[Math.floor(a.y)*s.arena.width+Math.floor(a.x)]);
  case 'statusMove':return move?.class===1;
  case 'psychicMove':return move?.type===14;
  case 'electricMove':return move?.type===13;
  case 'heavyMove':return (move?.tacticalPotency??move?.power??0)>=100;
  case 'lightMove':return (move?.tacticalPotency??move?.power??100)<=65;
  case 'physical':return move?.class===2;
  case 'targetCasting':return !!other?.cast;
  default:return false;
 }
}
export function passiveFactor(s,a,hook,context={}){
 if(!passiveRulesEnabled(s))return 1;
 const trait=SPECIES_PASSIVES.get(a.species.id);
 const profiles=[...a.species.types.map(type=>TYPE_PASSIVES[type]),...(trait&&!a.volatile['gastro-acid']?[trait]:[])];
 const reducing=['defense','cooldown','windup','dash','status','recovery'].includes(hook);
 let bonus=0;
 for(const p of profiles)if(p?.hook===hook&&matches(s,a,p.condition,context))bonus+=p.percent/100;
 return reducing?1-Math.min(.35,bonus):1+Math.min(.35,bonus);
}
