// Seeded regional relief. Both copies of a sector boundary sample the same
// world coordinates, including the slope used for climate and surface tint.
const HEIGHTS=[110,250,540,50,720,1040,330,160,1390];
const AMPLITUDES=[100,170,280,65,360,440,170,100,490];
const RAIN=[54,83,24,55,22,65,49,89,53];
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const smooth=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
function field(seed,x,y,period){
 const gx=Math.floor(x/period),gy=Math.floor(y/period),u=smooth(x/period-gx),v=smooth(y/period-gy);
 const at=(a,b)=>{
  const key=(seed^Math.imul(a+1,374761393)^Math.imul(b+1,668265263))>>>0;
  return (Math.imul(key^(key>>>13),1274126177)>>>0)/4294967295;
 };
 return mix(mix(at(gx,gy),at(gx+1,gy),u),mix(at(gx,gy+1),at(gx+1,gy+1),u),v);
}
function regional(values,progress){
 const x=clamp(progress,0,values.length-1),left=Math.floor(x);
 return mix(values[left],values[Math.min(left+1,values.length-1)],smooth(x-left));
}
export function disturbanceExposure(seed,x,y){
 const gx=Math.floor(x/5),gy=Math.floor(y/5),u=x/5-gx,v=y/5-gy;
 const value=(px,py)=>{
  const key=seed^Math.imul(px+1,374761393)^Math.imul(py+1,668265263);
  return ((Math.imul(key^(key>>>13),1274126177)>>>0)%1001)/1000;
 };
 return mix(mix(value(gx,gy),value(gx+1,gy),u),mix(value(gx,gy+1),value(gx+1,gy+1),u),v);
}
export function reliefShade(map,x,y){
 const kind=map.grid[y*map.width+x];
 return map.geography&&['grass','forest','mud','sand','rock','snow','ice','ruins'].includes(kind)?
  map.geography.at(x,y).shade:0;
}
export function createGeography(map,seed,region,sector,prepared){
 const stride=map.width-3,district=region*3+sector,samples=new Map();
 const surface=(worldX,y)=>{
  const band=(worldX/stride-1.5)/3;
  const mean=regional(HEIGHTS,band),amplitude=regional(AMPLITUDES,band);
  const hill=field(seed,worldX,y,34)*.75+field(seed^707,worldX,y,11)*.25;
  const channel=map.height*.56+Math.sin(worldX*.057)*4+(field(seed^311,worldX,0,37)-.5)*9;
  const valley=Math.max(0,1-Math.abs(y-channel)/8);
  const coastal=regional([0,0,0,1,0,0,0,0,0],band);
  const shoreFall=coastal*clamp((y/map.height-.3)*1.8,0,1)*65;
  return {mean,altitude:Math.max(1,mean+(hill-.38)*amplitude-valley*amplitude*.31-shoreFall),
   valley,humidity:regional(RAIN,band)};
 };
 return {at(x,y){
  const key=y*map.width+x;
  if(samples.has(key))return samples.get(key);
  const offset=key*5;
  if(prepared&&prepared[offset]>=0){
   const [altitude,moisture,slope,shade,mean]=prepared.subarray(offset,offset+5);
   const cached={altitude,moisture,slope,shade,mean};
   samples.set(key,cached);
   return cached;
  }
  const worldX=district*stride+x-1,p=surface(worldX,y);
  const dx=(surface(worldX+1,y).altitude-surface(worldX-1,y).altitude)/2;
  const dy=(surface(worldX,y+1).altitude-surface(worldX,y-1).altitude)/2;
  const moisture=clamp(Math.round(p.humidity+p.valley*18+(field(seed^32,worldX,y,16)-.5)*31-
   (p.altitude-p.mean)*.052),0,100);
  const altitude=Math.round(p.altitude),slope=Math.round(Math.hypot(dx,dy));
  const shade=clamp(Math.round((dy*.8-dx*.55)*1.4),-24,22)||0;
  const sample={altitude,moisture,slope,shade,mean:Math.round(p.mean)};
  samples.set(key,sample);
  return sample;
 },exportSamples(){
  const data=new Int16Array(map.width*map.height*5);
  data.fill(-1);
  for(const [index,value] of samples)
   data.set([value.altitude,value.moisture,value.slope,value.shade,value.mean],index*5);
  return data;
 }};
}
export function sculptRegionalGround(map,region,sector){
 if(region===0&&sector===0)return;
 const {width,height,grid,geography}=map;
 for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
  const index=y*width+x,ground=grid[index];
  if(!['grass','forest','mud','sand','rock','snow'].includes(ground))continue;
  const sample=geography.at(x,y),{altitude,moisture,slope,mean}=sample;
  if(region===3){
   if(ground==='sand'&&slope>=10&&y<height*.73)grid[index]='rock';
   else if(ground==='grass'&&moisture<40)grid[index]='sand';
  }else if(region===5||region===8){
   if(altitude>mean+75&&slope<16)grid[index]='snow';
   else if(slope>=15&&ground!=='snow')grid[index]='rock';
   else if(altitude<mean-28&&moisture>57&&ground==='rock')grid[index]='grass';
  }else if(region===2||region===4){
   if(slope>=11)grid[index]='rock';
   else if(moisture<=30&&ground==='grass')grid[index]='sand';
   else if(moisture>42&&ground==='sand')grid[index]='grass';
  }else{
   if(moisture>=84&&slope<=5&&ground==='grass')grid[index]='mud';
   else if(moisture>=69&&slope<11&&ground==='grass')grid[index]='forest';
   else if(moisture<51&&ground==='forest')grid[index]='grass';
   else if(slope>=14&&ground!=='mud')grid[index]='rock';
  }
 }
}

// A regional basin owns its border crossings. The shared rows are independent
// of weather, visits, sector generation order and local construction.
const BASINS=[
 {id:'greenveil',first:2,last:5},
 {id:'ridge',first:7,last:8},
 {id:'twilight',first:21,last:23}
];
export function riverInterface(seed,left,height){
 const basin=BASINS.find(b=>left>=b.first&&left<b.last);
 if(!basin)return null;
 const stagger=((seed^Math.imul(left+1,19349663))>>>0)%2;
 return {basin:basin.id,row:height-3-stagger,width:2};
}
export function carveRegionalRiver(map,seed,region,sector){
 const district=region*3+sector,basin=BASINS.find(b=>district>=b.first&&district<=b.last);
 if(!basin)return;
 const west=riverInterface(seed,district-1,map.height),east=riverInterface(seed,district,map.height);
 const {width,height,grid}=map;
 const lo=west?0:10,hi=east?width-1:width-9;
 const westRow=west?.row??height-4,eastRow=east?.row??height-4;
 const highlighted=new Uint8Array(grid.length),ports=[];
 const center=x=>{
  if(x<=lo+3)return westRow;
  if(x>=hi-3)return eastRow;
  const progress=(x-lo-3)/(hi-lo-6);
  // On settlements the water stays below the occupied lots. Other districts
  // have room for a wider bend and bridges on the main roads.
  const bend=sector===0?0:Math.sin(progress*Math.PI)*(2+(seed>>>0)%2);
  const y=Math.round(mix(westRow,eastRow,progress)-bend);
  const bypassCamp=x>=14&&x<=22;
  return bypassCamp||sector===0&&x>=3&&x<=19?height-3:y;
 };
 for(let x=lo;x<=hi;x++){
  const y=center(x),previous=x>lo?center(x-1):y;
  for(let row=Math.min(y,previous);row<=Math.max(y,previous)+1;row++){
   const i=row*width+x;
   if(map.sceneryReserved?.[i]||map.townCells?.[i])continue;
   highlighted[i]=1;
   grid[i]=map.roadCells?.[i]?'bridge':'water';
   if((west&&x<=1)||(east&&x>=width-2))ports.push({index:i,outgoing:x>=width-2,bankOffset:row-y});
  }
 }
 const sinks=east?[]:[center(hi)*width+hi,(center(hi)+1)*width+hi].filter(i=>highlighted[i]);
 map.regionalRiver={basin:basin.id,cells:highlighted,ports,sinks};
}
