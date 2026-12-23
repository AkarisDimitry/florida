// Cada región tiene un fenómeno propio y una contramedida de construcción.
// La baliza y los choques usan coordenadas reales del mapa; el clima es común
// a todos los jugadores y queda en la bitácora reproducible.
import {at,dist,mapFor,maps,dice} from "./mapas.js";
import {towers} from "./catalogo.js";
import {networkFor} from "./logistica.js";
import {modern} from "./identidad.js";

export const biomes=[
  {name:"Dunas sedientas",icon:"water",color:"#eeb36c",event:"Frente de arena",prepare:"Reserva 12 agua y un pozo en un acuífero.",result:"El oasis abastece 6 agua y protege el alcance.",danger:"Evapora 5 agua y acorta alcance cerca del frente.",variants:["Cañón de arena","Oasis dispersos","Mar de dunas"],height:"Terrazas de arenisca",cloud:.32,hulls:[3,8,15,23]},
  {name:"Corrientes aéreas",icon:"air",color:"#8de9ff",event:"Ráfaga ascendente",prepare:"Construí dos armas antiaéreas o dos defensas en altura 2+.",result:"Balizas estabilizadas. El frente ralentiza aeronaves.",danger:"Las aeronaves cobran impulso y llegan refuerzos.",variants:["Islas flotantes","Borde de nube","Puentes ventosos"],height:"Acantilados flotantes",cloud:1.1,hulls:[2,19,25,17]},
  {name:"Pantano vivo",icon:"acid",color:"#bce86f",event:"Oleada corrosiva",prepare:"Pureza 35 % o un biofiltro activo con 2 agua y 2 alimento.",result:"La lluvia filtrada aporta 5 pureza.",danger:"La lluvia daña la colonia y corroe los equipos cercanos.",variants:["Marismas abiertas","Canales venenosos","Islas de humus"],height:"Llanura de marisma",cloud:.85,hulls:[12,14,18,22]},
  {name:"Hielo quebradizo",icon:"cold",color:"#b6edff",event:"Ventisca glacial",prepare:"Disponé de un generador activo y una torre de marea.",result:"Las estaciones de calor abren una zona congelante.",danger:"La placa de hielo acelera terrestres y la ventisca reduce alcance.",variants:["Lago helado","Ladera glaciar","Grietas profundas"],height:"Estratos de hielo",cloud:.9,hulls:[9,1,6,26]},
  {name:"Caldera inestable",icon:"blast",color:"#ff905d",event:"Erupción",prepare:"Mantené 8 agua y una bomba, pozo o filtro a 430 m de la fumarola.",result:"El vapor controlado frena la columna y devuelve 3 pureza.",danger:"La erupción consume 6 agua e inutiliza equipos cercanos.",variants:["Lava y chimeneas","Anfiteatro volcánico","Río de escoria"],height:"Crestas de obsidiana",cloud:.65,hulls:[13,15,24,22]},
  {name:"Red urbana caída",icon:"network",color:"#c2b6ff",event:"Apagón de distrito",prepare:"Conectá un almacén a una red con al menos 4 energía sobrante.",result:"Red de respaldo. Cae el escudo de las máquinas en la zona.",danger:"Sobrecarga de escudos y capacidad de la red reducida.",variants:["Cinturón ferroviario","Barrio de rascacielos","Terminal radial"],height:"Plataformas ferroviarias",cloud:.5,hulls:[1,17,24,28]},
  {name:"Mareas de brea",icon:"water",color:"#f1cd77",event:"Marea negra",prepare:"Una obra hidráulica o dos bombas/pozos activos.",result:"El aceite queda contenido. +25 chatarra y 4 agua.",danger:"Las fugas cuestan chatarra; la marea frena el suministro.",variants:["Bahía abierta","Delta industrial","Oleoductos"],height:"Estuario plano",cloud:.7,hulls:[9,12,19,23]},
  {name:"Cristales resonantes",icon:"spark",color:"#d8baff",event:"Resonancia de fase",prepare:"Dos armas de distintos elementos en una red alimentada.",result:"La resonancia inversa rompe escudos y amplifica tus armas.",danger:"El pulso regenera escudos y fortalece enemigos cercanos.",variants:["Garganta de cristal","Anillo de vetas","Catedral de cuarzo"],height:"Pilares de cristal",cloud:.62,hulls:[7,17,26,29]}
];
export const biomeOf=s=>{
  const spec=biomes[maps[s.map].sector];
  return s.rules>=7&&maps[s.map].sector===3?{...spec,prepare:"Generador activo y una torre de marea o un pozo."}:spec;
};
export const mapVariant=map=>biomes[map.sector].variants[(map.local+map.layout)%3];
export function biomeForecast(s,wave=s.wave+1){
  const map=mapFor(s),spec=biomes[map.sector],random=dice(s.seed^Math.imul(wave,38471)^Math.imul(s.map+1,597317));
  const lane=(wave+map.local+Math.floor(random()*map.lanes.length))%map.lanes.length;
  const fraction=.22+.47*random(),route=map.lanes[lane],p=at(route,route.length*fraction);
  return {id:map.sector,lane,x:p.x,y:p.y,z:p.z,r:260+(map.local%3)*45,
    start:Math.round((19+random()*23)*20),end:0,duration:Math.round((17+(map.local%4)*3)*20),
    active:false,resolved:false,mitigated:false,announced:false,variant:mapVariant(map),icon:spec.icon};
}
const active=b=>b.on;
export function biomePrepared(s,event=s.ops?.biome||biomeForecast(s)){
  const b=s.buildings.filter(x=>active(x)&&!(x.outage>s.clock)),g=networkFor(s);
  const guns=b.filter(x=>x.work==null);
  if(s.players.some(p=>p.mod.stormshield)&&[1,5,7].includes(event.id))return true;
  switch(event.id){
    case 0:return s.water>=12&&b.some(x=>x.work===0&&x.soil==="water");
    case 1:return guns.filter(x=>x.altitude>=2||x.target===6).length>=2;
    case 2:return s.clean>=35||s.water>=2&&s.food>=2&&b.some(x=>x.work===2);
    case 3:return b.some(x=>x.work===3)&&(guns.some(x=>towers[x.type].el===1)||s.rules>=7&&b.some(x=>x.work===0));
    case 4:return s.water>=8&&b.some(x=>[0,2,7].includes(x.work)&&dist(x,event)<=430);
    case 5:return b.some(x=>x.work===4&&g.nodes.get(x.site)?.powered&&g.nodes.get(x.site).capacity-g.nodes.get(x.site).demand>=4);
    case 6:return s.ops.terrain.some(t=>t.type>=2)||b.filter(x=>x.work===0||x.work===7).length>=2;
    case 7:return g.links.some(q=>q.online);
  }
  return false;
}
export function startBiome(s){
  if(!modern(s))return;
  const event=biomeForecast(s,s.wave);
  // Cartas extremas cambian la duración real de la próxima amenaza.
  if(s.players.some(p=>p.mod.stormfleet))event.duration+=100;
  s.ops.biome=event;
  s.ops.biomeHistory??=[];
  s.ops.biomeWins??=0;
}
export function biomeStep(s,{tell,fx,invalidate}){
  if(!modern(s))return;
  const e=s.ops.biome;if(!e||e.resolved)return;
  const spec=biomes[e.id];
  if(!e.announced&&s.timer>=e.start-140){
    e.announced=true;tell(s,2,spec.event+" · "+spec.prepare);
  }
  if(!e.active&&s.timer>=e.start){
    e.active=true;e.end=e.start+e.duration;e.mitigated=biomePrepared(s,e);
    if(s.players.some(p=>p.mod.stormshield)&&[1,5,7].includes(e.id))e.mitigated=true;
    if(e.mitigated){
      s.ops.biomeWins++;
      for(const p of s.players)p.cash+=20+(p.mod.tide?10:0);
      if(e.id===0)s.water+=6;
      if(e.id===2||e.id===4)s.clean=Math.min(100,s.clean+(e.id===2?5:3));
      if(e.id===6){s.water+=4;for(const p of s.players)p.cash+=5;}
    }else{
      if(e.id===0||e.id===4)s.water=Math.max(0,s.water-(e.id===0?5:6));
      if(e.id===2)s.life=Math.max(0,s.life-3);
      if([2,4].includes(e.id))for(const b of s.buildings){
        if(dist(e,b)<e.r&&b.on&&!s.players[b.owner].tech.includes(22))b.outage=Math.max(b.outage||0,s.clock+(e.id===4?130:70));
      }
      if(e.id===1){
        s.queue.push({model:19*8+Math.min(7,s.wave-1),lane:e.lane,due:s.timer+1,boss:null});
        s.queue.sort((a,b)=>a.due-b.due);
      }
    }
    s.ops.biomeHistory.push({wave:s.wave,id:e.id,mitigated:e.mitigated,t:s.clock});
    invalidate(s);
    fx(s,{type:"incident",art:[4,1,7,6,8,3,5,14][e.id],x:e.x,y:e.y,r:e.r});
    tell(s,e.mitigated?3:2,spec.event+" · "+(e.mitigated?spec.result:spec.danger));
  }
  if(e.active&&s.timer>=e.end){e.active=false;e.resolved=true;invalidate(s);}
}
export const biomeActive=(s,id)=>modern(s)&&s.ops?.biome?.id===id&&s.ops.biome.active;
export function inBiome(s,p){
  const e=s.ops?.biome;
  return modern(s)&&e?.active&&dist(e,p)<=e.r?e:null;
}
export function biomeMotion(s,e,ground){
  const event=inBiome(s,e);
  if(!event)return 1;
  const good=event.mitigated;
  if(event.id===1&&!ground)return good?.68:1.46;
  if(event.id===3&&ground)return good?.62:1.33;
  if(event.id===4||event.id===6)return ground?(good?.64:.80):1;
  if(event.id===0)return good?.85:1.1;
  return 1;
}
export function biomeRange(s,t){
  const e=inBiome(s,t);
  if(!e)return 0;
  if(e.id===0||e.id===3)return e.mitigated?8:-18;
  if(e.id===7)return e.mitigated?10:-7;
  return 0;
}
