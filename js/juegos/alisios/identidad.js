// La especialidad es independiente del patrón del disparo. Dos armas de una
// expedición pueden compartir munición, pero tienen trabajos y blancos distintos.
import {has,family} from "./bestiario.js";
import {dist} from "./mapas.js";

export const modern=s=>s?.rules!==5;
export const clanStyles=[
  {style:"Biopunk · Atelier Vivo",material:"Porcelana viva y pigmentos",focus:"Mezclá elementos para encadenar reacciones.",color:"#70ecce",line:"#a4f4cf"},
  {style:"Steampunk hidráulico",material:"Bronce, tuberías y agua",focus:"Reservá agua, empapá y rompé formaciones.",color:"#80cfff",line:"#79cfee"},
  {style:"Solarpunk silvestre",material:"Madera, polen y micelio",focus:"Situá huertas junto a las defensas para cultivar una línea viva.",color:"#b9e87d",line:"#d3db74"},
  {style:"Desertpunk industrial",material:"Motores y acero reciclado",focus:"Vendé y reconstruí para perseguir la amenaza.",color:"#ffa052",line:"#ffb363"},
  {style:"Electropunk astral",material:"Cristal, plasma y cromo",focus:"Concentrá posiciones y alimentá una red de descargas.",color:"#d5aaff",line:"#e0b7ff"}
];
const make=(name,icon,text,target=0)=>({name,icon,text,target});
export const specialties=[
  make("Antiaérea","air","+45 % daño a aeronaves y planeadores.",6),
  make("Francotirador","scope","+35 % daño a más de 200 m."),
  make("Antihorda","swarm","+30 % si rodean al objetivo al menos otros dos enemigos."),
  make("Interceptora","switch","+30 % al cambiar de blanco; ideal para varios carriles."),
  make("Duelista","focus","+30 % tras tres disparos consecutivos al mismo blanco.",1),
  make("Emboscada","burst","+45 % contra grupos que aún no recibieron un impacto."),
  make("Demolición","blast","+40 % contra pesados, búnkeres y arietes.",1),
  make("Ruptura","shield","+50 % mientras el blanco tenga escudo.",8),
  make("Cazarrápidos","speed","+40 % contra blancos de más de 125 m/s.",9),
  make("Penetración","pierce","+45 % contra corazas, incluso en su primer impacto.",1),
  make("Contramando","radar","+55 % contra reparadores, portadores e interferentes.",7),
  make("Ejecutora","execute","+45 % cuando el blanco está por debajo del 45 % de vida.",3),
  make("Conducción","water","+42 % contra blancos mojados."),
  make("Contención","root","Cada impacto ralentiza 20 % durante 1 s."),
  make("Cazajefes","crown","+40 % contra jefes.",5),
  make("Repulsión cercana","range","+35 % dentro de 145 m.",4),
  make("Fundente","acid","+40 % contra enemigos corroídos."),
  make("Catalizadora","combo","+45 % si el blanco tiene dos o más marcas elementales."),
  make("Centinela","scope","+45 % contra blancos aislados (sin otro a 110 m)."),
  make("Última línea","flag","+60 % durante el último cuarto de la ruta.",0),
  make("Primera línea","flag","+40 % durante el primer tercio de la ruta.",2),
  make("Vigía de altura","height","+40 % contra unidades en viaductos o aeronaves.",14),
  make("Antiescuadras","swarm","+45 % contra escuadras humanas.",10),
  make("Antimutantes","root","+40 % contra mutantes.",11),
  make("Antimáquinas","gear","+40 % contra autómatas.",12),
  make("Rompeguardias","shield","+55 % contra blancos protegidos o con coraza activa.",7),
  make("Chatarrera","cash","Cada baja atribuida a esta arma aporta 2 chatarra extra."),
  make("Amplificadora","network","+28 % si opera con una red alimentada."),
  make("Recolectora","food","Genera 1 alimento al abatir un enemigo (cada 4 s)."),
  make("Guardiana del núcleo","life","+40 % con núcleo bajo 50 %; cada baja repara 1 (cada 5 s)."),
];
const prototypes=[
  make("Ariete de escudos","shield","Perforación en riel con potencia de la red.",8),
  make("Cortina hidráulica","pierce","Línea que aprovecha enemigos mojados."),
  make("Multiproyectil","swarm","Salva de astillas contra escuadras.",10),
  make("Mortero orbital","blast","Racimo contra blindajes de gran tamaño.",1),
  make("Soplete de plasma","acid","Chorro concentrado que vaporiza blancos cercanos.",4),
  make("Prisión polar","root","Freno extremo de la vanguardia.",0),
  make("Colector de arcos","combo","Cadenas de apoyo contra grupos.",7),
  make("Pulso corrosivo","acid","Zona corrosiva que protege un frente.",0),
  make("Turbina de retorno","wind","Regresa invasores al inicio.",2),
  make("Interferencia armónica","radar","Abanico contra unidades de mando.",7),
  make("Perforadora abisal","focus","Aumenta daño en cada impacto sostenido.",5),
  make("Verdugo solar","execute","Elimina rápidamente objetivos heridos.",3),
  make("Esporas híbridas","clean","Rebota y dispersa la columna."),
  make("Barrera viva","root","Gran área para contener enjambres."),
  make("Pozo de gravedad","spark","Vórtice de control de objetivos rápidos.",9),
  make("Impacto meteórico","blast","Artillería pesada contra jefes.",5)
];
export function specialtyIndex(a){
  if(a.id<25)return a.id%5;
  if(a.id<50)return 5+a.id%5;
  if(a.id<100)return 10+a.id%10;
  if(a.id<150)return 20+a.id%10;
  return -1;
}
export function specialty(a){return a.reward?prototypes[a.id-160]:specialties[specialtyIndex(a)];}
export const captainTraits=[
  ["Paleta expresiva","Las reacciones elementales causan +30 % daño.", "combo"],
  ["Marea profunda","+20 % contra enemigos mojados.", "water"],
  ["Espora fuerte","Veneno +10 puntos de daño por segundo.", "clean"],
  ["Recuperación de chatarra","+3 chatarra cada tercera baja.", "cash"],
  ["Armonía de plasma","Arcos eléctricos +18 puntos de daño porcentual.", "spark"],
  ["Restauradora","Biofiltros +3 puntos y recupera 2 de núcleo al completar la paleta.", "life"],
  ["Asalto naval","+30 % daño contra escudos activos.", "shield"],
  ["Raíces profundas","Inmovilizaciones y humedad duran 25 % más.", "root"],
  ["Aceleradora","+25 % daño contra objetivos que superan 125 m/s.", "speed"],
  ["Maestro del tiempo","Todos los poderes recargan un 20 % más rápido.", "clock"],
  ["Escultura monumental","+30 % daño contra jefes y colosos.", "crown"],
  ["Arquitectura fluvial","Bombas conectadas +3 agua por cosecha.", "network"],
  ["Médica silvestre","Biofiltros +2 y talleres reparan un 35 % más.", "life"],
  ["Forja de asalto","+30 % contra jefes y arietes.", "crown"],
  ["Cartografía estelar","Alcance +15 m por nivel de altura.", "height"]
].map(([name,text,icon])=>({name,text,icon}));
export function specialtyDamage(s,t,e,a,ratio,near,connected){
  const role=specialtyIndex(a),pilot=s.players[t.owner].pilot;
  let extra=0;
  const air=has(e,"fly")||has(e,"bomb"),heavy=has(e,"heavy")||has(e,"ram")||has(e,"shell");
  if(role===0&&air)extra+=45;
  if(role===1&&dist(t,e)>200)extra+=35;
  if(role===2&&near(e,110)>=2)extra+=30;
  if(role===3&&(t.newTarget||t.lock!==e.id))extra+=30;
  if(role===4&&t.lock===e.id&&t.streak>=3)extra+=30;
  if(role===5&&!e.hit)extra+=45;
  if(role===6&&heavy)extra+=40;
  if(role===7&&e.shield>0)extra+=50;
  if(role===8&&e.speed>125)extra+=40;
  if(role===9&&(has(e,"plating")||heavy))extra+=45;
  if(role===10&&["repair","guard","boost","jam","nest","aura"].some(k=>has(e,k)))extra+=55;
  if(role===11&&e.hp<e.max*.45)extra+=45;
  if(role===12&&e.wet)extra+=42;
  if(role===14&&e.boss!=null)extra+=40;
  if(role===15&&dist(t,e)<=145)extra+=35;
  if(role===16&&e.acid)extra+=40;
  if(role===17&&e.marks.filter(n=>n>s.clock).length>=2)extra+=45;
  if(role===18&&near(e,110)===0)extra+=45;
  if(role===19&&ratio>=.75)extra+=60;
  if(role===20&&ratio<=1/3)extra+=40;
  if(role===21&&(e.z>.5||air))extra+=40;
  if(role>=22&&role<=24&&family(e)===["human","mutant","diesel"][role-22])extra+=role===22?45:40;
  if(role===25&&(e.guard||has(e,"shell")&&e.hp>e.max*.5))extra+=55;
  if(role===27&&connected)extra+=28;
  if(role===29&&s.life<50)extra+=40;
  if(pilot===1&&e.wet)extra+=20;
  if(pilot===6&&e.shield>0)extra+=30;
  if(pilot===8&&e.speed>125)extra+=25;
  if(pilot===10&&(e.boss!=null||heavy))extra+=30;
  if(pilot===13&&(e.boss!=null||has(e,"ram")))extra+=30;
  return extra;
}
export function cardDamage(s,t,e,connected){
  const m=s.players[t.owner].mod;
  let n=0;
  if(m.drought&&s.water<18)n+=35;
  if(m.blackout)n+=connected?45:-25;
  if(m.titans)n+=e.boss!=null?70:-12;
  if(m.altitude)n+=(t.altitude||0)>=2?40:-16;
  if(m.prism&&e.marks.filter(v=>v>s.clock).length<2)n-=12;
  if(m.tide&&e.wet)n+=32;
  if(m.solar&&t.soil==="kiln")n+=50;
  if(m.ambush)n+=(t.altitude||0)>0?15:0;
  return n;
}
