import {maps,dice} from "./mapas.js";
// El reloj de simulación gobierna el ambiente en todos los clientes, también al reanudar.
export const cycles=[
  ["Día","#ffdb87",0,0],["Ocaso","#ec7251",.12,-3],
  ["Noche","#111450",.32,-7],["Alba","#b27cc6",.14,-2],
];
export const weather=[
  ["Despejado","Sin variaciones.",-1],
  ["Lluvia","Marea +8 % · velocidad enemiga −4 %.",1],
  ["Ráfagas","Viento +8 % · velocidad enemiga +4 %.",0],
  ["Polen","Savia +8 % · cosecha +1 alimento.",2],
  ["Ceniza","Ácido +8 % · alcance −3 %.",3],
  ["Tormenta","Rayo +8 % · velocidad enemiga −3 %.",4]
];
const skies=[[0,2,4,1],[2,0,5,1],[3,1,0,5],[0,1,2,5],[4,2,0,3],[5,0,4,1],[1,4,2,5],[5,2,3,0]];
// Cada bloque meteorológico empieza en una oleada y dura de tres a seis.
const climateCache=new Map();
export function roundClimate(s,wave=Math.max(1,s.wave+(s.phase==="plan"?1:0))){
  const key=s.seed+":"+s.map,sector=maps[s.map].sector;
  let entry=climateCache.get(key);
  if(!entry){
    entry={random:dice(s.seed^Math.imul(s.map+1,18971)^0x671ace),blocks:[]};
    climateCache.set(key,entry);
    if(climateCache.size>32)climateCache.delete(climateCache.keys().next().value);
  }
  const {blocks,random}=entry;
  while(!blocks.length||blocks.at(-1).end<wave){
    const previous=blocks.at(-1),start=previous?previous.end+1:1,duration=3+Math.floor(random()*4);
    const options=[...new Set(skies[sector])].filter(sky=>sky!==previous?.sky);
    blocks.push({start,end:start+duration-1,duration,sky:options[Math.floor(random()*options.length)],phase:(blocks.length%4)});
  }
  return blocks.find(b=>b.end>=wave);
}
export function climate(s){
  if(s.rules>=7){
    const block=roundClimate(s),phase=s.players?.some(p=>p.tactical===76)&&s.phase==="battle"?2:block.phase;
    const sky=block.sky;
    return {...block,phase,sky,range:cycles[phase][3]-(sky===4?3:0),speed:[1,.96,1.04,1,1,.97][sky]};
  }
  const phase=s.players?.some(p=>p.tactical===76)&&s.phase==="battle"?2:Math.floor(s.clock/500)%4,sector=maps[s.map].sector;
  const sky=s.ops?.event?.id===0&&s.ops.event.active?5:skies[sector][(Math.floor(s.clock/380)+s.seed%4)%4];
  return {phase,sky,range:cycles[phase][3]-(sky===4?3:0),speed:[1,.96,1.04,1,1,.97][sky]};
}
export const labs=["Industria","Armamento","Logística","Proyectos recuperados"];
// Los primeros tres niveles abren una maestría repetible. Presupuesto por expedición.
export const techs=[
  ["Destilación","Cada pozo produce 2 de agua extra.","water"],
  ["Mercado","18 de chatarra extra por oleada.","cash"],
  ["Biocultivo","Filtros +3 de pureza. Huertas +2 alimentos.","food"],
  ["Estriado","Daño de todas tus armas +10 %.","acid"],
  ["Servomotores","Cadencia +14 %.","spark"],
  ["Penetración","Daño +25 % contra escudos y jefes.","flag"],
  ["Telémetro","Alcance +22 m.","wind"],
  ["Infrarrojo","Sin penalización de luz o ceniza. Detecta humo a 230 m.","clean"],
  ["Red de mando","Los poderes recargan un 18 % más rápido.","life"],
  ["Reciclaje","Cada nivel aporta 12 de chatarra por oleada.","cash"],
  ["Sobrecarga","Cada nivel suma 5 % de daño a tus armas.","spark"],
  ["Triangulación","Cada nivel amplía el alcance en 12 m.","wind"],
].map(([name,text,glyph],id)=>({id,name,text,glyph,cost:1,limit:id<9?1:5,
  branch:id<9?Math.floor(id/3):id-9,prev:id<9?(id%3?id-1:null):2+(id-9)*3}));
// Dos doctrinas incompatibles por rama, con sus terminales propias.
techs.push(...[
  ["Economía circular","Refinerías +50 % y cosecha +20 %.","cash",0,1,13],
  ["Ecología extrema","Biofiltros +4 y huertas +25 %.","clean",0,1,12],
  ["Fundición avanzada","Generadores +6 de capacidad. Refinerías duplican su bonificación.","spark",0,12],
  ["Suelo vivo","Las zonas inundadas aportan agua y filtran +2 % por ronda.","water",0,13],
  ["Asalto perforante","+25 % daño a jefes, +15 % a escudos.","flag",1,4,17],
  ["Control del frente","+20 % duración de estados y +20 % daño de sinergias.","wind",1,4,16],
  ["Punto débil","Impactos en la debilidad de fase de un jefe +35 %.","acid",1,16],
  ["Resonancia de área","Las combinaciones espaciales recargan 25 % más rápido.","spark",1,17],
  ["Red distribuida","+30 % capacidad y conexiones +25 % largas.","spark",2,7,21],
  ["Ingeniería hidráulica","Obras −25 % coste, inundaciones frenan más.","water",2,7,20],
  ["Nodos autónomos","Ignora la pérdida de energía por tormentas y reduce 65 % las averías.","life",2,20],
  ["Cartografía táctica","Revela contraataques y reduce duración de sabotajes.","flag",2,21],
  ["Arsenal recuperado","Prototipos +18 % daño.","spark",3,16],
  ["Presión regenerativa","Bombas producen +3 de agua por ronda.","water",3,20],
  ["Genética antigua","Reparación de objetivos y filtración +3 por ciclo.","clean",3,13],
  ["Mecánica de emergencia","Recarga de combinaciones y apoyo −20 %.","cash",3,19],
  ["Prisma planetario","+20 % eficacia de red y +25 % daño a puntos débiles.","flag",3,23],
].map(([name,text,glyph,branch,prev,exclusive],i)=>({id:12+i,name,text,glyph,branch,prev,exclusive,cost:1,limit:1,reward:i>=12})));
export const learned=(p,id)=>p.tech.reduce((n,k)=>n+(id===k?1:0),0);
export const canStudy=(p,t)=>!!t&&learned(p,t.id)<t.limit&&(t.prev==null||p.tech.includes(t.prev))&&p.points>=t.cost&&(t.exclusive==null||!p.tech.includes(t.exclusive))&&(!t.reward||p.loadout?.tech.includes(t.id));
export const policies=[
  ["Equilibrio","Producción y pago normales.",0],
  ["Abastecer","−24 de chatarra por oleada a cambio de 4 de agua y 3 alimentos.",-24],
  ["Arsenal","+26 de chatarra si entregás 3 de agua y 3 alimentos tras filtrar.",26],
];
export const income=(p,wave,trade,long=false)=>Math.floor((66+3*wave+12*learned(p,9)+(p.tech.includes(1)?18:0)+(trade?policies[p.policy][2]:0))*(p.mod.arsenal?1.45:1)*(long?1+Math.max(0,wave-15)*.005:1)*(p.tactical===75?.85:1));
