import data from './tile-data.js';
import {compileLayout,metatileId,EMPTY_TILE} from './tile-layout.js';
import {tileCanvas,drawEdges} from './tiles.js';
import {createView} from './view.js';
import {rockProfile} from './architecture.js';
import {furnitureProfile,REGIONAL_BUILDINGS} from './model-library.js';
import {ENV_ROOMS} from './environment.js';
import {DISTRICTS,makeGatePassage,passageBiome,passageSeedFor,walkGatePassage,passageEntrance} from './campaign.js';

const q=id=>document.getElementById(id);
const canvas=q('map'),view=createView(canvas),category=q('category'),filter=q('filter'),list=q('list'),pageLabel=q('page'),info=q('info');
const groups=new Map();
const overview=[
 ['vegetation','veg-oak-summer-mature'],['vegetation','veg-palm-summer-mature'],['vegetation','veg-pink-maple-spring-mature'],['vegetation','veg-snowtree-winter-mature'],
 ['exterior','exterior-cottage-stone-original'],['exterior','exterior-inn-original'],['exterior','exterior-ice-lodge-original'],['exterior','exterior-adobe-fort-original'],
 ['scenery','scenery-flag-original'],['scenery','scenery-well-original'],['scenery','scenery-covered-cart-original'],['scenery','scenery-fountain-original'],
 ['interior','interior-bed-green-original'],['interior','interior-bookshelf-original'],['interior','interior-glowing-terminal-original'],['interior','interior-work-table-original'],
 ['infrastructure','infrastructure-conveyor-original'],['infrastructure','infrastructure-windmill-original'],['infrastructure','infrastructure-watermill-original'],['effects','effect-leaf'],['effects','effect-ember']
].filter(([,id])=>data.objects[id]).map(([kind,id])=>({kind,id}));
overview.push(...['meadow','snowcrust','slate'].map(material=>({id:material,kind:'terrain',material,variant:0})));
groups.set('overview',overview);
groups.set('ecology comparison',[
 'veg-oak-summer-mature','scenery-fresh-stump-original','scenery-fallen-log-original','infrastructure-windmill-original',
 ...['heather','lupine','sedge','cattail','water-lily','saltbush','marram','kelp','succulent','fireweed','lichen','dwarf-juniper']
  .flatMap(name=>['sprout','young','mature'].map(stage=>'veg-'+name+'-summer-'+stage))
].filter(id=>data.objects[id]).map(id=>({id,kind:id.startsWith('veg-')?'vegetation':id.split('-')[0]})));
for(const [name,assets] of Object.entries(data.environment.catalog))groups.set(name,assets.map(id=>({id,kind:name})));
const included=new Set(Object.values(data.environment.catalog).flat());
groups.set('original prefabs',Object.keys(data.objects).filter(id=>!included.has(id)).map(id=>({id,kind:'original'})));
const baseTextures=[...groups.entries()].filter(([name])=>name!=='overview').flatMap(([,items])=>items.filter(item=>data.objects[item.id]&&!data.objects[item.id].source));
groups.set('base textures',baseTextures);
groups.set('rock models',baseTextures.filter(item=>rockProfile(item.id)));
const originalFurniture=new Set(['bed','shelf','console','pillar','counter','desk','crate']);
groups.set('3D models',baseTextures.filter(item=>rockProfile(item.id)||item.kind==='exterior'||item.kind==='interior'&&furnitureProfile('decor',item.id)||originalFurniture.has(item.id)||['clinic','shop','captain','tower','lab','camp','shelter','collector','workbench','bench','fence'].includes(item.id)).map(item=>originalFurniture.has(item.id)?{...item,kind:'interior'}:item));
groups.set('passage architecture',[
 ...['E','SE','S','SW','W','NW','N','NE'].map((name,direction)=>({id:'Stone passage · '+name,kind:'passage',direction})),
 ...['windmill','watermill'].map(kind=>({id:'infrastructure-'+kind+'-original',kind:'infrastructure'}))
]);
const sectors=DISTRICTS.flat();
groups.set('biome crossings',sectors.slice(0,-1).map((name,edge)=>({
 id:name+' ↔ '+sectors[edge+1],kind:'crossing',edge
})));
groups.set('regional buildings',Object.keys(REGIONAL_BUILDINGS).map(room=>
 ({id:ENV_ROOMS[room].name,asset:'exterior-'+ENV_ROOMS[room].facade+'-original',room,kind:'exterior'})));
groups.set('regional workwear',Object.keys(data.workwear).map(id=>({id,kind:'outfit'})));
groups.set('regional work objects',data.environment.workObjects.map(name=>
 ({id:'scenery-'+name+'-original',kind:'scenery'})
));
groups.set('mechanisms', ['windmill','watermill','bank-pump','ore-winch','conveyor'].map(name=>
 ({id:'infrastructure-'+name+'-original',kind:'infrastructure'})
));
groups.set('forest growth',data.environment.forestProfiles.flatMap(name=>[
 ...['sprout','young','mature','old'].map(stage=>({id:'forest-'+name+'-summer-'+stage,kind:'vegetation'})),
 ...['stump','log'].map(form=>({id:'forest-'+name+'-'+form,kind:'scenery'}))
]));
groups.set('regional portraits',Object.keys(data.objects)
 .filter(id=>id.startsWith('portrait-')).map(id=>({id,kind:'portrait'})));
groups.set('plant growth',data.environment.juvenilePlants.flatMap(name=>
 ['sprout','young','mature'].map(stage=>({id:'veg-'+name+'-summer-'+stage,kind:'vegetation'}))
));
groups.set('biome surfaces',data.ecologySurfaces.flatMap(material=>data.metatiles[material].map((_,variant)=>
 ({id:material+' / '+(variant+1),kind:'terrain',material,variant}))));
groups.set('terrain',Object.entries(data.metatiles).flatMap(([kind,frames])=>frames.map((_,variant)=>({id:kind+' / '+(variant+1),kind:'terrain',material:kind,variant}))));
groups.set('transitions',Object.entries(data.transitions).map(([pair,quadrants])=>{const [material,inner]=pair.split(':');return {id:pair,kind:'transition',material,inner,quadrants};}));
for(const [name,items] of groups){const option=document.createElement('option');option.value=name;option.textContent=name+' ('+items.length+')';category.append(option);}
const PAGE_SIZE=24,TRANSITION_PAGE_SIZE=48;
let page=0,map,entries=[],selected=null,keys=new Set(),last=performance.now(),previewReady=false;
const walker={position:{x:4,y:5}},motion={angle:Math.PI/2,moving:false,running:false};
function transitionPreview(entry){
 const panel=q('transition-inspector');panel.hidden=entry.kind!=='transition';previewReady=false;
 if(panel.hidden||!view.ready())return;
 const preview=q('transition-preview'),ctx=preview.getContext('2d');
 preview.width=6*16;preview.height=4*16;ctx.imageSmoothingEnabled=false;
 const tile=tileCanvas(metatileId(entry.material,0),16,entry.material);
 const overlays=new Uint16Array(8);
 for(const [quadrant,frames] of entry.quadrants.entries())for(const [shape,edge] of frames.entries()){
  const x=shape*16,y=quadrant*16;ctx.drawImage(tile,x,y);
  overlays.fill(EMPTY_TILE);overlays[quadrant*2]=edge;drawEdges(ctx,{overlays},0,x,y);
 }
 q('transition-name').textContent=entry.material+' ↔ '+entry.inner;
 previewReady=true;
}
function placeAtEntrance(east){
 keys.clear();
 walker.position=passageEntrance(east);
 motion.angle=east?Math.PI:0;
}
q('passage-west').onclick=()=>placeAtEntrance(false);
q('passage-east').onclick=()=>placeAtEntrance(true);
function select(entry,teleport=false){
 selected=entry;
 if(entry.kind==='crossing'){
  const west=passageBiome(Math.floor(entry.edge/3)),east=passageBiome(Math.floor((entry.edge+1)/3));
  const hour=Number(q('sun-hour').value),weather=q('sun-weather').value;
  map=makeGatePassage({id:west,sunHour:hour,weather},east,
   {id:'gate-next',passageSeed:passageSeedFor(14581,entry.edge)});
  placeAtEntrance(false);
 }else if(teleport)walker.position={x:entry.x,y:entry.y+1.1};
 map.selectedAsset=entry.id;
 const object=data.objects[entry.id];
 info.textContent=entry.kind==='transition'?entry.material+' ↔ '+entry.inner+' · 24 edge frames · circular sample':entry.id+(object?' · '+object.width*8+' × '+object.height*8+' px · '+(object.frameCount||object.frames?.length||1)+' frame(s)'+(object.source?' · shared palette texture':''):'');
 q('passage-entrances').hidden=entry.kind!=='crossing';
 if(entry.kind==='crossing')info.textContent+=' · Walk with WASD or the arrows';
 transitionPreview(entry);
 for(const button of list.children)button.classList.toggle('active',button.dataset.id===entry.id);
}
function build(){
 const circular=category.value==='transitions',pageSize=circular?TRANSITION_PAGE_SIZE:PAGE_SIZE,columns=circular?8:6,spacing=circular?10:7;
 const width=columns*spacing+2,height=Math.ceil(pageSize/columns)*spacing+3,originX=circular?6:4,originY=circular?6:5;
 const search=filter.value.trim().toLowerCase(),all=groups.get(category.value).filter(item=>item.id.toLowerCase().includes(search)),pages=Math.max(1,Math.ceil(all.length/pageSize));
 page=Math.min(page,pages-1);pageLabel.textContent=(page+1)+' / '+pages+' · '+all.length+(circular?' pairs':'');
 q('previous').disabled=page===0;q('next').disabled=page>=pages-1;
 entries=all.slice(page*pageSize,(page+1)*pageSize).map((item,index)=>({...item,x:originX+(index%columns)*spacing,y:originY+Math.floor(index/columns)*spacing}));
 const interior=category.value==='interior';
 const grid=Array.from({length:width*height},(_,i)=>{const x=i%width,y=Math.floor(i/width);return interior?'woodfloor':x%spacing===0||y%spacing===0?'path':'grass';});
 map={id:'gallery-'+category.value+'-'+page+'-'+search,seed:42,width,height,grid,interior,weather:q('sun-weather').value,sunHour:Number(q('sun-hour').value),shadowDebug:q('shadow-anchors').checked,features:[],objects:[],gallery:true};
 for(const item of entries){
  if(item.kind==='transition'){
   // A circular island of the second material surrounded by the first.
   // The normal game compositor calculates every edge and corner.
   for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++)grid[(item.y+dy)*width+item.x+dx]=dx*dx+dy*dy<=12?item.inner:item.material;
  }else if(item.kind==='terrain'){
   for(let dy=-2;dy<=1;dy++)for(let dx=-2;dx<=2;dx++)grid[(item.y+dy)*width+item.x+dx]=item.material;
  }else if(item.kind==='outfit'){
   map.objects.push({kind:'npc',name:item.id,outfit:item.id,x:item.x,y:item.y,angle:Math.PI/4,moving:true});
  }else if(item.kind==='passage'){
   map.objects.push({kind:'gate',direction:item.direction,x:item.x,y:item.y,name:item.id});
  }else if(item.kind==='exterior'||['clinic','shop','captain','tower','lab','camp','shelter','collector','workbench'].includes(item.id)){
   map.objects.push({kind:item.kind==='exterior'?'environment-building':item.id,asset:item.asset||item.id,room:item.room,x:item.x-.5,y:item.y,name:item.id});
  }else if(item.kind!=='crossing')map.features.push({kind:item.kind==='interior'?'decor':['bench','fence'].includes(item.id)?item.id:'environment',galleryInterior:item.kind==='interior',asset:item.id,x:item.x,y:item.y});
 }
 map.layout=compileLayout(map);
 for(const item of entries){
  if(item.kind==='transition'){
   for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
    const index=(item.y+dy)*width+item.x+dx;
    map.layout.base[index]=metatileId(grid[index],0);
    // Exclude the unrelated outside walkway edge from the sample.
    if(Math.max(Math.abs(dx),Math.abs(dy))===4){
     for(let quadrant=0;quadrant<4;quadrant++){
      const qx=quadrant%2?1:-1,qy=quadrant>=2?1:-1;
      if(Math.abs(dx+qx)>4||Math.abs(dy+qy)>4)map.layout.overlays.fill(EMPTY_TILE,index*8+quadrant*2,index*8+quadrant*2+2);
     }
    }
   }
  }else if(item.kind==='terrain'){
   for(let dy=-2;dy<=1;dy++)for(let dx=-2;dx<=2;dx++){
    const index=(item.y+dy)*width+item.x+dx;
    map.layout.base[index]=metatileId(item.material,item.variant||0);
    map.layout.overlays.fill(EMPTY_TILE,index*8,index*8+8);
   }
  }
 }
 list.replaceChildren();q('catalog').scrollTop=0;selected=null;q('transition-inspector').hidden=true;q('passage-entrances').hidden=true;
 for(const item of entries){
  const button=document.createElement('button');button.textContent=item.kind==='transition'?item.material+' ↔ '+item.inner:item.id;button.dataset.id=item.id;button.onclick=()=>select(item,true);list.append(button);
 }
 walker.position={x:originX,y:originY+1};if(entries.length)select(entries[0]);
}
q('sun-hour').oninput=()=>{const hour=Number(q('sun-hour').value);map.sunHour=hour;q('sun-label').textContent=String(Math.floor(hour)).padStart(2,'0')+':'+String(Math.round(hour%1*60)).padStart(2,'0');};
q('sun-weather').onchange=()=>{map.weather=q('sun-weather').value;};
q('shadow-anchors').onchange=()=>{map.shadowDebug=q('shadow-anchors').checked;};
category.onchange=()=>{page=0;build();};filter.oninput=()=>{page=0;build();};
q('previous').onclick=()=>{page--;build();};q('next').onclick=()=>{page++;build();};
q('in').onclick=()=>view.zoomBy(1.15);q('out').onclick=()=>view.zoomBy(1/1.15);
const directions={w:'up',arrowup:'up',a:'left',arrowleft:'left',s:'down',arrowdown:'down',d:'right',arrowright:'right'};
window.addEventListener('keydown',event=>{if(event.target.matches('input,select'))return;const key=event.key.toLowerCase();if(directions[key]){keys.add(directions[key]);event.preventDefault();}if(key==='+'||key==='=')view.zoomBy(1.15);if(key==='-')view.zoomBy(1/1.15);});
window.addEventListener('keyup',event=>keys.delete(directions[event.key.toLowerCase()]));
window.addEventListener('blur',()=>keys.clear());
for(const button of document.querySelectorAll('[data-dir]')){
 button.onpointerdown=event=>{button.setPointerCapture(event.pointerId);keys.add(button.dataset.dir);};
 button.onpointerup=button.onpointercancel=()=>keys.delete(button.dataset.dir);
}
canvas.addEventListener('click',event=>{if(map.passageTheme)return;const p=view.point(event.clientX,event.clientY);let best=null,distance=4;for(const item of entries){const d=Math.hypot(item.x-p.x,item.y-p.y);if(d<distance){best=item;distance=d;}}if(best)select(best);});
function frame(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 const dx=Number(keys.has('right'))-Number(keys.has('left')),dy=Number(keys.has('down'))-Number(keys.has('up'));
 motion.moving=Boolean(dx||dy);
 if(motion.moving){
  motion.angle=Math.atan2(dy,dx);
  if(map.passageTheme){
   const exit=walkGatePassage(map,walker.position,dx,dy,dt);
   if(exit)walker.position=passageEntrance(exit==='east');
  }else{
   const step=7*dt/Math.hypot(dx,dy);
   walker.position.x=Math.max(1,Math.min(map.width-1,walker.position.x+dx*step));
   walker.position.y=Math.max(1,Math.min(map.height-1,walker.position.y+dy*step));
  }
 }
 if(category.value==='regional workwear'){
  const cycle=Math.floor(now/1000)%24;
  for(const npc of map.objects){
   npc.angle=Math.PI/2+(cycle%8)*Math.PI/4;
   npc.moving=cycle>=8;
   npc.running=cycle>=16;
  }
 }
 view.world(map,walker,now/1000,null,motion);if(selected?.kind==='transition'&&!previewReady&&view.ready())transitionPreview(selected);requestAnimationFrame(frame);
}
build();requestAnimationFrame(frame);
