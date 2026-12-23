import { crew,difficulty,facilities,powers,reactions,towers,canBuildWeapon,basicRole,buildPrice,isTower,WORK } from "./catalogo.js";
import { machines,bosses,has,survivors,family } from "./bestiario.js";
import { dice,maps,at,dist,terrainPower,siteAt,spacing,joinRadius ,mapFor} from "./mapas.js";
import { offer,pick } from "./cartas.js";
import {recover,environmentBonus} from "./entorno.js";
import {registerInstallation,credit,retireInstallation,recordInstallations} from "./registro-torres.js";
import {impactId,projectileLife,explosives} from "./efectos-catalogo.js";

import { climate, weather, techs, learned, canStudy, policies, income } from "./doctrina.js";
import {activeRoute,effectiveSoil,terrainMotion,applyEngineering,works} from "./ingenieria.js";
import {networkBonus,networkFor,productionNetwork,materialBonus,invalidateNetwork,roles,canCombo,comboCooldown,requestTypes} from "./logistica.js";
import {createOperation,wavesOf,spawnDuration,timeLimit,timedBoundary,missionSatisfied,missionFailure,operationFailure,
  repairObjectives,updateMission,heatCredit,analyze,adaptQueue,nextIncident,incidentActive,incidentStep,
  bossStage,bossStages,weakness,resistance,endurance,timed,planBreak} from "./operaciones.js";
import {modern,specialty,specialtyIndex,specialtyDamage,cardDamage} from "./identidad.js";
import {biomeOf,startBiome,biomeStep,biomeMotion,biomeRange,inBiome,biomeActive} from "./biomas.js";
import {elements} from "./catalogo.js";
export const TICK=20, REV=8, BREAK=6*TICK;
export const targets=["Primero","Más fuerte","Último","Menos vida","Más cerca",
  "Jefes","Aéreos","Apoyo","Escudados","Más veloz","Humanos","Mutantes","Autómatas","Vulnerable","Elevados","Inmovilizados"];
export const clamp=(a,x,b)=>Math.min(b,Math.max(a,x));
const pct=n=>1+(n||0)*.01;
const fac=p=>crew[p.pilot].faction;
const alive=e=>e.hp>0;
const duration=(e,t)=>e.boss!=null?Math.ceil(t/2):t;
const hp=(s,amount)=>s.life=clamp(0,s.life+amount,100);
const fx=(s,event)=>{
  const frame={...event,n:++s.sequence,t:s.clock};
  s.events.push(frame);
  if(s.events.length>1800)s.events.splice(0,s.events.length-1500);
  // Sólo los cambios visibles duraderos se incluyen en el guardado y en las
  // reproducciones. No intervienen en las órdenes, el daño ni la economía.
  if(["death","casualty","leak"].includes(frame.type)||
    (frame.type==="splash"&&frame.r>=75&&frame.n%7===0)){
    const scars=s.scars??(s.scars=[]);
    scars.push(frame);
    if(scars.length>6000)scars.splice(0,scars.length-6000);
  }
};
function tell(s,mood,line){
  s.radio={t:s.clock,mood,line,n:(s.radio?.n||0)+1};
}
export function create(cfg={}){
  const {seed=1,map=0,level=1,pilots=[0]}=cfg;
  if(!Number.isInteger(seed)||!maps[map]||!difficulty[level]||!Number.isInteger(map)||!Number.isInteger(level)
    ||pilots.length<1||pilots.length>4||pilots.some(v=>!Number.isInteger(v)||!crew[v]))throw Error("Expedición inválida");
  const rules=cfg.rules===5?5:cfg.rules===8?8:cfg.rules===7?7:6,world=mapFor({map,rules,minutes:cfg.minutes});
  const players=pilots.map((pilot,id)=>({pilot,id,cash:248+world.tier*12+world.budget,deck:{},mod:{},choice:[],ready:false,
    policy:0,tech:[],points:1,kills:0,damage:0,spin:0,rush:0,boost:0,power:[0,0,0],rerolls:0}));
  const s={rev:REV,rules,map,...(rules>=7&&cfg.minutes===360?{endless:true,territory:510,claimed:[]}:{}),seed:seed>>>0,level,players,clock:0,phase:"plan",wave:0,wait:0,
    life:100,water:10,food:6,clean:0,score:0,kills:0,leaks:0,wind:0,bosses:0,escapedBosses:0,
    history:[],installations:{},nextTower:0,bonus:null,waveLeaks:0,buildings:[],enemies:[],events:[],scars:[],sequence:0,next:0,queue:[],timer:0,cleared:0};
  s.ops=createOperation(s,cfg);
  s.replay={config:{rules,seed:s.seed,map,level,pilots:[...pilots],minutes:s.ops.minutes,mission:s.ops.mission,
    support:s.ops.support,roles:s.ops.roles,loadouts:s.ops.loadouts},tick:0,commands:[]};
  sample(s);
  tell(s,0,"Armá dos defensas cerca de las curvas. Reservá espacio para riego y filtros.");
  return s;
}
export const needs=s=>({
  clean:s.ops?.minutes===10?Math.min(65,mapFor(s).goal):mapFor(s).goal,
  water:(s.ops?.minutes===10?8:12)+mapFor(s).tier*2,food:(s.ops?.minutes===10?8:12)+mapFor(s).tier*2
});
export const restored=s=>Object.entries(needs(s)).every(([k,v])=>s[k]>=v);
export const done=s=>["win","loss"].includes(s.phase);
export const durationOf=(wave,s)=>spawnDuration(s,wave);
export const markTime=t=>Math.floor(t/1200)+":"+String(Math.floor(t/20)%60).padStart(2,"0");
function sample(s){
  const point=[s.clock,s.score,s.kills,s.players.reduce((sum,p)=>sum+p.cash,0),s.water,s.food,s.clean,s.life];
  if(s.history.at(-1)?.[0]===s.clock)s.history.pop();
  s.history.push(point);
}
const previewCache=new WeakMap();
export function preview(s,wave=s.wave+1){
  const cached=previewCache.get(s);
  if(cached?.wave===wave)return cached.queue.map(q=>({...q}));
  const queue=generateWave(s,wave);
  previewCache.set(s,{wave,queue});return queue.map(q=>({...q}));
}
function generateWave(s,wave){
  const {sector,tier,lanes}=mapFor(s),waves=wavesOf(s),random=dice((s.seed^Math.imul(0xaf5125,wave)^s.map*8101)>>>0);
  const pool=wave===1?5:Math.min(machines.length/8,5+tier*3+wave*3);
  const variants=Math.min(8,wave,1+tier+Math.ceil(wave/2));
  const models=[];
  for(let j=0;j<Math.min(10,3+Math.floor(wave/2));j++){
    let id=8*Math.floor(random()*pool)+Math.floor(random()*variants);
    if(wave===1&&j===0)id=0;
    if(wave>=2&&j===0)id=(25+(wave+sector+s.map)%6)*8+Math.floor(random()*variants);
    while(models.includes(id))id=(id+8)%(pool*8);
    models.push(id);
  }
  if(modern(s)&&wave>=2){
    const hulls=biomeOf(s).hulls;
    for(let i=0;i<Math.min(3,models.length-1);i++)models[models.length-1-i]=hulls[(wave+i)%hulls.length]*8+Math.floor(random()*variants);
  }
  const count=Math.max(14,Math.round((endurance(s)?Math.min(110,25+wave*2.3+tier):22+wave*3+tier+4*(s.players.length-1))*(s.ops?.support.pressure??100)/100));
  const queue=[],span=durationOf(wave,s);
  for(let i=0;i<count;i++){
    const model=i<models.length?models[i]:models[Math.floor(random()*models.length)];
    const due=1+Math.round((span-1)*i/(count-1));
    queue.push({model,lane:i%lanes.length,due,boss:null});
  }
  // Las escoltas siguen saliendo durante el enfrentamiento con el jefe.
  const finale=wave===waves;
  const addChief=(id,fraction)=>queue.push({model:bosses[id].hull*8+(finale?7:1),
    lane:(wave+id)%lanes.length,due:Math.round(span*fraction),boss:id});
  if(finale){
    const chiefs=sector<6?[6+sector,sector]:sector===6?[11,5]:[7,9];
    addChief(chiefs[0],.27);addChief(chiefs[1],.68);
  }
  else if(wave%3===0||wave===Math.floor(waves/2))addChief((s.map+Math.floor(wave/3)+6)%bosses.length,.49);
  const analysis=modern(s)?analyze(s,wave):null;
  const adapted=analysis?adaptQueue(s,wave,queue,analysis):adaptQueue(s,wave,queue);
  if(modern(s)){
    const mods=s.players.map(p=>p.mod),variant=Math.min(7,Math.floor(wave/3));
    if(mods.some(m=>m.stormfleet))for(let i=0;i<Math.min(3,count);i++)queue[Math.floor((i+.5)*count/3)].model=(i%2?19:2)*8+variant;
    if(mods.some(m=>m.hive))for(let i=0;i<2;i++)queue.push({model:18*8+variant,lane:i%lanes.length,due:Math.ceil(span*(.25+i*.35)),boss:null});
    if(mods.some(m=>m.titans)&&wave%6===0&&!finale)addChief((wave+s.map+4)%bosses.length,.78);
    if(mods.some(m=>m.risk)&&analysis)for(let i=0;i<count;i+=4)queue[i].lane=analysis.weakest;
    const tactics=s.players.map(p=>p.tactical);
    if(tactics.includes(71)&&!finale)addChief((s.map+wave+3)%bosses.length,.83);
    if(tactics.includes(74))for(let i=0;i<5;i++)queue[Math.floor((i+.5)*count/5)].model=(i%2?25:2)*8+variant;
    if(tactics.includes(80))for(let i=0;i<3;i++)queue.push({model:28*8+variant,lane:i%lanes.length,due:Math.ceil(span*(.30+i*.21)),boss:null});
    if(tactics.includes(75)&&lanes.length>1){
      const lane=analysis.coverage.indexOf(Math.max(...analysis.coverage));
      for(let i=0;i<count;i++)if(i%3!==2)queue[i].lane=lane;
    }
    if(endurance(s)&&wave>=25&&wave%10===0&&!finale)addChief((s.map+wave+2)%bosses.length,.80);
  }
  return adapted.sort((a,b)=>a.due-b.due);
}
export function profile(s,model,wave,boss=null){
  const m=machines[model],d=difficulty[s.level],map=mapFor(s),{sector,tier}=map;
  const rank=1+Math.floor((wave-1)/3)+tier;
  const air=m.traits.includes("fly")||m.traits.includes("glide")||m.traits.includes("bomb");
  const growth=endurance(s)?1.168**Math.min(13,wave-1)*(1+Math.max(0,wave-14)*.085)**1.35*(1+Math.max(0,wave-35)*(.013+.008*s.level)):1.168**(wave-1);
  const extraBoss=modern(s)&&boss!=null&&wave%4===0&&s.players.some(p=>p.mod.relic)?1.18:1;
  const max=Math.round(m.hp*d.hp*(1+.065*tier)*growth*extraBoss*(1+.74*(s.players.length-1))*
    (boss!=null?(wave===wavesOf(s)?8:5):1)*(s.ops?.support.pressure??100)/100*(modern(s)&&s.players.some(p=>p.tactical===72)?1.18:1));
  const speed=m.speed*d.speed*(1+Math.min(.33,.032*(rank-1)))*(sector===1&&air?1.2:1)*map.travelScale*(boss!=null?.62:1);
  const shield=Math.round(max*(m.shield+.023*(rank-1)+(sector===5?.1:0)+(modern(s)&&s.players.some(p=>p.tactical===79)?.20:0)));
  const harm=Math.ceil((boss!=null?42:3+Math.floor(m.hp/60)+Math.floor(rank/3))*d.loss*(m.traits.includes("ram")?2:1));
  return {rank,max,speed,shield,harm};
}
function spawn(s,{model,lane,boss=null},parent=null,fraction=0){
  const stats=profile(s,model,s.wave,boss),progress=parent?.progress||0;
  if(parent){stats.max=Math.max(1,Math.round(parent.max*fraction));stats.shield=0;}
  const path=activeRoute(s,lane);
  const e={...stats,id:++s.next,...at(path,progress),hp:stats.max,model,lane,progress,left:path.length-progress,boss,
    born:s.clock,age:0,marks:[0,0,0,0,0],freeze:0,slow:0,wet:0,stun:0,acid:0,poison:0,venom:0,react:0,children:0,hidden:false,guard:false,haste:false};
  if(boss!=null){e.bossStage=0;e.weakElement=weakness(e);e.stageAt=s.clock;e.stageCast=0;}
  s.enemies.push(e);enemyIndex.get(s)?.add(e);
  if(boss!=null){
    tell(s,2,`¡${bosses[boss].name} en camino! ${bosses[boss].text}`);
    fx(s,{type:"boss",x:e.x,y:e.y});
  }
  return e;
}

export function harvest(s,track=false,flows=null){
  const sector=mapFor(s).sector;
  let water=s.water+2-(sector===4?3:0),food=s.food+1,clean=s.clean+1;
  const f=(b,values)=>{if(flows)flows.set(b.site,values);};
  if(modern(s))for(const p of s.players){
    if(p.mod.drought)water-=4;
    if(p.mod.tide)water+=3;
  }
  const earning=s.wave+(s.phase==="plan"?1:0)<wavesOf(s);
  const trade=s.players.map(()=>false),extraCash=s.players.map(()=>0);
  if(climate(s).sky===3)food++;
  if(earning)for(const p of s.players)if(p.policy===1){
    trade[p.id]=true;water+=4;food+=3;
  }
  const on=kind=>s.buildings.filter(b=>b.work===kind&&b.on&&!(b.outage>s.clock)).sort((a,b)=>a.site-b.site);
  const soil=b=>effectiveSoil(s,b);
  const economy=(p,b)=>1+(p.role===1?.25:0)+(p.tech.includes(12)?.2:0)+(networkFor(s).nodes.get(b.site)?.efficiency||0)*(s.rules>=7?.4:.18)+materialBonus(s,b);
  const scarcity=incidentActive(s,4)?.8:1;
  for(const b of on(0)){
    const p=s.players[b.owner];
    const gain=Math.floor(((p.tech.includes(0)?2:0)+5+3*(b.lv-1)+(p.mod.well||0)+(fac(p)===1?2:0)+(soil(b)==="water"?(sector===6?4:sector===0?3:2):0))*economy(p,b)*scarcity);
    water+=gain;f(b,{water:gain});if(track)credit(s,b.uid,{water:gain});
  }
  for(const b of on(7)){
    const p=s.players[b.owner],gain=Math.floor((4+3*b.lv+(p.tech.includes(25)?3:0)+(modern(s)&&p.pilot===11?3:0))*productionNetwork(s,b)*scarcity);
    water+=gain;f(b,gain?{water:gain}:{missing:"network"});if(track)credit(s,b.uid,{water:gain});
  }
  if(s.ops?.terrain.some(t=>t.type>=2)&&s.players.some(p=>p.tech.includes(15)))water+=3;
  let dry=0;
  for(const b of on(1)){
    const p=s.players[b.owner],rich=soil(b)==="rich";
    const n=Math.max(0,Math.min(water,4+2*(b.lv-1)-(sector===3&&!rich?1:0)));
    if(!n){dry++;f(b,{missing:"water"});continue;}
    water-=n;
    const gain=Math.floor(((p.tech.includes(2)?2:0)+n*(2+(p.mod.grain||0))+(fac(p)===2?1:0)+(rich?3:0)+(p.mod.lush?3:0))*economy(p,b)*(p.tech.includes(13)?1.25:1)*scarcity*(p.mod.icepact?.75:1));
    food+=gain;if(earning&&p.mod.hive)extraCash[b.owner]+=12;f(b,{food:gain,waterUsed:n,scrap:p.mod.hive?12:0});if(track)credit(s,b.uid,{food:gain,waterUsed:n,scrap:p.mod.hive&&earning?12:0});
  }
  for(const b of on(2)){
    if(clean>=100){f(b,{full:true});continue;}
    if(water<2||food<2){dry++;f(b,{missing:water<2?"water":"food"});continue;}
    water-=2;food-=2;
    const p=s.players[b.owner];
    const gain=Math.min(100-clean,Math.floor(((p.tech.includes(2)?3:0)+8+3*(b.lv-1)+(p.mod.clean||0)
      +(p.tech.includes(13)?4:0)+(p.tech.includes(15)?2:0)+(p.tech.includes(26)?3:0)+(p.loadout?.mod===2?2:0)+(modern(s)?p.pilot===5?3:p.pilot===12?2:0:0)+(p.mod.lush?3:0)-(p.mod.revival?2:0))*economy(p,b)));
    clean+=gain;f(b,{pure:gain,waterUsed:2,foodUsed:2});if(track)credit(s,b.uid,{pure:gain,waterUsed:2,foodUsed:2});
  }
  if(earning)for(const b of on(5)){
    const p=s.players[b.owner],eff=productionNetwork(s,b);
    if(!eff||water<2){dry++;f(b,{missing:!eff?"network":"water"});continue;}
    water-=2;const gain=Math.floor((12+7*b.lv)*eff*(1+materialBonus(s,b))*(p.tech.includes(14)?2:p.tech.includes(12)?1.5:1));
    extraCash[b.owner]+=gain;f(b,{scrap:gain,waterUsed:2});if(track)credit(s,b.uid,{scrap:gain,waterUsed:2});
  }
  if(earning)for(const p of s.players){
    if(p.role===1)extraCash[p.id]+=12;
    if(p.mod.drought)extraCash[p.id]+=50;
    if(p.mod.arsenal)food=Math.max(0,food-3);
  }
  if(earning)for(const p of s.players)if(p.policy===2&&water>=3&&food>=3){
    trade[p.id]=true;water-=3;food-=3;
  }
  return {water:Math.max(0,water),food,clean:Math.min(100,clean),dry,trade,extraCash};
}
const forecastCache=new WeakMap();
export function harvestForecast(s){
  const key=[s.clock,s.phase,s.wave,s.water,s.food,s.clean,s.buildings.length].join("/");
  const last=forecastCache.get(s);if(last?.key===key)return last;
  const flows=new Map(),report=harvest(s,false,flows),value={...report,flows,key};
  forecastCache.set(s,value);return value;
}
export function payday(s,p,report=harvestForecast(s)){
  const wave=s.wave+(s.phase==="plan"?1:0);
  return wave>=wavesOf(s)?0:income(p,wave,report.trade[p.id],endurance(s))+(report.extraCash?.[p.id]||0);
}
export function output(s,t) {
  const p=s.players[t.owner],m=p.mod,el=fac(p),a=towers[t.type];
  const original=t.soil?t:siteAt(mapFor(s),t.site),site={...original,soil:effectiveSoil(s,original)},sky=climate(s);
  const fusion=synergy(t),network=networkBonus(s,t),role=basicRole(t.type,s.rules),environment=environmentBonus(s,t);
  let bonus=fusion.damage+5*learned(p,10)+terrainPower(site,a.el)+(weather[sky.sky][2]===a.el?8:0)+(p.tech.includes(3)?10:0),
    rate=fusion.rate+(p.tech.includes(4)?14:0)+(m.rate||0)+t.tempo*22,links=0;
  bonus+=environment.power+network.power+network.damage+(p.role===2?14:0)+(p.tech.includes(24)&&a.reward?18:0)+(p.supportUntil>s.clock?18:0);
  rate+=environment.rate+network.rate+network.cadence+(p.role===2?8:0);
  if(s.rules>=8&&role!==5){
    const boosts=network.supportCount;
    bonus+=boosts*15;rate+=boosts*10;
  }
  if(el===2||el===4){
    for(const other of s.buildings){
      if(el===2 && other.work===1&&other.on&&dist(t,other)<=225+(m.roots||0))links++;
      if(el===4 && t.site!==other.site&&other.work==null&&dist(t,other)<=195+(m.wire||0))links++;
    }
    if(el===2)bonus+=Math.min(2,links)*(35+(m.garden||0));
    else rate+=Math.min(4,links)*(16+(m.link||0));
  }
  if(el===1)bonus+=Math.min(60+(m.tank||0),s.water*2);
  const height=modern(s)?(site.altitude||0):0;
  if(modern(s)){
    if(el===3&&s.clock-(t.builtAt??-9999)<300)bonus+=25;
    if(a.reward&&network.efficiency>=.5)bonus+=24+(m.artifact?30:0);
    if(m.night)bonus+=sky.phase===2?50:-12;
    if(m.solar&&sky.sky===5)bonus-=20;
    if(m.lush)rate-=10;
    if(m.stormshield&&sky.sky!==5)rate-=8;
    if(p.tactical===70&&network.efficiency){bonus+=40;rate+=20;}
    if(p.tactical===76)bonus+=25;
    if(p.tactical===78)bonus-=18;
    if(el===1&&s.water<4)rate-=14;
  }
  if(mapFor(s).sector===7&&site.soil==="relay"&&a.el===4)bonus+=15;
  const power=Math.round(a.power*(role===5?.35:1)*(1+.31*(t.lv-1))*pct((m.damage||0)+t.force*27+bonus)*((s.wind>s.clock)?1.5:1)*(t.lv===10?1.5:1));
  const range=Math.round((a.range+environment.range+12*learned(p,11)+(m.range||0)+t.sight*36+(site.soil==="wind"?40:0)+
    (p.tech.includes(6)?22:0)+(p.role===4?20:0)+(p.loadout?.mod===4?18:0)+
    height*(18+(p.pilot===14?15:0)+(m.ambush?22:0))+(m.altitude&&height>=2?65:0))*pct((p.tech.includes(7)?0:sky.range)-
    (incidentActive(s,0)&&!p.tech.includes(22)&&!m.stormshield?18:0)+biomeRange(s,t)));
  const speed=pct(rate)*(p.boost>s.clock?2:1)*(p.rush>s.clock?2:1)*(t.jam ? .7 : 1)*(incidentActive(s,0)&&network.efficiency&&!p.tech.includes(22)&&!m.stormshield?.85:1);
  return {power,rate:speed,range,operational:!modern(s)||!a.reward||network.efficiency>=(m.artifact?1:.5),height,interval:Math.max(2,Math.round(a.cool/speed)),links:links+network.links,bonus,network};
}
export const blocked=(s,p)=>!p||s.endless&&dist(p,mapFor(s).end)>s.territory||s.buildings.some(b=>dist(b,p)<spacing);
export const canMerge=(a,b)=>!!a&&!!b&&a!==b&&a.owner===b.owner&&a.work==null&&b.work==null&&
  a.heads.length+b.heads.length<=1&&dist(a,b)<=joinRadius;
export const components=t=>[t,...t.heads];
export function synergy(t){
  return {damage:12*(t.mods?.length||0),rate:t.mods?.length?(elementsOf(t).length-1)*10:0};
}
function link(base,parts){
  const {x,y,site,soil,gantry,summit,altitude}=base;
  const paid=base.paid,mark=base.mark;
  const copies=parts.map(t=>({...t,x,y,site,soil,gantry,summit,altitude,mark,heads:[],mods:parts.filter(q=>q!==t).map(q=>q.type)}));
  Object.assign(base,copies[0],{paid,heads:copies.slice(1)});
}
export function elementsOf(t){
  return [...new Set([t.type,...(t.mods||[])].map(id=>towers[id].el))];
}
export const upgradeCost=(s,b)=>b.work!=null?32+24*b.lv:
  Math.ceil((27+Math.round(towers[b.type].cost*.25)+b.lv*13)*(1-(s.players[b.owner].mod.discount||0)/100)*(s.players[b.owner].mod.ambush?1.18:1)*(s.players[b.owner].tactical===72?.85:s.players[b.owner].tactical===80&&b.heads?.length ? .75 : 1));
export const refund=(s,b)=>Math.floor(b.paid*(fac(s.players[b.owner])===3&&s.phase==="plan"?1:.72));
export const decision=b=>b.work==null&&(b.lv+1)%2===0;
export function choices(b){
  const base=[
    {id:-1,name:"Impacto",text:"+27 puntos de daño porcentual."},
    {id:-2,name:"Impulso",text:"+22 puntos de cadencia."},
    {id:-3,name:"Óptica",text:"+36 m de alcance."},
  ];
  return base;
}
function plan(s){
  if(s.phase!=="plan")return;
  if(s.players.some(p=>!p.ready||p.choice.length))return;
  s.phase="battle";s.wait=0;s.waveLeaks=s.leaks;s.bonus=null;sample(s);s.wave++;s.timer=0;
  s.ops.started=true;s.ops.clearedAt=null;
  s.ops.lastDamage=s.ops.damage;s.ops.damage=[0,0,0,0,0];
  s.ops.adapt=analyze(s,s.wave);s.ops.adaptHistory.push({...s.ops.adapt,wave:s.wave});
  s.ops.event=nextIncident(s,s.wave);startBiome(s);previewCache.delete(s);
  s.queue=preview(s,s.wave);
  for(const p of s.players)p.ready=false;
  const isBoss=s.queue.some(x=>x.boss!=null);
  tell(s,isBoss?2:1,isBoss?"Firma de gran tonelaje. Reservá un poder para el jefe.":"¡Contacto! Tocá una unidad para consultar su blindaje.");
}
function hitPoint(s,e,d){
  if(e.age>1700)return;
  e.progress=Math.max(0,e.progress-d*(has(e,"heavy")||e.boss!=null?.25:1));
}
function shock(e,t){e.stun=Math.max(e.stun,duration(e,t));}
function root(e,t){
  if(!has(e,"fly"))e.freeze=Math.max(e.freeze,duration(e,t));
}
function slow(e,t,amount){
  if(has(e,"float"))return;
  // Un pulso intenso y breve no adquiere la duración de la humedad.
  const times=e.slowTimes??={};
  times[amount]=Math.max(times[amount]||0,t);
  e.slow=Math.max(e.slow,t);e.slowPct=Math.max(e.slowPct||0,amount);
}
function soak(e,t,bonus=0){e.wet=Math.max(t,e.wet);slow(e,t,.28+bonus*.01);}
function applyPower(s,p,slot){
  const id=crew[p.pilot].powers[slot],a=powers[id],m=p.mod;
  if(p.power[slot]>0||s.phase!=="battle")return false;
  p.power[slot]=a.cd*TICK*(p.tactical===81?1.25:1);
  const all=s.enemies.filter(alive).sort((a,b)=>a.left-b.left);
  const big=all.slice().sort((a,b)=>b.hp-a.hp)[0];
  const hit=(e,n)=>damage(s,e,n*resistance(e,a.element)*.01,p);
  if(!all.length&&[0,4,5,7,9,11,13,14,15,17,19,21,23].includes(id)){p.power[slot]=0;return false;}
  switch(id){
    case 0: all.forEach(e=>hitPoint(s,e,e.boss!=null?112:115));if(modern(s)){p.rush=s.clock+70;p.spin=0;}break;
    case 1: s.water+=12;all.forEach(e=>soak(e,160,m.cold));break;
    case 2: s.food+=8;hp(s,12);break;
    case 3: p.cash+=42;all.forEach(e=>{if(!has(e,"sealed"))e.acid=160;});break;
    case 4: all.forEach(e=>shock(e,60));break;
    case 5: all.forEach(e=>hit(e,150*pct(m.strafe)));break;
    case 6: p.boost=s.clock+140;break;
    case 7: all.forEach(e=>shock(e,80));break;
    case 8: hp(s,24);s.water+=m.rescue||0;break;
    case 9: all.forEach(e=>poison(e,p,e.max*(e.boss!=null?.01:.03),120));break;
    case 10:s.food+=6;s.clean=Math.min(100,s.clean+6);break;
    case 11:all.filter(e=>dist(e,big)<=145).forEach(e=>hit(e,320));break;
    case 12:p.cash+=60+(m.forge||0);break;
    case 13:all.slice(0,4).forEach(e=>hit(e,280));break;
    case 14:all.forEach(e=>{slow(e,180,.65);if(m.eclipse)damage(s,e,m.eclipse*resistance(e,4)*.01,p);});break;
    case 15:all.slice(0,3).forEach(e=>hit(e,350));break;
    case 16:s.wind=s.clock+140+(m.gust||0);break;
    case 17:all.forEach(e=>{hit(e,130);soak(e,120);hitPoint(s,e,m.surge||0);});break;
    case 18:s.water+=20;break;
    case 19:all.forEach(e=>{root(e,60);hit(e,80+(m.thorn||0));});break;
    case 20:hp(s,14);p.cash+=35;break;
    case 21:all.forEach(e=>{hit(e,150);if(m.ignite&&!has(e,"sealed"))e.acid=m.ignite;});break;
    case 22:p.power[0]=0;break;
    case 23:damage(s,big,big.max*(big.boss!=null?.16:.32),p);break;
    case 24:s.players.forEach(q=>q.power[0]=Math.max(0,q.power[0]-300));break;
  }
  fx(s,{type:"power",id,owner:p.id,el:fac(p)});
  tell(s,1,`¡${a.name}! ${a.text}`);
  return true;
}

// Única puerta de entrada para mandos locales, repeticiones y cooperativo.
export function order(s,seat,cmd){
  const accepted=applyOrder(s,seat,cmd);
  if(accepted){
    invalidateNetwork(s);previewCache.delete(s);forecastCache.delete(s);
    if(s.replay&&!s.replaying)s.replay.commands.push({tick:s.replay.tick,seat,op:cmd.op,site:cmd.site??null,value:cmd.value??null});
  }
  return accepted;
}
function applyOrder(s,seat,cmd){
  if(done(s)||!Number.isInteger(seat)||!s.players[seat]||!cmd||typeof cmd!=="object")return false;
  const p=s.players[seat],{op,site,value:v}=cmd;
  const integer=Number.isInteger(v);
  if(op==="card"){
    if(!p.choice.includes(v))return false;
    pick(s,p,v);return true;
  }
  if(op==="reroll"){
    if(!p.choice.length||p.cash<25)return false;
    p.cash-=25;p.rerolls++;p.choice=offer(s,seat);return true;
  }
  if(p.choice.length)return false;
  if(op==="recover"){
    const node=recover(s,p,v);if(!node)return false;
    fx(s,{type:"incident",art:10,x:node.x,y:node.y,r:110});
    tell(s,3,node.name+" recuperado · "+node.benefit);return true;
  }
  if(op==="power")return integer&&v>=0&&v<=2&&applyPower(s,p,v);
  if(op==="support")return integer&&supportAction(s,p,v,site);
  if(op==="assist")return integer&&assist(s,p,v);
  if(op==="request")return integer&&requestSupport(s,p,v,site);
  if(op==="combo"){
    const a=s.buildings.find(b=>b.site===site),b=s.buildings.find(b=>b.site===v);
    if(!integer)return false;
    const pair=canCombo(s,p,a,b);
    return !!pair&&activateCombo(s,p,pair);
  }
  if(op==="repair"){
    const b=s.buildings.find(b=>b.site===site),cost=p.role===3?9:18;
    if(!b||b.owner!==seat&&p.role!==3||!(b.outage>s.clock||b.stun>0)||p.cash<cost)return false;
    p.cash-=cost;b.outage=b.stun=0;
    fx(s,{type:"incident",art:10,x:b.x,y:b.y,r:90});return true;
  }
  if(op==="ready"){
    if(s.phase!=="plan"||typeof v!=="boolean")return false;
    p.ready=v;plan(s);return true;
  }
  if(p.ready)return false;
  if(op==="role"){
    if(s.phase!=="plan"||!integer||!roles[v])return false;
    p.role=v;return true;
  }
  if(op==="engineer"){
    if(!integer)return false;
    const patch=applyEngineering(s,p,site,v);
    if(!patch)return false;
    fx(s,{type:"incident",art:v===1?4:2,x:patch.x,y:patch.y,r:patch.r});
    tell(s,3,works[v].name+" · obra completada.");return true;
  }
  if(op==="study"){
    if(!integer||!canStudy(p,techs[v]))return false;
    p.tech.push(v);p.points-=techs[v].cost;
    tell(s,3,`¡${techs[v].name} en línea! ${techs[v].text}`);return true;
  }
  if(op==="policy"&&integer&&policies[v]){p.policy=v;return true;}
  if(op==="gift"){
    if(!integer||!s.players[v]||v===seat||p.cash<35)return false;
    p.cash-=35;s.players[v].cash+=35;return true;
  }
  if(!Number.isInteger(site))return false;
  const b=s.buildings.find(t=>t.site===site);
  if(op==="build"){
    const spot=siteAt(mapFor(s),site);
    if(!integer||blocked(s,spot))return false;
    const economic=!isTower(v);
    const ref=economic?facilities[v-WORK]:towers[v];
    if(!ref||(!economic&&!canBuildWeapon(p,v,s))||economic&&s.rules>=7&&[157,159].includes(v))return false;
    const price=buildPrice(p,v);if(p.cash<price)return false;
    p.cash-=price;
    const uid=registerInstallation(s,v);
    s.buildings.push({uid,soil:spot.soil,gantry:spot.gantry,altitude:modern(s)?spot.altitude:undefined,heads:[],summit:spot.soil==="wind"||modern(s)&&spot.altitude>=2,mark:0,x:spot.x,y:spot.y,owner:seat,site,type:v,work:economic?v-WORK:null,on:true,paid:price,lv:1,outage:0,
      mods:[],tempo:0,force:0,sight:0,target:modern(s)&&!economic?specialty(ref).target:0,dir:0,cd:0,stun:0,jam:false,shots:0,lock:0,streak:0,last:-100,changed:s.clock,...(modern(s)?{builtAt:s.clock}: {})});
    if(s.endless&&!s.claimed.includes(site)){
      s.claimed.push(site);const map=mapFor(s);
      s.territory=Math.min(Math.hypot(map.width,map.height)*.49,510+s.wave*55+s.claimed.length*24);
    }
    fx(s,{type:"build",site,el:fac(p)});
    return true;
  }
  if(!b||b.owner!==seat)return false;
  if(op==="merge"){
    const other=s.buildings.find(t=>t.site===v);
    if(!integer||!canMerge(b,other))return false;
    b.paid+=other.paid;
    link(b,[...components(b),...components(other)]);
    s.buildings.splice(s.buildings.indexOf(other),1);
    fx(s,{type:"merge",site,x:b.x,y:b.y,u:other.x,v:other.y,el:towers[b.type].el});
    tell(s,3,"¡Fusión! "+components(b).length+" armas enlazadas. "+elementsOf(b).length+" elementos activos.");return true;
  }
  if(op==="lead"&&integer&&v>0&&v<=b.heads.length){
    const parts=components(b);parts.unshift(...parts.splice(v,1));link(b,parts);return true;
  }
  if(op==="sell"){
    p.cash+=refund(s,b);for(const t of components(b))retireInstallation(s,t.uid);
    s.buildings.splice(s.buildings.indexOf(b),1);return true;
  }
  if(op==="toggle"&&b.work!=null){b.on=!b.on;return true;}
  if(op==="mark"&&b.work==null&&integer&&(v===0||s.enemies.some(e=>e.id===v&&alive(e)))){
    for(const t of components(b))t.mark=v;
    return true;
  }
  if(op==="target"&&b.work==null&&integer&&targets[v]){b.target=v;return true;}
  if(op!=="up"||b.lv>=(b.work==null?10:4))return false;
  const cost=upgradeCost(s,b);
  if(p.cash<cost)return false;
  if(decision(b)){
    if(!choices(b).some(c=>c.id===v))return false;
    b[["force","tempo","sight"][-v-1]]++;
  }
  b.lv++;b.paid+=cost;p.cash-=cost;b.changed=s.clock;
  fx(s,{type:"upgrade",site,el:fac(p)});
  if(b.lv===10)tell(s,3,`${towers[b.type].name} al máximo. ¡Definitiva en línea!`);
  return true;
}
function poison(e,p,dps,t,source=null){
  if(!resistance(e,2))return;
  if(dps>=e.venom||!e.poison){e.venom=dps;e.source=p.id;e.venomSource=source;}
  e.poison=Math.max(e.poison,t);
}
function damage(s,e,amount,p,cause=null){
  if(!alive(e))return;
  const el=cause?.el??fac(p),source=cause?.source;
  const factor=(e.guard?.78:1)*(has(e,"shell")&&e.hp>e.max*.5?.7:1);
  const total=Math.max(0,amount)*factor,actual=Math.min(e.hp+e.shield,total);
  const absorb=Math.min(e.shield,total);
  const resist=cause?.affinity??100;
  const reduced=resist<100||factor<1||cause?.plated;
  const visual={x:e.x,y:e.y,z:e.z,model:e.model,id:e.id,dir:e.dir,boss:e.boss,el,
    mode:cause?.mode,angle:cause?.angle,delay:cause?.delay??0};
  // El contacto de un arma, incluso contra una inmunidad, es un evento distinto
  // de la muerte del blanco. La cantidad es lo que realmente salió de vida/escudo.
  if(cause&&(cause.direct||actual>0)){
    const strike={...visual,type:"strike",source,damage:actual,absorb,affinity:resist,
      resisted:!!reduced,plated:!!cause.plated,direct:!!cause.direct,impact:cause.impact,
      explosive:!!cause.explosive};
    fx(s,strike);
  }
  if(source)credit(s,source,{damage:actual,shield:absorb,resisted:reduced?1:0});
  if(!(total>0))return;
  p.damage+=actual;
  if(s.ops){s.ops.damage[el]=(s.ops.damage[el]||0)+actual;heatCredit(s,"damage",e.x,e.y,actual);}
  const before=family(e)==="human"?survivors(e):1;
  e.shield-=absorb;e.hp-=total-absorb;
  if(e.hp>0){
    const casualties=family(e)==="human"?before-survivors(e):0;
    if(casualties>0){
      credit(s,source,{units:casualties});
      fx(s,{...visual,type:"casualty",count:casualties});
    }else if(s.clock-(e.hitFx??-100)>=5){
      e.hitFx=s.clock;
      fx(s,{...visual,type:"hit",shielded:absorb>=total,amount:actual});
    }
    return;
  }
  if(has(e,"revive")&&!e.revived){
    e.revived=true;e.hp=e.max*.28;
    fx(s,{type:"reborn",x:e.x,y:e.y});return;
  }
  e.hp=0;s.kills++;p.kills++;
  const cash=e.boss!=null?26:1;
  for(const q of s.players)q.cash+=cash;
  let bonus=0,food=0;
  if(fac(p)===3&&p.kills%3===0){bonus=6+(p.mod.salvage||0)+(modern(s)&&p.pilot===3?3:0);p.cash+=bonus;}
  if(p.mod.honey&&p.kills%5===0){food=p.mod.honey;s.food+=food;}
  if(modern(s)){
    const installation=s.installations?.[source],a=towers[installation?.type];
    const role=a?specialtyIndex(a):-1;
    let extra=(role===26?2:0)+(p.mod.stormfleet&&(has(e,"fly")||has(e,"bomb"))?3:0)+(p.mod.relic&&e.boss!=null?75:0);
    p.cash+=extra;bonus+=extra;
    if(installation&&[28,29].includes(role)&&(installation.bonusReady||0)<=s.clock){
      if(role===28){food++;s.food++;}else hp(s,1);
      installation.bonusReady=s.clock+(role===28?80:100);
    }
  }
  credit(s,source,{kills:1,units:before,scrap:cash+bonus,food});
  if(p.mod.recycle)p.power=p.power.map(n=>Math.max(0,n-p.mod.recycle));
  s.score+=Math.round((e.boss!=null?1500:18+e.rank*4)*difficulty[s.level].points);
  if(e.boss!=null){
    s.bosses++;
    tell(s,3,"¡Acorazado fuera de combate! Recuperamos sus piezas.");
  }
  // Una baja de máquina explota por su propio depósito, aunque la munición
  // recibida haya generado antes su propia detonación.
  fx(s,{...visual,type:"death",count:before,delay:visual.delay+(cause?.direct ? .06 : 0)});
  if(has(e,"split"))for(let i=0;i<2;i++){
    const child=spawn(s,{model:24+i,lane:e.lane},e,.22);
    child.progress=Math.max(0,e.progress-i*38);
  }
  for(const a of s.enemies)if(alive(a)&&has(a,"leech")&&dist(e,a)<=135)a.hp=Math.min(a.max,a.hp+a.max*.09);
}
export function multiplier(s,t,e){
  const p=s.players[t.owner],m=p.mod,els=elementsOf(t);
  const affinity=els.reduce((sum,i)=>sum+resistance(e,i),0)/els.length;
  const ratio=e.progress/activeRoute(s,e.lane).length;
  let n=0;
  if(has(e,"fly")||has(e,"bomb"))n+=m.air||0;
  if(e.boss!=null)n+=m.boss||0;
  if(e.wet)n+=(m.wet||0)+(p.loadout?.mod===1?10:0);
  if((e.shield>0||e.boss!=null)&&p.tech.includes(5))n+=25;
  if(e.shield>0)n+=(m.shields||0)+(p.tech.includes(16)?15:0);
  if(e.boss!=null&&p.tech.includes(16))n+=25;
  if(e.boss!=null&&els.includes(weakness(e)))n+=(p.tech.includes(18)?35:0)+(p.tech.includes(28)?25:0);
  if(ratio<.5)n+=m.early||0;
  if(ratio>.75)n+=m.late||0;
  if(e.acid)n+=22+(m.acid||0);
  if(e.tar&&els.includes(3))n+=20;
  if(modern(s)){
    const a=towers[t.type],connected=!!networkFor(s).nodes.get(t.site)?.powered;
    const near=(e,r)=>nearbyEnemies(s,e,r).filter(q=>q!==e&&alive(q)).length;
    n+=specialtyDamage(s,t,e,a,ratio,near,connected)+cardDamage(s,t,e,connected);
    if(basicRole(t.type,s.rules)===0&&dist(t,e)>220)n+=40;
    if(fac(p)===1&&e.wet)n+=15;
    if(fac(p)===2&&e.poison)n+=15;
    if(p.tactical===74)n+=has(e,"fly")||has(e,"bomb")?50:-10;
    if(p.tactical===79&&e.shield>0)n+=50;
    if(p.tactical===81&&e.marks.filter(v=>v>s.clock).length>=2)n+=40;
  }
  return affinity*.01*pct(n)*(has(e,"plating")&&!e.hit?.5:1);
}
// La cuadrícula se construye después del movimiento. Las consultas preservan
// el orden de IDs y las crías recién creadas se incorporan al instante.
const enemyIndex=new WeakMap(),BIN=240;
function indexEnemies(s){
  if(s.enemies.length<22){enemyIndex.delete(s);return;}
  const bins=new Map();
  const add=e=>{
    const key=Math.floor(e.x/BIN)+":"+Math.floor(e.y/BIN);
    let list=bins.get(key);if(!list){list=[];bins.set(key,list);}list.push(e);
  };
  for(const e of s.enemies)add(e);
  enemyIndex.set(s,{bins,add});
}
function nearbyEnemies(s,p,r){
  const index=enemyIndex.get(s);
  if(!index||!Number.isFinite(r)||s.enemies.length<22)return s.enemies.filter(e=>dist(p,e)<=r);
  const result=[],sq=r*r;
  for(let y=Math.floor((p.y-r)/BIN);y<=Math.floor((p.y+r)/BIN);y++)
    for(let x=Math.floor((p.x-r)/BIN);x<=Math.floor((p.x+r)/BIN);x++)
      for(const e of index.bins.get(x+":"+y)||[])if((p.x-e.x)**2+(p.y-e.y)**2<=sq)result.push(e);
  return result.sort((a,b)=>a.id-b.id);
}
function around(s,x,r){return nearbyEnemies(s,x,r).filter(b=>b!==x&&alive(b));}
function arc(s,e,p,n,r,el,source=null){
  const q=around(s,e,r).filter(a=>resistance(a,el)>0).sort((a,b)=>a.left-b.left)[0];
  if(!q)return;
  fx(s,{type:"arc",x:e.x,y:e.y,u:q.x,v:q.y,el});
  const affinity=resistance(q,el);
  damage(s,q,n*affinity*.01,p,{source,el,affinity,mode:"chain"});
}
function splash(s,e,p,n,r,el,source=null,mode=null){
  const delay=mode?projectileLife(mode)*.73:0;
  fx(s,{type:"splash",x:e.x,y:e.y,z:e.z,r,el,mode,delay});
  for(const q of around(s,e,r)){
    const affinity=resistance(q,el);damage(s,q,n*affinity*.01,p,{source,el,affinity,mode:"blast",delay});
  }
}
function react(s,p,e,r,n,source=null){
  e.react=18;
  if(modern(s)){
    n*=1+(p.mod.prism?.65:0)+(p.pilot===0?.30:0);
    if(fac(p)===0&&p.rush<=s.clock&&++p.spin>=Math.max(2,3-Math.floor((p.mod.flywheel||0)/4))){
      p.spin=0;p.rush=s.clock+70+(p.mod.spin||0);
      if(p.pilot===5)hp(s,2);
      fx(s,{type:"power",id:0,owner:p.id,el:0});
    }
  }
  fx(s,{type:"combo",x:e.x,y:e.y,id:r.id,el:r.b});
  switch(r.id){
    case 0:shock(e,20);break;
    case 1:for(const q of around(s,e,100))poison(q,p,e.venom||n*.18,80,source);break;
    case 2:hitPoint(s,e,38);if(!has(e,"sealed"))e.acid=Math.max(e.acid,60);break;
    case 3:splash(s,e,p,n*.65,80,4,source);break;
    case 4:root(e,32);break;
    case 5:splash(s,e,p,n*.75,100,3,source);break;
    case 6:arc(s,e,p,n*.95,150,4,source);break;
    case 7:poison(e,p,n*.54,80,source);break;
    case 8:shock(e,16);damage(s,e,n*.65,p,{source,el:r.b,mode:"pulse"});break;
    case 9:damage(s,e,e.max*(e.boss!=null?.02:.06),p,{source,el:r.b,mode:"pulse"});break;
  }
}
function impact(s,t,e,n){
  if(!alive(e))return;
  const p=s.players[t.owner],m=p.mod,a=towers[t.type],elements=elementsOf(t);
  const affinity=elements.reduce((sum,el)=>sum+resistance(e,el),0)/elements.length;
  const plated=has(e,"plating")&&!e.hit;
  const cause={source:t.uid,el:a.el,mode:a.mode,affinity,plated,direct:true,
    impact:impactId(a.mode,t.lv>=5||n>=145),explosive:explosives.has(a.mode),
    angle:Math.atan2(e.y-t.y,e.x-t.x),delay:projectileLife(a.mode)*.73};
  n*=multiplier(s,t,e);
  if(n>0)e.hit=true;
  damage(s,e,n,p,cause);
  if(!n||!alive(e))return;
  const els=elementsOf(t).filter(el=>resistance(e,el)),status=(p.tech.includes(17)?1.2:1)*(modern(s)&&p.pilot===7?1.25:1);
  for(const el of els){
    e.marks[el]=s.clock+50;
    if(el===0)hitPoint(s,e,7+(m.push||0));
    if(el===1){soak(e,Math.round(50*status),m.cold);if(m.icepact&&(!e.iceAt||e.iceAt<=s.clock)){root(e,22);e.iceAt=s.clock+80;}}
    if(el===2)poison(e,p,n*(18+(m.toxin||0)+(modern(s)&&p.pilot===2?10:0))*.01,Math.round(80*status),t.uid);
    if(el===3&&!has(e,"sealed"))e.acid=Math.max(e.acid,Math.round(60*status));
    if(el===4)arc(s,e,p,n*(32+(m.arc||0)+(modern(s)&&p.pilot===4?18:0)+(modern(s)&&fac(p)===4&&networkFor(s).nodes.get(t.site)?.powered?15:0))*.01,120+(m.jump||0),4,t.uid);
  }
  if(modern(s)&&specialtyIndex(a)===13)slow(e,20,.20);
  if(e.react>0)return;
  // Las marcas duran 2,5 s y se comparten con aliados. Las triples rotan sus tres reacciones.
  const enabled=reactions.filter(r=>e.marks[r.a]>s.clock&&e.marks[r.b]>s.clock&&(els.includes(r.a)||els.includes(r.b)));
  if(enabled.length){
    const j=e.combos||0;
    react(s,p,e,enabled[j%enabled.length],n,t.uid);
    e.combos=j+1;
  }
}
const detectable=(t,e,range)=>alive(e)&&!e.hidden&&dist(t,e)<=Math.min(range*(t.altitude!=null&&e.z>=t.altitude+2&&!has(e,"fly")?.78:1),has(e,"smoke")?(t.infra?230:155):Infinity,e.steam&&!t.summit?220:Infinity);
export function priority(t,e){
  if(t.mark===e.id)return -Infinity;
  const prefer=ok=>e.left+(ok?0:1e6);
  switch(t.target){
    case 1:return -e.hp;
    case 2:return -e.left;
    case 3:return e.hp;
    case 4:return dist(t,e);
    case 5:return prefer(e.boss!=null);
    case 6:return prefer(has(e,"fly")||has(e,"bomb"));
    case 7:return prefer(["guard","boost","repair","jam","nest"].some(k=>has(e,k)));
    case 8:return prefer(e.shield>0);
    case 9:return -e.speed;
    case 10:case 11:case 12:return prefer(family(e)===["human","mutant","diesel"][t.target-10]);
    case 13:return -elementsOf(t).reduce((n,i)=>n+resistance(e,i),0);
    case 14:return prefer(e.z>.5);
    case 15:return prefer(e.stun||e.freeze);
    default:return e.left;
  }
}
function volley(s,t,e,a,power,range,extra){
  const {mode,param:k}=a;
  const candidates=nearbyEnemies(s,t,range).filter(q=>q!==e&&detectable(t,q,range)).sort((a,b)=>priority(t,a)-priority(t,b));
  const targets=[[e,1]];
  switch(mode){
    case "rebound":if(candidates.length)targets.push([candidates[0],.8]);targets.push([e,.65]);break;
    case "salvo":{
      const pool=[e,...candidates];for(let j=1;j<k;j++)targets.push([pool[j%pool.length],1]);break;
    }
    case "vortex":
      fx(s,{type:"vortex",x:e.x,y:e.y,r:k,el:a.el});
      for(const q of [e,...around(s,e,k)]){
        hitPoint(s,q,37);if(q!==e)targets.push([q,.55]);
      }break;
    case "cluster":
      for(const q of [e,candidates[0]||e,candidates[1]||e])splash(s,q,s.players[t.owner],power*.42,k,a.el,t.uid,mode);
      break;
    case "rail":case "line":case "jet":{
      const angle=Math.atan2(e.y-t.y,e.x-t.x);
      for(const q of candidates){
        const da=Math.atan2(q.y-t.y,q.x-t.x)-angle;
        if(mode==="jet"?Math.cos(da)>=.8660254:(Math.cos(da)>0&&Math.abs(Math.sin(da))*dist(t,q)<22)){
          targets.push([q,mode==="jet"?k/100:1]);
          if(mode!=="jet"&&targets.length>=k)break;
        }
      }
      break;
    }
    case "fork":for(const q of candidates.slice(0,k-1))targets.push([q,.7]);break;
    case "chain":{
      let prev=e;
      for(let i=1;i<k;i++){
        const q=around(s,prev,135).filter(b=>!targets.some(([v])=>v===b)).sort((a,b)=>dist(a,prev)-dist(b,prev))[0];
        if(!q)break;
        targets.push([q,.82**i]);prev=q;
      }
      break;
    }
    case "pulse":case "blast":
      fx(s,{type:"splash",x:e.x,y:e.y,z:e.z,r:k,el:a.el,mode,delay:projectileLife(mode)*.73});
      for(const q of around(s,e,k))targets.push([q,mode==="pulse"?1:.65]);
      break;
    case "burst":targets.push([e,.55]);break;
    case "focus":power*=1+Math.min(t.streak,k)*.12;break;
    case "execute":if(e.hp<e.max*k*.01)power*=2;break;
    case "snare":if(multiplier(s,t,e)>0)root(e,k);break;
  }
  let from=t,index=0;
  for(const [q,ratio] of targets){
    if(!alive(q))continue;
    if(mode==="pulse"&&multiplier(s,t,q)>0)slow(q,30,.4);
    if(basicRole(t.type,s.rules)===2&&multiplier(s,t,q)>0)slow(q,40,.45);
    fx(s,{type:from===t?"shot":"arc",site:t.site,x:from.x,y:from.y,u:q.x,v:q.y,el:a.el,mode,extra,index:index++});
    impact(s,t,q,power*ratio*(mode==="rail"&&q.shield>0?2:1));
    if(mode==="chain"||mode==="rebound")from=q;
  }
}
function fire(s,t){
  if(t.outage>s.clock||!t.on)return;
  if(t.stun>0){t.stun--;return;}
  if(t.cd>0&&--t.cd>0)return;
  if(!s.enemies.length)return;
  const p=s.players[t.owner],a=towers[t.type];
  t.infra=p.tech.includes(7);
  t.jam=nearbyEnemies(s,t,130).some(e=>alive(e)&&has(e,"jam"));
  const {range,power,interval,operational}=output(s,t);
  if(!operational)return;
  let e=null,best=Infinity;
  for(const q of nearbyEnemies(s,t,range)){
    if(!detectable(t,q,range)||!multiplier(s,t,q))continue;
    const n=priority(t,q);
    if(n<best){best=n;e=q;}
  }
  if(!e)return;
  if(modern(s))t.newTarget=t.lock!==e.id;
  t.streak=t.lock===e.id?t.streak+1:0;
  t.lock=e.id;t.dir=Math.round(Math.atan2(e.y-t.y,e.x-t.x)*8/Math.PI+16)%16;
  t.last=s.clock;t.cd=interval;t.shots++;credit(s,t.uid,{shots:1});
  if(!modern(s)&&fac(p)===0&&p.rush<=s.clock&&++p.spin>=12-(p.mod.flywheel||0)){
    p.rush=s.clock+40+(p.mod.spin||0);p.spin=0;
  }
  if(modern(s)&&fac(p)===1){p.hydraulicShots=(p.hydraulicShots||0)+1;if(p.hydraulicShots>=18){p.hydraulicShots=0;s.water=Math.max(0,s.water-1);}}
  volley(s,t,e,a,power,range,false);
  if(t.lv<10||t.shots%4)return;
  fx(s,{type:"ultimate",site:t.site,el:a.el});
  if(a.el===0)for(const q of s.enemies)hitPoint(s,q,44);
  if(a.el===1){s.water++;credit(s,t.uid,{water:1});if(e)shock(e,20);}
  if(a.el===2){s.food++;credit(s,t.uid,{food:1});hp(s,1);}
  if(a.el===3&&e){splash(s,e,p,power*1.8,125,3,t.uid);impact(s,t,e,power*1.8);}
  if(a.el===4)for(const q of s.enemies.filter(alive).slice(0,6))impact(s,t,q,power*1.5);
}

function sabotage(s,e,chief){
  const candidates=s.buildings.filter(b=>b.work==null&&(chief||dist(b,e)<=190));
  candidates.sort((a,b)=>chief?b.lv-a.lv:dist(a,e)-dist(b,e));
  const t=candidates[0];
  if(t){
    t.stun=Math.max(t.stun,chief?40:30);
    fx(s,{type:"arc",x:e.x,y:e.y,u:t.x,v:t.y,el:5});
  }
}
function allies(s,e,r,f){
  for(const q of around(s,e,r))f(q);
}
function tactics(s,e){
  const a=e.age;
  if(has(e,"guard"))allies(s,e,100,q=>q.guard=true);
  if(has(e,"boost"))allies(s,e,120,q=>q.haste=true);
  if(has(e,"repair")&&a%60===0)allies(s,e,115,q=>q.hp=Math.min(q.max,q.hp+q.max*.04));
  if(has(e,"mirror")&&a%100===0)e.shield=Math.max(e.max*.12,e.shield);
  if(has(e,"siege")&&a%120===0)sabotage(s,e,false);
  if(has(e,"bomb")&&a%240===0){hp(s,-1);fx(s,{type:"raid",x:e.x,y:e.y});}
  if(has(e,"nest")&&a%120===0&&e.children<3){
    spawn(s,{model:24,lane:e.lane},e,.16);e.children++;
  }
  if(has(e,"bastion")&&a%80===0&&!e.shield)e.shield=e.max*.09;
  if(has(e,"aura")&&a%80===0)allies(s,e,145,q=>q.shield=Math.min(.6*q.max,q.shield+.06*q.max));
  if(has(e,"delay")&&a%100===0){
    const b=s.buildings.filter(b=>b.work==null&&dist(b,e)<230).sort((q,r)=>dist(q,e)-dist(r,e))[0];
    if(b)b.cd+=12;
  }
  if(has(e,"stampede")&&!e.freeze&&a%100===0)e.progress+=95;
  if(e.boss==null)return;
  transformBoss(s,e);
  const {skill}=bosses[e.boss];
  if(skill==="vuelo"&&a%160===0)for(let i=0;i<2;i++)spawn(s,{model:200+i,lane:e.lane},e,.05);
  if(skill==="coraza"&&a%140===0)allies(s,e,250,q=>q.shield=Math.min(q.max,q.shield+.08*q.max));
  if(skill==="mordida"&&!e.acid&&a%120===0)e.hp=Math.min(e.max,e.hp+.03*e.max);
  if(skill==="retraso"&&a%180===0)for(const b of s.buildings)for(const t of components(b))t.cd+=20;
  if(skill==="enjambreReal"&&a%160===0)spawn(s,{model:232,lane:e.lane},e,.08);
  if(skill==="ariete"&&a%160===0){e.progress+=175;e.slow=0;e.slowPct=0;e.slowTimes={};}
  if(skill==="oleaje"&&a%120===0)e.shield=Math.max(e.shield,e.max*.08);
  if(skill==="enjambre"&&a%140===0)for(let i=0;i<2;i++)spawn(s,{model:16+i,lane:e.lane},e,.04);
  if(skill==="pulso"&&a%120===0)allies(s,e,Infinity,q=>q.hp=Math.min(q.max,q.hp+q.max*.08));
  if(skill==="fractura"&&a%140===0)sabotage(s,e,true);
  if(skill==="humo"&&a%160===0){s.food=Math.max(0,s.food-3);hp(s,-2);}
  if(skill==="asalto"&&a%140===0)spawn(s,{model:8,lane:e.lane},e,.12);
}
function move(s,e){
  if(!alive(e))return;
  const m=activeRoute(s,e.lane),a=e.age;
  e.hidden=has(e,"dig")&&a%100>=85;
  if(e.poison&&a%5===0)damage(s,e,e.venom/4,s.players[e.source],{source:e.venomSource,el:2,mode:"focus"});
  if(!alive(e))return;
  const overtime=a>1700;
  const sector=mapFor(s).sector,zone=m.zones.findIndex(q=>Math.abs(q.pos-e.progress)<=q.r);
  let speed=e.speed*climate(s).speed*(modern(s)&&s.players.some(p=>p.tactical===73)?1.12:1)*(modern(s)&&s.players.some(p=>p.tactical===76)?1.10:1);
  if(e.boss!=null)speed*=[1,.87,1.08,1.48][e.bossStage||0];
  if(incidentActive(s,0))speed*=1.10;
  const ground=!has(e,"fly")&&!has(e,"bomb")&&!has(e,"float");
  const earth=terrainMotion(s,e);
  if(modern(s)){
    speed*=biomeMotion(s,e,ground);
    const local=inBiome(s,e);
    if(local&&a%40===0&&[5,7].includes(local.id))e.shield=local.mitigated?Math.max(0,e.shield-e.max*.13):Math.min(e.max*.85,e.shield+e.max*.045);
  }
  if(ground&&earth.wet){soak(e,22,s.players.some(p=>p.tech.includes(21))?14:2);speed*=.76;}
  if(ground&&earth.detour)speed*=.88;
  if(ground&&earth.bridge&&has(e,"heavy"))speed*=.82;
  e.steam=zone>=0&&sector===4;e.tar=zone>=0&&sector===6;
  if(zone>=0){
    if(sector===0&&!has(e,"fly")&&!has(e,"bomb"))speed*=.85;
    if(sector===2&&!has(e,"sealed"))e.acid=Math.max(41,e.acid);
    if(sector===3&&!e.wet)speed*=1.22;
    if(sector===6&&!has(e,"fly")&&!has(e,"bomb"))speed*=.75;
    if(sector===7&&a%80===0&&!e.wet&&e.marks[1]<=s.clock&&e.marks[4]<=s.clock)
      e.shield=Math.min(e.max*.80,e.shield+Math.ceil(e.max*.07));
    if(sector===5&&!(e.gates&(1<<zone))){
      e.gates=(e.gates||0)|(1<<zone);
      if(e.marks[4]<=s.clock)e.shield+=Math.ceil(e.max*.06);
    }
  }
  if(sector===1&&e.z>.05)speed*=1.24;
  if(has(e,"glide")&&e.z>.05)speed*=1.28;
  if(has(e,"frenzy")&&e.hp<e.max*.5)speed*=1.42;
  if(e.haste)speed*=1.22;
  if(has(e,"sprint")&&a%80<20)speed*=1.65;
  if(has(e,"rush")&&e.progress<260)speed*=1.35;
  if(has(e,"charge")&&e.left<240)speed*=2;
  if(e.slow>0)speed*=1-e.slowPct;
  if(e.stun>0||e.freeze>0)speed=0;
  if(overtime)speed=Math.max(speed,370);
  for(const k of ["freeze","stun","slow","acid","poison","react","wet"])if(e[k]>0)e[k]--;
  if(e.slowPct){
    let pct=0;
    for(const n in e.slowTimes){
      if(--e.slowTimes[n]<=0)delete e.slowTimes[n];
      else pct=Math.max(pct,Number(n));
    }
    e.slowPct=pct;
  }
  e.progress+=speed/TICK;
  e.left=m.length-e.progress;
  Object.assign(e,at(m,e.progress));
  if(e.age%20===0){
    const covered=s.buildings.some(b=>b.work==null&&b.on&&!(b.outage>s.clock)&&dist(b,e)<towers[b.type].range+b.sight*36);
    if(!covered)heatCredit(s,"weak",e.x,e.y,e.harm*.35);
  }
  if(e.left>0)return;
  if(family(e)==="human")e.harm=Math.ceil(e.harm*survivors(e)/machines[e.model].count);
  e.hp=0;s.leaks++;heatCredit(s,"weak",e.x,e.y,e.harm);
  if(e.boss!=null)s.escapedBosses++;
  hp(s,-e.harm);
  if(has(e,"thief"))s.water=Math.max(0,s.water-8);
  if(has(e,"burn"))s.food=Math.max(0,s.food-8);
  if(sector===6||modern(s))for(const p of s.players)p.cash=Math.max(0,p.cash-(sector===6?7:0)-(p.mod.tide?3:0));
  fx(s,{type:"leak",x:e.x,y:e.y,z:e.z,harm:e.harm});
  tell(s,2,`¡Perdimos ${e.harm} de integridad! Cubrí el último tramo.`);
}
function rescueCore(s){
  if(s.life>0)return true;
  const p=modern(s)&&s.players.find(q=>q.mod.revival&&!q.revivalUsed);
  if(!p)return false;
  p.revivalUsed=true;s.life=24;s.water=0;s.clean=Math.max(0,s.clean-30);
  tell(s,3,"Segunda primavera · núcleo reconstruido. Recuperá el agua.");
  fx(s,{type:"incident",art:10,x:mapFor(s).end.x,y:mapFor(s).end.y,r:240});
  return true;
}
function finish(s,reason){
  s.phase=reason?"loss":"win";s.reason=reason||"Sector restaurado";
  if(!reason)s.score+=Math.floor((s.life*25+s.clean*10+Math.min(100,s.food+s.water)*3+1000*mapFor(s).sector)*difficulty[s.level].points);
  sample(s);
  tell(s,reason?2:3,reason||"Agua clara. Semillas al viento. ¡Este sector vuelve a respirar!");
}
function clearWave(s){
  const last=s.wave===wavesOf(s),deadline=s.ops?.elapsed>=timeLimit(s);
  if(last&&!deadline&&timed(s)&&!missionSatisfied(s))return;
  const report=harvest(s,true);
  Object.assign(s,report);recordInstallations(s,true);
  if(s.rules>=7){
    const graph=networkFor(s),core=mapFor(s).end;
    const repair=s.buildings.filter(b=>b.work===8&&graph.nodes.get(b.site)?.powered&&dist(core,b)<400).reduce((n,b)=>n+2*b.lv,0);
    if(repair)hp(s,Math.min(8,repair));
  }
  if(modern(s))for(const p of s.players){
    if(p.mod.bastion)hp(s,7);
    if(p.mod.risk&&s.leaks===s.waveLeaks)p.cash+=90;
    if(p.tactical===71&&s.leaks===s.waveLeaks)p.cash+=80;
    if(p.tactical===77)p.cash=Math.max(0,p.cash-35);
  }
  s.cleared=s.wave;
  const extra=Math.ceil(((s.ops.clearedAt??s.timer)-durationOf(s.wave,s))/TICK);
  const tier=s.leaks>s.waveLeaks||s.enemies.length?0:extra<=12?2:extra<=25?1:0;
  s.bonus={extra,tier,cash:18*tier,water:tier,food:tier};
  if(tier){
    for(const p of s.players)p.cash+=s.bonus.cash;
    s.water+=tier;s.food+=tier;s.score+=tier*100;
  }
  if(mapFor(s).sector===2&&s.clean<60)hp(s,-3);
  if(!rescueCore(s))return finish(s,"La lluvia ácida destruyó el núcleo.");
  s.score+=Math.round((120+2*s.clean)*difficulty[s.level].points);
  if(last){
    const valid=restored(s);
    const reason=operationFailure(s,valid);
    if(!reason&&(valid||s.ops.mission!==0))return finish(s);
    if(reason&&s.ops.mission!==0||s.ops.minutes&&reason)return finish(s,reason);
    const keys={food:"alimento",water:"agua",clean:"pureza"};
    const missing=Object.entries(needs(s)).filter(([k,n])=>s[k]<n).map(([k,n])=>`${Math.ceil(n-s[k])} de ${keys[k]}`);
    return finish(s,"Faltó producir "+missing.join(" y ")+".");
  }
  s.phase="plan";s.timer=0;s.wait=planBreak(s);
  for(const p of s.players){
    p.points++;p.cash+=income(p,s.wave,report.trade[p.id],endurance(s))+(report.extraCash[p.id]||0);
    if(modern(s))p.tactical=null;
    if(modern(s)||s.wave%2||s.wave===Math.floor(wavesOf(s)/2))p.choice=offer(s,p.id);
  }
  sample(s);
  for(const b of s.buildings)for(const t of components(b)){t.mark=0;t.cd=0;t.stun=0;t.jam=false;}
  s.ops.event=null;if(modern(s))s.ops.biome=null;s.ops.lastDamage=s.ops.damage.slice();invalidateNetwork(s);previewCache.delete(s);
  tell(s,report.dry?2:3,tier?`¡Defensa veloz! +${s.bonus.cash} chatarra, +${tier} agua y alimento. +1 punto de laboratorio.`:report.dry?"Faltan insumos para una instalación. Revisá el balance de agua.":s.clean<12&&s.wave>=2?
    "La defensa aguanta. Construí pozo, huerta y biofiltro para recuperar la tierra.":
    `Oleada despejada. Pureza del suelo al ${Math.round(s.clean)} %.`);
}
export function step(s){
  if(s.phase!=="battle"&&!(s.phase==="plan"&&s.wait>0))return;
  if(s.replay)s.replay.tick++;
  if(s.ops.started)s.ops.elapsed++;
  if(s.ops.elapsed>=timeLimit(s)){
    if(s.wave===wavesOf(s))clearWave(s);
    else finish(s,"Se agotó el tiempo de la expedición.");
    return;
  }
  if(s.phase==="plan"&&s.wait>0&&--s.wait===0){
    for(const p of s.players){
      if(p.choice.length)pick(s,p,p.choice[0]);
      p.ready=true;
    }
    plan(s);return;
  }
  if(s.phase!=="battle")return;
  s.clock++;s.timer++;
  incidentStep(s,{tell,fx,invalidate:invalidateNetwork});
  biomeStep(s,{tell,fx,invalidate:invalidateNetwork});
  while(s.queue.length&&s.queue[0].due<=s.timer)spawn(s,s.queue.shift());
  for(const p of s.players)for(let i=0;i<3;i++){
    if(p.power[i]>0)p.power[i]=Math.max(0,p.power[i]-(i?pct(p.mod.chrono):1)*(p.tech.includes(8)?1.18:1)*(modern(s)&&p.pilot===9?1.2:1));
  }
  for(const e of s.enemies){e.age++;e.guard=e.haste=false;}
  const count=s.enemies.length;
  if(modern(s))indexEnemies(s);
  for(let i=0;i<count;i++){
    const e=s.enemies[i];
    if(alive(e)&&!e.stun)tactics(s,e);
  }
  enemyIndex.delete(s);
  for(let i=0;i<count;i++)move(s,s.enemies[i]);
  if(!rescueCore(s))return finish(s,"El invernadero cayó. Interceptá las fugas antes de la siguiente curva.");
  if(modern(s))indexEnemies(s);
  for(const t of s.buildings)if(t.work==null){
    fire(s,t);for(const h of t.heads)fire(s,h);
  }
  enemyIndex.delete(s);
  updateMission(s,o=>{fx(s,{type:"incident",art:15,x:o.x,y:o.y,r:160});tell(s,3,"Objetivo "+(o.id+1)+" a salvo.");});
  const failed=missionFailure(s);
  if(failed)return finish(s,failed);
  if(s.clock%100===0)sample(s);
  recordInstallations(s);
  s.enemies=s.enemies.filter(alive);
  const empty=!s.enemies.length&&!s.queue.length;
  if(empty&&s.timer>=durationOf(s.wave,s)&&s.ops.clearedAt==null)s.ops.clearedAt=s.timer;
  if(timed(s)){
    if(s.wave<wavesOf(s)&&timedBoundary(s)&&!s.queue.length||
      s.wave===wavesOf(s)&&s.timer>=durationOf(s.wave,s)&&empty)clearWave(s);
  }else if(s.timer>=durationOf(s.wave,s)&&empty)clearWave(s);
}
// Los guardados conservan los restos del combate y omiten partículas pasajeras.
export function checkpoint(s){
  return {...s,events:s.events.filter(f=>s.clock-f.t<=15)};
}

// Intervenciones compartidas. Se ejecutan a través de la misma bitácora que
// construir, reparar y elegir cartas: el resultado es idéntico en cada cliente.
function activateCombo(s,p,pair){
  const {a,b,rule,allied}=pair;
  const center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const radius=300+(allied?80:0),other=s.players[b.owner===p.id?a.owner:b.owner];
  const teamFactor=allied?1.45:1,tech=p.tech.includes(17)||other.tech.includes(17)?1.2:1;
  const amount=(output(s,a).power+output(s,b).power)*.9*teamFactor*tech;
  const all=s.enemies.filter(e=>alive(e)&&dist(e,center)<=radius);
  p.cash-=8;s.ops.comboReady[pair.key]=s.clock+comboCooldown(s,pair);s.ops.combos++;
  if(allied)s.ops.joint++;
  if(rule.id===3||rule.id===6){
    hp(s,rule.id===3?7:4);repairObjectives(s,p,center,12*teamFactor,radius);
    if(rule.id===6){s.water+=5;s.food+=5;}
  }
  for(const e of all){
    const el=rule.els[1],n=amount*resistance(e,el)*.01;
    if([0,3,7].includes(rule.id))hitPoint(s,e,75*teamFactor);
    if([0,9].includes(rule.id))root(e,Math.round(60*teamFactor*tech));
    if([1,6,8].includes(rule.id))soak(e,80);
    if([2,7].includes(rule.id)&&!has(e,"sealed"))e.acid=130;
    if(rule.id===2)poison(e,p,n*.35,120,a.uid);
    if([4,8].includes(rule.id))e.shield=Math.max(0,e.shield-n*.55);
    if(rule.id===5||rule.id===9)shock(e,Math.round(36*teamFactor));
    damage(s,e,n,p,{source:a.uid,el,affinity:resistance(e,el),mode:"pulse"});
  }
  fx(s,{type:"incident",art:rule.art,x:center.x,y:center.y,r:radius});
  tell(s,3,rule.name+(allied?" · ¡Acción conjunta!":" · sincronización activada."));return true;
}
function supportPoint(s,site){return siteAt(mapFor(s),site)||mapFor(s).end;}
export function supportPrice(p,kind){return p.role===kind+1?18:28;}
function supportAction(s,p,kind,site){
  if(!requestTypes[kind]||p.supportReady>s.clock||s.phase!=="battle"||p.cash<supportPrice(p,kind))return false;
  const point=supportPoint(s,site),factor=p.role===kind+1?1.4:1,range=390*factor;
  p.cash-=supportPrice(p,kind);
  p.supportReady=s.clock+Math.round(900*(p.tech.includes(27)?.8:1));
  if(kind===0){
    s.water+=Math.round(7*factor);s.food+=Math.round(5*factor);
    for(const q of s.players)if(q!==p){q.cash+=Math.round(12*factor);q.supportUntil=s.clock+230;}
    p.supportUntil=s.clock+230;
  }else if(kind===1){
    for(const e of s.enemies.filter(e=>alive(e)&&dist(point,e)<range)){
      const el=fac(p);damage(s,e,180*factor*resistance(e,el)*.01,p,{el,mode:"blast",affinity:resistance(e,el)});
      shock(e,25);
    }
  }else if(kind===2){
    for(const b of s.buildings.filter(b=>dist(b,point)<=range)){
      b.outage=Math.max(0,(b.outage||0)-Math.ceil(600*factor));b.stun=0;
    }
    repairObjectives(s,p,point,22*factor,range);
    if(dist(point,mapFor(s).end)<range)hp(s,Math.floor(7*factor));
  }else{
    s.ops.scoutUntil=s.clock+Math.round(1000*factor);
    for(const e of s.enemies.filter(e=>dist(point,e)<range)){
      if(!has(e,"sealed"))e.acid=Math.max(100,e.acid);
      for(const q of s.players)q.supportUntil=Math.max(q.supportUntil,s.clock+180);
    }
  }
  fx(s,{type:"incident",art:[11,4,10,13][kind],x:point.x,y:point.y,r:range});
  tell(s,3,roles[p.role].name+" · "+requestTypes[kind].name+" enviado.");
  s.ops.aid.push({seat:p.id,kind,t:s.clock});return true;
}
function requestSupport(s,p,kind,site){
  if(s.players.length<2||!requestTypes[kind]||s.ops.requests.some(r=>r.from===p.id&&!r.done&&r.until>s.clock&&r.kind===kind))return false;
  const point=supportPoint(s,site);
  const request={id:++s.ops.requestNext,from:p.id,kind,site:Number.isSafeInteger(site)&&siteAt(mapFor(s),site)?site:null,
    x:point.x,y:point.y,until:s.clock+1200,done:false,t:s.clock};
  s.ops.requests=s.ops.requests.filter(r=>!r.done&&r.until>s.clock).slice(-12);
  s.ops.requests.push(request);
  tell(s,1,"J"+(p.id+1)+" pide "+requestTypes[kind].name.toLowerCase()+".");return true;
}
function assist(s,p,id){
  const r=s.ops.requests.find(r=>r.id===id&&!r.done&&r.until>s.clock&&r.from!==p.id);
  if(!r)return false;
  if(r.kind===0){
    if(p.cash<35)return false;
    p.cash-=35;s.players[r.from].cash+=35;
  }else if(!supportAction(s,p,r.kind,r.site))return false;
  r.done=true;r.by=p.id;s.ops.assists++;
  s.score+=25;s.players[r.from].supportUntil=Math.max(s.players[r.from].supportUntil,s.clock+200);
  tell(s,3,"J"+(p.id+1)+" respondió a J"+(r.from+1)+". ¡Apoyo coordinado!");return true;
}
function transformBoss(s,e){
  const stage=bossStage(e);
  if(stage>(e.bossStage||0)){
    e.bossStage=stage;e.weakElement=weakness(e);e.stageAt=s.clock;e.stageCast=s.clock+38;
    if(stage===1)e.shield+=e.max*.07;
    if(stage===2){e.slow=Math.min(e.slow,30);e.freeze=Math.min(e.freeze,15);}
    if(stage===3){e.stun=0;e.slow=0;e.freeze=0;e.slowPct=0;e.slowTimes={};}
    fx(s,{type:"incident",art:stage===1?8:stage===2?14:4,x:e.x,y:e.y,r:240});
    tell(s,2,bosses[e.boss].name+" · "+bossStages[stage][0]+". Debilidad: "+elements[e.weakElement]+".");
  }
  if(!e.stageCast||s.clock<e.stageCast)return;
  e.stageCast=0;
  const phase=e.bossStage;
  if(phase===1){
    for(const b of s.buildings.filter(b=>dist(b,e)<260&&b.work==null))b.stun=Math.max(b.stun,26);
  }else if(phase===2){
    for(let i=0;i<2;i++)spawn(s,{model:8*((e.boss+i+17)%31)+1,lane:e.lane},e,.04);
  }else{
    for(const b of s.buildings.filter(b=>dist(b,e)<220&&b.work>=3))b.outage=Math.max(b.outage||0,s.clock+100);
    e.progress+=85;hp(s,-2);invalidateNetwork(s);
  }
  fx(s,{type:"incident",art:phase===1?3:phase===2?1:12,x:e.x,y:e.y,r:260});
}
