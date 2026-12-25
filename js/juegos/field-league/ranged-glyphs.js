import {ELEMENT_VFX} from './elemental-vfx.js';

// A single native-resolution vocabulary of materials. The technique recipe
// specifies the silhouette, palette and animation independently. Surfaces are
// created lazily and shared by projectiles, beam packets and impact debris.
const palettes={
 gold:['#593819','#bd7929','#ffd55d','#fff5c3','#f5a735'],venom:['#41264d','#9147a9','#d18ee6','#f5d1ff','#84b84f'],
 ivory:['#504d51','#97959d','#ded9c9','#ffffe8','#cfa97a'],sap:['#25492c','#4d8a43','#93d966','#e7ffbc','#d3d259'],
 foliage:['#1d4430','#4f9943','#a2dc6a','#ecffbf','#d5c65c'],dragon:['#302151','#6346af','#a99bf6','#e9d9ff','#ef7daf'],
 volt:['#734b1a','#e1971e','#ffda38','#ffffd0','#ed9747'],stone:['#4a4037','#887864','#c1ae91','#ede0c3','#9f7857'],
 mind:['#50254c','#9a4ac4','#e28df2','#ffe0ff','#9d9cff'],ghost:['#241e3e','#573584','#a27cea','#e7cdff','#e46bc4'],
 shell:['#70513b','#d2a77c','#f4dfbc','#fff9e2','#ca795d'],smog:['#382d49','#75436e','#b989b4','#ecbed3','#84a66b'],
 sludge:['#3b254c','#774687','#c185bf','#eac6dc','#6c8851'],inferno:['#722622','#dc4b24','#ffad36','#fff8bc','#ffdb59'],
 dream:['#3e3462','#8466ad','#cbb0ee','#fff1fc','#f09dbe'],bone:['#625644','#b9a88b','#e3d7b7','#ffffe9','#cb9677'],
 prism:['#3a3b66','#657bcf','#a7caef','#fffbe5','#ef9dc7'],lavender:['#4c4164','#8d86b5','#c8c1e7','#fff4fe','#a2e7f4'],
 frost:['#255b7d','#72afd4','#c0effa','#f3ffff','#9c9ee3'],mud:['#4a3429','#866241','#c49a65','#e7cda4','#a1a364'],
 ink:['#223044','#35485d','#65718c','#c2c5db','#8b5c95'],amber:['#604321','#bf8a40','#eac378','#fff4c7','#b9a697'],
 water:['#15467f','#248acb','#69dafa','#e8ffff','#aceefa'],silver:['#3d505a','#8babb9','#d1e2e6','#fbffff','#a5a3c0'],
 'mud-water':['#4e4e3c','#8a8159','#c3ad78','#e3e2b1','#94c6bb'],seed:['#493724','#906b39','#b8cc65','#f5eab1','#77ac4c'],
 ice:['#205980','#76c5e8','#b5efff','#f4ffff','#6d91cc'],'magic-leaf':['#2a4960','#51ac72','#b4ef8b','#efffce','#b596f1'],
 brine:['#20566f','#44a8c4','#b1e1d9','#fbfff0','#d4eee2'],steel:['#344452','#718c9d','#b9d5e5','#f6fdff','#9bb2ba'],
 aura:['#17417c','#3878d1','#78def8','#ebffff','#8499ff'],dark:['#24182f','#53334f','#ac769f','#f2ceec','#9263cd'],
 wind:['#41586c','#81aeb8','#c0e7e2','#f0ffff','#b4d7ed'],insect:['#3a4a28','#779746','#c4d876','#f2f7bc','#b3be48'],
 focus:['#653d35','#d67b4c','#ffcd81','#fffbe3','#ead7a0'],meteor:['#30265d','#7958bc','#bca5ff','#fcf0ff','#f18c85'],
 garbage:['#403b3d','#756e64','#b2a58d','#e3cfb8','#a76cb0'],'pale-smog':['#46565d','#9aafae','#cbdad6','#f3fff9','#9eb5c0'],
 fairy:['#693452','#ce79af','#ffbde8','#fff5fc','#ffdca2'],lunar:['#484569','#9e9bbd','#e5ddee','#fffbf4','#ebc1dd'],
 aria:['#49326c','#83a2c5','#d0e9f7','#fff9fb','#e8a6d3'],pollen:['#6a5628','#c5a23d','#f6d75e','#fff5bc','#aebd73'],
 aurora:['#354168','#5b9bbc','#97f2df','#f3ffff','#d39ef7'],solar:['#3c6c31','#79c842','#d5f56b','#ffffd9','#f1db67'],
 signal:['#38365b','#739547','#c4f36e','#edffc7','#ac89f2'],gem:['#454067','#9680cc','#dbd3fc','#fbffff','#a1d1fd'],
 steam:['#365d77','#4cabc6','#bbf2f4','#ffffef','#e6cfaf'],mystic:['#5b265b','#bd487c','#ffb25e','#fff5cf','#ee93d1']
};
function shade(hex,factor){const n=parseInt(hex.slice(1),16);return '#'+[n>>16&255,n>>8&255,n&255].map(v=>Math.round(v*factor).toString(16).padStart(2,'0')).join('');}
const paletteCache=new Map();
export function rangedPalette(move,recipe){
 const type=move?.type||1,name=move?.visualTypeChanged?null:recipe?.palette,key=name||type;
 if(paletteCache.has(key))return paletteCache.get(key);
 const element=ELEMENT_VFX[type]||ELEMENT_VFX[1];
 const [shadow,mid,light,core,accent]=palettes[name]||[shade(element.color,.33),shade(element.color,.67),element.color,element.core,element.core];
 const result={shadow,mid,light,core,accent};paletteCache.set(key,result);return result;
}
const SIZE=48,cache=new Map(),CACHE_LIMIT=256;
const TAU=Math.PI*2;
function shape(ctx,p,points,color){ctx.fillStyle=p[color]||color;ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fill();}
function stroke(ctx,p,points,color,width=2,close=false){ctx.strokeStyle=p[color]||color;ctx.lineWidth=width;ctx.lineJoin='bevel';ctx.lineCap='square';ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];i?ctx.lineTo(x,y):ctx.moveTo(x,y);}if(close)ctx.closePath();ctx.stroke();}
function box(ctx,p,x,y,w,h,color){ctx.fillStyle=p[color]||color;ctx.fillRect(Math.round(x),Math.round(y),w,h);}
function contour(rx,ry,phase=0,teeth=0,count=12){return Array.from({length:count},(_,i)=>{const a=i*TAU/count+phase,r=i%2?1-teeth:1;return [Math.round(Math.cos(a)*rx*r),Math.round(Math.sin(a)*ry*r)];});}
function disk(ctx,p,x,y,rx,ry,color,teeth=0,phase=0){ctx.save();ctx.translate(x,y);shape(ctx,p,contour(rx,ry,phase,teeth),color);ctx.restore();}
function glint(ctx,p,x,y,r=3){box(ctx,p,x-r,y,2*r,2,'light');box(ctx,p,x,y-r,2,2*r,'light');box(ctx,p,x,y,2,2,'core');}
function facet(ctx,p,variant){
 const narrow=['icicle','ice-shard','mirror-shard','mind-shard','dragon-scale','scale','steel-lance','ice-prism','solar-cell','pressure'].includes(variant);
 const w=narrow?20:17,h=narrow?10:17,tipX=w;
 const hull=[[-w,-h*.35],[-w*.47,-h],[-2,-h*.83],[w*.4,-h*.75],[tipX,0],[w*.4,h*.8],[-2,h],[-w*.6,h*.62]];
 shape(ctx,p,hull,'shadow');shape(ctx,p,[[-w+3,-h*.28],[-w*.43,-h+3],[-1,-h*.68],[w*.28,-h*.60],[w-3,0],[w*.31,h*.66],[-2,h-3],[-w*.5,h*.48]],'mid');
 shape(ctx,p,[[-w*.43,-h+3],[-1,-h*.68],[w-3,0],[2,1],[-w+3,-h*.28]],'light');
 shape(ctx,p,[[2,1],[w-3,0],[w*.31,h*.66],[-2,h-3]],'accent');
 shape(ctx,p,[[-w+3,-h*.28],[-w*.43,-h+3],[2,1],[-w*.5,h*.48]],'mid');
 stroke(ctx,p,[[-w*.43,-h+4],[2,1],[w-4,0]],'core',2);stroke(ctx,p,[[2,1],[-2,h-3]],'shadow',1);
 if(variant==='solar-cell'||variant==='pressure'){stroke(ctx,p,[[-19,0],[-8,-2],[20,0]],'core',3);return;}
 if(variant==='gem-orb'||variant==='mind-prism'||variant==='psy-prism'||variant==='mind-shard'){glint(ctx,p,5,-7,3);box(ctx,p,-9,3,3,3,'light');}
 if(variant==='icicle'||variant==='ice-shard'){stroke(ctx,p,[[-9,-6],[-14,-13],[-8,-11]],'light',2);stroke(ctx,p,[[-8,5],[-15,12]],'light',2);}
 if(variant==='dragon-scale'||variant==='scale'){stroke(ctx,p,[[-14,-3],[-7,-5],[0,0],[-7,5],[-14,3]],'accent',2);}
}
function rock(ctx,p,variant){
 const w=variant==='boulder'?20:variant==='pellet'?12:17,h=variant==='boulder'?18:variant==='pellet'?12:16;
 const outline=[[-w,-4],[-w*.62,-h],[-w*.05,-h+2],[w*.35,-h],[w*.9,-h*.4],[w,5],[w*.35,h],[-w*.5,h-2],[-w,h*.37]];
 shape(ctx,p,outline,'shadow');shape(ctx,p,[[-w+2,-3],[-w*.6,-h+2],[-2,-h+4],[w*.34,-h+2],[w*.8,-h*.35],[w-2,4],[w*.31,h-2],[-w*.45,h-4],[-w+3,h*.34]],'mid');
 shape(ctx,p,[[-w+3,-3],[-w*.6,-h+3],[-2,-h+4],[w*.34,-h+2],[w*.8,-h*.35],[4,0],[-w*.31,4]],'light');
 shape(ctx,p,[[-w*.6,-h+3],[-2,-h+4],[w*.34,-h+2],[4,-5],[-6,-2]],'core');
 shape(ctx,p,[[4,0],[w*.8,-h*.35],[w-2,4],[w*.31,h-2]],'accent');
 for(let i=0;i<8;i++)box(ctx,p,Math.round(Math.sin(i*2.1)*w*.61),Math.round(Math.cos(i*2.9)*h*.49),2+i%2,1+i%2,i%3?'mid':'shadow');
 if(variant==='ancient-stone'){stroke(ctx,p,[[-7,6],[-9,-2],[-4,-8],[4,-6],[9,2],[4,7],[-3,6],[-4,0],[1,-2]],'accent',2);box(ctx,p,1,-2,2,2,'core');}
 if(variant==='meteor'){stroke(ctx,p,[[-11,5],[0,2],[4,-7],[10,-9]],'core',2);stroke(ctx,p,[[0,2],[8,7]],'light',2);}
}
function leaf(ctx,p,variant){
 const hull=[[-21,10],[-15,2],[-17,-2],[-10,-4],[-11,-8],[-3,-9],[-1,-13],[7,-11],[12,-15],[15,-9],[21,-11],[18,-3],[20,0],[13,5],[9,4],[7,9],[0,8],[-3,12],[-11,10],[-17,14]];
 shape(ctx,p,hull,'shadow');shape(ctx,p,[[-17,9],[-9,0],[-13,-3],[-6,-5],[-7,-8],[1,-7],[3,-11],[9,-8],[13,-12],[17,-7],[16,-1],[11,3],[8,2],[5,7],[-1,6],[-4,9],[-11,7]],'mid');
 shape(ctx,p,[[-17,10],[-5,0],[5,-6],[17,-9],[10,-3],[6,2],[-1,5],[-7,6]],'light');
 stroke(ctx,p,[[-20,11],[-10,5],[0,0],[9,-5],[16,-8]],'core',2);
 for(let i=0;i<3;i++){const x=-7+i*7,y=4-i*4;stroke(ctx,p,[[x,y],[x-2,y-5]],'light',1);stroke(ctx,p,[[x,y],[x+2,y+4]],'shadow',1);}
 if(variant==='magic-leaf'){glint(ctx,p,13,-9,3);box(ctx,p,-12,-3,2,2,'accent');box(ctx,p,4,8,2,2,'accent');}
}
function needle(ctx,p,variant){
 const one=offset=>{
  ctx.save();ctx.translate(0,offset);
  shape(ctx,p,[[-22,-5],[-13,-7],[1,-5],[20,-1],[23,0],[20,2],[1,5],[-13,7],[-22,4]],'shadow');
  shape(ctx,p,[[-19,-3],[-12,-4],[1,-2],[20,0],[1,3],[-12,4],[-19,2]],'mid');
  shape(ctx,p,[[-16,-3],[-3,-2],[20,0],[-3,1],[-16,0]],'light');stroke(ctx,p,[[-10,-2],[18,0]],'core',1);
  if(variant==='spike')shape(ctx,p,[[-10,-3],[-17,-12],[-16,-3],[-21,0],[-16,3],[-18,10],[-9,4]],'light');
  else{box(ctx,p,-16,-3,5,6,'accent');box(ctx,p,-15,-3,3,2,'core');}
  ctx.restore();
 };
 if(variant==='twin-needle'){ctx.save();ctx.scale(.85,.72);one(-11);one(11);ctx.restore();}else one(0);
}
function blade(ctx,p,variant){
 const hull=[[-16,-17],[-5,-17],[7,-13],[16,-6],[21,1],[17,9],[8,17],[-5,19],[-14,16],[-2,10],[5,4],[6,-2],[0,-9],[-9,-14]];
 shape(ctx,p,hull,'shadow');shape(ctx,p,[[-13,-15],[-4,-15],[7,-11],[15,-5],[18,1],[15,8],[7,15],[-4,17],[-9,16],[0,9],[8,3],[8,-3],[2,-10]],'mid');
 stroke(ctx,p,[[-13,-15],[-4,-14],[7,-10],[15,-4],[18,1],[13,8],[5,14],[-8,16]],'light',4);
 stroke(ctx,p,[[-8,-14],[3,-10],[12,-4],[16,1],[10,9],[3,14]],'core',2);
 if(variant==='hook'||variant==='return-shard'){
  shape(ctx,p,[[-9,-12],[-4,-7],[-6,0],[-2,4],[7,3],[11,8],[3,13],[-6,12],[-13,5],[-14,-4]],'accent');
  stroke(ctx,p,[[-9,-9],[-10,2],[-4,9],[5,9]],'light',2);
 }
 if(variant==='air-blade')stroke(ctx,p,[[-20,-10],[-11,-7],[-6,0],[-10,7],[-20,12]],'core',2);
}
function coin(ctx,p,variant){
 if(variant==='card'||variant==='mirror'){
  const points=variant==='card'?[[-15,-17],[15,-13],[17,16],[-15,18]]:[[-14,-18],[13,-18],[18,-9],[15,11],[3,19],[-15,13],[-19,0]];
  shape(ctx,p,points,'shadow');shape(ctx,p,points.map(([x,y])=>[x*.85,y*.84]),'mid');shape(ctx,p,points.map(([x,y])=>[x*.69,y*.69]),'light');
  stroke(ctx,p,[[-10,-11],[6,-13],[11,-8]],'core',3);stroke(ctx,p,[[-9,7],[9,-6]],'core',2);
  if(variant==='card'){shape(ctx,p,[[0,-8],[8,0],[0,8],[-8,0]],'accent');glint(ctx,p,0,0,2);}
  return;
 }
 disk(ctx,p,0,0,17,19,'shadow');disk(ctx,p,0,0,15,17,'mid');disk(ctx,p,-1,-1,12,14,'light');disk(ctx,p,0,1,9,11,'mid');
 stroke(ctx,p,[[-5,-9],[4,-9],[8,-5],[5,0],[-5,0],[-8,5],[-3,9],[5,7]],'accent',3);stroke(ctx,p,[[-8,-14],[1,-16],[9,-13]],'core',2);
 if(variant==='magnet'){box(ctx,p,-5,-10,10,20,'shadow');box(ctx,p,-4,-10,3,6,'core');box(ctx,p,1,-10,3,6,'accent');}
}
function bone(ctx,p){
 shape(ctx,p,[[-19,-10],[-12,-9],[-8,-4],[7,-4],[11,-10],[19,-8],[22,-2],[19,2],[21,6],[17,11],[10,9],[6,4],[-7,4],[-12,10],[-20,9],[-22,3],[-19,0],[-22,-5]],'shadow');
 shape(ctx,p,[[-19,-7],[-13,-7],[-8,-2],[9,-2],[13,-7],[18,-6],[19,-1],[16,2],[18,6],[16,8],[11,6],[7,2],[-8,2],[-14,7],[-19,6],[-19,3],[-16,0]],'light');
 stroke(ctx,p,[[-18,-5],[-12,-4],[-7,-1],[7,-1],[14,-6],[17,-5]],'core',2);box(ctx,p,-17,3,5,2,'mid');
}
function seed(ctx,p,variant){
 const egg=variant==='egg',bomb=variant==='seed-shell',rx=egg?13:bomb?18:17,ry=egg?19:bomb?17:11;
 disk(ctx,p,0,0,rx,ry,'shadow');disk(ctx,p,-1,-1,rx-2,ry-2,'mid');disk(ctx,p,-3,-4,rx-6,ry-5,'light');
 stroke(ctx,p,[[-rx+4,0],[-rx*.3,-ry+3],[2,-ry+4],[rx*.7,0],[rx*.2,ry-3]],'accent',2);
 if(egg){stroke(ctx,p,[[-9,7],[-3,3],[0,8],[5,5],[9,10]],'mid',2);}
 else {stroke(ctx,p,[[-rx+3,1],[-4,3],[6,1],[rx-3,-2]],'shadow',2);stroke(ctx,p,[[-rx*.6,-5],[-3,-8],[5,-5]],'core',2);if(bomb){shape(ctx,p,[[5,-15],[11,-21],[13,-14],[18,-12],[8,-8]],'light');}}
}
function water(ctx,p,variant){
 if(variant==='bubble'||variant==='song-bubble'){
  disk(ctx,p,0,0,16,16,'mid');ctx.save();ctx.globalCompositeOperation='destination-out';disk(ctx,p,0,0,12,12,'core');ctx.restore();
  disk(ctx,p,-2,-2,11,11,'light');ctx.save();ctx.globalCompositeOperation='destination-out';disk(ctx,p,-2,0,9,9,'core');ctx.restore();
  stroke(ctx,p,[[-10,-7],[-7,-11],[-1,-13],[5,-11]],'core',3);stroke(ctx,p,[[9,7],[6,11],[0,13]],'accent',2);box(ctx,p,-7,-8,3,3,'core');return;
 }
 if(variant==='water-crest'){
  shape(ctx,p,[[-22,8],[-14,1],[-10,-8],[-4,-15],[6,-17],[15,-12],[21,-4],[20,5],[13,13],[5,15],[-8,13]],'shadow');
  shape(ctx,p,[[-19,7],[-12,0],[-7,-8],[-2,-13],[6,-14],[14,-10],[18,-4],[17,4],[12,10],[5,12],[-8,10]],'mid');
  shape(ctx,p,[[-16,6],[-7,-2],[-1,-9],[6,-11],[13,-8],[16,-3],[13,2],[7,4],[2,1],[-2,5],[-11,9]],'light');
  stroke(ctx,p,[[-10,1],[-5,-8],[1,-12],[8,-12],[14,-7],[16,-3],[12,0],[7,-2]],'core',3);
  stroke(ctx,p,[[-17,8],[-9,8],[-2,6],[6,8],[13,5]],'accent',2);box(ctx,p,5,-8,3,2,'core');return;
 }
 if(variant==='water-ring'||variant==='water-column'||variant==='mud-wave'){
  shape(ctx,p,[[-21,6],[-15,-6],[-4,-15],[7,-17],[17,-10],[21,0],[16,13],[4,19],[-9,15],[-16,12]],'shadow');
  shape(ctx,p,[[-19,5],[-12,-6],[-3,-13],[7,-14],[15,-8],[18,0],[14,10],[5,16],[-8,13]],'mid');
  shape(ctx,p,[[-15,4],[-4,-9],[5,-11],[13,-6],[14,3],[7,10],[-2,8],[-6,2],[2,-4],[7,-2],[5,3],[1,3],[3,0],[-1,1],[-2,5],[4,7],[11,4],[11,-3],[5,-6],[-3,-4],[-11,6]],'light');
  stroke(ctx,p,[[-12,1],[-4,-10],[5,-11],[13,-6],[14,-2]],'core',3);box(ctx,p,12,3,4,2,'core');box(ctx,p,-6,12,3,2,'accent');return;
 }
 const wide=variant==='splash'||variant==='mud-splash';
 shape(ctx,p,[[-21,-2],[-13,-6],[-12,-13],[-5,-9],[-1,-16],[4,-11],[13,-9],[20,-2],[20,7],[9,15],[-2,12],[-12,7],[-19,7]],'shadow');
 shape(ctx,p,[[-18,-1],[-10,-5],[-10,-11],[-4,-7],[0,-13],[5,-9],[13,-7],[17,-1],[17,6],[8,12],[-2,9],[-11,5]],'mid');
 shape(ctx,p,[[-11,1],[-3,-6],[4,-9],[13,-5],[16,0],[10,5],[0,7]],'light');stroke(ctx,p,[[1,-8],[7,-7],[13,-3]],'core',3);
 if(wide){disk(ctx,p,-15,-15,4,3,'light');disk(ctx,p,-17,14,3,4,'accent');box(ctx,p,-16,-16,2,1,'core');}else box(ctx,p,8,2,3,2,'core');
}
function flame(ctx,p,variant){
 if(variant==='flame'||variant==='flame-lobe'){
  disk(ctx,p,0,0,20,17,'shadow',.12,.13);disk(ctx,p,0,0,18,15,'mid',.10,.13);disk(ctx,p,1,0,14,12,'light',.09,.2);disk(ctx,p,3,-1,10,9,'accent',.06,.2);disk(ctx,p,4,-2,7,6,'core',.06,.1);
  stroke(ctx,p,[[-15,-7],[-9,-12],[-1,-14],[8,-9]],'light',3);stroke(ctx,p,[[-11,7],[-3,12],[7,8]],'accent',2);return;
 }
 const shell=variant==='flame-bomb'||variant==='fire-orb',column=variant==='fire-column'||variant==='inferno';
 const hull=column?[[-13,18],[-17,7],[-9,-2],[-11,-15],[-1,-21],[3,-13],[11,-16],[9,-7],[18,5],[14,14],[7,20]]:shell?[[-20,-5],[-16,-12],[-7,-13],[-3,-20],[5,-15],[13,-16],[17,-8],[21,0],[17,10],[11,16],[2,17],[-4,20],[-12,14],[-18,9]]:[[-23,-1],[-16,-5],[-19,-13],[-6,-9],[-1,-16],[6,-14],[16,-9],[21,-2],[20,6],[14,13],[5,16],[-3,12],[-14,11],[-10,5]];
 shape(ctx,p,hull,'shadow');shape(ctx,p,hull.map(([x,y])=>[x*.87,y*.87]),'mid');
 const inner=column?[[-8,13],[-12,5],[-5,-3],[-6,-12],[1,-15],[7,-7],[3,-1],[12,7],[7,14]]:[[-16,1],[-10,-5],[-4,-4],[4,-11],[13,-8],[17,0],[12,9],[5,12],[-2,8],[-9,8]];
 shape(ctx,p,inner,'light');shape(ctx,p,inner.map(([x,y])=>[x*.74+2,y*.59]),'accent');shape(ctx,p,inner.map(([x,y])=>[x*.42+4,y*.4]),'core');
 for(let i=0;i<4;i++)box(ctx,p,-19+i*3,-11+(i*7)%23,2,2,i%2?'light':'accent');
 if(variant==='flame-fan'){stroke(ctx,p,[[-18,0],[-3,-15],[10,-17]],'light',2);stroke(ctx,p,[[-18,0],[-3,15],[10,17]],'accent',2);}
}
function bolt(ctx,p,variant){
 const column=variant==='rising-bolt',points=column?[[-8,20],[6,10],[-6,5],[8,-6],[-1,-8],[10,-21]]:[[-21,6],[-8,-8],[-5,2],[4,-9],[6,-2],[21,-7],[11,7],[6,4],[-4,17],[-5,7]];
 stroke(ctx,p,points,'shadow',7);stroke(ctx,p,points,'mid',5);stroke(ctx,p,points,'light',3);stroke(ctx,p,points,'core',1);
 stroke(ctx,p,[[-6,2],[-12,-12],[0,-8]],'light',2);stroke(ctx,p,[[6,4],[15,13],[18,3]],'accent',2);box(ctx,p,-13,9,2,2,'core');
}
function wave(ctx,p,variant){
 const sonic=['sound-wave','song-wave','echo-wave','voice-star','angel-wave','dark-wave'].includes(variant),jagged=variant==='dragon-ring'||variant==='dark-wave'||variant==='bug-wave';
 for(let band=0;band<(sonic?3:2);band++){
  const rx=16-band*4,ry=19-band*4,points=contour(rx,ry,0,jagged?.16:0,12).map(([x,y])=>[x*.62-band*5,y]);
  stroke(ctx,p,points,'shadow',4,true);stroke(ctx,p,points,band?'mid':'light',2,true);
  stroke(ctx,p,points.slice(0,4),'core',1);
 }
 if(variant==='voice-star'||variant==='angel-wave'){glint(ctx,p,12,-9,4);glint(ctx,p,3,12,3);}
 else if(variant==='bug-wave'){box(ctx,p,-2,0,4,3,'accent');box(ctx,p,9,-8,3,3,'core');}
 else if(variant==='dark-ring'||variant==='dark-wave'){stroke(ctx,p,[[-14,-7],[-6,-3],[-11,4],[-2,7]],'accent',2);}
}
function cloud(ctx,p,variant){
 const count=variant==='swarm'?7:variant==='gas-burst'?6:5;
 for(let i=0;i<count;i++){
  const x=-12+i*24/(count-1),y=Math.sin(i*2.3)*6,r=variant==='swarm'?4:8+i%3*2;
  ctx.globalAlpha=variant==='clear-cloud'?.58:.88;disk(ctx,p,x,y,r,r*.8,'shadow',.16,i);
  disk(ctx,p,x-1,y-2,r-2,r*.8-2,'mid',.12,i);disk(ctx,p,x-3,y-3,r*.43,r*.38,'light',.2,i);
  if(variant==='swarm'){stroke(ctx,p,[[x-3,y],[x-7,y-5]],'core',1);stroke(ctx,p,[[x+2,y],[x+5,y-4]],'core',1);}
  else{box(ctx,p,x-1,y-3,2,2,'accent');if(i%2===0)box(ctx,p,x+4,y+2,2,2,'core');}
 }
 ctx.globalAlpha=1;
}
function wind(ctx,p,variant){
 const vortex=['tornado','vortex'].includes(variant),ghost=variant==='ghost-gust'||variant==='mirage',icy=variant==='ice-gust'||variant==='snow';
 if(ghost){shape(ctx,p,[[-21,6],[-13,-8],[-7,-15],[4,-17],[15,-9],[20,3],[12,12],[3,10],[-4,16],[-1,4],[-12,10]],'shadow');shape(ctx,p,[[-17,4],[-9,-7],[-4,-13],[4,-14],[12,-8],[16,2],[11,8],[4,6],[-3,10]],'mid');box(ctx,p,5,-7,3,3,'core');box(ctx,p,11,-3,3,3,'light');}
 for(let i=0;i<4;i++){
  const y=-12+i*8,w=vortex?17-i*3.2:18;
  const points=[[-w,y+3],[-w*.55,y],[-w*.1,y-3],[w*.56,y-4],[w,y],[w*.48,y+3],[w*.02,y+4]];
  stroke(ctx,p,points,'mid',3);stroke(ctx,p,points.slice(1,5),'light',2);stroke(ctx,p,points.slice(2,4),'core',1);
 }
 if(icy){for(let i=0;i<5;i++){const x=-13+i*7,y=(i*11)%21-10;glint(ctx,p,x,y,3);}}
 if(variant==='fairy-gust')for(let i=0;i<4;i++)glint(ctx,p,-10+i*7,i%2?12:-12,3);
}
function star(ctx,p,variant){
 if(variant==='heart'){
  const h=[[-17,-8],[-12,-15],[-5,-15],[0,-9],[6,-15],[13,-15],[18,-8],[17,1],[0,19],[-17,1]];
  shape(ctx,p,h,'shadow');shape(ctx,p,h.map(([x,y])=>[x*.83,y*.83]),'mid');shape(ctx,p,h.map(([x,y])=>[x*.59-2,y*.58-2]),'light');stroke(ctx,p,[[-12,-7],[-9,-11],[-5,-10]],'core',3);return;
 }
 const points=contour(20,20,-Math.PI/2,.61,10);
 shape(ctx,p,points,'shadow');shape(ctx,p,points.map(([x,y])=>[x*.87,y*.87]),'mid');shape(ctx,p,points.map(([x,y])=>[x*.71,y*.71]),'light');shape(ctx,p,points.map(([x,y])=>[x*.42,y*.42]),'core');glint(ctx,p,-13,-13,3);
}
function blob(ctx,p,variant){
 const bomb=variant==='sludge-bomb'||variant==='mud-bomb'||variant==='garbage',rx=bomb?18:20,ry=bomb?17:13;
 const hull=contour(rx,ry,.1,bomb?.12:.19,12);
 shape(ctx,p,hull,'shadow');shape(ctx,p,hull.map(([x,y])=>[x*.86,y*.83]),'mid');shape(ctx,p,hull.map(([x,y])=>[x*.62-2,y*.57-3]),'light');
 for(let i=0;i<5;i++){const x=Math.sin(i*2.91)*rx*.62,y=Math.cos(i*2.77)*ry*.61;disk(ctx,p,x,y,3+i%2,2+i%2,i%2?'shadow':'accent');box(ctx,p,x-1,y-2,2,1,'core');}
 if(bomb){stroke(ctx,p,[[-11,5],[-2,0],[3,-5],[10,-8]],'shadow',2);stroke(ctx,p,[[3,-5],[8,2],[13,4]],'accent',2);}
 else for(let i=0;i<3;i++)disk(ctx,p,-15+i*5,10+i%2*4,3,4,'mid');
}
function orb(ctx,p,variant){
 const dark=['shadow-orb','hex'].includes(variant),lunar=variant==='moon-orb',fuzzy=['energy-orb','pollen-puff','fire-orb'].includes(variant);
 const r=variant==='pellet'?12:17;
 if(fuzzy||dark)disk(ctx,p,0,0,20,20,'mid',.18,.12);
 disk(ctx,p,0,0,r,r,'shadow',.05);disk(ctx,p,0,0,r-2,r-2,'mid');disk(ctx,p,-2,-2,r-5,r-5,'light');
 if(dark){disk(ctx,p,1,1,10,11,'shadow');stroke(ctx,p,[[-9,-7],[-3,-11],[5,-8],[10,-3],[5,-1],[-2,-3],[-7,3],[-2,9],[6,8]],'accent',2);glint(ctx,p,10,-9,2);}
 else if(lunar){disk(ctx,p,-5,3,4,4,'mid');disk(ctx,p,5,-7,3,3,'mid');disk(ctx,p,6,7,2,3,'mid');stroke(ctx,p,[[-11,-6],[-7,-10],[0,-12],[7,-9]],'core',3);}
 else{disk(ctx,p,-4,-5,7,7,'core');box(ctx,p,-8,-9,4,3,'core');}
 if(variant==='electric-orb'){stroke(ctx,p,[[-20,-4],[-8,-19],[-3,-7],[10,-17],[17,-3],[7,3],[13,16],[-9,15],[-5,5],[-20,-4]],'light',3);stroke(ctx,p,[[-8,-19],[-3,-7],[10,-17],[17,-3],[7,3]],'core',1);}
 if(variant==='aura-orb'||variant==='focus-orb'||variant==='pressure-orb'){stroke(ctx,p,[[-19,0],[-11,-14],[3,-18],[14,-11]],'accent',3);stroke(ctx,p,[[20,0],[11,15],[-3,18],[-14,11]],'light',3);}
 if(variant==='energy-orb'||variant==='drain-orb'||variant==='stored-orb'){for(let i=0;i<4;i++){const a=i*TAU/4+.4,x=Math.round(Math.cos(a)*17),y=Math.round(Math.sin(a)*17);shape(ctx,p,[[x-4,y],[x,y-3],[x+5,y],[x,y+3]],i%2?'accent':'core');}}
 if(variant==='pollen-puff'){for(let i=0;i<18;i++){const a=i*2.399,rr=8+i%4*3;box(ctx,p,Math.cos(a)*rr,Math.sin(a)*rr,2,2,i%2?'accent':'mid');}}
 if(variant==='weather-orb'||variant==='terrain-orb'||variant==='rune'||variant==='hex'||variant==='dream'){stroke(ctx,p,contour(19,19,Math.PI/6,0,6),'accent',2,true);stroke(ctx,p,[[-7,6],[-1,-8],[7,6],[-7,6]],'core',2);}
 if(variant==='tri-orb'){disk(ctx,p,-8,-5,7,7,'#fa8159');disk(ctx,p,8,-5,7,7,'#7ee9fa');disk(ctx,p,0,9,7,7,'#ffe66b');glint(ctx,p,0,0,3);}
 if(variant==='dragon-orb'){for(let i=0;i<5;i++)stroke(ctx,p,[[-11+i*5,-7],[-7+i*5,0],[-11+i*5,7]],'accent',2);}
 if(variant==='metal-orb'||variant==='salt-orb')stroke(ctx,p,[[-13,-2],[-8,-9],[0,-12],[8,-9],[13,-2]],'core',3);
}
function tendril(ctx,p,variant){
 const root=variant==='root-column';
 for(let i=0;i<3;i++){
  const points=root?[[-12+i*11,19],[-5+i*3,9],[-9+i*5,-1],[i*5-6,-11],[5+i*4-9,-20]]:[[-21,6+i*4],[-10,-1+i*3],[0,4-i*3],[11,-8+i*4],[18,-3+i*2]];
  stroke(ctx,p,points,'shadow',5);stroke(ctx,p,points,'mid',3);stroke(ctx,p,points,'light',1);
  if(root)shape(ctx,p,[[i*5-8,-9],[i*5-13,-14],[i*5-5,-12]],'light');
 }
}
const groups=[
 [facet,'ice-prism icicle ice-shard mirror-shard scale mind-shard gem-orb mind-prism psy-prism dragon-scale solar-cell pressure'],
 [rock,'stone boulder pellet ancient-stone meteor'],[leaf,'leaf magic-leaf'],[needle,'needle twin-needle spike'],[blade,'crescent air-blade hook return-shard'],
 [coin,'coin card mirror magnet'],[bone,'bone'],[seed,'seed seed-shell egg'],
 [water,'splash bubble song-bubble water-ring water-orb water-column water-drop water-crest mud-wave drop'],
 [flame,'ember fire-orb flame-bomb flame-fan fire-column inferno flame flame-lobe'],[bolt,'bolt electric-dart rising-bolt'],
 [wave,'shock-ring dragon-ring mind-ring sound-wave song-wave echo-wave dark-wave dark-ring voice-star angel-wave bug-wave'],
 [cloud,'cloud gas-burst clear-cloud swarm'],[wind,'gust vortex tornado ice-gust snow mirage ghost-gust fairy-gust vacuum'],
 [star,'star heart'],[blob,'sludge sludge-bomb mud-splash ink-drop mud-ball mud-bomb garbage'],
 [orb,'drain-orb dream tri-orb electric-orb rune shadow-orb pressure-orb weather-orb salt-orb metal-orb aura-orb dragon-orb focus-orb energy-orb venom-orb stored-orb hex moon-orb pollen-puff terrain-orb'],
 [tendril,'tendril root-column']
];
const painters=Object.fromEntries(groups.flatMap(([paint,names])=>names.split(' ').map(name=>[name,paint])));
// Beam packets use the same original material vocabulary, at a different scale.
Object.assign(painters,{prism:facet,gem:facet,'steel-lance':facet});
export const hasRangedGlyph=name=>Boolean(painters[name]);
export function rangedGlyph(name,p){
 const key=name+':'+p.mid+':'+p.light+':'+p.accent;
 if(cache.has(key))return cache.get(key);
 const image=document.createElement('canvas');image.width=image.height=SIZE;
 const ctx=image.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.translate(SIZE/2,SIZE/2);
 const paint=painters[name];if(!paint)throw new Error('Missing ranged glyph '+name);paint(ctx,p,name);
 // Hard pixel edges are stored once. Semi-transparent vapour retains its
 // opacity; subpixel antialiasing at the silhouette is removed.
 const data=ctx.getImageData(0,0,SIZE,SIZE);
 for(let i=3;i<data.data.length;i+=4){const a=data.data[i];if(a<85)data.data[i]=0;else if(a>215)data.data[i]=255;}
 ctx.putImageData(data,0,0);
 if(cache.size>=CACHE_LIMIT)cache.delete(cache.keys().next().value);cache.set(key,image);return image;
}
export function drawRangedGlyph(ctx,name,p,x,y,width,height,angle=0,alpha=1){
 if(alpha<=0||width<1||height<1)return;
 const image=rangedGlyph(name,p);ctx.save();ctx.globalAlpha=alpha;ctx.imageSmoothingEnabled=false;ctx.translate(Math.round(x),Math.round(y));if(angle)ctx.rotate(angle);ctx.drawImage(image,-width/2,-height/2,width,height);ctx.restore();
}
