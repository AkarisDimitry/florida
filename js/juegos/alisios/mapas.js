import {createGeology,atSoil,groupAt,cellIndex,CELL} from "./geologia.js";
import {newLayouts,planetLocation} from "./rutas-planeta.js";
export {groupAt,CELL};
export const W=3000,H=1800;
export const sectors=[
  {name:"Mar de Cobre",theme:"Desierto",rule:"Pozos sobre acuíferos producen 3 de agua extra.",hue:["#e5a46e","#c87849","#844230","#633230","#70cabb","#bce4cf"],objective:"Reabrí las cisternas del cañón."},
  {name:"Agujas de Nimbo",theme:"Archipiélago aéreo",rule:"Vientos cruzados. Aviación y bombarderos vuelan un 20 % más rápido.",hue:["#ded19d","#aaa97a","#686657","#42596a","#6abac8","#feeed7"],objective:"Salvá los jardines de las islas altas."},
  {name:"Salinas de Jade",theme:"Pantano ácido",rule:"El suelo corrosivo daña el núcleo en 3 por oleada mientras la pureza sea inferior al 60 %.",hue:["#a8b978","#609275","#346057","#29434b","#398f8c","#b3dba6"],objective:"Filtrá la lluvia venenosa de los pozos."},
  {name:"Corona Boreal",theme:"Glaciar",rule:"Las huertas consumen hasta una gota menos por cosecha, salvo en terreno fértil.",hue:["#d4edf0","#91bdcd","#6383a1","#364563","#6093b7","#e1d6f2"],objective:"Devolvé la primavera a las terrazas."},
  {name:"Hornos del Sur",theme:"Caldera",rule:"El calor evapora 3 de agua al comienzo de cada cosecha.",hue:["#bb705b","#8a4e55","#593647","#302537","#db7059","#ffa966"],objective:"Enfriá la escoria y sembrá el cráter."},
  {name:"Puerto de las Estrellas",theme:"Ciudad en ruinas",rule:"Las máquinas entran con un 10 % de escudo extra.",hue:["#9993ac","#666883","#403959","#27223e","#514881","#ffb689"],objective:"Transformá la capital del diésel en un bosque."},
  {name:"Costas de Brea",theme:"Estuario de petróleo",rule:"Las bombas de extracción rinden +2 de agua sobre acuíferos. En las fugas se pierde chatarra.",hue:["#a99c73","#65604e","#383a38","#25292d","#667d73","#c6ae6c"],objective:"Drená el vertido, contené la flota y devolvé el mar al delta."},
  {name:"Fallas de Ópalo",theme:"Cordillera cristalina",rule:"Las vetas conductoras aumentan un 15 % el daño del Rayo. Las resonancias restauran escudos si no se interrumpen.",hue:["#b7a3d9","#7d759d","#4c435c","#2f3046","#80b5cf","#cbc4e9"],objective:"Desactivá los resonadores y sembrá las quebradas de cristal."},
];

// Las rutas están en unidades de 30 m sobre una carta de 100 × 60.
// Un sufijo de ^1 a ^4 abre una rampa hasta el viaducto correspondiente.
// Un cruce es una superposición, nunca un cambio de vía entre caminos.
const layouts=[
 ["El primer manantial",
 "2,16 40,16 40,43 17,43 17,28^1 17,8^1 58,8 58,34 78,34 78,50 96,50"],
 ["Paso del chacal",
 "2,49 22,49 22,12 50,12 50,41 37,41^1 8,41^1 8,25 67,25 67,50 87,50 87,12 96,12"],
 ["Los dos puentes",
 "2,14 51,14 51,43 20,43 20,30^1 20,6^1 70,6 70,30 96,30",
 "2,53 35,53 35,22 66,22 66,37^1 66,51^1 82,51 82,30 96,30"],
 ["Aduana del viento",
 "2,33 32,33 32,9 12,9 12,22^1 12,49^1 43,49 59,23 76,23 76,48 91,48^2 91,15^2 96,15"],
 ["Nido de águilas",
 "14,2 14,31 47,31 47,9 29,9^1 29,47^1 55,47 55,18 88,18 88,39 66,39^2 66,8^2 96,8"],
 ["Los velámenes",
 "2,16 42,16 42,50 10,50 10,30^1 10,6^1 60,6 60,30 96,30",
 "42,58 42,39 76,39 76,14 53,14^2 53,50^2 87,50 87,30 96,30"],
 ["Fumigadores",
 "2,46 29,46 47,19 22,7 13,28^1 36,54^1 63,54 63,15 86,15 86,38 52,38^2 52,7^2 96,7"],
 ["La fábrica sumergida",
 "2,8 27,8 27,47 72,47 72,22 51,22^1 51,54^1 10,54 10,32 41,32^2 41,9^2 87,9 87,35 96,35"],
 ["Ciénaga negra",
 "2,18 34,18 56,46 22,46 22,29^1 22,7^1 63,7 63,30 96,30",
 "2,55 39,55 39,25 76,25 76,47 60,47^2 60,16^2 87,16 87,30 96,30"],
 ["El espolón",
 "2,34 37,34 37,11 16,11 16,23^1 16,49^1 54,49 54,19 86,19 86,42 70,42^2 70,6^2 96,6"],
 ["Témpanos",
 "2,49 27,49 44,26 25,7 7,25 26,42^1 55,12^1 80,12 91,35 69,51 54,30^2 54,6^2 96,6"],
 ["La última nevada",
 "2,11 44,11 44,35 16,35 16,21^1 16,5^1 57,5 57,30 96,30",
 "2,48 32,48 32,24 72,24 72,44 53,44^2 53,14^2 86,14 86,30 96,30"],
 ["Cámara de magma",
 "2,51 50,51 50,9 18,9 18,26^1 18,56^1 68,56 68,26 38,26^2 38,16^2 86,16 86,44 96,44"],
 ["Escoria roja",
 "2,28 34,28 51,8 20,8 20,18^1 20,51^1 71,51 87,29 71,12 53,31^2 71,54^2 93,54 93,9 96,9"],
 ["Boca del gigante",
 "2,17 36,17 36,49 10,49 10,33^1 10,7^1 74,7 74,30 96,30",
 "2,55 52,55 52,25 79,25 79,43 65,43^2 65,14^2 88,14 88,30 96,30"],
 ["Viejo aeródromo",
 "2,30 34,30 34,7 10,7 10,17^1 10,50^1 48,50 48,17 81,17 81,41 64,41^2 64,6^2 93,6 93,54 96,54"],
 ["La torre caída",
 "2,12 48,12 48,38 16,38 16,23^1 16,5^1 71,5 71,30 96,30",
 "2,51 58,51 58,19 83,19 83,43 31,43^2 31,26^2 65,26 65,30 96,30"],
 ["El último invernadero",
 "2,10 39,10 39,39 16,39 16,23^1 16,5^1 58,5 58,30 96,30",
 "2,52 49,52 49,19 75,19 75,43 30,43^2 30,29^2 30,16 64,16 64,30 96,30",
 "2,28 12,28 12,47 44,47^1 44,24^1 84,24 84,53 67,53^2 67,9^2 90,9 90,30 96,30"],
 ["La corona del oasis",
 "2,7 78,7 91,25 76,50 29,50 16,31 30,17 69,17 74,32 50,30",
 "98,55 10,55 10,38^1 35,12^1 64,12 83,28^2 70,43^2 38,43 29,30 50,30"],
 ["Ojo del ciclón",
 "2,32 14,12 45,4 79,10 90,29 78,45 45,54 26,42^1 23,18^1 55,13 73,25 63,40 40,40 50,30",
 "93,2 96,44 69,56 31,50 9,34^2 18,9^2 60,8 80,18 74,37 50,30"],
 ["Trébol tóxico",
 "2,30 32,30 14,14 23,4 43,9 43,48^1 24,54 13,43 33,21^2 50,30",
 "98,30 68,30 86,46 77,56 57,51 57,12^1 76,6 87,17 67,39^2 50,30",
 "52,2 7,6 7,53 92,53^2 92,8^2 50,30"],
 ["La estrella polar",
 "3,5 49,49 86,11 31,11^1 31,52^1 69,52 69,30 50,30",
 "97,55 51,10 13,49 80,49^2 80,5^2 42,5 42,30 50,30",
 "55,58 9,55 9,5 92,5^1 92,39^1 56,39 50,30"],
 ["Las cuatro calderas",
 "2,5 58,5 58,44 24,44 24,13^1 46,13^1 46,25 50,30",
 "98,55 42,55 42,16 76,16 76,47^1 54,47^1 54,35 50,30",
 "97,4 94,50 64,50 64,10^2 14,10^2 14,30 50,30",
 "3,56 6,11 37,11 37,51^2 86,51^2 86,30 50,30"],
 ["Terminal radial",
 "2,15 15,15 15,51 74,51 91,34 91,10 39,10^1 39,30^1 50,30",
 "98,45 85,45 85,8 26,8 9,26 9,50 61,50^2 61,30^2 50,30",
 "52,2 52,20 30,20 30,43^1 71,43^1 71,15 47,15^2 47,30 50,30"],
 ["La torre de arena","2,55 94,55 90,42^1 10,42^1 14,29^2 86,29^2 82,17^3 18,17^3 26,6^4 50,6^4"],
 ["Faro de las nubes","50,58 10,50 8,15 47,5^1 91,15^1 90,45^1 49,51^2 20,43^2 19,19^2 49,11^2 80,19^3 79,40^3 47,43^3 31,35^3 34,23^4 60,23^4 50,30^4"],
 ["La doble hélice",
 "8,58 87,46 17,35^1 79,23^2 24,12^3 50,5^4",
 "92,58 13,46^1 83,35^2 21,23^3 76,12^4 50,5^4"],
 ["El ascensor de hielo","4,57 4,6 26,6 26,54^1 42,54^1 42,7^2 58,7^2 58,54^2 75,54^3 75,7^3 94,7^4 94,30^4"],
 ["Chimenea espiral","2,46 16,55 86,55 95,32 84,5^1 18,5^1 11,31^1 25,47^2 74,47^2 83,31^2 70,13^2 32,13^3 22,30^3 37,39^3 66,39^4 69,25^4 50,25^4"],
 ["La ciudad suspendida",
 "2,56 21,56 21,29 6,29 6,11^1 37,11^1 37,49^2 77,49^2 77,17^3 29,17^3 29,35^3 51,35^4 51,7^4",
 "98,56 83,56 83,32^1 94,32^1 94,6 65,6 65,43^1 16,43^1 16,23^2 57,23^2 57,7^4 51,7^4"],
];

export const regions=[
  {name:"Cisternas",special:"water",effect:"El riego en los oasis frena un 15 % a los terrestres."},
  {name:"Corrientes",special:"wind",effect:"Las rampas impulsan un 24 % a los convoyes. Las cumbres dan alcance."},
  {name:"Marismas",special:"rich",effect:"Las charcas corroen a las unidades sin sellado. Pierden resistencia durante 2 s."},
  {name:"Ventisqueros",special:"water",effect:"Las placas heladas aceleran un 22 % al enemigo seco. Mojalo para frenarlo."},
  {name:"Fumarolas",special:"kiln",effect:"El vapor oculta a los enemigos a más de 220 m. Las torres elevadas lo atraviesan."},
  {name:"Subestaciones",special:"relay",effect:"Los arcos recargan escudos un 6 % al pasar. Los ataques de rayo lo impiden."},
  {name:"Oleoductos",special:"kiln",effect:"Los terrestres avanzan un 25 % más lento en la brea. El daño de ácido allí aumenta un 20 %."},
  {name:"Resonadores",special:"relay",effect:"Las vetas amplifican el rayo, los resonadores recargan escudos cada 4 s salvo si reciben Marea o Rayo."},
];
export const soilTypes={
  plain:{name:"Llanura",color:"#d9bf94",text:"Terreno estable."},
  water:{name:"Acuífero",color:"#5fd6ff",up:1,down:3,text:"Pozo +2 de agua, +3 en el desierto."},
  rich:{name:"Humus",color:"#bddf61",up:2,down:4,text:"Huerta +3 de alimento."},
  wind:{name:"Cumbre",color:"#61f4d6",up:0,down:2,text:"+40 m de alcance y visión sobre el vapor."},
  kiln:{name:"Caldera",color:"#ff9746",up:3,down:1,text:"Veta de azufre."},
  relay:{name:"Conductor",color:"#e5a3ff",up:4,down:0,text:"Mineral conductor."},
};
export const terrainPower=(p,el)=>{
  const t=soilTypes[p.soil];return t.up===el?20:t.down===el?-12:0;
};
export const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
export function dice(seed){
  let n=seed>>>0;
  return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
}
function route(str,width=W,height=H){
  const list=str.split(" ").map(pair=>{
    const [xy,level=0]=pair.split("^"),[x,y]=xy.split(",").map(Number);
    return {x:x*width/100,y:y*height/60,z:+level};
  });
  const path=[];
  function push(x,y,z){
    const last=path.at(-1),len=last?last.len+dist(last,{x,y}):0;
    if(last&&len<=last.len)return;
    path.push({x,y,z,len});
  }
  push(list[0].x,list[0].y,0);
  for(let j=1;j<list.length-1;j++){
    const [a,c,b]=list.slice(j-1,j+2);
    const p=Math.min(.38,111/dist(c,a)),q=Math.min(.38,111/dist(c,b));
    for(let i=0;i<=9;i++){
      const k=i/9;
      const f=key=>c[key]+p*(1-k)**2*(a[key]-c[key])+q*k*k*(b[key]-c[key]);
      push(f("x"),f("y"),f("z"));
    }
  }
  const last=list.at(-1);
  push(last.x,last.y,last.z);
  const length=path.at(-1).len;
  return {path,length};
}
export function at(lane,len){
  const path=lane.path;
  let left=0,right=path.length-1;
  while(right-left>1){
    const mid=(left+right)>>1;
    if(path[mid].len>len)right=mid;else left=mid;
  }
  const a=path[left],b=path[right],f=Math.max(0,Math.min(1,(len-a.len)/(b.len-a.len)));
  return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f,dir:Math.round(Math.atan2(b.y-a.y,b.x-a.x)*8/Math.PI+16)%16};
}
export function roadDistance(map,p){
  let nearest=Infinity;
  for(const {path} of map.lanes)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],x=b.x-a.x,y=b.y-a.y;
    const t=Math.min(1,Math.max(0,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y)));
    nearest=Math.min(nearest,(a.x+t*x-p.x)**2+(a.y+t*y-p.y)**2);
  }
  return Math.sqrt(nearest);
}
// Coordenadas en metros. Los 30 expedientes originales conservan la codificación
// de 4096 columnas, las nuevas cartas anchas usan 8192 para no truncar un sitio.
export const pointId=(x,y,map)=>Math.round(y)*(map?.stride||4096)+Math.round(x);
export const spacing=67,joinRadius=168;
export const terrainAt=atSoil;
export function siteAt(map,id){
  if(!Number.isSafeInteger(id)||id<0)return;
  const x=id%map.stride,y=Math.floor(id/map.stride);
  if(x<33||y<37||x>map.width-33||y>map.height-33||dist(map.end,{x,y})<110)return;
  const gap=roadDistance(map,{x,y});
  return {x,y,id,gap,soil:terrainAt(map,{x,y}),gantry:gap<47,altitude:altitudeAt(map,{x,y})};
}
export function location(map,p){
  return p.x>=0&&p.y>=0&&p.x<=map.width&&p.y<=map.height?siteAt(map,pointId(p.x,p.y,map)):undefined;
}
// Devuelve tramos enteros de vía elevados. El mismo trazado sirve para la física, la sombra y la cubierta.
function elevated(lane,index){
  const bridges=[];
  for(let floor=1;floor<=4;floor++){
    let path=[];
    for(let len=0;len<=lane.length;len+=12){
      const p=at(lane,len);
      if(p.z>=floor-.44&&p.z<floor+.56)path.push({...p,len});
      else if(path.length){
        if(path.length>1)bridges.push({path,floor,lane:index});
        path=[];
      }
    }
    if(path.length>1)bridges.push({path,floor,lane:index});
  }
  return bridges;
}
const counters=sectors.map(()=>0);
const original=layouts.map(([name,...paths],id)=>{
  const sector=id<18?Math.floor(id/3):id%6;
  return {name,paths,sector,style:id<18?"Travesía":id<24?"Cerco central":"Ascenso",
    local:counters[sector]++,width:W,height:H,tier:sector,layout:id};
});
const entries=[...original,...newLayouts(counters,dice)];
export const maps=entries.map(({name,paths,sector,style,width,height,local,tier,layout},id)=>{
  const lanes=paths.map(str=>route(str,width,height)),end=lanes[0].path.at(-1);
  const size=width/W,large=id>=30,area=width*height/(W*H);
  const waves=large?10+Math.min(5,tier)+local%3:((id<18?10+2*(id%3):id<24?12:14)+sector);
  const map={id,name,style,lanes,sector,end,width,height,stride:width>4096?8192:4096,local,tier,layout,large,
    waves,goal:Math.min(100,75+tier*5),travelScale:large?Math.min(1.65,Math.sqrt(size)):1,
    budget:large?Math.round((size-1)*145):0,area,planet:planetLocation(sector,local,dice)};
  let geology;
  Object.defineProperties(map,{
    geology:{get:()=>geology??(geology=createGeology(map,roadDistance))},
    fields:{get:()=>map.geology.fields},
  });
  map.bridges=lanes.flatMap(elevated).sort((a,b)=>a.floor-b.floor);
  for(const [i,lane] of lanes.entries()){
    const gates=large?4:3;
    lane.zones=Array.from({length:gates},(_,j)=>{
      const fraction=large?.13+j*.215:[.17,.46,.77][j],pos=lane.length*(fraction+.013*((i+id+j)%3));
      return {...at(lane,pos),pos,r:(148+(map.sector===4?42:0))*Math.min(1.35,Math.sqrt(size))};
    });
  }
  return map;
});
export const mapsInSector=sector=>maps.filter(m=>m.sector===sector);

// Las cartas de la revisión 5 siguen teniendo la misma métrica y coordenadas.
// Las expediciones nuevas extienden físicamente el recorrido y sus depósitos.
const expanded=new Map();
export const reliefStrength=map=>[.94,1.55,.36,1.15,1.52,.64,.27,1.62][map.sector]*
  (map.style==="Ascenso"?1.15:1);
export function altitudeAt(map,p){
  const grid=map.geology, elevation=grid.elevation[cellIndex(grid,p.x,p.y)];
  return Math.max(0,Math.min(4,Math.round((elevation-.22)*6*reliefStrength(map))));
}
export function mapFor(s){
  const original=maps[s.map];
  if(!original||s.rules===5||s.rev===5&&s.rules==null)return original;
  const endless=s.rules>=7&&(s.endless||s.ops?.minutes===360||s.minutes===360),key=endless?"endless:"+s.map:s.map;
  if(expanded.has(key))return expanded.get(key);
  const factor=[1.18,1.24,1.15,1.22,1.23,1.17,1.19,1.26][original.sector]*
    (1+.018*(original.local%3));
  const width=Math.min(7900,Math.round(original.width*factor)),height=Math.round(width*original.height/original.width);
  const scale=width/original.width;
  const point=p=>({...p,x:p.x*scale,y:p.y*scale,...(p.len!=null?{len:p.len*scale}:{}),
    ...(p.pos!=null?{pos:p.pos*scale,r:p.r*scale}:{})});
  const lanes=endless?["2,9 25,9 25,21 39,21 39,30 50,30","98,51 76,51 76,39 61,39 61,30 50,30","20,58 20,46 42,46 42,36 50,36 50,30","81,2 81,16 58,16 58,24 50,24 50,30"].map(str=>{const l=route(str,width,height);l.zones=[.2,.48,.75].map(f=>({...at(l,l.length*f),pos:l.length*f,r:150}));return l;}):original.lanes.map(l=>({path:l.path.map(point),length:l.length*scale,zones:l.zones.map(point)}));
  const map={...original,width,height,stride:width>4096?8192:4096,lanes,end:lanes[0].path.at(-1),
    scale,area:width*height/(W*H),budget:original.budget+Math.round((scale-1)*160),
    bridges:lanes.flatMap(elevated).sort((a,b)=>a.floor-b.floor)};
  let geology;
  Object.defineProperties(map,{geology:{get:()=>geology??(geology=createGeology(map,roadDistance))},
    fields:{get:()=>map.geology.fields}});
  expanded.set(key,map);if(expanded.size>16)expanded.delete(expanded.keys().next().value);return map;
}
