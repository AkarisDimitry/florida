import {location,siteAt,soilTypes,spacing,joinRadius,groupAt,CELL,mapFor} from "./mapas.js";
import {createLandscape,inspectLandscape,movingDetail,prepareLandscape,animateLandscape,disturbLandscape,sanctuary,oval,line,road,weatherAt,lighting,atmosphere} from "./paisaje.js";
import {windAt,cloudShadows,sceneLights,stormClock} from "./clima-alisios.js";
import {combatEffects} from "./efectos.js";
import {flipbook,halo} from "./pintura.js";
import {ink,crew,towers,isTower,elements,compactPlans,compactPrototype} from "./catalogo.js";
import {deathId,impactId} from "./efectos-catalogo.js";
import {has,survivors,family,machines} from "./bestiario.js";
import {output,clamp,preview,blocked,components,canMerge,harvestForecast} from "./motor.js";
import {drawOpsGround,drawResourceSites,drawObjective,drawOpsSignals,stampOps} from "./operaciones-vista.js";
import {activeRoutes,effectiveSoil} from "./ingenieria.js";
import {resourceAt} from "./entorno.js";
import {networkFor} from "./logistica.js";
import {weakness} from "./operaciones.js";
import {modern,clanStyles} from "./identidad.js";
import {drawSignal} from "./senales.js";
import {buildIdentity,installationSignal,elementIcons} from "./construccion.js";

const tau=Math.PI*2, cream="#ffedbc", steel="#102830", red="#ff6342";
export const asset=f=>new URL("../../../img/alisios/"+f+((f.startsWith("orientacion/")||f.startsWith("inmersion/")&&!f.startsWith("inmersion/fabrica-"))?".avif":".webp"),import.meta.url).href;
const art=new Map();
const hdWeapons=new Set([0, 4, 5, 9, 10, 14, 15, 19, 20, 24, 26, 27, 28, 29, 31, 32, 33, 34, 36, 37, 38, 39, 41, 42, 43, 44, 46, 47, 48, 49, 50, 51, 54, 57, 58, 60, 61, 64, 67, 68, 70, 71, 74, 77, 78, 80, 81, 84, 87, 88, 90, 91, 94, 97, 98, 102, 103, 106, 109, 112, 113, 116, 119, 122, 123, 126, 129, 132, 133, 136, 139, 142, 143, 146, 149, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175]);
let compactUnits=false,touchBudget=false,moveWorker=null,movePending=0,moveUnsupported=false;
const compactable=k=>/^(identidad\/f\d-\d+|unidades\/[tej]\d+|ops5\/(?:boss|infra|objetivo|obra)-\d+|ops5\/boss-extra-\d+-[0-3]|inmersion\/(?:fabrica-\d-\d+|torre-\d+))$/.test(k);
const shortColumns=k=>/^identidad\/f/.test(k)||/^unidades\/t15[3-9]$/.test(k)||/^ops5\/(?:infra|obra|boss-extra)-/.test(k);
function image(k){
  if(compactUnits&&k.startsWith("inmersion/")&&!k.endsWith("-lod"))k+="-lod";
  let entry=art.get(k);
  if(!entry){entry={used:performance.now(),im:null,compact:null,busy:false};art.set(k,entry);}
  entry.used=performance.now();
  const small=compactUnits&&!k.endsWith("-lod")&&compactable(k);
  if(small&&entry.compact){entry.im=null;return entry.compact;}
  if(!entry.im){
    const im=new Image();im.decoding="async";im.src=asset(k);entry.im=im;
  }
  const im=entry.im;
  if(!im.complete||!im.naturalWidth)return entry.compact||null;
  if(small&&!entry.busy&&!entry.compactFailed){
    const cols=shortColumns(k)?8:16,target=64;
    const scale=Math.min(1,target/(im.naturalWidth/cols));
    if(scale<.9){
      entry.busy=true;
      // Cada unidad usa solo una celda en pantalla. Subir al compositor
      // la hoja completa a resolución de zoom alto consume memoria innecesaria.
      const rows=im.naturalHeight/(im.naturalWidth/cols);
      const width=target*cols,height=target*rows;
      const bitmap=typeof createImageBitmap==="function"?createImageBitmap(im,{resizeWidth:width,resizeHeight:height,resizeQuality:"high"}).catch(()=>null):Promise.resolve(null);
      bitmap.then(b=>{
        if(!b){
          const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
          const c=canvas.getContext("2d");c.imageSmoothingQuality="high";c.drawImage(im,0,0,width,height);b=canvas;
        }
        if(art.get(k)!==entry){b.close?.();return;}
        entry.compact=b;if(small)entry.im=null;entry.busy=false;
      }).catch(()=>{entry.busy=false;entry.compactFailed=true;});
      return im;
    }
  }
  return im;
}
function motionPage(key,page,group){
  const file=key+"-"+page+"-anim",name=file+"/"+group;
  let entry=art.get(name);
  if(entry?.compact){entry.used=performance.now();return entry.compact;}
  if(moveUnsupported||entry?.busy||entry?.compactFailed||movePending>=1)return null;
  const pages=[...art].filter(([k,v])=>k.includes("-anim/")&&v.compact).sort((a,b)=>a[1].used-b[1].used);
  const pageLimit=touchBudget?8:14;
  while(pages.length>=pageLimit){const [oldKey,old]=pages.shift();old.compact.close();art.delete(oldKey);}

  if(!moveWorker){
    try{
      moveWorker=new Worker(new URL("./marcha-worker.js",import.meta.url));
      moveWorker.onmessage=({data})=>{
        movePending=Math.max(0,movePending-1);
        if(data.unsupported)moveUnsupported=true;
        const loaded=art.get(data.key);
        if(!loaded){data.bitmap?.close();return;}
        loaded.busy=false;loaded.compact=data.bitmap||null;loaded.compactFailed=!data.bitmap;
        loaded.used=performance.now();
      };
      moveWorker.onerror=()=>{moveUnsupported=true;moveWorker?.terminate();moveWorker=null;movePending=0;};
    }catch{moveUnsupported=true;return null;}
  }
  entry={used:performance.now(),im:null,compact:null,busy:true};art.set(name,entry);movePending++;
  moveWorker.postMessage({key:name,url:asset(file),group});
  return null;
}
const artBytes=entry=>(entry.im?.naturalWidth||0)*(entry.im?.naturalHeight||0)*4+(entry.compact?.width||0)*(entry.compact?.height||0)*4;
function pruneArt(now){
  let bytes=0;for(const entry of art.values())bytes+=artBytes(entry);
  const limit=touchBudget?105*1024*1024:205*1024*1024;
  if(bytes<=limit)return;
  const old=[...art].sort((a,b)=>a[1].used-b[1].used);
  for(const [key,entry] of old){
    if(bytes<=limit)break;
    if(now-entry.used<(key.includes("-anim/")?2200:5000))continue;
    bytes-=artBytes(entry);entry.compact?.close?.();art.delete(key);
  }
}
export function release(){for(const entry of art.values())entry.compact?.close?.();art.clear();moveWorker?.terminate();moveWorker=null;movePending=0;moveUnsupported=false;}
function scenery(map){
  const detail=(kind,bundle,pixels=0)=>{
    const key="orientacion/terreno-"+map.sector+"-"+kind+"-"+bundle;
    const low=image(key+"-lod");
    return (pixels>92?image(key):null)||low;
  };
  const detailReady=Array.from({length:8},(_,kind)=>{
    const bundle=movingDetail[map.sector].has(kind)?(map.local+kind+Math.floor(map.id/8))%8:0;
    const key="orientacion/terreno-"+map.sector+"-"+kind+"-"+bundle;
    return Number(!!image(key+"-lod"))+2*Number(!!art.get(key)?.im?.naturalWidth);
  }).reduce((a,b)=>a+b,0);
  const landmarkKey="orientacion/relieve-"+map.sector;
  const landmarkLow=image(landmarkKey+"-lod");
  const landmarks=(!compactUnits?image(landmarkKey):null)||landmarkLow;
  const tile=k=>compactUnits?image(k+"-lod"):(image(k)||image(k+"-lod"));
  return {detailReady,detail,landmarks,
    tiles:Array.from({length:5},(_,i)=>tile("tiles/s"+map.sector+"-"+i)),
    animated:tile("tiles/a"+map.sector),materials:image("eriales/materiales"),
    machines:image("tiles/props-machines"),ruins:image("tiles/props-ruinas"),nature:image("tiles/props-naturaleza"),
    objects:image("eriales/objetos"),cloud:i=>image("simplicidad/nube-"+(i%5)+"-sombra"),plants:image("eriales/vegetacion"),
    core:map.end.z<3?image("eriales/central"):null,coreTower:map.end.z>=3?image("eriales/faro"):null,
    debris:image("efectos/restos"),fallen:image("efectos/caidos"),impacts:image("efectos/impactos"),
    explosion:image("efectos/explosion"),fire:image("fx4/fire"),smoke:image("efectos/humo"),
    steam:image("efectos/vapor"),dust:image("fx4/dust"),water:image("efectos/agua"),
    burst:(theme,variant)=>image("inmersion/explosion-"+theme+"-"+variant),fx:(kind,id)=>image("fx4/"+kind+"-"+id)
  };
}
const sheet=e=>e.boss==null?"e"+e.model:"j"+e.boss;
function stamp(c,k,x,y,size,d,row){
  const im=image("unidades/"+k);
  if(!im){oval(c,x,y,size*.24,size*.2,k[0]==="t"?steel:red,cream,3);return;}
  const dirs=k[0]==="t"&&+k.slice(1)>=153&&+k.slice(1)<=159?8:16,w=im.width/dirs;
  const direction=((Math.round(d*dirs/16)%dirs)+dirs)%dirs;
  c.drawImage(im,direction*w,row*w,w,w,x-size/2,y-size/2,size,size);
}
function label(c,x,y,msg,col=cream,size=17){
  c.font="800 "+size+"px system-ui";c.textAlign="center";c.textBaseline="middle";
  c.lineWidth=5;c.lineJoin="round";c.strokeStyle="#11232f";c.strokeText(msg,x,y);
  c.fillStyle=col;c.fillText(msg,x,y);
}
function drawTower(c,s,b,{x,y},t,turn,selected,condition){
  const clan=crew[s.players[b.owner].pilot].faction,color=ink[clan];
  const offline=b.outage>s.clock||condition?.warning&&towers[b.type]?.reward,col=b.stun||offline?red:b.on?color:"#a1a1a1",parts=components(b),count=parts.length;
  const elevation=modern(s)?(b.altitude||0):0;
  if(elevation){
    // Pedestal y cara de roca visibles incluso en las terrazas de zoom bajo.
    const h=elevation*10,shade=clanStyles[clan].line;
    oval(c,x+8,y+18,37,16,"#131a205e");
    c.fillStyle="#404849";c.fillRect(x-29,y-h,58,h+9);
    line(c,x-29,y-h,x-29,y+9,"#b6a581",3);
    line(c,x+27,y-h,x+27,y+9,"#242d34",6);
    for(let n=1;n<=elevation;n++)line(c,x-27,y+10-n*10,x+27,y+10-n*10,"#201f25a0",1.7);
    oval(c,x,y-h,34,15,"#344d49",shade,2);
    y-=h;
  }
  if(b.gantry){
    for(const i of [-1,1])line(c,x+31*i,y+8,x+31*i,y+32,steel,7);
    line(c,x-35,y+22,x+35,y+22,cream,8);y-=8;
  }
  const r=32+8*(count-1);
  oval(c,x,y+9,r,19,"#19201ec0",selected?"white":col,selected?5:3);
  if(b.lv>=4||count>1){
    c.save();c.translate(x,y+8);c.scale(1,.55);c.rotate(t*.6);
    c.setLineDash([8,6]);oval(c,0,0,r+4,r+4,null,b.lv===10?"#ffd264":col,4);c.restore();
  }
  const mounts=count===1?[[0,0]]:count===2?[[-21,0],[21,0]]:[[0,-26],[-24,8],[24,8]];
  c.save();if(!b.on||offline)c.globalAlpha=.53;
  for(const [i,h] of parts.entries()){
    const age=s.clock-h.last,idle=s.phase==="plan"||age>36;
    const dir=h.work!=null?(b.site%16):idle?Math.round(Math.sin(.78*t+b.site+i)*3)+b.site+i*6:h.dir;
    const phase=t*(2+h.type%5*.64)+b.site+i;
    const pose=!idle&&age<6?4+Math.floor(age*2/3):(Math.floor(phase*2)&3);
    const [u,v]=mounts[i],xx=x+u,yy=y+v;
    if(count>1){
      line(c,x,y+12,xx,yy,steel,21);
      line(c,x,y+12,xx,yy,ink[towers[h.type].el],8);
      oval(c,xx,yy+3,22,12,steel,ink[towers[h.type].el],3);
    }
    const size=(count===1?98:72)+h.lv*1.4;
    if(modern(s)&&h.work!=null){
      const frame=!b.on||offline?0:Math.floor(t*13)%16;
      if(![157,159].includes(h.type)){
        const key="inmersion/fabrica-"+clan+"-"+h.type;
        if(stampOps(c,image,key+"-base",xx,yy-9,size+5,dir+turn,0,16)){
          if(b.on&&!offline)stampOps(c,image,key+"-ciclo",xx,yy-9,size+5,dir+turn,frame,16);
          continue;
        }
      }
      if(!stampOps(c,image,"identidad/f"+clan+"-"+h.type,xx,yy-9,size+5,dir+turn,0,8))stamp(c,"t"+h.type,xx,yy-9,size,dir+turn,pose);
    }else if(h.work>=3&&h.lv>=3)stampOps(c,image,"ops5/infra-"+h.type,xx,yy-9,size,dir+turn,pose,8);
    else{
      const frame=!idle&&age<9?4+Math.floor(age*1.2):Math.floor(phase*2)%4;
      if(hdWeapons.has(h.type)){
        if(!stampOps(c,image,"inmersion/torre-"+h.type,xx,yy-9,size,dir+turn,Math.min(15,frame),16))
          stampOps(c,image,"fichas/t"+h.type,xx,yy-9,size,dir+turn,0,16);
      }else stamp(c,"t"+h.type,xx,yy-9,size,dir+turn,pose);
    }
    if(!idle&&age<4){
      const a=(dir+turn)*tau/16;
      oval(c,xx+Math.cos(a)*27,yy-14+Math.sin(a)*24,13-2*age,10-age,"#fff7bb",ink[towers[h.type].el],4);
    }
  }
  c.restore();
  const badge=offline?"!":b.stun?"×":!b.on?"Ⅱ":b.jam?"!":b.lv===10?"★":b.lv;
  oval(c,x,y+26,14,13,steel,col,2);
  label(c,x,y+26,badge,col,16);
  if(s.players.length>1)label(c,x-31,y+21,"J"+(b.owner+1),col,15);
}
function drawEnemy(c,s,e,{x,y},t,turn,selected,images,reduce){
  const chief=e.boss!=null,air=has(e,"fly")||has(e,"glide")||has(e,"bomb");
  const squad=!chief&&family(e)==="human",size=chief?180:squad?144:Math.min(130,108+e.rank*2),r=size*.35;
  oval(c,x+7,y+13,r,r*.52,"#1c181b55");
  const tones={human:"#ffb17b",mutant:"#aadc75",diesel:"#e49de7"};
  oval(c,x,y+10,r*.87,r*.41,"#17161a83",selected?"#f8ebc4":chief?red:tones[family(e)],modern(s)?2.5:3);
  y-=air?14+Math.sin(4*t+e.id)*4:3;
  if(e.hidden)c.globalAlpha=.36;
  if(!reduce&&!e.freeze&&!e.stun){
    const a=(e.dir+turn)*tau/16,kind=family(e);
    const n=chief?3:squad?1:2;
    for(let i=0;i<n;i++){
      const k=(e.age*.025+i/n)%1;
      const u=x-Math.cos(a)*(r*.62+k*30),v=y-Math.sin(a)*(r*.62+k*30)-k*8;
      c.save();c.globalAlpha=.43*(1-k);
      flipbook(c,images.dust,k*19,u,v,24+k*46,19+k*28,5,4);c.restore();
    }
    if(kind==="diesel"&&e.hp<e.max*.54){
      const k=(t*.8+e.id*.193)%1;
      c.save();c.globalAlpha=(1-k)*.65;
      flipbook(c,images.smoke,k*47,x+Math.sin(e.id)*7+k*20,y-32-k*31,38+k*39);c.restore();
      if(e.hp<e.max*.23&&Math.sin(t*13+e.id)>.36)flipbook(c,images.fire,(t*20+e.id)%20,x-5,y-15,29,40,5,4);
    }
  }
  const pose=e.stun||e.freeze?0:Math.floor(e.progress*104/(family(e)==="human"?64:104))%104;
  const unit=(x,y,size,step)=>{
    const key="orientacion/e"+e.model,frame=step%104;
    if(!compactUnits){
      const page=Math.floor(frame/26),row=frame%26,dir=((e.dir+turn)%16+16)%16,group=Math.floor(dir/2),atlas=motionPage(key,page,group);
      if(atlas){
        stampOps(c,()=>atlas,key,x,y,size,(dir%2)*8,row,2);
        if(row>=20)motionPage(key,(page+1)%4,group);
        return;
      }
      if(moveUnsupported&&stampOps(c,image,key+"-hd",x,y,size,e.dir+turn,Math.floor(frame/8)))return;
    }
    if(stampOps(c,image,key+"-lod",x,y,size,e.dir+turn,Math.floor(frame/4)))return;
    stampOps(c,image,key+"-ficha",x,y,size,e.dir+turn,0,16);
  };
  if(squad){
    const a=(e.dir+turn)*tau/16;
    const spots=[[16,0],[-8,24],[-8,-24],[-36,12],[-36,-12]].slice(0,survivors(e));
    const group=spots.map(([u,v],i)=>({i,x:x+u*Math.cos(a)-v*Math.sin(a),y:y+u*Math.sin(a)+v*Math.cos(a)}));
    for(const p of group.sort((a,b)=>a.y-b.y))
      unit(p.x,p.y,72,(pose+39*p.i)%104);
  }else if(chief){
    const bossPose=Math.floor(pose*16/104),key="orientacion/j"+e.boss+"-"+(e.bossStage||0);
    if(!(!compactUnits&&stampOps(c,image,key,x,y,size*1.08,e.dir+turn,bossPose))&&!stampOps(c,image,key+"-lod",x,y,size*1.08,e.dir+turn,bossPose))
      stampOps(c,image,key+"-ficha",x,y,size*1.08,e.dir+turn,0);
  }else unit(x,y,size,pose);
  c.globalAlpha=1;
  if(e.shield>0||e.guard){
    oval(c,x,y,r*1.14,r*.91,"#72dfff12",e.guard?"#e3c990":"#8db6cd",2);
    if(!reduce&&e.age%11<4)halo(c,x+8,y-11,r*.81,"#b3eaff",.16,.71);
  }
  if(e.rank>=2){
    for(let i=0;i<Math.min(4,Math.floor(e.rank/2));i++){
      const u=x-r*.75+i*7;
      line(c,u,y+16,u+3,y+22,"#382334",6);line(c,u,y+16,u+3,y+22,e.rank>=6?"#ffac43":"#f6ce9a",3);
    }
  }
}
function enemyTelemetry(c,s,e,{x,y},t){
  const chief=e.boss!=null,air=has(e,"fly")||has(e,"glide")||has(e,"bomb");
  const squad=family(e)==="human",r=(chief?180:squad?144:Math.min(130,108+e.rank*2))*.35;
  if(e.hidden)return;
  y-=air?14+Math.sin(4*t+e.id)*4:3;
  const top=y-r-9;
  c.fillStyle=steel;c.fillRect(x-r-2,top-2,r*2+4,10);
  c.fillStyle=chief?"#feab3d":red;c.fillRect(x-r,top,2*r*(e.hp/e.max),6);
  if(e.shield>0){c.fillStyle="#72dfff";c.fillRect(x-r,top-4,2*r*Math.min(1,e.shield/e.max),4);}
  if(e.stun||e.freeze)label(c,x,y,"✦",cream,25);
  if(chief){
    label(c,x,top-18,"FASE "+((e.bossStage||0)+1),ink[weakness(e)],18);
    if(e.stageCast>s.clock)oval(c,x,y,r*1.5,r*1.2,null,"#ff754d",4);
  }
  e.marks.forEach((v,i)=>{if(v>s.clock)oval(c,x-18+9*i,top+12,4,4,ink[i],steel);});
  if(modern(s)){
    const roles=[["fly","air"],["bomb","air"],["repair","repair"],["jam","radar"],["guard","shield"],["mirror","reflect"],["heavy","gear"],["thief","water"],["sealed","acid"],["split","swarm"],["revive","life"],["dig","root"],["sprint","speed"],["siege","blast"]];
    const type=roles.find(([k])=>has(e,k))?.[1]||({human:"swarm",mutant:"root",diesel:"gear"})[family(e)];
    if(e.shield>0||chief||e.guard||has(e,"repair")||has(e,"jam")||chief||e.rank>=3)drawSignal(c,e.shield>0?"shield":type,x+r+10,top+3,22,e.shield>0?"#9de6ff":chief?"#ffc38b":"#d9e6b8",t);
  }
}
function drawBuildingSignal(c,s,b,p,condition,t,scale,focused){
  const info=buildIdentity(b.type,s.rules),height=modern(s)?(b.altitude||0)*10:0,large=scale>.42||focused;
  const size=clamp(23,19/Math.max(.15,scale),55),y=p.y-height-48;
  drawSignal(c,condition.warning?condition.icon:info.icon,p.x,y,size,condition.warning?condition.color:info.color,t,condition.warning?"warning":"normal");
  if(s.rules>=8&&b.work==null&&compactPlans(s.players[b.owner].pilot,s.rules).slice(6).some(a=>a.id===b.type))
    drawSignal(c,"crown",p.x+size*.83,y-size*.60,size*.68,"#f2c96f",t,"normal");
  if(condition.warning||large){
    const els=b.work==null?[...new Set(components(b).map(h=>towers[h.type].el))]:[];
    for(let k=0;k<els.length;k++)drawSignal(c,elementIcons[els[k]],p.x+(k-(els.length-1)/2)*size*.75,y-size*.75,size*.67,ink[els[k]],t,"normal");
    if(b.work!=null&&info.output!==info.icon)drawSignal(c,info.output,p.x+size*.76,y,size*.66,info.color,t,"normal");
    if(condition.connected)drawSignal(c,"network",p.x-size*.79,y,size*.62,"#9ef1c7",t,"normal");
    if(s.rules<8&&b.work==null&&large&&info.type!==info.icon&&!condition.warning)drawSignal(c,info.type,p.x+size*.77,y,size*.64,info.color,t,"normal");
  }else if(b.work==null){
    // Dos píxeles de color bajo el pictograma preservan el elemento al alejarse.
    const els=[...new Set(components(b).map(h=>towers[h.type].el))],width=size*.68/els.length;
    for(const [j,el] of els.entries()){c.fillStyle=ink[el];c.fillRect(p.x-size*.34+j*width,y+size*.59,width,Math.max(3,size*.10));}
  }
}
export function thumbnail(c,map,transparent=false){
  const W=map.width,H=map.height;
  if(transparent===true)c.clearRect(0,0,W,H);
  else if(!transparent){c.fillStyle="#352b29";c.fillRect(0,0,W,H);}
  road(c,map,true);
  for(const lane of map.lanes)oval(c,lane.path[0].x,lane.path[0].y,32,32,red);
  oval(c,map.end.x,map.end.y,43,43,ink[2],cream,9);
}


export function battlefield(canvas,mini,mapId,select,sound,camera=null){
  const map=typeof mapId==="object"?mapId:mapFor({map:mapId}),W=map.width,H=map.height;
  // En pantallas amplias se evita la sincronización de centenares de
  // texturas de atlas con la memoria de la GPU. Las superficies táctiles
  // mantienen el compositor acelerado; ambos caminos usan las mismas capas.
  const touch=innerWidth<760||matchMedia("(pointer: coarse)").matches;
  const cpu=innerWidth>=1000&&!touch;
  compactUnits=true;touchBudget=touch;
  const c=canvas.getContext("2d",{alpha:false,willReadFrequently:cpu}),m=mini.getContext("2d");
  canvas.dataset.renderer=c.getContextAttributes?.().willReadFrequently?"cpu":"normal";
  mini.width=360;mini.height=216;
  const maxZoom=map.large?10:8;
  let fx=1,fy=1,vertical=false,w=W,h=H,zoom=1,cx=W/2,cy=H/2,down,hover,hoverProp,last=0,visited=-1;
  let wanted=1,tx=W/2,ty=H/2,lastMini=0,avgFrame=16.7,quality=touch?.86:1,resolution=touch?.90:1,lastQuality=0,lastReport=0,
    lastScenery=0,sceneImages=null,shakeN=0,shakeUntil=0,shakePower=0,shakeX=0,shakeY=0,lastSignals=0,signalFlows=null,signalGraph=null,focusKey=null,focusPoint=null;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scene=createLandscape(map,false);
  const effects=combatEffects(map,scene.geometry,sound,(x,y,r,t,force)=>disturbLandscape(scene,x,y,r,t,force),reduce);
  scenery(map);
  const pos=p=>vertical?{x:H-p.y,y:p.x}:p;
  const unpos=p=>vertical?{x:p.y,y:H-p.x}:p;
  const bounded=(x,y,z)=>({x:clamp(w/z/2,x,w-w/z/2),y:clamp(h/z/2,y,h-h/z/2)});
  function center(x,y,immediate=false){
    const p=bounded(x,y,wanted);tx=p.x;ty=p.y;
    if(immediate){cx=tx;cy=ty;}
  }
  function cameraZoom(value,anchor=null,screen=null,immediate=false){
    wanted=clamp(1,value,maxZoom);
    const a=anchor||{x:cx,y:cy},q=screen||{x:.5,y:.5};
    center(a.x-(q.x-.5)*w/wanted,a.y-(q.y-.5)*h/wanted);
    if(immediate||reduce){zoom=wanted;cx=tx;cy=ty;}
    mini.classList.toggle("active",wanted>1.003);
  }
  function resize(){
    const {clientWidth:a,clientHeight:b}=canvas.parentNode;
    const oldVertical=vertical,rotated=oldVertical!==(b>a);
    const from=p=>oldVertical?{x:p.y,y:H-p.x}:p;
    const old=from({x:cx,y:cy}),target=from({x:tx,y:ty});
    vertical=b>a;scene.vertical=vertical;
    w=vertical?H:W;h=vertical?W:H;
    const mw=vertical?216:360,mh=vertical?360:216;
    if(mini.width!==mw||mini.height!==mh){mini.width=mw;mini.height=mh;}
    mini.dataset.vertical=vertical?"yes":"no";lastMini=-1000;
    const maxDpr=Math.min(touch?1.75:2.25,Math.max(touch?1:1.25,devicePixelRatio),Math.sqrt(3024000/Math.max(1,a*b)));
    const dpr=Math.min(maxDpr,Math.max(1,maxDpr*resolution));
    const cw=Math.max(1,Math.round(a*dpr)),ch=Math.max(1,Math.round(b*dpr));
    canvas.style.width="100%";canvas.style.height="100%";
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
    fx=canvas.width/w;fy=canvas.height/h;
    if(!last){center(w/2,h/2,true);}
    else if(rotated){
      const o=pos(old),q=pos(target),b=bounded(o.x,o.y,zoom);
      cx=b.x;cy=b.y;center(q.x,q.y);
    }else{
      const b=bounded(cx,cy,zoom);cx=b.x;cy=b.y;center(tx,ty);
    }
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas.parentNode);resize();
  function fraction(ev){
    const rect=canvas.getBoundingClientRect();
    return {x:(ev.clientX-rect.left)/rect.width,y:(ev.clientY-rect.top)/rect.height};
  }
  function displayPoint(f,target=false){
    const z=target?wanted:zoom;
    return {x:(target?tx:cx)+(f.x-.5)*w/z,y:(target?ty:cy)+(f.y-.5)*h/z};
  }
  const point=ev=>{const p=displayPoint(fraction(ev));return unpos({x:p.x-shakeX/(fx*zoom),y:p.y-shakeY/(fy*zoom)});};
  const fingers=new Map();
  let pinch;
  const span=()=>{const [a,b]=fingers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);};
  const midpoint=()=>{
    const [a,b]=fingers.values();
    return fraction({clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2});
  };
  canvas.onpointerdown=ev=>{
    fingers.set(ev.pointerId,ev);canvas.setPointerCapture(ev.pointerId);
    if(fingers.size===2){
      const f=midpoint();
      pinch={zoom,gap:Math.max(1,span()),anchor:displayPoint(f)};
      down=null;return;
    }
    if(fingers.size>2)return;
    down={time:ev.timeStamp,x:ev.clientX,y:ev.clientY,cx,cy,moved:false};
  };
  canvas.onpointermove=ev=>{
    if(fingers.has(ev.pointerId))fingers.set(ev.pointerId,ev);
    if(pinch&&fingers.size===2){
      cameraZoom(pinch.zoom*span()/pinch.gap,pinch.anchor,midpoint(),true);
      return;
    }
    hover=point(ev);hoverProp=inspectLandscape(scene,hover);
    if(!down)return;
    if(Math.hypot(ev.clientX-down.x,ev.clientY-down.y)>5)down.moved=true;
    if(down.moved){
      wanted=zoom;
      center(down.cx+(down.x-ev.clientX)*w/canvas.clientWidth/zoom,
        down.cy+(down.y-ev.clientY)*h/canvas.clientHeight/zoom,true);
    }
  };
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerleave=()=>{hover=hoverProp=null;};
  canvas.onpointercancel=()=>{down=pinch=null;fingers.clear();};
  canvas.onpointerup=ev=>{
    fingers.delete(ev.pointerId);
    if(pinch){if(fingers.size<2)pinch=null;down=null;return;}
    if(down&&!down.moved&&Math.hypot(ev.clientX-down.x,ev.clientY-down.y)<10)
      select(point(ev),ev.timeStamp-down.time>=420,inspectLandscape(scene,point(ev)));
    down=hover=hoverProp=null;
  };
  canvas.onwheel=ev=>{
    ev.preventDefault();
    const f=fraction(ev),amount=ev.deltaY*(ev.deltaMode===1?17:ev.deltaMode===2?160:1);
    cameraZoom(wanted*Math.exp(-clamp(-240,amount,240)*.0023),displayPoint(f,true),f);
  };
  function miniSelect(ev){
    const r=mini.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const anchor={x:clamp(0,(ev.clientX-r.left)/r.width,1)*w,y:clamp(0,(ev.clientY-r.top)/r.height,1)*h};
    cameraZoom(Math.max(wanted,1.8),anchor);
  }
  mini.onpointerdown=ev=>{mini.setPointerCapture(ev.pointerId);miniSelect(ev);};
  mini.onpointermove=ev=>{if(ev.buttons||mini.hasPointerCapture(ev.pointerId))miniSelect(ev);};
  const slider=camera?.querySelector("input"),zoomText=camera?.querySelector("output");
  function syncCamera(delta){
    const moving=Math.abs(wanted-zoom)>.002||Math.hypot(tx-cx,ty-cy)>.75;
    if(moving){
      const a=reduce?1:1-Math.exp(-Math.max(0,Math.min(100,delta||16))*.013);
      zoom+=(wanted-zoom)*a;cx+=(tx-cx)*a;cy+=(ty-cy)*a;
      if(Math.abs(wanted-zoom)<.004)zoom=wanted;
      if(Math.hypot(tx-cx,ty-cy)<.8){cx=tx;cy=ty;}
      const b=bounded(cx,cy,zoom);cx=b.x;cy=b.y;
    }
    if(slider&&document.activeElement!==slider)slider.value=String(Math.round(Math.log(wanted)/Math.log(maxZoom)*100));
    if(zoomText)zoomText.textContent=Math.round(zoom*100)+" %";
    canvas.dataset.zoom=zoom.toFixed(3);
    return moving;
  }
  // Recortar sólo las unidades que pasan por debajo. La rampa propia y las
  // plataformas de construcción siguen visibles en ambos sentidos de la pantalla.
  function underpass(e,floor){
    for(const deck of scene.geometry.sections){
      if(floor>=deck.floor)continue;
      const box=deck.bounds,radius=100;
      if(e.x+radius<box.l||e.x-radius>box.r||e.y+radius<box.t||e.y-radius>box.b)continue;
      if(!deck.points.some(p=>Math.abs(p.x-e.x)<105&&Math.abs(p.y-e.y)<105&&
        (deck.lane!==e.lane||Math.abs(p.len-e.progress)>160)))continue;
      c.beginPath();c.rect(0,0,w,h);
      for(let i=0;i<deck.border.length;i++){
        const p=pos(deck.border[i]);
        if(i===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);
      }
      c.closePath();c.clip("evenodd");
    }
  }
  // El paisaje aprovecha el rectángulo completo. Se compensa la relación de aspecto en cada unidad.
  function sprite(p,render){
    const k=Math.sqrt(fy/fx);
    c.save();c.translate(p.x,p.y);c.scale(k,1/k);c.translate(-p.x,-p.y);render();c.restore();
  }
  function draw(s,ui,now){
    const delta=now-last;
    const cameraMoving=Math.abs(wanted-zoom)>.002||Math.hypot(tx-cx,ty-cy)>.75;
    if(delta<(s.phase==="battle"||effects.hasMotion()||cameraMoving?11:25))return;
    if(last)avgFrame=.93*avgFrame+.07*Math.min(delta,140);
    last=now;syncCamera(delta);
    if(now-lastQuality>1000){
      const busy=s.phase==="battle"||effects.hasMotion();
      if(avgFrame>47)quality=Math.max(.40,quality-.19);
      else if(avgFrame>(busy?31:49))quality=Math.max(.43,quality-.11);
      else if(avgFrame<(busy?21:38))quality=Math.min(1,quality+.06);
      // En pantallas de alta densidad, reducir también el área que debe mezclar
      // el Canvas cuando el rendimiento cae. La interfaz DOM queda nítida.
      let nextResolution=resolution;
      if(quality<.55||avgFrame>50)nextResolution=touch?.62:.67;
      else if(quality<.78&&resolution===1)nextResolution=.82;
      else if(quality>.94)nextResolution=1;
      else if(quality>.72&&resolution<=.67)nextResolution=.82;
      if(resolution!==nextResolution){resolution=nextResolution;resize();}
      lastQuality=now;pruneArt(now);
    }
    compactUnits=quality<.70||Math.max(fx,fy)*zoom*112<104||(touch&&zoom<2.5);
    const t=reduce?0:now*.001,turn=vertical?4:0,weather=weatherAt(s);
    if(!sceneImages||now-lastScenery>160){sceneImages=scenery(map);lastScenery=now;}
    const images=sceneImages;
    if(!reduce){
      const fresh=s.events.filter(f=>f.n>shakeN&&s.clock-f.t<35);shakeN=s.sequence;
      let force=0;
      for(const f of fresh){
        if(f.type==="death"&&f.boss!=null)force=Math.max(force,11);
        else if(f.type==="leak")force=Math.max(force,8);
        else if(f.type==="boss"||f.type==="incident"&&f.r>=160)force=Math.max(force,6);
        else if(f.type==="power")force=Math.max(force,5);
        else if(f.type==="splash"&&f.r>=123)force=Math.max(force,3.2);
      }
      if(force){shakeUntil=now+Math.min(690,260+force*32);shakePower=force;}
      const decay=Math.max(0,Math.min(1,(shakeUntil-now)/400)),storm=weather.sky===5&&stormClock(t,map.id).age<.40?1.8:0;
      shakeX=(Math.sin(now*.074)*decay*shakePower+Math.sin(t*19)*storm)*Math.min(2,devicePixelRatio);
      shakeY=(Math.sin(now*.102+.7)*decay*shakePower*.60+Math.cos(t*17)*storm*.6)*Math.min(2,devicePixelRatio);
    }
    if(now-lastSignals>100||signalFlows==null||signalGraph!==networkFor(s)){
      signalFlows=harvestForecast(s);signalGraph=networkFor(s);lastSignals=now;
    }
    if(s.wave!==visited){
      visited=s.wave;
      // La descarga completa asegura disponibilidad local. Decodificar
      // simultáneamente todos los atlas de una flota grande saturaría la RAM.
      const upcoming=[...s.enemies.slice(0,6),...s.queue.slice(0,6),...preview(s).slice(0,4)];
      if(s.rules>=7)for(const player of s.players){
        if(player.id!==ui.seat)continue;
        for(const weapon of [...compactPlans(player.pilot,s.rules),compactPrototype(player)].filter(Boolean))image((hdWeapons.has(weapon.id)?"inmersion/torre-":"unidades/t")+weapon.id);
        for(const type of [150,151,152,153]){const key="inmersion/fabrica-"+(player.pilot%5)+"-"+type;image(key+"-base");image(key+"-ciclo");}
      }
      for(const k of new Set(upcoming.filter(e=>e.boss==null).map(sheet)))image("orientacion/e"+k.slice(1)+"-lod");
      for(const id of new Set(upcoming.filter(e=>e.boss!=null).map(e=>e.boss)))image("orientacion/j"+id+"-0-lod");
      for(const k of new Set(upcoming.map(e=>deathId(e.model,e.boss))))image("fx4/death-"+k);
      for(const mode of new Set(s.buildings.filter(b=>b.work==null).flatMap(b=>components(b).map(h=>towers[h.type].mode)))){
        for(const heavy of [false,true])image("fx4/impact-"+impactId(mode,heavy));
      }
    }
    for(const e of s.enemies)if(e.boss!=null&&(e.bossStage||0)<3)image("orientacion/j"+e.boss+"-"+((e.bossStage||0)+1)+"-lod");
    const vw=w/zoom,vh=h/zoom,left=cx-vw/2,top=cy-vh/2,view={zoom,left,top};
    const bounds=vertical?{l:top,t:H-left-vw,r:top+vh,b:H-left}:{l:left,t:top,r:left+vw,b:top+vh};
    const visible=(p,r=75)=>{
      const q=pos(p);
      return q.x+r>=left&&q.y+r>=top&&q.x-r<=left+vw&&q.y-r<=top+vh;
    };
    effects.sync(s,now,images,quality,p=>clamp(-.8,(pos(p).x-cx)/(vw*.6),.8));
    if(now-lastReport>500){
      const info=effects.report();
      canvas.dataset.fps=Math.round(1000/avgFrame);
      canvas.dataset.particles=info.particles;canvas.dataset.scars=info.decals;
      canvas.dataset.fires=info.fires;canvas.dataset.quality=quality.toFixed(2);
      canvas.dataset.impacts=info.impacts;canvas.dataset.deaths=info.deaths;
      canvas.dataset.resisted=info.resisted;canvas.dataset.numbers=info.numbers;
      canvas.dataset.resolution=resolution.toFixed(2);canvas.dataset.shake=String(Math.round(Math.hypot(shakeX,shakeY)));
      lastReport=now;
    }
    c.setTransform(fx*zoom,0,0,fy*zoom,fx*(w/2-zoom*cx)+shakeX,fy*(h/2-zoom*cy)+shakeY);
    c.save();if(vertical){c.translate(H,0);c.rotate(Math.PI*.5);}
    prepareLandscape(scene,s);
    scene.painter.draw(c,images,s.clean,vertical,bounds,Math.sqrt(fx*fy)*zoom,quality,now);
    if(s.rules<7)cloudShadows(c,map,t,weather,visible,quality,reduce,images);
    canvas.dataset.tiles=scene.painter.count;
    canvas.dataset.heat=ui.heat||"none";canvas.dataset.network=String(networkFor(s).edges.length);
    canvas.dataset.works=String(s.ops?.terrain.length||0);canvas.dataset.objectives=String(s.ops?.objectives.length||0);
    canvas.dataset.bossStage=String(s.enemies.find(e=>e.boss!=null)?.bossStage??"");
    const hovered=hover&&resourceAt(s,hover);
    const hint=hovered?hovered.name+" · "+hovered.benefit:hoverProp?.name||"";
    if(canvas.title!==hint)canvas.title=hint;
    effects.drawDecals(c,bounds);
    drawOpsGround(c,s,ui,now,image,visible,images,signalFlows);
    animateLandscape(c,scene,s,images,t,weather,visible,reduce,quality);
    drawResourceSites(c,s,t,visible,images);
    const key=ui.site!=null?ui.site:hover;
    if(focusKey!==key){focusKey=key;focusPoint=ui.site!=null?siteAt(map,ui.site):hover&&location(map,hover);}
    const focus=focusPoint;
    const b=s.buildings.find(b=>b.site===ui.site);
    if(focus){
      const col=!b&&blocked(s,focus)?red:soilTypes[effectiveSoil(s,focus)].color;
      const area=groupAt(map,focus);
      if(area&&area.soil!=="plain"&&(ui.site!=null||ui.build!=null)){
        c.beginPath();
        for(const [x,y,u,v] of area.edges){
          if(Math.max(x,u)*CELL<bounds.l||Math.min(x,u)*CELL>bounds.r||Math.max(y,v)*CELL<bounds.t||Math.min(y,v)*CELL>bounds.b)continue;
          c.moveTo(x*CELL,y*CELL);c.lineTo(u*CELL,v*CELL);
        }
        c.setLineDash([12,7]);c.strokeStyle=soilTypes[area.soil].color+"bb";c.lineWidth=3;c.stroke();c.setLineDash([]);
      }
      oval(c,focus.x,focus.y,spacing/2,spacing/2,col+"22",col+"b0",3);
      if(!b)oval(c,focus.x,focus.y,8,8,cream,steel,3);
      if(b?.work===null||isTower(ui.build)){
        c.setLineDash([12,8]);oval(c,focus.x,focus.y,joinRadius,joinRadius,null,cream,3);c.setLineDash([]);
        for(const q of s.buildings)if(canMerge(b||{...focus,owner:ui.seat,heads:[],work:null},q)){
          line(c,q.x,q.y,focus.x,focus.y,"#173347",10);line(c,q.x,q.y,focus.x,focus.y,"#94ffed",5);
          oval(c,q.x,q.y,51,51,null,"#94ffed",5);
        }
      }
    }
    c.restore();
    if(s.rules>=7)cloudShadows(c,map,t,weather,visible,quality,reduce,images);
    atmosphere(c,map,t,weather,w,h,view,images,reduce,quality,"far");
    if(s.rules>=7){
      lighting(c,s,w,h,reduce);
      sceneLights(c,s,map,weather,t,pos,visible,quality,reduce);
    }
    const end=pos(map.end);
    if(visible(map.end,460))sprite(end,()=>sanctuary(c,end,t,s.life,s.clean,map.end.z,images,{w,h,reduce}));
    if(focus){
      const {x,y}=pos(focus);
      const r=b?.work===null?output(s,b).range:isTower(ui.build)?output(s,{...focus,type:ui.build,owner:ui.seat,site:focus.id,lv:1,tempo:0,sight:0,force:0}).range:0;
      if(r)oval(c,x,y,r,r,"#00ffe710","#d3fff3a8",2.5);
    }
    const buildings=s.buildings.filter(v=>visible(v,155)).sort(vertical?(a,b)=>a.x-b.x:(a,b)=>a.y-b.y);
    for(const tower of buildings){
      const point=pos(tower),condition=installationSignal(s,tower,signalFlows,signalGraph);sprite(point,()=>{
        drawTower(c,s,tower,point,t,turn,tower.site===ui.site,condition);
      });
    }
    for(const o of s.ops?.objectives||[])if(visible(o,155)){
      const p=pos(o);sprite(p,()=>drawObjective(c,s,o,p,t,turn,image));
    }
    const layers=[[],[],[],[],[],[]];
    for(const e of s.enemies)if(visible(e,e.boss!=null?210:100))layers[has(e,"fly")||has(e,"bomb")||has(e,"glide")?5:clamp(0,Math.floor(e.z+.44),4)].push(e);
    for(const [floor,units] of layers.entries()){
      units.sort(vertical?(a,b)=>a.x-b.x:(a,b)=>a.y-b.y);
      for(const e of units){
        const v=pos(e);
        c.save();if(floor<4)underpass(e,floor);
        sprite(v,()=>{
          drawEnemy(c,s,e,v,t,turn,ui.enemy===e.id,images,reduce);
        });
        c.restore();
      }
    }
    if(s.rules<7){lighting(c,s,w,h,reduce);sceneLights(c,s,map,weather,t,pos,visible,quality,reduce);}
    canvas.dataset.vertical=vertical?"yes":"no";
    effects.draw(c,now,pos,visible,windAt(weather,t),weather);
    drawOpsSignals(c,s,now,pos,image,visible,reduce);
    atmosphere(c,map,t,weather,w,h,view,images,reduce,quality,"front");
    const screenScale=Math.sqrt(fx*fy)*zoom/Math.max(1,devicePixelRatio);
    if(modern(s))for(const b of buildings){
      const p=pos(b),condition=installationSignal(s,b,signalFlows,signalGraph);
      sprite(p,()=>drawBuildingSignal(c,s,b,p,condition,t,screenScale,b.site===ui.site));
    }
    // La información de combate se dibuja sobre el humo. El paso superior
    // continúa ocultando las unidades que realmente pasan por debajo.
    for(const [floor,units] of layers.entries()){
      for(const e of units){
        const v=pos(e);
        c.save();if(floor<4)underpass(e,floor);
        sprite(v,()=>enemyTelemetry(c,s,e,v,t));c.restore();
        if(ui.aim)oval(c,v.x,v.y,54,54,null,"#fff8cbac",4);
        if(b?.mark===e.id)oval(c,v.x,v.y,57,57,null,"#fdd157",6);
      }
    }
    effects.drawNumbers(c,now,pos,visible,canvas.clientWidth/w*zoom,s.enemies);
    if(!mini.clientWidth||now-lastMini<92)return;
    lastMini=now;
    m.setTransform(mini.width/w,0,0,mini.height/h,0,0);
    m.save();if(vertical){m.translate(H,0);m.rotate(Math.PI/2);}
    if(scene.painter.overview){m.drawImage(scene.painter.overview,0,0,W,H);thumbnail(m,map,"overlay");}
    else thumbnail(m,map);
    if(s.ops?.terrain.length)for(const lane of activeRoutes(s)){
      m.beginPath();for(const [i,p] of lane.path.entries())i?m.lineTo(p.x,p.y):m.moveTo(p.x,p.y);
      m.strokeStyle="#e1c58e";m.lineWidth=13;m.stroke();
    }
    for(const o of s.ops?.objectives||[])oval(m,o.x,o.y,40,40,"#83efbf",cream,6);
    for(const b of s.buildings)oval(m,b.x,b.y,21,21,ink[s.players[b.owner].pilot%5]);
    for(const e of s.enemies)oval(m,e.x,e.y,e.boss!=null?36:18,e.boss!=null?36:18,red,cream,4);
    m.restore();
    if(zoom>1){
      m.lineWidth=12;m.strokeStyle=cream;m.strokeRect(cx-w/zoom/2,cy-h/zoom/2,w/zoom,h/zoom);
    }
  }
  return {draw,get fires(){return effects.fireCount;},get zoomValue(){return wanted;},
    zoom:(site,direction=1)=>{
      const focus=site!=null?siteAt(map,site):null;
      cameraZoom(wanted*(direction>0?1.32:1/1.32),focus?pos(focus):{x:tx,y:ty});
    },
    zoomAt:value=>cameraZoom(Math.exp(Math.log(maxZoom)*clamp(0,Number(value)/100,1)),{x:tx,y:ty}),
    fit:()=>cameraZoom(1,{x:w/2,y:h/2}),
    focus:p=>{const q=pos(p);cameraZoom(Math.max(wanted,2.8),q);center(q.x,q.y);},
    destroy(){observer.disconnect();scene.painter.clear();for(const im of scene.transitions.values())im.width=im.height=0;
      scene.transitions.clear();if(scene.motionLayer)scene.motionLayer.width=scene.motionLayer.height=0;if(scene.landLight)scene.landLight.width=scene.landLight.height=0;if(scene.relief)scene.relief.width=scene.relief.height=0;
      effects.destroy();release();}};
}
