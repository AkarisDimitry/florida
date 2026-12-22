import {maps} from "./mapas.js";

// Una campaña conserva la mejor recuperación, los proyectos financiados y los
// premios de cada expedición. Todos los refuerzos entran al combate como una
// configuración inmutable, para que una sala o repetición use el mismo planeta.
export const baseProjects=[
  {name:"Depósito orbital",text:"24 de chatarra inicial por nivel en la región.",key:"cash"},
  {name:"Cisternas permanentes",text:"3 de agua y 2 alimentos iniciales por nivel.",key:"supply"},
  {name:"Instituto de investigación",text:"Un punto de laboratorio inicial por nivel.",key:"research"},
  {name:"Puesto de vigilancia",text:"Reduce la presión enemiga regional un 5 % por nivel.",key:"intel"}
];
export const medals=[
  {at:1,name:"Planos recuperados",pilot:10,weapon:160,tech:24,mod:0},
  {at:2,name:"Patrulla del Delta",pilot:11,weapon:161,tech:25,mod:1},
  {at:3,name:"Semillas de cristal",pilot:12,weapon:162,tech:26,mod:2},
  {at:4,name:"Brigada de rescate",pilot:13,weapon:163,tech:27,mod:3},
  {at:5,name:"Cartografía astral",pilot:14,weapon:164,tech:28,mod:4},
  ...Array.from({length:11},(_,i)=>({at:6+i*2,name:"Proyecto experimental "+(i+6),weapon:165+i}))
];
export const mods=[
  {name:"Aleación ligera",text:"Construcciones de armamento 8 % más económicas."},
  {name:"Reserva polar",text:"+7 agua inicial y +10 % daño contra enemigos mojados."},
  {name:"Semilla sintética",text:"Cada biofiltro limpia 2 % más por cosecha."},
  {name:"Batería regenerativa",text:"+12 % potencia y capacidad de la red eléctrica."},
  {name:"Lentes de espectro",text:"+18 m de alcance y datos de inteligencia desde el inicio."}
];
const bound=(n,min,max)=>Number.isFinite(n)?Math.max(min,Math.min(max,Math.floor(n))):min;
export function campaign(raw={},records={}){
  const locations={},bases={};
  for(const m of maps){
    const previous=Object.values(records).filter(r=>r?.map===m.id&&r.win).reduce((n,r)=>Math.max(n,[24,50,76,100][r.level]||0),0);
    const quality=Math.max(previous,bound(raw?.locations?.[m.id],0,100));
    if(quality)locations[m.id]=quality;
    if(quality&&Array.isArray(raw?.bases?.[m.id]))bases[m.id]=baseProjects.map((_,i)=>bound(raw.bases[m.id][i],0,3));
  }
  const reclaimed=Object.keys(locations).length;
  return {locations,bases,credits:bound(raw?.credits??reclaimed*3,0,1000000),
    completed:Array.isArray(raw?.completed)?[...new Set(raw.completed.filter(x=>typeof x==="string"&&x.length<=100))]:[],
    trials:bound(raw?.trials,0,100000),wins:Math.max(reclaimed,bound(raw?.wins,0,100000))};
}
export const unlocked=c=>medals.filter(m=>m.at<=c.wins);
export const hasPilot=(c,id)=>id>=0&&id<=10||unlocked(c).some(m=>m.pilot===id);
export const equipment=c=>({
  weapons:unlocked(c).map(m=>m.weapon),
  tech:unlocked(c).map(m=>m.tech).filter(Number.isInteger),
  mods:unlocked(c).map(m=>m.mod).filter(Number.isInteger)
});
const neighbors=new Map();
export function adjacent(id){
  if(neighbors.has(id))return neighbors.get(id);
  const p=maps[id].planet;
  const xy=m=>{
    const dlon=(m.planet.u-p.u)*Math.PI*2,dlat=(m.planet.v-p.v)*Math.PI;
    return Math.sin(dlat/2)**2+Math.cos((.5-p.v)*Math.PI)*Math.cos((.5-m.planet.v)*Math.PI)*Math.sin(dlon/2)**2;
  };
  const ids=maps.filter(m=>m.id!==id).map(m=>[m.id,xy(m)]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]).slice(0,6).map(x=>x[0]);
  neighbors.set(id,ids);return ids;
}
const influenceNeighbors=new Map();
function influenceOf(id){
  if(!influenceNeighbors.has(id)){
    const near=[...new Set([...adjacent(id),...maps.filter(m=>m.id!==id&&adjacent(m.id).includes(id)).map(m=>m.id)])];
    influenceNeighbors.set(id,near);
  }
  return influenceNeighbors.get(id);
}
export function regionSupport(c,id){
  const near=influenceOf(id),all=[id,...near],nearRecovered=near.filter(j=>c.locations[j]>0).length;
  const levels=baseProjects.map((_,k)=>Math.min(3,all.reduce((n,j)=>n+(c.bases[j]?.[k]||0),0)));
  const purity=near.reduce((n,j)=>n+(c.locations[j]||0),0)/near.length;
  return {near,nearRecovered,levels,supply:Math.floor(purity/20),
    pressure:Math.max(65,100-Math.round(purity*.23)-5*levels[3]),
    purity:Math.round(purity)};
}
export function baseCost(c,id,index){
  return 4+3*(c.bases[id]?.[index]||0);
}
export function develop(c,id,index){
  if(!c.locations[id]||!baseProjects[index])return false;
  const lv=c.bases[id]??[0,0,0,0],cost=baseCost(c,id,index);
  if(lv[index]>=3||c.credits<cost)return false;
  lv[index]++;c.bases[id]=lv;c.credits-=cost;return true;
}
export function award(c,s,runId){
  if(typeof runId!=="string"||c.completed.includes(runId))return null;
  c.completed.push(runId);c.trials++;
  if(s.phase!=="win")return {credits:0,rewards:[]};
  const old=c.wins,common=c.locations[s.map]||0;
  c.wins++;c.locations[s.map]=Math.max(common,[24,50,76,100][s.level]);
  const credits=3+s.level+(s.ops?.minutes===30?2:0)+(s.players.length>1?1:0)+(common?0:2);
  c.credits+=credits;
  return {credits,rewards:medals.filter(m=>m.at>old&&m.at<=c.wins)};
}
// Datos numéricos acotados también al importar una configuración externa.
export function supportSnapshot(raw={}){
  return {levels:baseProjects.map((_,i)=>bound(raw?.levels?.[i],0,3)),supply:bound(raw?.supply,0,5),
    pressure:bound(raw?.pressure??100,65,100)};
}
export function loadoutSnapshot(raw={}){
  const valid=(a,min,max)=>Array.isArray(a)?[...new Set(a.filter(n=>Number.isInteger(n)&&n>=min&&n<=max))].sort((a,b)=>a-b):[];
  return {weapons:valid(raw?.weapons,160,175),tech:valid(raw?.tech,24,28),mod:bound(raw?.mod??-1,-1,4)};
}
