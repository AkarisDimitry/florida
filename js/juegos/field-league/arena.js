import {fieldInfoV6} from './elemental-rules-v6.js';
import {random,clamp} from './rules.js';
import {enforceTerrainNeighbors,featureAllowed} from './generation-rules.js';
import {compileLayout} from './tile-layout.js';
export const WIDTH=48,HEIGHT=32;
export const TERRAIN={grass:{color:'#66844e',name:'Grass'},sand:{color:'#c5ab65',name:'Sand'},water:{color:'#468fba',name:'Water'},deep:{color:'#286695',name:'Deep water'},rock:{color:'#6c7272',name:'Rock'},forest:{color:'#3e694b',name:'Forest'},lava:{color:'#b44e35',name:'Hot rock'},ice:{color:'#91c8ce',name:'Ice'},snow:{color:'#cedfe1',name:'Snow'},mud:{color:'#8b765b',name:'Mud'},path:{color:'#b69b72',name:'Path'},wall:{color:'#4d5658',name:'Wall'},woodfloor:{color:'#a98a61',name:'Wood floor'},tilefloor:{color:'#b9c7bd',name:'Tile floor'},carpet:{color:'#82989a',name:'Carpet'},bridge:{color:'#b69467',name:'Bridge'}};
export const ARENAS=[{id:'meadow',name:'Windward meadow',theme:'grass',secondary:'forest',water:'water',weather:'clear'},{id:'coast',name:'Tidal strand',theme:'sand',secondary:'water',water:'deep',weather:'rain'},{id:'crag',name:'Broken ridge',theme:'rock',secondary:'sand',water:'water',weather:'sandstorm'},{id:'marsh',name:'Deepwood marsh',theme:'mud',secondary:'forest',water:'water',weather:'rain'},{id:'volcano',name:'Cinder basin',theme:'rock',secondary:'lava',water:'water',weather:'sun'},{id:'frost',name:'Crystal tarn',theme:'ice',secondary:'rock',water:'deep',weather:'snow'},{id:'ruins',name:'Ancient circuit',theme:'path',secondary:'rock',water:'water',weather:'clear'},{id:'hybrid',name:'Crossroads',theme:'grass',secondary:'sand',water:'water',weather:'clear'}];
const hash=(a,b,s)=>{let n=(Math.imul(a+1,374761393)+Math.imul(b+1,668265263)+s)|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;};
function noise(x,y,scale,seed){
 const a=x/scale,b=y/scale,ix=Math.floor(a),iy=Math.floor(b),fx=a-ix,fy=b-iy;
 const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
 return (hash(ix,iy,seed)*(1-u)+hash(ix+1,iy,seed)*u)*(1-v)+(hash(ix,iy+1,seed)*(1-u)+hash(ix+1,iy+1,seed)*u)*v;
}
// Compact arenas reserve three connected dry lanes and paired pockets of cover.
function designCombatTerrain(map,theme){
 const {width:w,height:h,grid}=map,mid=Math.floor(h/2),left=Math.round(w*.28),right=w-left,lane=Math.floor(h/4);
 const reserve=new Set();
 const pave=(x,y)=>{if(x>0&&y>0&&x<w-1&&y<h-1){grid[y*w+x]='path';reserve.add(y*w+x);}};
 for(const y of [mid-lane,mid,mid+lane])for(let x=left-2;x<=right+2;x++){const dy=Math.round(Math.sin((x-left)*.32+y+map.seed%5)*.8);pave(x,y+dy);pave(x,y+dy+1);}
 for(const x of [left-2,right+2])for(let y=mid-lane-1;y<=mid+lane+2;y++){pave(x,y);pave(x+1,y);}
 const pockets=[{x:left+2,y:mid-2},{x:right-2,y:mid+3},{x:left+4,y:mid+3},{x:right-4,y:mid-2}];
 const vegetation=['meadow','marsh','hybrid','ruins'].includes(map.id);
 map.bushes=[];
 for(const point of pockets){
  for(let dy=-1;dy<=0;dy++)for(let dx=-1;dx<=1;dx++){
   const x=point.x+dx,y=point.y+dy,i=y*w+x;
   if(reserve.has(i))continue;
   if(vegetation){grid[i]='forest';map.bushes.push({x:x+.5,y:y+.5,radius:.68});}
   else if(['water','deep','lava','wall'].includes(grid[i]))grid[i]=theme.theme;
  }
 }
 map.features=map.features.filter(f=>!reserve.has(Math.floor(f.y)*w+Math.floor(f.x))&&!pockets.some(o=>Math.hypot(o.x+.5-f.x,o.y+.5-f.y)<2));
 for(const bush of map.bushes)map.features.push({...bush,kind:'tallgrass',asset:'round-shrub',variant:0,scale:1.1,tacticalBush:true});
 for(const {x,y} of pockets){const px=x+.5,py=y+.5;if(!map.objectives.some(o=>Math.hypot(o.x-px,o.y-py)<2.2))map.features.push({x:px,y:py,kind:vegetation?'tree':'stone',variant:Math.floor(hash(x,y,map.seed)*8),battleCover:true});}
}
export function makeArena(id='meadow',seed=1,{layout=true,ambientPlants=true,width=WIDTH,height=HEIGHT,tactical=width===28&&height===20}={}){const theme=ARENAS.find(a=>a.id===id)||ARENAS[0],rng=random(seed),grid=[];const river=height*.5+(rng.next()-.5)*6;const features=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const n=noise(x,y,5,seed)*.75+noise(x,y,2.5,seed+51)*.25,fine=hash(x,y,seed);const crossing= Math.abs(y-river-3*Math.sin(x*.16))< (id==='coast'||id==='marsh'?3.7:1.9);const central=x>4&&x<width-5;let tile=theme.theme;
  if(n>.57)tile=theme.secondary;if(crossing&&central)tile=theme.water;if((id==='coast'||id==='marsh')&&y>height*.74)tile=theme.water;
  if(fine<.028&&!crossing&&central&&y>2&&y<height-3&&Math.abs(x-width/2)>3)tile='wall';if(x===0||y===0||x===width-1||y===height-1)tile='wall';
  if(crossing&&(width===28?[6,7,20,21]:[11,12,35,36]).includes(x))tile='path';if((x<7||x>width-8)&&Math.abs(y-height/2)<4)tile='path';if(x===Math.floor(width/2)&&tile==='wall')tile='path';grid.push(tile);
  if(fine>(tile==='forest'?.65:tile==='grass'?.86:.93)&&tile!=='wall'&&tile!==theme.water&&(ambientPlants||tile==='forest'||tile==='rock'))features.push({x:x+.5,y:y+.5,kind:tile==='forest'?'tree':tile==='rock'?'stone':tile==='sand'?'tuft':'flowers',variant:Math.floor(fine*1000)%8});
 }
 const objectives=[{id:0,x:width*.28,y:height*.25,kind:'shield',ready:0},{id:1,x:width*.72,y:height*.75,kind:'energy',ready:0},{id:2,x:width*.5,y:height*.5,kind:'boost',ready:0}];for(const o of objectives)grid[Math.floor(o.y)*width+Math.floor(o.x)]='path';const map={id:theme.id,name:theme.name,seed,width,height,weather:theme.weather,grid,features,objectives};if(tactical)designCombatTerrain(map,theme);enforceTerrainNeighbors(map);map.features=map.features.filter(f=>featureAllowed(map,f));if(layout)map.layout=compileLayout(map);return map;}
export function cellAt(arena,x,y){const index=clamp(Math.floor(y),0,arena.height-1)*arena.width+clamp(Math.floor(x),0,arena.width-1);const temporary=arena.dynamic?.[index];return temporary&&temporary.until>arena.time?temporary.kind:arena.grid[index]||'wall';}
// A discharge follows water connections, stopping at dry banks and walls.
// Bound the propagation independently of the total lake size.
export function conductiveCells(arena,x,y,radius){
 const wet=(cx,cy)=>['water','deep'].includes(cellAt(arena,cx+.5,cy+.5));
 const cx=Math.floor(x),cy=Math.floor(y);
 if(cx<1||cy<1||cx>=arena.width-1||cy>=arena.height-1||!wet(cx,cy))return null;
 const start=cy*arena.width+cx,queue=[[start,0]],seen=new Set([start]),limit=Math.ceil(radius*3);
 for(let i=0;i<queue.length;i++){
  const [index,depth]=queue[i];if(depth>=limit)continue;
  const tx=index%arena.width,ty=Math.floor(index/arena.width);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nx=tx+dx,ny=ty+dy,next=ny*arena.width+nx;
   if(seen.size>=80||nx<1||ny<1||nx>=arena.width-1||ny>=arena.height-1||seen.has(next)||!wet(nx,ny))continue;
   seen.add(next);queue.push([next,depth+1]);
  }
 }
 return [...seen];
}
export function fieldCells(arena,x,y,radius){
 const cells=[];
 for(let ty=Math.max(1,Math.floor(y-radius));ty<=Math.min(arena.height-2,Math.floor(y+radius));ty++){
  for(let tx=Math.max(1,Math.floor(x-radius));tx<=Math.min(arena.width-2,Math.floor(x+radius));tx++){
   const index=ty*arena.width+tx;
   if(arena.grid[index]!=='wall'&&Math.hypot(tx+.5-x,ty+.5-y)<=radius)cells.push(index);
  }
 }
 return cells;
}
export function fieldContains(field,arena,x,y){
 return field.life>0&&(field.cells?(field.cellSetSource===field.cells?field.cellSet.has(Math.floor(y)*arena.width+Math.floor(x)):field.cells.includes(Math.floor(y)*arena.width+Math.floor(x))):Math.hypot(x-field.x,y-field.y)<=field.radius);
}
export function fieldRisk(field,actor){
 if(actor.mode==='fly'||actor.mode==='dig')return 0;
 const type=actor.species.types,has=(...ids)=>ids.some(id=>type.includes(id));
 if(field.pending)return field.owner===actor.side?0:8;
 if(field.revision===6){
  const info=fieldInfoV6(field.kind);
  if(info){
   if(info.type===10&&has(10)||info.type===13&&has(5,13)||info.type===4&&has(4,9)||info.type===15&&has(15)||info.type===8&&has(8)||info.type===17&&has(8,17)||info.type===7&&has(7))return 0;
   if(field.owner===actor.side&&['sticky-web','swarm','root-patch','bulba-seeds','wind','distortion','haunt','shadow-mist','anchor-snare','stealth-rock','spikes','toxic-spikes','mending-circle'].includes(field.kind))return 0;
   if(['stealth-rock','spikes','toxic-spikes','anchor-snare'].includes(field.kind))return 4;
   const energy=Math.max(.4,Math.min(2,field.energy??1));
   return Math.min(8,Math.round(((info.damage||0)*190+(info.slow||0)*3+(info.obscure||0)*2+(info.exposure ? .45 : 0))*energy*2)/2);
  }
 }
 if(field.kind==='shock')return has(5,13)?0:7;
 if(['flame','wildfire','molten','heat-metal'].includes(field.kind))return has(10)?0:6;
 if(['toxic-smoke','toxic-growth','toxic-water'].includes(field.kind))return has(4,9)?0:4;
 if(['stealth-rock','spikes','toxic-spikes','sticky-web'].includes(field.kind))return field.owner===actor.side?0:4;
 if(['frozen','hail-field'].includes(field.kind))return has(15)?0:2;
 if(field.kind==='mud')return has(5)?0:2;
 if(field.kind==='rubble')return has(5,6)?0:2;
 if(['steam','mist','dust','shadow-mist','water-mist','distortion','pollen'].includes(field.kind))return 2;
 if(['metal-shards','fracture','corrosion'].includes(field.kind))return 3;
 return 0;
}
export function passable(arena,x,y,mode='walk'){
 if(x<1||y<1||x>arena.width-1||y>arena.height-1)return false;
 if(mode!=='fly'&&mode!=='dig'&&arena.trainingBarriers?.some(f=>f.life>0&&Math.hypot(x-f.x,y-f.y)<f.radius))return false;
 const ix=Math.floor(x),iy=Math.floor(y),index=iy*arena.width+ix;
 const blocked=arena.layout?.collisionAt?.(ix,iy)??arena.layout?.collision?.[index]??arena.blocked?.[index];
 return (cellAt(arena,x,y)!=='wall'&&!blocked)||(!arena.interior&&(mode==='fly'||mode==='dig'));
}
export function landingSpot(map,x,y){
 if(passable(map,x,y,'walk'))return {x,y};
 const cx=Math.floor(x),cy=Math.floor(y);
 for(let radius=1;radius<=Math.max(map.width,map.height);radius++){
  const candidates=[];
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
   if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
   const nx=cx+dx+.5,ny=cy+dy+.5;if(passable(map,nx,ny,'walk'))candidates.push({x:nx,y:ny});
  }
  if(candidates.length)return candidates.sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
 }
 return {x,y};
}
export function nextTravelMode(cap,terrain,current='walk'){
 const modes=['walk'];if(cap.swim&&['water','deep'].includes(terrain))modes.push('swim');if(cap.fly)modes.push('fly');if(cap.dig)modes.push('dig');
 return modes[(Math.max(0,modes.indexOf(current))+1)%modes.length];
}
export function terrainModifier(actor,arena){const terrain=cellAt(arena,actor.x,actor.y),types=actor.species.types,has=t=>types.includes(t);let speed=1,attack=1,defense=1,damage=0,regen=1;
 if(actor.mode==='fly')return {terrain,speed:1.16,attack:1,defense:1,damage:0,regen:.72};
 if(actor.mode==='dig')return {terrain,speed:.83,attack:1,defense:1.2,damage:terrain==='water'||terrain==='deep'? .014:0,regen:.64};
 if(terrain==='water'||terrain==='deep'){if(actor.cap.swim){if(has(11)){speed=1.22;attack=1.14;defense=1.09;}else{speed=actor.mode==='swim'?.98:.82;attack=has(5)||has(6)||has(10)?.82:.95;defense=has(5)||has(6)||has(10)?.82:.96;damage=has(5)||has(6)||has(10)?.008:0;}}else{speed=terrain==='deep'?.48:.68;attack=.78;defense=.77;damage=has(5)||has(6)||has(10)? .018:.004;}}
 if(terrain==='lava'){if(has(10)){attack=1.15;regen=1.15;}else{speed=.78;damage=.022;defense=.9;}}
 if(terrain==='sand'){speed=has(5)||has(6)?1.13:.88;defense=has(5)||has(6)?1.12:1;}
 if(terrain==='snow'){speed=has(15)?1.08:.86;}
 if(terrain==='ice'){speed=has(15)?1.23:.75;attack=has(15)?1.15:1;}
 if(terrain==='forest'){speed=has(12)||has(7)?1.13:.84;defense=has(12)||has(7)?1.12:1;}
 if(terrain==='mud'){speed=has(5)||has(4)?1.10:.72;defense=has(5)?1.12:1;}
 return {terrain,speed,attack,defense,damage,regen};}
const REACTIONS={
 'electric+water':'shock','electric+ice':'shock','electric+steel':'shock','electric+ground':'grounded',
 'fire+water':'steam','fire+ice':'steam','fire+grass':'wildfire','fire+poison':'toxic-smoke',
 'fire+flying':'wildfire','fire+rock':'molten','fire+steel':'heat-metal',
 'ground+water':'mud','rock+water':'mud','ground+ice':'frozen',
 'grass+water':'growth','grass+poison':'toxic-growth','poison+water':'toxic-water',
 'flying+poison':'toxic-smoke','flying+water':'mist','flying+ground':'dust',
 'flying+ice':'hail-field','ice+water':'frozen','ice+steel':'brittle',
 'fighting+rock':'rubble','fighting+ground':'rubble','dark+fairy':'dispel'
};
export function tileInteraction(a,b,combine=false){
 if(a===b)return combine?{electric:'shock',fire:'wildfire',water:'flood',ice:'frozen',grass:'growth',poison:'toxic-smoke',ground:'dust'}[a]||null:null;
 return REACTIONS[[a,b].sort().join('+')]||null;
}
