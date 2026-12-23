// Composición del mundo por materiales y transiciones de cuatro vértices.
// Todas las piezas son las hojas RGBA generadas con docs/alisios/planeta/tiles.cpp.
import {CELL,materialCell,valueNoise} from "./geologia.js";
import {sectors,reliefStrength} from "./mapas.js";
import {bound,hash,makeCanvas,oval,cell} from "./pintura.js";
const TILE=96,CHUNK=CELL*12;
export const staticFamilies=50,animationFamilies=25,variants=10;

// Pirámides de textura que se filtran por mitades. Al ver todo el planeta
// la arena conserva sus formas y tonos, sin alias de los detalles diminutos.
const mipCache=new WeakMap();
function mip(im,level){
  if(!im||!level)return im;
  if(!mipCache.has(im))mipCache.set(im,[im]);
  const stages=mipCache.get(im);
  while(stages.length<=level){
    const prev=stages.at(-1),canvas=makeCanvas(prev.width/2,prev.height/2);
    const ctx=canvas.getContext("2d");ctx.imageSmoothingQuality="high";
    ctx.drawImage(prev,0,0,canvas.width,canvas.height);stages.push(canvas);
  }
  return stages[level];
}
export function scaledArt(c,images,worldSize=CELL){
  const tr=c.getTransform(),scale=Math.sqrt(Math.abs(tr.a*tr.d-tr.b*tr.c));
  const pixels=Math.max(1,worldSize*scale);
  const level=im=>im?.width?bound(Math.floor(Math.log2((im.width/10)/pixels)),0,4):0;
  return {...images,tiles:images.tiles?.map(im=>mip(im,level(im))),animated:mip(images.animated,level(images.animated))};
}
export function staticTile(c,images,type,variant,x,y,w,h=w){
  const im=images.tiles?.[Math.floor(type/10)];
  if(!im?.width)return false;
  const row=type%10,col=variant%10,size=im.width/10;
  c.drawImage(im,col*size,row*size,size,size,x,y,w,h);
  return true;
}
export function animatedTile(c,images,type,time,x,y,w,h=w){
  const im=images.animated;
  if(!im?.width)return false;
  const frame=((Math.floor(time)%10)+10)%10,size=im.width/10;
  c.drawImage(im,frame*size,type*size,size,size,x,y,w,h);
  return true;
}
export const allTilesReady=images=>images.tiles?.length===5&&images.tiles.every(Boolean);

export function roadProximity(map){
  const {cols,rows}=map.geology,nearRoad=new Uint8Array(cols*rows);
  const mark=p=>{
    const col=Math.floor(p.x/CELL),row=Math.floor(p.y/CELL);
    for(let y=Math.max(0,row-3);y<Math.min(rows,row+4);y++)
      for(let x=Math.max(0,col-3);x<Math.min(cols,col+4);x++){
        const d=Math.hypot((x+.5)*CELL-p.x,(y+.5)*CELL-p.y);
        const i=y*cols+x,n=d<53?3:d<104?2:d<150?1:0;
        nearRoad[i]=Math.max(nearRoad[i],n);
      }
  };
  for(const lane of map.lanes)for(let i=1;i<lane.path.length;i++){
    const a=lane.path[i-1],b=lane.path[i],count=Math.max(1,Math.ceil((b.len-a.len)/27));
    for(let j=0;j<=count;j++)mark({x:a.x+(b.x-a.x)*j/count,y:a.y+(b.y-a.y)*j/count});
  }
  const code=(x,y)=>nearRoad[bound(y,0,rows-1)*cols+bound(x,0,cols-1)];
  return {code,at:p=>code(Math.floor(p.x/CELL),Math.floor(p.y/CELL))};
}
function restoreMaterial(map,x,y,tier){
  const grid=map.geology,m=materialCell(grid,x,y);
  if(!tier||m===5||m===8||m===12||m===9||m===14)return m;
  const noise=valueNoise(x*.12,y*.12,7319+map.id*513)*.75+valueNoise(x*.43,y*.43,8131+map.id*619)*.25;
  // La recuperación avanza siguiendo corredores de humedad del mapa, sin
  // revelar un patrón de cuadrados. Mantiene los tipos de terreno jugables.
  if(m===4&&tier>=3)return 4;
  if(m===11||m===10)return tier>=3&&noise>.54?6:m;
  const affinity=m===6||m===7?.18:0;
  return noise+affinity>.95-tier*.18?15:m;
}
const seedCell=(map,x,y)=>Math.imul(x+517,73856093)^Math.imul(y+197,19349663)^Math.imul(map.id+1,83492791);
const variation=(seed,k=0)=>Math.floor(hash(seed+Math.imul(k,18371))*10);
function transitionTile(scene,images,type,variant,mask,pattern){
  const size=images.tiles[0].width/10,key=[type,variant,mask,pattern,size].join("/");
  let im=scene.transitions.get(key);
  if(im){
    scene.transitions.delete(key);scene.transitions.set(key,im);return im;
  }
  im=makeCanvas(size,size);
  const c=im.getContext("2d");
  staticTile(c,images,type,variant,0,0,size);
  c.globalCompositeOperation="destination-in";
  staticTile(c,images,15+mask,pattern,0,0,size);
  c.globalCompositeOperation="source-over";
  scene.transitions.set(key,im);
  if(scene.transitions.size>460){
    const first=scene.transitions.keys().next().value,old=scene.transitions.get(first);
    scene.transitions.delete(first);old.width=old.height=0;
  }
  return im;
}
function drawMaterialTile(c,map,images,scene,x,y,tier,ready){
  // Posiciones de los centros vecinos: esquina superior izquierda, superior
  // derecha, inferior derecha, inferior izquierda. Cada cuadrante tiene el
  // mismo material que consulta la lógica de construcción.
  const corners=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
  const types=corners.map(([a,b])=>restoreMaterial(map,a,b,tier)),masks=new Map();
  for(let k=0;k<4;k++)masks.set(types[k],(masks.get(types[k])||0)|(1<<k));
  const pop=n=>Number(!!(n&1))+Number(!!(n&2))+Number(!!(n&4))+Number(!!(n&8));
  const order=[...masks].sort((a,b)=>pop(b[1])-pop(a[1])||a[0]-b[0]),seed=seedCell(map,x,y);
  const u=(x+.5)*CELL,v=(y+.5)*CELL;
  if(ready){
    staticTile(c,images,order[0][0],variation(seed,order[0][0]),u,v,CELL+.16);
    for(const [type,mask] of order.slice(1)){
      const im=transitionTile(scene,images,type,variation(seed,type),mask,variation(seed,mask));
      c.drawImage(im,u,v,CELL+.16,CELL+.16);
    }
    // Las formas de depósito 15 y 16 se emplean además como detalles de
    // superficie: una zona uniforme tiene pequeñas vetas y surcos continuos.
    if(order.length===1&&hash(seed+436)<.019){
      c.save();c.globalAlpha=.20;staticTile(c,images,30,variation(seed,11),u,v,CELL);c.restore();
    }
  }else{
    const base=sectors[map.sector].hue;
    const colors=[base[1],base[0],base[1],base[2],base[4],base[3],"#514b35","#637747",base[2],base[5],
      base[5],"#352c29","#8582a2",base[2],"#49443d","#749152"];
    c.fillStyle=colors[order[0][0]];c.fillRect(u,v,CELL+.2,CELL+.2);
  }
}
function drawDetail(c,map,images,scene,x,y,tier){
  const seed=seedCell(map,x,y),p={x:(x+.5)*CELL,y:(y+.5)*CELL},road=scene.proximity.code(x,y);
  const grid=map.geology,material=restoreMaterial(map,x,y,tier);
  const density=hash(seed+76213),v=variation(seed,32);
  if(road===3||material===5)return;
  let type;
  if(material===4){if(density>.15)return;type=35;}
  else if(road===2&&density<.52)type=density<.22?37:38;
  else if(material===7||material===15){if(density>.44)return;type=density<.29?33:39;}
  else if(material===9||material===12||material===10){if(density>.38)return;type=density<.22?34:32;}
  else if(material===13||map.sector===5){if(density>.42)return;type=density<.19?36:38;}
  else{
    const vegetation=material===6||tier>1&&density<.08;
    if(density>(material===8?.5:.25))return;
    type=vegetation?39:density<.08?36:32;
  }
  const scale=CELL*(.65+hash(seed+19)*.80),x0=p.x+(hash(seed+37)-.5)*13,y0=p.y+(hash(seed+67)-.5)*12;
  c.save();c.globalAlpha=.82+hash(seed+938)*.18;staticTile(c,images,type,v,x0-scale/2,y0-scale/2,scale);
  c.restore();
  // Afloramientos escalonados en los cambios de elevación. El mapa completo
  // adquiere crestas y barrancas en vez de islas de terreno circulares.
  const ix=y*grid.cols+x;
  if(material===8&&road===0&&grid.elevation[ix]>.53&&
    grid.elevation[ix+grid.cols]!=null&&grid.elevation[ix]-grid.elevation[ix+grid.cols]>.105){
    const span=58+hash(seed+783)*28;
    oval(c,p.x+7,p.y+19,span*.43,span*.14,"#1d172a55");
    staticTile(c,images,40,v,p.x-span*.52,p.y-span*.62,span);
  }
  if((material===4||material===10||material===11)&&hash(seed+87)<.21){
    c.save();c.globalAlpha=.19;
    staticTile(c,images,31,v,p.x-CELL*.58,p.y-CELL*.58,CELL*1.16);c.restore();
  }
}
function landLight(map,scene){
  if(scene.landLight)return scene.landLight;
  const {cols,rows,elevation}=map.geology,canvas=makeCanvas(cols,rows),g=canvas.getContext("2d");
  const image=g.createImageData(cols,rows);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const i=y*cols+x,prev=elevation[y*cols+Math.max(0,x-1)],above=elevation[Math.max(0,y-1)*cols+x];
    const relief=((elevation[i]-prev)*1.8+(elevation[i]-above)*2.5)*reliefStrength(map);
    const weathering=.67*valueNoise(x*.105,y*.105,map.id*839+2131)+.33*valueNoise(x*.24,y*.24,map.id*719+9821);
    const light=bound((weathering-.48)*.83-relief*1.55,-.68,.57);
    const palette=light<0?[36,32,40]:map.sector===3?[219,237,238]:map.sector===7?[195,178,222]:[234,206,163];
    image.data.set([...palette,Math.round(Math.abs(light)*165)],i*4);
  }
  g.putImageData(image,0,0);scene.landLight=canvas;return canvas;
}
// Contornos interpolados sobre la altura geológica. El borde iluminado y la
// cara en sombra reproducen una terraza de roca sin reservar otro lienzo 1:1.
function sculptRelief(map,scene){
  if(scene.relief)return scene.relief;
  const {cols,rows,elevation}=map.geology,factor=reliefStrength(map);
  const tile=7,canvas=makeCanvas(cols*tile,rows*tile),c=canvas.getContext("2d");
  if(factor<.45){scene.relief=canvas;return canvas;}
  const style=map.sector===3?["#365769","#c9f0fc"]:map.sector===7?["#301c50","#d9c5ff"]:map.sector===4?["#31202f","#dc9980"]:["#312820","#ead2a2"];
  const levels=[.40,.54,.68];
  for(const level of levels){
    c.beginPath();
    for(let y=0;y<rows-1;y++)for(let x=0;x<cols-1;x++){
      const i=y*cols+x,v=[elevation[i],elevation[i+1],elevation[i+cols+1],elevation[i+cols]],
        coords=[[x+.5,y+.5],[x+1.5,y+.5],[x+1.5,y+1.5],[x+.5,y+1.5]],crossings=[];
      if(Math.max(...v)-Math.min(...v)<.034)continue;
      for(let k=0;k<4;k++){
        const j=(k+1)%4;
        if((v[k]<level)===(v[j]<level))continue;
        const t=(level-v[k])/(v[j]-v[k]);
        crossings.push([(coords[k][0]+(coords[j][0]-coords[k][0])*t)*tile,
          (coords[k][1]+(coords[j][1]-coords[k][1])*t)*tile]);
      }
      for(let k=0;k+1<crossings.length;k+=2){
        c.moveTo(...crossings[k]);c.lineTo(...crossings[k+1]);
      }
    }
    c.save();c.translate(1.3*factor,2.3*factor);c.lineJoin="round";c.lineCap="round";c.strokeStyle=style[0];c.globalAlpha=.30;c.lineWidth=4.5*factor;c.stroke();c.restore();
    c.globalAlpha=.19;c.strokeStyle=style[0];c.lineWidth=2.2*factor;c.stroke();
    c.globalAlpha=.25;c.strokeStyle=style[1];c.lineWidth=.7*factor;c.stroke();
  }
  c.globalAlpha=1;scene.relief=canvas;return canvas;
}
export function paintTiles(c,map,images,scene,bounds,clean=0){
  const grid=map.geology,tier=bound(Math.floor(clean/25),0,4),ready=allTilesReady(images);
  images=scaledArt(c,images);
  const x0=Math.max(-1,Math.floor(bounds.l/CELL-.5)-1),y0=Math.max(-1,Math.floor(bounds.t/CELL-.5)-1);
  const x1=Math.min(grid.cols,Math.ceil(bounds.r/CELL-.5)+1),y1=Math.min(grid.rows,Math.ceil(bounds.b/CELL-.5)+1);
  c.save();c.imageSmoothingQuality="high";c.beginPath();c.rect(0,0,map.width,map.height);c.clip();
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)drawMaterialTile(c,map,images,scene,x,y,tier,ready);
  if(ready){
    for(let y=Math.max(0,y0-1);y<Math.min(grid.rows,y1+1);y++)for(let x=Math.max(0,x0-1);x<Math.min(grid.cols,x1+1);x++)
      drawDetail(c,map,images,scene,x,y,tier);
    c.drawImage(landLight(map,scene),0,0,grid.cols*CELL,grid.rows*CELL);
    if(map.scale)c.drawImage(sculptRelief(map,scene),0,0,grid.cols*CELL,grid.rows*CELL);
  }
  c.restore();
}

// Pirámide de resolución. La vista general se compone una vez y los recuadros
// cercanos sólo aparecen al acercarse. El nivel superior conserva hasta dos
// píxeles por metro sin reservar un bitmap del mundo gigante.
export function terrainPainter(map,scene,paint){
  let overview=null,key="",lastClean=-1,overviewScale=0,used=0;
  const cache=new Map();
  const limit=()=>innerWidth<760?62*1024*1024:116*1024*1024;
  const full={l:0,t:0,r:map.width,b:map.height};
  function clear(){
    if(overview)overview.width=overview.height=0;
    overview=null;key="";lastClean=-1;
    for(const k of cache.values()){k.canvas.width=k.canvas.height=0;}
    cache.clear();used=0;
  }
  function render(bounds,scale,images,clean,vertical){
    const width=Math.max(1,Math.ceil((bounds.r-bounds.l)*scale)),height=Math.max(1,Math.ceil((bounds.b-bounds.t)*scale));
    const canvas=makeCanvas(width,height),g=canvas.getContext("2d",{alpha:false});
    g.scale(width/(bounds.r-bounds.l),height/(bounds.b-bounds.t));
    g.translate(-bounds.l,-bounds.t);
    paint(g,images,clean,vertical,bounds);
    return canvas;
  }
  function trim(){
    while(used>limit()&&cache.size>2){
      const id=cache.keys().next().value,record=cache.get(id);
      used-=record.canvas.width*record.canvas.height*4;record.canvas.width=record.canvas.height=0;cache.delete(id);
    }
  }
  function draw(c,images,clean,vertical,visibleBounds,ratio,quality,now){
    const ready=allTilesReady(images),stamp=[ready,images.tiles?.[0]?.width||0,!!images.ruins,!!images.objects,!!images.materials,images.landmarks?.width||0,images.detailReady,vertical,scene.buildingKey].join("/");
    const tier=Math.floor(clean/25);
    if(stamp!==key||tier!==lastClean||!overview){
      clear();key=stamp;lastClean=tier;
      overviewScale=Math.min(.61,1950/map.width,1400/map.height);
      overview=render(full,overviewScale,images,tier*25,vertical);
    }
    c.drawImage(overview,0,0,map.width,map.height);
    if(!ready||ratio<overviewScale*1.55)return;
    const level=ratio>2.2&&quality>.8?3:ratio>1.15&&quality>.73?2:1.16;
    let list=[];
    const {l,t,r,b}=visibleBounds;
    for(let j=Math.max(0,Math.floor(t/CHUNK));j<Math.min(Math.ceil(map.height/CHUNK),Math.ceil(b/CHUNK));j++){
      for(let i=Math.max(0,Math.floor(l/CHUNK));i<Math.min(Math.ceil(map.width/CHUNK),Math.ceil(r/CHUNK));i++){
        const bounds={l:i*CHUNK,t:j*CHUNK,r:Math.min(map.width,(i+1)*CHUNK),b:Math.min(map.height,(j+1)*CHUNK)};
        const id=[i,j,level].join("/");
        list.push({id,bounds,d:Math.hypot((bounds.l+bounds.r-l-r)/2,(bounds.t+bounds.b-t-b)/2)});
      }
    }
    list.sort((a,b)=>a.d-b.d);
    let rendered=0;
    for(const p of list){
      let rec=cache.get(p.id);
      if(!rec&&rendered<1){
        const canvas=render(p.bounds,level,images,tier*25,vertical);
        rec={canvas,last:now};cache.set(p.id,rec);used+=canvas.width*canvas.height*4;rendered++;
      }
      if(rec){
        cache.delete(p.id);cache.set(p.id,rec);rec.last=now;
        const b=p.bounds;c.drawImage(rec.canvas,b.l,b.t,b.r-b.l,b.b-b.t);
      }
    }
    trim();
  }
  return {draw,clear,get count(){return cache.size;},get overviewScale(){return overviewScale;},get overview(){return overview;}};
}
