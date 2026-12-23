import {create,order,step,done,REV,checkpoint} from "./motor.js";
import {configFor} from "./operaciones.js";
import {maps} from "./mapas.js";
import {crew,difficulty} from "./catalogo.js";

const MAX_TICKS=864000,MAX_COMMANDS=160000;
const verbs=new Set(["build","up","card","gift","sell","toggle","ready","target","study","policy","mark","power","reroll","merge","lead",
  "role","engineer","combo","support","request","assist","repair","recover"]);
const planningVerbs=new Set(["build","up","sell","toggle","target","study","policy","merge","lead","role","engineer","gift","request","assist","repair","recover"]);
function validOpening(value,players){
  if(value==null)return [];
  if(!Array.isArray(value)||value.length>128)throw Error("Despliegue inicial inválido.");
  return value.map(c=>{
    if(!c||!planningVerbs.has(c.op)||!Number.isInteger(c.seat)||c.seat<0||c.seat>=players||
      c.site!=null&&!Number.isSafeInteger(c.site)||c.value!=null&&typeof c.value!=="boolean"&&!Number.isSafeInteger(c.value))
      throw Error("Orden inválida en el despliegue.");
    return {seat:c.seat,op:c.op,site:c.site??null,value:c.value??null};
  });
}
export function openingOf(record){
  if(!record||record.partial)return [];
  const seats=record.config.pilots.length,ready=Array(seats).fill(false),opening=[];
  for(const c of record.commands){
    if(c.tick!==0||opening.length>=128)break;
    if(c.op==="ready"){
      ready[c.seat]=c.value;
      if(ready.every(Boolean))break;
    }else if(planningVerbs.has(c.op))opening.push({seat:c.seat,op:c.op,site:c.site,value:c.value});
  }
  return opening;
}
export function validConfig(value){
  if(!value||!Number.isInteger(value.seed)||value.seed<0||value.seed>4294967295||
    !Number.isInteger(value.map)||!maps[value.map]||!Number.isInteger(value.level)||!difficulty[value.level]||
    !Array.isArray(value.pilots)||value.pilots.length<1||value.pilots.length>4||
    value.pilots.some(i=>!Number.isInteger(i)||!crew[i]))throw Error("Configuración de expedición inválida.");
  return {rules:value.rules===5?5:value.rules===8?8:value.rules===7?7:6,seed:value.seed,map:value.map,level:value.level,pilots:[...value.pilots],...configFor(value,value.pilots.length),opening:validOpening(value.opening,value.pilots.length)};
}
export function exportConfig(s){
  const replay=s.replay;
  return {kind:"alisios-config",revision:REV,config:validConfig({...replay.config,opening:openingOf(replay)})};
}
export function snapshotStart(s){
  const config={rules:s.rules||5,map:s.map,seed:s.seed,level:s.level,pilots:s.players.map(p=>p.pilot),minutes:s.ops.minutes,mission:s.ops.mission,
    roles:s.players.map(p=>p.role),loadouts:s.players.map(p=>p.loadout),support:s.ops.support};
  const start=structuredClone(checkpoint(s));delete start.replay;
  s.replay={config,start,tick:0,commands:[],partial:true};
}
export function summary(s){
  return {phase:s.phase,score:s.score,life:s.life,water:s.water,food:s.food,clean:s.clean,kills:s.kills,
    bosses:s.bosses,leaks:s.leaks,waves:s.cleared,elapsed:s.ops?.elapsed??s.clock,
    deployed:s.nextTower,combos:s.ops?.combos??0,joint:s.ops?.joint??0,assists:s.ops?.assists??0,
    engineering:s.ops?.engineering??0,players:s.players.map(p=>({pilot:p.pilot,role:p.role,kills:p.kills,damage:Math.round(p.damage),tech:[...p.tech]}))};
}
export function replayOf(s,id){
  if(!s.replay)return null;
  const record={kind:"alisios-replay",revision:REV,id,created:Date.now(),config:validConfig(s.replay.config),
    ticks:s.replay.tick,commands:[...s.replay.commands],result:summary(s)};
  if(s.replay.partial){record.partial=true;record.start=s.replay.start;}
  return record;
}
export function decodeArtifact(data,{local=false}={}){
  if(!data||![5,6,7,REV].includes(data.revision))throw Error("El archivo necesita el motor Alisios "+REV+".");
  const config=validConfig({...data.config,rules:data.revision===5?5:data.config?.rules});
  if(data.kind==="alisios-config")return {kind:data.kind,revision:REV,config};
  if(data.kind!=="alisios-replay"||!Number.isInteger(data.ticks)||data.ticks<0||data.ticks>MAX_TICKS||
    !Array.isArray(data.commands)||data.commands.length>MAX_COMMANDS)throw Error("Bitácora inválida o demasiado extensa.");
  if(data.partial&&!local)throw Error("Esta repetición migrada sólo se puede reproducir desde el dispositivo de origen.");
  if(typeof data.id!=="string"||!(/^[a-zA-Z0-9-]{1,100}$/).test(data.id)||typeof data.result!=="object"||!data.result)throw Error("Metadatos de repetición inválidos.");
  let old=0;
  const commands=data.commands.map(c=>{
    if(!c||!Number.isInteger(c.tick)||c.tick<old||c.tick>data.ticks||!Number.isInteger(c.seat)||c.seat<0||c.seat>=config.pilots.length||
      !verbs.has(c.op)||c.site!=null&&!Number.isSafeInteger(c.site)||
      c.value!=null&&typeof c.value!=="boolean"&&!Number.isSafeInteger(c.value))throw Error("Orden inválida en la bitácora.");
    old=c.tick;return {tick:c.tick,seat:c.seat,op:c.op,site:c.site??null,value:c.value??null};
  });
  const r=data.result,metrics=["score","life","water","food","clean","kills","bosses","leaks","waves","elapsed","deployed","combos","joint","assists","engineering"];
  if(!["plan","battle","win","loss"].includes(r.phase)||metrics.some(k=>!Number.isFinite(r[k])||r[k]<0||r[k]>100000000)||
    !Array.isArray(r.players)||r.players.length!==config.pilots.length||
    r.players.some((p,i)=>!p||p.pilot!==config.pilots[i]||!Number.isInteger(p.role)||p.role<0||p.role>4||
      !Number.isFinite(p.kills)||p.kills<0||!Number.isFinite(p.damage)||p.damage<0||!Array.isArray(p.tech)||p.tech.length>100||
      p.tech.some(k=>!Number.isInteger(k)||k<0||k>28)))throw Error("Resultado de repetición inválido.");
  const result={phase:r.phase,...Object.fromEntries(metrics.map(k=>[k,r[k]])),players:r.players.map(p=>({pilot:p.pilot,role:p.role,kills:p.kills,damage:p.damage,tech:[...p.tech]}))};
  const artifact={kind:data.kind,revision:REV,config,id:data.id,commands,ticks:data.ticks,result,created:Number.isFinite(data.created)?data.created:Date.now()};
  if(local&&data.partial){artifact.partial=true;artifact.start={...data.start,rev:REV,rules:config.rules};}
  return artifact;
}
export function driver(record,local=false){
  const data=decodeArtifact(record,{local}),entries=data.commands;
  if(data.kind!=="alisios-replay")throw Error("Se necesita una repetición.");
  let cursor=0,state;
  const checkpoints=new Map();
  function reset(){
    state=data.partial?structuredClone(data.start):create(data.config);
    state.replay={config:data.config,tick:0,commands:[]};state.replaying=true;cursor=0;
  }
  function apply(){
    while(cursor<entries.length&&entries[cursor].tick===state.replay.tick){
      const {seat,op,site,value}=entries[cursor++];
      if(!order(state,seat,{op,site,value}))throw Error("La orden "+cursor+" no se pudo reproducir.");
    }
  }
  function advance(target,budget=600){
    target=Math.max(0,Math.min(data.ticks,Math.floor(target)));
    if(target<state.replay.tick){
      const keys=[...checkpoints.keys()].filter(t=>t<=target);
      const key=keys.length?Math.max(...keys):null;
      if(key!=null){const item=checkpoints.get(key);state=structuredClone(item.state);cursor=item.cursor;}
      else reset();
    }
    while(state.replay.tick<target&&budget-->0){
      apply();
      if(state.replay.tick%2400===0){
        if(checkpoints.size>=8)checkpoints.delete(checkpoints.keys().next().value);
        checkpoints.set(state.replay.tick,{state:structuredClone(checkpoint(state)),cursor});
      }
      const before=state.replay.tick;
      step(state);
      if(state.replay.tick===before)throw Error("La bitácora no avanza en el paso "+before+".");
    }
    apply();return state.replay.tick===target;
  }
  reset();apply();
  return {get state(){return state;},get tick(){return state.replay.tick;},get total(){return data.ticks;},
    get complete(){return state.replay.tick===data.ticks;},advance,data};
}
export function sameResult(s,result){
  const a=summary(s);
  return Object.keys(a).every(k=>JSON.stringify(a[k])===JSON.stringify(result[k]));
}
export function replayArchive(uid){
  const prefix="alisios-5-replays-"+uid+"-",dbPromise=new Promise(resolve=>{
    if(typeof indexedDB==="undefined")return resolve(null);
    let request;try{request=indexedDB.open("alisios-journal",1);}catch{return resolve(null);}
    request.onupgradeneeded=()=>request.result.createObjectStore("records");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>resolve(null);
    request.onblocked=()=>resolve(null);
  });
  async function transaction(mode,fn){
    const db=await dbPromise;if(!db)return null;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("records",mode),req=fn(tx.objectStore("records"));
      tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });
  }
  const saveKey="alisios-5-checkpoint-"+uid;
  return {
    async putCheckpoint(serialized){
      if(!await dbPromise)throw Error("IndexedDB no disponible");
      await transaction("readwrite",store=>store.put(serialized,saveKey));
    },
    async getCheckpoint(){
      const value=await transaction("readonly",store=>store.get(saveKey));
      return typeof value==="string"?JSON.parse(value):null;
    },
    async clearCheckpoint(){
      if(await dbPromise)await transaction("readwrite",store=>store.delete(saveKey));
    },
    async put(data){
      const key=prefix+data.id;
      const db=await dbPromise;
      if(db)await transaction("readwrite",store=>store.put(data,key));
      else localStorage.setItem(key,JSON.stringify(data));
    },
    async list(){
      const db=await dbPromise;
      if(db){
        const range=IDBKeyRange.bound(prefix,prefix+"\uffff");
        return (await transaction("readonly",store=>store.getAll(range))||[]).sort((a,b)=>b.created-a.created);
      }
      const values=[];
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i);
        if(k.startsWith(prefix))try{values.push(JSON.parse(localStorage.getItem(k)));}catch{}
      }
      return values.sort((a,b)=>b.created-a.created);
    }
  };
}
export function practiceState(config){
  const normalized=validConfig(config),s=create(normalized);
  for(const cmd of normalized.opening){
    if(!order(s,cmd.seat,cmd))throw Error("El despliegue compartido contiene una orden no disponible.");
  }
  return s;
}
export function downloadArtifact(data){
  const blob=new Blob([JSON.stringify(data)],{type:"application/json"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="Alisios-"+data.kind.replace("alisios-","")+"-"+(data.id||data.config.seed)+".json";
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
