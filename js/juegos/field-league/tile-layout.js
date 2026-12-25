import data from './tile-data.js';
import {random} from './rules.js';
import {visualSurface} from './environment.js';
import {RENDER_TILES} from './render-chunks.js';
export const EMPTY_TILE=65535;
const catalog=[],baseIds=new Map();
for(const [kind,variants] of Object.entries(data.metatiles)){
 baseIds.set(kind,catalog.length);
 for(const tiles of variants)catalog.push(tiles);
}
export const METATILES=catalog;
// Every quadrant sees its two cardinal neighbours and the diagonal corner.
// The pair atlas provides separate shapes for mixed-material junctions.
const QUADRANTS=[[-1,-1],[1,-1],[-1,1],[1,1]];
const SHAPE={horizontal:0,vertical:1,both:2,diagonal:3,horizontalPart:4,verticalPart:5};
export function transitionsAt(at,kind,overlays,index){
 for(const [q,[dx,dy]] of QUADRANTS.entries()){
  const horizontal=at(dx,0),vertical=at(0,dy),diagonal=at(dx,dy);
  const water=kind==='water'||kind==='deep';
  const isLand=surface=>surface&&surface!=='water'&&surface!=='deep'&&surface!=='lava';
  const shore=water&&[horizontal,vertical,diagonal].some(isLand);
  const edge=surface=>shore&&!isLand(surface)?undefined:data.transitions[kind+':'+surface]?.[q];
  const h=edge(horizontal),v=edge(vertical),d=edge(diagonal);
  const offset=index*8+q*2;
  if(h&&v){
   if(horizontal===vertical)overlays[offset]=h[SHAPE.both];
   else{
    overlays[offset]=h[SHAPE.horizontalPart];
    overlays[offset+1]=v[SHAPE.verticalPart];
   }
  }else if(h||v){
   overlays[offset]=h?h[SHAPE.horizontal]:v[SHAPE.vertical];
   if(d&&diagonal!==horizontal&&diagonal!==vertical)overlays[offset+1]=d[SHAPE.diagonal];
  }else if(d)overlays[offset]=d[SHAPE.diagonal];
 }
}

// All four land materials at a vertex participate in a terrain junction,
// including the diagonal when both cardinal neighbours are different.
const softFamilies=new Set(['grass','forest','path','sand','mud','rock','snow','ice','ruins']);
export function softJunction(at,kind,q){
 const [dx,dy]=QUADRANTS[q];
 const horizontal=at(dx,0),vertical=at(0,dy),diagonal=at(dx,dy);
 if(kind===horizontal&&kind===vertical&&kind===diagonal)return null;
 const materials=[kind,horizontal,vertical,diagonal];
 const families=materials.map(surface=>data.visualSurfaces[surface]||surface);
 if(families.some(family=>!softFamilies.has(family)))return null;
 return materials;
}

export function metatileId(kind,variant){
 const material=baseIds.has(kind)?kind:'grass';
 return baseIds.get(material)+(variant%data.metatiles[material].length);
}
function collisionGrid(map){
 return Uint8Array.from(map.grid,(kind,index)=>kind==='wall'||map.blocked?.[index]?1:0);
}

// A blocked cell describes geometry, not its floor material. Resolve the
// underlying soil from the surrounding dry ground before compiling edges.
export function groundSurface(map,x,y){
 const index=y*map.width+x,kind=map.grid[index];
 if(kind!=='wall'||map.interior||map.gallery)return visualSurface(map,x,y,kind);
 const votes=new Map();
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  if(!dx&&!dy)continue;
  const px=x+dx,py=y+dy;
  if(px<0||py<0||px>=map.width||py>=map.height)continue;
  const other=map.grid[py*map.width+px];
  if(['wall','water','deep','lava','bridge'].includes(other))continue;
  votes.set(other,(votes.get(other)||0)+(dx&&dy?1:2));
 }
 const fallback=map.passageGround?.[index]||({frost:'snow',crag:'rock',volcano:'rock',coast:'sand',marsh:'mud'}[map.id]||'grass');
 const candidates=[...votes].sort((a,b)=>b[1]-a[1]||Number(b[0]===fallback)-Number(a[0]===fallback));
 return visualSurface(map,x,y,candidates[0]?.[0]||fallback);
}

// Read one tile outside the rectangle so transition quadrants match even when
// adjacent fragments are requested out of order.
export function compileLayoutFragment(map,{x=0,y=0,width=map.width,height=map.height}={}){
 const size=width*height,base=new Uint16Array(size),overlays=new Uint16Array(size*8),surfaces=new Array(size),junctions=new Array(size*4);
 overlays.fill(EMPTY_TILE);
 const left=Math.max(0,x-1),top=Math.max(0,y-1),right=Math.min(map.width,x+width+1),bottom=Math.min(map.height,y+height+1);
 const stride=right-left,halo=new Array(stride*(bottom-top));
 for(let py=top;py<bottom;py++)for(let px=left;px<right;px++)
  halo[(py-top)*stride+px-left]=groundSurface(map,px,py);
 const at=(px,py)=>px<left||px>=right||py<top||py>=bottom?undefined:halo[(py-top)*stride+px-left];
 for(let row=0;row<height;row++){
  const py=y+row,rng=random(map.seed,py*map.width+x);
  for(let col=0;col<width;col++){
   const px=x+col,i=row*width+col,kind=map.grid[py*map.width+px],surface=at(px,py);
   const variant=Math.floor(rng.next()*(data.metatiles[surface]?.length||4));
   surfaces[i]=surface;
   if(map.interior&&kind==='wall'){
    const column=px===0?0:px===map.width-1?2:1,band=py===0?0:py===map.height-1?2:1;
    base[i]=metatileId('interiorwall',band*3+column);
   }else base[i]=metatileId(surface,variant);
   if(!map.interior){
    const nearby=(dx,dy)=>at(px+dx,py+dy);
    transitionsAt(nearby,surface,overlays,i);
    if(!map.gallery)for(let q=0;q<4;q++)junctions[i*4+q]=softJunction(nearby,surface,q);
   }
  }
 }
 return {x,y,width,height,base,overlays,surfaces,junctions};
}

export function compileLayout(map){
 const result=compileLayoutFragment(map),liquid=[];
 const elevation=Uint8Array.from(map.grid,(kind,index)=>{
  if(['water','deep','lava'].includes(kind))liquid.push(index);
  return kind==='bridge'?1:0;
 });
 return {...result,collision:collisionGrid(map),elevation,liquid};
}

export function lazyLayout(map){
 let full, collision;
 const fragments=new Map(), columns=Math.ceil(map.width/RENDER_TILES);
 const getFull=()=>full??=compileLayout(map);
 return {width:map.width,height:map.height,
  collisionAt(x,y){
   if(x<0||y<0||x>=map.width||y>=map.height)return 1;
   if(collision)return collision[y*map.width+x];
   const col=Math.floor(x/RENDER_TILES),row=Math.floor(y/RENDER_TILES),key=row*columns+col;
   const left=col*RENDER_TILES,top=row*RENDER_TILES;
   let cells=fragments.get(key);
   if(!cells){
    cells=new Uint8Array(RENDER_TILES*RENDER_TILES);
    for(let py=top;py<Math.min(top+RENDER_TILES,map.height);py++){
     for(let px=left;px<Math.min(left+RENDER_TILES,map.width);px++){
      const index=py*map.width+px;
      cells[(py-top)*RENDER_TILES+px-left]=map.grid[index]==='wall'||map.blocked?.[index]?1:0;
     }
    }
    fragments.set(key,cells);
   }
   return cells[(y-top)*RENDER_TILES+x-left];
  },
  get collision(){
   if(!collision){collision=full?.collision??collisionGrid(map);fragments.clear();}
   return collision;
  },
  get collisionFragmentCount(){return fragments.size;},
  fragment(rect){return compileLayoutFragment(map,rect);},
  get base(){return getFull().base;},
  get overlays(){return getFull().overlays;},
  get surfaces(){return getFull().surfaces;},
  get junctions(){return getFull().junctions;},
  get elevation(){return getFull().elevation;},
  get liquid(){return getFull().liquid;}
 };
}
