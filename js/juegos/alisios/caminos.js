// Geometría de calzadas, rampas, terraplenes y pasos a distinto nivel.
// Los centros siempre proceden de la ruta del motor. La erosión sólo modifica el arcén.
import {at,dist,dice} from "./mapas.js";
import {bound,mix,hash,path,polygon,oval,line,drop,makeCanvas,cell,upright} from "./pintura.js";
import {staticTile} from "./tiles.js";

const sand=["#926547","#9c967a","#5b6650","#7b97a0","#71443d","#77706c","#6d5741","#68627b"];
const rock=["#74412c","#5f5d50","#434c42","#506878","#342e30","#4b4340","#34312b","#404052"];
const rail=["#a97c49","#a69365","#8a9166","#a0adb3","#b47745","#a58c73","#977e4e","#a69dc1"];
const signs=["#daba82","#e4c98b","#bfd391","#d8e6e1","#ebad68","#ccaf89","#d3b477","#ad9ff8"];
const roadColor=["#403e38","#41433a","#393e34","#434e55","#333132","#37383a","#33312e","#393746"];
const roadSeed=map=>498173+map.id*14207;
function pointsOf(lane,laneIndex,seed){
  const count=Math.ceil(lane.length/13),points=[];
  for(let i=0;i<=count;i++){
    const len=i/count*lane.length,p=at(lane,len);
    const a=at(lane,Math.max(0,len-9)),b=at(lane,Math.min(lane.length,len+9));
    const angle=Math.atan2(b.y-a.y,b.x-a.x);
    // La variación continua evita quiebres en las curvas. Los bordes tienen daños locales.
    const wave=Math.sin(len*.0031+seed)*4.4+Math.sin(len*.019+seed)*2.8;
    const widths=[0,1].map(side=>29+wave+hash(seed+i*17+side*191)*4-
      (hash(seed+i*97+side*207)<.11?7:0));
    points.push({...p,i,len,lane:laneIndex,angle,nx:-Math.sin(angle),ny:Math.cos(angle),widths,
      level:bound(Math.floor(p.z+.44),0,4)});
  }
  return points;
}
function edge(p,side,extra=0){
  const r=p.widths[side>0?0:1]+extra;
  return {x:p.x+p.nx*r*side,y:p.y+p.ny*r*side};
}
function outline(points,extra=0){
  const borders=points.map(p=>edge(p,1,extra));
  for(let i=points.length-1;i>=0;i--)borders.push(edge(points[i],-1,extra));
  return borders;
}
function boundsOf(points){
  return points.reduce((b,p)=>({
    l:Math.min(b.l,p.x),r:Math.max(b.r,p.x),t:Math.min(b.t,p.y),b:Math.max(b.b,p.y)
  }),{l:Infinity,r:-Infinity,t:Infinity,b:-Infinity});
}
export function roadGeometry(map){
  const seed=roadSeed(map),lanes=map.lanes.map((l,i)=>pointsOf(l,i,seed+i*319));
  const sections=[];
  const all=lanes.flat(),bins=new Map(),cellSize=150;
  for(const q of all){
    const k=Math.floor(q.x/cellSize)+":"+Math.floor(q.y/cellSize);
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(q);
  }
  function crossingAt(p){
    const x=Math.floor(p.x/cellSize),y=Math.floor(p.y/cellSize);
    for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++){
      const list=bins.get(a+":"+b)||[];
      if(list.some(q=>q.z+.55<p.z&&(q.lane!==p.lane||Math.abs(q.len-p.len)>240)&&dist(q,p)<145))return true;
    }
    return false;
  }
  for(const points of lanes){
    // Los senderos de ascenso se apoyan en laderas en los tramos despejados.
    // Cerca de una vía inferior se convierten en viaductos de hierro.
    function kind(p){
      if(!p.level)return "ground";
      if(map.style!=="Ascenso"&&p.level<3)return "bridge";
      const crossing=crossingAt(p);
      return crossing?"bridge":"terrace";
    }
    let group=[points[0]],type=kind(points[0]),floor=points[0].level;
    function add(){
      if(group.length<2)return;
      const border=outline(group);
      sections.push({points:group,floor,type,lane:group[0].lane,border,bounds:boundsOf(border)});
    }
    for(let i=1;i<points.length;i++){
      const next=points[i],newType=kind(next);
      if(newType!==type||next.level!==floor){
        group.push(next);add();group=[points[i-1],next];floor=next.level;type=newType;
      }else group.push(next);
    }
    add();
  }
  sections.sort((a,b)=>a.floor-b.floor);
  return {lanes,sections,seed};
}

function trace(c,points,width,color,delta=0){
  c.save();c.lineJoin="round";c.lineCap="round";
  path(c,delta?points.map(p=>({...p,y:p.y+delta})):points);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();c.restore();
}
function strokeEdge(c,section,side,offset,color,width){
  const pts=section.points.map(p=>edge(p,side,offset));
  path(c,pts);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function pattern(c,images,type,index,size){
  const tile=makeCanvas(size,size),g=tile.getContext("2d");
  if(!staticTile(g,images,type,3,0,0,size,size)&&!cell(g,images.materials,index,3,2,0,0,size,size))return null;
  return c.createPattern(tile,"repeat");
}
function roadBed(c,section,sector,material,stone,bounds=null){
  const {points,border,floor,type}=section;
  c.save();c.lineJoin="round";
  const shoulder=outline(points,9);
  polygon(c,shoulder,sand[sector]+"a8");
  if(stone){
    c.save();path(c,shoulder,true);c.clip();
    c.globalAlpha=.57;c.fillStyle=stone;
    const b=boundsOf(shoulder);c.fillRect(b.l,b.t,b.r-b.l,b.b-b.t);c.restore();
  }
  polygon(c,outline(points,2),rock[sector]+"b8");
  polygon(c,border,roadColor[sector]);
  if(material){
    c.save();path(c,border,true);c.clip();c.globalAlpha=floor ? .62 : .51;
    c.fillStyle=material;
    const b=section.bounds;c.fillRect(b.l-1,b.t-1,b.r-b.l+2,b.b-b.t+2);c.restore();
  }
  // Restos de bordillo erosionado. Una línea de color sirve de referencia de altura
  // en los pasos elevados y se interrumpe en las secciones reparadas.
  for(const side of [-1,1]){
    c.setLineDash([15,5,3,7]);strokeEdge(c,section,side,0,"#252522d0",2.8);c.setLineDash([]);
    if(!floor){c.setLineDash([27,11,4,8]);strokeEdge(c,section,side,-3,signs[sector]+"76",1.7);c.setLineDash([]);}
    if(floor){
      c.setLineDash([20,5,5,11]);
      strokeEdge(c,section,side,-4,rail[sector],3.1);c.setLineDash([]);
    }
  }
  const seed=12043+section.lane*591+section.points[0].i*17+sector*2852;
  for(let i=0;i<points.length;i++){
    const p=points[i];
    if(bounds&&!inside(p,bounds,90))continue;
    const rng=dice(seed+p.i*719),side=rng()>.5?1:-1;
    c.save();c.translate(p.x,p.y);c.rotate(p.angle);
    const damage=rng(),w=p.widths[side>0?0:1];
    if(damage<.49){
      // Gravilla, alquitrán desprendido y fractura irregular del arcén.
      const q=side*w;
      polygon(c,[{x:-10,y:q+4*side},{x:-7,y:q-4*side},{x:5,y:q-(7+rng()*8)*side},{x:11,y:q+1*side}],
        floor?rock[sector]:sand[sector]);
      for(let n=0;n<6;n++){
        const x=-9+rng()*18,y=q+side*(rng()*13-5);
        oval(c,x,y,.7+rng()*2.7,1+rng(),n%2?rock[sector]:"#b2a28a");
      }
    }
    if(damage>.81){
      const a=side*(w-2),b=side*(7+rng()*8);
      line(c,-6,a,-3,a*.72,"#201e1c",1.6);line(c,-3,a*.72,4,b,"#1c1b1a",1.5);
      line(c,4,b,0,b*.56,"#1c1b1a99",1);
      line(c,-2,a*.76,-8,a*.55,"#b3a48776",1);
    }
    if(p.i%6===0&&damage>.55){
      // Placa de reparación, soldadura imperfecta y pernos.
      const y=side*(12+rng()*8),length=10+rng()*15;
      c.fillStyle="#211f22a6";c.fillRect(-length*.5-2,y-6,length+4,12);
      c.fillStyle=floor?"#73665b":"#807263";c.fillRect(-length*.5,y-5,length,10);
      line(c,-length*.5,y-4,length*.5,y-4,"#c9af7b85",1);
      for(const x of [-length*.5+2,length*.5-2])for(const d of [-1,1])oval(c,x,y+d*3,1.2,1.2,"#282327");
    }
    if(floor&&p.i%3===0){
      // Juntas y traviesas reales sólo sobre los puentes metálicos.
      const col=type==="terrace"?"#2a29278c":"#222126b6";
      line(c,0,-p.widths[1]+4,0,p.widths[0]-4,col,2);
    }
    if(p.i%4===0&&rng()>.26){
      const paint=(p.i%12===0)?"#d6be84a8":"#d0c2a270";
      const len=7+rng()*5;
      line(c,-len,0,len*.6,.8*(rng()-.5),paint,2.5);
      if(rng()<.24)line(c,-len,-1,len*.6,1,"#443e3a90",1);
    }
    c.restore();
  }
  c.restore();
}

function stoneFace(c,top,bottom,sector,rng,material,vertical){
  const face=[...top,...bottom.slice().reverse()],b=boundsOf(face);
  c.save();polygon(c,face,rock[sector]);path(c,face,true);c.clip();
  if(material){
    c.globalAlpha=.87;c.fillStyle=material;c.fillRect(b.l,b.t,b.r-b.l,b.b-b.t);c.globalAlpha=1;
  }
  // Vetillas horizontales y piedra quebrada con sombra en las capas inferiores.
  for(let j=0;j<top.length-1;j++){
    const a=top[j],v=top[j+1],d=bottom[j],e=bottom[j+1],m=.25+.07*Math.sin(j*.36)+rng()*.06;
    const u={x:mix(a.x,d.x,m),y:mix(a.y,d.y,m)},q={x:mix(v.x,e.x,m),y:mix(v.y,e.y,m)};
    polygon(c,[a,v,q,u],"#e0c09520");
    line(c,u.x,u.y,q.x,q.y,"#1d1c1b69",2.1);
    const h=.71+.09*Math.sin(j*.46);
    const low={x:mix(a.x,d.x,h),y:mix(a.y,d.y,h)},right={x:mix(v.x,e.x,h),y:mix(v.y,e.y,h)};
    polygon(c,[low,right,e,d],"#1c181d51");
    if(rng()>.70&&j%2===0){
      const k={x:mix(a.x,v.x,.40),y:mix(a.y,v.y,.40)},l={x:mix(d.x,e.x,.76),y:mix(d.y,e.y,.76)};
      const mid={x:mix(k.x,l.x,.54)+(vertical?0:4),y:mix(k.y,l.y,.54)+(vertical?4:0)};
      line(c,k.x,k.y,mid.x,mid.y,"#2b2525a8",2.2);line(c,mid.x,mid.y,l.x,l.y,"#302a29a8",2.4);
    }
  }
  c.restore();
  path(c,bottom);c.strokeStyle="#18191c57";c.lineWidth=5;c.stroke();
  path(c,top);c.strokeStyle="#d8c1989a";c.lineWidth=2.6;c.stroke();
}
function terrace(c,section,map,vertical,slate,images){
  const points=section.points,sector=map.sector,rng=dice(981+section.points[0].i*69+map.id*517);
  const sides=points.map(p=>({...p,widths:p.widths.map(w=>w+26+12*Math.sin(p.len*.008+map.id)+hash(p.i*12+map.id)*10)}));
  const top=outline(sides);
  // La pared de roca sigue el borde de la plataforma. Su altura coincide con z de la ruta.
  const below=top.map((p,i)=>{
    const q=sides[i<sides.length?i:2*sides.length-1-i];
    return drop(p,q.z*26+5,vertical);
  });
  polygon(c,below,"#241c1f7c");
  for(const side of [-1,1]){
    const upper=sides.map(p=>edge(p,side)),lower=upper.map((p,i)=>drop(p,sides[i].z*26+5,vertical));
    stoneFace(c,upper,lower,sector,rng,slate,vertical);
  }
  polygon(c,top,sand[sector],"#47362d",4);
  if(slate){
    c.save();path(c,top,true);c.clip();c.globalAlpha=.68;c.fillStyle=slate;
    const b=boundsOf(top);c.fillRect(b.l,b.t,b.r-b.l,b.b-b.t);c.restore();
  }
  for(const side of [-1,1]){
    strokeEdge(c,{points:sides},side,-3,"#d6bb8c7e",3);
    for(let i=3;i<sides.length;i+=9){
      const p=sides[i],q=drop(edge(p,side,0),p.z*23,vertical);
      if(hash(p.i*111+map.id)<.45)continue;
      const size=35+40*hash(p.i*31+map.id);
      upright(c,q,vertical,()=>cell(c,images?.objects,[0,1,1,2,3,1,0,1][sector],4,3,-size*.5,-size*.70,size));
    }
  }
}

function bridge(c,section,map,vertical){
  const points=section.points,sector=map.sector;
  const rng=dice(12383+section.points[0].i*309+map.id*851);
  // Cada apoyo tiene una zapata, una columna con nervaduras y una ménsula superior.
  for(let i=1;i<points.length;i+=11){
    const p=points[i];
    if(p.z<.21)continue;
    upright(c,p,vertical,()=>{
      const height=p.z*30+2,half=19+p.z*1.2;
      oval(c,11,height+5,half+23,14,"#1c1a1e72");
      polygon(c,[{x:-half-7,y:height-4},{x:half+2,y:height-4},{x:half+12,y:height+10},{x:-half-5,y:height+13}],
        "#62554b","#2d2724",3);
      polygon(c,[{x:-half*.7,y:5},{x:half*.7,y:5},{x:half,y:height},{x:-half,y:height}],
        "#51443c","#252729",3);
      c.fillStyle="#736457";c.fillRect(-half*.60,8,half*.48,Math.max(0,height-14));
      for(let y=13;y<height;y+=17){
        line(c,-half*.75,y,half*.78,y+1,"#2d2929",3);
        line(c,-half*.70,y-2,half*.70,y-2,"#b3977370",2);
        if(y+7<height)line(c,-half*.7,y+7,half*.7,y+18,"#9b6446",2);
      }
      c.fillStyle="#28262a";c.fillRect(-half-7,2,2*half+14,10);
      c.fillStyle=rail[sector];c.fillRect(-half-6,3,2*half+12,3);
    });
  }
  // Sombra larga de todo el tablero y diagonales de celosía expuestas.
  const lower=points.map(p=>drop(p,p.z*30+6,vertical));
  trace(c,lower,68,"#160f1460");
  for(const side of [-1,1]){
    const top=points.map(p=>edge(p,side,1)),bottom=top.map((p,i)=>drop(p,Math.max(6,points[i].z*7+6),vertical));
    polygon(c,[...top,...bottom.slice().reverse()],"#3c3431","#282728",2);
    path(c,bottom);c.lineWidth=4;c.strokeStyle="#a37c53";c.stroke();
    for(let j=0;j<bottom.length-3;j+=3){
      const a=top[j],b=bottom[j+3],u=bottom[j],v=top[j+3];
      line(c,a.x,a.y,b.x,b.y,"#c09b68b0",2.8);
      line(c,u.x,u.y,v.x,v.y,"#201b1a",2.4);
      if(rng()>.45)oval(c,b.x,b.y,1.8,1.8,"#b49f75");
    }
  }
}
function gate(c,p,sector,vertical,index,enter=false){
  upright(c,p,vertical,()=>{
    // Bolardo de la vieja instalación, abre una lectura clara cerca de la vía.
    const col=enter?"#e08b47":signs[sector];
    const y=-5;
    oval(c,2,11,34,18,"#1d1a1e88");
    polygon(c,[{x:-25,y:8},{x:-22,y:-24},{x:22,y:-24},{x:25,y:8},{x:19,y:15},{x:-19,y:15}],
      "#453a36","#251f21",3);
    c.fillStyle="#827363";c.fillRect(-19,-22,38,7);
    c.fillStyle="#252527";c.fillRect(-16,-11,32,13);
    for(const x of [-19,19])for(const dy of [-18,7])oval(c,x,dy,3.1,3.1,"#ae9878","#211e1f",1.1);
    for(let j=-2;j<=2;j++)line(c,j*7-2,-8,j*7+1,-1,col,2.4);
    if(enter){
      for(const x of [-7,6]){
        line(c,x-4,y-5,x+3,y,col,3);
        line(c,x+3,y,x-4,y+5,col,3);
      }
    }else{
      c.fillStyle=col;c.font="bold 11px system-ui";c.textBaseline="middle";c.textAlign="center";
      c.fillText(["H₂O","AIR","ACID","ICE","HOT","KV","OIL","OPAL"][sector],0,-18);
    }
    oval(c,-16,-30,4,4,col,"#2b2021",2);oval(c,16,-30,4,4,col,"#2b2021",2);
  });
}
const inside=(p,b,pad=0)=>!b||p.x>=b.l-pad&&p.x<=b.r+pad&&p.y>=b.t-pad&&p.y<=b.b+pad;
const overlaps=(a,b,pad=0)=>!b||a.r>=b.l-pad&&a.l<=b.r+pad&&a.b>=b.t-pad&&a.t<=b.b+pad;
export function road(c,map,mini=false,geometry=null,images={},vertical=false,bounds=null){
  if(mini){
    c.save();c.lineJoin="round";c.lineCap="round";
    for(const lane of map.lanes){
      trace(c,lane.path,74,"#241e20");
      trace(c,lane.path,39,"#dbb97b");
    }
    for(const deck of map.bridges)trace(c,deck.path,26,"#94a0ab");
    c.restore();return;
  }
  const geo=geometry||roadGeometry(map),asphalt=pattern(c,images,14,5,98),slate=pattern(c,images,8,2,115);
  // Los tramos de cada altura se pintan desde el suelo hacia arriba, igual que los
  // convoyes. Las juntas de transición comparten muestras y no quedan huecos.
  for(const section of geo.sections){
    if(!overlaps(section.bounds,bounds,180))continue;
    if(section.floor>0){
      if(section.type==="terrace")terrace(c,section,map,vertical,slate,images);
      else bridge(c,section,map,vertical);
    }
    roadBed(c,section,map.sector,asphalt,slate,bounds);
  }
  for(const [i,lane] of map.lanes.entries()){
    for(const [j,z] of lane.zones.entries())if(inside(z,bounds,100))gate(c,z,map.sector,vertical,j);
    if(inside(lane.path[0],bounds,100))gate(c,lane.path[0],map.sector,vertical,i,true);
  }
  if(map.end.z===4){
    const floorNames=["","I","II","III","IV"];
    for(let floor=1;floor<=4;floor++){
      const section=geo.sections.filter(q=>q.floor===floor).sort((a,b)=>b.points.length-a.points.length)[0];
      if(!section)continue;
      const p=section.points[Math.floor(section.points.length*.23)];
      if(!inside(p,bounds,100))continue;
      upright(c,p,vertical,()=>{
        line(c,0,-14,0,-54,"#373136",6);
        polygon(c,[{x:-25,y:-55},{x:25,y:-55},{x:28,y:-37},{x:-28,y:-37}],"#3d3731","#c5a36e",2);
        c.fillStyle="#f7d39a";c.font="bold 17px Georgia";c.textAlign="center";c.textBaseline="middle";
        c.fillText(floorNames[floor],0,-46);
      });
    }
  }
  return geo;
}

// Casetas, lámparas intermitentes, reflectores mojados y polvo rasante.
export function roadMotion(c,map,geometry,t,weather,vertical,visible,images,reduce=false){
  const {sky}=weather;
  for(const [i,points] of geometry.lanes.entries()){
    for(let j=12;j<points.length-8;j+=23){
      const p=points[j];
      if(!visible(p,85))continue;
      const side=hash(j*31+map.id)>.5?1:-1,n=edge(p,side,7);
      if(reduce||j%3!==0){
        const intensity=.35+.65*Math.pow(Math.max(0,Math.sin(t*2.9+j*1.21+i)),4);
        c.save();c.globalAlpha=intensity;
        oval(c,n.x,n.y,3.3,3.3,"#ffcb67");
        c.restore();
      }else{
        upright(c,n,vertical,()=>{
          const f=(t*.37+hash(j*17+i))%1;
          c.globalAlpha=(1-f)*.5;
          if(images.dust)cell(c,images.dust,Math.floor(f*19),5,4,-34+f*65,-35-f*28,68+55*f,45+22*f);
          else oval(c,0,-f*20,12+23*f,5+11*f,"#c1a98970");
        });
      }
      if(sky===1||sky===5){
        const k=.4+.35*Math.sin(t*2+j);
        c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.globalAlpha=k;
        line(c,-12,8,13,9,"#c1e0f055",2);line(c,-8,10,1,10,"#f9dec577",1);
        c.restore();
      }
    }
  }
  for(const lane of map.lanes){
    for(const p of [lane.path[0],...lane.zones]){
      if(!visible(p,80))continue;
      upright(c,p,vertical,()=>{
        const pulse=.45+.55*Math.pow(Math.max(0,Math.sin(t*4+p.x*.014)),3);
        c.globalAlpha=pulse;
        for(const x of [-16,16])oval(c,x,-30,4.5,4.5,signs[map.sector]);
      });
    }
  }
}
