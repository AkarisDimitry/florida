// Reusable native-scale meshes for the 2.5D camera. Parts are closed convex
// volumes; each has its own footprint, surface normals and projected shadow.
import {face,texturedFace,convexHull} from './scene3d.js';

export function mesh(){return {faces:[],parts:[],layer:0};}
function surface(model,vertices,role,shade=1,texture=null){model.faces.push({vertices,role,shade,texture,layer:model.layer});}
function part(model,vertices,footprint=[]){model.parts.push({vertices,footprint});}
export function box(model,x,y,w,d,z,h,role,texture=null){
 const L=x-w/2,R=x+w/2,B=y-d,F=y,H=z+h;
 const bottom=[[L,B,z],[R,B,z],[R,F,z],[L,F,z]],top=bottom.map(([a,b])=>[a,b,H]);
 surface(model,[top[3],top[2],bottom[2],bottom[3]],role,.96,texture?.front);
 surface(model,[top[1],top[0],bottom[0],bottom[1]],role,.80);
 surface(model,[top[0],top[3],bottom[3],bottom[0]],role,.77);
 surface(model,[top[2],top[1],bottom[1],bottom[2]],role,.84);
 surface(model,top,role,1.10,texture?.top);
 part(model,[...bottom,...top],z===0?bottom:[]);
}
export function rings(model,x,y,levels,role,sides=8){
 const rows=levels.map(([z,rx,ry])=>Array.from({length:sides},(_,i)=>{
  const angle=(i+.5)*Math.PI*2/sides;return [x+Math.cos(angle)*rx,y+Math.sin(angle)*ry,z];
 }));
 for(let j=1;j<rows.length;j++)for(let i=0;i<sides;i++){
  const n=(i+1)%sides,shade=.82+.23*(Math.sin((i+1)*Math.PI*2/sides)+1)/2;
  surface(model,[rows[j][n],rows[j][i],rows[j-1][i],rows[j-1][n]],role,shade);
 }
 surface(model,rows[rows.length-1],role,1.12);
 part(model,rows.flat(),levels[0][0]===0?rows[0]:[]);
}
// Asymmetric convex stone, with an irregular octagonal footprint and a
// fractured crown. All vertices are shared by visible faces and shadows.
export function rockVolume(model,x,y,w,d,h,variant=0){
 const sides=7,angleOffset=variant*.47;
 const points=Array.from({length:sides},(_,i)=>{
  const a=i*2*Math.PI/sides+angleOffset;
  const variation=.84+((i*13+variant*7)%9)/48;
  return [Math.cos(a)*variation,Math.sin(a)*variation];
 });
 const centerY=y-d*.43;
 const base=points.map(([a,b])=>[x+a*w*.40,centerY+b*d*.40,0]);
 const shoulder=points.map(([a,b],i)=>[x+a*w*.50,centerY+b*d*.49,h*(.39+((i*3+variant)%5)*.065)]);
 const crown=points.map(([a,b],i)=>[x+a*w*.27-w*.07,centerY+b*d*.29+d*.02,h*(.80+((i*7+variant)%4)*.055)]);
 for(let i=0;i<sides;i++){
  const n=(i+1)%sides,angle=(i+.5)*2*Math.PI/sides+angleOffset;
  const shade=.79+.21*(1+Math.cos(angle+2.3))/2;
  surface(model,[shoulder[n],shoulder[i],base[i],base[n]],'naturalRock',shade*.90);
  surface(model,[crown[n],crown[i],shoulder[i],shoulder[n]],'naturalRock',shade*1.10);
 }
 // Triangulate the non-planar crown so each facet has a coherent shade.
 const peak=[x-w*.08,centerY-d*.04,h*1.04];
 for(let i=0;i<sides;i++)surface(model,[crown[i],crown[(i+1)%sides],peak],'naturalRock',1.04+(i%3)*.055);
 part(model,[...base,...shoulder,...crown,peak],base);
}
export function roof(model,x,y,w,d,z,r,role,hip=false,texture=null){
 const L=x-w/2,R=x+w/2,B=y-d,F=y,M=(B+F)/2,H=z+r;
 const inset=hip?w*.22:0,l=L+inset,rr=R-inset;
 const base=[[L,B,z],[R,B,z],[R,F,z],[L,F,z]],ridge=[[l,M,H],[rr,M,H]];
 surface(model,[base[0],base[1],ridge[1],ridge[0]],role,.82,texture);
 surface(model,[ridge[0],ridge[1],base[2],base[3]],role,1.07,texture);
 surface(model,[base[0],ridge[0],base[3]],role,.87);
 surface(model,[base[2],ridge[1],base[1]],role,.90);
 part(model,[...base,...ridge]);
 // Ridge cap and eaves are separate pieces of geometry.
 box(model,x,M+.35,Math.max(2,w-2*inset),.7,H-.25,.65,role);
 box(model,x,F,w,.7,z-.25,.8,'trim');
}
function colorShade(hex,factor){
 if(factor===1)return hex;
 const rgb=[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*factor))));
 return '#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('');
}
const materialTextures=new Map();
export function clearMeshTextures(){materialTextures.clear();}
function surfaceTexture(role,color,vertices){
 if(!['wall','stone','foundation','wood','roof','naturalRock'].includes(role)||vertices.length!==4)return null;
 const distance=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
 const w=Math.ceil(distance(vertices[0],vertices[1])),h=Math.ceil(distance(vertices[0],vertices[3]));
 if(w<8||h<7)return null;
 const key=[role,color,w,h].join(':');
 let image=materialTextures.get(key);
 if(image){materialTextures.delete(key);materialTextures.set(key,image);return image;}
 image=document.createElement('canvas');image.width=w;image.height=h;
 const ctx=image.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
 if(role==='naturalRock'){
  // Native-resolution mineral clusters, weathered veins and small fractures.
  const noise=(x,y)=>((Math.imul(x+19,374761393)^Math.imul(y+11,668265263))>>>0)%101/100;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const grain=noise(x,y),cluster=noise(Math.floor(x/3),Math.floor(y/3));
   const vein=Math.abs(x/w-.55-(y/h-.5)*.37-Math.sin(y*.8)*.07)<.045;
   const shade=vein?.74:cluster>.72?1.13:cluster<.24?.84:grain>.7?1.05:.98;
   ctx.fillStyle=colorShade(color,shade);ctx.fillRect(x,y,1,1);
  }
 }else if(role==='wood'){
  for(let x=3;x<w;x+=5){ctx.fillStyle=colorShade(color,.91);ctx.fillRect(x,0,1,h);}
  for(let y=2;y<h;y+=6){ctx.fillStyle=colorShade(color,1.06);ctx.fillRect((y*7)%w,y,Math.min(3,w),1);}
 }else{
  const course=role==='roof'?3:5,brick=role==='roof'?5:9;
  for(let y=course;y<h;y+=course){
   ctx.fillStyle=colorShade(color,.89);ctx.fillRect(0,y,w,1);
   ctx.fillStyle=colorShade(color,1.05);ctx.fillRect(0,y+1,w,1);
   ctx.fillStyle=colorShade(color,.90);
   for(let x=(Math.floor(y/course)%2)*Math.floor(brick/2);x<w;x+=brick)ctx.fillRect(x,y+1,1,course-1);
  }
 }
 materialTextures.set(key,image);if(materialTextures.size>384)materialTextures.delete(materialTextures.keys().next().value);
 return image;
}
export function drawMesh(ctx,camera,model,x,y,palette,textures={}){
 const visible=[];
 for(const f of model.faces){
  const vertices=f.vertices.map(([a,b,c])=>[a+x,b+y,c]);
  const projected=vertices.map(v=>camera.project(...v));
  let area=0;for(let i=0;i<projected.length;i++){const a=projected[i],b=projected[(i+1)%projected.length];area+=a.x*b.y-b.x*a.y;}
  if(area<=.05)continue;
  visible.push({f,vertices,projected,depth:projected.reduce((sum,p)=>sum+p.depth,0)/projected.length});
 }
 visible.sort((a,b)=>a.f.layer-b.f.layer||b.depth-a.depth);
 ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
 for(const {f,vertices,projected} of visible){
  const fill=colorShade(palette[f.role]||palette.wall||'#b9a283',f.shade);
  ctx.beginPath();projected.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  const tex=f.texture&&textures[f.texture];
  if(tex&&vertices.length===4)texturedFace(ctx,camera,vertices,tex.image,tex.rect,tex.tint);
  else{const material=surfaceTexture(f.role,fill,vertices);if(material)texturedFace(ctx,camera,vertices,material);}
 }
}
export function meshShadow(ctx,camera,model,x,y,light,contact){
 for(const p of model.parts){
  const hull=convexHull(p.vertices.map(([a,b,z])=>[x+a+z*light.dx,y+b+z*light.dy]));
  if(hull.length>=3)face(ctx,camera,hull.map(([a,b])=>[a,b,0]),'#172c28');
  if(contact&&p.footprint.length)face(contact,camera,p.footprint.map(([a,b,z])=>[a+x,b+y,z]),'#172c28');
 }
}
