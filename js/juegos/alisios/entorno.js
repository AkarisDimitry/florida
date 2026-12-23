// Recursos físicos determinados por la geología. La posición y el inventario
// de cada depósito son idénticos en las repeticiones y los demás clientes.
import {dist,mapFor} from "./mapas.js";

const types={
  water:{name:"Depósito de agua",icon:"water",resource:"water",amount:12,benefit:"Alcance +25 m",color:"#7bd6f2",range:25},
  rich:{name:"Vivero silvestre",icon:"food",resource:"food",amount:12,benefit:"Cadencia +12 %",color:"#9fce77",rate:12},
  wind:{name:"Estación meteorológica",icon:"scope",resource:"cash",amount:30,benefit:"Alcance +25 m",color:"#c6d9b8",range:25},
  kiln:{name:"Depósito industrial",icon:"cash",resource:"cash",amount:45,benefit:"Daño +15 %",color:"#dbab73",power:15},
  relay:{name:"Transformador abandonado",icon:"spark",resource:"cash",amount:30,benefit:"Cadencia +12 %",color:"#c2a8e5",rate:12},
  plain:{name:"Alijo de suministros",icon:"storage",resource:"cash",amount:35,benefit:"Daño +15 %",color:"#c9b28c",power:15},
  tar:{name:"Refinería abandonada",icon:"cash",resource:"cash",amount:40,benefit:"Daño +15 %",color:"#dbab73",power:15},
  opal:{name:"Veta de cristales",icon:"spark",resource:"cash",amount:35,benefit:"Cadencia +12 %",color:"#c2a8e5",rate:12}
};
const cache=new WeakMap();
export function resourceSites(s){
  if(s.rules<8)return [];
  const map=mapFor(s);
  let sites=cache.get(map);
  if(!sites){
    sites=map.fields.filter(f=>dist(f,map.end)>210).map((f,id)=>({...f,...(types[f.soil]||types.plain),id}));
    cache.set(map,sites);
  }
  return sites;
}
export function resourceAt(s,p,radius=56){
  return resourceSites(s).filter(q=>dist(q,p)<=radius).sort((a,b)=>dist(a,p)-dist(b,p)||a.id-b.id)[0];
}
export function canRecover(s,seat,id){
  if(s.rules<8||!Number.isInteger(id)||s.ops.recovered?.[id]!=null)return false;
  const node=resourceSites(s)[id];
  return !!node&&s.buildings.some(b=>b.owner===seat&&b.on&&!(b.outage>s.clock)&&dist(node,b)<=270);
}
export function recover(s,p,id){
  if(!canRecover(s,p.id,id))return null;
  const node=resourceSites(s)[id];
  (s.ops.recovered??={})[id]=p.id;
  if(node.resource==="cash")p.cash+=node.amount;else s[node.resource]+=node.amount;
  return node;
}
export function environmentBonus(s,t){
  const result={power:0,rate:0,range:0};
  if(s.rules<8)return result;
  for(const node of resourceSites(s)){
    if(s.ops.recovered?.[node.id]==null||dist(node,t)>230)continue;
    result.power=Math.max(result.power,node.power||0);
    result.rate=Math.max(result.rate,node.rate||0);
    result.range=Math.max(result.range,node.range||0);
  }
  return result;
}
