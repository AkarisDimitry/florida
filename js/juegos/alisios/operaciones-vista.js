import {maps,siteAt,mapFor} from "./mapas.js";
import {activeRoutes,basinRadius} from "./ingenieria.js";
import {networkFor,roles,connectionRadius,consumerRadius,connectionCandidates} from "./logistica.js";

import {drawHeatmap} from "./cartografia.js";
import {isTower,WORK,crew} from "./catalogo.js";
import {staticTile,allTilesReady} from "./tiles.js";
import {clanStyles,modern} from "./identidad.js";
import {resourceSites} from "./entorno.js";
import {harvestForecast} from "./motor.js";
import {drawSignal} from "./senales.js";
import {biomeForecast,biomePrepared,biomeOf} from "./biomas.js";

const tau=2*Math.PI,signalTimes=new WeakMap(),basins=new WeakMap();
function circle(c,x,y,r,color,stroke,width=2){
  c.beginPath();c.arc(x,y,r,0,tau);
  if(color){c.fillStyle=color;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function trace(c,pts,color,width,dash=[]){
  if(pts.length<2)return;
  c.beginPath();c.moveTo(pts[0].x,pts[0].y);
  for(const p of pts.slice(1))c.lineTo(p.x,p.y);
  c.lineCap="round";c.lineJoin="round";c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
export function stampOps(c,image,key,x,y,size,dir=0,row=0,dirs=16){
  const im=image(key);if(!im)return false;
  const w=im.width/dirs,d=((Math.round(dir*dirs/16)%dirs)+dirs)%dirs;
  c.drawImage(im,d*w,row*w,w,w,x-size/2,y-size/2,size,size);return true;
}
function waterBasin(c,patch,images,t){
  const r=patch.r,size=Math.ceil(r*2.35);
  let layer=basins.get(patch);
  if(!layer&&allTilesReady(images)){
    layer=document.createElement("canvas");layer.width=layer.height=size;
    const g=layer.getContext("2d"),center=size/2;
    g.translate(center,center);
    const path=new Path2D();
    for(let i=0;i<=48;i++){
      const a=i/48*tau,rr=basinRadius(patch,a);
      const x=Math.cos(a)*rr,y=Math.sin(a)*rr;
      if(i===0)path.moveTo(x,y);else path.lineTo(x,y);
    }
    path.closePath();
    g.strokeStyle="#3f4d3cee";g.lineWidth=18;g.stroke(path);
    g.strokeStyle="#a49062a8";g.lineWidth=8;g.stroke(path);
    g.save();g.clip(path);
    for(let y=-size/2;y<size/2;y+=48)for(let x=-size/2;x<size/2;x+=48){
      const material=Math.hypot(x+24,y+24)<r*.65?5:4;
      const variant=((Math.abs(Math.round(x/48)*31+Math.round(y/48)*11+patch.site))%10);
      staticTile(g,images,material,variant,x,y,49,49);
    }
    const depth=g.createRadialGradient(0,0,r*.20,0,0,r);
    depth.addColorStop(0,"#17636e85");depth.addColorStop(.78,"#3f9ea344");depth.addColorStop(1,"#e8cc7b44");
    g.fillStyle=depth;g.fill(path);g.restore();
    g.lineWidth=2.3;g.strokeStyle="#c2caae9a";g.stroke(path);
    basins.set(patch,layer);
  }
  if(layer)c.drawImage(layer,patch.x-size/2,patch.y-size/2,size,size);
  else circle(c,patch.x,patch.y,r,"#346f8caa","#94b4ab",5);
  for(let i=0;i<7;i++){
    const f=(t*.18+i/7)%1,a=i*2.399+patch.site*.002;
    const x=patch.x+Math.cos(a)*r*.58,y=patch.y+Math.sin(a)*r*.55;
    c.save();c.globalAlpha=.22*Math.sin(Math.PI*f);c.beginPath();
    c.ellipse(x,y,10+f*r*.25,4+f*r*.075,a,0,tau);
    c.strokeStyle="#cff5d8";c.lineWidth=2;c.stroke();c.restore();
  }
}
function tileLink(c,image,key,a,b,t){
  const horizontal=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y),dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  if(length<1)return;
  const im=image(key),row=horizontal?dx>=0?0:2:dy<0?1:3,frame=Math.floor(t*12)%8;
  if(!im){trace(c,[a,b],"#819b8f",7);return;}
  const cell=im.width/8,n=Math.max(1,Math.ceil(length/52)),span=length/n;
  for(let i=0;i<n;i++){
    const f=(i+.5)/n,x=a.x+dx*f,y=a.y+dy*f;
    const w=horizontal?span+1:52,h=horizontal?52:span+1;
    c.drawImage(im,frame*cell,row*cell,cell,cell,x-w/2,y-h/2,w,h);
  }
}
function routedLink(c,image,key,a,b,t){
  const corner={x:b.x,y:a.y};
  tileLink(c,image,key,a,corner,t);tileLink(c,image,key,corner,b,t);
  if(a.x!==b.x&&a.y!==b.y){
    const [kind,clan]=key.split("/")[1].split("-"),row=b.x>a.x?(b.y<a.y?0:1):(b.y<a.y?3:2);
    const im=image("simplicidad/"+kind+"-codo-"+clan);
    if(im){const size=im.width/8;c.drawImage(im,Math.floor(t*12)%8*size,row*size,size,size,corner.x-26,corner.y-26,52,52);}
  }
  if(t>0&&key.includes("/cable-")){
    const first=Math.abs(b.x-a.x),second=Math.abs(b.y-a.y),length=first+second;
    if(length>0){
      const phase=(t*110+(a.site||0)%120)%length;
      const x=phase<=first?a.x+Math.sign(b.x-a.x)*phase:b.x;
      const y=phase<=first?a.y:a.y+Math.sign(b.y-a.y)*(phase-first);
      circle(c,x,y,7,"#b9fff8","#234e4c",1.8);
      circle(c,x,y,3,"#ffffff");
    }
  }
  return corner;
}
function routesForMaterials(c,s,graph,image,visible,t,forecast){
  const {flows}=forecast||harvestForecast(s);
  for(const {a,b,kind} of graph.materials||[]){
      const f=flows.get(b.site),color=kind===0?"#70d8ff":"#a8ea74";
      if(!flows.get(a.site)?.[kind===0?"water":"food"]||!f?.[kind===0?"waterUsed":"foodUsed"]||!visible(a,510)&&!visible(b,510))continue;
      const key="simplicidad/cinta-"+(s.players[b.owner].pilot%5);
      const bend=routedLink(c,image,key,a,b,t),first=Math.hypot(bend.x-a.x,bend.y-a.y),second=Math.hypot(b.x-bend.x,b.y-bend.y),length=first+second;
      for(let i=0;i<Math.max(1,Math.ceil(length/90));i++){
        const d=(t*54+i*90)%length,p=d<=first?{x:a.x+(bend.x-a.x)*d/Math.max(1,first),y:a.y}:{x:b.x,y:bend.y+(b.y-bend.y)*(d-first)/Math.max(1,second)};
        // Carga visible en movimiento, con carcasa y brillo sobre la cinta.
        c.save();c.translate(p.x,p.y);
        c.fillStyle="#243b39";c.fillRect(-8,-5,16,11);
        c.fillStyle=color;c.fillRect(-6,-7,12,10);
        c.fillStyle="#e7f7d2";c.fillRect(-4,-6,7,2);c.restore();
      }
  }
}
function perimeter(c,s,image,visible,t){
  if(!s.endless)return;
  const map=mapFor(s),r=s.territory,center=map.end,clan=s.players[0].pilot%5,n=Math.max(12,Math.ceil(2*Math.PI*r/64));
  c.save();circle(c,center.x,center.y,r,"#68ca8b08","#9bd7a570",4);
  for(let i=0;i<n;i++){
    const a=i/n*tau,p={x:center.x+Math.cos(a)*r,y:center.y+Math.sin(a)*r};
    if(!visible(p,80))continue;
    const im=image("simplicidad/valla-"+clan);
    if(im){const size=im.width/8,row=(Math.round((a+Math.PI/2)/(Math.PI/2))%4+4)%4;c.drawImage(im,Math.floor(t*3)%8*size,row*size,size,size,p.x-31,p.y-31,62,62);}
  }
  c.restore();
}
// Baldosas hexagonales alineadas a la conexión física. Su tono indica
// la facción propietaria y el sombreado deja visible el suelo original.
const pavingCache=new WeakMap();
function networkPaving(c,s,graph,visible){
  let paths=pavingCache.get(graph);
  if(!paths){
    const cells=new Map(),radius=24,dx=Math.sqrt(3)*radius,dy=radius*1.5;
    for(const edge of [...graph.edges,...graph.links,...(graph.supports||[])]){
      const {a,b}=edge,energized=edge.power??edge.online;
      const color=clanStyles[crew[s.players[a.owner].pilot].faction].color;
      const add=(x,y)=>{
        const row=Math.round(y/dy),col=Math.round(x/dx-row*.5),key=col+":"+row;
        if(!cells.has(key)||energized)cells.set(key,{x:dx*(col+row*.5),y:row*dy,color,energized});
      };
      const bend={x:b.x,y:a.y};
      for(const [u,v] of [[a,bend],[bend,b]]){
        const n=Math.max(1,Math.ceil(Math.hypot(v.x-u.x,v.y-u.y)/(radius*.68)));
        for(let i=0;i<=n;i++){
          const f=i/n,x=u.x+(v.x-u.x)*f,y=u.y+(v.y-u.y)*f;
          add(x,y);add(x+dx*.65,y);add(x-dx*.65,y);add(x,y+dy*.70);add(x,y-dy*.70);
        }
      }
    }
    const groups=new Map();
    for(const q of cells.values()){
      const key=q.color+":"+q.energized;
      let entry=groups.get(key);
      if(!entry){entry={path:new Path2D(),color:q.color,energized:q.energized};groups.set(key,entry);}
      for(let j=0;j<6;j++){const angle=(j+.5)*Math.PI/3,x=q.x+Math.cos(angle)*(radius-2),y=q.y+Math.sin(angle)*(radius-2);if(j)entry.path.lineTo(x,y);else entry.path.moveTo(x,y);}
      entry.path.closePath();
    }
    paths=[...groups.values()];pavingCache.set(graph,paths);
  }
  c.save();c.lineJoin="round";
  for(const q of paths){
    c.fillStyle=q.color+(q.energized?"29":"12");c.fill(q.path);c.strokeStyle=q.color+(q.energized?"72":"38");c.lineWidth=1.7;c.stroke(q.path);
  }
  c.restore();
}
export function drawResourceSites(c,s,t,visible,images){
  for(const node of resourceSites(s)){
    if(!visible(node,120))continue;
    const used=s.ops.recovered?.[node.id]!=null;
    const im=images.detail?.((node.id+mapFor(s).sector)%8,0);
    c.save();c.globalAlpha=used?.66:1;
    if(im){
      const columns=im.width/im.height>1.5?10:4,size=im.width/columns;
      c.drawImage(im,0,0,size,size,node.x-48,node.y-80,96,96);
    }
    drawSignal(c,used?"check":node.icon,node.x,node.y+15,30,node.color,t,used?"plain":"normal");
    c.restore();
  }
}
export function drawOpsGround(c,s,ui,now,image,visible,images,forecast){
  if(!s.ops)return;
  const t=now/1000,routes=activeRoutes(s);
  perimeter(c,s,image,visible,t);
  for(const patch of s.ops.terrain){
    if(!visible(patch,550))continue;
    const v=patch.type;
    if(v<2){
      const path=routes[patch.lane].path.filter(p=>(p.u??p.len)>=patch.from&&(p.u??p.len)<=patch.to);
      if(v===1){
        trace(c,path,"#35291f",71);trace(c,path,"#927252",54);trace(c,path,"#dfba73",3,[18,20]);
        stampOps(c,image,"ops5/obra-2",patch.x,patch.y,126,0,0,8);
        for(const [i,p] of path.filter((_,j)=>j%5===2).entries())stampOps(c,image,"ops5/obra-"+(i%2?3:9),p.x,p.y,62,p.dir,0,8);
      }else{
        trace(c,path,"#312d28",80);trace(c,path,"#a59070",65);trace(c,path,"#efc778",3,[20,15]);
        for(const [i,p] of path.filter((_,j)=>j%4===1).entries())stampOps(c,image,"ops5/obra-"+(i%2),p.x,p.y,134,p.dir,0,8);
      }
    }else{
      if(v===2){
        trace(c,[patch.source,patch],"#5a593c",108);
        trace(c,[patch.source,patch],"#3a756d",89);
        trace(c,[patch.source,patch],"#387d83",68);
        trace(c,[patch.source,patch],"#a2cec38c",3,[18,27]);
        stampOps(c,image,"ops5/obra-5",patch.source.x,patch.source.y,120,0,0,8);
        const mid={x:(patch.source.x+patch.x)/2,y:(patch.source.y+patch.y)/2};
        stampOps(c,image,"ops5/obra-10",mid.x,mid.y,110,0,0,8);
      }
      const r=patch.r;
      waterBasin(c,patch,images,t);
      const anchor=v===2?6:4;
      stampOps(c,image,"ops5/obra-"+anchor,patch.x-r*.65,patch.y-r*.33,112,0,0,8);
      stampOps(c,image,"ops5/obra-"+(v===2?7:11),patch.x+r*.58,patch.y+r*.27,104,2,0,8);
    }
  }
  if(ui.showNet!==false){
    const graph=networkFor(s);
    if(s.rules>=7)networkPaving(c,s,graph,visible);
    for(const {a,b,power,efficiency} of graph.edges){
      if(!visible(a,440)&&!visible(b,440))continue;
      const theme=clanStyles[crew[s.players[a.owner].pilot].faction];
      if(s.rules>=7){
        c.save();c.globalAlpha=power?Math.max(.45,efficiency):.42;
        routedLink(c,image,"simplicidad/cable-"+(s.players[a.owner].pilot%5),a,b,power?t:0);c.restore();continue;
      }
      // Carcasa física con articulaciones, canal de luz y corriente direccional.
      trace(c,[{x:a.x+4,y:a.y+7},{x:b.x+4,y:b.y+7}],"#14212a91",18);
      trace(c,[a,b],"#24282a",15);trace(c,[a,b],power?theme.line:"#846b51",10);
      trace(c,[a,b],power?"#102e37":"#463b30",6);
      if(power){
        c.save();c.lineDashOffset=-t*72;
        trace(c,[a,b],efficiency<.8?"#ffc77c":theme.color,4,[14,10]);
        c.restore();
        const length=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),n=Math.max(1,Math.ceil(length/100));
        for(let i=0;i<n;i++){
          const f=(t*.52+i/n+(a.site%19)/19)%1,x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
          circle(c,x,y,5,"#fff5ca");
        }
      }else trace(c,[a,b],"#df876885",3,[10,14]);
      circle(c,a.x,a.y,8,"#20363b",power?theme.line:"#a88963",2);
      circle(c,b.x,b.y,8,"#20363b",power?theme.line:"#a88963",2);
    }
    if(s.rules>=7)routesForMaterials(c,s,graph,image,visible,t,forecast);
    if(ui.site!=null){
      const existing=s.buildings.find(b=>b.site===ui.site),spot=siteAt(mapFor(s),ui.site);
      const candidate=existing||(spot&&ui.build!=null?{...spot,site:spot.id,owner:ui.seat,lv:1,work:isTower(ui.build)?null:ui.build-WORK,on:true}:null);
      if(candidate){
        if(candidate.work>=3){
          circle(c,candidate.x,candidate.y,connectionRadius(s,candidate),"#62e8cb0b","#79d5ca88",3);
          circle(c,candidate.x,candidate.y,consumerRadius(s,candidate),null,"#b7ffd5aa",2);
        }
        if(!existing)for(const link of connectionCandidates(s,candidate).slice(0,12))trace(c,[candidate,link.b],link.powered?"#acffdc":"#e0be83",4,[12,8]);
      }
    }
    for(const {a,b} of graph.supports||[]){
      if(!visible(a,270)&&!visible(b,270))continue;
      c.save();c.globalAlpha=.85;routedLink(c,image,"simplicidad/cable-"+(s.players[a.owner].pilot%5),a,b,t);c.restore();
    }
    for(const pair of graph.links){
      if(!visible(pair.a,280)&&!visible(pair.b,280))continue;
      if(s.rules>=7){c.save();c.globalAlpha=pair.online?.73:.42;routedLink(c,image,"simplicidad/cable-"+(s.players[pair.a.owner].pilot%5),pair.a,pair.b,pair.online?t:0);c.restore();continue;}
      c.save();c.lineDashOffset=t*45;trace(c,[pair.a,pair.b],pair.rule.color+(pair.allied?"cd":"a0"),pair.online?4:2,[9,14]);c.restore();
      if(pair.online)circle(c,(pair.a.x+pair.b.x)/2,(pair.a.y+pair.b.y)/2,11,"#173f45",pair.rule.color,3);
    }
  }
  if(modern(s)){
    const event=s.ops.biome||s.phase==="plan"&&biomeForecast(s);
    if(event&&!event.resolved&&visible(event,event.r+100)){
      const spec=biomeOf(s),good=event.active?event.mitigated:biomePrepared(s,event),color=good?"#8ee5c1":spec.color;
      c.save();
      const opacity=event.active?.10:.035;
      circle(c,event.x,event.y,event.r,color+Math.round(opacity*255).toString(16).padStart(2,"0"));
      c.lineDashOffset=-t*36;c.setLineDash([19,12]);
      circle(c,event.x,event.y,event.r,null,color+"85",2.5);c.setLineDash([]);
      for(let i=0;i<6;i++){
        const a=i*tau/6+t*.12,r=event.r*(event.active?.78+.10*Math.sin(t*2+i):.88);
        drawSignal(c,spec.icon,event.x+Math.cos(a)*r,event.y+Math.sin(a)*r,29,color,t,"plain");
      }
      drawSignal(c,good?"check":spec.icon,event.x,event.y,61,color,t,good?"normal":"warning");
      c.restore();
    }
  }
  drawHeatmap(c,s,ui.heat,now);
  for(const r of s.ops.requests.filter(r=>!r.done&&r.until>s.clock)){
    if(!visible(r,100))continue;
    const a=roles[s.players[r.from].role].color;
    circle(c,r.x,r.y,75,null,a,4);circle(c,r.x,r.y,35,a+"55",a,3);
    c.font="bold 27px system-ui";c.fillStyle=a;c.textAlign="center";c.fillText("J"+(r.from+1)+" !",r.x,r.y-83);
  }
}
export function drawObjective(c,s,o,p,t,turn,image){
  const isCapture=s.ops.mission===4,bar=isCapture?o.capture:o.hp,selected=o.guard>0;
  const color=isCapture?bar>=100?"#82edb2":"#f0cb75":o.hp<35?"#ff806b":"#91e5da";
  circle(c,p.x,p.y+10,44,"#152c2d99",selected?color:"#d3b78f",3);
  stampOps(c,image,"ops5/objetivo-"+o.type,p.x,p.y-12,o.mobile?152:135,o.dir+turn,
    o.mobile&&!o.arrived?Math.floor(t*7)%8:Math.floor(t*2)%8);
  c.fillStyle="#182b33";c.fillRect(p.x-49,p.y-76,98,15);
  c.fillStyle=color;c.fillRect(p.x-47,p.y-74,94*bar/100,11);
  c.font="bold 20px system-ui";c.textAlign="center";c.strokeStyle="#10262e";c.lineWidth=5;c.fillStyle=color;
  const text=o.arrived?"A salvo":isCapture?Math.floor(bar)+" %":(o.mobile?"Escolta ":"Puesto ")+(o.id+1);
  c.strokeText(text,p.x,p.y-85);c.fillText(text,p.x,p.y-85);
}
export function drawOpsSignals(c,s,now,pos,image,visible,reduce){
  if(!s.ops)return;
  const latest=s.events.filter(f=>f.type==="incident"&&s.clock-f.t<52).slice(-15);
  let times=signalTimes.get(s);if(!times){times=new Map();signalTimes.set(s,times);}
  for(const key of times.keys())if(!latest.some(f=>f.n===key))times.delete(key);
  for(const f of latest){
    if(!visible(f,f.r))continue;
    const p=pos(f),im=image("ops5/fx-"+f.art);
    if(!im)continue;
    if(!times.has(f.n))times.set(f.n,now);
    const age=Math.max((now-times.get(f.n))/50,s.clock-f.t);
    if(age>=52)continue;
    const pose=reduce?8:Math.min(19,Math.floor(age*20/52)),w=im.width/5;
    const size=(f.r||150)*1.7,cx=(pose%5)*w,cy=Math.floor(pose/5)*w;
    c.drawImage(im,cx,cy,w,w,p.x-size/2,p.y-size/2,size,size);
  }
}
