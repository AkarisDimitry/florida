// A small perspective renderer for textured ground planes and low-poly scenery.
// World coordinates remain in native art pixels; z is a height above the map.
export function makeCamera(width,height,scale,x,y,pitch=56){
 const angle=pitch*Math.PI/180,sin=Math.sin(angle),cos=Math.cos(angle);
 const distance=Math.max(300,height/scale*1.38),focal=distance*scale;
 function project(wx,wy,z=0){
  const dx=wx-x,dy=wy-y,depth=distance-dy*cos-z*sin;
  const factor=focal/Math.max(1,depth);
  return {x:width/2+dx*factor,y:height/2+(dy*sin-z*cos)*factor,scale:factor,depth};
 }
 function unproject(sx,sy,z=0){
  const v=(sy-height/2)/focal;
  const dy=(v*(distance-z*sin)+z*cos)/(sin+v*cos);
  const depth=distance-dy*cos-z*sin;
  return {x:x+(sx-width/2)*depth/focal,y:y+dy};
 }
 function billboard(ctx,wx,wy,z=0){
  const p=project(wx,wy,z),s=p.scale;
  ctx.setTransform(s,0,0,s,Math.round(p.x)-wx*s,Math.round(p.y)-wy*s);
 }
 function ground(ctx,wx,wy,z=0){
  const p=project(wx,wy,z),right=project(wx+1,wy,z),bottom=project(wx,wy+1,z);
  const a=right.x-p.x,b=right.y-p.y,c=bottom.x-p.x,d=bottom.y-p.y;
  ctx.setTransform(a,b,c,d,p.x-a*wx-c*wy,p.y-b*wx-d*wy);
 }
 // A textured plane projected by thin horizontal bands. At pixel-art scale a
 // two-pixel band is narrow enough to preserve perspective without WebGL.
 function plane(ctx,canvas,wx=0,wy=0,z=0){
  ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
  const top=unproject(0,-2,z).y,bottom=unproject(0,height+2,z).y;
  const first=Math.max(0,Math.floor((top-wy)/2)*2),last=Math.min(canvas.height,Math.ceil(bottom-wy));
  for(let row=first;row<last;row+=2){
   const h=Math.min(2,canvas.height-row),a=project(wx,wy+row,z),b=project(wx,wy+row+h,z),mid=project(wx,wy+row+h/2,z);
   const left=Math.floor(mid.x),right=Math.ceil(mid.x+canvas.width*mid.scale),start=Math.floor(a.y),end=Math.ceil(b.y);
   if(end>start&&right>0&&left<width)ctx.drawImage(canvas,0,row,canvas.width,h,left,start,right-left,end-start);
  }
 }
 function visible(wx,wy,extent=80){const p=project(wx,wy);return p.depth>0&&p.x>=-extent*p.scale&&p.x<=width+extent*p.scale&&p.y>=-extent*p.scale&&p.y<=height+extent*p.scale;}
 return {x,y,scale,width,height,project,unproject,billboard,ground,plane,visible};
}

export function face(ctx,camera,vertices,fill){
 const points=vertices.map(([x,y,z])=>camera.project(x,y,z));
 ctx.setTransform(1,0,0,1,0,0);ctx.beginPath();
 points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();
}
function texturedTriangle(ctx,image,source,destination){
 const [a,b,c]=source,[p,q,r]=destination;
 const det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
 if(Math.abs(det)<.001)return;
 const sx=((q.x-p.x)*(c[1]-a[1])-(r.x-p.x)*(b[1]-a[1]))/det;
 const sy=((q.y-p.y)*(c[1]-a[1])-(r.y-p.y)*(b[1]-a[1]))/det;
 const tx=((r.x-p.x)*(b[0]-a[0])-(q.x-p.x)*(c[0]-a[0]))/det;
 const ty=((r.y-p.y)*(b[0]-a[0])-(q.y-p.y)*(c[0]-a[0]))/det;
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.lineTo(r.x,r.y);ctx.closePath();ctx.clip();
 ctx.setTransform(sx,sy,tx,ty,p.x-sx*a[0]-tx*a[1],p.y-sy*a[0]-ty*a[1]);ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0);ctx.restore();
}
// Polygon corners follow the image's top-left, top-right, bottom-right,
// bottom-left order. The planar surface is split into two textured triangles.
export function texturedFace(ctx,camera,vertices,image,rect=[0,0,image.width,image.height],tint=null){
 const [x,y,w,h]=rect,uv=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],points=vertices.map(v=>camera.project(...v));
 texturedTriangle(ctx,image,[uv[0],uv[1],uv[2]],[points[0],points[1],points[2]]);
 texturedTriangle(ctx,image,[uv[0],uv[2],uv[3]],[points[0],points[2],points[3]]);
 if(tint)face(ctx,camera,vertices,tint);
}
// Twelve real minutes represent one complete day in the expedition.
export const dayHour=seconds=>((9+(Number(seconds)||0)/30)%24+24)%24;
export function solarLight(hour,weather='clear',indoors=false){
 if(indoors)return {dx:.36,dy:.28,opacity:.24,softness:.75,contact:.18,ambient:0};
 const phase=(hour-12)*Math.PI/12,altitude=Math.max(0,Math.cos(phase));
 const x=Math.sin(phase),y=.25+.75*altitude,norm=Math.hypot(x,y);
 const length=.27+1.38*(1-altitude);
 const overcast=weather==='rain'||weather==='snow'||weather==='sandstorm',bright=weather==='sun';
 const daylight=Math.min(1,altitude*5);
 return {
  dx:x/norm*length,dy:y/norm*length,
  opacity:(.10+(bright?.27:.23)*daylight)*(overcast?.56:1),
  softness:(overcast?2.1:bright?.25:.45)+1.35*(1-altitude),
  contact:overcast?.13:.19,
  ambient:.13*(1-daylight)
 };
}

// Each cached mask retains the actual opaque pixels of its lowest visible
// band. That foot can be off-centre in a 2D sprite, even after mirroring.
const masks=new WeakMap(),dynamicMasks=new WeakMap(),feet=new WeakMap();
function spriteMask(image,cache){
 const collection=cache?masks:dynamicMasks;
 let mask=collection.get(image);
 if(!mask||!cache){
  if(!mask)mask=document.createElement('canvas');
  if(mask.width!==image.width||mask.height!==image.height){mask.width=image.width;mask.height=image.height;}
  const m=mask.getContext('2d');m.globalCompositeOperation='source-over';m.clearRect(0,0,mask.width,mask.height);m.drawImage(image,0,0);
  m.globalCompositeOperation='source-in';m.fillStyle='#172c28';m.fillRect(0,0,mask.width,mask.height);m.globalCompositeOperation='source-over';
  collection.set(image,mask);
 }
 return mask;
}
export function shadowFootFromPixels(pixels,width,height){
 let foot,top=height,bottom=0,minX=width,maxX=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]>16){
  top=Math.min(top,y);bottom=Math.max(bottom,y+1);minX=Math.min(minX,x);maxX=Math.max(maxX,x+1);
 }
 if(!bottom){foot={left:0,right:width,y:height,band:1,top:0,minX:0,maxX:width};}
 else{
  const band=Math.min(bottom,Math.max(2,Math.ceil(height*.12)));
  let left=width,right=0;
  for(let y=bottom-band;y<bottom;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]>32){
   left=Math.min(left,x);right=Math.max(right,x+1);
  }
  if(right<=left){left=minX;right=maxX;}
  foot={left,right,y:bottom,band,top,minX,maxX};
 }
 return foot;
}
function spriteFoot(image,mask){
 let foot=image.shadowFoot||feet.get(image);if(foot)return foot;
 const {width,height}=mask,pixels=mask.getContext('2d').getImageData(0,0,width,height).data;
 foot=shadowFootFromPixels(pixels,width,height);
 feet.set(image,foot);
 return foot;
}

// A sprite's two lower support points are obtained from the same pixel-snapped
// billboard transform used to draw it. Their inverse projection defines a
// horizontal ground baseline; only height above that line is displaced by light.
export function shadowProjection(camera,x,y,{z=0,scaleX=1,scaleY=1,flip=false,anchorX,anchorY,left,right,baseY,light,roundDraw=true,offsetY=0,castHeightScale=1}){
 const p=camera.project(x,y,z),sign=flip?-1:1;
 const screenX=Math.round(p.x)+(roundDraw?Math.round(x)-x:0)*p.scale;
 const screenY=Math.round(p.y)+(roundDraw?Math.round(y+offsetY)-y:offsetY)*p.scale;
 const atBase=u=>camera.unproject(screenX+(u-anchorX)*scaleX*sign*p.scale,screenY+(baseY-anchorY)*scaleY*p.scale,z);
 const a=atBase(left),b=atBase(right),width=Math.max(1e-6,right-left);
 function point(u,v){
  const t=(u-left)/width,h=(baseY-v)*scaleY*castHeightScale;
  return [a.x+(b.x-a.x)*t+light.dx*h,a.y+(b.y-a.y)*t+light.dy*h,z];
 }
 return {point,anchors:[a,b]};
}
export function prepareSpriteShadow(image){
 if(!image?.width||!image.height)return;
 const source=image.shadowSource||image;
 spriteFoot(source,spriteMask(source,true));
}
export function spriteShadow(ctx,camera,image,x,y,{z=0,scaleX=1,scaleY=1,flip=false,anchorX=image?.width/2,anchorY=image?.height,indoors=false,cache=true,alignBottom=false,light=solarLight(10,'clear',indoors),contact=null,roundDraw=true,offsetY=0,cropTop=0,onAnchors=null,castHeightScale=1,solidContact=false}={}){
 if(!image||!image.width||!image.height)return false;
 const maskSource=image.shadowSource||image,mask=spriteMask(maskSource,cache);
 const fallback={left:0,right:image.width,y:anchorY,band:Math.max(2,Math.min(6,Math.ceil(image.height*.08))),top:cropTop,minX:0,maxX:image.width};
 const foot=alignBottom&&cache?spriteFoot(maskSource,mask):fallback;
 const {point,anchors}=shadowProjection(camera,x,y,{z,scaleX,scaleY,flip,anchorX,anchorY,left:foot.left,right:foot.right,baseY:foot.y,light,roundDraw,offsetY,castHeightScale});
 if(onAnchors)onAnchors(anchors.map(a=>camera.project(a.x,a.y,z)));
 const top=Math.max(0,Math.min(foot.top,foot.y-1)),bottom=Math.min(foot.y,image.height),L=foot.minX,R=foot.maxX;
 if(bottom<=top||R<=L)return false;
 // Split the sheared ground quad into triangles. Its entire bottom edge is
 // fixed, including both supports; the camera projects its top in perspective.
 texturedFace(ctx,camera,[point(L,top),point(R,top),point(R,bottom),point(L,bottom)],mask,[L,top,R-L,bottom-top]);
 if(contact&&solidContact){
  const [a,b]=anchors.map(anchor=>camera.project(anchor.x,anchor.y,z));
  const radius=Math.max(1,Math.abs(b.x-a.x)*.52);
  const depth=Math.max(1,Math.min(radius*.24,a.scale*scaleY*2.4));
  contact.save();contact.setTransform(1,0,0,1,0,0);
  contact.fillStyle='#172c28';contact.beginPath();
  contact.ellipse((a.x+b.x)/2,(a.y+b.y)/2,radius,depth,0,0,Math.PI*2);
  contact.fill();contact.restore();
 }else if(contact){
  const bandTop=Math.max(0,Math.floor(foot.y-foot.band)),rows=Math.min(foot.band,image.height-bandTop);
  if(rows>0){
   const a=point(L,foot.y),b=point(R,foot.y),depth=Math.max(1,rows*.35*scaleY);
   const vertices=[[a[0],a[1]-depth,z],[b[0],b[1]-depth,z],[b[0],b[1]+depth*.65,z],[a[0],a[1]+depth*.65,z]];
   texturedFace(contact,camera,vertices,mask,[L,bandTop,R-L,rows]);
  }
 }
 return true;
}

// Fallen wood lies diagonally on the ground. Its two supports are at the
// lower edge of each end of the cylinder, rather than on a horizontal line.
export function fallenLogFootprint(camera,image,x,y,{z=0,scaleX=1,scaleY=1,flip=false,roundDraw=true}={}){
 const p=camera.project(x,y,z),sign=flip?-1:1;
 const sx=Math.round(p.x)+(roundDraw?Math.round(x)-x:0)*p.scale;
 const sy=Math.round(p.y)+(roundDraw?Math.round(y)-y:0)*p.scale;
 const at=(u,v)=>camera.unproject(sx+(u-image.width/2)*scaleX*sign*p.scale,sy+(v-image.height)*scaleY*p.scale,z);
 const near=at(image.width*7/32,image.height*22/24);
 const far=at(image.width*27/32,image.height*12/24);
 const angle=Math.atan2(far.y-near.y,far.x-near.x),radius=2.4*scaleX;
 const footprint=[];
 for(const [point,start] of [[far,angle-Math.PI/2],[near,angle+Math.PI/2]])for(let i=0;i<=4;i++){
  const direction=start+i*Math.PI/4;
  footprint.push([point.x+Math.cos(direction)*radius,point.y+Math.sin(direction)*radius,z]);
 }
 return {footprint,near,far};
}
export function fallenLogShadow(ctx,camera,image,x,y,options={}){
 if(!image?.width||!image.height)return false;
 const {footprint}=fallenLogFootprint(camera,image,x,y,options);
 const height=3.2*(options.scaleY||1),light=options.light||solarLight(10);
 // A low cylinder casts a short solar projection and a continuous contact
 // shadow along its actual ground axis, including the mirrored orientation.
 castGroundShadow(ctx,camera,footprint,[...footprint,...footprint.map(([a,b,z])=>[a,b,z+height])],light,options.contact);
 return true;
}

// True volumes cast their real footprint and roof/wall vertices, while
// billboards use the masked sprite above. Projected hulls share the light.
export function convexHull(points){
 const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const half=values=>{const hull=[];for(const p of values){while(hull.length>1&&cross(hull[hull.length-2],hull[hull.length-1],p)<=0)hull.pop();hull.push(p);}return hull.slice(0,-1);};
 return [...half(sorted),...half(sorted.reverse())];
}
export function volumeShadow(ctx,camera,x,y,width,depth,height,roof,light,contact,z=0){
 const L=x-width/2,R=x+width/2,B=y-depth,F=y,M=(B+F)/2;
 const footprint=[[L,B,z],[R,B,z],[R,F,z],[L,F,z]];
 const vertices=[...footprint,...footprint.map(([a,b])=>[a,b,z+height]),[L,M,z+height+roof],[R,M,z+height+roof]];
 castGroundShadow(ctx,camera,footprint,vertices,light,contact);
}
export function castGroundShadow(ctx,camera,footprint,vertices,light,contact){
 const z=footprint[0][2];
 const hull=convexHull(vertices.map(([a,b,h])=>[a+(h-z)*light.dx,b+(h-z)*light.dy]));
 face(ctx,camera,hull.map(([a,b])=>[a,b,z]),'#172c28');
 if(contact)face(contact,camera,footprint,'#172c28');
}
export function depthOrder(camera,x,y,z=0){
 return -camera.project(x,y,z).depth;
}
