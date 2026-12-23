// Iluminación y tiempo atmosférico. La capa de partículas queda delante de la escena;
// las brumas lejanas, detrás de torres y convoyes.
import {climate} from "./doctrina.js";
import {at} from "./mapas.js";
import {TAU,bound,smooth,mix,hash,oval,line,path,flipbook,halo,makeCanvas} from "./pintura.js";

export function weatherAt(s){
  const current=climate(s);
  if(s.rules>=7)return {...current,previousSky:current.sky,blend:1};
  const previous=climate({...s,clock:Math.max(0,s.clock-380)});
  return {...current,previousSky:previous.sky,blend:s.clock<380?1:smooth((s.clock%380)/54)};
}
export function windAt(w,t){
  const values=[.55,.88,2.3,.72,1.42,2.1];
  const k=mix(values[w.previousSky??w.sky],values[w.sky],w.blend??1);
  return k*(.82+.23*Math.sin(t*1.18)+.13*Math.sin(t*.41+1.8));
}
export function lighting(c,s,w,h,reduce=false){
  const weather=weatherAt(s),phase=weather.phase;
  if(s.rules>=7){
    // La noche ilumina por capas: terreno con ambiente azul frío, superficies
    // emisivas y focos en el suelo. Las unidades se dibujan después, nítidas.
    const strength=[0,.24,.66,.30][phase];
    if(!strength)return;
    c.save();c.globalCompositeOperation="multiply";c.globalAlpha=strength;c.fillStyle=phase===2?"#344c73":"#a47565";c.fillRect(0,0,w,h);c.restore();return;
  }
  const blend=s.rules>=7||s.clock<500?1:smooth(s.clock%500/95);
  const previous=(phase+3)%4;
  const colors=["#f4dfb3","#b47a74","#223253","#6e709e"];
  const opacity=[.035,.22,.67,.22];
  c.save();
  // Una sola iluminación sobre la escena completa, con transición entre horas.
  for(const [p,weight] of [[previous,1-blend],[phase,blend]]){
    if(!weight)continue;
    c.globalAlpha=opacity[p]*weight;c.fillStyle=colors[p];c.globalCompositeOperation="multiply";c.fillRect(0,0,w,h);
  }
  c.globalCompositeOperation="source-over";c.globalAlpha=phase===2?.09:phase===1?.055:.015;
  c.fillStyle=phase===2?"#23325a":phase===1?"#dd965b":"#fae0ba";
  c.fillRect(0,0,w,h);c.restore();
}
const wrap=(n,max)=>((n%max)+max)%max;
function particlePosition(i,t,speed,range,seed){
  const n=hash(i*1677+seed),m=hash(i*7877+seed+671);
  return {x:wrap(n*range.width+t*speed.x,range.width)+range.left,
    y:wrap(m*range.height+t*speed.y,range.height)+range.top};
}
function cloud(c,im,x,y,t,size,opacity,smoke=false,animatedDust=false){
  if(!im||opacity<=0)return;
  c.save();c.globalAlpha*=opacity;
  flipbook(c,im,Math.floor((t%1)*(animatedDust?19:47)),x,y,size,size*(smoke?.55:.63),animatedDust?5:8,animatedDust?4:6);
  c.restore();
}
function farLayer(c,map,t,weather,range,images,quality,reduce,sky,weight){
  if(weight<.01)return;
  if(weather.duration)return; // Las nubes se proyectan únicamente como sombras.
  const windy=sky===2||sky===4,storm=sky===5;
  const fog=map.sector===1||map.sector===2||storm||sky===1;
  const haze=sky===0?(.08+(map.sector===4?.05:0)):storm?.24:windy?.16:sky===1?.14:.10;
  const im=storm||sky===4?images.smoke:images.dust;
  const count=reduce?2:Math.floor((windy||fog?8:4)*quality+1);
  c.save();c.globalAlpha=weight;
  for(let i=0;i<count;i++){
    const size=(range.width*.31+hash(i+map.id)*range.width*.26)*(fog?1.4:1);
    const x=wrap(t*(windy?95:32)+i*range.width/count+map.id*117,range.width+size)+range.left-size*.5;
    const y=range.top+hash(i*173+map.id)*range.height;
    cloud(c,im,x,y,(t*.13+i*.19)%1,size,haze,storm,im===images.dust);
  }
  if(sky===0||sky===3){
    // Rayos de sol suaves que cruzan ventanas entre nubes. En el desierto,
    // pequeños cambios de densidad simulan el calor que sube del suelo.
    for(let i=0;i<3;i++){
      const x=range.left+wrap(t*23+i*range.width*.43,range.width*1.5)-range.width*.25;
      const size=range.width*.18;
      const grad=c.createLinearGradient(x,range.top,x+size,range.top+range.height);
      grad.addColorStop(0,"#ffe8ad00");grad.addColorStop(.42,"#f8db9c18");grad.addColorStop(.62,"#ffdfad02");grad.addColorStop(1,"#eadab000");
      c.fillStyle=grad;
      c.fillRect(x-size*.5,range.top,size*2,range.height);
    }
  }
  c.restore();
}
function rain(c,t,range,seed,weight,quality,storm,reduce,sector){
  const count=Math.min(1250,Math.round((storm?980:490)*quality));
  const unit=bound(range.width/2000,.35,1.5);
  const gust=storm?1.5+.55*Math.sin(t*1.72):1;
  const speeds=[{x:205*unit*gust,y:980*unit},{x:310*unit*gust,y:1450*unit}];
  c.save();c.globalAlpha=weight;
  for(let depth=0;depth<2;depth++){
    c.beginPath();
    const n=Math.floor(count*(depth?.37:.63));
    for(let i=0;i<n;i++){
      const v=i+depth*771,p=particlePosition(v,reduce?0:t,speeds[depth],range,seed);
      const length=(depth?49:26)+hash(v*19+seed)*(depth?36:25);
      c.moveTo(p.x,p.y);c.lineTo(p.x-length*.28*gust*unit,p.y-length*unit);
    }
    c.lineWidth=(depth?2.4:1.1)*unit;
    c.strokeStyle=sector===2?(depth?"#d5efadac":"#bed68d6d"):depth?"#def4f3a4":"#9eb9d080";c.stroke();
  }
  if(!reduce){
    for(let i=0;i<Math.round(75*quality);i++){
      const p=particlePosition(i,0,{x:0,y:0},range,seed+213);
      const k=(t*1.7+hash(seed+i*417))%1,r=(2+9*k)*unit;
      c.globalAlpha=weight*Math.sin(k*Math.PI)*.48;
      oval(c,p.x,p.y,r,r*.30,null,"#d4ecf1",1.3*unit);
      if(k<.19)line(c,p.x,p.y,p.x-unit*1.7,p.y-8*unit*(1-k/.19),"#e5f9fd88",1.2*unit);
    }
  }
  c.restore();
}
function dryParticles(c,t,range,seed,weight,quality,sky,sector,reduce){
  const isWind=sky===2,ash=sky===4,pollen=sky===3,snow=sector===3&&!ash&&!pollen;
  const density=isWind?225:ash?260:pollen?160:snow?175:65;
  const count=Math.round(density*quality*(reduce?.30:1)),unit=bound(range.width/2350,.35,1.4);
  c.save();c.globalAlpha=weight;
  for(let i=0;i<count;i++){
    const a=hash(seed+i*27),b=hash(seed+i*113),v={x:(isWind?365:ash?120:66)*(1+a)*unit,y:(snow?92:ash?-45:pollen?26:5)*unit};
    const p=particlePosition(i,reduce?0:t,v,range,seed);
    const x=p.x+Math.sin(t*.9+b*TAU)*17*unit,y=p.y+Math.cos(t*1.7+a*TAU)*8*unit;
    const size=(1.2+a*3.3)*unit;
    c.globalAlpha=weight*(.24+.62*Math.sin((t*(.25+b*.6)+a)*TAU)**2);
    if(isWind&&a>.32){
      const len=(26+68*b)*unit;
      line(c,x,y,x-len,y+2.9*unit+b*5,"#e0c39d90",unit*(.8+b*1.6));
    }else if(ash){
      oval(c,x,y,size,size*.75,i%7===0?"#ed9648":"#483c37");
      if(i%11===0)line(c,x-6*unit,y+3*unit,x,y,"#ffb24e83",unit*1.4);
    }else if(pollen){
      if(i%6===0){
        c.save();c.translate(x,y);c.rotate(t*.9+i);
        oval(c,0,0,size*1.5,size*.55,"#dce6a6");c.restore();
      }else oval(c,x,y,size*.64,size*.64,"#f5e6a1");
    }else if(snow){
      oval(c,x,y,size,size*.85,"#e1ebed");
    }else{
      oval(c,x,y,size*.8,size*.42,"#debd93b5");
    }
  }
  c.restore();
}
export function stormClock(t,mapId=0){
  // Un único relámpago espaciado. El sonido se dispara con este mismo reloj.
  const shift=hash(mapId*321+44)*4,cycle=Math.floor((t+shift)/8.7),age=(t+shift)%8.7;
  return {cycle,age};
}
function lightning(c,t,range,mapId,weight,reduce){
  const {cycle,age}=stormClock(t,mapId);
  if(reduce||age>.58)return;
  const s=cycle*7919+mapId*1177,unit=range.width/2100;
  const x=range.left+range.width*(.17+hash(s)*.66),y=range.top+range.height*(.51+hash(s+62)*.36);
  const pts=[{x,y}];
  for(let i=1;i<=11;i++){
    const q=i/11;
    pts.push({x:x+(hash(s+i*171)-.5)*(55+Math.sin(q*Math.PI)*125)*unit,
      y:y-q*range.height*.88});
  }
  const alpha=Math.max(0,1-age/.58)**1.4*weight;
  c.save();c.globalAlpha=alpha*.22;c.fillStyle="#e5dfff";c.fillRect(range.left,range.top,range.width,range.height);
  c.globalAlpha=alpha*.7;path(c,pts);c.lineJoin="round";c.strokeStyle="#8984d9";c.lineWidth=28*unit;c.stroke();
  c.globalAlpha=alpha; c.strokeStyle="#fcfaff";c.lineWidth=5*unit;c.stroke();
  for(const j of [3,6,8]){
    const p=pts[j],branch=[p];
    for(let i=1;i<=3;i++)branch.push({x:p.x+(j%2?-1:1)*i*(21+hash(s+j*93+i)*32)*unit,y:p.y+i*range.height*.034});
    path(c,branch);c.lineWidth=2*unit;c.strokeStyle="#f0e7ff";c.stroke();
  }
  halo(c,x,y,145*unit,"#d6bafc",alpha*.8,.52);
  // Ramificaciones secundarias quebradas, con corona que dura más que el núcleo.
  for(let n=0;n<3;n++){
    const j=2+n*3,p=pts[j],q={x:p.x+(n%2?-1:1)*range.width*(.12+hash(s+n)*.16),y:p.y+range.height*.13};
    const branch=[p];
    for(let k=1;k<=6;k++)branch.push({x:mix(p.x,q.x,k/6)+(hash(s+n*91+k*71)-.5)*unit*52,y:mix(p.y,q.y,k/6)+(hash(s+k*99)-.5)*30*unit});
    path(c,branch);c.globalAlpha=alpha*.6;c.lineWidth=13*unit;c.strokeStyle="#a397ff";c.stroke();
    c.globalAlpha=alpha;c.lineWidth=2.4*unit;c.strokeStyle="#eff9ff";c.stroke();
  }
  c.restore();
}
export function atmosphere(c,map,t,weather,w,h,view={},images={},reduce=false,quality=1,layer="front"){
  const zoom=view.zoom||1;
  const range={width:w/zoom,height:h/zoom,left:view.left??0,top:view.top??0};
  const weights=weather.previousSky!=null&&weather.previousSky!==weather.sky&&weather.blend<1?
    [[weather.previousSky,1-weather.blend],[weather.sky,weather.blend]]:[[weather.sky,1]];
  for(const [sky,weight] of weights){
    if(weight<.015)continue;
    const seed=map.id*37517+sky*1399;
    if(layer==="far"){farLayer(c,map,t,weather,range,images,quality,reduce,sky,weight);continue;}
    if(sky===1||sky===5){
      rain(c,t,range,seed,weight,quality,sky===5,reduce,map.sector);
      if(sky===5)lightning(c,t,range,map.id,weight,reduce);
    }else dryParticles(c,t,range,seed,weight,quality,sky,map.sector,reduce);
  }
}


const cloudMasks=new Map(),lightMasks=new Map();
function cloudMask(seed){
  if(cloudMasks.has(seed))return cloudMasks.get(seed);
  const im=makeCanvas(256,160),c=im.getContext("2d");
  for(let i=0;i<16;i++){
    const x=40+hash(seed+i*61)*176,y=36+hash(seed+i*83)*88,r=24+hash(seed+i*97)*47;
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,"#1123305c");g.addColorStop(.55,"#11233039");g.addColorStop(1,"#11233000");
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  cloudMasks.set(seed,im);return im;
}
const cloudDensity=[.38,1.12,.84,.96,.72,.55,.78,.64];
export function cloudShadows(c,map,t,weather,visible,quality=1,reduce=false,images={}){
  if(weather.duration){
    if(weather.phase===2)return;
    // Proyección atmosférica en coordenadas de pantalla. El zoom de la cámara
    // cambia el terreno visto bajo la nube, pero no su escala ni velocidad.
    const width=c.canvas.width,height=c.canvas.height,time=reduce?0:t;
    const count=Math.max(3,Math.round(5*cloudDensity[map.sector]));
    c.save();c.setTransform(1,0,0,1,0,0);
    c.globalCompositeOperation="multiply";
    c.globalAlpha=weather.sky===1||weather.sky===5?.31:.25;
    for(let i=0;i<count;i++){
      const size=width*(.26+.24*hash(map.id+i*19)),speed=width*(.005+i*.0008);
      const x=wrap(hash(map.id*97+i*37)*(width+size)+time*speed,width+size)-size;
      const y=wrap(hash(map.id+i*43)*(height+size*.5)+time*speed*.16,height+size*.5)-size*.25;
      const shadow=images.cloud?.(map.sector+i,true)||cloudMask((i+map.sector*3)%13);
      c.drawImage(shadow,x,y,size,size*.53);
    }
    c.restore();return;
  }
  if(weather.phase===2)return;
  const density=cloudDensity[map.sector],n=Math.max(2,Math.round((map.large?8:5)*density*quality));
  const storm=weather.sky===5||weather.sky===1;
  c.save();c.globalAlpha=storm?.29:.24;
  for(let i=0;i<n;i++){
    const size=map.width*(.18+hash(map.id+i*19)*.18),time=reduce?0:t;
    const x=wrap(hash(map.id*97+i*37)*map.width+time*(11+4*i),map.width+size)-size*.5;
    const y=wrap(hash(map.id+i*43)*map.height+time*(4+i*.4),map.height+size)-size*.5;
    if(!visible({x,y},size))continue;
    const im=weather.duration?images.cloud?.(map.sector+i,true):null;
    c.drawImage(im||cloudMask((i+map.sector*3)%13),x-size/2,y-size*.31,size,size*.62);
  }
  c.restore();
}
function lightMask(color){
  if(lightMasks.has(color))return lightMasks.get(color);
  const im=makeCanvas(100,100),c=im.getContext("2d"),g=c.createRadialGradient(50,50,1,50,50,50);
  g.addColorStop(0,color+"dc");g.addColorStop(.16,color+"99");g.addColorStop(.42,color+"48");g.addColorStop(1,color+"00");
  c.fillStyle=g;c.fillRect(0,0,100,100);lightMasks.set(color,im);return im;
}
export function sceneLights(c,s,map,weather,t,pos,visible,quality,reduce){
  const night=weather.phase===2?1:weather.phase===1?.42:weather.phase===3?.33:0;
  if(!night)return;
  const colors=["#7dffcf","#5ebcff","#d9ef72","#ff9e52","#c6a0ff"],flicker=reduce?1:.9+.10*Math.sin(t*4.1);
  if(s.rules>=7){
    c.save();c.globalCompositeOperation="screen";
    const pool=(p,r,color,power=1,beam=null)=>{
      if(!visible(p,r))return;
      const q=pos(p);c.globalAlpha=night*power*flicker*.82;
      c.drawImage(lightMask(color),q.x-r,q.y-r*.62,r*2,r*1.24);
      c.globalAlpha=night*power*.68;c.drawImage(lightMask("#ffe7b0"),q.x-r*.44,q.y-r*.28,r*.88,r*.56);
      if(beam!=null){
        const angle=beam*TAU/16,length=r*1.8,dx=Math.cos(angle),dy=Math.sin(angle);
        const g=c.createLinearGradient(q.x,q.y,q.x+dx*length,q.y+dy*length);
        g.addColorStop(0,"#ffecc680");g.addColorStop(1,"#ffecc600");
        c.globalAlpha=night*.32;c.beginPath();c.moveTo(q.x,q.y);
        c.lineTo(q.x+Math.cos(angle-.24)*length,q.y+Math.sin(angle-.24)*length);
        c.lineTo(q.x+Math.cos(angle+.24)*length,q.y+Math.sin(angle+.24)*length);
        c.closePath();c.fillStyle=g;c.fill();
      }
    };
    pool(map.end,310,"#a1ebbd",1);
    for(const b of s.buildings){if(!b.on||b.outage>s.clock)continue;pool(b,b.work===3?185:b.work==null?95:120,colors[s.players[b.owner].pilot%5],b.work===3?1:.76,b.work==null?b.dir:null);}
    for(const lane of map.lanes)for(let length=135;length<lane.length;length+=reduce?520:360)pool(at(lane,length),70,"#f5c89a",.48);
    for(const o of s.ops?.objectives||[])pool(o,130,"#acffdb",.8);
    c.restore();return;
  }
  c.save();c.globalCompositeOperation="screen";
  const add=(p,r,color,alpha)=>{
    if(!visible(p,r))return;
    const q=pos(p);c.globalAlpha=alpha*night*flicker;
    c.drawImage(lightMask(color),q.x-r,q.y-r*.63,r*2,r*1.26);
  };
  add(map.end,360,"#ddffb2",.96);
  for(const b of s.buildings){
    if(!b.on||b.outage>s.clock)continue;
    add(b,b.work===3?180:b.work!=null?118:102,colors[s.players[b.owner].pilot%5],.83);
  }
  // Luces de vía separadas en islas y carreteras, más distantes al reducir calidad.
  for(const lane of map.lanes){
    const points=lane.path;
    for(let i=0;i<points.length;i+=Math.max(7,Math.round(11/quality))){
      const p=points[i];add(p,78,map.sector===7?"#c2a6ff":"#ffd08b",.48);
    }
  }
  for(const o of s.ops?.objectives||[])add(o,135,"#8bf4d7",.75);
  c.restore();
}
