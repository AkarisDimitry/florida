import {cellAt,passable,fieldContains,fieldRisk} from './arena.js';
import {clamp} from './rules.js';
const DIRS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
function cost(a,arena,x,y){
 if(!passable(arena,x+.5,y+.5,a.mode))return Infinity;
 if(a.mode==='fly'||a.mode==='dig')return 1;
 const type=cellAt(arena,x+.5,y+.5),types=a.species.types;
 if(type==='water'||type==='deep')return a.cap.swim?.8:types.some(t=>[5,6,10].includes(t))?7:2.2;
 if(type==='lava')return types.includes(10)?.85:7;
 if(type==='ice')return types.includes(15)?.85:1.6;
 if(type==='forest')return types.some(t=>[7,12].includes(t))?.9:1.35;
 if(type==='mud')return types.includes(5)?.9:1.8;
 return 1;
}
// Small arena A*: bounded work and deterministic tie-breaking.
export function hazardCosts(arena,a,fields){
 const risks=new Float32Array(arena.width*arena.height);
 for(const f of fields){
  const risk=fieldRisk(f,a);if(!risk||f.life<=0)continue;
  if(f.cells){for(const i of f.cells)risks[i]+=risk;continue;}
  for(let y=Math.max(1,Math.floor(f.y-f.radius));y<=Math.min(arena.height-2,Math.ceil(f.y+f.radius));y++)for(let x=Math.max(1,Math.floor(f.x-f.radius));x<=Math.min(arena.width-2,Math.ceil(f.x+f.radius));x++)if(fieldContains(f,arena,x+.5,y+.5))risks[y*arena.width+x]+=risk;
 }
 return risks;
}
export function pathTo(arena,a,goal,risks){
 const w=arena.width,h=arena.height,start=Math.floor(a.y)*w+Math.floor(a.x);
 const gx=clamp(Math.floor(goal.x),1,w-2),gy=clamp(Math.floor(goal.y),1,h-2),end=gy*w+gx;
 if(start===end)return goal;
 const best=new Float32Array(w*h).fill(Infinity),prev=new Int32Array(w*h).fill(-1),open=[start],queued=new Uint8Array(w*h);best[start]=0;queued[start]=1;
 let found=start,closest=Infinity,iterations=0;
 const heuristic=i=>Math.hypot(i%w-gx,Math.floor(i/w)-gy);
 while(open.length&&iterations++<650){
  let pick=0,score=Infinity;for(let j=0;j<open.length;j++){const i=open[j],f=best[i]+heuristic(i);if(f<score){score=f;pick=j;}}
  const i=open.splice(pick,1)[0];queued[i]=0;const d=heuristic(i);if(d<closest){closest=d;found=i;}if(i===end)break;
  const x=i%w,y=Math.floor(i/w);
  for(const [dx,dy] of DIRS){const nx=x+dx,ny=y+dy;if(nx<1||ny<1||nx>=w-1||ny>=h-1)continue;
   if(dx&&dy&&(!Number.isFinite(cost(a,arena,x+dx,y))||!Number.isFinite(cost(a,arena,x,y+dy))))continue;
   const n=ny*w+nx,c=best[i]+(cost(a,arena,nx,ny)+(risks?.[n]||0))*(dx&&dy?1.414:1);if(c>=best[n])continue;best[n]=c;prev[n]=i;if(!queued[n]){queued[n]=1;open.push(n);}
  }
 }
 if(found===start)return goal;
 while(prev[found]!==start&&prev[found]>=0)found=prev[found];
 return {x:found%w+.5,y:Math.floor(found/w)+.5};
}
export function tacticalGoal(s,a,b,range,risks){
 const d=Math.hypot(a.x-b.x,a.y-b.y);
 const {width,height}=s.arena,cx=Math.floor(a.x),cy=Math.floor(a.y);
 if(risks?.[cy*width+cx]>=3){
  let escape=null,best=Infinity;
  for(let y=Math.max(1,cy-4);y<=Math.min(height-2,cy+4);y++)for(let x=Math.max(1,cx-4);x<=Math.min(width-2,cx+4);x++){
   if(risks[y*width+x]>=3)continue;
   const value=cost(a,s.arena,x,y)+risks[y*width+x]*2+Math.hypot(x+.5-a.x,y+.5-a.y);
   if(value<best){best=value;escape={x:x+.5,y:y+.5};}
  }
  if(escape)return escape;
 }
 const objectives=s.arena.objectives.filter(o=>o.ready<=s.time);
 const useful=objectives.filter(o=>o.kind==='shield'&&a.hp/a.maxHp<.75||o.kind==='energy'&&a.stamina<40||o.kind==='boost'&&d>range+2);
 useful.sort((x,y)=>Math.hypot(x.x-a.x,x.y-a.y)-Math.hypot(y.x-a.x,y.y-a.y));
 if(useful.length&&Math.hypot(useful[0].x-a.x,useful[0].y-a.y)<Math.max(7,d*.65))return useful[0];
 const angle=Math.atan2(b.y-a.y,b.x-a.x);
 if(range>3&&d<range*.42)return {x:a.x-Math.cos(angle)*4,y:a.y-Math.sin(angle)*4};
 if(d<range*.8)return {x:a.x+Math.cos(angle+(a.side?Math.PI/2:-Math.PI/2))*2,y:a.y+Math.sin(angle+(a.side?Math.PI/2:-Math.PI/2))*2};
 return b;
}
