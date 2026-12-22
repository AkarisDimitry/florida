// Cartografía de campaña: el registro de victorias es la única fuente de
// recuperación. Un resultado posterior inferior no borra lo que ya se restauró.
import {maps,sectors,mapsInSector} from "./mapas.js";
import {planetRegions} from "./rutas-planeta.js";
import {asset} from "./vista.js";
import {makeCanvas} from "./pintura.js";
const TAU=Math.PI*2,PI=Math.PI;
const bound=(v,a,b)=>Math.min(b,Math.max(a,v));
export const restorationLevels=[24,50,76,100];
export function mapPurity(records,id){
  let best=0;
  for(let level=0;level<restorationLevels.length;level++)
    if(records?.[id+"-"+level]?.win)best=Math.max(best,restorationLevels[level]);
  return best;
}
export function planetProgress(records){
  const values=maps.map(m=>mapPurity(records,m.id));
  const region=sectors.map((_,i)=>{
    const ids=mapsInSector(i).map(m=>m.id);
    return {total:ids.length,wins:ids.filter(id=>values[id]>0).length,
      purity:Math.round(ids.reduce((sum,id)=>sum+values[id],0)/ids.length)};
  });
  return {values,region,wins:values.filter(v=>v>0).length,
    purity:Math.round(values.reduce((sum,n)=>sum+n,0)/values.length)};
}
const points=maps.map(m=>{
  const lon=(m.planet.u-.5)*TAU,lat=(.5-m.planet.v)*PI,z=Math.cos(lat);
  return {id:m.id,sector:m.sector,u:m.planet.u,v:m.planet.v,lon,lat,
    x:Math.sin(lon)*z,y:Math.sin(lat),z:Math.cos(lon)*z};
});
export function restorationTexture(values,width=320,height=160){
  const bytes=new Uint8ClampedArray(width*height*4);
  const max=Math.max(...values),min=Math.min(...values);
  if(max===min){
    for(let i=0;i<bytes.length;i+=4){bytes[i]=bytes[i+1]=bytes[i+2]=255;bytes[i+3]=Math.round(max*2.55);}
    return bytes;
  }
  // Cada sitio restaura su propia celda geográfica, con mezcla continua
  // entre las tres zonas geodésicamente más cercanas. Cruza bien el meridiano.
  for(let y=0;y<height;y++){
    const lat=(.5-(y+.5)/height)*PI,cy=Math.sin(lat),radius=Math.cos(lat);
    for(let x=0;x<width;x++){
      const lon=((x+.5)/width-.5)*TAU,cx=Math.sin(lon)*radius,cz=Math.cos(lon)*radius;
      let d0=3,d1=3,d2=3,n0=0,n1=0,n2=0;
      for(const p of points){
        const d=1-(cx*p.x+cy*p.y+cz*p.z);
        if(d<d0){d2=d1;n2=n1;d1=d0;n1=n0;d0=d;n0=p.id;}
        else if(d<d1){d2=d1;n2=n1;d1=d;n1=p.id;}
        else if(d<d2){d2=d;n2=p.id;}
      }
      // Un área bien ganada permanece reconocible, sin teñir regiones remotas.
      const a=1/(d0+.00035)**2,b=.72/(d1+.00035)**2,c=.38/(d2+.00035)**2;
      const alpha=Math.round(2.55*(values[n0]*a+values[n1]*b+values[n2]*c)/(a+b+c));
      const i=(y*width+x)*4;bytes[i]=bytes[i+1]=bytes[i+2]=255;bytes[i+3]=bound(alpha,0,255);
    }
  }
  return bytes;
}
export function orientPlanet(cfg,id=cfg.map){
  const p=points[id];
  if(!p)return;
  cfg.orbit={...(cfg.orbit||{}),yaw:p.lon,pitch:bound(p.lat,-1.27,1.27),zoom:cfg.orbit?.zoom||1,
    mode:cfg.orbit?.mode||"globe"};
}
const vertex="attribute vec2 position; void main(){gl_Position=vec4(position,0.,1.);}";
const fragment=`
precision highp float;
uniform sampler2D burned;
uniform sampler2D alive;
uniform sampler2D progressMap;
uniform vec2 size;
uniform float radius;
uniform vec3 east,north,front;
void main(){
  vec2 xy=(gl_FragCoord.xy-size*.5)/radius;
  float r=length(xy);
  if(r>1.14){gl_FragColor=vec4(0.);return;}
  if(r>=1.){
    float a=pow(max(0.,(1.14-r)/.14),2.)*.40;
    gl_FragColor=vec4(.67,.48,.26,a);return;
  }
  float z=sqrt(max(0.,1.-dot(xy,xy)));
  vec3 world=east*xy.x+north*xy.y+front*z;
  float u=fract(atan(world.x,world.z)/6.28318530718+.5);
  float v=.5-asin(clamp(world.y,-1.,1.))/3.14159265359;
  vec2 uv=vec2(u,v);
  float restore=texture2D(progressMap,uv).a;
  vec3 rgb=mix(texture2D(burned,uv).rgb,texture2D(alive,uv).rgb,restore);
  vec3 light=normalize(vec3(-.44,.62,1.3));
  float lum=.63+.39*max(0.,dot(normalize(vec3(xy,z)),light));
  rgb*=lum;
  float rim=pow(1.-z,4.);
  rgb=mix(rgb,vec3(.68,.52,.34),rim*.33);
  gl_FragColor=vec4(rgb,1.);
}`;
function compile(gl,type,source){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return null;}
  return shader;
}
function makeGl(canvas){
  const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:true});
  if(!gl)return null;
  const a=compile(gl,gl.VERTEX_SHADER,vertex),b=compile(gl,gl.FRAGMENT_SHADER,fragment);
  if(!a||!b)return null;
  const program=gl.createProgram();
  gl.attachShader(program,a);gl.attachShader(program,b);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const location=gl.getAttribLocation(program,"position");
  gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0);
  const names=["burned","alive","progressMap"],textures=names.map((n,i)=>{
    const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([75,60,48,255]));
    gl.uniform1i(gl.getUniformLocation(program,n),i);return tex;
  });
  const uniforms=Object.fromEntries(["size","radius","east","north","front"].map(n=>[n,gl.getUniformLocation(program,n)]));
  function upload(index,im){
    gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,textures[index]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
  }
  return {upload,render(basis,radius){
    gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.size,canvas.width,canvas.height);gl.uniform1f(uniforms.radius,radius);
    for(const n of ["east","north","front"])gl.uniform3fv(uniforms[n],basis[n]);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  },destroy(){
    for(const t of textures)gl.deleteTexture(t);
    gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(a);gl.deleteShader(b);
  }};
}
const basisOf=(yaw,pitch)=>({
  east:[Math.cos(yaw),0,-Math.sin(yaw)],
  north:[-Math.sin(pitch)*Math.sin(yaw),Math.cos(pitch),-Math.sin(pitch)*Math.cos(yaw)],
  front:[Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw)]
});
const dot=(p,b)=>p.x*b[0]+p.y*b[1]+p.z*b[2];
export function mountPlanet(root,cfg,records,select){
  const surface=root.querySelector(".al-planet-sphere"),flat=root.querySelector(".al-planet-flat"),
    markers=root.querySelector(".al-planet-markers"),status=root.querySelector(".al-planet-status");
  if(!surface||!flat||!markers)return null;
  let gl=makeGl(surface),stopped=false,raf=0,progress=planetProgress(records),projected=[],drag=null;
  if(!cfg.orbit)orientPlanet(cfg);
  const orbit=cfg.orbit;
  if(!gl)orbit.mode="atlas";
  const g=flat.getContext("2d"),m=markers.getContext("2d");
  const dry=new Image(),live=new Image();dry.decoding=live.decoding="async";
  const mask=makeCanvas(320,160),mg=mask.getContext("2d"),combined=makeCanvas(1350,675),cg=combined.getContext("2d"),
    healthy=makeCanvas(1350,675),hg=healthy.getContext("2d");
  function rebuildMask(){
    const im=mg.createImageData(mask.width,mask.height);
    im.data.set(restorationTexture(progress.values,mask.width,mask.height));mg.putImageData(im,0,0);
    if(gl)gl.upload(2,mask);
    if(dry.naturalWidth&&live.naturalWidth){
      cg.clearRect(0,0,combined.width,combined.height);cg.drawImage(dry,0,0,combined.width,combined.height);
      hg.clearRect(0,0,healthy.width,healthy.height);hg.drawImage(live,0,0,healthy.width,healthy.height);
      hg.globalCompositeOperation="destination-in";hg.drawImage(mask,0,0,healthy.width,healthy.height);
      hg.globalCompositeOperation="source-over";cg.drawImage(healthy,0,0);
    }
  }
  function texture(i,im){if(stopped)return;if(gl)gl.upload(i,im);rebuildMask();schedule();}
  dry.onload=()=>texture(0,dry);live.onload=()=>texture(1,live);
  dry.src=asset("planeta/planeta-seco");live.src=asset("planeta/planeta-vivo");
  rebuildMask();
  const observer=new ResizeObserver(schedule);observer.observe(root);
  function fitCanvas(c,width,height,dpr){
    const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
    if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  }
  function schedule(){
    if(stopped||raf)return;
    raf=requestAnimationFrame(draw);
  }
  function draw(){
    raf=0;if(stopped)return;
    const width=root.clientWidth,height=root.clientHeight;
    if(width<2||height<2)return;
    const dpr=Math.min(2,devicePixelRatio||1),atlas=orbit.mode==="atlas"||!gl;
    fitCanvas(surface,width,height,dpr);fitCanvas(flat,width,height,dpr);fitCanvas(markers,width,height,dpr);
    root.classList.toggle("atlas",atlas);
    if(status&&!drag)status.textContent=atlas?"Tocá una localización":"Arrastrá para girar el planeta";
    const region=maps[cfg.map].sector,selected=cfg.map,basis=basisOf(orbit.yaw,orbit.pitch);
    const radius=Math.min(width,height)*.425*(orbit.zoom||1),flatW=Math.min(width*.965,height*1.94),
      flatH=flatW*.5,left=(width-flatW)*.5,top=(height-flatH)*.5;
    if(atlas){
      g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,width,height);
      if(dry.naturalWidth)g.drawImage(live.naturalWidth?combined:dry,left,top,flatW,flatH);
      g.strokeStyle="#c8a77c71";g.lineWidth=1;g.strokeRect(left,top,flatW,flatH);
    }else gl.render(basis,radius*dpr);
    m.setTransform(dpr,0,0,dpr,0,0);m.clearRect(0,0,width,height);
    projected=[];
    for(const p of points){
      const z=atlas?1:dot(p,basis.front);
      if(!atlas&&z<.04)continue;
      const x=atlas?left+p.u*flatW:width*.5+dot(p,basis.east)*radius;
      const y=atlas?top+p.v*flatH:height*.5-dot(p,basis.north)*radius;
      projected.push({...p,x,y,depth:z,purity:progress.values[p.id]});
    }
    projected.sort((a,b)=>(a.id===selected?2:a.sector===region?1:0)-(b.id===selected?2:b.sector===region?1:0)||a.depth-b.depth);
    for(const p of projected){
      const active=p.id===selected,same=p.sector===region,restored=p.purity>0;
      const size=active?8.8:same?4.8:3.35,color=planetRegions[p.sector].color;
      const r=size*(atlas?1:.75+.25*p.depth);
      m.globalAlpha=active?1:same?.96:.72;
      m.beginPath();m.arc(p.x,p.y,r+1.9,0,TAU);m.fillStyle="#0c161dca";m.fill();
      m.beginPath();m.arc(p.x,p.y,r,0,TAU);m.fillStyle=restored?"#4ab686":"#222933";m.fill();
      m.strokeStyle=restored?"#c6fbb0":color;m.lineWidth=active?2.7:1.35;m.stroke();
      if(restored){
        m.beginPath();m.arc(p.x,p.y,r+.8,-PI/2,-PI/2+p.purity/100*TAU);m.strokeStyle="#d3ff7c";m.lineWidth=2;m.stroke();
      }
      if(active){
        m.beginPath();m.arc(p.x,p.y,r+6,0,TAU);m.lineWidth=1;m.strokeStyle="#fff0bb";m.stroke();
        const label=maps[p.id].name;
        m.font="700 12px system-ui";const tw=m.measureText(label).width+20;
        const x0=bound(p.x-tw*.5,5,width-tw-5),y0=p.y>30?p.y-29:p.y+15;
        m.fillStyle="#0d1c23ed";m.fillRect(x0,y0,tw,22);
        m.strokeStyle="#d7b381";m.strokeRect(x0,y0,tw,22);
        m.textAlign="center";m.textBaseline="middle";m.fillStyle="#ffeecc";m.fillText(label,x0+tw*.5,y0+11);
      }
    }
    m.globalAlpha=1;
    root.dataset.nodes=String(projected.length);
    root.dataset.purity=String(progress.purity);
  }
  function position(ev){
    const r=markers.getBoundingClientRect();return {x:ev.clientX-r.left,y:ev.clientY-r.top};
  }
  function closest(p){
    let best=null,d=16;
    for(const q of projected){
      const dist=Math.hypot(q.x-p.x,q.y-p.y);
      if(dist<d){d=dist;best=q;}
    }
    return best;
  }
  markers.onpointerdown=ev=>{
    const p=position(ev);drag={...p,yaw:orbit.yaw,pitch:orbit.pitch,moved:false};
    markers.setPointerCapture(ev.pointerId);
  };
  markers.onpointermove=ev=>{
    const p=position(ev);
    if(drag&&Math.hypot(p.x-drag.x,p.y-drag.y)>5){
      drag.moved=true;
      if(orbit.mode!=="atlas"){
        const size=Math.max(240,Math.min(root.clientWidth,root.clientHeight));
        orbit.yaw=drag.yaw-(p.x-drag.x)/size*4.2;
        orbit.pitch=bound(drag.pitch+(p.y-drag.y)/size*3.4,-1.28,1.28);
        schedule();
      }
    }else if(!drag){
      const q=closest(p);markers.style.cursor=q?"pointer":orbit.mode==="atlas"?"default":"grab";
      if(status)status.textContent=q?maps[q.id].name+" · "+q.purity+" %":orbit.mode==="atlas"?"Tocá una localización":"Arrastrá para girar el planeta";
    }
  };
  markers.onpointerup=ev=>{
    const q=closest(position(ev));
    if(drag&&!drag.moved&&q)select(q.id);
    drag=null;
  };
  markers.onpointercancel=()=>drag=null;
  markers.onwheel=ev=>{
    if(orbit.mode==="atlas")return;
    ev.preventDefault();orbit.yaw+=ev.deltaX*.003+(ev.shiftKey?ev.deltaY*.003:0);
    if(!ev.shiftKey)orbit.zoom=bound(orbit.zoom*Math.exp(-ev.deltaY*.0009),.8,1.15);
    schedule();
  };
  schedule();
  return {update(nextRecords=records){
    const next=planetProgress(nextRecords);
    if(next.values.some((v,i)=>v!==progress.values[i])){progress=next;rebuildMask();}
    schedule();
  },turn(dir){orbit.yaw+=dir*PI/4;schedule();},setMode(mode){orbit.mode=gl?mode:"atlas";schedule();},
    focus(id){orientPlanet(cfg,id);Object.assign(orbit,cfg.orbit);cfg.orbit=orbit;schedule();},
    destroy(){stopped=true;cancelAnimationFrame(raf);observer.disconnect();gl?.destroy();combined.width=healthy.width=0;}
  };
}
