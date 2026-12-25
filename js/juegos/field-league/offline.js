import {COMBAT_PAGES} from './combat-art.js';
import manifest from './art-data.js';
import {pages as worldPages} from './world-art.js';
import {artURL} from './art.js';
import {DIALOGUE_FILE,REGIONAL_TILE_FILES,TILE_FILE} from './tiles.js';
export const ASSET_CACHE='viaje-field-league-art-v2';
export function assetFiles(){
 const files=new Set(['portraits.webp','portraits-shiny.webp','portraits-female.webp','portraits-female-shiny.webp','faces.webp',TILE_FILE,DIALOGUE_FILE,...REGIONAL_TILE_FILES]);
 for(const page of worldPages)files.add(page.file);
 for(const page of COMBAT_PAGES)files.add('combat/'+page);
 files.add('combat/icons.webp');
 for(const entry of Object.values(manifest)){
  for(const page of entry.pages)files.add(page.file);
  for(const page of entry.female?.pages||[])files.add(page.file);
 }
 return [...files];
}
export async function downloadOffline(progress=()=>{},signal){
 if(!('caches' in globalThis)||!('serviceWorker' in navigator))throw Error('Offline cache unavailable');
 // The standalone local entrance shares the app's worker, so the saved art and
 // JavaScript can be reopened offline even when the travel app was never opened.
 const current=await navigator.serviceWorker.getRegistration(location.href);
 if(!current?.active)await navigator.serviceWorker.register(new URL('../../../sw.js',import.meta.url));
 const cache=await caches.open(ASSET_CACHE),files=assetFiles();
 let cursor=0,done=0;
 async function worker(){while(cursor<files.length){if(signal?.aborted)throw signal.reason;const url=artURL(files[cursor++]);if(!await cache.match(url)){const response=await fetch(url,{signal});if(!response.ok)throw Error('Asset unavailable');await cache.put(url,response);}progress(++done,files.length);}}
 await Promise.all(Array.from({length:5},worker));
 await navigator.serviceWorker.ready;
}
