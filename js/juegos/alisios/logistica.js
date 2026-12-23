import {dist} from "./mapas.js";
import {towers,elements,basicRole} from "./catalogo.js";
import {canConnect} from "./ingenieria.js";

export const roles=[
  {name:"Generalista",color:"#ddcba0",text:"Equilibrio. Todas las funciones disponibles."},
  {name:"Economía",color:"#8bdc9a",text:"+25 % producción, +12 chatarra por ronda. Abastece a aliados."},
  {name:"Armamento",color:"#ffab73",text:"+14 % daño, +8 % cadencia. Designa blancos prioritarios."},
  {name:"Infraestructura",color:"#73d2ec",text:"−15 % instalaciones de red, −28 % obras. Repara equipos y objetivos."},
  {name:"Inteligencia",color:"#c8a5ff",text:"+20 m alcance, revela contraataques y coordina el equipo."}
];
export const combinations=[
  {els:[0,1],name:"Frente polar",text:"Empuja y congela la columna cerca de ambas armas.",color:"#7fe1ff",art:6},
  {els:[1,4],name:"Red de inducción",text:"Descarga en cadena, especialmente en blancos mojados.",color:"#c6b0ff",art:3},
  {els:[2,3],name:"Nube corrosiva",text:"Debilita blindajes y envenena los enemigos próximos.",color:"#b0e66b",art:7},
  {els:[0,2],name:"Bastión de semillas",text:"Frena invasores, repara núcleo y objetivos.",color:"#90f5aa",art:10},
  {els:[3,4],name:"Fusión térmica",text:"Estallido concentrado que perfora escudos.",color:"#ffb56a",art:8},
  {els:[0,4],name:"Tormenta de arco",text:"Frena y electrifica grupos en la zona de cobertura.",color:"#9cd6ff",art:1},
  {els:[1,2],name:"Vivero hidráulico",text:"Recupera agua, alimento y vida de objetivos.",color:"#73e6bf",art:2},
  {els:[0,3],name:"Chorro abrasivo",text:"Ataca y rechaza máquinas corroídas.",color:"#fbc486",art:4},
  {els:[1,3],name:"Caldera de vapor",text:"Vapor expansivo que rompe escudos y moja.",color:"#b5d7e6",art:5},
  {els:[2,4],name:"Sinapsis de raíz",text:"Descarga que inmoviliza y daña a la columna.",color:"#c5ea8e",art:14}
].map((v,id)=>({...v,id}));

const cache=new WeakMap();
export const invalidateNetwork=s=>cache.delete(s);
const active=(s,b)=>b.on&&!(b.outage>s.clock);
export const connectionRadius=(s,b)=>([0,0,0,330,285,285,405,270,280,240][b.work]||230)+35*(b.lv-1)+
  (s.players[b.owner].tech.includes(20)?75:0);
export const consumerRadius=(s,b)=>Math.min(connectionRadius(s,b),265+35*(b.lv-1));
export function connectionCandidates(s,candidate){
  if(!candidate)return [];
  const infrastructure=candidate.work>=3,graph=networkFor(s);
  return s.buildings.filter(b=>b.site!==candidate.site&&active(s,b)).flatMap(b=>{
    const node=b.work>=3,range=infrastructure?(node?Math.min(connectionRadius(s,b),connectionRadius(s,candidate)):consumerRadius(s,candidate)):
      node?consumerRadius(s,b):0;
    return range&&dist(candidate,b)<=range&&canConnect(s,b,candidate)?[{b,powered:!!graph.nodes.get(b.site)?.powered||candidate.work===3}]:[];
  }).sort((a,b)=>dist(candidate,a.b)-dist(candidate,b.b)||a.b.site-b.b.site);
}
function recipe(a,b){
  const elA=new Set([a.type,...(a.mods||[])].map(id=>towers[id].el)),elB=new Set([b.type,...(b.mods||[])].map(id=>towers[id].el));
  return combinations.find(r=>elA.has(r.els[0])&&elB.has(r.els[1])||elA.has(r.els[1])&&elB.has(r.els[0]));
}
export const comboKey=(a,b)=>Math.min(a.site,b.site)+":"+Math.max(a.site,b.site);
export function networkFor(s){
  if(!s.ops)return {edges:[],links:[],nodes:new Map(),pairs:new Map(),capacity:0,demand:0,efficiency:0};
  const old=cache.get(s);
  if(old&&s.clock<old.expires)return old.result;
  const nodes=new Map(),pairs=new Map(),edges=[],links=[],newRules=s.rules!==5;
  const infrastructure=s.buildings.filter(b=>b.work>=3&&active(s,b));
  const guns=s.buildings.filter(b=>b.work==null&&active(s,b));
  const expires=s.buildings.reduce((n,b)=>b.outage>s.clock?Math.min(n,b.outage):n,Infinity);
  const parent=infrastructure.map((_,i)=>i);
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const candidates=[];
  for(const [i,a] of infrastructure.entries())for(let j=i+1;j<infrastructure.length;j++){
    const b=infrastructure[j],d=dist(a,b);
    if(d<=Math.min(connectionRadius(s,a),connectionRadius(s,b))&&canConnect(s,a,b))candidates.push({i,j,d});
  }
  candidates.sort((a,b)=>a.d-b.d||a.i-b.i||a.j-b.j);
  for(const {i,j} of candidates){
    const a=find(i),b=find(j);
    if(a===b)continue;
    parent[b]=a;edges.push({a:infrastructure[i],b:infrastructure[j],root:i});
  }
  const groups=new Map();
  for(const [i,b] of infrastructure.entries()){
    const key=find(i),group=groups.get(key)||{id:key,items:[],clients:[],cap:0,used:0,storage:0,owners:new Set()};
    groups.set(key,group);group.items.push(b);group.owners.add(b.owner);
    const p=s.players[b.owner],bonus=(p.tech.includes(20)?1.3:1)*(p.loadout?.mod===3?1.12:1)*(p.role===3?1.12:1)*(newRules&&p.mod.blackout?1.35:1);
    if(b.work===3)group.cap+=(12*b.lv+(p.tech.includes(14)?6:0)+(p.tactical===77?12:0))*bonus*(s.ops.event?.id===0&&s.ops.event.active&&!p.tech.includes(22)&&!p.mod.stormshield?.78:1)*
      (newRules&&s.ops.biome?.id===5&&s.ops.biome.active&&!s.ops.biome.mitigated?.72:1);
    if(b.work===4)group.storage+=b.lv;
    if(b.work===5||b.work===7||b.work===8)group.used+=2+b.lv;
  }
  const consumers=s.buildings.filter(b=>newRules?(b.work==null||b.work<3)&&active(s,b):b.work==null||b.work<3&&active(s,b));
  for(const b of consumers){
    let nearest=-1,range=Infinity,hasSource=false;
    for(const [i,a] of infrastructure.entries()){
      const d=dist(a,b);
      const powered=groups.get(find(i)).cap>0;
      if((powered||newRules&&!hasSource)&&(powered&&!hasSource||d<range)&&d<=consumerRadius(s,a)&&canConnect(s,a,b)){
        nearest=i;range=d;hasSource=powered;
      }
    }
    if(nearest>=0){
      const g=groups.get(find(nearest));g.clients.push(b);g.owners.add(b.owner);
      g.used+=b.work==null?1+Math.ceil((b.lv-1)/3)+(b.heads?.length||0)+
        (newRules?[b,...(b.heads||[])].filter(t=>towers[t.type].reward).length*4+(s.players[b.owner].tactical===70?1:0):0):1;
      edges.push({a:infrastructure[nearest],b,root:nearest});
    }
  }
  let capacity=0,demand=0,delivered=0;
  for(const g of groups.values()){
    g.cap=g.cap?g.cap+g.storage*2:0;
    const efficiency=g.cap?Math.min(1,g.cap/Math.max(1,g.used)):0;
    capacity+=g.cap;demand+=g.used;delivered+=g.used*efficiency;
    for(const b of [...g.items,...g.clients]){
      const p=s.players[b.owner],mult=efficiency*(p.tech.includes(28)?1.2:1)*(p.loadout?.mod===3?1.12:1);
      nodes.set(b.site,{id:g.id,efficiency,mult,capacity:g.cap,demand:g.used,storage:g.storage,allied:g.owners.size>1,
        powered:g.cap>0,power:efficiency>0?Math.round(mult*(22+Math.min(12,g.storage*3)+(g.owners.size>1?10:0))):0});
    }
  }
  for(const e of edges){const g=groups.get(find(e.root));e.power=g.cap>0;e.efficiency=g.cap?Math.min(1,g.cap/Math.max(1,g.used)):0;}
  // La dirección real de la energía parte de una fuente a través de los relés.
  if(newRules){
    const adjacency=new Map(),depth=new Map(),pending=[];
    for(const {a,b} of edges){
      for(const [from,to] of [[a,b],[b,a]]){
        const list=adjacency.get(from.site)||[];list.push(to);adjacency.set(from.site,list);
      }
    }
    for(const b of infrastructure)if(b.work===3){depth.set(b.site,0);pending.push(b);}
    for(let i=0;i<pending.length;i++)for(const b of adjacency.get(pending[i].site)||[]){
      if(depth.has(b.site))continue;depth.set(b.site,depth.get(pending[i].site)+1);pending.push(b);
    }
    for(const e of edges)if((depth.get(e.a.site)??Infinity)>(depth.get(e.b.site)??Infinity))[e.a,e.b]=[e.b,e.a];
  }
  for(const [i,a] of guns.entries())for(let j=i+1;j<guns.length;j++){
    const b=guns[j];
    if(dist(a,b)>245||!a.on||!b.on)continue;
    const rule=recipe(a,b);if(!rule)continue;
    const allied=a.owner!==b.owner,online=nodes.get(a.site)?.powered&&nodes.get(b.site)?.powered;
    const pair={a,b,rule,allied,online,key:comboKey(a,b)};
    links.push(pair);
    for(const [x,y] of [[a,b],[b,a]]){
      const list=pairs.get(x.site)||[];list.push({...pair,other:y});pairs.set(x.site,list);
    }
  }
  // Las rutas físicas enlazan la fuente próxima con el consumidor de la misma red.
  const materials=[];
  if(s.rules>=7){
    for(const b of consumers.concat(infrastructure).filter(b=>[1,2,5].includes(b.work))){
      for(const kind of b.work===2?[0,1]:[0]){
        const sources=consumers.filter(a=>a.work===kind&&dist(a,b)<510&&canConnect(s,a,b));
        sources.sort((a,d)=>dist(a,b)-dist(d,b)||a.site-d.site);
        const a=sources[0];
        if(a)materials.push({a,b,kind,efficient:nodes.get(a.site)?.powered&&nodes.get(b.site)?.powered&&nodes.get(a.site).id===nodes.get(b.site).id});
      }
    }
  }
  const supports=[],supportCount=new Map();
  if(s.rules>=8){
    const amplifiers=guns.filter(a=>basicRole(a.type,s.rules)===5);
    for(const b of guns.filter(a=>basicRole(a.type,s.rules)!==5)){
      const nearby=amplifiers.filter(a=>dist(a,b)<=260).sort((a,d)=>dist(a,b)-dist(d,b)||a.site-d.site).slice(0,2);
      supportCount.set(b.site,nearby.length);
      for(const a of nearby)supports.push({a,b,online:true});
    }
  }
  const result={nodes,pairs,edges,links,materials,supports,supportCount,capacity:Math.floor(capacity),demand,efficiency:demand?delivered/demand:0};
  cache.set(s,{expires,result});return result;
}
export function networkBonus(s,b){
  const graph=networkFor(s),node=graph.nodes.get(b.site),pairs=graph.pairs.get(b.site)||[];
  return {power:node?.power||0,rate:node?.powered?Math.round(12*node.mult):0,
    damage:pairs.length?Math.max(...pairs.map(q=>q.allied?18:11)):0,
    cadence:pairs.length?Math.max(...pairs.map(q=>q.online?12:6)):0,
    links:pairs.length,supportCount:graph.supportCount?.get(b.site)||0,efficiency:node?.efficiency||0};
}
export function canCombo(s,p,a,b){
  if(s.phase!=="battle"||p.ready||!a||!b||a.owner!==p.id)return null;
  const pair=networkFor(s).pairs.get(a.site)?.find(x=>x.other===b);
  if(!pair||!pair.online||s.rules!==5&&(networkFor(s).nodes.get(a.site).efficiency<.5||networkFor(s).nodes.get(b.site).efficiency<.5)||s.ops.comboReady[pair.key]>s.clock||p.cash<8)return null;
  return pair;
}
export function comboCooldown(s,pair){
  const a=s.players[pair.a.owner],b=s.players[pair.b.owner];
  return Math.round(780*(a.tactical===81||b.tactical===81?.5:1)*(pair.allied?.72:1)*(a.tech.includes(19)||b.tech.includes(19)?.75:1)*(a.tech.includes(27)||b.tech.includes(27)?.8:1));
}
export function materialBonus(s,b){
  if(s.rules<7)return 0;
  return .15*networkFor(s).materials.filter(r=>r.b.site===b.site&&r.efficient).length;
}
export function productionNetwork(s,b){
  const node=networkFor(s).nodes.get(b.site);
  return node?.powered?node.mult*(s.players[b.owner].role===1?1.25:1):0;
}
export const requestTypes=[
  {name:"Chatarra",text:"Pedí 35 de chatarra para la construcción marcada."},
  {name:"Fuego de apoyo",text:"Pedí un pulso de daño alrededor del punto marcado."},
  {name:"Reparaciones",text:"Pedí reparar un objetivo y los equipos próximos."},
  {name:"Reconocimiento",text:"Pedí un informe de las reservas y contraataques."}
];
