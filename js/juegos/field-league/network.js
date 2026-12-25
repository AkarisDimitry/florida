// Persistent input log. Both clients replay the same seed and pair of inputs
// in the same order; a retry resends the same batch number.
export const BATCH=6;
export const ENGINE_VERSION=6;
export const TACTICAL_ENGINE_VERSION=3;
export const LEGACY_ENGINE_VERSION=2;
export async function supportedEngineVersion(sb){
 const {error}=await sb.from('field_league_rooms').select('tactical_ready').limit(1);
 return error?LEGACY_ENGINE_VERSION:ENGINE_VERSION;
}
export async function listRooms(sb){
 const {data,error}=await sb.from('field_league_rooms').select('*').in('status',['lobby','playing','finished','disputed','closed']).order('updated_at',{ascending:false}).limit(30);
 if(error)throw error;return data||[];
}
export async function roomAction(sb,action,{id=null,team=null,arena=null,name='Traveler',build=[],version=ENGINE_VERSION}={}){
 const {data,error}=await sb.rpc('field_league_room',{p_action:action,p_room:id,p_team:team,p_arena:arena,p_name:name,p_build:build,p_version:version});
 if(error)throw error;return data;
}
function clean(input,tactical=false){
 const result={x:Math.max(-1,Math.min(1,Number(input.x)||0)),y:Math.max(-1,Math.min(1,Number(input.y)||0)),dodge:Boolean(input.dodge)};
 if(tactical){if(input.jump)result.jump=true;if(input.struggle)result.struggle=true;if(input.cancel)result.cancel=true;}
 if(Number.isInteger(input.attack)&&input.attack>=0&&input.attack<=4)result.attack=input.attack;
 if(Number.isFinite(input.angle))result.angle=Math.atan2(Math.sin(input.angle),Math.cos(input.angle));
 if(['walk','swim','fly','dig'].includes(input.mode))result.mode=input.mode;
 if(Number.isInteger(input.switch)&&input.switch>=0&&input.switch<=5)result.switch=input.switch;
 return result;
}
export function createNetwork({sb,room,uid,onStatus=()=>{},onResult=()=>{}}){
 const tactical=(room.engine_version??LEGACY_ENGINE_VERSION)>=TACTICAL_ENGINE_VERSION;
 const side=room.host_id===uid?0:1,frames=new Map(),queue=[];
 let partial=[],deferred={},cursor=side===0?room.cursor_host:room.cursor_guest,consumed=-1,offset=0,fetching=false,closed=false,timer,remoteClosed=false;
 let finishReport=null,reportPromise=null,reportAccepted=false,lastReport=0;
 function stop(){closed=true;clearInterval(timer);}
 function submitResult(){
  if(!finishReport)return Promise.resolve();
  if(reportPromise)return reportPromise;
  lastReport=Date.now();
  reportPromise=(async()=>{
   try{
    const {data,error}=await sb.rpc('field_league_finish',{p_room:room.id,p_winner:finishReport.winner,p_tick:finishReport.tick});
    if(error)throw error;
    const own=side===0?data.host_result:data.guest_result;
    reportAccepted=own?.winner===finishReport.winner&&own?.tick===finishReport.tick;
    if(!closed)onResult(data);
    if(data.status!=='playing'){remoteClosed=true;clearInterval(timer);}
   }catch(error){if(!closed)onResult({status:'reconnecting',error:error.message});}
   finally{reportPromise=null;}
  })();
  return reportPromise;
 }
 async function pump(){
  if(closed||remoteClosed)return;
  if(finishReport){if(Date.now()-lastReport>=1000)await submitResult();return;}
  if(fetching)return;fetching=true;
  const pending=queue[0];try{
   const {data,error}=await sb.rpc('field_league_sync',{p_room:room.id,p_batch:pending?.number??null,p_inputs:pending?.inputs??null,p_after:consumed});
   if(error)throw error;if(closed||finishReport)return;
   if(data.status!=='playing'){remoteClosed=true;clearInterval(timer);onStatus(data.status==='closed'?'Duel closed':'Duel already concluded',true,data);return;}
   cursor=data.cursor;while(queue.length&&queue[0].number<cursor)queue.shift();
   for(const row of data.frames){const pair=frames.get(row.batch)||[];pair[row.side]=row.inputs;frames.set(row.batch,pair);}
   onStatus(cursor-consumed>8?'Replaying duel…':frames.get(consumed+1)?.every(Boolean)?'Connected':'Waiting for opponent');
  }catch(error){if(!closed)onStatus('Reconnecting…');}
  finally{fetching=false;}
 }
 timer=setInterval(pump,120);pump();
 function next(input){
  if(closed||remoteClosed||finishReport)return null;
  for(const k of ['mode','switch','attack'])if(input[k]!==undefined)deferred[k]=input[k];if(input.dodge)deferred.dodge=true;if(tactical&&input.jump)deferred.jump=true;if(tactical&&input.struggle)deferred.struggle=true;if(tactical&&input.cancel)deferred.cancel=true;
  const nextNumber=cursor+queue.length;
  if(queue.length<3&&nextNumber<=consumed+4&&nextNumber<1200){
   partial.push(clean({...input,...deferred},tactical));deferred={};if(partial.length===BATCH){queue.push({number:nextNumber,inputs:partial});partial=[];pump();}
  }
  const pair=frames.get(consumed+1);if(!pair?.[0]||!pair?.[1])return null;
  const inputs=[pair[0][offset],pair[1][offset]];if(++offset===BATCH){frames.delete(++consumed);offset=0;}return inputs;
 }
 return {side,next,stop,finish(winner,tick){
  if(finishReport)return;
  finishReport={winner,tick};queue.length=0;partial=[];deferred={};submitResult();
 },async leave(){
  stop();
  // A player who already completed the duel can return to the lobby while the
  // peer consumes the final frames. Leaving must not turn victory into forfeit.
  if(finishReport){if(!reportAccepted&&!remoteClosed)await submitResult();if(!reportAccepted&&!remoteClosed)await submitResult();return;}
  if(!remoteClosed)try{await roomAction(sb,'leave',{id:room.id});}catch{}
 },get waiting(){return !frames.has(consumed+1);},get catchingUp(){return cursor-consumed>8;}};
}
