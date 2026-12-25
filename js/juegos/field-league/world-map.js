import {environmentHash} from './environment.js';

// Survey chart coordinates, expressed in an original regional geography.
// Each region is linked to the next by the same campaign route graph.
const positions=[
 [23,79],[48,70],[64,45],[91,76],[125,66],[146,22],[111,29],[73,16],[31,24]
];
const biomes=['#8dc479','#5b9c67','#ab9780','#d7c08b','#bc8867','#cfdee3','#8aa39c','#967d9c','#8aab8b'];
function distanceToSegment(x,y,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
 const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/length));
 return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);
}
export function regionAtPoint(canvas,clientX,clientY){
 const rect=canvas.getBoundingClientRect();
 const x=(clientX-rect.left)*180/rect.width,y=(clientY-rect.top)*105/rect.height;
 const distances=positions.map(([px,py])=>Math.hypot(x-px,y-py));
 const nearest=Math.min(...distances);
 return nearest<=15?distances.indexOf(nearest):null;
}
export function drawWorldMap(canvas,regions,campaign){
 const ctx=canvas.getContext('2d'),width=180,height=105;
 const tile=document.createElement('canvas');tile.width=width;tile.height=height;
 const terrain=tile.getContext('2d');terrain.fillStyle='#548ea8';terrain.fillRect(0,0,width,height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const distances=positions.map(([px,py],i)=>Math.hypot(x-px,y-py)-(i===5?17:16));
  const index=distances.indexOf(Math.min(...distances));
  const corridor=Math.min(...positions.slice(0,-1).map((p,i)=>distanceToSegment(x,y,p,positions[i+1])-5));
  const noise=environmentHash(7381,Math.floor(x/2),Math.floor(y/2),5)%5-2;
  const coast=Math.min(distances[index],corridor)+noise;
  if(coast>2){if(environmentHash(81,x,y)%67===0){terrain.fillStyle='#70a6ba';terrain.fillRect(x,y,2,1);}continue;}
  terrain.fillStyle=coast>0?'#a8d0c4':coast>-2?'#e2cc9d':biomes[index];terrain.fillRect(x,y,1,1);
  if(coast<-4&&environmentHash(341,x,y)%13===0){
   terrain.fillStyle='#385c4c40';terrain.fillRect(x,y,1,2);
  }
 }
 const scale=canvas.width/width,sy=canvas.height/height;
 ctx.imageSmoothingEnabled=false;ctx.drawImage(tile,0,0,canvas.width,canvas.height);
 ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';
 for(let i=0;i<positions.length-1;i++){
  const [ax,ay]=positions[i],[bx,by]=positions[i+1];
  ctx.strokeStyle=i<campaign.medals.length?'#fff5cc':'#395d68b8';ctx.setLineDash(i<campaign.medals.length?[]:[5,5]);
  ctx.beginPath();ctx.moveTo(ax*scale,ay*sy);ctx.lineTo(bx*scale,by*sy);ctx.stroke();
 }
 ctx.setLineDash([]);
 for(const [i,[px,py]] of positions.entries()){
  const unlocked=i<=campaign.medals.length,active=i===campaign.region;
  const x=px*scale,y=py*sy;
  ctx.fillStyle=active?'#d35037':unlocked?'#fff4cd':'#627c80';ctx.strokeStyle='#294d4b';ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(x-9,y-9,18,18,4);ctx.fill();ctx.stroke();
  ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=unlocked&&!active?'#294d4b':'#fff';ctx.fillText(String(i+1),x,y+1);
  ctx.font='bold 12px system-ui';ctx.lineWidth=4;ctx.strokeStyle='#f0ead5';ctx.strokeText(regions[i].name,x,y-18);ctx.fillStyle='#264a48';ctx.fillText(regions[i].name,x,y-18);
 }
}
