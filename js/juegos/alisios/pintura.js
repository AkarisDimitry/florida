// Primitivas de dibujo y atlas, compartidas por terreno, maquinaria y efectos.
export const TAU = Math.PI * 2;
export const bound = (v, low, high) => Math.min(high, Math.max(low, v));
export const mix = (a, b, x) => a + (b-a)*x;
export const smooth = x => {x=bound(x,0,1);return x*x*(3-2*x);};
export function hash(n) {
  n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function path(c, list, close=false) {
  c.beginPath();
  if(!list.length) return;
  c.moveTo(list[0].x,list[0].y);
  for(let i=1;i<list.length;i++) c.lineTo(list[i].x,list[i].y);
  if(close)c.closePath();
}
export function polygon(c,list,color,stroke,width=1) {
  path(c,list,true);
  if(color){c.fillStyle=color;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
export function oval(c,x,y,w,h,color,border,width=1) {
  if(w<=0||h<=0)return;
  c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);
  if(color){c.fillStyle=color;c.fill();}
  if(border){c.strokeStyle=border;c.lineWidth=width;c.stroke();}
}
export function line(c,x,y,u,v,color,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function halo(c,x,y,r,color,opacity=1,aspect=1) {
  if(r<=0||opacity<=0)return;
  c.save();
  c.translate(x,y);c.scale(1,aspect);
  c.globalAlpha*=opacity;
  const gradient=c.createRadialGradient(0,0,0,0,0,r);
  gradient.addColorStop(0,color);
  gradient.addColorStop(.38,color.length===7?color+"8b":color);
  gradient.addColorStop(1,color.slice(0,7)+"00");
  c.fillStyle=gradient;c.fillRect(-r,-r,2*r,2*r);c.restore();
}
export function makeCanvas(w,h) {
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  return canvas;
}
// El recorte de cada celda evita importar los espacios de las celdas contiguas.
export function cell(c,im,index,columns,rows,x,y,w,h=w){
  if(!im?.naturalWidth&&!im?.width)return false;
  const sw=im.width/columns,sh=im.height/rows;
  c.drawImage(im,(index%columns)*sw+1,Math.floor(index/columns)*sh+1,sw-2,sh-2,x,y,w,h);
  return true;
}
export function flipbook(c,im,index,x,y,size,height=size,columns=8,rows=6){
  return cell(c,im,bound(Math.floor(index),0,columns*rows-1),columns,rows,x-size*.5,y-height*.5,size,height);
}
// Coloca los objetos erguidos al rotar la carta 90°. La geometría del terreno
// conserva sus coordenadas, incluidas las zonas de bonificación y las vías.
export function upright(c,p,vertical,render){
  c.save();c.translate(p.x,p.y);if(vertical)c.rotate(-Math.PI/2);
  render();c.restore();
}
export const drop=(p,height,vertical)=>vertical?{x:p.x+height,y:p.y}:{x:p.x,y:p.y+height};
