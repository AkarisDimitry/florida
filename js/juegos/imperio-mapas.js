// Original procedural map generation. A shared starting-resource contract keeps
// each player supplied with equivalent deposits, regardless of civilization or AI.
import {HEX_DIRECTIONS,hexDistance,hexDist2,hexRing,unproject} from "./imperio-hex.js";
import {ANIMAL_FOOD,resourceVariant} from "./imperio-datos.js";

export function makeHexMap(g, random, T, circle) {
  const {W,H,N,P,settings:S}=g, v=g.views(), terr=v.terr, res=v.res;
  const variants=g.variants=new Uint8Array(N), elevation=v.elevation, groups=g.resourceGroups=[];
  const solid=new Uint8Array(N),reserved=new Uint8Array(N),arenaBlocked=new Uint8Array(N);
  const cx=W/2, cy=H/2, islands=S.mapType==="migraciones";
  const positions=[];
  const inMap=(x,y)=>x>=1&&y>=1&&x<W-1&&y<H-1;
  const index=(x,y)=>y*W+x;
  const inside=(i)=>i>=0&&i<N&&inMap(i%W,Math.floor(i/W));
  const open=i=>inside(i)&&!solid[i]&&[T.GRASS,T.SAND,T.SHORE].includes(terr[i]);
  const near=(x,y,r)=>positions.some(([a,b])=>hexDist2(x-a,y-b)<r*r);
  const choose=values=>values[Math.floor(random()*values.length)];
  const rotation=Math.floor(random()*circle.length), radius=Math.min(W,H)*(g.NP<=2?.32:.34);
  for(const player of P){
    const angle=circle[(rotation+Math.floor(player.id*circle.length/g.NP))%circle.length];
    const [dx,dy]=unproject(angle[0]*radius,angle[1]*radius), x=Math.round(cx+dx), y=Math.round(cy+dy);
    player.startX=x;player.startY=y;positions.push([x,y]);
  }
  terr.fill(T.GRASS);res.fill(0);
  const islandRadius=Math.min(W*.14,Math.max(11,Math.floor(radius*([0,0,1,.86,.70,.58,.5,.43,.38][g.NP]||.38))-1));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=index(x,y);
    if(!inMap(x,y)){terr[i]=T.WATER;continue;}
    if(islands&&!near(x,y,islandRadius)&&hexDist2(x-cx,y-cy)>W*W*.0144)terr[i]=T.WATER;
    else if(S.mapType==="costas"){
      const [dx,dy]=[x-cx+(y-cy)*.5,y-cy];
      if(dx*dx/(W*W*.18)+dy*dy/(H*H*.045)<1+.09*(resourceVariant(S.seed,i,100)/100-.5)&&!near(x,y,19))terr[i]=T.WATER;
    }else if(S.mapType==="arabia"&&resourceVariant(S.seed,Math.floor(x/5)+Math.floor(y/4)*Math.ceil(W/5),100)<36)terr[i]=T.SAND;
  }
  if(S.mapType==="lagos")for(let lake=0;lake<Math.round(W/27);lake++){
    const x=Math.floor(8+random()*(W-16)),y=Math.floor(8+random()*(H-16)),r=5+Math.floor(random()*W/24);
    if(near(x,y,r+15))continue;
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)
      if(inMap(x+dx,y+dy)&&hexDist2(dx,dy)<r*r*(.86+random()*.24))terr[index(x+dx,y+dy)]=T.WATER;
  }
  // Keep home clearings flat and safe and any arena perimeter free of deposits.
  for(const [x,y] of positions)for(let dy=-12;dy<=12;dy++)for(let dx=-12;dx<=12;dx++){
    if(!inMap(x+dx,y+dy))continue;
    const d=hexDistance(dx,dy),i=index(x+dx,y+dy);
    if(d<=4){terr[i]=T.GRASS;reserved[i]=1;}
    if(S.mapType==="arena"&&d===10){terr[i]=T.GRASS;reserved[i]=1;if(dx!==0&&dy!==0&&dx+dy!==0)arenaBlocked[i]=1;}
  }
  function neighbours(i){
    const x=i%W,y=Math.floor(i/W);
    return HEX_DIRECTIONS.map(([dx,dy])=>inMap(x+dx,y+dy)?index(x+dx,y+dy):-1).filter(j=>j>=0);
  }
  // Reserve a meandering connected road backbone. Preserve separate islands.
  if(!islands){
    const root=index(...positions[0]), previous=new Int32Array(N).fill(-1),queue=[root];previous[root]=root;
    for(let k=0;k<queue.length;k++)for(const j of neighbours(queue[k]))if(previous[j]<0&&open(j)){previous[j]=queue[k];queue.push(j);}
    for(const [x,y] of positions){
      let i=index(x,y);
      if(previous[i]<0){
        // A lake may cut the map. Create a navigable land causeway with a ford-sized width.
        const [sx,sy]=positions[0],steps=Math.max(Math.abs(sx-x),Math.abs(sy-y),1);
        for(let k=0;k<=steps;k++){
          const tx=Math.round(x+(sx-x)*k/steps),ty=Math.round(y+(sy-y)*k/steps),j=index(tx,ty);
          for(const tile of [j,...neighbours(j)])if(inside(tile)){terr[tile]=T.GRASS;reserved[tile]=1;}
        }
      }else while(previous[i]!==i){
        reserved[i]=1;for(const j of neighbours(i))reserved[j]=1;
        i=previous[i];
      }
    }
  }
  if(g.naval)for(let i=0;i<N;i++)if(open(i)&&neighbours(i).some(j=>terr[j]===T.WATER)){
    terr[i]=T.SHORE;reserved[i]=1;
  }

  function accessPath(cells,owner){
    const pending=new Set(cells),targets=new Set();
    for(const tile of cells)for(const j of neighbours(tile)){
      if(open(j)&&!pending.has(j)&&!arenaBlocked[j])targets.add(j);
    }
    if(!targets.size)return null;
    const [hx,hy]=positions[owner],root=index(hx+2,hy),previous=new Map([[root,root]]),queue=[root];
    let last=-1;
    for(let k=0;k<queue.length;k++){
      const tile=queue[k];
      if(targets.has(tile)){last=tile;break;}
      for(const j of neighbours(tile)){
        if(previous.has(j)||!open(j)||pending.has(j)||arenaBlocked[j]||hexDistance(j%W-hx,Math.floor(j/W)-hy)>42)continue;
        previous.set(j,tile);queue.push(j);
      }
    }
    if(last<0)return null;
    const route=[];
    while(previous.get(last)!==last){route.push(last);last=previous.get(last);}
    return route;
  }
  // Grow contiguous clumps by choosing their frontier, rather than relying on
  // rectangular blocks. Deposit sizes are exact and separated from their peers.
  function grow(origin,n,kind,amount,species,owner,maxRadius=7){
    const x=origin%W,y=Math.floor(origin/W),cells=[],front=[origin],seen=new Set(front);
    const valid=i=>open(i)&&!reserved[i]&&!neighbours(i).some(j=>terr[j]===kind)&&
      hexDistance(i%W-x,Math.floor(i/W)-y)<=maxRadius;
    if(!valid(origin))return false;
    while(front.length&&cells.length<n){
      // Most branches are close to the seed. Random frontier selection creates
      // lobes and irregular outlines without fragmenting the deposit.
      const k=Math.floor(random()*front.length),i=front[k];
      front[k]=front[front.length-1];front.pop();
      if(!valid(i))continue;
      cells.push(i);
      for(const j of neighbours(i))if(!seen.has(j)){seen.add(j);if(valid(j))front.push(j);}
    }
    if(cells.length!==n)return false;
    // Every starting group has a protected traversable approach from its own
    // town. Later woods and mines cannot isolate an otherwise equal spawn.
    if(owner>=0){
      const route=accessPath(cells,owner);
      if(!route)return false;
      for(const i of route)reserved[i]=1;
    }
    for(const i of cells){
      terr[i]=kind;res[i]=amount;solid[i]=1;
      if(kind===T.HERD)variants[i]=species;
      else if(kind===T.WOOD)variants[i]=random()<.83?species:resourceVariant(S.seed,i,9);
    }
    groups.push({kind,owner,species,cells});
    return true;
  }
  const homeKinds=[
    {kind:T.GOLD,count:8,amount:800,band:[7,11]},
    {kind:T.STONE,count:5,amount:350,band:[8,13]},
    {kind:T.BERRY,count:6,amount:150,band:[5,9]},
    {kind:T.HERD,count:5,band:[5,9]},
    {kind:T.HERD,count:4,band:[9,14]},
    {kind:T.HERD,count:6,band:[12,19]},
    {kind:T.GOLD,count:4,amount:800,band:[13,19]},
    {kind:T.GOLD,count:4,amount:800,band:[19,25]},
    {kind:T.STONE,count:4,amount:350,band:[13,21]},
    {kind:T.WOOD,count:45,amount:200,band:[8,15]},
    {kind:T.WOOD,count:32,amount:200,band:[12,21]},
  ].map((spec,i)=>({...spec,species:spec.kind===T.HERD?choose(i===3?[0,4,3]:i===4?[1,5,6]:[2,1,7]):spec.kind===T.WOOD?Math.floor(random()*9):0}));
  // The same group sizes and species are reserved per seat; random orientation
  // and distance within bands vary each location. Extra neutral resources are contested.
  for(const [p,[x,y]] of positions.entries()){
    for(const spec of homeKinds){
      const candidates=[];
      const cap=islands?islandRadius-2:Math.min(27,Math.floor(W*.20));
      for(let r=5;r<=cap;r++)for(const [dx,dy] of hexRing(r)){
        const nx=x+dx,ny=y+dy;
        if(!inMap(nx,ny))continue;
        const i=index(nx,ny);if(!open(i)||reserved[i])continue;
        const ownDist=hexDist2(dx,dy);
        if(positions.some(([px,py],id)=>id!==p&&hexDist2(nx-px,ny-py)<ownDist))continue;
        const ideal=(spec.band[0]+spec.band[1])/2;
        candidates.push({i,score:Math.abs(r-Math.min(cap,ideal))*1.9+random()*10});
      }
      candidates.sort((a,b)=>a.score-b.score||a.i-b.i);
      let placed=false;
      for(const {i} of candidates.slice(0,Math.max(120,candidates.length/2))){
        if(grow(i,spec.count,spec.kind,spec.kind===T.HERD?ANIMAL_FOOD[spec.species]:spec.amount,spec.species,p,spec.kind===T.WOOD?8:4)){placed=true;break;}
      }
      if(!placed)for(const {i} of candidates){
        if(grow(i,spec.count,spec.kind,spec.kind===T.HERD?ANIMAL_FOOD[spec.species]:spec.amount,spec.species,p,10)){placed=true;break;}
      }
      if(!placed)throw new Error("Unable to distribute starting resources");
    }
  }
  // A larger contested deposit near the middle rewards map control. On
  // coastal maps choose the nearest suitable land instead of placing in water.
  const central=[];
  for(let r=0;r<=Math.floor(W*.32);r++)for(const [dx,dy] of hexRing(r)){
    const x=Math.floor(cx)+dx,y=Math.floor(cy)+dy;
    if(inMap(x,y)&&open(index(x,y))&&!reserved[index(x,y)]&&!near(x,y,11))central.push(index(x,y));
    if(central.length>=500)break;
  }
  for(const [kind,n,amount] of [[T.GOLD,8,800],[T.STONE,6,350]]){
    for(const i of central)if(grow(i,n,kind,amount,0,-1,5))break;
  }
  let land=0,wood=0;
  for(let i=0;i<N;i++){if(terr[i]!==T.WATER)land++;if(terr[i]===T.WOOD)wood++;}
  const density={arabia:.16,pradera:.20,bosque:.34,selva_negra:.43,arena:.22,migraciones:.19,costas:.21,lagos:.26}[S.mapType]||.22;
  function neutral(kind,n,amount,species,maxRadius=5){
    for(let tries=0;tries<70;tries++){
      const i=Math.floor(random()*N),x=i%W,y=Math.floor(i/W);
      if(!open(i)||reserved[i]||near(x,y,islands?7:18))continue;
      if(grow(i,n,kind,amount,species,-1,maxRadius))return true;
    }
    return false;
  }
  let failures=0;
  while(wood<land*density&&failures<25){
    const n=42+Math.floor(random()*100);
    if(neutral(T.WOOD,n,200,Math.floor(random()*9),12)){wood+=n;failures=0;}else failures++;
  }
  for(let j=0;j<Math.max(4,Math.floor(land/420));j++){
    neutral(T.GOLD,3+Math.floor(random()*3),800,0);
    neutral(T.STONE,3+Math.floor(random()*2),350,0);
  }
  for(let j=0;j<Math.max(3,Math.floor(land/270));j++){
    const species=Math.floor(random()*8);
    neutral(T.HERD,4+Math.floor(random()*3),ANIMAL_FOOD[species],species);
    if(j%2===0)neutral(T.BERRY,5,150,0);
  }
  if(g.naval)for(let i=0;i<N;i++)if(terr[i]===T.WATER&&inside(i)&&random()<.035){terr[i]=T.FISH;res[i]=300;}
  // Low-frequency terrain height with flat home clearings; stored in the engine.
  const heightAt=(x,y)=>resourceVariant(S.seed^0x35ba7961,x+y*Math.ceil(W/12+2),5);
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
    const i=index(x,y);
    if(terr[i]===T.WATER||terr[i]===T.FISH||terr[i]===T.SHORE){elevation[i]=0;continue;}
    if(near(x,y,5)){elevation[i]=2;continue;}
    const u=x/12,vv=y/12,a=Math.floor(u),b=Math.floor(vv),fx=u-a,fy=vv-b;
    const a0=heightAt(a,b)*(1-fx)+heightAt(a+1,b)*fx,a1=heightAt(a,b+1)*(1-fx)+heightAt(a+1,b+1)*fx;
    elevation[i]=1+Math.round(a0*(1-fy)+a1*fy);
  }
}
