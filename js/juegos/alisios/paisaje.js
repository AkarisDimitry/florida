// Terreno pictórico, relieves, vegetación articulada y maquinaria de cada carta.
import {W,H,dist,dice,roadDistance,altitudeAt} from "./mapas.js";
import {TAU,bound,mix,smooth,hash,path,polygon,oval,line,halo,makeCanvas,cell,flipbook,upright,drop} from "./pintura.js";
import {road,roadGeometry,roadMotion} from "./caminos.js";
import {atmosphere,weatherAt,windAt,lighting} from "./clima-alisios.js";
// El tablero se describe con piezas pequeñas y varias escalas de decorado.
// Las estaciones industriales se apoyan sobre la misma geología que las
// instalaciones del jugador. Sus tuberías y apoyos están horneados al terreno.
import {paintTiles,staticTile,animatedTile,roadProximity,terrainPainter,scaledArt} from "./tiles.js";
import {CELL,soils,valueNoise} from "./geologia.js";
export {oval,line,path,road};

const plantsBySector=[
  ["palm","agave","thorn","acacia"],["acacia","thicket","thorn","agave"],
  ["reeds","fern","thicket","acacia"],["fir","fern","thorn","dead"],
  ["dead","thorn","agave","acacia"],["dead","thorn","thicket","agave"],
  ["reeds","dead","agave","thorn"],["thorn","fir","agave","thicket"],
];
const industry={
  water:[0,2,11,14],rich:[2,1,14,5],wind:[12,5,7,15],kiln:[9,8,10,3],relay:[6,4,7,10],
  plain:[1,5,7,13]
};
export const movingDetail=[new Set([3,4,5,6]),new Set([4,5,6,7]),new Set([2,3,5,7]),new Set([0,1,5,7]),new Set([4,5,6,7]),new Set([3,4,5,6]),new Set([0,1,5,6]),new Set([1,3,4,7])];
const plantDetail=[[4,5,6,7],[7],[1,2,3,4,5],[0,1,2],[0,2,4],[0,2],[6,7],[5,6,7]];
const machineDetail=[[2,3],[4,5,6],[6,7],[5,6,7],[6,7],[3,4,5,6],[0,1,2,3,4,5],[3,4]];
const rockDetail=[[0,1],[0,1,2,3],[0,1,4],[2,3,4],[0,1,2,3,4],[0,1,2],[3,4,7],[0,1,2]];
function detailKind(p,sector){
  if(p.kind==="detail")return p.index;
  const plant=plants.has(p.kind)||p.kind==="animated"&&p.type>=20||p.kind==="tile"&&p.type===41;
  const machine=p.kind==="machineBig"||p.kind==="animated"||p.kind==="tile"&&p.type>=42&&p.type<=46;
  const sets=plant?plantDetail:machine?machineDetail:rockDetail;
  const list=sets[sector];return list[(p.index??p.type??p.variant)%list.length];
}
function detailPixels(c,size){const m=c.getTransform();return size*Math.sqrt(Math.abs(m.a*m.d-m.b*m.c));}

function buildLandscape(map){
  const grid=map.geology,proximity=roadProximity(map),rng=dice(193371+map.id*13973);
  const props=[],motion=[],complexes=[],buckets=new Map(),width=map.width,height=map.height;
  const bin=p=>[Math.floor(p.x/160),Math.floor(p.y/160)];
  function add(p,allowNear=false){
    const {x,y,size}=p;
    if(x<34||x>width-34||y<42||y>height-34||dist(p,map.end)<202||(!allowNear&&proximity.at(p)>1))return null;
    p={...p,id:props.length,phase:rng()*TAU,threshold:p.threshold||0,variant:p.variant??Math.floor(rng()*10)};
    const [bx,by]=bin(p);
    for(let a=bx-2;a<=bx+2;a++)for(let b=by-2;b<=by+2;b++)
      if((buckets.get(a+":"+b)||[]).some(q=>dist(p,q)<.32*(q.size+p.size)))return null;
    props.push(p);
    const key=bx+":"+by;
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(p);
    return p;
  }
  // Hitos volumétricos de cada bioma. Se asientan lejos de la vía y dejan
  // libre el espacio útil. Su altura coincide con la geología de su región.
  if(map.scale){
    const sizeBase=[270,340,235,345,370,325,245,375][map.sector];
    const candidates=[];
    for(let y=4;y<grid.rows-4;y+=3)for(let x=4;x<grid.cols-4;x+=3){
      const i=y*grid.cols+x,p={x:(x+.5)*CELL,y:(y+.5)*CELL},alt=altitudeAt(map,p);
      if(proximity.code(x,y)!==0)continue;
      const water=grid.soil[i]===1;
      if(water&&![2,6].includes(map.sector))continue;
      candidates.push({...p,score:hash(map.id*8111+i*177)+(map.sector===2||map.sector===6?water?.23:0:alt*.13)});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const limit=map.large?15:8;
    const placed=[];
    for(const p of candidates){
      if(placed.length>=limit)break;
      const size=Math.min(340,sizeBase*(.83+hash(map.id*799+p.x*13+p.y)*.41)*(map.large?1.13:1));
      if(roadDistance(map,p)<size*.49+82||placed.some(q=>dist(q,p)<(q.size+size)*.76))continue;
      const landmark=add({...p,kind:"landmark",index:(map.local+placed.length)%4,size},true);
      if(landmark){
        placed.push(landmark);
        if([1,2,4,7].includes(map.sector))motion.push({x:p.x,y:p.y-size*.28,kind:map.sector===2?"spores":"vent",
          type:map.sector===7?8:5+map.sector%3,size:size*.48,phase:rng()*TAU});
      }
    }
  }
  // El tipo y la escala de la instalación dependen de la veta que la abastece.
  // Grupos de máquinas, estaciones de bombeo, rieles y ruinas conectadas.
  for(const [i,field] of map.fields.entries()){
    if((i+map.sector)%3===2||field.soil==="water"&&rng()<.25)continue;
    const orientation=rng()*TAU,site={x:field.x,y:field.y,angle:orientation,members:[],pipes:[]};
    const set=industry[field.soil]||industry.plain;
    const reach=map.large?185:142;
    for(let j=0;j<3+(map.large?1:0);j++){
      const theta=orientation+j*Math.PI*.5,d=j?reach*.61+reach*.37*rng():12;
      const p={x:site.x+Math.cos(theta)*d,y:site.y+Math.sin(theta)*d,
        kind:"machineBig",index:set[(i+j)%set.length],size:105+rng()*68};
      if(j===3||(map.sector===5&&j===2)){p.kind="ruinBig";p.index=[0,4,5,7,9,10,13,14][(i+j)%8];p.size+=20;}
      const member=add(p);
      if(member)site.members.push(member);
    }
    if(site.members.length>=2){
      for(let j=1;j<site.members.length;j++){
        const a=site.members[j-1],b=site.members[j],elbow=rng()<.5?{x:a.x,y:b.y}:{x:b.x,y:a.y};
        site.pipes.push([a,elbow,b]);
      }
      site.radius=Math.max(...site.members.map(p=>dist(site,p)+p.size*.58))+16;
      complexes.push(site);
    }
  }
  for(let i=0;i<grid.soil.length;i++){
    const col=i%grid.cols,row=Math.floor(i/grid.cols),x=(col+.5)*CELL,y=(row+.5)*CELL;
    const code=grid.soil[i],soil=soils[code],n=hash(map.id*7919+i*877),near=proximity.code(col,row);
    const density=valueNoise(col*.2,row*.2,map.id*817+733);
    if(soil==="water"){
      if(n<.22&&near!==3)motion.push({x,y,kind:"surface",type:Math.floor(hash(i*813+map.id)*5),
        size:55+hash(i*191+17)*45,phase:rng()*TAU});
      continue;
    }
    if((soil==="kiln"||soil==="relay")&&n<.10&&near===0){
      motion.push({x,y,kind:"vent",type:soil==="relay"?8:5+(i%3),size:67+hash(i*119)*51,phase:rng()*TAU});
    }
    if(soil==="rich"&&n<.042&&near===0){
      motion.push({x,y,kind:"spores",type:9,size:64+hash(i*719)*43,phase:hash(i*331+map.id)*TAU});
    }
    if(near>1&&n>.035)continue;
    const p={x:x+(rng()-.5)*CELL*.45,y:y+(rng()-.5)*CELL*.45,size:46+rng()*63,threshold:0};
    const addDensity=(soil==="rich"?.16:soil==="wind"?.11:soil==="relay"?.10:soil==="kiln"?.075:.065)*(.55+density*.86);
    if(n>=addDensity){
      if(soil==="plain"&&n>.97&&near===0)add({ ...p,kind:plantsBySector[map.sector][i%4],size:75+rng()*64,threshold:43+rng()*44 });
      continue;
    }
    if(soil==="rich"||n<.019&&soil==="plain"){
      if(i%3===0)add({...p,kind:plantsBySector[map.sector][i%4],size:76+rng()*61});
      else add({...p,kind:"animated",type:20+(i%5),size:50+rng()*48});
    }else if(soil==="wind"||soil==="relay"){
      if(i%9===0)add({...p,kind:"machineBig",index:soil==="wind"?12:6,size:116+rng()*44});
      else add({...p,kind:"tile",type:i%4===0?44:40});
    }else if(soil==="kiln"){
      const roll=hash(i*13+153);
      if(roll<.35)add({...p,kind:"animated",type:15+(i%5),size:72+rng()*46});
      else add({...p,kind:"tile",type:roll<.7?45:40});
    }else{
      // En suelo seco quedan escombros sobre sus caminos, vehículos y ruinas
      // junto a los anteriores complejos, elementos vegetales más escasos.
      const family=42+(i%8);
      if(near===2)add({...p,kind:"tile",type:47+i%3,size:36+rng()*24},true);
      else if(i%5===0)add({...p,kind:"animated",type:10+Math.floor(hash(i*313+map.id*719+83)*10),size:87+rng()*44});
      else if(i%7===0)add({...p,kind:"ruinBig",index:i%16,size:114+rng()*58});
      else add({...p,kind:"tile",type:i%3===0?41:family});
    }
  }
  // Rellenar los espacios entre complejos, sin bloquear vías ni parcelas.
  // Los objetos grandes siguen siendo hitos separados y reconocibles.
  for(let i=0;i<grid.soil.length;i++){
    const col=i%grid.cols,row=Math.floor(i/grid.cols),n=hash(map.id*37781+i*239);
    if(proximity.code(col,row)>1||n>.20||soils[grid.soil[i]]==="water")continue;
    const x=(col+.5)*CELL,y=(row+.5)*CELL,index=Math.floor(hash(i*121+map.id*751)*8);
    add({x:x+(rng()-.5)*CELL*.5,y:y+(rng()-.5)*CELL*.5,kind:"detail",index,size:48+rng()*76,variant:Math.floor(hash(i*623+map.id)*32)});
  }
  return {props,motion,complexes,proximity};
}

export function inspectLandscape(scene,p){
  if(!p)return null;
  const hit=scene.props.filter(q=>!scene.occupied.has(q.id)&&dist(p,q)<Math.max(25,q.size*.34)).sort((a,b)=>dist(p,a)-dist(p,b))[0];
  if(!hit)return null;
  const vegetation=["palm","acacia","thicket","fir","fern","agave","dead","thorn","reeds"].includes(hit.kind);
  const name=hit.kind==="machineBig"?"Maquinaria abandonada":hit.kind==="ruinBig"||hit.kind==="landmark"?"Restos de la antigua colonia":vegetation?"Vegetación silvestre":"Elemento del terreno";
  return {...hit,name,text:vegetation?"La restauración de la pureza permite recuperar la vegetación de la región.":"Explorá las reservas cercanas y recuperá una instalación para potenciar las defensas."};
}
export function createLandscape(map,vertical=false){
  const environment={map,vertical,geometry:roadGeometry(map),...buildLandscape(map),impulses:new Map(),
    buildingKey:"",occupied:new Set(),transitions:new Map()};
  environment.painter=terrainPainter(map,environment,(g,images,clean,turn,bounds)=>
    ground(g,map,images,clean,turn,environment,bounds));
  return environment;
}
function foundation(c,scene,images,bounds){
  for(const [i,site] of scene.complexes.entries()){
    const r=site.radius;
    if(site.x+r<bounds.l||site.x-r>bounds.r||site.y+r<bounds.t||site.y-r>bounds.b)continue;
    const rim=Array.from({length:16},(_,j)=>{
      const a=j*TAU/16,radius=r*(.68+.17*Math.sin(j*2.2+i)+.11*hash(i*119+j*337));
      return {x:site.x+Math.cos(a)*radius,y:site.y+Math.sin(a)*radius*.72};
    });
    c.save();path(c,rim,true);c.clip();
    // Antigua losa erosionada construida con varias piezas del mismo bioma.
    for(let y=Math.floor((site.y-r)/CELL);y*CELL<site.y+r;y++){
      for(let x=Math.floor((site.x-r)/CELL);x*CELL<site.x+r;x++){
        c.globalAlpha=.27+.39*hash(i*274+x*127+y*31);
        staticTile(c,images,hash(i+x*149+y*311)>.65?14:13,Math.floor(hash(x*83+y*193+i)*10),
          x*CELL,y*CELL,CELL+.1);
      }
    }
    c.restore();
    for(const pipe of site.pipes){
      const pts=pipe.map(p=>({x:p.x,y:p.y+4}));
      c.save();c.lineJoin="round";c.lineCap="round";
      for(const [size,color] of [[16,"#211a186f"],[10,"#56443a"],[7,"#987258"],[2.6,"#ceb28a"]]){
        path(c,pts.map(p=>({x:p.x+(size===16?4:0),y:p.y+(size===16?6:size===2.6?-2:0)})));
        c.lineWidth=size;c.strokeStyle=color;c.stroke();
      }
      for(let j=1;j<pts.length;j++){
        const a=pts[j-1],b=pts[j],d=dist(a,b),count=Math.max(1,Math.floor(d/30));
        for(let k=1;k<count;k++){
          const x=mix(a.x,b.x,k/count),y=mix(a.y,b.y,k/count);
          c.save();c.translate(x,y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
          c.fillStyle="#3d3530";c.fillRect(-2.5,-6,5,12);
          c.fillStyle="#a88b61";c.fillRect(-2,-5,3,10);c.restore();
        }
      }
      c.restore();
    }
  }
}
export function prepareLandscape(scene,s){
  const key=s.buildings.map(b=>b.site).join(",");
  if(key===scene.buildingKey)return;
  scene.buildingKey=key;scene.occupied.clear();
  for(const p of scene.props)if(s.buildings.some(b=>dist(p,b)<p.size*.34+36))scene.occupied.add(p.id);
}
const fixedDetail=(p,sector)=>p.kind==="detail"&&!movingDetail[sector].has(p.index);
function staticProps(c,scene,images,bounds,vertical){
  images=scaledArt(c,images,82);
  const visible=scene.props.filter(p=>(p.kind==="tile"||p.kind==="ruinBig"||p.kind==="landmark"||fixedDetail(p,scene.map.sector))&&!scene.occupied.has(p.id)&&
    p.x+p.size>=bounds.l&&p.x-p.size<=bounds.r&&p.y+p.size>=bounds.t&&p.y-p.size<=bounds.b);
  visible.sort(vertical?(a,b)=>a.x-b.x:(a,b)=>a.y-b.y);
  for(const p of visible)upright(c,p,vertical,()=>{
    if(fixedDetail(p,scene.map.sector)){
      const im=images.detail?.(p.index,0,detailPixels(c,p.size*1.16));
      if(im)cell(c,im,p.variant%16,4,4,-p.size*.58,-p.size*.91,p.size*1.16,p.size*1.16);
    }else if(p.kind==="landmark"){
      oval(c,p.size*.22,p.size*.05,p.size*.52,p.size*.24,"#16202b65");
      cell(c,images.landmarks,p.index,2,2,-p.size*.50,-p.size*.88,p.size);
    }else if(p.kind==="ruinBig"){
      oval(c,p.size*.09,9,p.size*.39,p.size*.17,"#211b1b55");
      if(!cell(c,images.ruins,p.index,4,4,-p.size*.5,-p.size*.79,p.size))
        staticTile(c,images,47+p.index%3,p.variant,-p.size*.5,-p.size*.80,p.size);
    }else staticTile(c,images,p.type,p.variant,-p.size*.5,-p.size*.77,p.size);
  });
}
export function ground(c,map,art,clean=0,vertical=false,scene=null,bounds=null){
  const images=art||{},environment=scene||createLandscape(map,vertical);
  const visible=bounds||{l:0,t:0,r:map.width,b:map.height};
  c.save();c.imageSmoothingQuality="high";
  paintTiles(c,map,images,environment,visible,clean);
  foundation(c,environment,images,visible);
  road(c,map,false,environment.geometry,images,vertical,visible);
  staticProps(c,environment,images,visible,vertical);
  c.restore();
  return environment;
}

const plants=new Set(["palm","acacia","thicket","fir","fern","agave","dead","thorn","reeds"]);
function rotatedCell(c,im,i,x,y,w,h,angle=0){
  c.save();c.translate(x,y);c.rotate(angle);cell(c,im,i,4,3,-w*.5,-h*.5,w,h);c.restore();
}
function gear(c,x,y,r,t,aspect=.85,color="#a88457",spokes=8){
  c.save();c.translate(x,y);c.scale(1,aspect);c.rotate(t);
  oval(c,0,0,r+1,r+1,"#2e2927","#37291f",2);
  for(let i=0;i<spokes;i++){
    c.rotate(TAU/spokes);
    polygon(c,[{x:r*.66,y:-r*.24},{x:r*1.13,y:-r*.16},{x:r*1.13,y:r*.16},{x:r*.63,y:r*.23}],color,"#382e23",1);
    line(c,0,0,r*.78,0,"#baa275",Math.max(2,r*.20));
    line(c,r*.42,-r*.06,r*.74,-r*.04,"#e3c080",1.1);
  }
  oval(c,0,0,r*.71,r*.71,null,color,r*.14);
  oval(c,0,0,r*.24,r*.24,"#9c7448","#2e2824",2);
  oval(c,-r*.05,-r*.05,r*.08,r*.07,"#e5bc78");
  c.restore();
}
// Consta de raíz fija, articulación del tronco y copa en su punto de anclaje.
// Las distintas ramas responden con un desfase al viento y a una onda explosiva.
function plant(c,p,im,t,wind,impulse){
  const h=p.size,kind=p.kind;
  const flex=wind*(Math.sin(t*1.9+p.phase)*.047+Math.sin(t*4.1+p.phase*2)*.018)+impulse;
  oval(c,h*.15+flex*h*.6,0,h*.44,h*.16,"#191c195d");
  if(!im){
    line(c,0,0,flex*h,-h*.65,"#58442f",h*.09);
    oval(c,flex*h,-h*.59,h*.31,h*.24,"#5e6c3c","#443f2d",2);return;
  }
  if(kind==="palm"){
    c.save();c.rotate(flex*.27);
    cell(c,im,3,4,3,-h*.50,-h*.95,h,h);
    const tipX=h*.08,tipY=-h*.83;
    rotatedCell(c,im,2,tipX+flex*h*.22,tipY,h*1.13,h*.76,flex*1.55);
    c.restore();
  }else if(kind==="acacia"){
    c.save();c.rotate(flex*.23);
    cell(c,im,0,4,3,-h*.5,-h*.93,h,h);
    rotatedCell(c,im,1,-h*.09,-h*.76,h*.86,h*.48,flex*1.23);
    rotatedCell(c,im,1,h*.19,-h*.63,h*.45,h*.29,-flex*.68);
    c.restore();
  }else if(kind==="thicket"){
    c.save();c.rotate(flex*.22);
    cell(c,im,4,4,3,-h*.51,-h*.92,h,h);
    rotatedCell(c,im,5,-h*.12,-h*.65,h*.74,h*.63,-flex);
    rotatedCell(c,im,5,h*.20,-h*.77,h*.67,h*.54,flex*1.18);
    c.restore();
  }else if(kind==="fir"){
    c.save();c.rotate(flex*.18);
    cell(c,im,8,4,3,-h*.50,-h*.96,h,h);
    rotatedCell(c,im,10,0,-h*.59,h*.45,h*.30,flex*.88);
    c.restore();
  }else{
    const index={fern:10,agave:7,dead:9,thorn:11,reeds:6}[kind];
    c.save();c.rotate(flex*(kind==="dead"?.12:.64));
    cell(c,im,index,4,3,-h*.5,-h*.88,h,h);c.restore();
  }
}
function rotor(c,x,y,r,t){
  c.save();c.translate(x,y);c.scale(1,.81);c.rotate(t);
  for(let j=0;j<5;j++){
    c.rotate(TAU/5);
    polygon(c,[{x:r*.18,y:-r*.10},{x:r*.79,y:-r*.21},{x:r*1.01,y:-r*.09},{x:r*.82,y:r*.16},{x:r*.18,y:r*.12}],
      j%2?"#ab946d":"#775e47","#3c352e",1.5);
    line(c,r*.32,-r*.08,r*.86,-r*.06,"#daba83",1.5);
    line(c,r*.65,-r*.14,r*.77,r*.12,"#644f41",1.4);
  }
  oval(c,0,0,r*.23,r*.23,"#b17d48","#2c2525",2);
  oval(c,0,0,r*.11,r*.11,"#e5ca8d");
  c.restore();
}
function puff(c,im,x,y,s,phase,opacity=.78,detail=null,dark=false){
  if(!im)return;
  c.save();c.globalAlpha*=opacity;
  flipbook(c,im,(phase%1)*47,x,y,s,s);
  if(detail){
    c.globalAlpha*=Math.sin((phase%1)*Math.PI)*.72;
    cell(c,detail,dark?4:6,4,3,x-s*.51,y-s*.52,s*1.02,s*.98);
  }
  c.restore();
}
function bigMachine(c,p,images,t,wind,reduce){
  const size=p.size,index=p.index,clock=reduce?0:t+p.phase;
  oval(c,size*.12,9,size*.42,size*.17,"#211b1b66");
  if(!cell(c,images.machines,index,4,4,-size*.5,-size*.80,size,size)){
    staticTile(c,images,42+index%8,p.variant,-size*.5,-size*.8,size);return;
  }
  const phase=(clock*.22+p.phase)%1;
  const speed=clock*2;
  switch(index){
    case 0:
      gear(c,-size*.27,-size*.29,size*.10,speed,1,"#b58b57",9);
      line(c,-size*.27+Math.cos(speed)*size*.08,-size*.29+Math.sin(speed)*size*.08,
        size*.20,-size*.51-Math.sin(speed)*size*.04,"#b89b71",3);break;
    case 1:case 3:case 9:case 14:
      if(!reduce)for(let j=0;j<2;j++){
        const k=(phase+j*.5)%1;
        puff(c,index===9?images.smoke:images.steam,-size*.08+k*wind*25,-size*.67-k*34,size*(.32+k*.23),k,.62*(1-k));
      }
      if(index===9)halo(c,-size*.08,-size*.27,size*.14,"#ff9e3e",.34+.25*Math.sin(clock*5)**2);
      break;
    case 4:case 5:
      rotor(c,0,-size*.30,size*(index===5?.25:.18),clock*2.3);break;
    case 6:
      if(!reduce&&Math.sin(clock*4)>.23){
        const a={x:-size*.26,y:-size*.49},b={x:size*.27,y:-size*.43};
        line(c,a.x,a.y,-size*.07,-size*.37,"#c0afff",3);
        line(c,-size*.07,-size*.37,size*.02,-size*.52,"#eff5ff",2);
        line(c,size*.02,-size*.52,b.x,b.y,"#c0afff",3);
        halo(c,b.x,b.y,size*.07,"#c0b1ff",.8);
      }break;
    case 7:case 8:
      gear(c,-size*.24,-size*.25,size*.10,speed,1,"#a17c4e",9);break;
    case 10:case 11:
      line(c,-size*.20,-size*.34,size*.17+Math.sin(clock*2.8)*size*.06,-size*.34,"#c1aa7b",3.2);
      if(!reduce)puff(c,images.steam,size*.23,-size*.55,size*.37,phase,.52);break;
    case 12:
      rotor(c,-size*.10,-size*.58,size*.23,clock*(1.1+wind*.32));break;
    case 13:
      for(let j=0;j<5;j++){
        const k=(clock*.43+j*.2)%1;
        const x=mix(-size*.31,size*.25,k),y=mix(-size*.12,-size*.56,k);
        line(c,x-size*.08,y-size*.07,x+size*.08,y+size*.07,"#a5916c",2.1);
      }break;
    case 15:
      halo(c,size*.21,-size*.51,size*.06,"#ffd36e",.22+.63*Math.sin(clock*2.8)**4);break;
    case 2:
      halo(c,size*.28,-size*.34,size*.11,"#75e3c0",.15+.21*Math.sin(clock*2)**2);break;
  }
}
function landscapeMotion(c,scene,images,t,wind,visible,reduce,quality){
  for(const [i,p] of scene.motion.entries()){
    if(!visible(p,p.size)||quality<.68&&i%2)continue;
    c.save();
    c.globalAlpha=p.kind==="surface"?.68:.84;
    const frame=reduce?0:t*(p.kind==="surface"?5.6:7.1)+p.phase;
    // La animación superficial se ubica en celdas reales del cauce. El humo
    // de las fumarolas mantiene su orientación al rotar toda la carta.
    if(p.kind==="surface")animatedTile(c,images,p.type,frame,p.x-p.size/2,p.y-p.size/2,p.size);
    else upright(c,p,scene.vertical,()=>animatedTile(c,images,p.type,frame,-p.size/2,-p.size*.76,p.size));
    c.restore();
  }
}

export function disturbLandscape(scene,x,y,radius,now,force=1){
  for(const p of scene.props){
    const d=Math.hypot(x-p.x,y-p.y);
    if(d>radius+p.size*.3)continue;
    const value=force*Math.max(.13,1-d/(radius+p.size*.3));
    scene.impulses.set(p.id,{t:now,force:value,dir:x>p.x?-1:1});
  }
}
function paintLandscapeMotion(c,scene,s,images,t,weather,visible=()=>true,reduce=false,quality=1){
  const {map,vertical}=scene,wind=reduce?.22:windAt(weather,t);
  images=scaledArt(c,images,82);
  prepareLandscape(scene,s);
  landscapeMotion(c,scene,images,t,wind,visible,reduce,quality);
  const ordered=scene.props.filter(p=>p.kind!=="tile"&&p.kind!=="ruinBig"&&p.kind!=="landmark"&&!fixedDetail(p,map.sector)&&p.threshold<=s.clean&&!scene.occupied.has(p.id)&&visible(p,p.size+60));
  ordered.sort(vertical?(a,b)=>a.x-b.x:(a,b)=>a.y-b.y);
  for(const p of ordered){
    const i=scene.impulses.get(p.id),k=i?Math.max(0,t-i.t):0;
    const impulse=i&&k<2.5&&!reduce?i.dir*.34*i.force*Math.sin(k*9)*Math.exp(-k*2.3):0;
    if(i&&k>3)scene.impulses.delete(p.id);
    upright(c,p,vertical,()=>{
      if(images.detail&&(p.kind==="detail"||p.kind==="machineBig"&&p.variant%3===0||plants.has(p.kind)&&p.variant%2===0||p.kind==="animated"&&p.variant%2===0)){
        const sector=map.sector,kind=detailKind(p,sector);
        const moving=movingDetail[sector].has(kind);
        // Cada mapa carga una variante regional por objeto y cuatro subvariantes
        // por hoja. Las 32 variedades aparecen a lo largo de las expediciones.
        const bundle=moving?(map.local+kind+Math.floor(map.id/8))%8:0;
        const im=images.detail(kind,bundle,detailPixels(c,p.size*1.16));
        if(im){
          const frame=moving?(p.variant%4)*10+(reduce?0:Math.floor((t*(7+wind*.5)+p.phase*3)%10)):p.variant%16;
          cell(c,im,frame,moving?10:4,4,-p.size*.58,-p.size*.91,p.size*1.16,p.size*1.16);
          return;
        }
      }
      if(plants.has(p.kind)){
        plant(c,p,images.plants,t,wind,impulse);
        if(i&&k<2&&!reduce&&p.kind!=="dead"){
          for(let j=0;j<7;j++){
            const a=j*2.399+p.phase,dx=i.dir*k*28*i.force+Math.cos(a)*k*19;
            const h=Math.max(0,p.size*.65+35*k-32*k*k);
            const x=dx+wind*k*j*1.7,y=-h+Math.sin(a)*k*11;
            c.save();c.translate(x,y);c.rotate(j+k*8);c.globalAlpha=1-k*.5;
            oval(c,0,0,3.7,1.6,j%2?"#a3a05d":"#c1b27c");c.restore();
          }
        }
      }else if(p.kind==="machineBig")bigMachine(c,p,images,t,wind,reduce||quality<.61);
      else if(p.kind==="animated"){
        const frame=reduce?0:t*(p.type>=20?4.1+wind*.4:8)+p.phase;
        animatedTile(c,images,p.type,frame,-p.size*.5,-p.size*.77,p.size);
      }
    });
  }
  roadMotion(c,map,scene.geometry,t,weather,vertical,visible,images,reduce);
  if(s.clean>20&&!reduce){
    for(let i=0;i<Math.min(8,Math.floor(s.clean/9));i++){
      const x=(t*73+map.width+i*97)%(map.width+100)-50,y=map.height*.17+Math.sin(t*.71+i)*65+i*23;
      const k=Math.sin(t*9+i)*6;
      line(c,x-8,y-k,x,y,"#39322dbb",2);line(c,x,y,x+8,y-k,"#39322dbb",2);
    }
  }
}

// Las plantas y mecanismos conservan sus ciclos de diez cuadros. Cuando el
// mapa se ve completo, se prepara una capa transparente a la resolución del
// visor y se reutiliza entre cuadros. En acercamientos se pintan individualmente.
export function animateLandscape(c,scene,s,images,t,weather,visible=()=>true,reduce=false,quality=1){
  const tr=c.getTransform(),ratio=Math.sqrt(Math.abs(tr.a*tr.d-tr.b*tr.c)),map=scene.map;
  if(ratio>.85){
    if(scene.motionLayer){scene.motionLayer.width=scene.motionLayer.height=0;scene.motionLayer=null;}
    paintLandscapeMotion(c,scene,s,images,t,weather,visible,reduce,quality);return;
  }
  const scale=Math.min(.85,Math.max(.22,Math.ceil(ratio*10)/10),1800/map.width,1500/map.height);
  const w=Math.max(1,Math.ceil(map.width*scale)),h=Math.max(1,Math.ceil(map.height*scale));
  const tick=reduce?0:Math.floor(t*(quality<.65?7:10));
  const key=[scene.buildingKey,Math.floor(s.clean),images.detailReady,images.animated?.width||0,Math.round(scale*10),tick].join("/");
  if(!scene.motionLayer||scene.motionLayer.width!==w||scene.motionLayer.height!==h){
    if(scene.motionLayer)scene.motionLayer.width=scene.motionLayer.height=0;
    scene.motionLayer=makeCanvas(w,h);scene.motionKey="";
  }
  if(scene.motionKey!==key){
    const g=scene.motionLayer.getContext("2d");g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);
    g.scale(w/map.width,h/map.height);g.imageSmoothingQuality="high";
    paintLandscapeMotion(g,scene,s,images,t,weather,()=>true,reduce,quality);scene.motionKey=key;
  }
  c.drawImage(scene.motionLayer,0,0,map.width,map.height);
}

// El núcleo utiliza dos ilustraciones de gran detalle con piezas móviles superpuestas
// en las coordenadas de sus rodamientos, chimeneas, pistones y cristales.
export function sanctuary(c,p,t,life,clean,height=0,images={},opts={}){
  const tower=height>=3,im=tower?images.coreTower:images.core;
  const width=tower?355:375;
  const artHeight=im?width*im.height/im.width:width*.92;
  const vw=opts.w||W,vh=opts.h||H;
  const x=bound(p.x,width*.48+6,vw-width*.48-6);
  const y=bound(p.y,artHeight*.72+12,vh-artHeight*.24-10);
  const left=x-width/2,top=y-artHeight*.72;
  if(Math.hypot(x-p.x,y-p.y)>9){
    line(c,p.x,p.y,x,y,"#292727",82);
    line(c,p.x,p.y,x,y,"#6e5947",68);
    line(c,p.x,p.y,x,y,"#b4976c",2.5);
    oval(c,p.x,p.y,19,12,"#363531","#d4b67d",3);
  }
  oval(c,x+22,y+34,width*.48,width*.20,"#1c171971");
  oval(c,x+9,y+29,width*.43,width*.17,"#1a141a8c");
  if(im)c.drawImage(im,left,top,width,artHeight);
  else{
    oval(c,x,y,width*.43,width*.24,"#604d38","#d0a764",6);
    oval(c,x,y-70,width*.31,width*.28,"#477259","#bc9b64",8);
    rotor(c,x,y-10,38,t);
  }
  const at=(u,v)=>({x:left+u*width,y:top+v*artHeight});
  const bright=life<35?"#f24e23":clean>60?"#b7f45f":"#6ee8aa";
  const lightPosition=at(.50,tower?.27:.31);
  c.save();c.globalCompositeOperation="screen";
  halo(c,lightPosition.x,lightPosition.y,width*.34,bright,.18+.07*Math.sin(t*1.8),.85);
  const lamps=tower?[[.18,.49],[.81,.49],[.39,.75],[.61,.75],[.50,.87]]:[[.25,.27],[.75,.27],[.30,.42],[.70,.42],[.42,.75],[.58,.75],[.45,.85],[.55,.85]];
  for(const [i,[u,v]] of lamps.entries()){
    const q=at(u,v),blink=.45+.55*Math.pow(Math.max(0,Math.sin(t*(life<35?3.4:1.5)+i*1.7)),2);
    halo(c,q.x,q.y,13,life<35?"#ff4927":"#ffc170",blink*.65);
    oval(c,q.x,q.y,2.4,2.8,life<35?"#ffba7b":"#fff5b4");
  }
  c.restore();
  if(tower){
    const lift=at(.5,.52+.09*Math.sin(t*1.1));
    c.save();c.globalAlpha=.88;
    polygon(c,[{x:lift.x-width*.023,y:lift.y-8},{x:lift.x+width*.023,y:lift.y-8},
      {x:lift.x+width*.023,y:lift.y+8},{x:lift.x-width*.023,y:lift.y+8}],"#77816b","#382f27",2);
    line(c,lift.x-width*.02,lift.y-5,lift.x+width*.02,lift.y-5,"#d2b071",2);
    oval(c,lift.x,lift.y,2.7,2.8,"#eac575");c.restore();
    for(const [i,u] of [.28,.71].entries()){
      const q=at(u,.60);
      gear(c,q.x,q.y,width*.052,t*(i?2.9:-2.9),1.0,"#aa8859",10);
      const rod=at(i?.62:.38,.64);
      const force=(.5+.5*Math.sin(t*3.2+i*Math.PI))*18;
      line(c,rod.x,rod.y-20,rod.x,rod.y+13+force,"#372b26",13);
      line(c,rod.x-1,rod.y-16,rod.x-1,rod.y+8+force,"#cfb59b",6);
      line(c,rod.x+2,rod.y-8,rod.x+2,rod.y+force,"#f3e8ce",2);
    }
  }else{
    const q=at(.5,.706);
    rotor(c,q.x,q.y,width*.073,t*5.1);
    for(const [i,u] of [.386,.62].entries()){
      const a=at(u,.637),b=at(u+(i?.033:-.033),.766+.016*Math.sin(t*3+i));
      line(c,a.x,a.y,b.x,b.y,"#392b25",10);line(c,a.x,a.y,b.x,b.y,"#b7b1a0",5);
    }
  }
  if(!opts.reduce){
    const chimneys=tower?[[.724,.032],[.78,.06]]:[[.22,.05],[.255,.033],[.745,.035],[.78,.06]];
    for(const [i,[u,v]] of chimneys.entries()){
      const q=at(u,v);
      for(let j=0;j<3;j++){
        const k=(t*.34+i*.213+j/3)%1;
        puff(c,life<35?images.smoke:images.steam,q.x+18*k+Math.sin(k*5+i)*7,q.y-k*95,48+k*83,k,.62*(1-k),images.impacts,life<35);
      }
    }
    if(life<60){
      const q=at(.70,.73);
      flipbook(c,images.fire,(t*20)%20,q.x,q.y-30,82,101,5,4);
      puff(c,images.smoke,q.x+15,q.y-95,100,(t*.25)%1,.74);
      for(let j=0;j<8;j++){
        const k=(t*2.7+j*.13)%1,a=j*2.399;
        const px=q.x+Math.cos(a)*k*42,py=q.y-Math.sin(k*Math.PI*.8)*54;
        oval(c,px,py,2.7*(1-k)+.7,2.7*(1-k)+.7,"#ffb940");
      }
    }
  }
  if(life<55){
    const q=at(.46,.36);
    line(c,q.x-8,q.y-18,q.x+6,q.y-2,"#292a25",2.6);
    line(c,q.x+6,q.y-2,q.x-3,q.y+11,"#39322d",2.4);
    line(c,q.x+6,q.y-2,q.x+13,q.y+5,"#292a25",1.8);
  }
  if(life===0&&images.smoke)puff(c,images.smoke,x,y-100,width*1.15,(t*.25)%1,.9);
  const barY=bound(top+artHeight+11,16,vh-19),barW=131;
  c.fillStyle="#2d2624";c.fillRect(x-barW/2-5,barY-5,barW+10,19);
  c.strokeStyle="#b18954";c.lineWidth=2;c.strokeRect(x-barW/2-5,barY-5,barW+10,19);
  c.fillStyle=life>35?"#8ccda1":"#db5c39";c.fillRect(x-barW/2,barY,barW*life*.01,9);
  for(let i=1;i<8;i++)line(c,x-barW/2+i*barW/8,barY,x-barW/2+i*barW/8,barY+9,"#2e2929a6",2);
}

// Entrada histórica para miniaturas y las pruebas de paisaje que no tienen un tablero.
export function ambience(c,map,t,clean,weather,clock,vertical=false){
  const scene=createLandscape(map,vertical);
  animateLandscape(c,scene,{clean,buildings:[]},{},t,weather,()=>true);
  lighting(c,{clock,map:map.id},map.width,map.height,false);
  atmosphere(c,map,t,weather,map.width,map.height,{zoom:1},{},false);
}
export {weatherAt,lighting,atmosphere};
