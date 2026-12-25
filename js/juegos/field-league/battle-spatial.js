// Shared broad-phase and swept geometry for the tactical elemental engine.
// Buckets store references, so destroyed cover and expiring fields are skipped
// without rescanning the arena for each point along a trajectory.
const clamp01=t=>Math.max(0,Math.min(1,t));
const EPS=1e-8;
export function segmentTime(x,y,dx,dy,cx,cy){
 const den=dx*dx+dy*dy;
 return den>EPS?clamp01(((cx-x)*dx+(cy-y)*dy)/den):0;
}
export function distanceSquaredToSegment(x,y,dx,dy,cx,cy){
 const t=segmentTime(x,y,dx,dy,cx,cy),ox=x+dx*t-cx,oy=y+dy*t-cy;
 return ox*ox+oy*oy;
}
// Entry time of a moving point into a stationary circle, over the interval [0,1].
export function circleEntry(x,y,dx,dy,cx,cy,radius){
 const ox=x-cx,oy=y-cy,c=ox*ox+oy*oy-radius*radius;
 if(c<=0)return 0;
 const a=dx*dx+dy*dy,b=ox*dx+oy*dy;
 if(a<=EPS||b>=0)return Infinity;
 const discriminant=b*b-a*c;
 if(discriminant<0)return Infinity;
 const t=(-b-Math.sqrt(discriminant))/a;
 return t>=-EPS&&t<=1+EPS?clamp01(t):Infinity;
}
// Earliest contact of two moving discs in the same fixed step. A collision
// uses its actual contact point instead of the average of their end positions.
export function sweptContact(a,b){
 const dx=(a.fullEndX??a.endX)-a.x,dy=(a.fullEndY??a.endY)-a.y,ex=(b.fullEndX??b.endX)-b.x,ey=(b.fullEndY??b.endY)-b.y;
 const t=circleEntry(a.x-b.x,a.y-b.y,dx-ex,dy-ey,0,0,a.radius+b.radius);
 if(!Number.isFinite(t)||t>Math.min(a.limitT??1,b.limitT??1)+EPS)return null;
 const ax=a.x+dx*t,ay=a.y+dy*t,bx=b.x+ex*t,by=b.y+ey*t;
 const q=a.radius/(a.radius+b.radius||1);
 return {t,x:ax+(bx-ax)*q,y:ay+(by-ay)*q};
}
// Earliest swept contact with a beam segment including its circular end caps.
export function capsuleContact(path,x,y,endX,endY,radius){
 const vx=(path.fullEndX??path.endX)-path.x,vy=(path.fullEndY??path.endY)-path.y;
 const dx=endX-x,dy=endY-y,len=Math.hypot(dx,dy);
 let t=Math.min(circleEntry(path.x,path.y,vx,vy,x,y,radius),circleEntry(path.x,path.y,vx,vy,endX,endY,radius));
 if(len>EPS){
  const ux=dx/len,uy=dy/len,nx=-uy,ny=ux;
  const along=(path.x-x)*ux+(path.y-y)*uy,across=(path.x-x)*nx+(path.y-y)*ny;
  const va=vx*ux+vy*uy,vn=vx*nx+vy*ny;
  const strip=tileEntry(along,across,va,vn,0,-radius,len,radius);
  t=Math.min(t,strip);
 }
 if(!Number.isFinite(t)||t>(path.limitT??1)+EPS)return null;
 const px=path.x+vx*t,py=path.y+vy*t,q=segmentTime(x,y,dx,dy,px,py);
 return {t,x:x+dx*q,y:y+dy*q,along:q*len,px,py};
}
// Intersect an axis-aligned tile (optionally padded for a projectile radius).
function tileEntry(x,y,dx,dy,left,top,right,bottom){
 let low=0,high=1;
 if(Math.abs(dx)<EPS){if(x<left||x>right)return Infinity;}
 else{
  const a=(left-x)/dx,b=(right-x)/dx;low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b));
 }
 if(Math.abs(dy)<EPS){if(y<top||y>bottom)return Infinity;}
 else{
  const a=(top-y)/dy,b=(bottom-y)/dy;low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b));
 }
 return low<=high+EPS&&high>=0&&low<=1?clamp01(low):Infinity;
}
// Rounded square Minkowski sum: side strips plus four circular corners.
// This preserves contact at diagonal tile edges for every projectile radius.
export function sweptTileEntry(x,y,dx,dy,tx,ty,radius=0){
 if(radius<=0)return tileEntry(x,y,dx,dy,tx,ty,tx+1,ty+1);
 let first=Math.min(tileEntry(x,y,dx,dy,tx-radius,ty,tx+1+radius,ty+1),tileEntry(x,y,dx,dy,tx,ty-radius,tx+1,ty+1+radius));
 for(const cx of [tx,tx+1])for(const cy of [ty,ty+1])first=Math.min(first,circleEntry(x,y,dx,dy,cx,cy,radius));
 return first;
}
function bounds(map,x0,y0,x1,y1,padding=0){
 return {
  left:Math.max(0,Math.floor(Math.min(x0,x1)-padding)),right:Math.min(map.width-1,Math.floor(Math.max(x0,x1)+padding)),
  top:Math.max(0,Math.floor(Math.min(y0,y1)-padding)),bottom:Math.min(map.height-1,Math.floor(Math.max(y0,y1)+padding))
 };
}
function pushBucket(buckets,index,item){
 let bucket=buckets[index];
 if(!bucket)buckets[index]=bucket=[];
 bucket.push(item);
}
function visitBounds(map,box,visit){
 for(let y=box.top;y<=box.bottom;y++)for(let x=box.left;x<=box.right;x++)visit(y*map.width+x,x,y);
}
const coverIndices=new WeakMap();
function coverIndex(map){
 let cached=coverIndices.get(map);
 if(cached?.cover===map.cover&&cached.count===map.cover?.length)return cached;
 const buckets=new Array(map.width*map.height),blocked=new Set();
 for(const cover of map.cover||[]){
  blocked.add(cover.index??Math.floor(cover.y)*map.width+Math.floor(cover.x));
  visitBounds(map,bounds(map,cover.x,cover.y,cover.x,cover.y,cover.radius),index=>pushBucket(buckets,index,cover));
 }
 cached={cover:map.cover,count:map.cover?.length,buckets,blocked};coverIndices.set(map,cached);return cached;
}
export function traceBattleLine(map,origin,angle,length,padding=0,{phaseCover=false,side=null,barriers=true}={}){
 const dx=Math.cos(angle)*length,dy=Math.sin(angle)*length;
 const endX=origin.x+dx,endY=origin.y+dy,box=bounds(map,origin.x,origin.y,endX,endY,padding+.01),coverData=coverIndex(map);
 let earliest=1,coverId=null,barrier=null,blocked=false;
 const inspect=(time,id=null,field=null)=>{
  if(!Number.isFinite(time)||time>earliest||blocked&&time>=earliest-EPS)return;
  earliest=time;coverId=id;barrier=field;blocked=true;
 };
 const checked=new Set();
 visitBounds(map,box,(index,x,y)=>{
  const coverCell=coverData.blocked.has(index),wall=map.grid[index]==='wall',solid=map.blocked?.[index]&&!coverCell;
  if(wall||solid)inspect(sweptTileEntry(origin.x,origin.y,dx,dy,x,y,padding));
  if(phaseCover)return;
  for(const cover of coverData.buckets[index]||[]){
   if(cover.hp<=0||checked.has(cover))continue;checked.add(cover);
   inspect(circleEntry(origin.x,origin.y,dx,dy,cover.x,cover.y,cover.radius+padding),cover.id);
  }
 });
 if(barriers)for(const field of map.attackBarriers||map.trainingBarriers||[]){
  if(field.life<=0||field.kind==='prism-screen'&&field.owner===side)continue;
  inspect(circleEntry(origin.x,origin.y,dx,dy,field.x,field.y,field.radius+padding),null,field);
 }
 // Walls at the map boundary are normal tiles. The explicit guard also clips
 // a trajectory in a test map whose boundary tiles were replaced.
 if(endX<1||endY<1||endX>map.width-1||endY>map.height-1){
  const limitX=dx<0?(1-origin.x)/dx:dx>0?(map.width-1-origin.x)/dx:Infinity;
  const limitY=dy<0?(1-origin.y)/dy:dy>0?(map.height-1-origin.y)/dy:Infinity;
  inspect(Math.max(0,Math.min(limitX,limitY)));
 }
 return {x:origin.x+dx*earliest,y:origin.y+dy*earliest,length:length*earliest,t:earliest,coverId,barrier,blocked};
}

// The field index is recreated on a new field array or geometry edit. It is
// reused for all contact queries during a tick. The lists preserve insertion
// order so network peers process simultaneous reactions identically.
const fieldIndices=new WeakMap();
export function invalidateFieldIndex(state){fieldIndices.delete(state);state.fieldRevision=(state.fieldRevision||0)+1;}
function fieldIndex(state){
 const map=state.arena;
 let data=fieldIndices.get(state);
 if(data?.fields===state.fields&&data.length===state.fields.length)return data;
 const buckets=new Array(map.width*map.height),order=new Map();
 for(let i=0;i<state.fields.length;i++){
  const field=state.fields[i];if(field.life<=0)continue;
  order.set(field,i);
  if(field.cells){
   if(field.cellSetSource!==field.cells){field.cellSet=new Set(field.cells);field.cellSetSource=field.cells;}
   for(const index of field.cells)if(index>=0&&index<buckets.length)pushBucket(buckets,index,field);
  }else{
   const b=bounds(map,field.x,field.y,field.x,field.y,field.radius);
   visitBounds(map,b,index=>pushBucket(buckets,index,field));
  }
 }
 data={fields:state.fields,length:state.fields.length,buckets,order};fieldIndices.set(state,data);return data;
}
export function fieldsAtCell(state,index){
 const list=fieldIndex(state).buckets[index]||[];
 return list.filter(field=>field.life>0&&(!field.cells||field.cellSet?.has(index))&&(field.cells||Math.hypot(index%state.arena.width+.5-field.x,Math.floor(index/state.arena.width)+.5-field.y)<=field.radius));
}
export function fieldsAlongPath(state,path){
 const map=state.arena,data=fieldIndex(state),padding=path.radius+.71,box=bounds(map,path.x,path.y,path.endX,path.endY,padding),candidates=new Set();
 const dx=path.endX-path.x,dy=path.endY-path.y,limit=padding*padding;
 visitBounds(map,box,(index,x,y)=>{
  const list=data.buckets[index];if(!list)return;
  const near=distanceSquaredToSegment(path.x,path.y,dx,dy,x+.5,y+.5)<=limit;
  for(const f of list){
   if(f.life<=0||f.pending||candidates.has(f))continue;
   if(f.cells?near&&f.cellSet.has(index):distanceSquaredToSegment(path.x,path.y,dx,dy,f.x,f.y)<(f.radius+path.radius)**2)candidates.add(f);
  }
 });
 return [...candidates].sort((a,b)=>data.order.get(a)-data.order.get(b));
}
export function opposingShotPairs(map,paths,shots){
 const buckets=new Array(map.width*map.height),pairs=[];
 for(let i=0;i<shots.length;i++){
  const p=shots[i],path=paths.get(p);if(p.elementRemoved||!path)continue;
  const box=bounds(map,path.x,path.y,path.endX,path.endY,path.radius+.08),seen=new Set();
  visitBounds(map,box,index=>{
   for(const j of buckets[index]||[]){
    if(shots[j].side===p.side||seen.has(j))continue;seen.add(j);pairs.push([j,i]);
   }
   pushBucket(buckets,index,i);
  });
 }
 pairs.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 return pairs;
}
// Swept cells along a line, used to deposit a field without sampling every
// eighth of a tile or assuming that all struck tiles have the same material.
export function cellsAlongLine(map,x,y,endX,endY,radius){
 const box=bounds(map,x,y,endX,endY,radius),cells=[],dx=endX-x,dy=endY-y;
 visitBounds(map,box,(index,tx,ty)=>{
  if(tx<1||ty<1||tx>=map.width-1||ty>=map.height-1||map.grid[index]==='wall')return;
  if(Number.isFinite(sweptTileEntry(x,y,dx,dy,tx,ty,radius)))cells.push(index);
 });
 return cells;
}
