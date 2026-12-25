import {districtPlanKey,hasDistrictPlan,planDistrictTerrain,rememberDistrictPlan,regionUnlocked} from './campaign.js';
import {districtLinks} from './world-structure.js';

export function createDistrictPrefetch(){
 let worker=null,workerFailed=false,scheduled=null,busy=null,pending=[],wanted=new Set(),closed=false,passage=null,sequence=0;
 function cancelSchedule(){
  if(scheduled===null)return;
  if(typeof cancelIdleCallback==='function')cancelIdleCallback(scheduled);
  else clearTimeout(scheduled);
  scheduled=null;
 }
 function complete(key,plan){
  if(busy?.key!==key)return;
  if(plan&&wanted.has(key)&&!hasDistrictPlan(busy.request))rememberDistrictPlan(key,plan);
  busy=null;next();
 }
 function next(){
  if(closed||busy||scheduled!==null)return;
  let request=pending.shift();
  while(request&&hasDistrictPlan(request))request=pending.shift();
  if(!request)return;
  const key=districtPlanKey(request);
  if(!workerFailed&&typeof Worker!=='undefined'){
   try{
    if(!worker){
     const current=new Worker(new URL('./district-worker.js',import.meta.url),{type:'module'});
     worker=current;
     current.onmessage=({data})=>{
      if(worker!==current)return;
      if(data.passage){
       if(passage?.id===data.passage&&data.arrival){
        passage.arrival=data.arrival;
        passage.onReady?.(data.arrival);
       }
       return;
      }
      if(busy?.key!==data.key)return;
      if(!data.plan){fallback();return;}
      complete(data.key,data.plan);
     };
     current.onerror=()=>{if(worker===current)fallback();};
    }
    busy={key,request};worker.postMessage(request);return;
   }catch{worker?.terminate();worker=null;workerFailed=true;busy=null;}
  }
  const prepare=()=>{
   scheduled=null;
   if(closed)return;
   try{
    if(wanted.has(key)&&!hasDistrictPlan(request))rememberDistrictPlan(key,planDistrictTerrain(request));
   }finally{next();}
  };
  scheduled=typeof requestIdleCallback==='function'?requestIdleCallback(prepare,{timeout:750}):setTimeout(prepare,16);
 }
 function fallback(){
  if(workerFailed||closed)return;
  workerFailed=true;
  worker?.terminate();
  worker=null;
  if(busy&&wanted.has(busy.key))pending.unshift(busy.request);
  busy=null;next();
 }
 return {
  preparePassage(c,region,sector,onReady){
   const request={id:++sequence,onReady};
   passage=request;
   try{worker?.postMessage({passage:request.id,campaign:c,region,sector});}catch{/* Arrival can be prepared synchronously. */}
   return {
    take(){
     if(passage===request)passage=null;
     return request.arrival;
    },
    discard(){if(passage===request)passage=null;}
   };
  },
  neighbors(c){
   cancelSchedule();
   pending=c.site||c.inside?[]:districtLinks(c.region,c.sector||0)
    .filter(link=>link.region===c.region||regionUnlocked(c,link.region))
    .map(({region,sector})=>({seed:c.seed,region,sector}));
   wanted=new Set(pending.map(districtPlanKey));
   if(busy&&!wanted.has(busy.key)){worker?.terminate();worker=null;busy=null;}
   next();
  },
  close(){closed=true;cancelSchedule();worker?.terminate();worker=null;busy=null;passage=null;pending=[];wanted.clear();}
 };
}
