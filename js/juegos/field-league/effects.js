import {drawRangedShot,drawRangedImpact,drawReactionBurst} from './ranged-effects.js';
import {rangedVisualFor} from './ranged-visuals.js';
import {elementalBurst,elementalTrail,moveVisualProfile,drawTechniqueCue} from './elemental-vfx.js';
import {drawCombatSprite} from './combat-sprites.js';
import {COLORS,moveProfile} from './rules.js';
import {paletteColor} from './palette.js';
const TAU=Math.PI*2;
const px=(ctx,x,y,w,h,color)=>{ctx.fillStyle=paletteColor(color);ctx.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)));};
function path(ctx,points,color,width=2){ctx.strokeStyle=paletteColor(color);ctx.lineWidth=width;ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];if(i)ctx.lineTo(Math.round(x),Math.round(y));else ctx.moveTo(Math.round(x),Math.round(y));}ctx.stroke();}
function diamond(ctx,x,y,r,color){ctx.fillStyle=paletteColor(color);ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r*.65,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r*.65,y);ctx.fill();}
function ring(ctx,x,y,r,color,width=2,start=0,end=TAU){ctx.strokeStyle=paletteColor(color);ctx.lineWidth=width;ctx.beginPath();ctx.ellipse(x,y,r,Math.max(2,r*.72),0,start,end);ctx.stroke();}
function star(ctx,x,y,r,color){px(ctx,x-1,y-r,2,r*2,color);px(ctx,x-r,y-1,r*2,2,color);px(ctx,x-2,y-2,4,4,'#fff5dc');}
const mix=(a,b,t)=>a+(b-a)*t;
export function drawEffect(ctx,event,age,tile){
 const life=.65,p=Math.min(1,age/life),x=event.x*tile,y=event.y*tile;
 const type=event.element||1,authored=event.move!=null?moveProfile(event.move):null,move=authored?{...authored,type,power:event.power??authored.power,visualTypeChanged:authored.type!==type}:null,v=moveVisualProfile(move||{type,power:event.power??65});
 const radius=(event.radius||1)*tile*(.35+.68*p)*(.72+.28*v.radius),c=COLORS[type]||'#e6e5d0',ang=event.angle||0,arc=event.angle!=null&&event.shape!=='area';
 if(event.move===669&&event.shape==='reach'){
  const reach=(event.radius||1)*tile,fade=1-p,a=ang-.95+p*1.9;ctx.save();ctx.translate(x,y);ctx.rotate(a);
  for(const [width,color] of [[reach*.16,'#426d32'],[reach*.11,'#a5d85a'],[reach*.055,'#fffad0']])path(ctx,[[0,0],[reach*.32,-width*.3],[reach*.80,0],[reach,0]],color,width);
  ctx.restore();elementalBurst(ctx,type,x+Math.cos(a)*reach*.75,y+Math.sin(a)*reach*.75,reach*.55,p,event.move,fade,v.particles);return;
 }
 if(['transformed','absorbed','grounded'].includes(event.kind)){drawReactionBurst(ctx,event,x,y,Math.max(6,(event.radius||1)*tile),p);return;}
 if(move&&rangedVisualFor(move)&&['impact','area'].includes(event.shape)){if(drawRangedImpact(ctx,move,x,y-tile*.22,(event.radius||1)*tile*(.70+.30*v.radius),p,ang,{infusion:event.infusion}))return;}
 ctx.save();ctx.globalAlpha=Math.max(0,1-p);
 const polar=(i,n,r=radius)=>{const a=arc?ang+mix(-.9,.9,i/Math.max(1,n-1)):i*TAU/n+ang;return [x+Math.cos(a)*r,y+Math.sin(a)*r,a];};
 if(type===13){ // branching lightning
  for(let i=0;i<5;i++){const [ex,ey,a]=polar(i,5),pts=[[x,y]];for(let j=1;j<6;j++){const z=j/6,shift=Math.sin(j*13+i*4+p*14)*6;pts.push([mix(x,ex,z)+Math.sin(a)*shift,mix(y,ey,z)-Math.cos(a)*shift]);}pts.push([ex,ey]);path(ctx,pts,'#f8e160',4);path(ctx,pts,'#fff8ce',1);}
 }else if(type===10){ // flame tongues, embers and smoke
  for(let i=0;i<13;i++){const [xx,yy]=polar(i,13,radius*(.4+(i%4)*.17));const h=5+(i%3)*4;px(ctx,xx-2,yy-h,5,h,'#c85130');px(ctx,xx-1,yy-h*.8,3,h*.7,'#ffac50');px(ctx,xx,yy-h*.55,1,h*.45,'#fff0a1');px(ctx,xx+i%4,yy-h-5-p*6,2,2,'#f4dd82');}
 }else if(type===11||type===15){
  ring(ctx,x,y,radius,c,3);for(let i=0;i<12;i++){const [xx,yy]=polar(i,12,radius*(.6+(i%3)*.2));if(type===15){diamond(ctx,xx,yy,6+(i%3)*2,'#c7f6f5');path(ctx,[[xx,yy-5],[xx-2,yy],[xx,yy+5]],'#71bacf',1);}else{px(ctx,xx-2,yy-4,4,6,'#68c6eb');px(ctx,xx-1,yy-5,2,2,'#dcf6f5');}}
 }else if(type===12||type===7){
  for(let i=0;i<10;i++){const [xx,yy,a]=polar(i,10);if(event.shape==='reach'){const points=[[x,y]];for(let j=1;j<=7;j++)points.push([x+Math.cos(a)*radius*j/7+Math.sin(j*2+p*8)*3,y+Math.sin(a)*radius*j/7+Math.cos(j*2+p*8)*3]);path(ctx,points,'#4f8e49',4);path(ctx,points,'#a1d25b',2);}else{diamond(ctx,xx,yy,5,'#a5d86c');path(ctx,[[xx-2,yy+3],[xx+2,yy-3]],'#3c843f',1);}}
 }else if(type===5||type===6||type===9){
  ring(ctx,x,y,radius,c,2);for(let i=0;i<11;i++){const [xx,yy]=polar(i,11,radius*(.5+(i%3)*.18));diamond(ctx,xx,yy,4+(i%3)*2,type===9?'#cad2d7':c);px(ctx,xx-2,yy-3,3,2,'#e4d9b6');}
 }else if(type===4||type===8||type===17){
  for(let i=0;i<13;i++){const [xx,yy]=polar(i,13,radius*(.35+(i%4)*.2));ring(ctx,xx,yy,4+i%3,c,3);px(ctx,xx,yy-3,2,2,'#e0acd8');}
 }else if(type===14||type===18||type===16){
  for(let i=1;i<=3;i++)ring(ctx,x,y,radius*i/3,c,i===3?3:1,ang-(arc?.9:0),ang+(arc?.9:TAU));
  for(let i=0;i<9;i++){const [xx,yy]=polar(i,9);if(type===18)star(ctx,xx,yy,4,c);else diamond(ctx,xx,yy,5,c);}
 }else if(type===3){
  for(let i=0;i<5;i++)ring(ctx,x+Math.cos(ang)*i*3,y+Math.sin(ang)*i*3,radius*(.45+i*.12),'#e1e6e1',2,ang-.85,ang+.85);
 }else{
  ring(ctx,x,y,radius,c,3,arc?ang-1.1:0,arc?ang+1.1:TAU);
  for(let i=0;i<9;i++){const [xx,yy,a]=polar(i,9);path(ctx,[[xx,yy],[xx+Math.cos(a)*7,yy+Math.sin(a)*7]],i%2?'#fff3ce':c,2);}
 }
 ctx.restore();
 if(authored?.type===type)drawCombatSprite(ctx,event.move,'impact',p,x,y,Math.min(110,Math.max(12,radius*1.5)),ang);
 elementalBurst(ctx,type,x,y,Math.max(5,radius)*(.68+.32*v.radius),p,v.seed||Math.floor(event.t*30),v.intensity,10+v.particles);
 if(move)drawTechniqueCue(ctx,move,x,y,Math.max(7,radius*.6),p,event.t+age);
}
export function drawProjectile(ctx,p,tile,time){
 const x=p.x*tile,y=p.y*tile,c=COLORS[p.element]||'#dfe9d5';
 const speed=Math.hypot(p.vx,p.vy),dx=p.vx/Math.max(1,speed),dy=p.vy/Math.max(1,speed);
 const beam=p.move.shape==='beam',r=Math.max(3,p.radius*8);
 const traveled=Math.max(0,p.move.range-p.life*speed)*tile;
 const authored=p.move.id?moveProfile(p.move.id):null,type=p.element||p.move.type,changed=!!authored&&authored.type!==type,move=type===p.move.type&&changed===Boolean(p.move.visualTypeChanged)?p.move:{...p.move,type,visualTypeChanged:changed};
 if(drawRangedShot(ctx,move,x,y-tile*.36,p.angle??Math.atan2(p.vy,p.vx),Math.max(2.2,p.radius*tile*.92),traveled,time,{residual:p.scale,progress:traveled/Math.max(1,p.move.range*tile),infusion:p.infusion,single:!!p.move.series}))return;
 const length=Math.min(traveled,beam?112:22);
 const trail=[[x-dx*length,y-dy*length],[x,y]];
 ctx.save();
 ctx.globalAlpha=.2;path(ctx,trail,c,beam?r*4:9);
 ctx.globalAlpha=.55;path(ctx,trail,c,beam?r*2.4:5);
 ctx.globalAlpha=1;path(ctx,trail,c,beam?r*1.6:3);
 if(beam)path(ctx,trail,'#fff5dc',Math.max(2,r*.65));
 ctx.restore();
 const phase=time*18+(p.angle||0),tail=(distance,offset=0)=>[x-dx*distance-dy*offset,y-dy*distance+dx*offset];
 if(p.element===13){
  const sparks=[tail(length),tail(length*.65,Math.sin(phase)*4),tail(length*.4,-4),tail(length*.2,4),[x,y]];
  path(ctx,sparks,'#efcf4f',Math.max(2,r));path(ctx,sparks,'#fff2a0',1);
  star(ctx,x,y,r+2,'#fff2a0');
 }else if(p.element===10){
  for(let j=3;j>=0;j--){const [xx,yy]=tail(j*r*.85,Math.sin(phase+j*1.7)*j);diamond(ctx,xx,yy,Math.max(2,r+2-j),'#c85130');diamond(ctx,xx,yy,Math.max(1,r-j),'#ffac50');}
  diamond(ctx,x,y,Math.max(2,r*.6),'#fff0a1');
 }else if(p.element===11){
  diamond(ctx,x,y,r+2,'#52abe8');diamond(ctx,x,y,r,'#c7f6f5');
  for(let j=1;j<=3;j++){const [xx,yy]=tail(j*r,Math.sin(phase+j*2)*3);ring(ctx,xx,yy,2+j%2,'#68c6eb',1);}
 }else if([15,6,9].includes(p.element)){
  diamond(ctx,x,y,r+2,c);path(ctx,[[x,y-r],[x-2,y],[x,y+r]],p.element===15?'#c7f6f5':'#cad2d7',1);
 }else if(p.element===12||p.element===7){
  for(let j=0;j<3;j++){const [xx,yy]=tail(j*r,Math.sin(phase+j*2.1)*3);diamond(ctx,xx,yy,r-j*.6,'#4f8e49');path(ctx,[[xx-2,yy+2],[xx+2,yy-2]],'#a5d86c',1);}
 }else if([14,16,18].includes(p.element)){
  ring(ctx,x,y,r+3,c,2,phase,phase+4.8);ring(ctx,x,y,r,'#e6a6cd',2);star(ctx,x,y,Math.max(2,r*.55),'#fff5d8');
 }else if([4,8,17].includes(p.element)){
  for(let j=0;j<3;j++){const [xx,yy]=tail(j*r,Math.sin(phase+j)*3);ring(ctx,xx,yy,r,c,3);}
  diamond(ctx,x,y,r*.6,'#e0acd8');
 }else if(p.element===3){
  for(let j=0;j<3;j++){const [xx,yy]=tail(j*r);ring(ctx,xx,yy,r+2-j,'#e1e6e1',1,phase+j,phase+j+3.5);}
 }else{ctx.fillStyle=paletteColor(c);ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();px(ctx,x-1,y-1,3,3,'#fff5d8');}
 const v=moveVisualProfile(p.move);elementalTrail(ctx,p.element,x,y,dx,dy,Math.max(8,length)*v.radius,r,time*v.frequency/2.1,.8);
 if(moveProfile(p.move.id)?.type===p.element)drawCombatSprite(ctx,p.move.id,'active',(time*2)%1,x,y,Math.max(14,r*4),p.angle);
 for(let j=0;j<3;j++){const phase=time*12+j*2;px(ctx,x-dx*(5+j*4)+dy*Math.sin(phase)*3,y-dy*(5+j*4)-dx*Math.sin(phase)*3,2,2,c);}
}
export function drawStatus(ctx,kind,x,y,time){
 const phase=(Math.sin(time*7)+1)/2;
 const colors={sleep:'#c8c9f3',paralysis:'#f5da68',burn:'#ff9359',poison:'#c687d8',freeze:'#9ee7f6',confusion:'#e6a6cd',trap:'#b19b74'};
 const c=colors[kind];if(!c)return;
 if(kind==='sleep'){ctx.fillStyle=paletteColor(c);ctx.font='bold 11px monospace';ctx.fillText('Z',x+6+phase*4,y-13-phase*5);ctx.font='bold 8px monospace';ctx.fillText('z',x+11,y-7);}
 else if(kind==='paralysis')path(ctx,[[x-7,y-8],[x-2,y-14],[x-1,y-7],[x+5,y-13]],c,2);
 else if(kind==='freeze'){for(let i=0;i<4;i++)diamond(ctx,x+(i-1.5)*5,y+3-phase*3,4,c);}
 else if(kind==='burn'){for(let i=0;i<3;i++)px(ctx,x+(i-1)*5,y-5-phase*5,3,5,c);}
 else if(kind==='poison'){for(let i=0;i<3;i++)ring(ctx,x+(i-1)*6,y-6-phase*6,2,c,2);}
 else if(kind==='confusion'){for(let i=0;i<3;i++)star(ctx,x+Math.cos(time*5+i*2)*9,y-10+Math.sin(time*5+i*2)*3,3,c);}
 else ring(ctx,x,y+5,9,c,2);
}

export function drawClash(ctx,event,age,tile){
 const progress=Math.min(1,age/.65),x=event.x*tile,y=event.y*tile;
 const radius=(event.radius||.8)*tile*1.8;
 drawReactionBurst(ctx,event,x,y,radius,progress);
}
