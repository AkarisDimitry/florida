import {maps,at,dist,siteAt,mapFor} from "./mapas.js";

export const works=[
  {name:"Puente",cost:38,water:0,text:"Eleva 320 m de vía, permite el cruce de suministros y frena blindados. Agiliza convoyes."},
  {name:"Demoler vía",cost:52,water:0,text:"Abre un cráter y obliga a la columna terrestre a usar un desvío más largo."},
  {name:"Desviar cauce",cost:44,water:3,text:"Traslada agua de un acuífero próximo y cambia el suelo atravesado."},
  {name:"Inundar",cost:28,water:7,text:"Crea una zona de agua que frena terrestres y alimenta pozos. Puede cortar conductos."}
];
const limit=(n,min,max)=>Math.max(min,Math.min(max,n));
export function nearestRoad(map,p){
  let best=null,gap=Infinity;
  for(const [lane,r] of map.lanes.entries()){
    for(let i=1;i<r.path.length;i++){
      const a=r.path[i-1],b=r.path[i],dx=b.x-a.x,dy=b.y-a.y;
      const f=limit(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy),0,1);
      const spot={x:a.x+dx*f,y:a.y+dy*f},d=dist(p,spot);
      if(d<gap){gap=d;best={...spot,lane,u:a.len+(b.len-a.len)*f,gap,dx,dy,z:a.z+(b.z-a.z)*f};}
    }
  }
  return best;
}
export const terrainPrice=(p,type)=>Math.ceil(works[type].cost*(p.role===3?.72:1)*(p.tech.includes(21)?.75:1)*(type>=2&&p.mod.tide?.5:1));
export function engineeringPlan(s,p,site,type){
  const map=mapFor(s),spot=siteAt(map,site),a=works[type];
  if(!s.ops||!a||!spot)return {error:"Elegí un terreno válido."};
  if(s.phase!=="plan")return {error:"Las grandes obras se ejecutan entre oleadas."};
  if(s.ops.terrain.length>=18)return {error:"Límite de 18 obras por expedición."};
  const road=nearestRoad(map,spot),r=type===3?195:160;
  const patch={type,owner:p.id,site,x:spot.x,y:spot.y,lane:road.lane,u:road.u,r};
  if(type<2){
    const route=map.lanes[road.lane];
    if(road.gap>200||road.u<320||road.u>route.length-320)return {error:"Ubicá la obra cerca de un tramo de vía, lejos de los extremos."};
    if(s.ops.terrain.some(q=>q.type<2&&q.lane===road.lane&&Math.abs(q.u-road.u)<370))return {error:"Dejá 370 m entre obras de vía."};
    const d=Math.hypot(road.dx,road.dy);
    patch.x=road.x;patch.y=road.y;patch.from=road.u-160;patch.to=road.u+160;
    const side=((spot.x-road.x)*(-road.dy)+(spot.y-road.y)*road.dx)>=0?1:-1;
    patch.nx=-road.dy/d*side;patch.ny=road.dx/d*side;
    patch.z=road.z;
    if(type===1){
      const mid={x:road.x+patch.nx*180,y:road.y+patch.ny*180};
      if(mid.x<40||mid.y<40||mid.x>map.width-40||mid.y>map.height-40){patch.nx*=-1;patch.ny*=-1;}
      const length=sign=>{
        let n=0,prev=null;
        for(let i=0;i<=32;i++){
          const f=i/32,q=at(route,patch.from+(patch.to-patch.from)*f),bend=Math.sin(Math.PI*f)*190*sign;
          const v={x:limit(q.x+patch.nx*bend,35,map.width-35),y:limit(q.y+patch.ny*bend,35,map.height-35)};
          if(prev)n+=dist(prev,v);prev=v;
        }
        return n;
      };
      if(length(1)<370&&length(-1)>length(1)){patch.nx*=-1;patch.ny*=-1;}
    }
  }else{
    if(s.ops.terrain.some(q=>q.type>=2&&dist(q,spot)<210))return {error:"Esta zona ya tiene una obra hidráulica."};
    if(dist(spot,map.end)<240)return {error:"Protegé el invernadero de la inundación."};
    if(type===2){
      const water=map.fields.filter(f=>f.soil==="water"&&dist(f,spot)>=180&&!hydro(s,f).flood).sort((a,b)=>dist(a,spot)-dist(b,spot))[0];
      if(!water||dist(water,spot)>1000)return {error:"Buscá un acuífero en un radio de 1 km."};
      if(s.ops.terrain.some(q=>q.type===2&&dist(q.source,water)<110))return {error:"Ese acuífero ya abastece otro cauce."};
      patch.source={x:water.x,y:water.y};patch.r=175;
    }
  }
  const cash=terrainPrice(p,type);
  if(p.cash<cash||s.water<a.water)return {error:"Faltan recursos para la obra.",cash,patch};
  return {cash,patch};
}
const cache=new WeakMap();
function buildRoutes(s){
  const map=mapFor(s),patches=s.ops?.terrain||[];
  return map.lanes.map((base,index)=>{
    const list=patches.filter(p=>p.type<2&&p.lane===index);
    if(!list.length)return base;
    const cuts=new Set(base.path.map(p=>p.len));
    for(const p of list)for(let i=0;i<=16;i++)cuts.add(p.from+(p.to-p.from)*i/16);
    const path=[];
    for(const u of [...cuts].sort((a,b)=>a-b)){
      const point=at(base,u),p=list.find(q=>u>=q.from&&u<=q.to);
      if(p){
        const f=(u-p.from)/(p.to-p.from),bend=Math.sin(Math.PI*f);
        if(p.type===1){
          point.x=limit(point.x+p.nx*190*bend,35,map.width-35);
          point.y=limit(point.y+p.ny*190*bend,35,map.height-35);
        }else point.z+=.8*bend;
      }
      const len=path.length?path.at(-1).len+dist(path.at(-1),point):0;
      if(!path.length||len>path.at(-1).len)path.push({...point,u,len});
    }
    const route={path,length:path.at(-1).len};
    route.zones=base.zones.map(z=>({...z,pos:translate(route,z.pos,"u","len")}));
    return route;
  });
}
export function activeRoutes(s){
  const terrain=s.ops?.terrain;
  if(!terrain?.some(p=>p.type<2))return mapFor(s).lanes;
  const prev=cache.get(s);
  if(prev?.terrain===terrain)return prev.routes;
  const routes=buildRoutes(s);cache.set(s,{terrain,routes});return routes;
}
export const activeRoute=(s,lane)=>activeRoutes(s)[lane];
// Los progresos se trasladan mediante la abscisa original cuando una obra
// modifica una vía ocupada. Las redes y los objetivos leen el mismo trazado.
function translate(route,value,from,to){
  if(!("u" in route.path[0]))return value;
  const path=route.path;
  let lo=0,hi=path.length-1;
  while(hi-lo>1){
    const mid=(hi+lo)>>1;
    if(path[mid][from]>value)hi=mid;else lo=mid;
  }
  const a=path[lo],b=path[hi],f=limit((value-a[from])/(b[from]-a[from]),0,1);
  return a[to]+(b[to]-a[to])*f;
}
export function applyEngineering(s,p,site,type){
  const plan=engineeringPlan(s,p,site,type);
  if(plan.error)return false;
  const before=activeRoutes(s);p.cash-=plan.cash;s.water-=works[type].water;
  s.ops.terrain=[...s.ops.terrain,plan.patch];
  const after=activeRoutes(s);
  if(type<2)for(const e of s.enemies.filter(e=>e.lane===plan.patch.lane)){
    e.progress=translate(after[e.lane],translate(before[e.lane],e.progress,"len","u"),"u","len");
    e.left=after[e.lane].length-e.progress;
    Object.assign(e,at(after[e.lane],e.progress));
  }
  s.ops.engineering++;return plan.patch;
}
function segmentDistance(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy;
  const f=d?limit(((p.x-a.x)*dx+(p.y-a.y)*dy)/d,0,1):0;
  return Math.hypot(p.x-a.x-dx*f,p.y-a.y-dy*f);
}
export function basinRadius(t,angle){
  return t.r*(.95+.075*Math.sin(angle*3+t.site*.003)+.04*Math.cos(angle*7+t.site*.007));
}
const inBasin=(t,p)=>dist(t,p)<basinRadius(t,Math.atan2(p.y-t.y,p.x-t.x));
export function hydro(s,p){
  const changes=s.ops?.terrain||[];
  const bridge=changes.some(t=>t.type===0&&dist(t,p)<t.r);
  const flood=changes.some(t=>t.type===3&&inBasin(t,p)||
    t.type===2&&(inBasin(t,p)||dist(t.source,p)>=105&&segmentDistance(p,t.source,t)<58));
  const drained=changes.some(t=>t.type===2&&dist(t.source,p)<105);
  return {bridge,flood,drained};
}
export function effectiveSoil(s,p){
  const {flood,drained}=hydro(s,p);
  return flood?"water":drained&&p.soil==="water"?"rich":p.soil;
}
export function terrainMotion(s,e){
  const h=hydro(s,e),p=s.ops?.terrain||[];
  const detour=p.some(q=>q.type===1&&q.lane===e.lane&&dist(e,q)<190);
  return {wet:h.flood&&!h.bridge,bridge:h.bridge,detour};
}
export function canConnect(s,a,b){
  if(a.work===9||b.work===9||!s.ops?.terrain.some(t=>t.type>=2))return true;
  const steps=Math.max(1,Math.ceil(dist(a,b)/42));
  for(let i=0;i<=steps;i++){
    const f=i/steps,h=hydro(s,{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f});
    if(h.flood&&!h.bridge)return false;
  }
  return true;
}
