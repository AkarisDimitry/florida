// Índices estables. Los guardados, los turnos de red y las hojas de sprites usan el mismo catálogo.
export const elements = ["Viento","Marea","Savia","Ácido","Rayo"];
export const ink = ["#64f6db","#77caff","#b9ed61","#ffae46","#d1a1ff"];
export const factions = [
  {name:"Atelier Vivo", motto:"La vida tiene todos los colores", resource:"Pigmentos",
    rule:"Tres reacciones entre elementos llenan la paleta. Todas tus armas duplican la cadencia durante 3,5 s. Combiná colores.",
    plus:"Combinaciones y cambios de elemento.", minus:"Una defensa de un solo color tarda en activar la paleta.",
    power:0},
  {name:"Liga del Delta", motto:"Cada gota cuenta", resource:"Presión",
    rule:"El agua almacenada eleva el daño de tus torres un 2 % por unidad (hasta 60 %). Los enemigos mojados reciben +15 %. Cada 18 disparos consumís 1 agua.",
    plus:"Frena convoyes y alimenta la red.", minus:"El riego consume tu reserva de daño.",
    power:1},
  {name:"Jardín Errante", motto:"Raíces en el cielo", resource:"Micelio",
    rule:"Hasta dos huertas a 225 m dan +35 % daño cada una. El veneno y la humedad convierten tu frente en un bosque de control.",
    plus:"Control de grupos y cosechas.", minus:"Requiere espacio y riego junto al frente.",
    power:2},
  {name:"Motores del Tío", motto:"Dos ruedas, mil caminos", resource:"Reciclaje",
    rule:"Cada tercera baja devuelve 6 chatarra. Recuperás todo el coste al vender entre oleadas. Las armas recién instaladas tienen +25 % daño durante 15 s.",
    plus:"Derrite corazas y permite trasladar el frente.", minus:"Alcance corto y aperturas caras.",
    power:3},
  {name:"Ópera Astral", motto:"¡Que tiemble el firmamento!", resource:"Circuito",
    rule:"Cada defensa a 195 m añade un 16 % cadencia (hasta cuatro). Los enlaces alimentados amplifican tus arcos de rayo.",
    plus:"Redes de rayos y largo alcance.", minus:"Necesita concentrar las defensas.",
    power:4},
];
// Cargas por tiempo de combate, nunca por reloj de pared.
export const powers = [
  ["Paleta viva","Empuja 115 m a la columna y activa la mezcla de pigmentos. Los jefes retroceden 28 m.",42],
  ["Deshielo","Obtén 12 de agua y moja a todos los enemigos 8 s.",40],
  ["Primavera","Produce 8 alimentos y recupera 12 de integridad.",52],
  ["Fundir","Extrae 42 de chatarra y corroe a todos durante 8 s.",55],
  ["Cortocircuito","Aturde la columna durante 3 s. Los jefes resisten la mitad.",44],
  ["Pincelada","150 de daño de viento a cada enemigo.",35,0],
  ["Postcombustión","Duplica la cadencia de tus torres 7 s.",47],
  ["Escarcha","Congela durante 4 s, 2 s en jefes.",45],
  ["Rescate","Restaura 24 de integridad del invernadero.",52],
  ["Espora","Envenena a todos por un 3 % de su vida máxima por segundo durante 6 s. Un tercio contra jefes.",38],
  ["Polinizar","Entrega 6 de comida y limpia 6 % de suelo.",52],
  ["Termita","320 de daño de ácido al más fuerte y a los que estén a 145 m de él.",34,3],
  ["Forja exprés","Entrega 60 de chatarra para tu arsenal.",58],
  ["Centella","280 de daño eléctrico a los 4 enemigos más adelantados.",40,4],
  ["Distorsión","Lentitud del 65 % a toda la columna durante 9 s.",39],
  ["Trazo maestro","350 de daño de viento a los tres enemigos más adelantados.",35,0],
  ["Rebufo","Aumenta un 50 % el daño de todas las defensas 7 s.",45],
  ["Tifón","130 de daño de marea a todos y humedad durante 6 s.",39,1],
  ["Reserva","Entrega 20 de agua al equipo.",42],
  ["Zarzal","Inmoviliza durante 3 s y causa 80 de daño de savia. Mitad de duración en jefes.",40,2],
  ["Savia vital","Cura 14 de integridad y otorga 35 de chatarra.",55],
  ["Caldera","150 de daño de ácido a todos los enemigos.",37,3],
  ["Rearmar","Carga el poder de tu facción al instante.",57],
  ["Pararrayos","Golpea al enemigo con más vida por un 32 % de su máximo. Mitad contra jefes.",39],
  ["Eco temporal","Todos los aliados recortan 15 s de espera de sus poderes de facción.",44],
].map(([name,text,cd,element],id)=>({id,name,text,cd,element}));
export const crew = [
  ["Gabriela","Artista de pigmentos","Cada color tiene un propósito."],["Jun Nadir","Hidrógrafo","Sé leer la corriente."],
  ["Iria Valle","Botánica","Hasta el óxido da flores."],["El Tío","Jefe motero","Agarrate, que salimos."],
  ["Noa Vega","Diva del rayo","El aire está cargado."],["Marta","Arquitecta del jardín","Devolvamos la vida a la tierra."],
  ["Ada Porto","Almirante","El agua abre caminos."],["Sil Amaru","Guardabosques","Volverán las abejas."],
  ["Mei Ferrer","Pilota de pista","Reciclo hasta las balas."],["Baltasar Lux","Tenor sideral","Los segundos importan."],
].map(([name,job,line],id)=>({id,name,job,line,faction:id%5,powers:[id%5,5+2*id,6+2*id]}));

// Los capitanes recuperados combinan el poder de su facción con dos mandos.
crew.push(
  ...[
    ["Juan","Escultor de batalla","Demos forma al futuro.",0,8,12],
    ["Kai Tran","Arquitecto naval","El agua será nuestra aliada.",1,13,18],
    ["Nayra Quillén","Médica de campo","Nadie se pierde.",2,19,8],
    ["Dante Rojas","Mecánico de asalto","Hagamos que funcione.",3,6,23],
    ["Malik Atlas","Cartógrafo sideral","Ya sé por dónde vendrán.",4,15,24]
  ].map(([name,job,line,faction,a,b],i)=>({id:10+i,name,job,line,faction,powers:[faction,a,b],reward:true}))
);
export const infusions = [
  "Retrocede 7 m por impacto. Las máquinas pesadas resisten un 75 %.",
  "Moja y frena un 28 % durante 2,5 s.",
  "Intoxica 4 s por un 18 % del impacto por segundo.",
  "Corroe durante 3 s. Recibe un 22 % más de daño directo.",
  "Salta a otro blanco a 120 m con el 32 % del impacto.",
];
// Daño por disparo, intervalo en pasos de 50 ms, alcance, patrón y parámetro.
// Las familias tienen geometría, cinemática y propiedades del cabezal propias.
export const towers = [
  ["Monet",55,11,8,194,"burst",2], ["Vermeer",86,97,23,316,"line",3],
  ["Girasoles",74,45,19,217,"blast",89], ["Klimt",80,29,14,228,"fork",3],
  ["Rembrandt",102,19,5,205,"focus",6],
  ["Sifón",59,34,13,198,"jet",86], ["Iceberg",87,79,25,242,"blast",105],
  ["Arpón",80,76,20,270,"line",4], ["Cascada",72,28,13,216,"chain",4],
  ["Témpano",106,87,20,237,"pulse",130],
  ["Espino",53,28,11,210,"burst",2], ["Colmena",76,24,13,203,"fork",4],
  ["Loto",91,66,23,252,"blast",114], ["Fresno",85,70,18,228,"snare",27],
  ["Mandrágora",103,67,17,179,"pulse",165],
  ["Escape libre",64,23,8,165,"jet",100], ["V-Twin",93,99,26,201,"blast",110],
  ["Sidecar",79,69,17,218,"execute",38], ["Pistón",70,14,5,195,"focus",8],
  ["Ruta 66",99,83,21,234,"line",5],
  ["Aria",62,30,13,195,"chain",3], ["Falsete",77,19,7,202,"focus",7],
  ["Órbita negra",95,124,27,313,"execute",34], ["Acorde",85,38,15,235,"fork",3],
  ["Crescendo",110,56,17,234,"chain",6],
].map(([name,cost,power,cool,range,mode,param],id)=>({id,name,cost,power,cool,range:Math.round(range*1.5),mode,param,el:Math.floor(id/5)}));
// Diez planos de la facción más diez planos de cada capitán. La misma
// numeración de planos dirige el modelado de las carcasas en docs/alisios.
const factionPlans=[
  ["La noche estrellada","Guernica","Nenúfares","El beso","La gran ola"],
  ["Géiser","Ancla","Nautilo","Boyarín","Maelstrom"],
  ["Panal","Rosal","Aloe","Polen","Bambú"],
  ["Biela","Triciclo","Chispero","Dragster","Óxido"],
  ["Allegro","Arpegio","Violín","Timbales","Ópera"],
];
const signature=[
  ["Matisse","Dalí","Kandinsky","Miró","Turner","Chagall","Rothko","Escher","Hokusai","Seurat"],
  ["Batímetro","Sonar","Torpedo","Estuario","Branquia","Arrecife","Dique","Fosa","Catarata","Abismo"],
  ["Dalia","Liana","Orquídea","Semillero","Rocío","Brote","Rosa negra","Magnolia","Venus","Secuoya"],
  ["Doble leva","Escape V8","Nitro","Horquilla","Tracción","Turbodiésel","Motocross","Chasis","Llamarada","Ruta final"],
  ["Soprano","Rueda solar","Nebulosa","Estrella","Cometa rosa","Zodíaco","Fulgor","Vía Láctea","Nova","Apogeo"],
  ["Botticelli","La primavera","Artemisia","El nacimiento","Berthe Morisot","Sorolla","La danza","Frida","La mirada","Lirios"],
  ["Babor","Bengala","Catamarán","Rompiente","Ráfaga","Crucero","Fragata","Proa","Tsunami","Leviatán"],
  ["Cedro","Hiedra","Zarza","Tronadora","Cosecha","Helecho","Bastión","Sauce","Aguijón","Bosque"],
  ["Bujía","Cilindro","Compresor","Carburador","Válvula","Bandera","Relevo","Némesis","Pole","Meta"],
  ["Minutero","Péndulo","Metrónomo","Contrapunto","Síncopa","Canon","Ayer","Futuro","Cataclismo","Réquiem"],
];
// Patrón, tamaño del efecto, coste, daño, intervalo en ticks y alcance.
const shapes=[
  ["rebound",2,74,35,15,335],["cluster",100,108,64,25,375],
  ["salvo",4,99,19,22,353],["vortex",118,123,45,22,312],["rail",5,141,153,34,465],
  ["burst",2,64,19,10,316],["fork",3,80,30,12,297],["jet",76,96,50,14,266],
  ["snare",32,110,84,20,376],["chain",5,135,54,17,347],
  ["blast",123,87,89,24,363],["pulse",148,104,88,20,316],["line",4,92,87,19,398],
  ["execute",41,115,126,23,420],["focus",9,126,24,6,297],
];
for(let id=25;id<150;id++){
  const pilot=id<50?null:Math.floor((id-50)/10),slot=pilot==null?id%5:id%10;
  const clan=pilot==null?Math.floor((id-25)/5):pilot%5;
  const style=pilot==null?slot:5+(slot+pilot*3)%10;
  const [mode,param,cost,power,cool,range]=shapes[style];
  const el=pilot==null?clan:(clan+1+slot%4)%5;
  const name=pilot==null?factionPlans[clan][slot]:signature[pilot][slot];
  const tuning=pilot==null?clan:pilot;
  towers.push({id,name,el,clan,pilot,mode,param,cost:cost+2*(tuning%3),
    power:Math.round(power*(1+.04*(tuning%4))),cool:cool+(tuning%3),range:range+8*(tuning%5)});
}
for(const t of towers.slice(0,25)){t.clan=t.el;t.pilot=null;}
export const WORK=towers.length;
export const plans=crew.map(u=>{
  const common=towers.filter(t=>t.pilot==null&&t.clan===u.faction);
  const first=towers.filter(t=>t.pilot===u.faction),second=towers.filter(t=>t.pilot===u.faction+5);
  const signature=u.id<10?towers.filter(t=>t.pilot===u.id):first.map((t,i)=>i%2?second.find(q=>q.mode===t.mode):t);
  return [...common,...signature];
});
// 150–159 están reservados para instalaciones. Los IDs nuevos sobreviven a
// los futuros cambios del catálogo y a los guardados de las versiones previas.
export const prototypes=[
  ["Ariete iónico",4,"rail",4,145,133,23,390],
  ["Filo de presión",1,"line",5,138,105,19,380],
  ["Astillas de jade",2,"salvo",5,124,34,18,335],
  ["Mortero Fénix",3,"cluster",139,150,95,26,360],
  ["Aurora de plasma",4,"jet",95,137,52,12,315],
  ["Cero absoluto",1,"snare",48,150,91,20,380],
  ["Tesla inversa",4,"chain",7,154,72,19,370],
  ["Destilador bélico",3,"pulse",146,128,90,18,300],
  ["Ciclón de cobre",0,"vortex",164,149,67,19,340],
  ["Resonancia",0,"fork",5,127,47,13,370],
  ["Cañón abisal",1,"focus",8,141,44,7,350],
  ["Espejo solar",3,"execute",47,155,145,25,435],
  ["Enjambre botánico",2,"rebound",3,132,64,13,350],
  ["Arca de espinas",2,"blast",159,154,125,25,368],
  ["Singularidad",4,"vortex",180,169,78,20,375],
  ["Forja meteórica",3,"blast",174,173,142,25,415]
].map(([name,el,mode,param,cost,power,cool,range],i)=>({id:160+i,name,el,clan:el,mode,param,cost,power,cool,range,reward:true}));
for(const t of prototypes)towers[t.id]=t;
export const towerList=towers.filter(Boolean);
export const isTower=id=>Number.isInteger(id)&&!!towers[id];
// Seis especialistas comunes y un plano característico del capitán.
export function compactPlans(pilot,rules=7){
  const faction=crew[pilot].faction,first=50+10*faction,second=100+10*faction;
  if(rules>=8){
    const common=[25+5*faction+4,25+5*faction+1,25+5*faction+3,faction*5,25+5*faction+2,faction*5+4];
    const personal=pilot<5?[first+1,first+4,first+7]:pilot<10?[second+3,second+6,second+9]:[first+0,first+8,second+2];
    return [...common,...personal].map(id=>towers[id]);
  }
  const common=[faction*5,faction*5+1,faction*5+2,25+faction*5+2,first+3,second+4];
  const personal=pilot<5?first+[7,2,5,1,8][faction]:pilot<10?second+[9,5,3,8,7][faction]:first+[4,8,6,4,9][faction];
  return [...common,personal].map(id=>towers[id]);
}
export const combatRoles=[
  {name:"Francotirador",icon:"scope",text:"Disparo largo y preciso. +40 % de daño a más de 220 m."},
  {name:"Área",icon:"blast",text:"Bombardea grupos. Las explosiones alcanzan enemigos cercanos."},
  {name:"Ralentización",icon:"cold",text:"Agrupa y ralentiza enemigos un 45 % durante 2 s."},
  {name:"Antiaérea",icon:"air",text:"Intercepción de aeronaves."},
  {name:"Rompeescudos",icon:"shield",text:"Especialista contra escudos. Las salvas reparten los impactos."},
  {name:"Potenciadora",icon:"boost",text:"Potencia a torres aliadas cercanas. +15 % daño y +10 % cadencia por apoyo (máximo 2)."}
];
export function basicRole(id,rules=8){
  if(rules<8||id>=50)return -1;
  return id<25?id%5===0?3:id%5===4?5:-1:[-1,1,4,2,0][id%5];
}
export function compactPrototype(p){
  const available=prototypes.filter(t=>p.loadout?.weapons.includes(t.id));
  return available.find(t=>t.el===crew[p.pilot].faction)||available[0];
}
export function canBuildWeapon(p,id,s){
  return (s?.rules>=7?compactPlans(p.pilot,s.rules):plans[p.pilot])?.includes(towers[id])||!!(towers[id]?.reward&&(s?.rules>=7?compactPrototype(p)?.id===id:p.loadout?.weapons.includes(id)));
}
export const buildPrice=(p,id)=>Math.ceil((towers[id]||facilities[id-WORK]).cost*(isTower(id)&&p.loadout?.mod===0?.92:1)*(p.role===3&&!isTower(id)&&id>=153?.85:1)*(isTower(id)&&p.mod.bastion?1.15:1)*(isTower(id)&&p.tactical===72?.80:1));

export function pattern({mode,param:n}) {
  return ({
    rebound:`Rebota en otro grupo y regresa al primero con 65 % de daño.`,
    cluster:`Tres granadas en racimo. Cada una cubre ${n} m al 42 % del impacto.`,
    salvo:`Lanza ${n} misiles. Reparte la salva entre los blancos disponibles.`,
    vortex:`Remolino de ${n} m. Arrastra hacia atrás y hace 55 % de daño en área.`,
    rail:`Riel de alta energía. Perfora hasta ${n} grupos y daña escudos al doble.`,
    burst:`Doble disparo. El segundo hace 55 % de daño.`,
    line:`Perfora hasta ${n} objetivos en línea. Ancho 44 m.`,
    blast:`Explota en ${n} m. Daño colateral del 65 %.`,
    fork:`Abanico de ${n} blancos. Los secundarios reciben 70 %.`,
    chain:`Encadena ${n} objetivos a 135 m. Pierde 18 % en cada salto.`,
    focus:`+12 % de daño por tiro seguido al mismo blanco, hasta +${12*n} %.`,
    pulse:`Pulso en ${n} m alrededor del impacto. Frena 40 % durante 1,5 s.`,
    snare:`Inmoviliza al objetivo ${n/20} s. Mitad de tiempo en jefes.`,
    jet:`Cono de 60° de apertura. Los secundarios reciben ${n} %.`,
    execute:`Daño doble contra blancos con menos de ${n} % de vida.`,
  })[mode];
}
export const reactions = [
  [0,1,"Ventisca","Congela 1 s."],
  [0,2,"Esporas","Propaga la intoxicación a 100 m."],
  [0,3,"Arenado","Empuja 38 m y corroe 3 s."],
  [0,4,"Tornado","Descarga un 65 % de daño a 80 m."],
  [1,2,"Manglar","Inmoviliza 1,6 s."],
  [1,3,"Vapor","Estalla con un 75 % de daño a 100 m."],
  [1,4,"Conducción","Arco del 95 % de daño a 150 m."],
  [2,3,"Fermento","Intoxica por 54 % del impacto por segundo durante 4 s."],
  [2,4,"Sinapsis","Aturde 0,8 s y causa un 65 % de daño extra."],
  [3,4,"Electrólisis","Daño extra del 6 % de vida máxima. 2 % en jefes."],
].map(([a,b,name,text],id)=>({id,a,b,name,text}));
export const ultimate = [
  ["Ojo del huracán","Cada 4 disparos empuja la columna 44 m."],
  ["Marea viva","Cada 4 disparos entrega 1 agua y congela 1 s al blanco."],
  ["Bosque eterno","Cada 4 disparos entrega 1 alimento y regenera 1 de integridad."],
  ["Sol negro","Cada 4 disparos causa un impacto adicional del 180 % a 125 m."],
  ["Supernova","Cada 4 disparos conecta hasta 6 blancos con un 150 % de daño."],
];
export const difficulty = [
  {name:"Brisa",hp:.76,speed:.92,loss:.8,points:.75},
  {name:"Alisio",hp:1,speed:1,loss:1,points:1},
  {name:"Vendaval",hp:1.4,speed:1.12,loss:1.25,points:1.6},
  {name:"Huracán",hp:1.92,speed:1.18,loss:1.55,points:2.25},
];
export const facilities = [
  {name:"Pozo de niebla",cost:40,text:"Condensa 5 de agua al terminar cada oleada. +3 por nivel."},
  {name:"Huerta aérea",cost:45,text:"Consume hasta 4 de agua y da 2 alimentos por gota. +2 de capacidad por nivel."},
  {name:"Biofiltro",cost:55,text:"Consume 2 de agua y 2 alimentos para limpiar 8 % de suelo. +3 % por nivel."},
  {name:"Generador",cost:65,text:"Inyecta 12 unidades de energía por nivel. Conectá almacenes, refinerías y defensas.",network:true},
  {name:"Almacén",cost:48,text:"Aumenta la capacidad y el rendimiento de la red. Protege reservas contra escasez.",network:true},
  {name:"Refinería",cost:64,text:"Con energía, convierte 2 de agua en chatarra al cierre de cada ronda.",network:true},
  {name:"Relé",cost:33,text:"Extiende las conexiones a largo alcance. Permite distribuir energía por todo el mapa.",network:true},
  {name:"Estación de bombeo",cost:53,text:"Con energía produce agua adicional y facilita operaciones hidráulicas.",network:true},
  {name:"Taller de campaña",cost:61,text:"Con energía repara los objetivos cercanos y acelera la recuperación de instalaciones.",network:true},
  {name:"Conducto blindado",cost:27,text:"Conexión barata de 240 m. Resiste interferencias y cruza puentes.",network:true}
];
export const building=id=>towers[id]||facilities[id-WORK];
