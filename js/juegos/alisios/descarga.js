// Paquete local completo. Las partidas, fotos del viaje y otros juegos tienen almacenamiento propio.
export const assetCache="viaje-alisios-v8-hd";
export async function prepareAssets(signal,progress){
  if(location.protocol!=="https:"||!globalThis.caches)return;
  const base=new URL("../../../",import.meta.url),manifestURL=new URL("img/alisios/paquete.json",base);
  const cache=await caches.open(assetCache),marker=new URL("img/alisios/paquete-listo",base);
  const stored=await cache.match(manifestURL);
  if(await cache.match(marker)&&stored){
    const files=await stored.json(),keys=new Set((await cache.keys()).map(req=>req.url));
    if(files.every(file=>keys.has(new URL(file,base).href)))return;
  }
  const manifestResponse=await fetch(manifestURL,{cache:"no-cache",signal});
  if(!manifestResponse.ok)throw Error("No se pudo abrir el paquete gráfico.");
  const files=await manifestResponse.json(),old=await caches.keys();
  await Promise.all(old.filter(key=>key.startsWith("viaje-alisios-")&&key!==assetCache).map(key=>caches.delete(key)));
  const queue=files.map(path=>new URL(path,base).href);let cursor=0,completed=0;
  progress(0,queue.length);
  async function worker(){
    while(cursor<queue.length){
      signal.throwIfAborted();const url=queue[cursor++];
      if(!await cache.match(url)){
        const response=await fetch(url,{signal,cache:"no-cache"});
        if(!response.ok)throw Error("Descarga incompleta. Volvé a intentar.");
        await cache.put(url,response);
      }
      progress(++completed,queue.length);
    }
  }
  await Promise.all(Array.from({length:6},worker));
  // Algunas implementaciones expulsan entradas antiguas sin rechazar put().
  // Nunca marcar un paquete como completo si faltan recursos.
  const keys=new Set((await cache.keys()).map(req=>req.url));
  if(!queue.every(url=>keys.has(url)))throw new DOMException("El navegador no pudo conservar todos los archivos de Alisios.","QuotaExceededError");
  await cache.put(marker,new Response("Completo"));
  await cache.put(manifestURL,new Response(JSON.stringify(files),{headers:{"Content-Type":"application/json"}}));
}
