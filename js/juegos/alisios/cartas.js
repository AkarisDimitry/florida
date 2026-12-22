import {crew,factions} from "./catalogo.js";
import {dice,mapFor} from "./mapas.js";
import {modern} from "./identidad.js";
// Una carta va ligada al piloto, otra a la facción y otra a la expedición.
export const cards=[
  ["Punta hueca","+17 % de daño directo.","damage",17],
  ["Lente de ámbar","+28 m de alcance.","range",28],
  ["Escape doble","+16 % de cadencia.","rate",16],
  ["Depósito perdido","+115 de chatarra ahora.","loot",115],
  ["Cúpula nueva","Repara 30 y añade 8 % de pureza.","dome",30],
  ["Pigmento persistente","La floración de la paleta dura 1 s más.","spin",20],
  ["Caza de altura","+55 % de daño contra aeronaves.","air",55],
  ["Rebufo","El viento empuja 6 m más.","push",6],
  ["Reservorio","+15 de agua y +20 % al tope de presión.","tank",20],
  ["Red fluvial","+3 de agua por pozo y cosecha.","well",3],
  ["Ancla polar","La humedad frena 10 puntos más.","cold",10],
  ["Flor de cobre","Cada huerta cercana suma otro 20 % de daño.","garden",20],
  ["Trigo azul","+1 alimento por gota de riego.","grain",1],
  ["Ortiga roja","+16 puntos al veneno por segundo.","toxin",16],
  ["Fundente","Corrosión amplifica 14 puntos más el daño.","acid",14],
  ["Yunque ligero","−12 % al coste de subir de nivel.","discount",12],
  ["Imán industrial","+6 de chatarra cada tercera baja.","salvage",6],
  ["Descarga gemela","El arco eléctrico suma 32 puntos de daño porcentual.","arc",32],
  ["Halo violeta","+55 m de radio al circuito.","wire",55],
  ["Batería en serie","+8 puntos de cadencia por enlace.","link",8],
  ["Mezcla maestra","Llená la paleta con dos reacciones en vez de tres.","flywheel",4,1],
  ["Pincelada carmesí","Pincelada causa un 80 % más de daño.","strafe",80],
  ["Guardacostas","Los enemigos mojados reciben +30 % de daño directo tuyo.","wet",30],
  ["Rescate naval","Rescate recupera también 14 de agua.","rescue",14],
  ["Simiente antigua","Tus biofiltros limpian 5 puntos extra.","clean",5],
  ["Panal","Cada 5 bajas tuyas generan 2 alimentos.","honey",2],
  ["Pistón de oro","+40 % de daño directo contra jefes.","boss",40],
  ["Salario doble","Forja exprés entrega 65 de chatarra extra.","forge",65],
  ["Arco voltaico","El arco alcanza 65 m más.","jump",65],
  ["Eclipse","Distorsión también causa 170 de daño eléctrico global.","eclipse",170],
  ["Danza aérea","+35 % de daño a blancos que aún no llegaron a mitad de camino.","early",35],
  ["Viento de cola","Rebufo dura 4 s más.","gust",80],
  ["Marejada","Tifón también empuja 70 m a la columna.","surge",70],
  ["Flota blanca","+55 % de daño a escudos activos.","shields",55],
  ["Bosque vivo","+65 m al radio de micelio.","roots",65],
  ["Guardián verde","Zarzal causa 145 de daño de savia adicional.","thorn",145],
  ["Aleación","Cada baja tuya reduce 0,5 s la espera de los tres poderes.","recycle",10],
  ["Inyección","Caldera corroe 6 s a toda la columna.","ignite",120],
  ["Astrónomo","Los poderes de tu comandante recargan un 20 % más rápido.","chrono",20],
  ["Última hora","+60 % de daño en el último cuarto de ruta.","late",60],
  ["Plan de abastecimiento","+2 agua por pozo.","well",2],["Coordinación","+18 % cadencia.","rate",18],
  ["Corriente ártica","+12 puntos de lentitud por humedad.","cold",12],["Reserva de emergencia","+115 chatarra.","loot",115],
  ["Vivero orbital","+5 pureza de filtros.","clean",5],["Protocolo médico","Repara 30 y limpia 8 %.","dome",30],
  ["Forja de campaña","+12 chatarra cada tercera baja.","salvage",12],["Blindaje perforado","+40 % daño a jefes.","boss",40],
  ["Vista larga","+35 m alcance.","range",35],["Foco prismático","+32 puntos de arco eléctrico.","arc",32],
].map(([name,text,key,value,limit=3],id)=>({id,name,text,key,value,limit,
  source:id<5?"Expedición":id<20?factions[Math.floor((id-5)/3)].name:crew[(id-20)>>1].name}));
// Pactos de expedición. Cada uno modifica al menos dos sistemas y permanece
// durante toda la partida. Los IDs anteriores se conservan.
const contracts=[
  ["Lienzo de cinco colores","Reacciones +65 % de impacto. Armas sin mezcla de marcas −12 % daño.","prism","combo","Tejé combinaciones", "Monocolor −12 %"],
  ["Pacto de la sed","+50 chatarra por oleada y +35 % daño con menos de 18 agua. Cada cosecha pierde 4 agua.","drought","water","+50 chatarra","−4 agua por oleada"],
  ["Invierno perpetuo","La humedad congela brevemente. Las huertas rinden 25 % menos.","icepact","cold","Congelación con Marea","Huertas −25 %"],
  ["Convoy de tormenta","Reemplaza tres grupos por aeronaves en futuras oleadas. Al abatir una aeronave ganás 3 chatarra extra.","stormfleet","air","Botín aéreo +3","Más aviación enemiga"],
  ["Central crítica","Redes alimentadas +45 % daño, +35 % capacidad. Armas autónomas −25 % daño.","blackout","network","+45 % en red","−25 % sin red"],
  ["Economía de guerra","Ingreso base por ronda +45 %. Consume 3 alimentos al cobrar.","arsenal","cash","+45 % ingreso","−3 alimento por ronda"],
  ["Caza de titanes","+70 % daño a jefes. +1 jefe en oleadas múltiplos de 6, daño normal −12 %.","titans","crown","+70 % a jefes","Jefes adicionales"],
  ["Fortalezas de las nubes","Altura 2+ da +40 % daño y 65 m de alcance. En altura menor, −16 % daño.","altitude","height","Altura +65 m","Suelo bajo −16 %"],
  ["Prisma recuperado","Activa un prototipo de tu facción ahora. Sus armas ganan +30 % daño; requieren energía plena.","artifact","spark","Prototipo desbloqueado","Requiere energía"],
  ["Colmena industrial","Huertas generan 12 chatarra extra por cosecha. Aparecen dos portadores de enjambre adicionales.","hive","food","+12 por huerta","Más enjambres"],
  ["Ruta del riesgo","Los rivales tantean el carril más débil. Cada defensa sin fugas da +90 chatarra.","risk","route","+90 por defensa perfecta","Asalto al carril débil"],
  ["Pararrayos viviente","Neutraliza la pérdida de red por tormentas y los eventos aéreos, urbanos y cristalinos. Fuera de tormenta −8 % cadencia.","stormshield","spark","Tormentas protegidas","Cadencia −8 %"],
  ["Domar la marea","Obras hidráulicas cuestan la mitad; gana 3 agua por ronda. Ataques a mojados +32 %. Pierde 3 de chatarra por fuga.","tide","water","Obras −50 %","−3 chatarra por fuga"],
  ["Núcleo reforzado","Cada oleada recupera 7 integridad. Las torres nuevas cuestan 15 % más.","bastion","life","+7 núcleo por ronda","Armas +15 % coste"],
  ["Segunda primavera","Una vez, si cae el núcleo, renace con 24 integridad y pierde 30 pureza y toda el agua. Filtros −2 pureza.","revival","life","Una segunda oportunidad","Purificación −2"],
  ["Cazador de reliquias","Cada jefe abatido aporta +75 chatarra. Los jefes de oleadas múltiplo de 4 tienen un 18 % más de vida.","relic","crown","+75 por jefe","Blindaje de jefes"],
  ["Noctámbulos","+50 % daño de noche. Bajo el sol −12 % daño.","night","night","+50 % daño nocturno","Día −12 %"],
  ["Jardín exuberante","Cada huerta produce +3 alimento y cada filtro +3 pureza. Todas tus armas disparan 10 % más lento.","lush","clean","+3 cosecha y pureza","Cadencia −10 %"],
  ["Forja del sol","+50 % daño sobre calderas. Bajo tormenta, armas −20 % daño.","solar","blast","+50 % sobre caldera","Tormenta −20 %"],
  ["Ingeniería vertical","Alcance +22 m por nivel de altura. Mejorar armas cuesta +18 %.","ambush","height","+22 m por altura","Mejoras +18 %"]
].map(([name,text,key,icon,benefit,risk],i)=>({id:50+i,name,text,key,icon,benefit,risk,value:1,limit:1,source:"Pacto de expedición",contract:true}));
cards.push(...contracts);
export const deepCards=contracts;

// Órdenes de un solo frente. Pueden volver a aparecer en maratones y
// cambian el próximo despliegue, incluso cuando el mazo permanente se agotó.
export const maneuvers=[
  ["Sobrecarga temporal","Las armas conectadas obtienen +40 % daño y +20 % cadencia. Cada arma demanda 1 energía adicional.","network","+40 % daño en red","Demanda +1 por arma",4],
  ["Desafío del convoy","Aparece otro jefe al final del frente. Una defensa sin fugas aporta +80 chatarra.","crown","+80 si no hay fugas","Jefe adicional",15],
  ["Contrato de construcción","Torres −20 % y mejoras −15 % mientras se prepara y combate la próxima oleada. Enemigos +18 % vida.","gear","Armas y mejoras baratas","Enemigos +18 % vida",14],
  ["Caravana de suministros","+12 agua y +6 alimento ahora. Enemigos +12 % velocidad durante la próxima oleada.","water","+12 agua y +6 alimento","Columna +12 % velocidad",12],
  ["Cielo en llamas","Reemplaza cinco grupos por aviación. Tus impactos aéreos +50 %, terrestres −10 %.","air","+50 % contra aeronaves","Cinco refuerzos aéreos",3],
  ["Barrera de concentración","El 65 % de los grupos ataca tu carril mejor cubierto. Ingreso de esa ronda −15 %.","route","Ataque concentrado","−15 % ingreso",10],
  ["Vuelo nocturno","El frente ocurre de noche. Tus armas +25 % daño, enemigos +10 % velocidad.","night","+25 % daño","Noche y avance rápido",16],
  ["Préstamo de energía","Tus generadores aportan +12 energía esa ronda. Pagás 35 chatarra al cierre.","spark","+12 por generador","−35 chatarra",11],
  ["Ritual de restauración","+10 pureza y +6 integridad ahora. Tus armas −18 % daño en el próximo frente.","clean","+10 pureza y +6 núcleo","Armas −18 %",17],
  ["Interdicción de blindados","Todos los enemigos entran con escudo +20 % vida máxima. Tus impactos contra escudos +50 %.","shield","+50 % contra escudos","Escudo enemigo +20 %",13],
  ["Fusión de emergencia","Mejorar bases fusionadas −25 %. Entran tres saboteadores adicionales.","combo","Fusiones −25 % mejoras","Tres saboteadores",0],
  ["Resonancia instantánea","Combinaciones espaciales recargan en la mitad; marcas dobles +40 % impacto. Poderes de mando +25 % espera.","combo","+40 % a marcas dobles","Poderes +25 % recarga",8]
].map(([name,text,icon,benefit,risk,art],i)=>({id:70+i,name,text,key:"tactical",value:1,source:"Orden · próxima oleada",temporary:true,contract:true,limit:Infinity,icon,benefit,risk,art}));
cards.push(...maneuvers);
export function cardText(id,s){
  if(!modern(s)&&Number(id)===20)return "La inercia se activa con ocho disparos en vez de doce.";
  if(!modern(s)&&Number(id)===5)return "La inercia dura 1 s más.";
  return cards[id].text;
}
export function offer(s,i){
  const p=s.players[i],v=p.pilot,f=v%5;
  const random=dice(s.seed+Math.imul(s.wave+1,46549)+i*917+111*p.rerolls);
  const choose=ids=>{
    const available=ids.filter(id=>(p.deck[id]||0)<cards[id].limit);
    return available[Math.floor(random()*available.length)];
  };
  const first=choose([20+v*2,21+v*2]);
  const second=choose([5+f*3,6+f*3,7+f*3]);
  const third=choose([0,1,2,3,4]);
  if(modern(s)){
    const edict=choose(contracts.map(c=>c.id));
    const uncommon=choose([first,second].filter(i=>i!=null));
    const available=maneuvers.filter(c=>c.id!==p.lastTactical&&(c.id!==75||mapFor(s).lanes.length>1));
    const maneuver=available[Math.floor(random()*available.length)].id;
    // Un pacto permanente, una decisión del próximo frente y el desarrollo
    // personal. Cuando se agotan los pactos, siguen apareciendo nuevos mandos.
    return [...new Set([edict,maneuver,uncommon??third,first,second,third,0,1,2,3,4].filter(id=>id!=null&&
      ((p.deck[id]||0)<cards[id].limit||[3,4].includes(id))))].slice(0,3);
  }
  // Las cartas agotadas se sustituyen por suministros. Nunca se repite una elección.
  return [...new Set([first,second,third,0,1,2,3,4].filter(id=>id!=null&&((p.deck[id]||0)<cards[id].limit||[3,4].includes(id))))].slice(0,3);
}
export function pick(s,p,id){
  const c=cards[id];
  p.deck[id]=(p.deck[id]||0)+1;
  if(c.temporary){
    p.tactical=id;p.lastTactical=id;
    if(id===73){s.water+=12;s.food+=6;}
    if(id===78){s.clean=Math.min(100,s.clean+10);s.life=Math.min(100,s.life+6);}
    p.choice=[];return;
  }
  p.mod[c.key]=(p.mod[c.key]||0)+c.value;
  if(c.key==="loot")p.cash+=c.value;
  if(c.key==="tank")s.water+=15;
  if(c.key==="artifact"){
    const id=[168,161,162,163,160][crew[p.pilot].faction];
    if(!p.loadout.weapons.includes(id))p.loadout.weapons.push(id);
  }
  if(c.key==="dome"){
    s.life=Math.min(100,s.life+c.value);
    s.clean=Math.min(100,s.clean+8);
  }
  p.choice=[];
}
