import {maps,at,dice,dist,mapFor} from "./mapas.js";
import {towers,elements} from "./catalogo.js";
import {machines,classes,has} from "./bestiario.js";
import {supportSnapshot,loadoutSnapshot} from "./campana.js";
import {activeRoutes,activeRoute,hydro} from "./ingenieria.js";
import {networkFor,productionNetwork} from "./logistica.js";
import {modern} from "./identidad.js";

export const missions=[
  {name:"Restauración",text:"Recuperá los tres recursos de la región y mantené el núcleo.",icon:8},
  {name:"Invernadero itinerante",text:"Defendé un invernadero móvil hasta completar su recorrido.",icon:4},
  {name:"Escolta",text:"Llevá dos convoyes de suministros a su destino. Los talleres pueden repararlos.",icon:0},
  {name:"Asedio",text:"Protegé tres puestos estratégicos durante toda la expedición.",icon:9},
  {name:"Reconquista",text:"Controlá tres puestos. Instalá defensas cerca y mantenelos libres de invasores.",icon:13}
];
export const modes=[
  {minutes:10,waves:5,name:"Incursión",text:"Objetivo de misión y al menos un jefe abatido."},
  {minutes:20,waves:9,name:"Operación",text:"Objetivo de misión, restauración y dos jefes abatidos."},
  {minutes:30,waves:13,name:"Asedio total",text:"Objetivo de misión, restauración, tres jefes, núcleo al 25 % y ningún jefe presente o escapado al cierre."},
  {minutes:0,name:"Expedición clásica",text:"Oleadas completas del mapa, sin cronómetro de expedición."},
  {minutes:360,name:"Endless",text:"Defendé el centro. Cada nueva construcción permite expandir el perímetro."},
  {minutes:180,name:"Maratón de resistencia",text:"40, 60, 80 o 100 oleadas según dificultad. Entre 1 y 4 horas de combate. Guardado automático."}
];
const cap=(n,a,b)=>Math.min(b,Math.max(a,n));
export function configFor(cfg,players){
  const mode=modes.find(m=>m.minutes===cfg.minutes&&(m.minutes!==180||cfg.rules!==5)&&(m.minutes!==360||cfg.rules>=7))||modes[3];
  return {minutes:mode.minutes,mission:mode.minutes!==360&&Number.isInteger(cfg.mission)&&missions[cfg.mission]?cfg.mission:0,
    support:supportSnapshot(cfg.support),roles:Array.from({length:players},(_,i)=>{
      const r=cfg.roles?.[i];
      return Number.isInteger(r)&&r>=0&&r<=4?r:players===1?0:1+i;
    }),
    loadouts:Array.from({length:players},(_,i)=>loadoutSnapshot(cfg.loadouts?.[i]))};
}
export function createOperation(s,cfg){
  const map=mapFor(s),v=configFor(cfg,s.players.length),mode=modes.find(m=>m.minutes===v.minutes);
  const ops={...v,started:false,elapsed:0,rounds:mode.minutes===360?Number.MAX_SAFE_INTEGER:mode.minutes===180?40+s.level*20:mode.waves??map.waves,terrain:[],engineering:0,
    event:null,eventLog:[],adapt:null,adaptHistory:[],damage:[0,0,0,0,0],lastDamage:[0,0,0,0,0],
    heat:{damage:{},weak:{}},objectives:[],comboReady:{},combos:0,joint:0,requests:[],requestNext:0,assists:0,aid:[],
    scoutUntil:0,...(modern(s)?{biome:null,biomeWins:0,biomeHistory:[]}: {})};
  for(const p of s.players){
    p.role=v.roles[p.id];p.loadout=v.loadouts[p.id];p.supportReady=0;p.supportUntil=0;
    p.cash+=24*v.support.levels[0]+4*v.support.supply;p.points+=v.support.levels[2];
    if(p.loadout.mod===1)s.water+=7;
  }
  s.water+=3*v.support.levels[1]+v.support.supply;s.food+=2*v.support.levels[1]+v.support.supply;
  const types=v.mission===1?[4+map.id%4]:v.mission===2?[map.id%4,(map.id+1)%4]:v.mission===3?[8+map.id%8,8+(map.id+2)%8,8+(map.id+4)%8]:v.mission===4?[8+(map.id+3)%8,8+(map.id+5)%8,8+(map.id+7)%8]:[];
  for(const [i,type] of types.entries()){
    const lane=i%map.lanes.length,route=map.lanes[lane],mobile=v.mission===1||v.mission===2;
    const reverse=v.mission===2&&i===1;
    const progress=mobile?(reverse?.9:.1+i*.06):.30+i*.22;
    const p=at(route,progress*route.length);
    const side=(i%2?1:-1),angle=p.dir*Math.PI/8+Math.PI/2,d=mobile?45:115;
    ops.objectives.push({id:i,type,lane,progress,start:progress,goal:mobile?(reverse?.1:.90):progress,
      reverse,mobile,x:cap(p.x+Math.cos(angle)*d*side,40,map.width-40),y:cap(p.y+Math.sin(angle)*d*side,40,map.height-40),
      z:p.z,dir:p.dir,hp:100,max:100,capture:0,arrived:false,guard:0,hit:0});
  }
  return ops;
}
export const wavesOf=s=>s.ops?.rounds??mapFor(s).waves;
export const isEndless=s=>s?.ops?.minutes===360;
export const endurance=s=>s?.ops?.minutes===180||isEndless(s);
export const timed=s=>!!s?.ops?.minutes&&!endurance(s);
export const timeLimit=s=>timed(s)?s.ops.minutes*1200:Infinity;
export const roundInterval=s=>Math.floor(timeLimit(s)/wavesOf(s));
export const spawnDuration=(s,wave)=>s&&endurance(s)?Math.min(108,63+Math.floor(wave*.62))*20:timed(s)?Math.floor(roundInterval(s)*(wave===wavesOf(s)?.66:.75)):(60+2*(wave-1))*20;
export const planBreak=s=>modern(s)?(endurance(s)?360:240):120;
export const timedBoundary=s=>timed(s)&&s.timer>=roundInterval(s)-planBreak(s);
export const remaining=s=>Math.max(0,timeLimit(s)-(s.ops?.elapsed||0));
export function missionProgress(s){
  const ops=s.ops;
  if(!ops||ops.mission===0)return Math.min(1,s.clean/(mapFor(s).goal||100));
  if(ops.mission===4)return ops.objectives.reduce((n,o)=>n+o.capture/100,0)/ops.objectives.length;
  if(ops.mission===3)return ops.objectives.reduce((n,o)=>n+o.hp/o.max,0)/ops.objectives.length;
  return ops.objectives.reduce((n,o)=>n+cap((o.progress-o.start)/(o.goal-o.start),0,1),0)/ops.objectives.length;
}
export function missionFailure(s){
  if(!s.ops||s.ops.mission===0||s.ops.mission===4)return "";
  return s.ops.objectives.some(o=>o.hp<=0)?"Un objetivo de misión fue destruido.":"";
}
export function missionSatisfied(s){
  const o=s.ops;if(!o||o.mission===0)return true;
  if(o.mission===3)return o.objectives.every(q=>q.hp>0);
  if(o.mission===4)return o.objectives.every(q=>q.capture>=100);
  return o.objectives.every(q=>q.arrived&&q.hp>0);
}
export function operationFailure(s,restored){
  const ops=s.ops;
  if(!missionSatisfied(s))return "El objetivo de misión quedó incompleto.";
  if(ops?.mission===0&&!restored||ops?.minutes!==10&&!restored&&ops?.minutes)return "No se alcanzaron las reservas y la pureza requeridas.";
  if(ops?.minutes===10&&s.bosses<1)return "La incursión necesitaba abatir al menos un jefe.";
  if(ops?.minutes===20&&s.bosses<2)return "La operación necesitaba abatir al menos dos jefes.";
  if(ops?.minutes===30&&(s.bosses<3||s.life<25||s.escapedBosses||s.enemies.some(e=>e.boss!=null&&e.hp>0)||s.queue.some(e=>e.boss!=null)))return "El asedio total exige tres jefes, 25 de integridad y neutralizar a todos los jefes presentes.";
  return "";
}
function covered(s,o){
  let n=0;
  for(const b of s.buildings){
    if(b.work!=null||b.stun>0||!b.on)continue;
    const range=towers[b.type].range+b.sight*36;
    if(dist(b,o)<=range)n+=1+.25*(b.lv-1)+(b.heads?.length||0)*.6;
  }
  return n;
}
export function repairObjectives(s,p,point,amount=15,radius=400){
  let repaired=0;
  for(const o of s.ops?.objectives||[]){
    if(o.hp<=0||point&&dist(o,point)>radius)continue;
    const n=Math.min(o.max-o.hp,amount);o.hp+=n;repaired+=n;
  }
  return repaired;
}
export function updateMission(s,notify=null){
  const ops=s.ops;if(!ops||!ops.mission)return;
  const map=mapFor(s),targetTicks=timed(s)?timeLimit(s)*.56:wavesOf(s)*(modern(s)?64:60)*20*.65;
  for(const o of ops.objectives){
    if(o.hp<=0)continue;
    const hostile=s.enemies.filter(e=>e.hp>0&&dist(o,e)<(o.mobile?145:185));
    const threat=hostile.reduce((n,e)=>n+(e.boss!=null?3:1),0);
    const guard=s.clock%20===0?covered(s,o):o.guard,workshop=s.clock%20===0?s.buildings.filter(b=>b.work===8&&dist(b,o)<330)
      .reduce((n,b)=>n+productionNetwork(s,b)*b.lv,0):0;
    o.guard=guard;
    if(o.mobile&&!o.arrived){
      const speed=(o.goal-o.start)/targetTicks*(guard>0?1.36:1)*(threat>guard*2?.5:1)*(hydro(s,o).bridge?1.18:1);
      o.progress=cap(o.progress+speed,Math.min(o.goal,o.start),Math.max(o.goal,o.start));
      o.arrived=Math.abs(o.progress-o.goal)<.00001;
      const route=activeRoute(s,o.lane),point=at(route,o.progress*route.length);
      const angle=point.dir*Math.PI/8+Math.PI/2,side=o.id%2?1:-1;
      o.x=cap(point.x+side*Math.cos(angle)*45,40,map.width-40);
      o.y=cap(point.y+side*Math.sin(angle)*45,40,map.height-40);
      o.dir=(point.dir+(o.reverse?8:0))%16;o.z=point.z;
      if(o.arrived)notify?.(o);
    }
    if(s.clock%20!==0)continue;
    if(ops.mission===4){
      o.capture=cap(o.capture+(guard>=1&&!threat?Math.min(4,1.2+guard*.65):threat>guard?-.9:0),0,100);
      continue;
    }
    if(threat>0){
      const harm=Math.max(.05,Math.min(4,threat*.57)/(1+guard*.85));o.hp=Math.max(0,o.hp-harm);o.hit=s.clock;
    }
    if(workshop)o.hp=Math.min(o.max,o.hp+workshop*.7*(modern(s)&&s.players.some(p=>p.pilot===12)?1.35:1));
    if(workshop&&s.players.some(p=>p.tech.includes(26)))o.hp=Math.min(o.max,o.hp+.7);
  }
}
export function heatCredit(s,kind,x,y,n){
  if(!s.ops?.heat||!(n>0))return;
  const key=Math.floor(x/150)+":"+Math.floor(y/150);
  const h=s.ops.heat[kind];h[key]=(h[key]||0)+n;
}
// Pronostica contramedidas a partir de cadencia real, afinidades observadas y
// cobertura de cada carril. La mezcla adaptativa está acotada: quedan blancos
// para cada especialidad incluso si el jugador apostó todo a un elemento.
export function analyze(s,wave=s.wave+1){
  const routes=activeRoutes(s),mix=[0,0,0,0,0],coverage=routes.map(()=>0);
  for(const b of s.buildings){
    if(b.work!=null||!b.on)continue;
    for(const h of [b,...(b.heads||[])]){
      const a=towers[h.type],dps=a.power/a.cool*(1+.31*(h.lv-1))*(1+.27*h.force+.22*h.tempo);
      mix[a.el]+=dps;
      for(const [i,route] of routes.entries()){
        for(let j=1;j<=20;j++)if(dist(b,at(route,route.length*j/21))<a.range+36*h.sight)coverage[i]+=dps;
      }
    }
  }
  const sum=mix.reduce((n,k)=>n+k,0)||1,observed=(s.ops?.lastDamage||[]).reduce((n,k)=>n+k,0)||1;
  const load=mix.map((v,i)=>v/sum*.7+(s.ops?.lastDamage[i]||0)/observed*.3);
  const dominant=load.indexOf(Math.max(...load)),weakest=coverage.indexOf(Math.min(...coverage));
  if(!mix.some(Boolean)||wave<2)return {dominant,element:elements[dominant],coverage:coverage.map(Math.round),weakest,imbalance:0,models:[],classes:[],fraction:0};
  const low=coverage[weakest],high=Math.max(...coverage),diff=high?1-low/high:0;
  const clustered=s.buildings.filter(b=>b.work==null&&s.buildings.some(q=>q!==b&&q.work==null&&dist(q,b)<155)).length,powered=networkFor(s).capacity>0;
  const variety=Math.min(8,Math.max(1,Math.ceil(wave/2)+mapFor(s).tier));
  const options=machines.filter(m=>m.variant<variety&&(!m.resist[dominant]?wave>=3: true));
  const scores=options.map(m=>{
    const resistance=load.reduce((n,v,i)=>n+v*(m.resist[i]||20),0)||100;
    const specialists=m.traits.some(t=>["jam","siege","delay"].includes(t))?(clustered>=3?25:0)+(powered?15:0):0;
    const airborne=m.traits.some(t=>["fly","glide","bomb","float"].includes(t))&&(dominant===1||s.ops?.terrain.some(q=>q.type>=2))?24:0;
    const support=m.traits.some(t=>["repair","guard","boost"].includes(t))&&wave>=3?8:0;
    return {id:m.id,score:150-resistance+specialists+airborne+support};
  }).sort((a,b)=>b.score-a.score||a.id-b.id);
  const unique=[],hulls=new Set();
  for(const {id} of scores){
    if(hulls.has(machines[id].hull))continue;
    hulls.add(machines[id].hull);unique.push(id);if(unique.length===6)break;
  }
  return {dominant,element:elements[dominant],coverage:coverage.map(Math.round),weakest,imbalance:diff,
    models:unique,classes:unique.slice(0,3).map(id=>classes[machines[id].hull].name),fraction:wave>=2&&mix.some(Boolean)?Math.min(.38,.17+.025*wave):0};
}
export function adaptQueue(s,wave,queue,analysis=analyze(s,wave)){
  if(!analysis.fraction)return queue;
  const random=dice(s.seed^Math.imul(wave,711439)^s.map*9137);
  const ordinary=queue.filter(q=>q.boss==null),limit=Math.floor(ordinary.length*analysis.fraction);
  for(let i=0;i<limit;i++){
    const n=Math.floor((i+.6)*ordinary.length/limit),item=ordinary[n];
    let model=analysis.models[Math.floor(random()*analysis.models.length)];
    if(wave<=3&&machines[model].resist[analysis.dominant]===0&&i%3)model=analysis.models.find(m=>machines[m].resist[analysis.dominant])??item.model;
    item.model=model;item.adapted=true;
    if(analysis.imbalance>.25&&i%2===0)item.lane=analysis.weakest;
  }
  return queue;
}
export const incidents=[
  {name:"Tormenta extrema",text:"Viento violento, menor alcance y fluctuaciones de la red.",duration:35,art:0},
  {name:"Sabotaje",text:"Un agente infiltrado desconecta una instalación. Ingeniería puede repararla.",duration:28,art:1},
  {name:"Avería industrial",text:"Una máquina crítica se detiene. Repará o redirigí el suministro.",duration:34,art:5},
  {name:"Incursión aérea",text:"Refuerzos voladores entran por el carril menos cubierto.",duration:24,art:12},
  {name:"Escasez",text:"Se consumen reservas. Los almacenes conectados reducen las pérdidas.",duration:30,art:6}
];
export function nextIncident(s,wave=s.wave+1){
  const block=Math.floor((wave-1)/5),deck=[0,1,2,3,4],shuffle=dice(Math.imul(s.seed^Math.imul(block+1,958379)^s.map*5271,0x9e3779b1)>>>0);
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(shuffle()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
  const id=deck[(wave-1)%5],rng=dice(s.seed+wave*91731+s.map*444);
  const start=(11+Math.floor(rng()*12))*20;
  return {id,start,end:start+incidents[id].duration*20,active:false,announced:false,site:null};
}
export function incidentActive(s,id){const e=s.ops?.event;return !!(e?.active&&e.id===id&&s.timer<e.end);}
export function incidentStep(s,{tell,fx,invalidate}){
  const e=s.ops?.event;if(!e)return;
  if(!e.announced&&s.timer>=e.start-100){
    e.announced=true;tell(s,2,"Alerta · "+incidents[e.id].name+". "+incidents[e.id].text);
  }
  if(!e.active&&s.timer>=e.start&&!e.resolved){
    e.active=true;s.ops.eventLog.push({id:e.id,wave:s.wave,t:s.clock});invalidate(s);
    let target;
    if(e.id===1||e.id===2){
      const targets=s.buildings.filter(b=>b.on&&b.outage<=s.clock||b.on&&!b.outage);
      targets.sort((a,b)=>(b.work>=3?5:0)+b.lv-((a.work>=3?5:0)+a.lv)||a.site-b.site);
      target=targets[0];
      if(target){
        const p=s.players[target.owner],factor=p.tech.includes(22)?.35:p.tech.includes(23)?.75:1;
        target.outage=s.clock+Math.round(incidents[e.id].duration*20*factor);e.site=target.site;
      }
    }
    if(e.id===3){
      const lane=s.ops.adapt?.weakest||0;
      for(let i=0;i<3+s.players.length;i++)s.queue.push({model:(i%2?19:2)*8+Math.min(3,s.wave-1),lane,due:s.timer+i*24,boss:null,adapted:true});
      s.queue.sort((a,b)=>a.due-b.due);
    }
    if(e.id===4){
      const storage=[...networkFor(s).nodes.values()].reduce((n,q)=>Math.max(n,q.powered?q.storage:0),0);
      s.water=Math.max(0,s.water-Math.max(0,5-storage*2));s.food=Math.max(0,s.food-Math.max(0,4-storage*2));
    }
    const point=target||mapFor(s).end;
    fx(s,{type:"incident",art:incidents[e.id].art,x:point.x,y:point.y,r:180});
    tell(s,2,"¡"+incidents[e.id].name+"! "+incidents[e.id].text);
  }
  if(e.active&&s.timer>=e.end){e.active=false;e.resolved=true;invalidate(s);tell(s,1,"Incidente resuelto. Revisá la red de suministros.");}
}
const originalBossRows={5:2,6:3,7:0,10:1};
export function bossArt(id,stage=0){
  const row=originalBossRows[id];
  return row==null?{file:"boss-extra-"+id+"-"+stage,dirs:8,rows:7}:{file:"boss-"+(row*4+stage),dirs:16,rows:8};
}
export const bossStages=[
  ["Blindaje","Coraza exterior, marcha estable."],
  ["Armamento desplegado","Abre una debilidad y prepara una descarga de asedio."],
  ["Reactor expuesto","Cambia de debilidad. Invoca refuerzos de emergencia."],
  ["Sobrecarga","Última transformación. Corre y descarga su reactor."]
];
export function bossStage(e){
  if(e.boss==null)return 0;
  const ratio=e.hp/e.max;
  return ratio<=.20?3:ratio<=.48?2:ratio<=.76?1:0;
}
export function weakness(e,stage=e.bossStage||0){
  return e.boss==null?null:(e.boss+stage*2+1)%5;
}
export function resistance(e,el){
  const base=machines[e.model].resist[el];
  if(e.boss==null)return base;
  const stage=e.bossStage||0,weak=weakness(e,stage);
  return el===weak?Math.max(125,base)+(stage*15):Math.round(base*(stage===0?.94:stage===1?.78:stage===2?.88:.98));
}
export function revealed(s,p){return p?.role===4||p?.tech.includes(23)||p?.loadout?.mod===4||s.ops?.scoutUntil>s.clock;}
