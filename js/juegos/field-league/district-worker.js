import {districtPlanKey,planDistrictTerrain,prepareGateArrival} from './campaign.js';

function buffers(value,results){
 if(ArrayBuffer.isView(value)){results.add(value.buffer);return;}
 if(value&&typeof value==='object')for(const child of Object.values(value))buffers(child,results);
}
self.onmessage=({data:request})=>{
 if(request.passage){
  try{
   const arrival=prepareGateArrival(request.campaign,request.region,request.sector),transfer=new Set();
   buffers(arrival,transfer);
   self.postMessage({passage:request.passage,arrival},[...transfer]);
  }catch{
   self.postMessage({passage:request.passage});
  }
  return;
 }
 const key=districtPlanKey(request);
 try{
  const plan=planDistrictTerrain(request),transfer=new Set();
  buffers(plan,transfer);
  self.postMessage({key,plan},[...transfer]);
 }catch{
  self.postMessage({key});
 }
};
