// Geología compartida por la simulación, las afinidades del terreno, los
// recursos, el compositor de tiles y la cartografía. Sin DOM ni azar global.
export const CELL=48;
export const soils=["plain","water","rich","wind","kiln","relay"];
export const MATERIALS=["Tierra","Arcilla","Estrías","Grava","Agua somera","Agua profunda","Mantillo",
  "Matorral","Estratos","Vetas de metal","Azufre","Brea","Cristal","Ferralla","Asfalto","Pradera"];
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=t=>t*t*(3-2*t);
export function noiseHash(n){
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967295;
}
export function valueNoise(x,y,seed){
  const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
  const h=(i,j)=>noiseHash(Math.imul(i,374761393)^Math.imul(j,668265263)^seed);
  const left=h(a,b)*(1-u)+h(a+1,b)*u,right=h(a,b+1)*(1-u)+h(a+1,b+1)*u;
  return left*(1-v)+right*v;
}
function fbm(x,y,seed){
  return .58*valueNoise(x,y,seed)+.28*valueNoise(x*2.17,y*2.17,seed+12139)+
    .14*valueNoise(x*5.01,y*5.01,seed+71377);
}
// El rumbo del valle y la geología proceden de la localización del planeta. Las
// fracturas, cauces y estratos comparten deformaciones continuas de coordenadas.
function geology(map,x,y){
  const width=map.width,height=map.height,scale=Math.sqrt(width/3000),seed=517631+map.id*84119;
  const u=x/width,v=y/height,angle=(noiseHash(seed+123)-.5)*1.7;
  const X=(u-.5)*Math.cos(angle)-(v-.5)*Math.sin(angle)+.5;
  const Y=(u-.5)*Math.sin(angle)+(v-.5)*Math.cos(angle)+.5;
  const w=(valueNoise(X*5.1,Y*5.1,seed+87)-.5)*.15+(valueNoise(X*18,Y*16,seed+379)-.5)*.038;
  const z=(valueNoise(X*5.2,Y*4.9,seed+271)-.5)*.11;
  const a=X+w,b=Y+z;
  const elevation=fbm(a*7*scale,b*8*scale,seed+58);
  const ridge=Math.abs(2*valueNoise(a*7.5,b*13,seed+161)-1);
  const moisture=fbm(a*6*scale+18,b*7*scale,seed+589);
  const ore=fbm(a*11,b*9,seed+481),heat=fbm(a*8,b*10,seed+984);
  const fault=Math.abs(Math.sin(a*19.2+b*11.2+seed*.001+valueNoise(a*7,b*8,seed+92)*3));
  const detail=valueNoise(x/98,y/98,seed+776);
  const skew=noiseHash(seed+938)*Math.PI*2;
  const course=.49+.15*Math.sin(a*7.1+skew)+.09*Math.sin(a*17.3+skew*.61);
  const main=Math.abs(b-course);
  const tributary=Math.abs(b-(.24+.15*Math.sin(a*5.6+skew*1.6)+.28*a));
  // La región cambia las anchuras, no el dibujo de una mancha elíptica.
  const riverWidth=[.025,.022,.065,.043,.026,.033,.059,.027][map.sector]*(.65+.65*moisture);
  const branch=map.sector===2||map.sector===6||noiseHash(seed+592)>.42;
  const river=Math.min(main,branch?tributary*1.6:10);
  const edgeWater=river/riverWidth;
  const mineral=Math.max(0,1-fault*2.6);
  const coast=(edgeWater<1.25||moisture>.79&&elevation<.38);
  const ice=map.sector===3;
  // Cada puntuación es una expresión geológica, útil también para garantizar
  // recursos escasos en cartas extremas sin agregar parches artificiales.
  const scores=[
    .71+detail*.16,
    coast?1.34-edgeWater*.32:.18+moisture*.36,
    .32+moisture*.66+Math.max(0,1-Math.abs(edgeWater-2.1)*.63)*.38,
    .29+elevation*.76+ridge*.18+(map.sector===1?.08:0),
    .27+heat*.71+mineral*.18+(map.sector===4?.095:0),
    .22+ore*.78+mineral*.28+(map.sector===7?.13:0),
  ];
  if(map.sector===2)scores[2]+=.09;
  if(map.sector===6&&moisture>.58)scores[4]+=.08;
  // Las curvas del primer despliegue tienen una playa de maniobras seca.
  const training=map.id===0&&x>=245&&x<=660&&y>=555&&y<=690;
  let soil=0;
  if(!training)for(let k=1;k<scores.length;k++)if(scores[k]>scores[soil])soil=k;
  const subtype=(soil===0?detail>.75?(map.sector===5?13:3):detail>.46?0:detail>.22?2:1:
    soil===1?(edgeWater<.46?5:4):soil===2?(moisture>.55?7:6):soil===3?(ridge>.55?8:3):
    soil===4?(map.sector===6||heat<.47&&moisture>.62?11:10):ore>.59||map.sector===7?12:9);
  return {soil,material:subtype,height:clamp(elevation*.88+ridge*.17),detail,scores,training};
}
const neighbors=[[0,-1],[1,0],[0,1],[-1,0]];
const materialOf=(soil,entry,map)=>soil===0?entry.detail>.5?0:2:soil===1?entry.detail>.53?4:5:
  soil===2?entry.detail>.56?7:6:soil===3?8:soil===4?map.sector===6?11:10:entry.detail>.42?12:9;

export function createGeology(map,roadDistance){
  const width=map.width,height=map.height,cols=Math.ceil(width/CELL),rows=Math.ceil(height/CELL),size=cols*rows;
  const soil=new Uint8Array(size),material=new Uint8Array(size),elevation=new Float32Array(size),groupsAt=new Int32Array(size);
  groupsAt.fill(-1);
  const samples=[],counts=new Uint32Array(soils.length);
  const coords=i=>({x:Math.min(width-.5,(i%cols+.5)*CELL),y:Math.min(height-.5,(Math.floor(i/cols)+.5)*CELL)});
  for(let i=0;i<size;i++){
    const p=coords(i),entry=geology(map,p.x,p.y);
    samples.push(entry);soil[i]=entry.soil;material[i]=entry.material;elevation[i]=entry.height;counts[entry.soil]++;
  }
  // Si un tipo es raro, se prolonga su veta cuya puntuación es más alta hasta
  // cubrir al menos una superficie utilizable. No se superpone una forma nueva.
  const minimum=Math.max(18,Math.floor(size*.024));
  for(let k=1;k<soils.length;k++)if(counts[k]<minimum){
    const candidates=samples.map((v,i)=>i).filter(i=>soil[i]!==k&&counts[soil[i]]>minimum&&!samples[i].training);
    candidates.sort((a,b)=>(samples[b].scores[k]-samples[b].scores[soil[b]])-(samples[a].scores[k]-samples[a].scores[soil[a]]));
    for(const i of candidates){
      if(counts[k]>=minimum)break;
      if(counts[soil[i]]<=minimum)continue;
      counts[soil[i]]--;counts[k]++;soil[i]=k;material[i]=materialOf(k,samples[i],map);
    }
  }
  const groups=[];
  for(let i=0;i<size;i++){
    if(groupsAt[i]!==-1)continue;
    const code=soil[i],id=groups.length,cells=[i],edges=[];
    groupsAt[i]=id;
    let l=cols,r=0,t=rows,b=0;
    for(let cursor=0;cursor<cells.length;cursor++){
      const j=cells[cursor],x=j%cols,y=Math.floor(j/cols);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      for(const [dx,dy] of neighbors){
        const nx=x+dx,ny=y+dy,k=ny*cols+nx;
        if(nx<0||nx>=cols||ny<0||ny>=rows||soil[k]!==code){
          // Segmentos de contorno exactos, también cuando el cauce atraviesa
          // todo el mapa y tiene islas interiores.
          edges.push(dx===0?[x,dy<0?y:y+1,x+1,dy<0?y:y+1]:[dx<0?x:x+1,y,dx<0?x:x+1,y+1]);
          continue;
        }
        if(groupsAt[k]===-1){cells.push(k);groupsAt[k]=id;}
      }
    }
    groups.push({id,soil:soils[code],cells,edges,box:{l:l*CELL,r:Math.min(width,(r+1)*CELL),t:t*CELL,b:Math.min(height,(b+1)*CELL)}});
  }
  // Puntos de referencia de depósitos para construir, orientar el decorado y
  // planificar la economía. Cada punto se encuentra realmente dentro de su veta.
  const fields=[],goal=map.id<30?17:Math.min(36,Math.round(18*width/3000));
  const option=Array.from({length:soils.length},()=>[]);
  for(let i=0;i<size;i++){
    if(!soil[i])continue;
    const p=coords(i),group=groups[groupsAt[i]];
    if(p.x<76||p.y<76||p.x>width-76||p.y>height-76||Math.hypot(p.x-map.end.x,p.y-map.end.y)<210)continue;
    const local=group.cells.length;
    option[soil[i]].push({index:i,x:p.x,y:p.y,soil:soils[soil[i]],group:group.id,
      weight:Math.min(18,local)*.027+noiseHash(map.id*4229+i*329)});
  }
  for(let k=1;k<soils.length;k++){
    option[k].sort((a,b)=>b.weight-a.weight);
    option[k]=option[k].slice(0,Math.min(option[k].length,400));
    for(const p of option[k]){
      const gap=roadDistance(map,p);
      p.weight+=gap>50?(.95-Math.min(600,Math.abs(gap-160))/720):-.85;
    }
  }
  for(let n=0;n<goal;n++){
    const k=1+n%5;
    const candidates=option[k].filter(p=>fields.every(f=>Math.hypot(p.x-f.x,p.y-f.y)>104));
    candidates.sort((a,b)=>b.weight-a.weight);
    const p=candidates[0];
    if(p)fields.push({x:p.x,y:p.y,soil:p.soil,group:p.group,index:p.index,radius:95});
  }
  return {cols,rows,soil,material,elevation,groups,groupsAt,fields,counts};
}

export function cellIndex(grid,x,y){
  return clamp(Math.floor(y/CELL),0,grid.rows-1)*grid.cols+clamp(Math.floor(x/CELL),0,grid.cols-1);
}
export const atSoil=(map,p)=>soils[map.geology.soil[cellIndex(map.geology,p.x,p.y)]];
export const groupAt=(map,p)=>map.geology.groups[map.geology.groupsAt[cellIndex(map.geology,p.x,p.y)]];
export function materialCell(grid,x,y){
  return grid.material[clamp(y,0,grid.rows-1)*grid.cols+clamp(x,0,grid.cols-1)];
}
