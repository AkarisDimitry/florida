import {mesh,box,rings,roof} from './low-poly.js';

function door(m,x,y,w,h,z=0){
 const layer=m.layer;m.layer=Math.max(layer,2);
 box(m,x,y,w+2,1.2,z,h+1.5,'trim');
 m.layer++;box(m,x,y+.35,w,.6,z+.45,h-.45,'dark');
 m.layer++;box(m,x,y+.8,w*.76,.45,z+.5,h*.85,'wood');
 m.layer++;box(m,x+w*.24,y+1.15,.65,.45,z+h*.42,.65,'gold');
 m.layer=layer;
}
function window(m,x,y,w,h,z){
 const layer=m.layer;m.layer=Math.max(layer,2);
 box(m,x,y,w+1.5,.7,z-.65,h+1.3,'trim');
 m.layer++;box(m,x,y+.35,w,.5,z,h,'glass');
 m.layer++;box(m,x,y+.72,.65,.45,z,h,'trim');
 box(m,x,y+.74,w,.45,z+h*.49,.65,'trim');
 box(m,x,y+1,w+2,1.3,z-.8,.75,'stone');
 m.layer=layer;
}
function porch(m,w,d,h){
 const layer=m.layer;m.layer=8;
 const span=w*.58,F=2;
 box(m,0,F,span+2,4,0,1,'stone');
 for(const x of [-span/2,span/2])box(m,x,F,1.6,1.6,1,h*.65,'trim');
 box(m,0,F+.6,span+4,5,h*.65+1,.9,'roof');
 m.layer=layer;
}
function vent(m,x,y,z){
 const layer=m.layer;m.layer=7;
 box(m,x,y,5,5,z,4,'metal');
 box(m,x,y+.4,5.5,5.5,z+4,.8,'trim');
 for(let i=-1;i<=1;i++)box(m,x+i*1.35,y+.55,.5,.5,z+.8,2.4,'dark');
 m.layer=layer;
}
function chimney(m,x,y,z){
 const layer=m.layer;m.layer=7;
 box(m,x,y,4.5,5,z,7,'stone');
 box(m,x,y+.4,5.5,5.8,z+6,1.4,'trim');
 box(m,x,y-.5,2.6,2.6,z+7,.4,'dark');
 m.layer=layer;
}
function battlements(m,w,d,h){
 const layer=m.layer;m.layer=7;
 box(m,0,0,w+1,d+1,h-1,1.5,'trim');
 for(const y of [0,-d+3])for(let x=-w/2+3;x<=w/2-2;x+=7)box(m,x,y,3.5,3,h+.5,4,'stone');
 for(const x of [-w/2+1,w/2-1])for(let y=-d+6;y<-4;y+=7)box(m,x,y,3,3.5,h+.5,4,'stone');
 m.layer=layer;
}
// Regional details share the wall, foundation and roof modules of the main
// structure and stay inside its collision footprint.
export const REGIONAL_BUILDINGS={
 residence(m,{w,h}){
  for(const x of [-w*.32,w*.32]){
   box(m,x,.6,8,2,3,3,'wood');
   box(m,x,.6,6,1.2,6,1,'sign');
  }
  box(m,0,0,11,2,h*.69,1.5,'trim');
 },
 inn(m,{w,h}){
  box(m,-w*.30,1,1,1,h*.42,6,'wood');
  box(m,-w*.22,1.6,8,1,h*.51,4,'sign');
  box(m,0,-2,w*.52,1,h-2,1.1,'wood');
 },
 herbalist(m,{w,h}){
  for(const x of [-w*.33,w*.33]){
   box(m,x,0,7,1.5,h*.19,2,'wood');
   for(let j=-1;j<=1;j++)box(m,x+j*2,.4,1.3,1,h*.19+2,4+j*.7,'sign');
  }
 },
 greenhouse(m,{w,d,h}){
  for(let i=-2;i<=2;i++){
   const x=i*w*.115;
   box(m,x,-d*.58,w*.12,d*.38,h,2+3*(2-Math.abs(i)),'glass');
   box(m,x+w*.05,-d*.58,1,d*.38,h+2+3*(2-Math.abs(i)),.7,'trim');
  }
 },
 dockhouse(m,{w,h}){
  for(const x of [-w*.44,w*.44])box(m,x,-.2,1.6,1.5,0,h*.63,'wood');
  for(let i=0;i<3;i++)box(m,w*.29,.2,1,2,3+i*2,1.2,'gold');
  box(m,-w*.31,1,6,1.4,2,3,'wood');
 },
 market(m,{w,h}){
  const width=w*.78;
  for(let i=0;i<7;i++)box(m,(i-3)*width/7,1,width/7,3,h*.56,1.3,i%2?'cloth':'trim');
  box(m,-w*.33,.4,7,2,2,3.5,'wood');
  box(m,w*.32,.4,7,2,2,3.5,'wood');
 },
 forge(m,{w,d,h}){
  chimney(m,-w*.29,-d*.56,h+2);
  box(m,-w*.29,-d*.56,7,6,h+1,2,'stone');
  box(m,w*.29,1,6,2,2,4,'metal');
  box(m,w*.29,1,3,1,6,2,'gold');
 },
 workshop(m,{w,h}){
  box(m,0,.65,15,2,h*.64,2,'wood');
  for(let i=-2;i<=2;i++)box(m,i*2.6,.8,.7,.8,h*.64+2,2,'gold');
  box(m,-w*.32,.5,7,3,1,3,'wood');
 },
 power(m,{w,d,h}){
  for(const x of [-w*.31,w*.31]){
   rings(m,x,-d*.38,[[h*.28,2.3,2.3],[h*.57,2.3,2.3],[h*.65,1.4,1.4]],'metal',6);
   box(m,x,-d*.36,5,1,h*.37,1,'gold');
  }
  box(m,0,1,5,1,h*.63,3,'red');
 },
 storage(m,{w,h}){
  for(const x of [-w*.29,w*.29]){
   box(m,x,.5,8,2,2,6,'wood');
   box(m,x,1,8,1,4,1,'trim');
  }
  box(m,0,.5,10,1,h*.62,2,'metal');
 },
 observatory(m,{w,d,h,r}){
  const z=h+r*.65;
  rings(m,0,-d*.46,[[z,w*.24,d*.22],[z+3,w*.22,d*.20],[z+7,w*.12,d*.13],[z+9,1,1]],'metal',8);
  box(m,0,-d*.31,1.4,d*.26,z+4,1.7,'glassLight');
  box(m,0,-d*.19,2.4,1.2,z+3.8,2.2,'metal');
 },
 archive(m,{w,h}){
  for(const x of [-w*.30,w*.30]){
   box(m,x,.6,8,1.3,h*.27,1.6,'wood');
   for(let i=0;i<3;i++)box(m,x+i*2-2,1,.9,.8,h*.27+1.5,3,i===1?'book2':'book1');
  }
  box(m,0,1,14,1,h*.63,3.5,'sign');
 }
};
export function regionalBuildingMesh(profile,style,kind,room){
 const model=buildingMesh(profile,style,kind);
 const detail=Object.hasOwn(REGIONAL_BUILDINGS,room)?REGIONAL_BUILDINGS[room]:null;
 if(detail){model.layer=10;detail(model,style);}
 return model;
}
export function buildingProfile(kind,asset=''){
 const name=kind==='environment-building'?asset:kind;
 if(/igloo/.test(name))return 'dome';
 if(/round-cabin/.test(name))return 'round';
 if(/tower/.test(name))return 'tower';
 if(/fort/.test(name))return 'fort';
 if(/shrine|ruin-gate/.test(name))return 'shrine';
 if(/tent|camp|shelter/.test(name))return 'tent';
 if(/lab/.test(name))return 'lab';
 if(/warehouse/.test(name))return 'warehouse';
 if(/shop/.test(name))return 'shop';
 if(/inn/.test(name))return 'inn';
 if(/adobe|sand-lodge|adobe-corner/.test(name))return 'adobe';
 if(/collector|workbench/.test(name))return 'utility';
 return 'cottage';
}
export function buildingMesh(profile,s,kind){
 const m=mesh(),{w,d,h,r}=s;
 if(profile==='dome'){
  rings(m,0,-d*.53,[[0,w*.45,d*.45],[h*.22,w*.48,d*.47],[h*.58,w*.42,d*.40],[h*.88,w*.28,d*.29],[h+r*.25,1,1]],'wall',10);
  rings(m,0,-d*.12,[[0,w*.17,d*.18],[4,w*.17,d*.18],[8,w*.12,d*.16],[10,1,1]],'roof',8);
  door(m,0,1,w*.19,6);return m;
 }
 if(profile==='tower'||profile==='round'){
  const sides=profile==='round'?10:8;
  rings(m,0,-d/2,[[0,w*.48,d*.48],[3,w*.49,d*.49],[4,w*.43,d*.43],[h-3,w*.42,d*.42],[h,w*.47,d*.47]],'wall',sides);
  m.layer=6;rings(m,0,-d/2,[[h,w*.51,d*.51],[h+2,w*.49,d*.49],[h+r,1,1]],'roof',sides);
  m.layer=1;rings(m,0,-d/2,[[h*.45,w*.45,d*.45],[h*.45+1.2,w*.45,d*.45]],'trim',sides);
  door(m,0,-d*.09,w*.19,h*.33);
  window(m,0,-d*.09,w*.21,h*.18,h*.58);
  m.layer=7;if(profile==='round')chimney(m,w*.22,-d*.65,h+r*.35);else box(m,0,-d/2,1.2,1.2,h+r,4,'metal');
  return m;
 }
 if(profile==='tent'){
  box(m,0,0,w,d,0,1.3,'foundation');
  roof(m,0,0,w,d,2,Math.max(10,h+r-2),'cloth');
  box(m,0,.4,w*.31,1.1,0,Math.max(5,h*.7),'dark');
  for(const x of [-w*.37,w*.37])box(m,x,.4,1,1,0,4,'wood');
  roof(m,0,1,w*.42,5,5,5,'roof',true);
  return m;
 }
 if(profile==='shrine'){
  box(m,0,0,w,d,0,2,'stone');
  box(m,0,2,w*.55,4,0,1,'stone');
  for(const x of [-w*.38,w*.38])for(const y of [-3,-d+5]){
   box(m,x,y,5,5,2,2,'trim');rings(m,x,y-2,[[4,2,2],[h-2,1.5,1.5],[h,2.3,2.3]],'wall',6);
  }
  box(m,0,-d+4,w*.46,7,2,h-2,'dark');
  box(m,0,0,w,d,h,2,'trim');
  roof(m,0,.4,w+1,d+1,h+2,r*.65,'roof',true);
  return m;
 }
 if(profile==='utility'){
  box(m,0,0,w,d,0,2,'foundation');for(const x of [-w*.36,w*.36])for(const y of [-2,-d+3])box(m,x,y,2,2,2,h-1,'wood');
  box(m,0,0,w,d,h,2,'roof',{top:'roof'});
  box(m,0,-2,w*.55,d*.55,2,h*.55,'metal');
  vent(m,0,-d*.35,h+2);return m;
 }
 box(m,0,0,w,d,0,2,'foundation');
 box(m,0,-.6,w-1,d-1,2,h-2,'wall');
 box(m,0,0,w,d, h-1,1.5,'trim');
 const z=Math.max(4,h*.38),windowH=Math.min(7,h*.28),doorH=Math.min(12,h*.62);
 door(m,0,0,profile==='warehouse'?w*.42:w*.22,doorH);
 for(const x of [-w*.31,w*.31])window(m,x,0,w*.20,windowH,z);
 m.layer=6;
 if(profile==='fort'||profile==='adobe'||profile==='lab'||profile==='shop'){
  box(m,0,.3,w+.6,d+.6,h,2,'roof',{top:'roof'});
  if(profile==='fort'){
   battlements(m,w,d,h+2);m.layer=8;box(m,-w*.26,-d*.52,w*.32,d*.44,h+2,6,'stone');box(m,-w*.26,-d*.52,w*.34,d*.46,h+8,1.4,'trim');
  }else if(profile==='adobe'){
   box(m,-w*.21,-d*.26,w*.42,d*.62,h+2,5,'wall');
   box(m,-w*.21,-d*.26,w*.43,d*.64,h+7,1.3,'trim');
  }else if(profile==='lab'){
   vent(m,-w*.28,-d*.24,h+2);vent(m,w*.27,-d*.64,h+2);
   box(m,0,-d*.45,w*.34,d*.40,h+2,1.2,'glass');
   box(m,w*.27,-d*.43,1,1,h+7,6,'metal');box(m,w*.27,-d*.43,5,1,h+12,1,'metal');
   box(m,0,2,w*.50,4,doorH+1,1.2,'metal');
  }else{
   const span=w*.85,strip=span/7;
   for(let i=0;i<7;i++)box(m,-span/2+strip*(i+.5),3,strip,5,doorH+2,1.3,i%2?'cloth':'trim');
   box(m,0,3,w*.46,1,doorH+4,2,'sign');
  }
 }else{
  roof(m,0,0,w,d,h,r,'roof',profile==='inn', 'roof');
  if(profile==='warehouse')vent(m,w*.22,-d*.5,h+r*.55);
  else{
   chimney(m,w*.28,-d*.66,h+r*.4);
   if(profile==='inn'){
    box(m,0,-d*.16,w*.26,d*.30,h+r*.25,5,'wall');
    roof(m,0,-d*.14,w*.30,d*.34,h+r*.25+5,4,'roof',true);
    window(m,0,-d*.12,5,3,h+r*.25+1.5);
   }
   porch(m,w,d,h);
  }
  if(kind==='clinic'){
   m.layer=9;box(m,0,2,w*.14,1,doorH+6,5,'trim');
   box(m,0,2.5,1.3,.4,doorH+6.4,4.2,'red');
   box(m,0,2.6,4,.4,doorH+7.8,1.3,'red');
  }
 }
 return m;
}

export function furnitureProfile(kind,asset=''){
 if(/bed/.test(asset)||kind==='bed')return 'bed';
 if(/cabinet|cupboard|drawer/.test(asset))return 'cabinet';
 if(/shelf/.test(asset)||kind==='shelf')return 'shelf';
 if(/chair|stool/.test(asset))return 'chair';
 if(/terminal|console|panel/.test(asset)||kind==='console')return 'console';
 if(/counter/.test(asset)||kind==='counter')return 'counter';
 if(/table|desk/.test(asset)||kind==='desk')return 'desk';
 if(/chest|crate/.test(asset)||kind==='crate')return 'crate';
 if(kind==='pillar'||/pillar/.test(asset))return 'pillar';
 if(/stove/.test(asset))return 'stove';
 if(/lamp/.test(asset))return 'lamp';
 return null;
}
function legs(m,w,d,h,role='wood'){
 for(const x of [-w/2+1.7,w/2-1.7])for(const y of [-1.7,-d+3.1])box(m,x,y,1.5,1.5,0,h,role);
}
export function furnitureMesh(profile,s){
 const m=mesh(),{w,d,h}=s;
 if(profile==='bed'){
  legs(m,w,d,3);box(m,0,0,w,d,2,2,'wood');
  box(m,0,-.8,w-1.2,d-1.6,4,2,'linen');
  box(m,0,-1,w-1.8,d*.62,6,1.2,'cloth');
  box(m,0,-d*.28,w-1.8,.8,7.2,.25,'linen');
  for(const x of [-w*.25,w*.25])box(m,x,-1.5,.4,d*.54,7.2,.15,'cloth');
  box(m,0,-d+7,w*.68,5,6,1.3,'linen');
  box(m,0,-d+7,w*.58,4,7.3,.35,'linen');
  box(m,0,-d+2,w,1.5,2,8,'wood');box(m,0,0,w,1.1,2,3.5,'wood');
 }else if(profile==='shelf'||profile==='cabinet'){
  box(m,0,-d+1,w,1,0,h,'wood');
  for(const x of [-w/2+1,w/2-1])box(m,x,0,2,d,0,h,'wood');
  for(const z of [0,h*.33,h*.66,h-1])box(m,0,0,w,d,z,1,'trim');
  if(profile==='cabinet'){
   for(const x of [-w*.23,w*.23]){
    box(m,x,.5,w*.44,.7,1,h-2,'wood',{front:'front'});
    box(m,x*.35,1.1,.6,.5,h*.5,2,'gold');
   }
  }else{
   for(const z of [1,h*.33+1,h*.66+1])for(let i=0;i<4;i++){
    const x=-w*.32+i*w*.20,role=['book1','book2','book3','book4'][i];
    box(m,x,-1.2,Math.max(1.5,w*.15),Math.max(2,d*.58),z,h*.22*(i%2?1:.85),role);
   }
  }
 }else if(profile==='desk'||profile==='chair'){
  const H=profile==='chair'?6:h-1;
  legs(m,w,d,H);
  box(m,0,0,w,d,H,1.2,'wood');
  for(const y of [-d*.3,-d*.65])box(m,0,y,w-.5,.3,H+1.2,.08,'trim');
  if(profile==='chair'){
   for(const x of [-w*.36,w*.36])box(m,x,-d+1.5,1.4,1.5,H,H,'wood');
   box(m,0,-d+1.8,w,1.5,H*1.6,2.5,'wood');
  }else{
   box(m,w*.28,-.4,w*.32,d*.65,H-3,3,'wood');box(m,w*.28,.3,2,.5,H-1.8,.6,'gold');
  }
 }else if(profile==='counter'){
  box(m,0,-.5,w-1,d-1,0,h-1,'wood');box(m,0,0,w,d,h-1,1.5,'trim',{top:'top'});
  for(const x of [-w*.23,w*.23]){box(m,x,0,w*.43,.6,1,h-3,'wall');box(m,x*.45,.55,.6,.4,h*.48,1.5,'gold');}
 }else if(profile==='console'){
  legs(m,w,d,3,'metal');box(m,0,0,w,d,3,3,'metal');box(m,0,-d*.32,w*.78,d*.55,6,7,'dark');
  box(m,0,-d*.28,w*.64,.5,7,4.8,'glass');box(m,0,-d*.26,w*.38,.3,10.2,.7,'glassLight');
  for(const x of [-w*.3,0,w*.3])box(m,x,-.7,1.4,1.4,6,.6,'red');
 }else if(profile==='crate'){
  box(m,0,0,w,d,0,h-1,'wood');box(m,0,.3,w+.4,d+.4,h-1,1.3,'trim',{top:'top'});
  for(const x of [-w*.3,w*.3])box(m,x,.55,1.2,.65,0,h-1,'trim');
  box(m,0,.7,w,.7,2,.8,'trim');box(m,0,.7,w,.7,h-3,.8,'trim');
 }else if(profile==='pillar'){
  rings(m,0,-d/2,[[0,w*.49,d*.49],[2,w*.49,d*.49],[3,w*.34,d*.34],[h-3,w*.34,d*.34],[h-2,w*.48,d*.48],[h,w*.48,d*.48]],'stone',8);
 }else if(profile==='stove'){
  box(m,0,0,w,d,0,h,'metal');box(m,0,.3,w*.62,.8,2,h*.5,'dark');
  for(const x of [-w*.23,w*.23])rings(m,x,-d*.5,[[h,2,2],[h+.65,2,2]],'dark',8);
 }else if(profile==='lamp'){
  rings(m,0,-d/2,[[0,w*.34,d*.34],[1.5,w*.34,d*.34]],'metal',8);
  rings(m,0,-d/2,[[1,.7,.7],[h-4,.7,.7]],'metal',6);
  rings(m,0,-d/2,[[h-5,w*.43,d*.43],[h,w*.21,d*.21]],'linen',8);
 }
 return m;
}

export function outdoorFurnitureMesh(kind){
 const m=mesh();
 if(kind==='bench'){
  for(const x of [-6,6])for(const y of [-1.7,-6.1])box(m,x,y,1.5,1.5,0,7,'metal');
  for(const y of [-.5,-3.1,-5.7])box(m,0,y,16,2.2,7,.85,'wood');
  for(const x of [-6,6]){
   box(m,x,-6.3,1.3,1.4,7,7,'metal');
   box(m,x,-.6,1,6.5,10.3,1.1,'wood');
   box(m,x,-.6,1.1,1.1,7,3.5,'metal');
  }
  for(const z of [10,13])box(m,0,-6.3,16,1.2,z,1.8,'wood');
 }else if(kind==='fence'){
  for(const y of [-10,4]){
   box(m,0,y,2.6,2.6,0,12,'wood');
   rings(m,0,y-1.3,[[12,1.8,1.8],[13.5,.85,.85]],'trim',4);
  }
  for(const z of [4,8.7])box(m,0,3,1.8,14,z,1.9,'wood');
 }else return null;
 return m;
}

// Rotate footprints and normals with the actual geometry at the same anchor.
export function rotateMesh(model,angle,axes=[0,1],pivot=[0,0,0]){
 const cos=Math.cos(angle),sin=Math.sin(angle),[a,b]=axes;
 const rotate=vertex=>{
  const v=[...vertex],x=v[a]-pivot[a],y=v[b]-pivot[b];
  v[a]=pivot[a]+x*cos-y*sin;v[b]=pivot[b]+x*sin+y*cos;
  return v;
 };
 return {...model,faces:model.faces.map(f=>({...f,vertices:f.vertices.map(rotate)})),
  parts:model.parts.map(p=>({vertices:p.vertices.map(rotate),footprint:p.footprint.map(rotate)}))};
}
export function passageMesh(direction=0){
 const m=mesh();
 for(const x of [-15,15]){
  box(m,x,6,8,22,0,3,'foundation');
  box(m,x,5,7,20,3,22,'stone');
  box(m,x,6,9,22,24,3,'trim');
 }
 // Stepped voussoirs over a deep, unlit bend. The rear surface is opaque.
 for(let i=0;i<5;i++)box(m,(i-2)*6,5,6.4,20,25+(2-Math.abs(i))*3,8,'stone');
 box(m,-2,-8,24,3,0,34,'dark');
 // Asymmetric rock shoulders blend the masonry into the terrain. The second
 // mass overlaps the opening from the exterior, independent of facing.
 rings(m,-16,-9,[[0,8,9],[9,7,8],[19,6,8],[27,3,5],[29,1,2]],'stone',7);
 rings(m,16,-10,[[0,8,9],[8,8,8],[16,7,7],[23,4,5],[25,2,2]],'stone',7);
 box(m,4,-12,30,7,30,7,'stone');
 for(const [x,y,z] of [[-17,-7,23],[-11,-8,26],[14,-7,19],[18,-10,22]])
  box(m,x,y,4,3,z,.7,'sign');
 box(m,0,6,23,20,0,.5,'foundation');
 return rotateMesh(m,(direction+2)*Math.PI/4);
}
export function millMesh(kind){
 const m=mesh();
 if(kind==='windmill'){
  rings(m,0,-10,[[0,14,13],[2,14,13],[4,12,11]],'foundation');
  rings(m,0,-10,[[4,12,11],[13,11.4,10.4],[23,10.4,9.4],[33,9.3,8.5],[35,10,9]],'stone');
  rings(m,0,-10,[[35,11,10],[37,11,10],[42,6,5.5],[48,1,1]],'roof');
  rings(m,0,-10,[[33.5,10.1,9.2],[35,10.1,9.2]],'wood');
  box(m,0,2.5,11,4,0,1,'foundation');
  door(m,0,1,6,10);
  window(m,0,-.5,4,5.8,18);
  box(m,0,1,5.6,3,28,4.5,'wood');
 }else{
  box(m,-4,3,26,22,0,3,'foundation');
  box(m,-4,2,24,20,3,18,'wall');roof(m,-4,3,28,22,21,10,'roof');
  door(m,-8,3,6,10);window(m,1,3,4,5,12);
  box(m,10,3,5,7,0,5,'stone');
 }
 return m;
}
export function millRotor(kind,phase){
 const m=mesh(),wind=kind==='windmill';
 const x=wind?0:13,y=wind?5:5,z=wind?32:10;
 box(m,x,y+.8,wind?4:5,4,z-2,4,'metal');
 const count=wind?4:8;
 for(let i=0;i<count;i++){
  const arm=mesh();
  box(arm,x,y,wind?1.55:1.2,1.6,z,wind?18:9,'wood');
  if(wind){
   box(arm,x+1.7,y+.4,4.2,1,z+6,11,'linen');
   box(arm,x+3.8,y+.8,.75,.8,z+6,11,'wood');
   for(const offset of [6,11,16])box(arm,x+1.7,y+.92,4.8,.65,z+offset,.72,'wood');
  }else box(arm,x,y+.3,4.5,2,z+8,2,'wood');
  const rotated=rotateMesh(arm,phase+i*Math.PI*2/count,[0,2],[x,y,z]);
  m.faces.push(...rotated.faces);m.parts.push(...rotated.parts);
 }
 return m;
}

// Open-frame agricultural sorter. The cylindrical sieve rotates about its
// horizontal shaft, while the hopper, feet and discharge chute stay anchored.
export function sorterMesh(kind,phase=0){
 const m=mesh(),grain=kind==='seed-sorter';
 for(const x of [-9,9])for(const y of [-1,-12]){
  box(m,x,y,3.5,3.5,0,2,'metal');
  box(m,x,y-.3,2.6,2.6,2,11,'wood');
 }
 for(const x of [-9,9])box(m,x,-.5,3,13,5,2,'wood');
 box(m,0,-2,21,13,11,2,'wood');
 box(m,0,-2,18,10,13,1.2,'dark');
 const drum=mesh();
 rings(drum,0,-7,[[0,4,4],[1,4.7,4.7],[15,4.7,4.7],[16,4,4]],grain?'gold':'metal',10);
 for(let i=0;i<8;i++){
  const rib=mesh();box(rib,0,-2.25,1.05,1.4,1,14,grain?'wood':'dark');
  const angled=rotateMesh(rib,i*Math.PI/4+phase,[0,1],[0,-7,0]);
  drum.faces.push(...angled.faces);drum.parts.push(...angled.parts);
 }
 const horizontal=rotateMesh(drum,Math.PI/2,[2,0]);
 const shift=v=>[v[0]-8,v[1],v[2]+19];
 m.faces.push(...horizontal.faces.map(f=>({...f,vertices:f.vertices.map(shift)})));
 m.parts.push(...horizontal.parts.map(p=>({vertices:p.vertices.map(shift),footprint:[]})));
 for(const x of [-10,10])box(m,x,-3,2.5,8,13,8,'metal');
 box(m,0,-10,9,7,23,4,'wood');
 for(const x of [-4,4])box(m,x,-10,1.2,7,27,3,'trim');
 for(const y of [-10,-16])box(m,0,y,9,1.2,27,3,'trim');
 box(m,0,-11,6,4,27,.4,'gold');
 box(m,0,2,11,6,9,1.4,'metal');
 for(const x of [-5,5])box(m,x,2,1,6,10.4,2.4,'metal');
 box(m,11,-5,3,2,18,2,'metal');
 const handle=mesh();box(handle,11,-5,1.6,1.6,19,4,'metal');box(handle,13,-5,4,2,23,1.6,'wood');
 const crank=rotateMesh(handle,phase,[1,2],[11,-5,19]);
 m.faces.push(...crank.faces);m.parts.push(...crank.parts.map(p=>({...p,footprint:[]})));
 return m;
}
