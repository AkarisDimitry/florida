// Mezcla de audio del juego. Todas las pistas y efectos se producen localmente
// con docs/alisios/audio.mjs y se decodifican una vez por sesión.
import {maps,mapFor} from "./mapas.js";
import {preview,components} from "./motor.js";
import {towers} from "./catalogo.js";
import {weaponModes,impactId} from "./efectos-catalogo.js";
import {family,has} from "./bestiario.js";
import {climate} from "./doctrina.js";
import {stormClock} from "./clima-alisios.js";
export const audioAsset=name=>new URL("../../../audio/alisios/"+name+".mp3",import.meta.url).href;

const weatherNames=["calm","rain","wind","pollen","ash","storm"];
const common=["click-0","card-0","weapon-burst-0","weapon-line-0","weapon-blast-0","weapon-chain-0",
  "explosion-0","diesel-death-0","human-death-0","mutant-death-0","hit-metal-0","hit-flesh-0","shield-0",
  "build-0","merge-0","upgrade-0","boss-0","leak-0","win-0","loss-0"];
const groups={
  weapon:{gap:.072,volume:.43,priority:2},impact:{gap:.072,volume:.30,priority:1},
  electric:{gap:.10,volume:.28,priority:1},explosion:{gap:.096,volume:.55,priority:3},
  death:{gap:.088,volume:.55,priority:3},major:{gap:.26,volume:.78,priority:5},
  foley:{gap:.38,volume:.105,priority:0},ui:{gap:.045,volume:.27,priority:3},command:{gap:.12,volume:.40,priority:4}
};
const variants={"boss":1,"win":1,"loss":1};
const modes=new Set(weaponModes);
function soundFor(event){
  const f=typeof event==="string"?{type:event}:event;
  switch(f.type){
    case "shot":return ["weapon-"+(modes.has(f.mode)?f.mode:"burst"),"weapon"];
    case "arc":return ["arc","electric"];
    case "splash":return f.mode?null:[f.el===1?"water":"explosion","explosion"];
    case "strike":return f.direct?["impact-"+(f.impact??impactId(f.mode)),f.explosive?"explosion":"impact"]:null;
    case "death":{
      if(f.boss!=null)return ["chief-death-"+f.boss,"major"];
      return [f.model!=null?"hull-death-"+(f.model>>3):"diesel-death","death"];
    }
    case "casualty":return [f.model!=null?"hull-death-"+(f.model>>3):"human-death","death"];
    case "hit":return [f.shielded?"shield":f.model!=null&&family(f)!=="diesel"?"hit-flesh":"hit-metal","impact"];
    case "raid":return ["explosion","explosion"];
    case "boss":case "leak":case "win":case "loss":case "thunder":return [f.type,"major"];
    case "footstep":case "crawler":case "treads":case "rotor":return [f.type,"foley"];
    case "click":case "card":return [f.type,"ui"];
    case "power":case "ultimate":case "combo":case "merge":case "build":case "upgrade":case "reborn":return [f.type,"command"];
    case "vortex":return ["weapon-vortex","command"];
    default:return null;
  }
}
export {soundFor};
export function orchestra(enabled){
  let ctx,master,fxBus,musicBus,ambienceBus,unlocked=false,on=enabled,closed=false,epoch=0;
  let musicLoading=null,weatherName="",weatherPending="",regionName="",regionPending="",visited="",lastScore=0,thunder=-1,activeFires=0;
  const buffers=new Map(),ready=new Map(),voices=new Set(),last=new Map(),loops=new Map();
  const requests=[];let loading=0;
  const voiceLimit=36,bufferLimit=152;
  let started=0,dropped=0;
  function init(){
    if(ctx||closed)return !!ctx;
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return false;
    ctx=new Context();
    master=ctx.createGain();master.gain.value=.81;
    const compressor=ctx.createDynamicsCompressor();
    compressor.threshold.value=-17;compressor.knee.value=14;compressor.ratio.value=4.3;
    compressor.attack.value=.012;compressor.release.value=.29;
    master.connect(compressor);compressor.connect(ctx.destination);
    function bus(gain){const node=ctx.createGain();node.gain.value=gain;node.connect(master);return node;}
    fxBus=bus(.94);musicBus=bus(.59);ambienceBus=bus(.25);
    return true;
  }
  function pump(){
    while(!closed&&ctx&&loading<5&&requests.length){
      const job=requests.shift();loading++;
      fetch(audioAsset(job.name)).then(r=>{
        if(!r.ok)throw Error(String(r.status));return r.arrayBuffer();
      }).then(bytes=>ctx.decodeAudioData(bytes)).then(audio=>{
        if(buffers.get(job.name)===job.promise)ready.set(job.name,audio);
        job.resolve(audio);
      }).catch(()=>{
        if(buffers.get(job.name)===job.promise)buffers.delete(job.name);
        job.resolve(null);
      }).finally(()=>{loading--;pump();});
    }
  }
  function buffer(name,urgent=false){
    if(!ctx||closed)return Promise.resolve(null);
    if(buffers.has(name)){
      const cached=buffers.get(name);buffers.delete(name);buffers.set(name,cached);
      if(urgent){
        const index=requests.findIndex(job=>job.name===name);
        if(index>0)requests.unshift(...requests.splice(index,1));
      }
      return cached;
    }
    const job={name};job.promise=new Promise(resolve=>job.resolve=resolve);
    buffers.set(name,job.promise);
    urgent?requests.unshift(job):requests.push(job);
    if(buffers.size>bufferLimit){
      for(const key of buffers.keys()){
        if(loops.has(key)||key.startsWith("score-")||common.includes(key)||key===name)continue;
        // Las decodificaciones pendientes y los buffers ya usados tienen
        // colas separadas; expulsar uno cargado libera memoria al instante.
        if(!ready.has(key))continue;
        ready.delete(key);buffers.delete(key);break;
      }
    }
    pump();return job.promise;
  }
  function gainTo(node,value,duration=.23){
    if(!ctx||!node)return;
    const t=ctx.currentTime;
    node.gain.cancelScheduledValues(t);
    node.gain.setTargetAtTime(value,t,Math.max(.015,duration/3));
  }
  function startVoice(audio,group,pan,pitch,at){
    if(!audio||!ctx||closed||!on||ctx.state!=="running")return;
    const profile=groups[group];
    if(voices.size>=voiceLimit){
      const victim=[...voices].find(v=>v.priority<profile.priority);
      if(!victim){dropped++;return;}
      try{victim.source.stop();}catch{}voices.delete(victim);
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=audio;source.playbackRate.value=pitch;gain.gain.value=profile.volume/Math.sqrt(1+Math.max(0,voices.size-3)*.085);
    source.connect(gain);
    let stereo=null;
    if(typeof ctx.createStereoPanner==="function"){
      stereo=ctx.createStereoPanner();stereo.pan.value=Math.max(-.9,Math.min(.9,pan));
      gain.connect(stereo);stereo.connect(fxBus);
    }else gain.connect(fxBus);
    const voice={source,gain,stereo,priority:profile.priority};
    voices.add(voice);started++;
    source.onended=()=>{voices.delete(voice);source.disconnect();gain.disconnect();stereo?.disconnect();};
    source.start(Math.max(ctx.currentTime,at));
  }
  function fx(event,pan=0){
    if(!on||!ctx||closed||!unlocked||ctx.state!=="running")return;
    const mapping=soundFor(event);if(!mapping)return;
    const [key,group]=mapping,profile=groups[group],now=ctx.currentTime;
    // El límite es por categoría sonora, no por todo el combate. Las ráfagas
    // de armas, el impacto y una explosión grande pueden oírse al mismo tiempo.
    // Una carcasa grande y la munición que la rompe tienen buses distintos.
    // Las clases diferentes pueden sonar juntas sin duplicar la misma muestra.
    const due=now+(typeof event==="object"?event.delay||0:0);
    const limiter=group==="death"||group==="weapon"||group==="impact"?group+":"+key:group;
    if(due-(last.get(limiter)??-10)<profile.gap){dropped++;return;}
    last.set(limiter,due);
    const seed=typeof event==="object"?(event.n??Math.floor(now*500)):Math.floor(now*641);
    const variant=Math.abs(seed)% (variants[key]||3);
    const name=key+"-"+variant,base=key+"-0",pitch=.96+((seed*13>>>0)%13)*.006;
    const ticket=epoch,selected=ready.has(name)?name:ready.has(base)?base:(buffers.has(base)?base:name);
    if(selected!==name)buffer(name);
    buffer(selected,true).then(audio=>{
      if(ticket!==epoch||!ctx||ctx.currentTime-due>.32&&profile.priority<4)return;
      startVoice(audio,group,pan,pitch,due);
    });
  }
  function startLoop(name,audio,gainValue,offset=0,when=null,bus=musicBus){
    if(!audio||closed||!ctx||!unlocked||!on)return null;
    const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=audio;source.loop=true;
    gain.gain.value=0;source.connect(gain);gain.connect(bus);
    source.start(when??ctx.currentTime,offset%audio.duration);
    const record={source,gain,name};loops.set(name,record);gainTo(gain,gainValue,.55);return record;
  }
  function removeLoop(name,delay=.48){
    const record=loops.get(name);if(!record||!ctx)return;
    loops.delete(name);gainTo(record.gain,0,delay);
    const end=ctx.currentTime+delay;
    record.source.onended=()=>{record.source.disconnect();record.gain.disconnect();};
    try{record.source.stop(end);}catch{}
  }
  async function startMusic(){
    if(musicLoading||loops.has("score-bed")||closed||!on)return;
    const ticket=epoch;
    musicLoading=Promise.all([buffer("score-bed",true),buffer("score-siege",true)]);
    const [bed,siege]=await musicLoading;musicLoading=null;
    if(closed||ticket!==epoch||!ctx||!bed||!siege||!on||loops.has("score-bed"))return;
    const start=ctx.currentTime+.065;
    startLoop("score-bed",bed,.88,0,start);
    startLoop("score-siege",siege,0,0,start);
  }
  function changeWeather(name,sector){
    if(weatherName===name){weatherPending="";return;}
    if(weatherPending===name)return;
    weatherPending=name;
    const ticket=epoch,key="amb-"+name;
    buffer(key,true).then(audio=>{
      if(closed||epoch!==ticket||weatherPending!==name||!ctx)return;
      if(!audio){weatherPending="";return;}
      const old=weatherName;
      const record=startLoop(key,audio,sector===1?.44:sector===4?.38:.32,ctx.currentTime,null,ambienceBus);
      if(record){
        weatherName=name;weatherPending="";
        if(old&&old!==name)removeLoop("amb-"+old,1.25);
      }else weatherPending="";
    });
  }
  function changeRegion(sector){
    const key="region-"+sector;
    if(regionName===key||regionPending===key)return;
    regionPending=key;const ticket=epoch;
    buffer(key,true).then(audio=>{
      if(!ctx||closed||epoch!==ticket||regionPending!==key)return;
      const before=regionName;
      const record=startLoop(key,audio,.62,ctx.currentTime,null,musicBus);
      regionPending="";
      if(record){regionName=key;if(before&&before!==key)removeLoop(before,1.7);}
    });
  }
  function prepareWave(s){
    const key=s.map+":"+s.wave;
    if(visited===key)return;visited=key;
    const sounds=new Set();
    for(const e of [...s.enemies,...s.queue,...preview(s)]){
      if(e.boss!=null)sounds.add("chief-death-"+e.boss);
      else sounds.add("hull-death-"+(e.model>>3));
    }
    for(const b of s.buildings)if(b.work==null)for(const t of components(b)){
      const mode=towers[t.type].mode;
      sounds.add("weapon-"+mode);sounds.add("impact-"+impactId(mode));sounds.add("impact-"+impactId(mode,true));
    }
    // El primer ataque de una oleada ya tiene su material. Las variantes
    // secundarias se cargan después, bajo el mismo límite LRU.
    for(const name of sounds)buffer(name+"-0");
    // Las variantes se decodifican en cuanto se usan. Esto evita ráfagas
    // de trabajo del decodificador al comenzar cada oleada.
  }
  function prepare(s){
    if(!on||!init())return;
    for(const name of common)buffer(name);
    for(const mode of modes)buffer("weapon-"+mode+"-0");
    buffer("amb-machine");buffer("amb-fire");
    for(const name of ["footstep","crawler","treads","rotor"])buffer(name+"-0");
    if(s){prepareWave(s);buffer("amb-"+weatherNames[climate(s).sky]);buffer("region-"+mapFor(s).sector);}
    buffer("score-bed");buffer("score-siege");
  }
  function wake(){
    if(!on||!init())return;
    unlocked=true;
    if(ctx.state==="suspended")ctx.resume().catch(()=>{});
    prepare();startMusic();
  }
  function score(combat,s=null,now=performance.now(),fireCount=0){
    activeFires=fireCount;
    if(!ctx||closed||!on||!unlocked||ctx.state!=="running")return;
    if(now-lastScore<135)return;
    lastScore=now;
    startMusic();
    const boss=s?.enemies.some(e=>e.boss!=null);
    gainTo(loops.get("score-siege")?.gain,combat?(boss?.69:.46):0,1.10);
    gainTo(loops.get("score-bed")?.gain,combat?.64:.94,1.05);
    if(!s)return;
    const {sky}=climate(s);
    prepareWave(s);changeRegion(mapFor(s).sector);
    changeWeather(weatherNames[sky],mapFor(s).sector);
    if(!loops.has("amb-machine"))buffer("amb-machine").then(audio=>{
      if(!closed&&on&&weatherName&&!loops.has("amb-machine"))startLoop("amb-machine",audio,.21,ctx.currentTime,null,ambienceBus);
    });
    if(activeFires){
      if(!loops.has("amb-fire"))buffer("amb-fire").then(audio=>{
        if(!closed&&on&&activeFires&&weatherName&&!loops.has("amb-fire"))startLoop("amb-fire",audio,.25,ctx.currentTime,null,ambienceBus);
      });
      gainTo(loops.get("amb-fire")?.gain,Math.min(.38,.11+activeFires*.025),.55);
    }else removeLoop("amb-fire",.6);
    if(combat&&s.enemies.length){
      const e=s.enemies[Math.floor(now/240)%s.enemies.length];
      const type=has(e,"fly")?"rotor":family(e)==="diesel"?"treads":family(e)==="mutant"?"crawler":"footstep";
      fx({type,n:e.id+Math.floor(now/250)},(e.x/mapFor(s).width-.5)*1.35);
    }
    if(sky===5){
      const strike=stormClock(now*.001,s.map);
      if(strike.age<.45&&strike.cycle!==thunder){
        thunder=strike.cycle;fx("thunder",Math.sin(strike.cycle*3.1)*.4);
      }
    }
  }
  function leaveScene(){
    activeFires=0;
    weatherPending="";regionPending="";visited="";
    if(regionName)removeLoop(regionName,1.4);regionName="";
    if(weatherName)removeLoop("amb-"+weatherName,.5);
    removeLoop("amb-machine",.5);removeLoop("amb-fire",.5);weatherName="";
    gainTo(loops.get("score-siege")?.gain,0,.5);
    gainTo(loops.get("score-bed")?.gain,.91,.9);
  }
  return {
    wake,prepare,fx,score,leaveScene,get on(){return on;},
    toggle(){
      on=!on;
      if(on){wake();if(master)gainTo(master,.81,.18);fx("click");}
      else if(ctx){gainTo(master,0,.085);const ticket=epoch;setTimeout(()=>{if(!on&&epoch===ticket&&!closed)ctx?.suspend().catch(()=>{});},180);}
    },
    visibility(hidden){
      if(!ctx||closed)return;
      if(hidden)ctx.suspend().catch(()=>{});
      else if(on&&unlocked)ctx.resume().catch(()=>{});
    },
    get diagnostics(){return {voices:voices.size,started,dropped,loops:[...loops.keys()],decoded:buffers.size,running:ctx?.state==="running"};},
    destroy(){
      closed=true;epoch++;voices.clear();loops.clear();buffers.clear();ready.clear();
      for(const job of requests.splice(0))job.resolve(null);
      if(ctx)ctx.close().catch(()=>{});
    }
  };
}
