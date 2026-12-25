import {RENDER_TILES,renderChunks} from './render-chunks.js';
import {routeBetween,scenicTrail} from './routes.js';
import {WORLD_REGIONS} from './world-structure.js';
import {districtRooms,ENV_ROOMS,propAsset,environmentHash} from './environment.js';
import {resourcePlacementAllowed,featureAllowed} from './generation-rules.js';
// Every district uses common terrain metatiles, with a distinct original road plan.
const ROAD_TEST=new Set(['water','deep']);
const buildings=[
 [[6,9],[6,24],[15,9],[14,24]],
 [[7,7],[7,25],[15,9],[14,23]],
 [[6,8],[8,24],[16,7],[14,25]],
 [[7,9],[6,26],[15,7],[14,24]],
 [[7,8],[8,25],[15,6],[14,24]],
 [[8,8],[6,25],[15,7],[14,23]],
 [[7,7],[7,23],[15,8],[14,25]],
 [[6,9],[8,25],[15,6],[14,24]],
 [[8,8],[7,24],[15,7],[14,25]]
];
const routeY=[13,10,19,24,11,23,12,21,16];
function cell(map,x,y,kind,bridge=false){
 if(x<=0||y<=0||x>=map.width-1||y>=map.height-1)return;
 const i=y*map.width+x;
 map.grid[i]=bridge&&(ROAD_TEST.has(map.grid[i])||map.grid[i]==='bridge')?'bridge':kind==='path'&&map.townCells?.[i]?'tilefloor':kind;
 if(map.roadCells)map.roadCells[i]=1;
}
function area(map,x,y,w,h,kind){for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)cell(map,x+dx,y+dy,kind);}
function road(map,points,width=2){
 for(let i=1;i<points.length;i++){
  let [x,y]=points[i-1];const [tx,ty]=points[i];
  const paint=()=>{for(let k=0;k<width;k++)cell(map,x,y+k,'path',true);};
  paint();while(x!==tx){x+=Math.sign(tx-x);paint();}while(y!==ty){y+=Math.sign(ty-y);paint();}
 }
}
function geographicRoad(map,waypoints){
 const connected=[];
 for(let i=1;i<waypoints.length;i++){
  const points=routeBetween(map,waypoints[i-1],waypoints[i]);
  if(points.length){
   road(map,points);
   connected.push(...(i===1?points:points.slice(1)));
  }else{
   road(map,[waypoints[i-1],waypoints[i]]);
   connected.push(waypoints[i-1],waypoints[i]);
  }
 }
 map.mainRoute=connected;
}
function addScenicTrail(map){
 const trail=scenicTrail(map,map.mainRoute||[]);
 if(!trail)return;
 const secondary=new Uint8Array(map.grid.length);
 for(const [x,y] of trail.points){
  const i=y*map.width+x;
  if(map.roadCells[i])continue;
  cell(map,x,y,'path',true);secondary[i]=1;
 }
 map.secondaryTrail={...trail,cells:secondary};
}

// Harbor Station is the first authored, playable environment. Its layout is
// shared by expeditions, while the natural edges retain small seeded variation.
function designHarbor(map){
 const {width,height,seed}=map,service=[];
 map.roadCells=new Uint8Array(width*height);
 map.townCells=new Uint8Array(width*height);
 map.sceneryReserved=new Uint8Array(width*height);
 map.surveyReserved=new Uint8Array(width*height);
 map.authoredProps=[];
 map.features=[];
 const set=(x,y,kind)=>{if(x>0&&y>0&&x<width-1&&y<height-1)map.grid[y*width+x]=kind;};
 // A winding river separates the station from the woodland; seeded vegetation
 // patches vary without changing the roads, bridges or building locations.
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x,border=x===0||y===0||x===width-1||y===height-1;
  if(border){map.grid[i]='wall';continue;}
  const town=x>=3&&x<=24&&y>=4&&y<=28;
  map.townCells[i]=town?1:0;
  const river=31+Math.round(Math.sin((y-4)/5)*1.8),distance=Math.abs(x-river);
  const lake=((x-41)/5)**2+((y-7)/4)**2;
  const woodland=(x>=35&&y>=3&&y<=12)||(x>=35&&y>=20)||(x<=5&&y<=8);
  const patch=environmentHash(seed,Math.floor(x/3),Math.floor(y/3),405)%7;
  let kind=town?'grass':woodland&&patch>1?'forest':'grass';
  if(!town&&x>=40&&y>=23&&patch>3)kind='rock';
  if(distance<=1||lake<.40)kind='deep';
  else if(distance<=2||lake<1)kind='water';
  else if(distance===3||lake<1.3)kind='sand';
  if(x<=3&&y<=4||x>=44&&y>=27)kind='rock';
  map.grid[i]=kind;
 }
 // Main street, plaza, two loops through the residential blocks and a
 // bridge across the river. A second bridge connects the farming trail.
 area(map,7,14,15,5,'tilefloor');
 road(map,[[4,16],[43,16]],2);
 road(map,[[6,12],[24,12],[24,16]],1);
 road(map,[[6,16],[6,21],[24,21],[24,16]],1);
 road(map,[[12,12],[12,14]],1);road(map,[[19,12],[19,14]],1);
 road(map,[[12,19],[12,21]],1);road(map,[[20,19],[20,21]],1);
 road(map,[[24,12],[28,12],[28,8]],1);
 road(map,[[24,21],[24,26],[38,26],[38,16]],1);
 road(map,[[38,16],[38,13],[43,13],[43,16]],1);
 road(map,[[18,21],[18,26]],1);
 const stations=[['clinic',7,10,'Field clinic'],['shop',14,10,'Supply post'],['tower',21,10,'Battle tower'],['lab',12,25,'Research station']];
 for(const [kind,x,y,name] of stations){
  area(map,x-2,y-2,5,3,'path');road(map,[[x,y+1],[x,y<16?12:21]],1);
  service.push({id:kind,kind,x,y,name});
 }
 for(const [id,x,y,finish] of [['residence',6,25,'oak'],['inn',23,25,'original']]){
  const room=ENV_ROOMS[id];area(map,x-2,y-2,5,3,'path');road(map,[[x,y+1],[x,21]],1);
  service.push({id:'building-'+id,kind:'environment-building',room:id,x,y,name:room.name,asset:'exterior-'+room.facade+'-'+finish});
 }
 area(map,16,24,5,4,'path');
 // Small, coherent compositions use the existing catalogue. Reserved cells
 // prevent dynamic resources and encounters from swallowing the authored set.
 function reserve(x,y,radius=0,survey=false){
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
   const nx=x+dx,ny=y+dy;if(nx<1||ny<1||nx>=width-1||ny>=height-1)continue;
   map.sceneryReserved[ny*width+nx]=1;if(survey)map.surveyReserved[ny*width+nx]=1;
  }
 }
 function decor(x,y,kind,asset=null,solid=false,radius=0){
  const ground=map.grid[y*width+x];
  if(['water','deep','wall','bridge'].includes(ground))return;
  if(kind==='tree'&&map.roadCells[y*width+x])return;
  if(map.features.some(f=>Math.hypot(f.x-x-.5,f.y-y-.5)<.8))return;
  const scale=kind==='flowers'?.60:kind==='tuft'?.65:kind==='tallgrass'?.78:1;
  map.features.push({kind,asset,x:x+.5,y:y+.5,variant:environmentHash(seed,x,y,97)%8,authored:true,solid,scale});reserve(x,y,kind==='tree'&&solid?Math.max(2,radius):radius);
 }
 function prop(x,y,base,solid=false,radius=0){
  if(['water','deep','wall','bridge'].includes(map.grid[y*width+x]))return;
  const asset=propAsset(map,base,x,y);
  map.authoredProps.push({kind:'environment',base,asset,x:x+.5,y:y+.5,variant:0,authored:true,solid});
  reserve(x,y,radius,true);
 }
 // Arrival square, planted verges, public garden and market stall.
 for(const [x,y,kind] of [[5,12,'planter'],[9,13,'bench'],[16,13,'bench'],[19,15,'planter'],[8,19,'bench'],[15,19,'planter'],[20,19,'bench'],[5,20,'mailbox'],[17,11,'barrel'],[17,12,'market-basket'],[16,11,'covered-basket'],[10,8,'wood-stack']]){
  if(kind==='bench'||kind==='planter')decor(x,y,kind,null,kind==='bench');
  else decor(x,y,'environment',propAsset(map,kind,x,y),false);
 }
 decor(12,14,'environment',propAsset(map,'fountain',12,14),true,1);
 prop(4,13,'flag');prop(20,13,'well',true,1);prop(25,15,'signpost');
 for(const [x,y,name] of [[4,8,'oak'],[4,23,'moss-oak'],[10,5,'gold-oak'],[17,5,'oak'],[23,5,'moss-oak'],[10,28,'oak'],[15,28,'gold-oak'],[22,29,'oak'],[26,5,'moss-oak']]){
  decor(x,y,'tree','veg-'+name+'-summer-mature',true,1);
 }
 for(const [cx,cy] of [[9,11],[15,14],[10,19],[22,12],[19,22],[7,27],[25,10]]){
  for(const [i,[dx,dy]] of [[0,0],[1,0],[0,1]].entries())decor(cx+dx,cy+dy,'flowers',['veg-tiny-bloom-spring-mature','veg-redflower-summer-mature','veg-whitedaisy-summer-mature'][i]);
 }
 // Orchard and demonstration farm: rows of crops, short rail fences,
 // a water wheel by the river and a windmill by the southern footpath.
 for(let y=21;y<=24;y++)for(let x=26;x<=28;x++){
  if(!map.roadCells[y*width+x]&&!['water','deep'].includes(map.grid[y*width+x])){
   set(x,y,'mud');decor(x,y,'flowers','veg-crop-summer-mature');
  }
 }
 for(const x of [25,29])for(let y=21;y<=24;y++)if(!map.roadCells[y*width+x])decor(x,y,'fence',null,true);
 prop(26,28,'windmill',true,1);prop(34,22,'watermill',true,1);
 // Lakeside picnic area, sand banks and woodland scenery.
 for(const [x,y,name] of [[36,4,'oak'],[35,10,'willow'],[44,11,'oak'],[40,20,'oak'],[44,20,'moss-oak'],[35,28,'oak'],[39,29,'gold-oak'],[44,25,'moss-oak'],[27,3,'oak']])
  decor(x,y,'tree','veg-'+name+'-summer-mature',true,1);
 for(const [x,y,name] of [[37,12,'fallen-log'],[45,14,'stone-stack'],[40,24,'large-boulder'],[42,27,'ore-stone'],[36,24,'stump'],[34,19,'reedclump'],[37,8,'sand-boulder'],[29,10,'covered-cart'],[39,13,'bench'],[42,13,'flag']]){
  if(name==='bench')decor(x,y,'bench',null,true);
  else if(name==='reedclump')decor(x,y,'tuft','veg-reedclump-summer-mature');
  else decor(x,y,'environment',propAsset(map,name,x,y),false);
 }
 // Fill the natural edges in clusters; leave the central roads and intentional
 // compositions clear, so it is easy to inspect terrain transitions.
 for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
  const i=y*width+x,ground=map.grid[i],hash=environmentHash(seed,x,y,971);
  if(map.townCells[i]||map.roadCells[i]||map.sceneryReserved[i]||!['grass','forest','sand','rock'].includes(ground))continue;
  if(map.features.some(f=>Math.hypot(f.x-x-.5,f.y-y-.5)<1.6))continue;
  if(ground==='forest'&&hash%9===0)decor(x,y,'tree',null,false,1);
  else if(ground==='rock'&&hash%10===0)decor(x,y,'stone');
  else if(hash%13===0)decor(x,y,ground==='sand'?'tuft':'flowers');
  else if(ground==='grass'&&hash%8===0)decor(x,y,'tallgrass');
 }
 // Stable habitat hints give each resource a natural place instead of
 // scattering wells, crystals and wild encounters through the central plaza.
 map.habitatAnchors={
  npc:[[9,16],[34,16],[25,21],[8,12],[15,12],[35,22],[41,25],[39,12]],
  resource:{
   wood:[[36,5],[44,5],[35,10],[44,20],[38,28],[43,29],[26,3]],
   stone:[[43,24],[45,25],[41,28],[44,28],[27,5],[36,26],[39,23]],
   ore:[[42,24],[45,23],[44,27],[41,27],[39,25],[36,29],[28,4]],
   fiber:[[26,20],[29,24],[36,11],[39,14],[41,20],[43,18],[28,10]],
   food:[[26,24],[25,23],[27,20],[36,7],[38,11],[40,21],[44,22]],
   water:[[28,8],[28,13],[34,19],[34,24],[37,8],[39,11],[45,10]]
  },
  wild:[[36,11],[42,12],[39,20],[44,22],[40,27],[36,28],[27,20],[26,11],[44,6],[39,5],[28,14],[34,19],[43,24],[35,24],[37,3],[38,25],[45,18],[25,29]]
 };
 map.authoredDistrict='harbor-station';
 return service;
}
// The exploration generator shares the arena's material palette, but removes
// isolated combat walls and scattered cover before designing navigable scenery.
export function prepareOverworldTerrain(map){
 const {width,height}=map,original=[...map.grid];
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
  const index=y*width+x;if(original[index]!=='wall')continue;
  const neighbors=[original[index-1],original[index+1],original[index-width],original[index+width]].filter(kind=>kind!=='wall');
  const dominant=neighbors.sort((a,b)=>neighbors.filter(kind=>kind===b).length-neighbors.filter(kind=>kind===a).length)[0];
  if(dominant)map.grid[index]=dominant;
 }
 map.cover=[];
 map.objectives=[];
 // Forest canopies have distinct border and interior motifs. Keep their
 // anchors coherent with ground type after removing arena obstacles.
 map.features=map.features.filter(f=>featureAllowed(map,f));
}
export function designDistrict(map,region,sector){
 if(region===0&&sector===0)return designHarbor(map);
 const service=[];map.roadCells=new Uint8Array(map.width*map.height);
 const center=routeY[region];
 if(sector===0){
  // Settlements have deliberately planned dry lots. Keep the seeded terrain
  // beyond the village, instead of cutting individual buildings and plazas
  // into a random river or lava field.
  const townGround=map.id==='frost'?'snow':map.id==='coast'?'sand':map.id==='volcano'||map.id==='crag'?'rock':'grass';
  map.townCells=new Uint8Array(map.width*map.height);
  for(let y=4;y<=28;y++)for(let x=3;x<=18;x++){
   const i=y*map.width+x;map.grid[i]=townGround;map.townCells[i]=1;
  }
  map.features=map.features.filter(f=>!map.townCells[Math.floor(f.y)*map.width+Math.floor(f.x)]);
  // Town plaza and connecting walkways with distinct building positions.
  area(map,4,14,8,5,'tilefloor');
  area(map,12,15,5,3,'tilefloor');
  geographicRoad(map,[[4,16],[15,16],[29,center],[43,16]]);
  for(const [i,kind] of ['clinic','shop','tower','lab'].entries()){
   const [x,y]=buildings[region][i];
   area(map,x-2,y-2,5,4,'path');
   road(map,[[x,y+1],[x+3,y+1],[x+3,center],[15,center]],1);
   service.push({id:kind,kind,x,y,name:{clinic:'Field clinic',shop:'Supply post',tower:'Battle tower',lab:'Research station'}[kind]});
  }
  for(const [i,id] of districtRooms(region).entries()){
   const x=23,y=i===0?7:25,room=ENV_ROOMS[id];
   area(map,x-2,y-3,5,5,'path');
   road(map,[[x,y+1],[x,center],[15,center]],1);
   service.push({id:'building-'+id,kind:'environment-building',room:id,x,y,name:room.name,asset:propAsset(map,room.facade,x,y)});
  }
  // Additional residential lots extend the urban footprint by settlement size.
  const lots=[[29,24],[35,7],[35,25],[41,7],[41,25],[29,5]];
  for(const [i,[x,y]] of lots.slice(0,WORLD_REGIONS[region].extraHomes).entries()){
   const urban=['port','city','capital'].includes(WORLD_REGIONS[region].size);
   const roomId=map.id==='frost'?'lodge':map.id==='volcano'||map.id==='crag'?'forge':urban?['residence','inn','guild','market'][i%4]:['residence','inn'][i%2];
   const room=ENV_ROOMS[roomId];
   for(let dy=-3;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    const index=(y+dy)*map.width+x+dx;
    map.townCells[index]=1;map.grid[index]=townGround;
   }
   area(map,x-2,y-2,5,4,'tilefloor');
   road(map,[[x,y+1],[x,16],[31,16]],1);
   service.push({id:'home-'+i,kind:'environment-building',room:roomId,x,y,name:room.name+' '+(i+1),asset:propAsset(map,room.facade,x,y)});
  }
  road(map,[[18,26],[18,19],[12,19]],1);
  road(map,[[28,8],[28,center]],1);
 }else if(sector===1){
  geographicRoad(map,[[4,16],[22,center],[43,16]]);
  road(map,[[22,center],[25,center],[25,26],[28,26]],1);
 }else{
  geographicRoad(map,[[4,16],[18,center],[28,8],[38,8]]);
  area(map,34,4,9,8,'path');
  area(map,36,5,5,5,region===5?'ice':region===6?'rock':'tilefloor');
  // A clear entry court for the keeper, without changing the arena simulation.
  area(map,37,7,3,3,'path');
  road(map,[[38,10],[43,10],[43,16]],1);
 }
 // The campground is a public service in every sector, including flooded
 // and volcanic routes. Its western approach bypasses the tent footprint.
 area(map,16,24,5,4,'path');
 road(map,[[18,16],[18,26]],1);
 if(sector===1)addScenicTrail(map);
 // Preserve scenic materials, but don't scatter tree and flower art on built roads.
 map.features=map.features.filter(o=>!['path','bridge','tilefloor'].includes(map.grid[Math.floor(o.y)*map.width+Math.floor(o.x)]));
 if(sector===0){
  // Small planted verges and roadside furniture make the service district
  // feel like a designed settlement rather than an improvised battlefield.
  const verge=[];for(let y=5;y<28;y+=3){verge.push([3,y,'tree'],[18,y,'tree']);}
  for(const [x,y,kind] of [...verge,[5,13,'planter'],[10,13,'bench'],[13,19,'planter'],[17,15,'bench'],[3,12,'fence'],[3,13,'fence'],[3,14,'fence']]){
   if(!['grass','forest','path','tilefloor','snow','sand','rock'].includes(map.grid[y*map.width+x]))continue;
   if(['tree','fence'].includes(kind)&&map.roadCells[y*map.width+x])continue;
   if(service.some(o=>Math.hypot(o.x-x,o.y-y)<3))continue;
   map.features=map.features.filter(f=>Math.hypot(f.x-x-.5,f.y-y-.5)>.9);
   map.features.push({kind,x:x+.5,y:y+.5,variant:region});
  }
 }
 return service;
}

// Connect the regional road to the actual edge. The gate is the terminal
// of a recessed, framed approach; no walkable cell continues beyond it.
export function designGateApproach(map,link){
 const west=link.id.endsWith('prev'),direction=west?1:-1;
 const end=west?4:43;
 road(map,[[end,16],[link.x,16]],2);
 const {width,grid}=map;
 for(let depth=0;depth<=3;depth++)for(const side of [-1,1]){
  const x=link.x+direction*depth,y=link.y+side*(depth===3?3:2);
  const index=y*width+x;
  if(map.townCells?.[index]&&!map.roadCells[index])continue;
  grid[index]='wall';map.roadCells[index]=0;
 }
 map.gateEdges??={};map.gateEdges[west?'west':'east']=true;
 map.gateVoids??=new Uint8Array(grid.length);
 const boundary=west?0:width-1;
 for(let dy=-2;dy<=2;dy++){const i=(link.y+dy)*width+boundary;map.gateVoids[i]=1;grid[i]='wall';}
 map.sceneryReserved??=new Uint8Array(grid.length);
 const gateCells=new Set();
 for(let depth=0;depth<=4;depth++)for(let dy=-2;dy<=2;dy++){
  const index=(link.y+dy)*width+link.x+direction*depth;
  map.sceneryReserved[index]=1;gateCells.add(index);
 }
 map.features=map.features.filter(f=>!gateCells.has(Math.floor(f.y)*width+Math.floor(f.x)));
}

// Broad landscape masses create open pockets and wooded/rocky rims. Existing
// roads, settlements, shoreline and fixed sites keep their authored layout.
export function shapeLandscapeMasses(map){
 const {width,height,grid,seed}=map;
 const natural=['grass','forest','sand','rock','snow','mud','ruins'];
 const rocky=['crag','volcano','frost'].includes(map.id);
 const centers=[[width-8,7],[width-8,height-8],[Math.floor(width*.54),height-5]];
 for(const [cx,cy] of centers){
  const radius=rocky?4:3;
  for(let y=cy-radius;y<=cy+radius;y++)for(let x=cx-radius;x<=cx+radius;x++){
   if(x<2||y<2||x>=width-2||y>=height-2)continue;
   const index=y*width+x,hash=environmentHash(seed,x,y,901);
   if(!natural.includes(grid[index])||map.roadCells?.[index]||map.townCells?.[index]||map.sceneryReserved?.[index]||map.seamCells?.[index])continue;
   if(Math.hypot(x-cx,(y-cy)*1.25)>radius-.5+hash%3*.3)continue;
   // A compact, high ridge surrounded by matching foothills and planting.
   if(rocky&&Math.hypot(x-cx,(y-cy)*1.4)<radius-1.2)grid[index]='wall';
   else if(['grass','forest'].includes(grid[index])){
    grid[index]='forest';
    if(hash%4===0&&!map.features.some(f=>Math.hypot(f.x-x-.5,f.y-y-.5)<1.4))
     map.features.push({kind:'tree',x:x+.5,y:y+.65,variant:hash%8});
   }
   else if(grid[index]==='sand'&&rocky)grid[index]='rock';
  }
 }
 // Dry regions have occasional small groves on sheltered sandy ground.
 if(['crag','volcano'].includes(map.id)){
  for(let y=4;y<height-4;y+=3)for(let x=4;x<width-4;x+=3){
   const index=y*width+x,hash=environmentHash(seed,x,y,913);
   if(hash%3!==0||grid[index]!=='sand'||map.roadCells?.[index]||map.townCells?.[index]||map.sceneryReserved?.[index]||map.seamCells?.[index])continue;
   if(map.features.some(f=>Math.hypot(f.x-x-.5,f.y-y-.65)<2.4))continue;
   const tree={kind:'tree',x:x+.5,y:y+.65,variant:hash%8};
   if(featureAllowed(map,tree))map.features.push(tree);
  }
 }
 map.features=map.features.filter(f=>grid[Math.floor(f.y)*width+Math.floor(f.x)]!=='wall');
}

// Optional survey pockets are outside the main roads. Their barrier is stored
// independently of the terrain so field travel can enforce the entry mode.
export const SURVEY_MODES=['swim','dig','fly'];
const SURVEY_SITES={
 swim:{name:'Sunken survey cache',material:'water',ground:'deep',center:'water'},
 dig:{name:'Buried survey cache',material:'ore',ground:'wall',center:'rock'},
 fly:{name:'Clifftop survey cache',material:'fiber',ground:'rock',center:'grass'}
};

export function designSurveySite(map,region,sector,objects){
 const width=map.width,height=map.height,mode=SURVEY_MODES[(region+sector)%SURVEY_MODES.length],site=SURVEY_SITES[mode];
  const accessible=new Uint8Array(width*height),queue=[16*width+6];
 accessible[queue[0]]=1;
 for(let i=0;i<queue.length;i++){
  const index=queue[i],x=index%width,y=Math.floor(index/width);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nx=x+dx,ny=y+dy,j=ny*width+nx;
   if(nx<1||ny<1||nx>=width-1||ny>=height-1||accessible[j]||map.blocked?.[j]||['wall','water','deep','lava'].includes(map.grid[j]))continue;
   accessible[j]=1;queue.push(j);
  }
 }
 // Choose a natural patch with an accessible approach and no service, resource,
 // or wild encounter in its footprint. Selection is deterministic for the seed.
 let best=null;
 // A dense settlement may only have space closer to its boundary.
 for(let margin=0;margin<=1&&!best;margin++){
  for(let y=5-margin;y<height-5+margin;y++)for(let x=6-2*margin;x<width-5+margin;x++){
   if(objects.some(o=>Math.abs(o.x-x)<=3&&Math.abs(o.y-y)<=3))continue;
   let score=0,valid=true,approach=false;
   for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
    const j=(y+dy)*width+x+dx;
    if(Math.max(Math.abs(dx),Math.abs(dy))===3){
     if(accessible[j]&&Math.min(Math.abs(dx),Math.abs(dy))<=2)approach=true;
     continue;
    }
    if(map.blocked?.[j]||map.roadCells?.[j]||map.townCells?.[j]||map.surveyReserved?.[j])valid=false;
    if(mode==='swim'&&['water','deep'].includes(map.grid[j]))score+=3;
    if(mode==='dig'&&['rock','wall','sand'].includes(map.grid[j]))score+=2;
    if(mode==='fly'&&['forest','grass','rock'].includes(map.grid[j]))score+=2;
   }
   if(!valid||!approach)continue;
   score+=Math.abs(y-16)*.4+Math.abs(x-24)*.1;
   if(!best||score>best.score)best={x,y,score};
  }
 }
 if(!best)return null;
 const {x,y}=best;
 map.fieldBarrier=new Uint8Array(width*height);
 const code=SURVEY_MODES.indexOf(mode)+1;
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  const index=(y+dy)*width+x+dx;
  map.fieldBarrier[index]=code;
  map.grid[index]=Math.max(Math.abs(dx),Math.abs(dy))===2?site.ground:site.center;
 }
 map.features=map.features.filter(o=>!map.fieldBarrier[Math.floor(o.y)*width+Math.floor(o.x)]);
 return {id:'survey-cache',kind:'cache',name:site.name,material:site.material,mode,x,y};
}

const DIRECTIONS=[[1,0],[-1,0],[0,1],[0,-1]];
const NATURAL_RESOURCE_GROUND=new Set(['grass','forest','rock','sand','mud','ice','snow','path','ruins']);
export const LARGE_RESOURCE_MATERIALS=new Set(['wood','stone','ore']);
const isLargeResource=o=>o.kind==='resource'&&LARGE_RESOURCE_MATERIALS.has(o.material);
export const arrivalClear=(x,y)=>Math.max(Math.abs(x-6),Math.abs(y-16))<=2;
function walkingCell(map,x,y){
 const index=y*map.width+x;
 return x>0&&y>0&&x<map.width-1&&y<map.height-1&&!map.fieldBarrier?.[index]&&!map.blocked?.[index]&&!['wall','water','deep','lava'].includes(map.grid[index]);
}
function walkableArea(map){
 const width=map.width,height=map.height,seen=new Uint8Array(width*height),queue=[16*width+6];
 seen[queue[0]]=1;
 for(let i=0;i<queue.length;i++){
  const n=queue[i],x=n%width,y=Math.floor(n/width);
  for(const [dx,dy] of DIRECTIONS){
   const nx=x+dx,ny=y+dy,index=ny*width+nx;
   if(seen[index]||!walkingCell(map,nx,ny))continue;
   seen[index]=1;queue.push(index);
  }
 }
 return seen;
}
function roadDistances(map){
 const width=map.width,height=map.height,dist=new Uint8Array(width*height);
 dist.fill(100);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x;
  if(map.roadCells?.[i])dist[i]=0;
  else dist[i]=Math.min(dist[i],x?dist[i-1]+1:100,y?dist[i-width]+1:100);
 }
 for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){
  const i=y*width+x;dist[i]=Math.min(dist[i],x<width-1?dist[i+1]+1:100,y<height-1?dist[i+width]+1:100);
 }
 return dist;
}
// Coordinates are based only on the seeded map and its permanent buildings.
// Harvested deposits stay reserved so gathering never moves nearby objects.
// Reserve clusters of encounter cover before placing wildlife and resources.
export function designHabitats(map,objects,fixed){
 const {width,height}=map,reachable=walkableArea(map);
 const cover=new Uint8Array(width*height);
 const wildCount=objects.filter(o=>o.kind==='wild').length;
 const occupied=new Set(fixed.map(o=>o.y*width+o.x));
 const suitable=[];
 for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
  const i=y*width+x;
  if(reachable[i]&&!map.roadCells?.[i]&&!map.townCells?.[i]&&!map.sceneryReserved?.[i]&&!arrivalClear(x,y)&&!occupied.has(i)&&NATURAL_RESOURCE_GROUND.has(map.grid[i])&&map.grid[i]!=='path')suitable.push(i);
 }
 const eligible=new Set(suitable);
 // A field is a contiguous carpet with consistent spacing. Rectangular
 // patches follow natural edges and leave roads, entrances and farm lots clear.
 const centers=[...suitable].sort((a,b)=>environmentHash(map.seed,Math.floor(a%width/6),Math.floor(a/width/5),43)-environmentHash(map.seed,Math.floor(b%width/6),Math.floor(b/width/5),43));
 const goal=Math.min(Math.floor(suitable.length*.32),Math.max(wildCount*4,110));
 let count=0;
 for(const i of centers){
  if(cover[i])continue;
  const x=i%width,y=Math.floor(i/width),radius=2+environmentHash(map.seed,x,y,51)%2;
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius-1;dx<=radius+1;dx++){
   const index=(y+dy)*width+x+dx;
   if(x+dx<2||x+dx>=width-2||!eligible.has(index)||cover[index])continue;
   cover[index]=1;count++;
  }
  if(count>=goal)break;
 }
 map.habitatCells=cover;
 map.features=map.features.filter(f=>!cover[Math.floor(f.y)*width+Math.floor(f.x)]||f.solid);
 for(const feature of map.features)if(feature.kind==='tallgrass'&&!feature.habitat){feature.kind='tuft';delete feature.asset;feature.scale=.6;}
 for(const i of suitable){
  if(!cover[i])continue;
  const x=i%width,y=Math.floor(i/width);
  const kind=featureAllowed(map,{kind:'tallgrass',x:x+.5,y:y+.65})?'tallgrass':'stone';
  map.features.push({kind,...(kind==='stone'&&map.grid[i]==='rock'?{asset:'pebbles'}:{}),x:x+.5,y:y+.65,habitat:true,variant:Math.floor(x/5)+Math.floor(y/5)*3,scale:kind==='stone'&&map.grid[i]==='rock'?.45:.96+(environmentHash(map.seed,Math.floor(x/5),Math.floor(y/5),72)%3)*.09});
  if(['grass','forest','mud'].includes(map.grid[i])&&environmentHash(map.seed,x,y,1009)%5===0)
   map.features.push({kind:'flowers',x:x+.23,y:y+.38,habitat:true,scale:.55,variant:environmentHash(map.seed,x,y,1011)%4});
 }
}
const MATERIAL_BONUS={
 wood:(ground)=>ground==='forest'?-10:ground==='grass'||ground==='snow'?0:10,
 stone:(ground)=>ground==='rock'?-12:ground==='ruins'?0:8,
 food:(ground)=>ground==='grass'||ground==='forest'||ground==='mud'?-7:5,
 water:(_ground,nearWater)=>nearWater?-9:0
};
function fragmentDistance(x,y,{left,top,right,bottom}){
 return Math.max(left-x,0,x-right)+Math.max(top-y,0,y-bottom);
}
export function placeFieldObjects(map,objects,fixed){
 const {width,height}=map,reachable=walkableArea(map),roads=roadDistances(map);
 const columns=Math.ceil(width/RENDER_TILES),fragments=renderChunks(width,height).map(rect=>({
  x:rect.x,y:rect.y,left:Math.max(2,rect.x),top:Math.max(2,rect.y),
  right:Math.min(width-3,rect.x+rect.width-1),bottom:Math.min(height-3,rect.y+rect.height-1),
  candidates:new Map()
 }));
 const fragmentAt=(x,y)=>fragments[Math.floor(y/RENDER_TILES)*columns+Math.floor(x/RENDER_TILES)];
 const offsetAt=(x,y)=>y%RENDER_TILES*RENDER_TILES+x%RENDER_TILES;
 const mask=(fragment,name)=>fragment[name]??=new Uint8Array(RENDER_TILES*RENDER_TILES);
 for(const {x,y} of fixed)mask(fragmentAt(x,y),'occupied')[offsetAt(x,y)]=1;
 const sorted=[...objects].sort((a,b)=>Number(isLargeResource(b))-Number(isLargeResource(a)));
 for(const o of sorted){
  const large=isLargeResource(o),resource=o.kind==='resource',wild=o.kind==='wild',natural=resource||wild;
  const material=o.material,bonus=MATERIAL_BONUS[material==='ore'?'stone':material==='fiber'?'food':material];
  const key=resource?material:wild?'wild':'other';
  const shortlist=fragments.map(fragment=>({fragment,distance:fragmentDistance(o.x,o.y,fragment)}))
   .sort((a,b)=>a.distance-b.distance);
  let best=null;
  for(const {fragment,distance} of shortlist){
   // The strongest terrain bonus is -12. Equal scores still need the
   // global row-major tie break so existing seeds retain their placements.
   if(best&&distance-(resource?12:0)>best.score)break;
   let candidates=fragment.candidates.get(key);
   if(!candidates){
    candidates=[];
    for(let y=fragment.top;y<=fragment.bottom;y++)for(let x=fragment.left;x<=fragment.right;x++){
     const i=y*width+x,road=Boolean(map.roadCells?.[i]),ground=map.grid[i];
     if(wild!==Boolean(map.habitatCells?.[i])||!reachable[i]||map.sceneryReserved?.[i]||arrivalClear(x,y)||
        resource&&(!resourcePlacementAllowed(map,material,x,y)||large&&road))continue;
     let bias=0;
     if(natural){
      const suitable=!road&&NATURAL_RESOURCE_GROUND.has(ground);
      bias=suitable?Math.max(0,roads[i]-4)*1.5:large?100:resource?30:12;
      if(map.townCells?.[i])bias+=resource?70:40;
     }
     if(bonus){
      const nearWater=material==='water'&&[i-1,i+1,i-width,i+width,i-width*2,i+width*2]
       .some(index=>ROAD_TEST.has(map.grid[index]));
      bias+=bonus(ground,nearWater);
     }
     candidates.push({x,y,i,bias,offset:offsetAt(x,y)});
    }
    fragment.candidates.set(key,candidates);
   }
   for(const {x,y,i,bias,offset} of candidates){
    if(fragment.occupied?.[offset])continue;
    const score=Math.abs(o.x-x)+Math.abs(o.y-y)+(fragment.crowded?.[offset]||0)*(large?15:8)+bias;
    if(!best||score<best.score||score===best.score&&i<best.i)best={x,y,i,score,fragment,offset};
   }
  }
  if(!best)continue;
  o.x=best.x;o.y=best.y;mask(best.fragment,'occupied')[best.offset]=1;
  if(large)for(let dy=-2;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const x=o.x+dx,y=o.y+dy;
   if(x>0&&y>0&&x<width-1&&y<height-1)mask(fragmentAt(x,y),'crowded')[offsetAt(x,y)]++;
  }
 }
}
// Blocking the anchor is safe when all four walkable neighbors can still
// connect around its 3×3 perimeter. Each individual edit preserves connectivity
// of the existing walkable component, including paths to all service points.
export function blockLargeResourceFootprints(map,objects){
 const width=map.width;
 for(const o of objects){
  if(!isLargeResource(o)||map.roadCells?.[o.y*width+o.x])continue;
  // A walkable cell beside the obstacle can be the only interaction anchor
  // even when blocking it would preserve the larger walking component.
  const survey=map.surveySite;
  if(survey&&Math.max(Math.abs(o.x-survey.x),Math.abs(o.y-survey.y))===3)continue;
  const neighbors=DIRECTIONS.map(([dx,dy])=>[o.x+dx,o.y+dy]).filter(([x,y])=>walkingCell(map,x,y));
  if(!neighbors.length)continue;
  const queue=[neighbors[0]],seen=new Set([neighbors[0][0]+':'+neighbors[0][1]]);
  for(let i=0;i<queue.length;i++){
   const [x,y]=queue[i];
   for(const [dx,dy] of DIRECTIONS){
    const nx=x+dx,ny=y+dy,key=nx+':'+ny;
    if(Math.abs(nx-o.x)>1||Math.abs(ny-o.y)>1||nx===o.x&&ny===o.y||seen.has(key)||!walkingCell(map,nx,ny))continue;
    seen.add(key);queue.push([nx,ny]);
   }
  }
  if(neighbors.every(([x,y])=>seen.has(x+':'+y)))map.blocked[o.y*width+o.x]=1;
 }
}
