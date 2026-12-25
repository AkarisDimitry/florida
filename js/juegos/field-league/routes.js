const STEPS=[[1,0],[0,1],[-1,0],[0,-1]];
const terrainCost={grass:1,path:1,tilefloor:1,bridge:1,forest:1.7,rock:2.1,snow:1.8,ice:2,sand:1.5,mud:2.5,water:8,deep:14,lava:24};

function push(heap,node){
 let i=heap.length;heap.push(node);
 while(i>0){
  const parent=(i-1)>>1;
  if(heap[parent].priority<=node.priority)break;
  heap[i]=heap[parent];i=parent;
 }
 heap[i]=node;
}
function pop(heap){
 const first=heap[0],last=heap.pop();
 if(!heap.length)return first;
 let i=0;
 while(i*2+1<heap.length){
  const left=i*2+1,right=left+1;
  const child=right<heap.length&&heap[right].priority<heap[left].priority?right:left;
  if(last.priority<=heap[child].priority)break;
  heap[i]=heap[child];i=child;
 }
 heap[i]=last;return first;
}
function walkingCost(map,x,y,i,secondary){
 const ground=map.grid[i];
 if(secondary&&['water','deep','lava','wall'].includes(ground))return Infinity;
 if(ground==='wall'||map.sceneryReserved?.[i])return Infinity;
 const slope=map.geography?.at(x,y).slope||0;
 return (terrainCost[ground]||2)+Math.min(5,slope*(secondary ? .12 : .21));
}

// Search a geographical corridor, preserving the authored destinations.
// Each cardinal step stays connected through the tile and collision layers.
export function routeBetween(map,from,to,{secondary=false,margin=7,avoid=null}={}){
 const {width,height,grid}=map;
 const left=Math.max(1,Math.min(from[0],to[0])-margin),right=Math.min(width-2,Math.max(from[0],to[0])+margin);
 const top=Math.max(1,Math.min(from[1],to[1])-margin),bottom=Math.min(height-2,Math.max(from[1],to[1])+margin);
 const cost=new Float64Array(grid.length),parent=new Int32Array(grid.length);
 cost.fill(Infinity);parent.fill(-1);
 const start=from[1]*width+from[0],finish=to[1]*width+to[0];
 const heuristic=(x,y)=>Math.abs(x-to[0])+Math.abs(y-to[1]);
 const heap=[];cost[start]=0;push(heap,{id:start,g:0,priority:heuristic(...from)});
 while(heap.length){
  const node=pop(heap),{id,g}=node;
  if(g!==cost[id])continue;
  if(id===finish){
   const path=[];
   for(let index=finish;index>=0;index=parent[index])path.push([index%width,Math.floor(index/width)]);
   return path.reverse();
  }
  const x=id%width,y=Math.floor(id/width);
  for(const [dx,dy] of STEPS){
   const nx=x+dx,ny=y+dy;
   if(nx<left||nx>right||ny<top||ny>bottom)continue;
   const next=ny*width+nx;
   if(next!==finish&&avoid?.has(next))continue;
   const price=g+walkingCost(map,nx,ny,next,secondary);
   if(price>=cost[next])continue;
   cost[next]=price;parent[next]=id;
   push(heap,{id:next,g:price,priority:price+heuristic(nx,ny)});
  }
 }
 return [];
}
export function scenicTrail(map,main){
 if(main.length<20)return null;
 const from=main[Math.floor(main.length*.2)],to=main[Math.floor(main.length*.72)];
 const candidates=[];
 for(let y=6;y<map.height-6;y+=2)for(let x=14;x<map.width-9;x+=2){
  const i=y*map.width+x,ground=map.grid[i];
  if(!['forest','grass','rock','snow','sand'].includes(ground)||map.roadCells?.[i]||map.townCells?.[i])continue;
  const nearest=Math.min(...main.map(([mx,my])=>Math.abs(mx-x)+Math.abs(my-y)));
  if(nearest<4||nearest>12)continue;
  const sample=map.geography?.at(x,y);
  const waters=[-1,1,-map.width,map.width].some(offset=>['water','deep'].includes(map.grid[i+offset]));
  const score=nearest*.6+(waters?6:0)+(sample?Math.max(-2,Math.min(4,(sample.altitude-sample.mean)/22))-sample.slope*.2:0);
  candidates.push({x,y,score,waters});
 }
 candidates.sort((a,b)=>b.score-a.score);
 for(const {x,y,waters} of candidates.slice(0,10)){
  const waypoint=[x,y],out=routeBetween(map,from,waypoint,{secondary:true,margin:5});
  if(!out.length)continue;
  const avoid=new Set(out.slice(0,-1).map(([x,y])=>y*map.width+x));
  const back=routeBetween(map,waypoint,to,{secondary:true,margin:5,avoid});
  if(!back.length)continue;
  const points=[...out,...back.slice(1)];
  const fresh=points.filter(([px,py])=>!map.roadCells[py*map.width+px]);
  if(fresh.length<10)continue;
  return {name:waters?'Waterside trail':'Scenic loop',points,waypoint};
 }
 return null;
}
