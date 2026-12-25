// The geographic water layer is separate from combat material IDs. Every
// water body has its own palette, depth, banks, flow and shoreline behavior.
export const WATER_KIND={none:0,river:1,lake:2,ocean:3,marsh:4};
export const WATER_NAMES=['','River','Lake','Ocean','Wetland'];
export const isWater=kind=>kind==='water'||kind==='deep';
const directions=[[0,-1],[1,0],[0,1],[-1,0]];
const palette={
 1:{shallow:[86,177,173],deep:[35,109,137],light:'#b6e6d0',foam:'#d6f1db',dark:'#327e83'},
 2:{shallow:[99,181,194],deep:[44,117,157],light:'#bce8e7',foam:'#d7eeee',dark:'#326e96'},
 3:{shallow:[68,191,194],deep:[30,79,140],light:'#9ce3e5',foam:'#f0f9dd',dark:'#245b95'},
 4:{shallow:[108,158,135],deep:[54,99,103],light:'#c2d5a0',foam:'#d9e7ae',dark:'#457e70'}
};
const at=(map,x,y)=>x>=0&&y>=0&&x<map.width&&y<map.height?y*map.width+x:-1;
const dry=(map,i)=>i>=0&&!isWater(map.grid[i])&&map.grid[i]!=='bridge'&&map.grid[i]!=='wall';
// Turn each flowing body into a directed graph. Ocean mouths take
// precedence. Inland outlets prefer the lowest exposed end of the channel.
function drainBody(map,group,vertical,coastline,hydro){
 const {width,grid}=map,{kind,downstream,outletDistance,salinity,flowX,flowY,flowStrength}=hydro;
 const points=group.filter(i=>kind[i]||grid[i]==='bridge');
 const eligible=points.filter(i=>kind[i]===WATER_KIND.river||kind[i]===WATER_KIND.marsh);
 if(!eligible.length)return;
 const members=new Set(points);
 const heightAt=i=>map.geography?.at(i%width,Math.floor(i/width)).altitude??
  (vertical?map.height-Math.floor(i/width):width-i%width);
 const mouths=points.filter(i=>kind[i]===WATER_KIND.ocean);
 const exits=(map.regionalRiver?.ports||[]).filter(p=>p.outgoing&&members.has(p.index)&&p.index%width===width-1).map(p=>p.index);
 const sinks=(map.regionalRiver?.sinks||[]).filter(i=>members.has(i));
 let starts=mouths.length?mouths:exits.length?exits:sinks;
 if(!starts.length){
  const ends=eligible.filter(i=>directions.reduce((n,[dx,dy])=>n+Number(members.has(at(map,i%width+dx,Math.floor(i/width)+dy))),0)<=1);
  const candidates=ends.length?ends:eligible;
  const outlet=candidates.reduce((best,i)=>heightAt(i)<heightAt(best)||heightAt(i)===heightAt(best)&&i<best?i:best);
  starts=[outlet];
 }
 const queue=[...starts];
 for(const i of starts)outletDistance[i]=0;
 // Geodesic distance gives a strictly decreasing route even across shallow
 // saddles and beneath bridges, where simple local slope would dead-end.
 for(const i of queue){
  const x=i%width,y=Math.floor(i/width);
  const adjacent=directions.map(([dx,dy])=>at(map,x+dx,y+dy))
   .filter(j=>members.has(j)&&outletDistance[j]===65535)
   .sort((a,b)=>heightAt(a)-heightAt(b)||a-b);
  for(const j of adjacent){
   downstream[j]=i;outletDistance[j]=outletDistance[i]+1;queue.push(j);
  }
 }
 const volume=new Uint16Array(grid.length);
 for(let q=queue.length-1;q>=0;q--){
  const i=queue[q],next=downstream[i];
  if(kind[i]===WATER_KIND.river||kind[i]===WATER_KIND.marsh)volume[i]++;
  if(next<0){
   if(exits.includes(i)){flowX[i]=1;flowStrength[i]=56;}
   continue;
  }
  volume[next]+=volume[i];
  if(grid[i]==='bridge'||kind[i]===WATER_KIND.ocean)continue;
  flowX[i]=next%width-i%width;
  flowY[i]=Math.floor(next/width)-Math.floor(i/width);
  flowStrength[i]=Math.min(100,28+Math.round(Math.sqrt(volume[i])*8));
  if(coastline)salinity[i]=Math.max(0,85-outletDistance[i]*17);
 }
}
export function buildHydrology(map){
 const {width,height,grid}=map,size=width*height;
 const kind=new Uint8Array(size),depth=new Uint8Array(size),bank=new Uint8Array(size),shoreMask=new Uint8Array(size),flowX=new Int8Array(size),flowY=new Int8Array(size),seen=new Uint8Array(size);
 const downstream=new Int32Array(size),outletDistance=new Uint16Array(size),salinity=new Uint8Array(size),flowStrength=new Uint8Array(size);
 downstream.fill(-1);outletDistance.fill(65535);
 const hydro={kind,depth,bank,shoreMask,flowX,flowY,downstream,outletDistance,salinity,flowStrength};
 for(let i=0;i<size;i++){
  if(seen[i]||!isWater(grid[i]))continue;
  const group=[i];seen[i]=1;
  let minX=width,maxX=0,minY=height,maxY=0;
  for(let p=0;p<group.length;p++){
   const j=group[p],x=j%width,y=Math.floor(j/width);
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(const [dx,dy] of directions){
    const n=at(map,x+dx,y+dy);
    if(n>=0&&!seen[n]&&(isWater(grid[n])||grid[n]==='bridge')){seen[n]=1;group.push(n);}
   }
  }
  const spanX=maxX-minX+1,spanY=maxY-minY+1;
  const vertical=spanY>spanX;
  const coastline=map.id==='coast'&&!map.site&&(maxY>=height-4||maxX>=width-3)&&group.length>=18;
  const river=!map.site&&(Math.max(spanX,spanY)>=12&&Math.max(spanX,spanY)>=Math.min(spanX,spanY)*1.45||minX<=2&&maxX>=width-3||minY<=2&&maxY>=height-3);
  for(const j of group){
   if(!isWater(grid[j]))continue;
   const x=j%width,y=Math.floor(j/width);
   kind[j]=map.regionalRiver?.cells[j]?WATER_KIND.river:coastline&&y>=height*.58?WATER_KIND.ocean:map.id==='marsh'?WATER_KIND.marsh:river||coastline?WATER_KIND.river:WATER_KIND.lake;
   if(kind[j]===WATER_KIND.ocean)salinity[j]=100;
   let distance=4,mask=0;
   for(let d=0;d<directions.length;d++){
    const [dx,dy]=directions[d],n=at(map,x+dx,y+dy);
    if(dry(map,n)){mask|=1<<d;bank[n]=Math.max(bank[n],kind[j]);}
    for(let step=1;step<=3;step++){
     const k=at(map,x+dx*step,y+dy*step);
     if(k<0||dry(map,k)){distance=Math.min(distance,step);break;}
    }
   }
   shoreMask[j]=mask;
   depth[j]=Math.min(255,Math.max(20,(distance-1)*60)+(grid[j]==='deep'?75:0));
  }
  drainBody(map,group,vertical,coastline,hydro);
 }
 for(const port of map.regionalRiver?.ports||[]){
  const i=port.index;
  if(!isWater(grid[i]))continue;
  kind[i]=WATER_KIND.river;depth[i]=42;salinity[i]=0;
  shoreMask[i]=port.bankOffset===0?1:4;
  flowX[i]=1;flowY[i]=0;flowStrength[i]=56;
 }
 return hydro;
}

export function shapeShoreline(map){
 const hydro=buildHydrology(map),{width,height}=map;
 for(let i=0;i<map.grid.length;i++){
  const x=i%width,y=Math.floor(i/width),ground=map.grid[i];
  if(!['grass','forest','mud','sand','rock','ruins','snow'].includes(ground)||map.regionalRiver?.cells[i]||map.seamCells?.[i]||map.roadCells?.[i]||map.townCells?.[i]||map.sceneryReserved?.[i]||map.fieldBarrier?.[i])continue;
  const adjacent=directions.map(([dx,dy])=>at(map,x+dx,y+dy)).filter(j=>j>=0);
  const ocean=adjacent.some(j=>hydro.kind[j]===WATER_KIND.ocean);
  const nearOcean=ocean||adjacent.some(j=>hydro.bank[j]===WATER_KIND.ocean);
  if(nearOcean&&['grass','forest','mud','sand'].includes(ground)){
   const headland=map.id==='coast'&&ocean&&((x+map.seed%17)%29>=25);
   map.grid[i]=headland?'rock':'sand';
  }
  else if(hydro.bank[i]===WATER_KIND.river||hydro.bank[i]===WATER_KIND.marsh){
   if(map.id==='marsh'||ground==='mud')map.grid[i]='mud';
   else if(ground==='sand'&&map.id!=='coast')map.grid[i]=map.id==='crag'||map.id==='volcano'?'rock':'grass';
  }
 }
 // Ocean tiles continue to the visible map boundary; the movement boundary
 // remains in fieldPassable and the sea can never be crossed on foot.
 if(map.id==='coast'&&!map.site)for(let x=1;x<width-1;x++){
  const edge=(height-1)*width+x;if(hydro.kind[edge-width]===WATER_KIND.ocean)map.grid[edge]='deep';
 }
 return buildHydrology(map);
}
export function waterColor(hydro,index){
 const p=palette[hydro.kind[index]];if(!p)return '#508db6';
 const t=hydro.depth[index]/255,brackish=hydro.kind[index]!==WATER_KIND.ocean?(hydro.salinity?.[index]||0)/170:0;
 return 'rgb('+p.shallow.map((c,i)=>Math.round((c+(p.deep[i]-c)*t)*(1-brackish)+palette[3].shallow[i]*brackish)).join(',')+')';
}
// Pixel-art water, rasterized once per animation frame into the existing
// liquid-layer cache. Adjacent tiles share phase in world coordinates.
// Shore energy is a visual tier. The same crest animation serves lakes,
// rivers, open ocean and storms without allocating new sprite variants.
export function shoreIntensity(map,hydro,index){
 const kind=hydro.kind[index],storm=map.ecology?.event?.id==='storm';
 if(kind===WATER_KIND.ocean)return storm?3:2;
 if(kind===WATER_KIND.river)return (hydro.flowStrength?.[index]||0)>=65||map.weather==='rain'?2:1;
 if(kind===WATER_KIND.lake)return map.weather==='rain'?2:1;
 return kind===WATER_KIND.marsh?1:0;
}
export function drawWaterTile(ctx,map,hydro,index,frame,x,y,size=16){
 const type=hydro.kind[index],p=palette[type];if(!p)return;
 const tx=index%map.width,ty=Math.floor(index/map.width),state=(frame+tx*3+ty*5)%8;
 ctx.fillStyle=waterColor(hydro,index);ctx.fillRect(x,y,size,size);
 // Feather depth and salinity changes across tile boundaries in pixel steps.
 const bandWidth=Math.max(1,Math.floor(size/8));
 for(let d=0;d<directions.length;d++){
  const [dx,dy]=directions[d],neighbor=at(map,tx+dx,ty+dy);
  if(neighbor<0||!hydro.kind[neighbor])continue;
  if(hydro.kind[neighbor]===type&&Math.abs(hydro.depth[neighbor]-hydro.depth[index])<12&&Math.abs((hydro.salinity?.[neighbor]||0)-(hydro.salinity?.[index]||0))<12)continue;
  ctx.fillStyle=waterColor(hydro,neighbor);
  for(let step=0;step<3;step++){
   ctx.globalAlpha=[.5,.3,.12][step];
   const offset=step*bandWidth;
   if(d===0)ctx.fillRect(x,y+offset,size,bandWidth);
   if(d===1)ctx.fillRect(x+size-offset-bandWidth,y,bandWidth,size);
   if(d===2)ctx.fillRect(x,y+size-offset-bandWidth,size,bandWidth);
   if(d===3)ctx.fillRect(x+offset,y,bandWidth,size);
  }
 }
 ctx.fillStyle=p.dark;ctx.globalAlpha=.24;
 if(type===WATER_KIND.ocean){
  for(let row=2;row<size;row+=5){
   const offset=(frame*2+ty*3+row*2)%8;
   for(let col=offset-8;col<size;col+=9){const start=Math.max(0,col),end=Math.min(size,col+6);if(end>start)ctx.fillRect(x+start,y+row,end-start,1);}
  }
 }else if(hydro.flowY[index]){
  for(let col=3;col<size;col+=5){const row=(frame*2*hydro.flowY[index]+ty*5+col+size*2)%size;ctx.fillRect(x+col,y+row,1,Math.min(4,size-row));}
 }else{
  const offset=type===WATER_KIND.lake?Math.floor(frame/2):frame*2*(hydro.flowX[index]||1)+size*2;
  for(let row=3;row<size;row+=5){const col=(offset+tx*3+row*3)%size;ctx.fillRect(x+col,y+row,Math.min(5,size-col),1);}
 }
 ctx.globalAlpha=.65;ctx.fillStyle=p.light;
 for(let row=2;row<size;row+=6){
  const col=(tx*5+ty*3+row+state)%size;
  ctx.fillRect(x+col,y+row,Math.min(type===WATER_KIND.ocean?6:3,size-col),1);
 }
 ctx.globalAlpha=1;
 // Shallow edge, surf foam and river bank glints point toward the land.
 const mask=hydro.shoreMask[index],band=type===WATER_KIND.ocean?2:1;
 ctx.fillStyle=p.foam;ctx.globalAlpha=type===WATER_KIND.ocean?.7:.42;
 for(let d=0;d<4;d++)if(mask&(1<<d)){
  for(let k=0;k<size;k+=4){
   const ripple=(tx*11+ty*7+d*5+k*3)%3;
   const offset=type===WATER_KIND.ocean?(frame+ripple)%3:ripple%2;
   const len=type===WATER_KIND.ocean?2+ripple:1+ripple%2;
   if(d===0)ctx.fillRect(x+k,y+offset,len,band);
   if(d===1)ctx.fillRect(x+size-band-offset,y+k,band,len);
   if(d===2)ctx.fillRect(x+k,y+size-band-offset,len,band);
   if(d===3)ctx.fillRect(x+offset,y+k,band,len);
  }
 }
 ctx.globalAlpha=1;
}
export function shoreAt(map,position){
 if(!map.hydrology)return null;
 const x=Math.floor(position.x),y=Math.floor(position.y),index=at(map,x,y);
 if(index<0||isWater(map.grid[index])||map.grid[index]==='wall')return null;
 const next=directions.map(([dx,dy])=>at(map,x+dx,y+dy)).filter(i=>i>=0&&map.hydrology.kind[i]);
 if(!next.length)return null;
 const water=next.sort((a,b)=>map.hydrology.depth[b]-map.hydrology.depth[a])[0],type=map.hydrology.kind[water];
 const cliff=map.grid[index]==='rock'&&type===WATER_KIND.ocean;
 return {kind:'shore',id:'shore-'+index,name:WATER_NAMES[type]+' bank',x:x+.5,y:y+.5,type,cliff,basin:map.regionalRiver?.cells[water]?map.regionalRiver.basin:null,salinity:map.hydrology.salinity[water],flowX:map.hydrology.flowX[water],flowY:map.hydrology.flowY[water],storm:type===WATER_KIND.ocean&&map.ecology?.event?.id==='storm',waterX:water%map.width+.5,waterY:Math.floor(water/map.width)+.5};
}

export const tideLevel=playtime=>.5+.5*Math.sin((Number(playtime)||0)*Math.PI/180);
export function shoreDescription(shore,playtime){
 if(!shore)return '';
 if(shore.type===WATER_KIND.ocean)return (shore.storm?'Rough surf · fishing is harder · ':'')+(tideLevel(playtime)>.5?'High tide':'Low tide')+' · '+(shore.cliff?'Rocky coast · swim access blocked':'Saltwater beach · waves and sea fishing');
 if(shore.type===WATER_KIND.river){
  const direction=shore.flowX>0?'east':shore.flowX<0?'west':shore.flowY>0?'south':shore.flowY<0?'north':'';
  const basin=shore.basin?shore.basin.charAt(0).toUpperCase()+shore.basin.slice(1)+' basin · ':'';
  return basin+(shore.salinity>0?'Brackish estuary':'Freshwater')+' · '+(direction?'Current flows '+direction:'Calm outflow')+' · River fishing';
 }
 if(shore.type===WATER_KIND.marsh)return 'Wetland · shallow vegetation · fiber and marsh fishing';
 return 'Still freshwater · lake fishing · water supplies';
}
