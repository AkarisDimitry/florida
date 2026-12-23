// Semántica común del menú, de los indicadores del terreno y del archivo.
import {crew,towers,basicRole,combatRoles,isTower,WORK,ink,elements,facilities} from "./catalogo.js";
import {specialty,clanStyles,modern} from "./identidad.js";
import {networkFor} from "./logistica.js";
import {harvestForecast} from "./motor.js";
export const elementIcons=["wind","water","clean","acid","spark"];
export const categories=[
  {name:"Facción",icon:"faction",color:"#efa96b",text:"10 armas comunes. Cubren las funciones básicas de combate."},
  {name:"Capitán",icon:"captain",color:"#d2a7ff",text:"10 armas personales. Elegí las especialidades de tu comandante."},
  {name:"Red",icon:"network",color:"#7bdbea",text:"Generá energía y conectá edificios. Las armas normales funcionan solas; la red las potencia."},
  {name:"Prototipos",icon:"prototype",color:"#f4d27d",text:"Armas experimentales recuperadas en campaña. Necesitan energía y aportan efectos avanzados."},
  {name:"Recursos",icon:"clean",color:"#96e9a4",text:"Producí agua → alimento → pureza. Estas tres instalaciones son la base de la recuperación."}
];
export const facilitiesUI=[
  {icon:"water",color:"#74cfff",name:"Extrae agua",inputs:[],output:"water",short:"Pozo → agua"},
  {icon:"food",color:"#b9e87d",name:"Cultiva alimento",inputs:["water"],output:"food",short:"Agua → alimento"},
  {icon:"clean",color:"#77e7b3",name:"Recupera suelo",inputs:["water","food"],output:"pure",short:"Agua + alimento → pureza"},
  {icon:"spark",color:"#f8d774",name:"Genera energía",inputs:[],output:"network",short:"Generador → energía"},
  {icon:"storage",color:"#eac08e",name:"Reserva y capacidad",inputs:["network"],output:"storage",short:"Energía → reserva"},
  {icon:"gear",color:"#ff9b67",name:"Refina chatarra",inputs:["network","water"],output:"cash",short:"Energía + agua → chatarra"},
  {icon:"network",color:"#7fdde8",name:"Extiende la red",inputs:["network"],output:"network",short:"Energía → alcance de red"},
  {icon:"water",color:"#70cfff",name:"Bombea agua",inputs:["network"],output:"water",short:"Energía → agua"},
  {icon:"life",color:"#90edb4",name:"Repara objetivos",inputs:["network"],output:"life",short:"Energía → reparación"},
  {icon:"pipe",color:"#a1cfdb",name:"Conecta sobre agua",inputs:["network"],output:"network",short:"Energía → conexión blindada"}
];
export const patternIcons={burst:"burst",line:"pierce",blast:"blast",fork:"swarm",focus:"focus",
  jet:"wind",chain:"combo",pulse:"pulse",snare:"root",execute:"execute",rebound:"switch",
  cluster:"blast",salvo:"swarm",vortex:"vortex",rail:"pierce"};
export const powerIcons=["vortex","cold","clean","acid","spark","wind","speed","cold","life","root",
  "food","blast","cash","spark","clock","pierce","air","water","storage","root","life","acid","gear","spark","clock"];

export function buildIdentity(id,rules=7){
  const a=towers[id];
  if(!a)return facilitiesUI[id-WORK];
  const index=basicRole(id,rules),role=index>=0?combatRoles[index]:specialty(a);
  return {icon:role.icon,color:ink[a.el],name:role.name,short:role.text,output:elementIcons[a.el],inputs:a.reward?["network"]:[],
    type:patternIcons[a.mode],element:a.el};
}
const warning=(icon,text)=>({icon,text,color:"#ffbe78",warning:true});
export function installationSignal(s,b,forecast=harvestForecast(s),graph=networkFor(s)){
  const node=graph.nodes.get(b.site),info=buildIdentity(b.type,s.rules),flow=forecast.flows.get(b.site),work=b.work;
  if(!b.on)return warning("pause","Apagada");
  if(b.outage>s.clock)return warning("repair","Avería · "+Math.ceil((b.outage-s.clock)/20)+" s");
  if(b.stun>0)return warning("jam","Interferencia");
  if(b.jam)return warning("jam","Cadencia reducida");
  if(flow?.missing==="water")return warning("water","Falta agua");
  if(flow?.missing==="food")return warning("food","Falta alimento");
  const proto=isTower(b.type)&&towers[b.type].reward&&modern(s);
  const required=proto||work>=4;
  if(required&&!node?.powered)return warning("network","Falta energía · instalá un generador conectado");
  if(proto&&node.efficiency<(s.players[b.owner].mod.artifact?1:.5))return warning("network","Red saturada · el prototipo está detenido");
  if(required&&node?.efficiency<.85)return warning("network","Red saturada · "+Math.round(node.efficiency*100)+"%");
  if(flow?.full)return {icon:"clean",text:"Suelo recuperado",color:"#9be6ad"};
  return {icon:info.icon,text:node?.powered?"Conectada · "+Math.round(node.efficiency*100)+"%":work==null?"Autónoma · la red mejora la potencia":"Activa",
    color:node?.powered?"#78e6bc":info.color,connected:!!node?.powered};
}
export const resourceLabels={water:"Agua",food:"Alimento",pure:"Pureza",cash:"Chatarra",network:"Energía",
  life:"Integridad",storage:"Reserva"};
export function crewStyle(p){return clanStyles[crew[p.pilot].faction];}
