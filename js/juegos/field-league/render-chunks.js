// Native-resolution canvases are kept only for recently drawn terrain sections.
export const RENDER_TILES=16;
export function renderChunks(width,height,size=RENDER_TILES){
 const chunks=[];
 for(let y=0;y<height;y+=size)for(let x=0;x<width;x+=size)
  chunks.push({x,y,width:Math.min(size,width-x),height:Math.min(size,height-y)});
 return chunks;
}
export function viewRectangle(camera){
 const corners=[[0,0],[camera.width,0],[0,camera.height],[camera.width,camera.height]].map(([x,y])=>camera.unproject(x,y));
 return {left:Math.min(...corners.map(p=>p.x))-2,right:Math.max(...corners.map(p=>p.x))+2,
  top:Math.min(...corners.map(p=>p.y))-2,bottom:Math.max(...corners.map(p=>p.y))+2};
}
export function intersectsView(chunk,view,tile){
 return chunk.x*tile<view.right&&(chunk.x+chunk.width)*tile>view.left&&
  chunk.y*tile<view.bottom&&(chunk.y+chunk.height)*tile>view.top;
}
export function rasterCache(limit=8*1024*1024){
 const entries=new Map();
 let bytes=0;
 const remove=(key,entry)=>{entries.delete(key);bytes-=entry.bytes;};
 return {
  get(key,signature,make){
   const previous=entries.get(key);
   if(previous){
    remove(key,previous);
    if(previous.signature===signature){entries.set(key,previous);bytes+=previous.bytes;return previous.canvas;}
   }
   const canvas=make(),entry={canvas,signature,bytes:canvas.width*canvas.height*4};
   if(entry.bytes<=limit){
    while(bytes+entry.bytes>limit){const [key,old]=entries.entries().next().value;remove(key,old);}
    entries.set(key,entry);bytes+=entry.bytes;
   }
   return canvas;
  },
  clear(){entries.clear();bytes=0;},
  get bytes(){return bytes;},
  get count(){return entries.size;}
 };
}

// Use multiple windows before restoring detail so isolated loading spikes
// do not make the scenery switch back and forth during exploration.
export function adaptiveDetail(){
 let level=2,previous=null,elapsed=0,samples=0,slow=0,steady=0;
 const resetWindow=()=>{elapsed=0;samples=0;slow=0;};
 return {
  sample(now,compact){
   if(previous===null){level=compact?1:2;previous=now;return level;}
   const dt=now-previous;previous=now;
   if(dt<=0||dt>2500){resetWindow();steady=0;return level;}
   elapsed+=dt;samples++;
   if(dt>(level===2?23:32))slow++;
   if(elapsed<1500)return level;
   if(slow/samples>.18){level=Math.max(0,level-1);steady=0;}
   else if(elapsed/samples<=18){
    if(++steady>=3){level=Math.min(compact?1:2,level+1);steady=0;}
   }else steady=0;
   resetWindow();
   return level;
  },
  pause(){previous=null;steady=0;resetWindow();}
 };
}
