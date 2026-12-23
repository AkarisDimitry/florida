// Las secuencias AVIF comparten la información espacial entre fotogramas.
// Reconstruir una sola página en un worker evita ocupar el hilo de simulación.
self.onmessage=async({data:{key,url,group=0}})=>{
  let decoder;
  try{
    if(typeof ImageDecoder!=="function"||typeof OffscreenCanvas!=="function"||!await ImageDecoder.isTypeSupported("image/avif")){
      self.postMessage({key,unsupported:true});return;
    }
    const response=await fetch(url);
    if(!response.ok)throw Error("Secuencia no disponible");
    decoder=new ImageDecoder({type:"image/avif",data:await response.arrayBuffer(),preferAnimation:true});
    await decoder.tracks.ready;
    const count=decoder.tracks.selectedTrack?.frameCount;
    if(count!==26)throw Error("Número de fotogramas inválido");
    let canvas,ctx;
    for(let i=0;i<count;i++){
      const {image}=await decoder.decode({frameIndex:i});
      try{
        if(!canvas){
          canvas=new OffscreenCanvas(image.displayWidth/8,image.displayHeight*count);
          ctx=canvas.getContext("2d",{alpha:true});
        }
        const width=image.displayWidth/8;
        ctx.drawImage(image,group*width,0,width,image.displayHeight,0,i*image.displayHeight,width,image.displayHeight);
      }finally{image.close();}
    }
    const bitmap=canvas.transferToImageBitmap();
    self.postMessage({key,bitmap},[bitmap]);
  }catch(error){self.postMessage({key,error:String(error)});}
  finally{decoder?.close();}
};
