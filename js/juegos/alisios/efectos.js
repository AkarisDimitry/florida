// Combate visual. Las manchas y los restos se hornean en una capa del mapa.
// Los proyectiles, gases y fragmentos son partículas con trayectoria y vida propia.
import {dist,siteAt,terrainAt,dice} from "./mapas.js";
import {ink,reactions} from "./catalogo.js";
import {family} from "./bestiario.js";
import {deathId,impactId,projectileLife} from "./efectos-catalogo.js";
import {TAU,bound,mix,smooth,hash,line,path,oval,halo,makeCanvas,cell,flipbook} from "./pintura.js";

import {drawSignal as drawCombatIcon} from "./senales.js";
const cream="#fff4d4", ember="#ffad39", metal="#b5a18e";
const SOIL_COLOR={plain:"#ac8b69",water:"#c5edf0",rich:"#89a75d",wind:"#9b998a",kiln:"#927059",relay:"#aa90b7",tar:"#463c28",opal:"#b4a3c3"};
const maxParticles=2600;
const maxDecalsPerFrame=42;
const physics={
  spark:[680,.48],metal:[580,.47],stone:[520,.56],blood:[590,.60],oil:[460,.73],water:[520,.62],
  ember:[160,.79],leaf:[190,.85],glass:[610,.54],dust:[0,1.4],smoke:[0,2.4]
};
const debrisColor=["#3f3430","#734a32",metal,"#ae7d47","#29292a","#ccb19a"];

function position(event,map){
  if(event.x!=null&&event.y!=null)return event;
  return siteAt(map,event.site)||map.end;
}
function paintCell(c,im,index,x,y,size,height=size,rotation=0,alpha=1){
  if(!im||size<=0||height<=0||alpha<=0)return;
  c.save();c.translate(x,y);c.rotate(rotation);c.globalAlpha*=alpha;
  cell(c,im,index,4,3,-size/2,-height/2,size,height);c.restore();
}
function mark(c,images,index,x,y,size,height=size*.90,angle=0,alpha=.88){
  if(images.debris){
    paintCell(c,images.debris,index,x,y,size,height,angle,alpha);
  }else{
    c.save();c.globalAlpha*=alpha;
    oval(c,x,y,size*.41,height*.31,index<2?"#731f1e":index<4?"#25252a":"#47352c");c.restore();
  }
}
function oldScar(f){
  // Los guardados de la revisión anterior no traían el campo z ni cantidad.
  return {...f,z:f.z??0,count:f.count??(f.boss==null&&f.model!=null&&family(f)==="human"?3:1)};
}
function scarSize(f){
  return f.type==="splash"?Math.max(35,f.r*.63):f.type==="leak"?105+Math.min(100,(f.harm||1)*5):
    f.boss!=null?220:f.type==="casualty"?48:family(f)==="human"?90:115;
}
function coverDecal(c,f,geometry,radius,map){
  const level=bound(Math.floor(f.z+.44),0,4);
  for(const section of geometry.sections){
    const box=section.bounds;
    if(section.floor<=level||f.x+radius<box.l||f.x-radius>box.r||f.y+radius<box.t||f.y-radius>box.b)continue;
    c.beginPath();c.rect(-2,-2,map.width+4,map.height+4);
    const poly=section.border;c.moveTo(poly[0].x,poly[0].y);
    for(let j=1;j<poly.length;j++)c.lineTo(poly[j].x,poly[j].y);
    c.closePath();c.clip("evenodd");
  }
}
function paintScar(c,f,images,geometry,map){
  const {x,y}=f,rng=dice(f.n*31721+50117),size=scarSize(f);
  c.save();coverDecal(c,f,geometry,size*1.2,map);
  const angle=rng()*TAU;
  if(f.type==="splash"||f.type==="leak"){
    mark(c,images,f.type==="leak"?5:4,x,y,size,size*.91,angle,.61);
    c.restore();return;
  }
  const kind=family(f),boss=f.boss!=null,count=f.type==="casualty"?Math.max(1,f.count):f.count;
  if(kind==="human"){
    for(let i=0;i<count;i++){
      const a=angle+i*2.399,spread=(i?15+rng()*31:5);
      const u=x+Math.cos(a)*spread,v=y+Math.sin(a)*spread*.80;
      const stain=53+rng()*29;
      mark(c,images,Math.floor(rng()*2),u,v,stain,stain*.78,a,.70+rng()*.23);
      mark(c,images,1,u+Math.cos(a)*13,v+Math.sin(a)*13,stain*.85,stain*.42,a,.78);
      paintCell(c,images.fallen,(f.model+i*3)%8,u,v,43+rng()*15,44+rng()*13,a,.98);
      for(let j=0;j<4;j++){
        const t=a+(rng()-.5)*2,r=17+rng()*38;
        mark(c,images,j%2,u+Math.cos(t)*r,v+Math.sin(t)*r*.75,7+rng()*14,6+rng()*10,t,.58+rng()*.32);
      }
    }
  }else if(kind==="mutant"){
    mark(c,images,0,x,y,size*1.12,size*.74,angle,.78);
    mark(c,images,1,x+19*Math.cos(angle),y+16*Math.sin(angle),size*.93,size*.43,angle,.82);
    paintCell(c, images.fallen, 8+(f.model>>3)%4, x,y,size*.70,size*.62,angle,.98);
    for(let j=0;j<6;j++){
      const t=rng()*TAU,r=size*(.16+rng()*.53);
      mark(c,images,0,x+Math.cos(t)*r,y+Math.sin(t)*r*.7,12+rng()*20,7+rng()*13,t,.78);
    }
  }else{
    mark(c,images,boss?5:4,x,y,size*1.02,size*.74,angle,.88);
    const n=boss?5:2;
    for(let j=0;j<n;j++){
      const a=angle+j*2.1,d=rng()*size*.28;
      const u=x+Math.cos(a)*d,v=y+Math.sin(a)*d*.75;
      mark(c,images,2+j%2,u,v,size*(.58+rng()*.30),size*(.34+rng()*.25),a,.79+rng()*.16);
    }
    paintCell(c,images.debris,boss?11:9,x,y,size*(boss?.62:.67),size*.60,angle*.62,.98);
    for(let j=0;j<(boss?9:4);j++){
      const a=rng()*TAU,d=size*(.23+rng()*.55),u=x+Math.cos(a)*d,v=y+Math.sin(a)*d*.73;
      const k=6+Math.floor(rng()*6),q=(boss?23:13)+rng()*size*.19;
      paintCell(c,images.debris,k,u,v,q,q*.82,rng()*TAU,.91);
      if(j%3===0)mark(c,images,3,u,v,q*1.6,q*.75,a,.64);
    }
  }
  c.restore();
}
function fireLifetime(f){
  const kind=f.model!=null?family(f):"diesel";
  if(f.type==="casualty")return 0;
  if(f.type==="splash")return f.el===3&&f.n%3===0?21:0;
  if(f.type==="leak")return 24;
  if(f.boss!=null)return 62;
  if(kind==="diesel")return 27+hash(f.n)*21;
  return f.el===3?12+hash(f.n)*14:0;
}
function addLight(c,p,size,col,amount){
  c.save();c.globalCompositeOperation="screen";
  halo(c,p.x,p.y,size,col,amount,.68);
  c.restore();
}

// Un mosaico de huellas se pinta y se conserva por bloques de 480 m. La
// memoria depende de la cámara; si se expulsa un bloque reaparece al volver.
function scarLayer(map,geometry){
  const size=480,tiles=new Map(),limit=innerWidth<700?14:26;
  let serial=0;
  function tile(i,j){
    const key=i+":"+j;
    if(!tiles.has(key))tiles.set(key,{x:i*size,y:j*size,marks:[],low:null,high:null,last:0});
    return tiles.get(key);
  }
  function paint(layer,f,images){
    const c=layer.context;
    if(f.type==="drop"){
      c.save();coverDecal(c,f,geometry,f.size*1.8,map);
      if(f.color)oval(c,f.x,f.y,f.size*f.spread,f.size*.34,f.color);
      else paintCell(c,images.debris,f.fragment,f.x,f.y,f.size*1.4,f.size,f.angle,.65);
      c.restore();
    }else paintScar(c,f,images,geometry,map);
  }
  function add(f){
    const r=f.type==="drop"?f.size*2:scarSize(f)*1.65;
    const left=Math.max(0,Math.floor((f.x-r)/size)),top=Math.max(0,Math.floor((f.y-r)/size));
    const right=Math.min(Math.ceil(map.width/size)-1,Math.floor((f.x+r)/size));
    const bottom=Math.min(Math.ceil(map.height/size)-1,Math.floor((f.y+r)/size));
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
      const record=tile(i,j);
      if(f.type==="drop"&&record.marks.length>=480)continue;
      record.marks.push(f);

    }
  }
  function allocate(record,key,scale){
    const surface=makeCanvas(Math.ceil(size*scale),Math.ceil(size*scale)),context=surface.getContext("2d");
    context.setTransform(scale,0,0,scale,-record.x*scale,-record.y*scale);
    record[key]={surface,context,pending:0};return record[key];
  }
  function advance(layer,record,images,deadline){
    while(layer.pending<record.marks.length&&performance.now()<deadline)paint(layer,record.marks[layer.pending++],images);
  }
  function draw(c,bounds,images){
    serial++;
    let builds=0;
    const deadline=performance.now()+3.4;
    const close=(bounds.r-bounds.l)*(bounds.b-bounds.t)<size*size*(limit-5);
    for(const record of tiles.values()){
      if(record.x+size<bounds.l||record.x>bounds.r||record.y+size<bounds.t||record.y>bounds.b)continue;
      if(!record.low&&builds<5&&performance.now()<deadline){allocate(record,"low",.47);builds++;}
      if(record.low)advance(record.low,record,images,deadline);
      if(close&&!record.high&&builds<5&&performance.now()<deadline){allocate(record,"high",1.45);builds++;}
      if(close&&record.high){advance(record.high,record,images,deadline);record.last=serial;}
      const layer=close&&record.high?.pending===record.marks.length?record.high:record.low;
      if(layer)c.drawImage(layer.surface,record.x,record.y,size,size);
    }
    const loaded=[...tiles.values()].filter(t=>t.high);
    if(loaded.length>limit){
      loaded.sort((a,b)=>a.last-b.last);
      for(const t of loaded.slice(0,loaded.length-limit)){
        t.high.surface.width=t.high.surface.height=0;t.high=null;
      }
    }
  }
  return {add,draw,get pixels(){return [...tiles.values()].reduce((n,r)=>n+(r.low?.surface.width||0)**2+(r.high?.surface.width||0)**2,0);},
    destroy(){for(const r of tiles.values())for(const layer of [r.low,r.high])if(layer)layer.surface.width=layer.surface.height=0;tiles.clear();}};
}

function shortDamage(n){return n>=10?Math.round(n).toLocaleString("es"):n>=1?String(Math.round(n*10)/10):String(Math.round(n*100)/100);}
const damageIcons=["➤","◈","✚","✹","ϟ"];
function resilience(f){
  if(f.affinity===0)return "immune";
  if(f.plated)return "shield";
  if(f.affinity<100)return "resist";
  if(f.resisted)return "reflect";
  return "";
}
export function combatEffects(map,geometry,sound,disturb,reduce=false){
  const decals=scarLayer(map,geometry);
  let particles=[],pool=[],bursts=[],fires=[],projectiles=[],signals=[],sequences=[],numbers=[],lastEvent=0,lastScar=0;
  let painted=0,quality=1,started=false,images={},impactCount=0,deathCount=0,resistedCount=0;
  // Se evita que una casilla de actuación llena en red monopolice la memoria.
  // Los efectos transitorios tienen un límite; las manchas y los cadáveres ya
  // impresos permanecen en la capa durante la expedición completa.
  function particle(kind,f,n,rng,now,speed,size,countFactor=1,angle=null){
    if(particles.length>=Math.floor(maxParticles*quality*(reduce?.21:1)))return;
    const [gravity,drag]=physics[kind],a=angle==null?rng()*TAU:angle+(rng()-.5)*.93;
    const v=speed*(.22+.78*rng()),z0=kind==="spark"?10:kind==="smoke"?4:3;
    const vz=(kind==="smoke"||kind==="dust")?25+45*rng():Math.min(kind==="spark"?410:270,speed*(.28+.7*rng()));
    const lifetime=kind==="smoke"?2.7+rng()*3.9:kind==="dust"?1.5+2.8*rng():kind==="ember"?1.3+2.8*rng():
      kind==="metal"?1.5+1.4*rng():1.0+rng()*.8;
    const p=pool.pop()||{};
    Object.assign(p,{kind,x:f.x+(rng()-.5)*12*countFactor,y:f.y+(rng()-.5)*12*countFactor,z0,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.80,
      vz,gravity,drag,life:lifetime,at:now,size:size*(.45+rng()*.9),angle:rng()*TAU,spin:(rng()-.5)*12,
      col:kind==="blood"?(rng()>.55?"#c63e2b":"#701d22"):kind==="oil"?(rng()>.6?"#3f2b21":"#1d2022"):
      kind==="water"?"#bbecf6":kind==="leaf"?"#aeb575":kind==="glass"?"#ced7ce":
      kind==="spark"||kind==="ember"?(rng()>.5?"#fff2ad":"#ff8d2e"):SOIL_COLOR[terrainAt(map,f)]||debrisColor[n%debrisColor.length],
      fragment:6+Math.floor(rng()*6),landed:false,seed:rng(),level:f.z??0});
    const aTime=gravity>0?(p.vz+Math.sqrt(p.vz*p.vz+2*gravity*p.z0))/gravity:lifetime;
    p.land=aTime;if(gravity>0)p.life=Math.max(lifetime,aTime+.14);
    particles.push(p);
  }
  function cloudBurst(f,now,kind,r,scale=1,delay=0){
    const seed=hash(f.n*17921+Math.floor(r)*132+delay),n=Math.floor(hash(f.n*213+delay)*4);
    bursts.push({x:f.x,y:f.y,z:f.z??0,start:now+delay,kind,r:r*scale,life:kind==="fire"?1.65+seed*.65:
      kind==="liquid"?.62:1.9+seed*.8,angle:seed*TAU,seed,n});
    if(bursts.length>105)bursts.splice(0,bursts.length-105);
  }
  function spray(f,now,count,kind,speed,size,base=1,angle=null){
    const rng=dice(f.n*192841+count*312+kind.charCodeAt(0)*751);
    const n=Math.max(1,Math.ceil(count*quality*(reduce?.24:1)));
    for(let j=0;j<n;j++)particle(kind,f,j,rng,now,speed,size,base,angle);
  }
  function impact(f,now,r,heavy=false,kind="fire"){
    const p={...f,r};
    const water=terrainAt(map,p)==="water";
    if(water&&kind==="dust")kind="liquid";
    cloudBurst(p,now,kind,r);
    if(heavy){
      cloudBurst({...p,x:p.x-r*.2,y:p.y+r*.16},now,kind,r*.67,1,94);
      cloudBurst({...p,x:p.x+r*.28,y:p.y-r*.13},now,"fire",r*.81,1,210);
    }
    spray(p,now,heavy?91:35,"spark",r*3.1,3.5,1.2);
    spray(p,now,heavy?33:13,water?"water":"stone",r*2.05,6.3,1.3);
    spray(p,now,heavy?17:6,"ember",r*.86,4,1.2);
    spray(p,now,heavy?12:5,water?"smoke":"dust",r*.69,51+r*.15);
    if(!reduce)disturb(p.x,p.y,r*1.42,now/1000,heavy?1.25:.72);
  }
  function sequence(f,now,kind,r,life){
    const id=kind==="death"?deathId(f.model,f.boss):f.impact??impactId(f.mode);
    const angle=kind==="impact"?f.angle??(f.dir||0)*TAU/16:(f.dir||0)*TAU/16;
    const important=kind==="death"||f.explosive||f.boss!=null;
    const duplicate=!important&&sequences.find(q=>q.kind===kind&&q.id===id&&q.target===f.id&&Math.abs(q.start-now)<90);
    if(!duplicate)sequences.push({kind,id,x:f.x,y:f.y,z:f.z,r,life,start:now,angle,important,seed:f.n,target:f.id,theme:kind==="death"?(family(f)==="mutant"?2:family(f)==="diesel"||f.boss!=null?0:-1):f.explosive?[1,1,2,0,3][f.el??0]:-1});
    const cap=Math.round(95*quality+30);
    if(sequences.length>cap){
      const index=sequences.findIndex(q=>!q.important);
      sequences.splice(index<0?0:index,1);
    }
    if(kind==="death")deathCount++;else impactCount++;
  }
  function death(f,now){
    const kind=family(f),chief=f.boss!=null,count=Math.max(1,f.count??1);
    const r=f.type==="casualty"?95+count*16:chief?365:kind==="diesel"?222:kind==="mutant"?186:130+count*20;
    sequence(f,now,"death",r,chief?1.56:kind==="diesel"?1.25:1.00);
    if(kind==="diesel"||chief){
      spray(f,now,chief?35:18,"metal",r*1.1,11,1.2);
      spray(f,now,chief?22:11,"spark",r*1.25,3.3);
      spray(f,now,chief?24:12,"oil",r*.78,5.3);
      spray(f,now,chief?9:4,"smoke",r*.28,46+r*.14);
      if(!reduce)disturb(f.x,f.y,r*.72,now/1000,chief?1.3:.80);
    }else {
      spray(f,now,kind==="human"?16+count*8:36,"blood",r*.95,4.4,1.2);
      spray(f,now,kind==="human"?4+count*4:9,"dust",r*.43,24+r*.16);
      if(kind==="mutant")spray(f,now,9,"stone",r*.75,5.6);
    }
  }
  function contact(f,now){
    const immune=f.affinity===0,res=resilience(f),id=f.id;
    const existing=numbers.find(n=>n.id===id&&n.el===f.el&&n.resistance===res&&Math.abs(now-n.latest)<235&&now-n.start<460);
    if(existing){
      existing.amount+=f.damage;existing.absorb+=f.absorb;existing.latest=now;
      existing.x=f.x;existing.y=f.y;
    }else{
      numbers.push({id,x:f.x,y:f.y,z:f.z,boss:f.boss,el:f.el,start:now,latest:now,amount:f.damage,absorb:f.absorb,resistance:res,seed:f.n});
      if(numbers.length>165)numbers.shift();
    }
    if(res)resistedCount++;
    if(!f.direct)return;
    const heavy=f.impact%2===1,blast=f.explosive;
    const r=blast?(heavy?285:205):heavy?146:106;
    sequence(f,now,"impact",r,blast?1.13:heavy?.79:.55);
    if(f.absorb>=f.damage&&f.damage>0||immune)spray(f,now,7,"spark",126,2.6);
    else if(blast){
      spray(f,now,heavy?24:13,"spark",r*1.02,2.9);
      spray(f,now,heavy?12:6,"stone",r*.77,5.1);
      if(!reduce)disturb(f.x,f.y,r*.65,now/1000,.63);
    }
  }
  function sync(s,now,art,viewQuality,pan){
    images=art;quality=viewQuality;
    const persistent=s.scars||[];
    if(images.debris&&images.fallen){
      let low=0,high=persistent.length;
      while(low<high){
        const mid=(low+high)>>1;
        if(persistent[mid].n>lastScar)high=mid;else low=mid+1;
      }
      // Al reanudar se reconstruyen los restos en lotes para no detener el hilo.
      const deadline=performance.now()+3.8;
      for(let j=low;j<Math.min(persistent.length,low+maxDecalsPerFrame)&&(j===low||performance.now()<deadline);j++){
        const f=oldScar(persistent[j]);decals.add(f);
        lastScar=f.n;painted++;
        const life=fireLifetime(f),age=(s.clock-f.t)/20;
        if(life&&age<life&&!fires.some(b=>b.n===f.n)){
          fires.push({...f,start:now-age*1000,life,size:scarSize(f),seed:hash(f.n*31)});
        }
      }
    }
    for(const raw of s.events){
      if(raw.n<=lastEvent)continue;
      lastEvent=raw.n;
      if(s.clock-raw.t>(started?30:16))continue;
      const p=position(raw,map),f=oldScar({...raw,x:p.x,y:p.y});
      const at=now+1000*(f.delay||0);
      if(f.type==="death"||f.type==="casualty")death(f,at);
      else if(f.type==="strike")contact(f,at);
      else if(f.type==="splash"&&f.mode){
        signals.push({...f,start:at,life:.74});
      }else if(f.type==="splash"||f.type==="raid"||f.type==="leak")impact(f,at,f.r||(f.type==="leak"?82+Math.min(85,(f.harm||1)*3):68),f.type==="leak",f.el===1?"liquid":"fire");
      else if(f.type==="hit"){
        if(f.shielded)spray(f,at,6,"spark",105,2.8);
        else {
          const kind=family(f);spray(f,at,kind==="diesel"?6:9,kind==="diesel"?"spark":"blood",126,3.1,1,f.dir*TAU/16+Math.PI);
          if(kind==="diesel"&&f.n%3===0)spray(f,at,4,"oil",76,2.3);
        }
      }else if(f.type==="shot"||f.type==="arc"){
        projectiles.push({...f,start:now,life:projectileLife(f.mode)});
        if(f.type==="shot"&&f.index===0){
          spray(f,now,7,"spark",88,2.3,1,Math.atan2(f.v-f.y,f.u-f.x));
          if(["salvo","cluster","blast","rail","line","burst"].includes(f.mode))spray(f,now,3,"smoke",46,19,1);
        }
      }else{
        if(f.type==="combo"){
          const repeat=signals.find(q=>q.type==="combo"&&q.id===f.id&&now-q.start<580&&dist(q,f)<144);
          if(repeat){repeat.count=(repeat.count||1)+1;continue;}
        }
        signals.push({...f,start:now,life:f.type==="boss"?1.25:f.type==="power"?1.1:.86});
        if(["merge","upgrade","build","ultimate","combo","vortex"].includes(f.type))
          spray(f,now,f.type==="ultimate"?42:18,"spark",125,3.0);
      }
      if(!["hit","arc"].includes(f.type)||f.n%3===0)sound(f,pan?.(f)??0);
    }
    started=true;
    // Para partidas importadas de una versión sin historial, los eventos frescos
    // siguen produciendo marcas y no se presume una desaparición del enemigo.
    if(!s.scars&&images.debris&&images.fallen){
      const fresh=s.events.filter(f=>f.n>lastScar&&["death","casualty","leak"].includes(f.type));
      for(const f of fresh){decals.add(oldScar(f));lastScar=f.n;painted++;}
    }
    fires=fires.filter(f=>now-f.start<f.life*1000).slice(-65);
    projectiles=projectiles.filter(f=>now-f.start<f.life*1000).slice(-270);
    signals=signals.filter(f=>now-f.start<f.life*1000).slice(-100);
    bursts=bursts.filter(f=>now-f.start<f.life*1000);
    sequences=sequences.filter(f=>now-f.start<f.life*1000);
    numbers=numbers.filter(f=>now-f.latest<780&&now-f.start<1250);
  }
  function drawDecals(c,bounds){decals.draw(c,bounds,images);}
  function drawBurst(c,f,p,age,now,wind){
    const k=bound(age/f.life,0,1),spread=1-Math.exp(-k*6.0),size=f.r*(.45+.95*spread);
    c.save();
    if(f.kind==="liquid"){
      paintCell(c,images.impacts,11,p.x,p.y-size*.17,size,size*.82,f.angle,Math.sin(k*Math.PI)*.75);
      oval(c,p.x,p.y,size*.53*k,size*.29*k,null,"#b7e5f1b8",Math.max(1,7*(1-k)));
    }else{
      // El anillo de polvo y la onda se expanden a ras del suelo mientras la
      // combustión en volumen se enfría y asciende.
      if(k<.52){
        const z=k/.52,r=f.r*(.33+z*1.23);
        paintCell(c,images.impacts,10,p.x,p.y,r*1.9,r*.95,f.angle,(1-z)*.68);
        c.globalAlpha=.62*(1-z);
        oval(c,p.x,p.y,r,r*.56,null,"#fbd89abf",1+7*(1-z));c.globalAlpha=1;
      }
      const im=f.kind==="fire"?images.explosion:images.dust;
      if(f.kind==="fire")flipbook(c,im,k*47,p.x+wind*k*12,p.y-f.r*.13-k*f.r*.32,size*1.22,size);
      else flipbook(c,im,k*19,p.x+wind*k*12,p.y-f.r*.13-k*f.r*.32,size*1.22,size,5,4);
      if(images.impacts){
        const phase=f.kind==="fire"?Math.min(3.999,k*5):7;
        const a=Math.floor(phase),b=Math.min(f.kind==="fire"?4:7,a+1),blend=phase-a;
        const alpha=(1-smooth((k-.57)/.43))*.92;
        const x=p.x+wind*k*16,y=p.y-size*.18-k*f.r*.24;
        paintCell(c,images.impacts,a,x,y,size,size*.91,f.angle*.07,alpha*(1-blend));
        if(b!==a)paintCell(c,images.impacts,b,x,y-2,size*1.03,size,f.angle*.07,alpha*blend);
        if(k>.36)paintCell(c,images.impacts,4+f.n%2,x+wind*k*17,y-size*.14,size*1.21,size*1.18,f.angle,.56*Math.sin((k-.36)/.64*Math.PI));
      }
      if(k<.31)addLight(c,p,f.r*1.9,"#ff8528",.56*(1-k/.31));
    }
    c.restore();
  }
  function drawFires(c,now,pos,visible,wind,weather){
    const damp=weather.sky===1||weather.sky===5 ? .64 : 1;
    // Depósitos adyacentes confluyen en una misma columna de humo. Mantener
    // el incendio de cada carcasa en la bitácora no obliga a dibujar veinte
    // resplandores redundantes cuando se destruye un convoy en una curva.
    const clusters=new Map(),t=now*.001;
    for(const f of fires){
      if(!visible(f,f.size*1.55))continue;
      const age=(now-f.start)/1000;if(age<.36)continue;
      const k=bound(age/f.life,0,1),strength=(.62+.38*Math.sin(Math.PI*Math.min(1,k+.27)))*(1-smooth((k-.72)/.28));
      const key=Math.floor(f.x/96)+":"+Math.floor(f.y/96),r=clusters.get(key);
      if(r){r.x+=f.x;r.y+=f.y;r.count++;r.size=Math.max(r.size,f.size);r.strength=Math.max(r.strength,strength);}
      else clusters.set(key,{x:f.x,y:f.y,count:1,size:f.size,strength,seed:f.seed});
    }
    for(const f of clusters.values()){
      const p=pos({x:f.x/f.count,y:f.y/f.count}),span=f.size*.71*Math.min(1.36,1+.11*(f.count-1));
      const strength=f.strength*damp,phase=f.seed*TAU,flames=quality>.8&&f.count>1&&!reduce?2:1;
      if(!reduce&&quality>.63)addLight(c,p,span*.87,"#f97c2a",strength*.36);
      for(let i=0;i<flames;i++){
        const x=p.x+(i?span*.23:-span*.11),y=p.y;
        const flicker=(.90+.10*Math.sin(t*8+phase+i))*strength;
        c.save();c.globalAlpha=flicker;
        flipbook(c,images.fire,reduce?6:(t*20+f.seed*20+i*7)%20,x,y-span*.24,span*1.27,span*1.68,5,4);
        c.restore();
      }
      if(reduce)continue;
      const plumes=quality>.78?2:1;
      for(let i=0;i<plumes;i++){
        const q=(t*.29+i/plumes+f.seed)%1,size=span*(.66+q*.91),x=p.x+q*wind*56,y=p.y-q*98-span*.29;
        c.save();c.globalAlpha=strength*Math.sin(q*Math.PI)*.72;
        flipbook(c,images.smoke,q*47,x,y,size,size*.78);
        c.restore();
      }
    }
  }
  function landing(p,x,y){
    if(p.landed)return;p.landed=true;
    if(!["blood","oil","metal","stone"].includes(p.kind))return;
    // Las gotas balísticas dejan manchas pequeñas al caer. La huella principal
    // de la baja ya está en el registro persistente.
    if((p.kind==="blood"||p.kind==="oil")&&p.seed>.47){
      decals.add({type:"drop",x,y,z:p.level,size:p.size,spread:.45+p.seed*.55,
        color:p.kind==="blood"?"#781f1ebf":"#26201eb5"});
    }else if(p.kind!=="blood"&&p.kind!=="oil"&&p.seed>.85){
      decals.add({type:"drop",x,y,z:p.level,size:p.size,fragment:p.fragment,angle:p.angle});
    }
  }
  function drawParticles(c,now,pos,visible,wind){
    const surviving=[];
    for(const p of particles){
      const age=(now-p.at)/1000;
      if(age<0){surviving.push(p);continue;}
      if(age>=p.life){pool.push(p);continue;}
      const k=Math.max(0,age),flight=Math.min(k,p.land),slip=Math.max(0,k-p.land);
      const drift=(flight/(1+p.drag*flight)+.18*(1-Math.exp(-slip*5)))*1.04;
      const x=p.x+p.vx*drift+(p.gravity===0?wind*30*k:0);
      const y=p.y+p.vy*drift;
      if(k>=p.land&&p.gravity>0)landing(p,x,y);
      const z=p.gravity===0?p.z0+p.vz*k:Math.max(0,p.z0+p.vz*flight-.5*p.gravity*flight*flight);
      const fade=1-smooth((age/p.life-.56)/.44);
      if(p.gravity>0&&k>=p.land&&["blood","oil","metal","stone"].includes(p.kind)){
        pool.push(p);continue;
      }
      surviving.push(p);
      const point={x,y};
      if(!visible(point,p.size+z+15)||quality<.80&&p.seed>quality&&p.kind!=="blood")continue;
      const u=pos(point),v=u.y-z*.61,r=p.size;
      c.save();c.globalAlpha=fade;
      if(p.kind==="smoke"||p.kind==="dust"){
        const frame=age/p.life,size=r*(1.1+frame*1.7);
        if(p.kind==="smoke")flipbook(c,images.smoke,frame*47,u.x,v,size,size*.89);
        else flipbook(c,images.dust,frame*19,u.x,v,size,size*.89,5,4);
      }else if(p.kind==="spark"||p.kind==="ember"){
        const prevFlight=Math.max(0,flight-.055),pastDrift=prevFlight/(1+p.drag*prevFlight)*1.04,q=pos({x:p.x+p.vx*pastDrift,y:p.y+p.vy*pastDrift});
        const prevZ=Math.max(0,p.z0+p.vz*prevFlight-.5*p.gravity*prevFlight*prevFlight);
        c.save();c.globalAlpha*=.22;line(c,q.x,q.y-prevZ*.61,u.x,v,p.col,r*2.5+2);c.restore();
        line(c,q.x,q.y-prevZ*.61,u.x,v,p.col,r*.85+1);
        if(p.seed>.4)line(c,mix(q.x,u.x,.52),mix(q.y-prevZ*.61,v,.52),u.x,v,"#fff7c8",Math.max(.8,r*.35));
        if(p.kind==="ember")oval(c,u.x,v,r*.66,r*.61,p.col);
      }else if(p.kind==="metal"){
        oval(c,u.x,u.y,r*.65,r*.23,"#17171d55");
        paintCell(c,images.debris,p.fragment,u.x,v,r*1.68,r*(.75+.5*hash(Math.floor(k*18)+p.fragment)),p.angle+k*p.spin,.96);
      }else if(p.kind==="blood"||p.kind==="oil"||p.kind==="water"){
        c.translate(u.x,v);c.rotate(p.angle+k*p.spin*.4);
        oval(c,0,0,r*.68,r*.49,p.col);
        if(r>3)oval(c,-r*.21,-r*.18,r*.19,r*.11,p.kind==="blood"?"#f4a093a0":p.kind==="water"?"#ffffffa4":"#c6a67a6e");
      }else{
        c.translate(u.x,v);c.rotate(p.angle+k*p.spin);
        c.fillStyle=p.col;c.fillRect(-r*.46,-r*.21,r*.83,r*.52);
        line(c,-r*.46,-r*.2,r*.33,-r*.2,"#d9bca4a1",.9);
      }
      c.restore();
    }
    particles=surviving;
  }
  function draw(c,now,pos,visible,wind,weather){
    drawFires(c,now,pos,visible,wind,weather);
    for(const f of bursts){
      if(now<f.start||!visible(f,f.r*2.1))continue;
      drawBurst(c,f,pos(f),(now-f.start)/1000,now,wind);
    }
    for(const f of projectiles)if(visible(f,220)||visible({x:f.u,y:f.v},220))drawShot(c,f,(now-f.start)/1000/f.life,pos,images,quality);
    for(const f of sequences){
      if(now<f.start||!visible(f,f.r))continue;
      const p=pos(f),k=bound((now-f.start)/(f.life*1000),0,.999);
      const fresh=f.theme>=0?images.burst?.(f.theme,f.seed%8):null;
      const im=fresh||images.fx(f.kind,f.id);
      if(im){
        // El atlas contiene veinte cuadros RGBA. Se conserva orientación para
        // las estelas sin volcar la iluminación vertical de los cuerpos.
        c.save();c.translate(p.x,p.y);
        if(f.kind==="impact"&&[1,5,9,13].includes(f.id>>1))c.rotate(f.angle+(c.canvas.dataset.vertical==="yes"?Math.PI*.5:0));
        flipbook(c,im,k*(fresh?32:20),0,-f.r*.07,f.r*(fresh?1.18:1),f.r*(fresh?1.18:1),fresh?8:5,4);c.restore();
      }else if(k<.20)addLight(c,p,f.r*.42,"#ffd7a1",.36*(1-k*5));
    }
    drawParticles(c,now,pos,visible,wind);
    for(const f of signals)if(now>=f.start&&(f.type==="power"||visible(f,195)))drawSignal(c,f,(now-f.start)/1000/f.life,pos,map,reduce);
  }
  function drawNumbers(c,now,pos,visible,scale,enemies){
    const locations=new Map(enemies.map(e=>[e.id,e]));
    const dense=enemies.length>38||scale<.20,limit=dense?22:Math.round(28+quality*20);
    const active=numbers.filter(n=>now>=n.start).slice(-limit);
    const unit=1/Math.max(.055,scale),size=Math.min((dense?14:20)*unit,Math.max((dense?10:12)*unit,19));
    const assigned=new Map(),placed=[];
    c.save();c.textAlign="center";c.textBaseline="middle";c.lineJoin="round";
    for(const n of active.slice().reverse()){
      const enemy=locations.get(n.id)||n;
      if(!visible(enemy,105))continue;
      const p=pos(enemy),k=bound((now-n.latest)/780,0,1),age=(now-n.start)/1000;
      const lane=assigned.get(n.id)||0;assigned.set(n.id,lane+1);
      if(lane>3)continue;
      const col=ink[n.el]||cream;
      let x=p.x+(lane?((lane%2?1:-1)*Math.ceil(lane/2)*size*2.65):0);
      let y=p.y-(n.boss!=null?87:64)-size*.75-size*(1.32+lane*.60)*Math.min(1,age*1.4);
      const text=(damageIcons[n.el]||"•")+" "+shortDamage(n.amount);
      const tag=n.absorb>0?shortDamage(n.absorb):"",badge=!!n.resistance||n.absorb>0;
      const width=Math.max(text.length*size*.65,(tag.length+3)*size*.43)+size*.5,height=badge?size*2.15:size*1.15;
      let box;
      for(let attempt=0;attempt<4;attempt++){
        box={l:x-width*.5,r:x+width*.5,t:y-height,b:y+size*.55};
        if(!placed.some(q=>q.l<box.r&&q.r>box.l&&q.t<box.b&&q.b>box.t))break;
        y-=height;box=null;
      }
      if(!box||placed.length>limit)continue;
      placed.push(box);
      c.globalAlpha=(1-smooth((k-.38)/.62))*(reduce?.94:1);
      c.font="900 "+size+"px system-ui";
      c.lineWidth=size*.25;c.strokeStyle="#10151e";c.strokeText(text,x,y);
      c.lineWidth=size*.095;c.strokeStyle=n.resistance?"#fb8a6c":n.absorb>0?"#89d7ff":col;
      c.strokeText(text,x,y);c.fillStyle=col;c.fillText(text,x,y);
      if(n.resistance||n.absorb>0){
        c.font="900 "+size*.70+"px system-ui";c.lineWidth=size*.22;c.strokeStyle="#171922";
        const color=n.resistance?"#ffd1a4":"#b5eaff",iconX=x-(tag?size*.65:0);
        drawCombatIcon(c,n.resistance||"shield",iconX,y-size*1.12,size*.96*(1+.14*Math.sin(age*13)),color,reduce?0:age,"normal");
        if(tag){c.strokeText(tag,x+size*.40,y-size*1.12);c.fillStyle=color;c.fillText(tag,x+size*.40,y-size*1.12);}
      }
    }
    c.restore();
  }
  return {sync,drawDecals,draw,drawNumbers,destroy:()=>decals.destroy(),get fireCount(){return fires.length;},
    hasMotion:()=>bursts.length+sequences.length+projectiles.length+particles.length+fires.length+numbers.length>0,
    report:()=>({particles:particles.length,bursts:bursts.length,fires:fires.length,decals:painted,
      canvasPixels:decals.pixels,impacts:impactCount,deaths:deathCount,resisted:resistedCount,numbers:numbers.length})};
}

function shotPoint(p,q,k,bend=0){
  return {x:mix(p.x,q.x,k),y:mix(p.y,q.y,k)-Math.sin(Math.PI*k)*bend};
}
function drawShot(c,f,age,pos,images,quality=1){
  const u=pos(f),q=pos({x:f.u,y:f.v}),dx=q.x-u.x,dy=q.y-u.y;
  const length=Math.hypot(dx,dy)||1,angle=Math.atan2(dy,dx);
  const p={x:u.x+Math.cos(angle)*18,y:u.y+Math.sin(angle)*16-9};
  q.y-=7;
  const color=ink[f.el]||"#ffc477",alpha=1-smooth((age-.48)/.52);
  const k=bound(age/.73,0,1);
  c.save();c.globalAlpha=alpha;c.lineCap="round";
  if(["salvo","cluster","blast"].includes(f.mode)){
    const bend=44+16*(f.index||0),v=shotPoint(p,q,k,bend);
    for(let j=quality>.75?7:3;j>0;j--){
      const time=Math.max(0,k-j*.052),z=shotPoint(p,q,time,bend);
      const size=10+j*3;
      if(quality>.6||j===2)paintCell(c,images.impacts,5,z.x,z.y,size,size*.78,angle,.46*(1-j/10));
      if(j<4)line(c,z.x,z.y,v.x,v.y,j%2?"#ffca74a0":"#f47a38a0",4-j*.7);
    }
    c.translate(v.x,v.y);c.rotate(angle);
    c.fillStyle="#5a4236";c.fillRect(-10,-4,20,8);
    c.fillStyle="#eac18d";c.fillRect(-5,-3,14,3);
    polygonShot(c,10,0,9,4,"#c5804f");
    line(c,-12,0,-33,0,"#ffbd45",7);
    line(c,-12,0,-23,0,"#fff6a5",3);
  }else if(f.mode==="rail"||f.mode==="focus"||f.mode==="line"){
    const v=shotPoint(p,q,k);
    addLight(c,p,33,color,alpha*.60);
    line(c,p.x,p.y,v.x,v.y,color+"43",f.mode==="rail"?20:11);
    line(c,p.x,p.y,v.x,v.y,color+"c0",f.mode==="rail"?8:5);
    line(c,p.x,p.y,v.x,v.y,"#ffffe8",f.mode==="rail"?2.5:1.5);
    for(let i=0;i<4;i++){
      const b=(age*4+i*.25)%1;
      const a=shotPoint(p,q,b*k);
      oval(c,a.x,a.y,5+b*4,3+b*2,null,color,2.2);
    }
  }else if(f.mode==="jet"){
    const count=quality>.7?8:4;
    for(let i=0;i<count;i++){
      const b=(i+1)/count,drift=Math.sin(i*17+f.n)*b*length*.20,v=shotPoint(p,q,b*k);
      const x=v.x+Math.cos(angle+Math.PI/2)*drift,y=v.y+Math.sin(angle+Math.PI/2)*drift;
      const size=12+32*b;
      paintCell(c,images.impacts,f.el===1?6:9,x,y,size,size*.83,angle,alpha*(.56-b*.22));
      if(f.el!==1)line(c,p.x,p.y,x,y,color+"60",2.8);
    }
  }else if(f.type==="arc"||f.el===4){
    const pts=[p];
    for(let j=1;j<=8;j++){
      const b=j/8,noise=j===8?0:Math.sin(j*13.7+f.n+age*37)*19;
      pts.push({x:mix(p.x,q.x,b)+Math.cos(angle+Math.PI/2)*noise,y:mix(p.y,q.y,b)+Math.sin(angle+Math.PI/2)*noise});
    }
    path(c,pts);c.strokeStyle=color+"66";c.lineWidth=11;c.stroke();
    c.strokeStyle=color;c.lineWidth=4.7;c.stroke();c.strokeStyle="#fff8ed";c.lineWidth=1.7;c.stroke();
    for(const j of [2,4,6]){
      const a=pts[j],v=pts[j+1];
      line(c,a.x,a.y,(a.x+v.x)/2-12*Math.sin(j),v.y+8*Math.cos(j),color,1.7);
    }
  }else if(f.mode==="snare"){
    const v=shotPoint(p,q,k);line(c,p.x,p.y,v.x,v.y,"#e2cf98",2.3);
    c.translate(v.x,v.y);c.rotate(age*5);
    for(let i=0;i<3;i++){c.rotate(TAU/3);oval(c,0,0,18+age*35,9+age*7,null,color,3.5);}
  }else if(f.mode==="pulse"||f.mode==="vortex"){
    const v=shotPoint(p,q,k,17);
    oval(c,v.x,v.y,12,9,color+"a5",cream,2);
    if(k>.60)oval(c,q.x,q.y,12+age*45,5+age*30,null,color,4*(1-age));
  }else{
    const v=shotPoint(p,q,k),a=shotPoint(p,q,Math.max(0,k-.24));
    line(c,a.x,a.y,v.x,v.y,color+"70",7);
    line(c,a.x,a.y,v.x,v.y,"#ffe2a1",2.2);
    oval(c,v.x,v.y,3,3,"#fff7d1",color,2);
  }
  c.restore();
}
function polygonShot(c,x,y,length,width,color){
  c.beginPath();c.moveTo(x,y-width);c.lineTo(x+length,y);c.lineTo(x,y+width);c.closePath();c.fillStyle=color;c.fill();
}
function drawSignal(c,f,a,pos,map,reduce){
  const p=pos(f),color=ink[f.el]||"#efac76",k=bound(a,0,1);
  c.save();c.globalAlpha=1-k;
  if(f.type==="combo"){
    const title=reactions[f.id]?.name;if(!title){c.restore();return;}
    c.font="800 24px system-ui";c.textAlign="center";c.lineWidth=5;c.lineJoin="round";
    c.strokeStyle="#231f22";c.fillStyle=color;
    const text=title+(f.count?" ×"+f.count:"");
    c.strokeText(text,p.x,p.y-42-38*k);c.fillText(text,p.x,p.y-42-38*k);
  }else if(f.type==="merge"||f.type==="vortex"){
    if(f.type==="merge"){
      const q=pos({x:f.u,y:f.v});line(c,q.x,q.y,p.x,p.y,"#b6ebdc",9*(1-k)+1);
    }
    c.translate(p.x,p.y);c.rotate(k*TAU);
    for(let i=0;i<6;i++){
      c.rotate(TAU/6);c.beginPath();c.ellipse(0,0,(f.r||90)*(1-.65*k),(f.r||90)*(1-.65*k)*.66,0,0,.84);
      c.lineWidth=7*(1-k)+1;c.strokeStyle=i%2?color:cream;c.stroke();
    }
    c.restore();return;
  }else if(f.type==="power"){
    const e=pos(map.end);
    c.globalAlpha*=.42;
    c.setLineDash([25,12]);
    oval(c,e.x,e.y,1500*k,1320*k,null,color,Math.max(1,6*(1-k)));
    c.setLineDash([]);
    c.globalAlpha*=.45;
    oval(c,e.x,e.y,Math.max(1,1500*k-18),Math.max(1,1320*k-18),null,color,2);
  }else if(["build","upgrade","ultimate"].includes(f.type)){
    addLight(c,p,93,color,(1-k)*.58);
    for(let i=0;i<3;i++)oval(c,p.x,p.y-91*k+i*17,33+28*k,13+4*k,null,i%2?color:cream,3.8);
  }else if(f.type==="splash"&&f.mode){
    const r=f.r*(.4+.6*k);oval(c,p.x,p.y,r,r,null,color+"bb",Math.max(1,5*(1-k)));
  }else if(f.type==="boss"){
    const r=55+120*k;oval(c,p.x,p.y,r,r*.66,null,"#f79759",7*(1-k));
  }else oval(c,p.x,p.y,85*k,48*k,null,color,4);
  c.restore();
}
