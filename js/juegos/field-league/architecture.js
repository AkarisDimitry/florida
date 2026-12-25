// Original volumes assembled from the project's licensed pixel-art textures.
import {prefabImage,prefabColor,terrainTile,terrainPixelData,PALETTES} from './tiles.js';
import {face,texturedFace,spriteShadow,volumeShadow,castGroundShadow} from './scene3d.js';
import {drawMesh,meshShadow,clearMeshTextures,mesh,rockVolume} from './low-poly.js';
import {buildingProfile,regionalBuildingMesh,furnitureProfile,furnitureMesh,outdoorFurnitureMesh,passageMesh,millMesh,millRotor,sorterMesh} from './model-library.js';
import {SURVEY_MODES} from './world-layout.js';
import {groundSurface} from './tile-layout.js';

const roofNames={clinic:'roofclinic',shop:'roofshop',captain:'roofcaptain',tower:'rooftower',lab:'rooflab',camp:'roofcamp',shelter:'roofcamp',collector:'roofwood',workbench:'roofwood'};
const styles={
 clinic:{w:58,d:38,h:22,r:14,wall:'#d6b889',roof:'#b85e48'},
 shop:{w:46,d:32,h:30,r:7,wall:'#c7ad84',roof:'#4f797c'},
 captain:{w:58,d:40,h:24,r:15,wall:'#cbb083',roof:'#a76840'},
 tower:{w:40,d:36,h:43,r:9,wall:'#977650',roof:'#b88b55'},
 lab:{w:58,d:41,h:28,r:9,wall:'#aeb6a0',roof:'#526c60'},
 camp:{w:44,d:31,h:8,r:23,wall:'#c99958',roof:'#d9aa62'},
 shelter:{w:44,d:31,h:8,r:22,wall:'#957744',roof:'#bd985e'},
 collector:{w:28,d:25,h:12,r:4,wall:'#c5a36c',roof:'#ac814c'},
 workbench:{w:30,d:18,h:10,r:2,wall:'#976943',roof:'#c9985c'},
};
const textures=new Map(),models=new Map();
function repeatTexture(name,width,height){
 const key=name+':'+width+':'+height;let result=textures.get(key);if(result)return result;
 const tile=prefabImage(name);if(!tile)return null;
 result=document.createElement('canvas');result.width=width;result.height=height;
 const ctx=result.getContext('2d');ctx.imageSmoothingEnabled=false;
 for(let y=0;y<height;y+=tile.height)for(let x=0;x<width;x+=tile.width)ctx.drawImage(tile,x,y);
 textures.set(key,result);return result;
}
export function clearArchitecture(){textures.clear();models.clear();cliffTextures.clear();clearMeshTextures();}
export function architectureKind(object){
 if(object.kind==='structure')return object.structure;
 const sorter=['seed-sorter','assay-sifter'].find(kind=>object.base===kind||object.asset?.includes(kind));
 if(sorter)return sorter;
 if(object.base==='windmill'||object.base==='watermill')return object.base;
 if(/infrastructure-(windmill|watermill)-/.test(object.asset||''))return object.asset.split('-')[1];
 if(object.kind!=='environment-building'&&(object.asset==='gate'||/^(?:exterior-ruin-gate|infrastructure-(?:wood|stone)-gate)-/.test(object.asset||'')))return 'gate';
 return object.kind;
}
function landmark(kind,direction){
 if(!['gate','windmill','watermill'].includes(kind))return null;
 const key=kind+':'+(kind==='gate'?direction:0);
 if(!models.has(key))models.set(key,kind==='gate'?passageMesh(direction):millMesh(kind));
 return models.get(key);
}
function rotor(kind,time,active){
 const frame=active===false?0:Math.floor(time*(kind==='windmill'?14:12))%32;
 const key=kind+':rotor:'+frame;
 if(!models.has(key))models.set(key,millRotor(kind,frame*Math.PI*2/32));
 return models.get(key);
}
const isSorter=kind=>kind==='seed-sorter'||kind==='assay-sifter';
function sorterModel(kind,time,active){
 const frame=active===false?0:Math.floor(time*12)%16,key=kind+':'+frame;
 if(!models.has(key))models.set(key,sorterMesh(kind,frame*Math.PI/8));
 return models.get(key);
}
export function isArchitecture(kind){return isSorter(kind)||Boolean(styles[kind])||['environment-building','gate','windmill','watermill'].includes(kind);}
function buildingStyle(kind,asset){
 if(kind!=='environment-building')return styles[kind];
 const profile=buildingProfile(kind,asset),ice=asset?.includes('igloo')||asset?.includes('ice-lodge'),
  desert=/adobe|sand/.test(asset||''),ruin=/ruin|moss/.test(asset||'');
 const shapes={tower:[38,30,37,10],round:[42,30,20,14],dome:[46,30,18,12],tent:[46,30,9,24],fort:[48,32,27,5],shrine:[46,32,24,14],inn:[48,32,27,13],warehouse:[48,32,24,11],adobe:[46,30,24,6],shop:[46,30,24,8],cottage:[46,30,23,15]};
 const [w,d,h,r]=shapes[profile]||shapes.cottage;
 return {w,d,h,r,wall:ice?'#b7d6df':desert?'#d3b184':ruin?'#a7a58a':'#d0b58e',roof:ice?'#9bbdc9':desert?'#b37b51':ruin?'#788065':'#ac684b'};
}
function dimensions(kind,asset){
 const s=buildingStyle(kind,asset);if(!s)return null;
 return {...s,w:Math.min(s.w,kind==='lab'?80:48),d:Math.min(s.d,['camp','shelter','collector','workbench'].includes(kind)?16:32)};
}
function meshPalette(style,asset,profile){
 const base={wall:style.wall||'#b6a187',roof:style.roof||'#ae7953',trim:'#e0c6a0',foundation:'#9f907a',stone:'#a39d8c',wood:'#986540',dark:'#383d38',glass:'#6599aa',glassLight:'#acdae0',metal:'#81908a',gold:'#d6b367',cloth:'#aa7751',red:'#b7443e',sign:'#728b7a',linen:'#e7e0c7',book1:'#9d543c',book2:'#548879',book3:'#b9a058',book4:'#6b7c9c'};
 if(profile==='bed')base.cloth=asset?.includes('blue')?'#72b3ce':asset?.includes('red')?'#b75f50':asset?.includes('stone')?'#8e9b98':'#91aa55';
 if(profile==='dome'){base.trim='#dce7e5';base.foundation='#a0bec5';base.dark='#536675';}
 if(profile==='tent')base.cloth='#bc935f';
 for(const role of ['wall','roof','trim','stone','wood','cloth','sign','metal','foundation'])base[role]=prefabColor(base[role],asset);
 return base;
}
function getBuilding(kind,asset,room){
 const style=dimensions(kind,asset);if(!style)return null;
 const profile=buildingProfile(kind,asset),key=['building',kind,profile,style.w,style.d,style.h,style.r,room].join(':');
 let model=models.get(key);if(!model){model=regionalBuildingMesh(profile,style,kind,room);models.set(key,model);}
 return {model,style,profile};
}
export function architectureShadow(ctx,camera,x,y,kind,asset,light,contact,object={},time=0){
 if(isSorter(kind)){meshShadow(ctx,camera,sorterModel(kind,time,object.active),x,y,light,contact);return;}
 const model=landmark(kind,object.direction??2);
 if(model){
  meshShadow(ctx,camera,model,x,y,light,contact);
  if(kind!=='gate')meshShadow(ctx,camera,rotor(kind,time,object.active),x,y,light,contact);
  return;
 }
 const entry=getBuilding(kind,asset,object.room);if(entry)meshShadow(ctx,camera,entry.model,x+8,y,light,contact);
}
const passageStone={
 meadow:['#958775','#39413a'],marsh:['#768572','#37443e'],coast:['#af9875','#575041'],
 crag:['#938a84','#4f4850'],volcano:['#817476','#4e4145'],frost:['#8c9da2','#495965'],ruins:['#92907a','#424839']
};
export function drawArchitecture(ctx,camera,x,y,kind,asset=kind,object={},time=0){
 if(isSorter(kind)){
  const palette=meshPalette({wall:kind==='seed-sorter'?'#b28c5c':'#858a88',roof:'#775d45'},asset,kind);
  drawMesh(ctx,camera,sorterModel(kind,time,object.active),x,y,palette);return true;
 }
 const geometry=landmark(kind,object.direction??2);
 if(geometry){
  const palette=meshPalette({wall:'#c5ae8a',roof:'#895b45'},asset,kind);
  if(kind==='gate'){
   const [stone,inside]=passageStone[object.passageTheme]||passageStone.meadow;
   palette.stone=stone;palette.foundation=inside;palette.dark='#101419';
   palette.trim=stone;palette.sign='#6d785f';
  }else{
   palette.dark='#343330';
   palette.linen='#ccbea0';
   palette.stone=prefabColor('#a59d87',asset);
   palette.roof=prefabColor('#655b4c',asset);
   palette.wood=prefabColor('#73583f',asset);
   palette.foundation=prefabColor('#7d786b',asset);
  }
  drawMesh(ctx,camera,geometry,x,y,palette);
  if(kind!=='gate')drawMesh(ctx,camera,rotor(kind,time,object.active),x,y,palette);
  return true;
 }
 const entry=getBuilding(kind,asset,object.room),image=prefabImage(asset);if(!entry||!image)return false;
 const {model,style,profile}=entry,palette=meshPalette(style,asset,profile);
 const textures={};
 const roofTile=roofNames[kind]||({cottage:'roofwood',inn:'roofcaptain',warehouse:'roofshop'}[profile]);
 if(roofTile){
  const tile=repeatTexture(roofTile,Math.ceil(style.w),Math.ceil(style.d/2+style.r));
  if(tile)textures.roof={image:tile,tint:'#24392b16'};
 }
 drawMesh(ctx,camera,model,x+8,y,palette,textures);
 return true;
}

const rockProfiles={
 boulder:[18,14,17],sandstone:[21,16,13],basalt:[17,14,21],
 'large-boulder':[29,23,26],'sand-boulder':[31,23,19],
 'stone-stack':[17,14,16],'ice-rock':[18,15,22],
 'ore-stone':[12,10,11],rubble:[12,10,7],'stone-pile':[13,12,9],pebbles:[9,7,4]
};
export function rockProfile(asset){
 if(!asset)return null;
 if(rockProfiles[asset])return asset;
 const match=asset.match(/^scenery-(large-boulder|sand-boulder|stone-stack|ice-rock|ore-stone|rubble|stone-pile)-/);
 return match?.[1]||null;
}
function getRock(asset,object){
 const profile=rockProfile(asset);if(!profile)return null;
 const variant=((object.variant??Math.abs(Math.floor((object.x||0)*17+(object.y||0)*31)))%8+8)%8;
 const scale=Math.max(.25,Math.round((object.scale||object.visualScale||1)*4)/4);
 const key=['rock',profile,variant,scale].join(':');let model=models.get(key);
 if(!model){
  const [w,d,h]=rockProfiles[profile].map(value=>value*scale);
  model=mesh();rockVolume(model,0,0,w,d,h,variant);
  if(profile==='stone-stack'||profile==='rubble'||profile==='pebbles'||profile==='stone-pile'){
   rockVolume(model,w*.32,1,w*.49,d*.63,h*.52,(variant+3)%8);
   rockVolume(model,-w*.31,0,w*.45,d*.49,h*.42,(variant+5)%8);
  }
  models.set(key,model);
 }
 const color=profile==='ice-rock'?'#a4c4ce':profile==='sandstone'||profile==='sand-boulder'?'#b69b79':profile==='basalt'?'#666574':'#84928a';
 return {model,palette:{naturalRock:prefabColor(color,asset)}};
}
export function drawRock(ctx,camera,x,y,asset,object={}){
 const entry=getRock(asset,object);if(!entry)return false;
 drawMesh(ctx,camera,entry.model,x,y,entry.palette);return true;
}
export function rockShadow(ctx,camera,x,y,asset,object,light,contact){
 const entry=getRock(asset,object);if(!entry)return false;
 meshShadow(ctx,camera,entry.model,x,y,light,contact);return true;
}

export function wallGround(map,x,y){
 const n=map.grid[y*map.width+x];
 if(n!=='wall')return n;
 if(map.passageTheme)return map.passageWallTop?.[y*map.width+x]||'rock';
 for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
  const nx=x+dx,ny=y+dy;
  if(nx<0||ny<0||nx>=map.width||ny>=map.height)continue;
  const candidate=map.grid[ny*map.width+nx];
  if(candidate!=='wall'&&candidate!=='bridge')return candidate;
 }
 const theme=map.passageTheme||map.id;
 return theme==='frost'?'snow':theme==='volcano'||theme==='crag'?'rock':theme==='coast'?'sand':'grass';
}
export function isLoneWall(map,x,y){
 return x>0&&y>0&&x<map.width-1&&y<map.height-1&&[[0,1],[0,-1],[1,0],[-1,0]].every(([dx,dy])=>map.grid[(y+dy)*map.width+x+dx]!=='wall');
}
// Shared vertex heights: the outermost vertices return to the surrounding
// ground, the next row forms a sloping shoulder, and the core is elevated.
// Sampling the four adjacent cells means neighbouring faces meet exactly.
function cliffMass(map,gx,gy){
 let mass=0;
 for(const [dx,dy] of [[-1,-1],[0,-1],[-1,0],[0,0]]){
  const x=gx+dx,y=gy+dy;
  if(x<0||y<0||x>=map.width||y>=map.height){
   const edgeX=Math.max(0,Math.min(map.width-1,x)),edgeY=Math.max(0,Math.min(map.height-1,y));
   if(map.grid[edgeY*map.width+edgeX]==='wall'&&!map.gateVoids?.[edgeY*map.width+edgeX])mass++;
   continue;
  }
  const index=y*map.width+x;
  if(map.grid[index]==='wall'&&!map.gateVoids?.[index])mass++;
 }
 return mass;
}
export function cliffTopVertices(map,x,y,tile){
 return [[x,y],[x+1,y],[x+1,y+1],[x,y+1]].map(([gx,gy])=>{
  const broad=Math.sin(gx*.29+gy*.34+(map.seed%97)*.37);
  const summit=map.passageTheme?tile*(1.8+broad*.43):tile*(1.35+broad*.24);
  // At three occupied quadrants the shoulder rises; at the perimeter it
  // is level with the neighbouring ground instead of a vertical drop.
  const mass=cliffMass(map,gx,gy),height=mass===4?summit:mass===3?summit*.42:0;
  return [gx*tile,gy*tile,height];
 });
}
const cliffTextures=new Map();
function cliffTexture(cap,rock,foot,vertices,tile,variant){
 const corners=vertices.map(v=>Math.round(v[2]/tile*4));
 const length=(a,b)=>Math.hypot(...a.map((value,i)=>value-b[i]));
 const dimension=(a,b)=>Math.max(8,Math.min(48,Math.round(Math.max(a,b)/8)*8));
 const width=dimension(length(vertices[0],vertices[1]),length(vertices[3],vertices[2]));
 const height=dimension(length(vertices[0],vertices[3]),length(vertices[1],vertices[2]));
 const key=[cap,rock,foot,variant,width,height,...corners].join(':');
 if(cliffTextures.has(key))return cliffTextures.get(key);
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d');
 const stone=terrainPixelData(rock,variant),soil=terrainPixelData(cap,variant),base=terrainPixelData(foot,variant);
 const result=ctx.createImageData(width,height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=x/(width-1),v=y/(height-1);
  const elevation=((corners[0]*(1-u)+corners[1]*u)*(1-v)+(corners[3]*(1-u)+corners[2]*u)*v)/4;
  // Feather the cap into the mineral shoulder in native pixel bands.
  const grain=((Math.imul(x+variant+1,374761393)^Math.imul(y+1,668265263))>>>0)%17;
  const jitter=(grain-8)*.012;
  const weight=Math.max(0,Math.min(1,(elevation-.55+jitter)/.55));
  const footWeight=Math.max(0,Math.min(1,(.24-elevation+jitter)/.24));
  const index=(y*width+x)*4,source=((y%16)*16+x%16)*4;
  for(let channel=0;channel<3;channel++)result.data[index+channel]=Math.round((stone[source+channel]*(1-weight)+soil[source+channel]*weight)*(1-footWeight)+base[source+channel]*footWeight);
  result.data[index+3]=Math.round(255*Math.max(0,Math.min(1,elevation/.32)));
 }
 ctx.putImageData(result,0,0);cliffTextures.set(key,canvas);
 if(cliffTextures.size>384)cliffTextures.delete(cliffTextures.keys().next().value);
 return canvas;
}
function smallCliffRock(map,x,y,tile,top){
 if(!isLoneWall(map,x,y)&&Math.max(...top.map(v=>v[2]))>=tile*.22)return null;
 const theme=map.passageTheme||map.id;
 const asset=theme==='volcano'?'basalt':theme==='coast'?'sandstone':theme==='frost'?'scenery-ice-rock-original':'boulder';
 const variant=((Math.imul(x+1,17)^Math.imul(y+1,31)^map.seed)>>>0)%8;
 return {asset,x:x*tile+tile*.5,y:y*tile+tile*.82,object:{x,y,variant,scale:.55+(variant%3)*.10}};
}
// Clip the shadow's contact polygon to the raised portion of the slope.
// The zero-height edge is the surrounding floor and casts no square shadow.
export function cliffShadowContour(top,minimum){
 const contour=[];
 for(let i=0;i<top.length;i++){
  const a=top[i],b=top[(i+1)%top.length],inside=a[2]>=minimum,next=b[2]>=minimum;
  if(inside)contour.push(a);
  if(inside!==next){const t=(minimum-a[2])/(b[2]-a[2]);contour.push(a.map((v,j)=>v+(b[j]-v)*t));}
 }
 return contour;
}
export function drawCliff(ctx,camera,map,x,y,tile){
 const X=x*tile,Y=y*tile,R=X+tile,F=Y+tile;
 const topVertices=cliffTopVertices(map,x,y,tile),small=smallCliffRock(map,x,y,tile,topVertices);
 if(small){drawRock(ctx,camera,small.x,small.y,small.asset,small.object);return;}
 const passageTop=map.passageTheme?wallGround(map,x,y):null;
 const topKind=passageTop||(map.site?'rock':map.id==='frost'?'snow':map.id==='crag'||map.id==='volcano'?'rock':map.id==='coast'?'weathered-ridge':'woodland-humus');
 const snowyPassage=Boolean(map.passageTheme&&topKind==='snow');
 const rockKind=map.passageTheme==='volcano'||map.id==='volcano'?'volcanic-basalt':map.passageTheme==='coast'||map.id==='coast'?'weathered-ridge':map.passageTheme==='frost'||map.id==='frost'?'slate':'rock';
 const side=terrainTile(rockKind,0);
 // A shared height at each grid vertex keeps neighboring faces joined.
 const [nw,ne,se,sw]=topVertices;
 const substrate=map.passageGround?.[y*map.width+x];
 const frontShade=map.passageTheme?(snowyPassage?'#607d9188':topKind==='volcanic-basalt'?'#403847a0':substrate==='sand'?'#ad8e5866':substrate==='mud'?'#4b57467a':topKind==='woodland-humus'?'#485f4b65':'#49514675'):null;
 const neighbor=(dx,dy)=>{const nx=x+dx,ny=y+dy;return nx>=0&&ny>=0&&nx<map.width&&ny<map.height&&map.grid[ny*map.width+nx]==='wall';};
 if(!neighbor(0,1)&&(sw[2]>0||se[2]>0))texturedFace(ctx,camera,[sw,se,[R,F,0],[X,F,0]],side,undefined,frontShade);
 if(camera.x<X&&!neighbor(-1,0)&&(nw[2]>0||sw[2]>0))texturedFace(ctx,camera,[nw,sw,[X,F,0],[X,Y,0]],side,undefined,frontShade||'#233e3c36');
 if(camera.x>R&&!neighbor(1,0)&&(ne[2]>0||se[2]>0))texturedFace(ctx,camera,[ne,se,[R,F,0],[R,Y,0]],side,undefined,frontShade||'#233e3c36');
 const foot=groundSurface(map,x,y);
 const variant=((Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^map.seed)>>>0)%12;
 const tint=map.site?'#192c35a0':null;
 // Fill underneath the textured triangles so microscopic raster seams cannot
 // reveal the unrelated flat terrain beneath them.
 if(Math.min(nw[2],ne[2],se[2],sw[2])>tile*.36)face(ctx,camera,[nw,ne,se,sw],PALETTES[rockKind]?.[0]||'#7e817b');
 const top=cliffTexture(snowyPassage?'snowcrust':topKind,rockKind,foot,[nw,ne,se,sw],tile,variant);
 texturedFace(ctx,camera,[nw,ne,se,sw],top,undefined,tint);
 // Exposed cliff bases have irregular stone shoulders instead of repeating
 // a single vertical tile over the entire mass. The shoulder stays inside
 // the cliff's blocked footprint and shares the regional stone material.
 if(map.passageTheme&&!neighbor(0,1)&&(x*17+y*11+map.seed)%4===0){
  const stone=map.passageTheme==='volcano'?'basalt':map.passageTheme==='coast'?'sandstone':map.passageTheme==='frost'?'scenery-ice-rock-original':'boulder';
  drawRock(ctx,camera,X+tile*.5,F-1,stone,{x,y,scale:.7});
 }

}
// A plant on a cliff is a separate depth-sorted object. Its foot uses the
// same triangle interpolation as the terrain mesh, avoiding floating roots.
export function cliffPlantEntry(map,x,y,tile){
 const plant=map.passageCliffPlants?.[y*map.width+x];if(!plant)return null;
 const [nw,ne,se,sw]=cliffTopVertices(map,x,y,tile);
 if(Math.min(nw[2],ne[2],se[2],sw[2])<=tile*.65)return null;
 const u=.52,v=.65,z=nw[2]*(1-v)+se[2]*u+sw[2]*(v-u);
 return {...plant,kind:'environment',layer:'raised-plant',x:x+u,y:y+v,z};
}
export const DECK_HEIGHT=4;
export function drawBridge(ctx,camera,map,x,y,tile){
 const X=x*tile,Y=y*tile,R=X+tile,F=Y+tile,H=DECK_HEIGHT,deck=terrainTile('bridge',0);
 const neighbor=(dx,dy)=>map.grid[(y+dy)*map.width+x+dx];
 const wet=k=>k==='water'||k==='deep';
 const front=[[X,F,H],[R,F,H],[R,F,0],[X,F,0]];
 if(neighbor(0,1)!=='bridge')face(ctx,camera,front,'#74543b');
 if(camera.x<X&&neighbor(-1,0)!=='bridge')face(ctx,camera,[[X,Y,H],[X,F,H],[X,F,0],[X,Y,0]],'#6b4b34');
 if(camera.x>R&&neighbor(1,0)!=='bridge')face(ctx,camera,[[R,Y,H],[R,F,H],[R,F,0],[R,Y,0]],'#6b4b34');
 texturedFace(ctx,camera,[[X,Y,H],[R,Y,H],[R,F,H],[X,F,H]],deck);
 // Low wooden edging reads as a raised boardwalk while remaining walkable.
 if(wet(neighbor(0,-1)))face(ctx,camera,[[X,Y,H+2],[R,Y,H+2],[R,Y+1.3,H+2],[X,Y+1.3,H+2]],'#896342');
 if(wet(neighbor(0,1)))face(ctx,camera,[[X,F-1.3,H+2],[R,F-1.3,H+2],[R,F,H+2],[X,F,H+2]],'#896342');
 if(wet(neighbor(-1,0)))face(ctx,camera,[[X,Y,H+2],[X+1.3,Y,H+2],[X+1.3,F,H+2],[X,F,H+2]],'#896342');
 if(wet(neighbor(1,0)))face(ctx,camera,[[R-1.3,Y,H+2],[R,Y,H+2],[R,F,H+2],[R-1.3,F,H+2]],'#896342');
}

// Furniture uses independent legs, panels, shelves, mattresses and fittings.
// Its mesh dimensions match the blocked cells and the same model casts shadows.
const furniture={bed:{w:15,d:30,h:8},shelf:{w:15,d:9,h:22},cabinet:{w:15,d:10,h:22},console:{w:15,d:11,h:13},pillar:{w:11,d:11,h:24},counter:{w:15,d:13,h:11},desk:{w:15,d:13,h:10},crate:{w:13,d:13,h:11},chair:{w:11,d:11,h:12},stove:{w:13,d:13,h:10},lamp:{w:10,d:10,h:15}};
function getFurniture(kind,asset){
 const profile=furnitureProfile(kind,asset),style=furniture[profile];if(!style)return null;
 const key='furniture:'+profile;let model=models.get(key);
 if(!model){model=furnitureMesh(profile,style);models.set(key,model);}
 return {profile,style,model};
}
export function interiorShadow(ctx,camera,x,y,kind,asset,light,contact){
 const entry=getFurniture(kind,asset);
 if(entry)meshShadow(ctx,camera,entry.model,x,y,light,contact);
 else spriteShadow(ctx,camera,prefabImage(asset||kind),x,y,{indoors:true,alignBottom:true,light,contact});
}
export function drawInteriorFurniture(ctx,camera,x,y,kind,asset=kind){
 const entry=getFurniture(kind,asset),image=prefabImage(asset);if(!entry||!image)return false;
 const {model,profile}=entry,palette=meshPalette({wall:'#c9b18a',roof:'#9a7952'},asset,profile);
 const top={image,rect:[Math.floor(image.width*.2),Math.floor(image.height*.42),Math.max(1,Math.floor(image.width*.6)),Math.max(1,Math.floor(image.height*.22))]};
 drawMesh(ctx,camera,model,x,y,palette,{top});
 return true;
}
export function terrainShadow(ctx,camera,map,cliff,tile,light,contact){
 const {x,y,kind}=cliff,X=x*tile,Y=y*tile,F=Y+tile;
 if(kind==='roomwall'){
  const wall=(dx,dy)=>{const nx=x+dx,ny=y+dy;return nx>=0&&ny>=0&&nx<map.width&&ny<map.height&&map.grid[ny*map.width+nx]==='wall';};
  const horizontal=wall(-1,0)||wall(1,0)||y===0||y===map.height-1;
  const vertical=wall(0,-1)||wall(0,1)||x===0||x===map.width-1;
  if(horizontal)volumeShadow(ctx,camera,X+tile/2,Y+tile/2+2,tile,4,tile*.85,0,light,contact);
  if(vertical)volumeShadow(ctx,camera,X+tile/2,F,4,tile,tile*.85,0,light,contact);
 }else if(kind==='plateau')volumeShadow(ctx,camera,X+tile/2,F,tile,tile,PLATEAU_HEIGHT,0,light,contact);
 else{
  const top=cliffTopVertices(map,x,y,tile),small=smallCliffRock(map,x,y,tile,top);
  if(small){rockShadow(ctx,camera,small.x,small.y,small.asset,small.object,light,contact);return;}
  const raised=cliffShadowContour(top,tile*.18);
  if(raised.length>=3){const footprint=raised.map(([a,b])=>[a,b,0]);castGroundShadow(ctx,camera,footprint,[...footprint,...raised],light,contact);}
 }
}
export function drawRoomWall(ctx,camera,map,x,y,tile){
 const X=x*tile,Y=y*tile,R=X+tile,F=Y+tile,H=tile*.85,T=4;
 const wall=(dx,dy)=>{const nx=x+dx,ny=y+dy;return nx>=0&&ny>=0&&nx<map.width&&ny<map.height&&map.grid[ny*map.width+nx]==='wall';};
 const horizontal=wall(-1,0)||wall(1,0)||y===0||y===map.height-1;
 const vertical=wall(0,-1)||wall(0,1)||x===0||x===map.width-1;
 const front=(l,r,f,h)=>{
  face(ctx,camera,[[l,f,h],[r,f,h],[r,f,0],[l,f,0]],'#d7c7ac');
  face(ctx,camera,[[l,f,h],[r,f,h],[r,f,h-2],[l,f,h-2]],'#f5ead7');
  face(ctx,camera,[[l,f,2],[r,f,2],[r,f,0],[l,f,0]],'#a28f76');
 };
 if(horizontal){
  const f=Y+tile/2+T/2,h=y===map.height-1?3:H;
  front(X,R,f,h);
  face(ctx,camera,[[X,f-T,h],[R,f-T,h],[R,f,h],[X,f,h]],'#f4e5cd');
 }
 if(vertical){
  const l=X+tile/2-T/2,r=l+T,side=camera.x<X+tile/2?l:r;
  face(ctx,camera,[[side,Y,H],[side,F,H],[side,F,0],[side,Y,0]],'#b9a58b');
  if(!wall(0,1))front(l,r,F,H);
  face(ctx,camera,[[l,Y,H],[r,Y,H],[r,F,H],[l,F,H]],'#f4e5cd');
 }
}

function getOutdoorFurniture(kind){
 if(kind!=='bench'&&kind!=='fence')return null;
 const key='outdoor:'+kind;if(models.has(key))return models.get(key);
 const model=outdoorFurnitureMesh(kind);if(model)models.set(key,model);return model;
}
export function outdoorFurnitureShadow(ctx,camera,x,y,kind,light,contact){
 const model=getOutdoorFurniture(kind);if(model)meshShadow(ctx,camera,model,x,y,light,contact);
 return Boolean(model);
}
export function drawOutdoorFurniture(ctx,camera,map,x,y,kind){
 const model=getOutdoorFurniture(kind);if(!model)return false;
 drawMesh(ctx,camera,model,x,y,meshPalette({wall:'#b39a79',roof:'#9a7353'},kind,kind));
 return true;
}

// The survey route that already requires flight is displayed on a true raised
// rock platform. Its access rules remain in the existing campaign simulation.
export const PLATEAU_HEIGHT=22;
const FLY_BARRIER=SURVEY_MODES.indexOf('fly')+1;
export function isPlateauCell(map,index){return map.fieldBarrier?.[index]===FLY_BARRIER;}
export function drawPlateau(ctx,camera,map,x,y,tile,topOnly=false){
 const L=x*tile,R=L+tile,B=y*tile,F=B+tile,H=PLATEAU_HEIGHT;
 const elevated=(dx,dy)=>isPlateauCell(map,(y+dy)*map.width+x+dx);
 if(topOnly){
  const top=terrainTile(map.grid[y*map.width+x],0);
  texturedFace(ctx,camera,[[L,B,H],[R,B,H],[R,F,H],[L,F,H]],top);return;
 }
 const wall=terrainTile('wall',0);
 if(!elevated(0,1))texturedFace(ctx,camera,[[L,F,H],[R,F,H],[R,F,0],[L,F,0]],wall);
 if(camera.x<L&&!elevated(-1,0))texturedFace(ctx,camera,[[L,B,H],[L,F,H],[L,F,0],[L,B,0]],wall,undefined,'#203a3238');
 if(camera.x>R&&!elevated(1,0))texturedFace(ctx,camera,[[R,B,H],[R,F,H],[R,F,0],[R,B,0]],wall,undefined,'#203a3238');
}
