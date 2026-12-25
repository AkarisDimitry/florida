import {atlasPreview} from './atlas-preview.js';
self.onmessage=({data:{campaign,requests}})=>{
 for(const [index,request] of requests.entries()){
  const preview=atlasPreview(campaign,request);
  self.postMessage({index,preview},[preview.cells.buffer,preview.relief.buffer,preview.trail.buffer]);
 }
};
