// Geografía de las expediciones. Las rutas de archivo 0–29 mantienen su trazado.
// Cada familia de recorridos tiene una topología distinta, con variantes geográficas
// de orientación, altura y curvas. Los extremos coinciden en el mismo invernadero.
export const newNames=[
  ["La caravana petrificada","Canal de la sed","Refinería del chacal","Las dunas partidas","Salto del aljibe","Mina de Malaquita","Fosas del azogue","Cañón del alambique","El puente del sol","Erg de los relojes","Mar de espejos"],
  ["Archipiélago de la vela","Turbinas de poniente","La cantera celeste","Islas de los faroles","Ventanales de bruma","Aguja del capitán","La falla suspendida","Escalera de aeróstatos","Aeródromo de los velos","Garganta del altímetro","El anillo de nubes"],
  ["Canales del ácido","La hondonada verde","El jardín de azufre","Delta de las máscaras","Las torres de sal","Ciénaga de los autómatas","Aliviadero de Jade","Los dientes del río","Isla del médico","Depósitos de cieno","La laguna fosforescente"],
  ["Fractura de medianoche","Cabo de las agujas","Estación de ventisca","El paso blanco","Cantera de escarcha","Bahía de los témpanos","Dique del permafrost","El reloj congelado","Observatorio ártico","Terrazas de hielo negro","Fin de la aurora"],
  ["Lago de hierro fundido","Cresta del crisol","Los nueve respiraderos","La garganta de escoria","Mandíbula de la fundición","Arenas de obsidiana","Paso de las chimeneas","El horno de los titanes","Dique de lava","Anfiteatro del humo","La última fragua"],
  ["Cinturón ferroviario","El distrito de cobre","La aduana oxidada","Planta de alta tensión","Intercambiador 17","Barrio de las bóvedas","Dársena sin mar","Terminal de los titanes","La avenida quebrada","Catedrales del diésel","La metrópolis dormida"],
  ["Estuario de brea","Los pilones negros","Dique de los petroleros","La refinería hundida","Costas del bitumen","Canal del alquitrán","El delta de los pistones","Fosa del oleoducto","La plataforma partida","Derrame de medianoche","Elevadores de petróleo","La bahía muerta","Península de ceniza","Mar de aceite","Cabo de los fumadores","La marea sin luz"],
  ["Cuarzo de la tormenta","Las torres de amatista","Desfiladero de ópalo","Pilares cantores","Caverna de los ecos","El foso del cristal","La cantera violeta","Santuario de las vetas","Cúpula del resonador","Boca de la geoda","El paso de turmalina","Viaducto del espectro","Garganta del diamante","Palacio de silicio","Anillo de fluorita","Corazón de la falla"]
];

// Centros sobre la pintura equirectangular del planeta. Coordenadas geográficas
// normalizadas; el selector plano y el globo utilizan exactamente las mismas.
export const planetRegions=[
  {u:.16,v:.34,du:.095,dv:.105,color:"#e09251"},
  {u:.39,v:.285,du:.105,dv:.090,color:"#e0c38b"},
  {u:.635,v:.40,du:.09,dv:.11,color:"#a8cd53"},
  {u:.47,v:.093,du:.35,dv:.049,color:"#b4e2f0",cols:8},
  {u:.72,v:.70,du:.125,dv:.12,color:"#ee7050"},
  {u:.87,v:.38,du:.078,dv:.12,color:"#d2b1db"},
  {u:.355,v:.655,du:.092,dv:.124,color:"#c8ae74"},
  {u:.155,v:.67,du:.092,dv:.123,color:"#b6a7fc"},
];

const blueprints=[
  {style:"Garganta sinuosa",paths:["2,12 18,8 34,24 13,31 12,47^1 42,52^1 55,37 44,17 72,9 87,19^2 81,39^2 66,51 95,51"]},
  {style:"Confluencia",paths:["2,10 20,12 29,28 8,48 34,52^1 57,43^1 39,19 62,9 81,16 86,35 95,30","2,53 24,42 51,55 73,44 58,22^2 27,21^2 44,5 85,7 88,23 95,30"]},
  {style:"Cerco central",paths:["2,4 80,5 95,20 90,47 61,55 18,51 8,29^1 35,12^1 69,15 80,35^2 65,44^2 50,30","98,56 78,54 63,44 82,15 52,5^1 12,11^1 8,44 30,48 35,28^2 42,23^2 50,30"]},
  {style:"Ascenso",paths:["2,55 88,53 94,42^1 12,42^1 8,31^2 92,30^2 91,19^3 11,18^3 20,7^4 50,7^4"]},
  {style:"Doble garganta",paths:["2,7 26,12 42,7 59,23 33,36^1 18,53^1 60,54 84,42 95,42","4,57 11,21 30,28^1 58,45^1 74,25 53,10^2 86,7^2 94,19 95,42"]},
  {style:"Cerco radial",paths:["2,20 24,9 42,20^1 18,49^1 64,52 85,36 69,27 50,30","98,40 87,12 70,6^1 46,10^1 54,48 27,51 29,28^2 50,30","51,2 50,14 76,30^1 90,50^1 60,56 18,41 37,34 50,30"]},
  {style:"Intercambiador",paths:["2,9 32,9 32,47 15,47^1 15,22^1 76,22 76,51 54,51^2 54,8^2 88,8 88,30 96,30","2,53 45,53 45,15 66,15^1 66,39^1 20,39 20,8 82,8^2 82,45^2 92,45 96,30"]},
  {style:"Ascenso",paths:["50,58 10,48 8,18 38,7^1 92,14^1 89,46^1 49,52^2 20,43^2 23,20^2 49,11^2 79,18^3 76,39^3 48,42^3 31,33^4 50,30^4"]},
  {style:"Laberinto fluvial",paths:["2,29 16,7 41,9 52,24 29,37 10,31 21,54^1 52,50^1 72,29 57,9 88,9^2 90,47^2 96,47"]},
  {style:"Asedio cruzado",paths:["3,4 24,10 56,46 25,49^1 17,22^1 71,10 91,25 72,34 50,30","97,56 75,51 45,14 78,13^2 87,43^2 30,52 12,32 28,27 50,30"]},
  {style:"Ruta de extracción",paths:["2,47 14,31 39,35 52,49 77,53 90,38^1 67,26^1 39,17 56,7 88,11 96,22"]},
  {style:"Ascenso",paths:["5,57 10,38 70,50^1 89,40^1 29,34^2 12,23^2 76,23^3 92,11^3 22,9^4 50,7^4","95,57 90,38 30,50^1 11,40^1 71,34^2 88,23^2 24,23^3 8,11^3 78,9^4 50,7^4"]},
  {style:"Cuatro entradas",paths:["2,7 28,5 44,20 21,41^1 42,52^1 69,45 60,33 50,30","98,54 72,55 55,40 79,19^1 59,7^1 35,15 40,27 50,30","3,55 16,49 13,18 35,9^2 70,9^2 90,28 70,39 50,30","97,4 83,13 86,47 62,54^2 26,52^2 12,28 31,20 50,30"]},
  {style:"Bucle de las vetas",paths:["2,35 12,14 32,4 59,10 74,28 61,46^1 32,51^1 14,39 34,20 58,18^2 78,47^2 94,40 96,20"]},
  {style:"Caracol elevado",paths:["2,17 34,5 78,5 96,30 80,52^1 25,53^1 8,30 30,14^2 63,15^2 80,33 62,44^3 35,40^3 26,26^3 49,21^4 64,31^4 50,30^4"]},
  {style:"Frente industrial",paths:["2,8 40,8 40,52 14,52^1 14,19^1 74,19 74,43 52,43^2 52,9^2 91,9 91,30 96,30","2,52 26,52 26,31 65,31 65,52^1 86,52^1 86,30 96,30"]},
];
const routeOrder=[
  [0,1,8,4,10,9,13,6,2,5,3,7,11,12,14,15],
  [3,7,0,11,14,1,5,2,8,4,9,10,15,13,6,12],
  [8,1,4,12,0,5,2,13,6,9,10,15,3,14,7,11],
  [4,3,7,10,8,0,11,9,14,2,1,12,5,13,6,15],
  [14,2,7,12,13,3,11,6,8,9,1,15,4,5,0,10],
  [6,15,9,2,12,5,1,4,10,0,8,13,14,11,7,3],
  [1,8,4,15,0,6,12,13,5,2,14,9,10,3,7,11],
  [13,9,14,3,8,2,7,0,5,4,12,11,1,10,15,6],
];

export function newLayouts(existing,dice){
  const result=[];
  for(const [sector,names] of newNames.entries()){
    for(const [n,name] of names.entries()){
      const local=existing[sector]+n,styleId=routeOrder[sector][local%16],base=blueprints[styleId];
      const rand=dice(971111+sector*17891+n*62773),flipX=rand()<.5,flipY=rand()<.5;
      const bend=rand()*2-1,offset=rand()*2-1,theta=rand()*Math.PI*2;
      const transform=(x,y)=>{
        // Una deformación continua común a todas las vías conserva las confluencias.
        const dx=Math.sin(y*.105+theta)*bend*4.5+offset*Math.sin(x*.031)*3;
        const dy=Math.sin(x*.063+theta)*bend*3.0+offset*Math.sin(y*.096)*1.8;
        const xx=Math.min(97.5,Math.max(2.5,x+dx)),yy=Math.min(57.5,Math.max(2.5,y+dy));
        return [flipX?100-xx:xx,flipY?60-yy:yy];
      };
      const paths=base.paths.map(str=>str.split(" ").map(part=>{
        const [loc,z]=part.split("^"),[x,y]=loc.split(",").map(Number),[xx,yy]=transform(x,y);
        return xx.toFixed(3)+","+yy.toFixed(3)+(z?"^"+z:"");
      }).join(" "));
      // Hasta cuatro veces la superficie de las cartas originales. Se conserva el
      // tamaño de unidades y torres en metros y se equilibran el ritmo y la economía.
      const width=[3600,4200,4800,5400,6000][(local+sector*2)%5];
      const height=Math.round(width*.6);
      result.push({name,paths,style:base.style,sector,width,height,local,tier:[0,1,2,3,4,5,3,4][sector],
        layout:styleId});
    }
  }
  return result;
}
export function planetLocation(sector,index,dice){
  const box=planetRegions[sector],cols=box.cols||4,rows=16/cols;
  const random=dice(107721+sector*1949+index*899);
  const x=(index%cols+.5+(random()-.5)*.50)/cols*2-1;
  const y=(Math.floor(index/cols)+.5+(random()-.5)*.58)/rows*2-1;
  return {u:box.u+x*box.du,v:box.v+y*box.dv};
}
