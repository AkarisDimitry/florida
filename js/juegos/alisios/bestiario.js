import {elements} from "./catalogo.js";
// Afinidades en porcentaje. Cuando hay dos clases, manda la inmunidad y se promedian las demás.
export const classes = [
  ["Vanguardia roja","Asaltante","rush", [145,125,100,85,90]],
  ["Oruga","Blindado","plating",[40,100,90,180,110]],
  ["Avispa","Aviación","fly",[185,40,75,100,150]],
  ["Chacal","Explorador","sprint",[115,160,110,125,65]],
  ["Brigada médica","Reparador","repair",[90,90,170,120,50]],
  ["Tábano","Enjambre","split",[115,90,165,130,90]],
  ["Gólem","Coloso","heavy",[0,110,105,175,120]],
  ["Espejo","Reflector","mirror",[110,120,125,150,0]],
  ["Banda del garfio","Saqueador","thief",[100,170,140,85,85]],
  ["Morsa","Anfibio","float",[150,0,130,95,165]],
  ["Niebla","Infiltrado","smoke",[175,110,65,120,90]],
  ["Guardia","Escolta","guard",[85,105,120,145,95]],
  ["Cobra","Químico","sealed",[105,155,120,0,140]],
  ["Basilisco","Incendiario","burn",[80,190,35,125,115]],
  ["Tritón","Subterráneo","dig",[70,130,175,80,110]],
  ["Yunque","Ariete","ram",[55,120,100,185,70]],
  ["Calavera","Resurgente","revive",[120,100,170,85,95]],
  ["Faro","Interferente","jam",[145,125,120,95,40]],
  ["Tarántula","Portador","nest",[130,75,175,145,70]],
  ["Albatros","Bombardero","bomb",[160,65,70,90,175]],
  ["Áspid","Acelerador","boost",[115,175,110,85,80]],
  ["Bóveda","Búnker","shell",[35,85,110,165,125]],
  ["Ferralla","Reciclador","leech",[90,135,0,140,165]],
  ["Locomotora","Vanguardia","charge",[70,175,135,125,75]],
  ["Dreadnought","Acorazado","siege",[110,90,80,145,130]],
  ["Libélula","Planeador","glide",[165,90,145,95,60]],
  ["Caracol","Fortaleza","bastion",[65,110,130,175,80]],
  ["Piraña","Depredador","frenzy",[110,180,75,90,155]],
  ["Relojero","Saboteador","delay",[85,80,175,115,130]],
  ["Medusa","Simbionte","aura",[140,150,60,125,80]],
  ["Mamut","Apisonadora","stampede",[70,85,135,170,125]],
].map(([hull,name,trait,resist],id)=>({id,hull,name,trait,resist}));

export const traits = {
  glide:"Sobrevuela los cruces. Acelera un 28 % en altura.",
  bastion:"Recupera un escudo de 9 % de vida máxima al perder el anterior, cada 4 s.",
  frenzy:"Acelera un 42 % bajo la mitad de su vida.",
  delay:"Cada 5 s añade 0,6 s de recarga al arma más cercana en 230 m.",
  aura:"Cada 4 s repone un 6 % de escudo a los aliados en 145 m.",
  stampede:"Cada 5 s avanza 95 m si no está inmovilizado.",
  rush:"+35 % de velocidad en los primeros 260 m.",
  plating:"Reduce a la mitad el primer impacto directo.",
  fly:"Ignora las inmovilizaciones. Los efectos de lentitud sí funcionan.",
  sprint:"Acelera un 65 % durante 1 s cada 4 s.",
  repair:"Repara un 4 % de vida a sus aliados a 115 m cada 3 s.",
  split:"Al caer libera 2 exploradores con 22 % de su vida.",
  heavy:"Resiste el 75 % del empuje.",
  mirror:"Recupera un escudo del 12 % cada 5 s.",
  thief:"Si pasa, roba 8 de agua además de dañar el núcleo.",
  float:"Es inmune a la lentitud.",
  smoke:"A más de 155 m las torres no lo detectan.",
  guard:"Reduce un 22 % el daño a sus aliados a 100 m. No se acumula.",
  sealed:"No se puede corroer.",
  burn:"Si pasa, quema 8 alimentos.",
  dig:"Se oculta bajo tierra 0,75 s cada 5 s. No se puede apuntar mientras tanto.",
  ram:"Duplica el daño de fuga.",
  revive:"Al caer una vez vuelve con un 28 % de vida.",
  jam:"Reduce un 30 % la cadencia de las defensas a 130 m.",
  nest:"Suelta un explorador con 16 % de su vida cada 6 s, hasta 3.",
  bomb:"Bombardea el núcleo por 1 de daño cada 12 s.",
  boost:"Acelera un 22 % a aliados a 120 m. No se acumula.",
  shell:"Con más de la mitad de vida recibe un 30 % menos de daño.",
  leech:"Recupera el 9 % de su vida al caer otra unidad a 135 m.",
  charge:"Duplica la velocidad en los últimos 240 m.",
  siege:"Cada 6 s anula la torre más cercana a 190 m durante 1,5 s.",
};
const series=[
  // versión, vida, velocidad, escudo, clase secundaria desplazada en el catálogo
  ["de hollín",1,1,0,0], ["bermellón",.78,1.35,0,0], ["de cobalto",1.1,.95,.24,3],
  ["del desguace",1.36,.8,.1,7], ["de asalto",1.06,1.18,.12,11], ["de plomo",1.62,.78,.08,14],
  ["nocturno",1.17,1.22,.18,19], ["imperial",1.48,1.06,.3,22],
];
// La clase primaria determina el cuerpo y la silueta. Los híbridos llevan un segundo emblema.
export const origins={human:"Escuadra humana",mutant:"Mutante",diesel:"Autómata"};
const human=[0,3,4,8,10,11,13,17,20,28], mutant=[5,6,7,9,12,14,16,18,22,27,29];
export const origin=hull=>human.includes(hull)?"human":mutant.includes(hull)?"mutant":"diesel";
export const family=e=>e.boss==null?machines[e.model].kind:"diesel";
export const survivors=e=>e.boss!=null?1:Math.max(0,Math.ceil(machines[e.model].count*e.hp/e.max));
const hullHP=[76,158,79,58,84,75,218,98,86,132,77,112,119,93,96,162,95,84,128,98,93,176,105,146,202,87,187,110,93,105,194];
const kph=[83,47,95,102,59,80,38,71,90,64,82,60,63,72,76,55,67,80,55,78,67,40,78,61,47,101,45,80,78,66,56];
export const machines=Array.from({length:classes.length*8},(_,id)=>{
  const hull=id>>3,variant=id%8,[tag,hp,speed,shield,offset]=series[variant];
  const roles=[classes[hull]];
  if(offset)roles.push(classes[(hull+offset)%classes.length]);
  const resist=elements.map((_,i)=>{
    const values=roles.map(c=>c.resist[i]);
    return values.includes(0)?0:Math.round(values.reduce((a,b)=>a+b)/values.length);
  });
  const kind=origin(hull),count=kind==="human"?3+(variant%3):1;
  return {id,hull,variant,kind,count,roles:roles.map(c=>c.id),traits:roles.map(c=>c.trait),resist,
    name:classes[hull].hull+" "+tag,hp:Math.round(hullHP[hull]*hp),speed:Math.round(kph[hull]*speed*1.55),shield};
});
export const bosses=[
  ["La Morsa de Cal",9,"oleaje","Cada 6 s obtiene un escudo del 8 % de vida máxima."],
  ["El Rey sin Alas",19,"enjambre","Cada 7 s despliega dos avispas con un 4 % de su vida."],
  ["Madre Carbón",18,"pulso","Cada 6 s repara al convoy un 8 % de vida."],
  ["El Gran Taladro",14,"fractura","Cada 7 s paraliza la defensa de mayor nivel durante 2 s."],
  ["La Caldera",13,"humo","Cada 8 s quema 3 alimentos y causa 2 de daño al núcleo."],
  ["Almirante Óxido",24,"asalto","Cada 7 s convoca un blindado con un 12 % de su vida."],
  ["Reina del aire",25,"vuelo","Reúne dos planeadores cada 8 s."],
  ["El Bastión",26,"coraza","Reviste al convoy cercano de un 8 % de escudo cada 7 s."],
  ["Fauce abisal",27,"mordida","Se cura un 3 % cada 6 s mientras no esté corroída."],
  ["Reloj de arena",28,"retraso","Suma 1 s de espera a todas las armas cada 9 s."],
  ["La Matriarca",29,"enjambreReal","Invoca un simbionte cada 8 s."],
  ["Gran Colmillo",30,"ariete","Carga 175 m y elimina su lentitud cada 8 s."],
].map(([name,hull,skill,text],id)=>({id,name,hull,skill,text}));
export const has=(e,trait)=>machines[e.model].traits.includes(trait)||(trait==="fly"&&machines[e.model].traits.includes("glide"));
export const effectiveness=p=>p===0?"Inmune":p<=60?"Muy débil":p<94?"Débil":p<=106?"Normal":p<145?"Fuerte":"Muy fuerte";
