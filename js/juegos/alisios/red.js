// Bitácora ordenada. Cada lote lleva una clave idempotente. Solo el anfitrión impulsa
// el reloj. Un cliente que vuelve reproduce la bitácora sin enviar pasos atrasados.
import {esc} from "../../util.js";
import {maps} from "./mapas.js";
import {crew,difficulty} from "./catalogo.js";
import {step,done,TICK,REV} from "./motor.js";
import {button,face,join} from "./interfaz.js";
import {roles} from "./logistica.js";
import {missions} from "./operaciones.js";

export function network({sb,uid,name,toast,update,play,ended}){
  let rows=[],status="",watcher,active=null,generation=0,gate=false,capability=false,legacyCapability=false,versionSix=false,versionSeven=false,probeAt=0,probeState="checking";
  const mine=r=>r.users.indexOf(uid);
  function disconnect(){
    generation++;clearInterval(watcher);watcher=null;
    active=null;joined=null;rows=[];gate=false;status="";
  }
  function lobby(){
    const showRow=r=>{
      const index=mine(r),playing=r.status==="playing",host=index===0;
      const slots=join(r.names,(v,i)=>`<div class="al-row">${face(r.pilots[i])}<span>${esc(v)} · ${crew[r.pilots[i]].name}${i===0?" · Anfitrión":""}
        <small style="color:${roles[r.settings?.roles?.[i]??0].color}">${roles[r.settings?.roles?.[i]??0].name}</small></span></div>`);
      const rolePicker=index>=0&&!playing?`<div class="al-role-grid">${join(roles,(q,i)=>button("lobby-role",q.name,r.settings?.roles?.[index]===i?"chosen":"",r.id+"|"+i))}</div>`:"";
      const actions=playing?(index>=0?button("rejoin","Retomar","primary",r.id):""):index<0?button("join","Unirme","primary",r.id,r.users.length>=4):host?button("start","Despegar","primary",r.id,r.users.length<2):"Esperando al anfitrión";
      return `<section><small>${difficulty[r.level].name} · Rev. ${r.revision} · ${r.users.length}/4 pilotos · ${playing?"En vuelo":"En hangar"}</small>
        <h4>${maps[r.zone].name}</h4><p>${missions[r.settings?.mission??0].name} · ${r.settings?.minutes===180?"Maratón":r.settings?.minutes?r.settings.minutes+" min":"Clásica"}</p>${slots}${rolePicker}<div class="al-row">${actions}
        ${host||index>=0&&!playing?button("leave",host?"Cerrar sala":"Salir de la sala","danger",r.id):""}</div></section>`;
    };
    const current=rows.filter(r=>r.status==="lobby"||r.status==="playing"&&mine(r)>=0);
    const finished=rows.filter(r=>r.status==="finished").sort((a,b)=>b.score-a.score);
    return `<header>${button("home","‹ Volver","subtle")}<b>Red de viajeros</b></header>
    <main class="al-page"><h2>Cooperativo</h2><p>Compartí las reservas, la energía y las rutas. Especializá a los comandantes, coordiná combinaciones espaciales y respondé a solicitudes de apoyo.</p>
    <div class="al-crew"><section><h3>Mismo dispositivo</h3><p>De dos a cuatro comandantes alternan desde la tripulación. Funciona sin conexión.</p>
    <div class="al-row">${button("new","2 jugadores","primary","local2")}${button("new","3 jugadores","","local3")}${button("new","4 jugadores","","local4")}</div></section>
    <section><h3>En línea</h3><p>${sb?status||(capability?"De 2 a 4 viajeros. El anfitrión debe mantener la partida abierta para avanzar.":"Comprobando las salas del planeta…"):"Ingresá como viajero para jugar en red."}</p>
    ${sb?button("new","Crear sala","","host",!capability||!!status):""}</section></div>
    ${current.length?`<h4>Salas</h4><div class="al-crew">${join(current,showRow)}</div>`:""}
    ${finished.length?`<h4>Marcas de las últimas salas</h4>${join(finished,r=>`<div class="al-score"><span>${maps[r.zone].name} · ${esc(r.names.join(", "))} · ${r.score} pts</span>${mine(r)>=0?button("rejoin","Ver partida","",r.id):""}</div>`)}`:""}</main>`;
  }
  function watch(){
    if(!sb||watcher)return;
    const id=generation;
    async function refresh(){
      if(document.hidden||id!==generation||gate||active)return;
      try{
        const wasCapable=capability,wasLegacy=legacyCapability,wasSix=versionSix,wasSeven=versionSeven;
        const {data,error}=await sb.from("alisios_rooms").select("id,users,names,pilots,zone,level,seed,revision,status,score,settings").in("revision",[5,6,7,REV]).order("updated_at",{ascending:false}).limit(60);
        if(gate||id!==generation||active)return;
        let message=error?(["PGRST205","42P01","42703","PGRST204"].includes(error.code)?"Falta instalar las partes 30 a 35 en Supabase.":"Sin conexión con el hangar. Reintentando…"):"";
        if(!error&&!capability&&Date.now()-probeAt>15000){
          probeAt=Date.now();
          const [check,seven,previous,old]=await Promise.all([sb.rpc("alisios_inmersion_version"),sb.rpc("alisios_simplicidad_version"),sb.rpc("alisios_identidad_version"),sb.rpc("alisios_operaciones_version")]);
          if(gate||id!==generation||active)return;
          capability=!check.error&&check.data===REV;
          legacyCapability=!old.error&&old.data===5;versionSix=!previous.error&&previous.data===6;versionSeven=!seven.error&&seven.data===7;
          probeState=capability?"ready":!check.error||["PGRST202","42883"].includes(check.error?.code)?"missing":"unknown";
        }
        if(!message&&!capability)message=probeState==="missing"?"Falta activar Alisios 8 (parte 35 del instalador SQL). Podés retomar las salas de revisión 5 disponibles.":
          "Comprobando acceso a las operaciones en línea…";
        const next=(data||[]).filter(r=>(r.revision===REV?capability:r.revision===7?versionSeven:r.revision===6?versionSix:r.revision===5&&legacyCapability)&&r.status!=="closed"&&maps[r.zone]);
        const changed=wasCapable!==capability||wasLegacy!==legacyCapability||wasSix!==versionSix||wasSeven!==versionSeven||status!==message||JSON.stringify(rows)!==JSON.stringify(next);
        status=message;rows=next;
        const started=rows.find(r=>r.status==="playing"&&mine(r)>=0&&joined===r.id);
        if(started)return start(started);
        if(changed)update();
      }catch{if(id===generation){status="No hay conexión. Reintentando…";update();}}
    }
    watcher=setInterval(refresh,2200);refresh();
  }
  let joined=null;
  function start(r){
    const seat=mine(r);if(seat<0||active)return;
    clearInterval(watcher);watcher=null;joined=null;
    active={id:r.id,revision:r.revision,seat,cursor:0,events:[],out:[],batch:null,busy:false,due:0,debt:0,frame:0,catching:true,errors:0};
    play(r,seat);
  }
  async function call(action,room=null,cfg={}){
    const revision=room?rows.find(r=>r.id===room)?.revision||REV:REV;
    if(gate||!(revision===5?legacyCapability:revision===6?versionSix:revision===7?versionSeven:capability))return;
    gate=true;const gen=generation;
    try{
      const {data:r,error}=await sb.rpc("alisios_room_v"+revision,{p_action:action,p_room:room,p_zone:cfg.map??0,p_level:cfg.level??0,p_pilot:cfg.pilots?.[0]??0,p_name:(name.trim()||"Viajero").slice(0,40),
        p_settings:{minutes:cfg.minutes??20,mission:cfg.mission??0,support:cfg.support??{},role:cfg.roles?.[0]??0,loadout:cfg.loadouts?.[0]??{}}});
      if(generation!==gen)return;
      if(error||!r)throw Error(error?.message||"Sala no disponible.");
      if(action==="leave")joined=null;
      else if(r.status==="playing")return start(r);
      else joined=r.id;
      rows=[r,...rows.filter(q=>q.id!==r.id)].filter(q=>q.status!=="closed");
      status="";update();gate=false;watch();
    }catch(err){if(generation===gen)toast(err.message);}
    finally{if(gen===generation)gate=false;}
  }
  function action(key,id,choose){
    if(key==="lobby-role"){
      const [room,role]=id.split("|");return call("role",room,{roles:[Number(role)]});
    }
    const r=rows.find(row=>row.id===id);
    if(!r)return;
    if(key==="join"){clearInterval(watcher);watcher=null;choose(r);}
    else if(key==="rejoin")start(r);
    else call(key,id);
  }
  async function poll(a){
    if(a.busy||a!==active||a.finished)return;
    a.busy=true;
    if(!a.batch){
      const ticks=a.catching?0:Math.min(a.revision===5?20:80,Math.floor(a.debt));
      a.debt-=ticks;
      a.batch={p_room:a.id,p_after:a.cursor,p_token:crypto.randomUUID(),p_steps:ticks,p_cmds:a.catching?[]:a.out.splice(0,8),p_score:a.score??null};
    }
    const sent=a.batch;
    try{
      const {data,error}=await sb.rpc("alisios_sync_v"+a.revision,sent);
      if(a!==active)return;
      if(error)throw error;
      if(data.status==="closed"){ended();return;}
      a.errors=0;a.batch=null;
      for(const row of data.events){
        if(row.n<=a.cursor)continue;
        a.events.push(row);a.cursor=row.n;
      }
      a.catching=a.cursor<data.last;
      if(a.catching||a.out.length||a.score!=null)a.due=0;
      if(data.status==="finished"&&a.cursor===data.last)a.finished=true;
    }catch(err){
      if(active===a&&++a.errors%5===1)toast("Reconectando con la sala…");
      a.due=1.5;
    }finally{
      a.busy=false;
      if(active===a&&a.score!=null&&!a.finished)setTimeout(()=>poll(a),Math.max(100,a.due*1000));
    }
  }
  function advance(s,dt,process,speed=1){
    const a=active;if(!a)return;
    const phase=s.phase,queued=a.events.reduce((n,r)=>n+r.steps,0);
    const rate=phase==="plan"?1:a.seat?Math.max(1,Math.min(8,Math.ceil(queued/7))):speed;
    a.frame=Math.min(48,a.frame+dt*TICK*rate);
    let budget=a.catching||a.events.length>10?600:Math.max(Math.floor(a.frame),phase==="battle"?Math.min(10,Math.ceil(queued/10)):0);
    const deadline=performance.now()+9;
    while(a.events.length&&!done(s)){
      const row=a.events[0];
      if(!row.applied){
        for(const cmd of row.cmds)process(row.seat,cmd);
        row.applied=true;
      }
      while(budget>0&&row.steps>0){
        step(s);budget--;row.steps--;a.frame=Math.max(0,a.frame-1);
        if(performance.now()>deadline||!a.catching&&s.phase!==phase){budget=0;break;}
      }
      if(row.steps>0)break;
      a.events.shift();
    }
    if(!a.events.length)a.frame=Math.min(1,a.frame);
    const running=s.phase==="battle"||s.wait>0;
    if(!a.seat&&!a.catching&&running)a.debt=Math.min(240,a.debt+dt*TICK*(s.phase==="plan"||a.revision===5?1:speed));
    if((a.due-=dt)<=0&&!a.busy&&!done(s)){
      a.due=running ? .32 : .73;poll(a);
    }
  }
  return {disconnect,watch,lobby,action,advance,get playing(){return !!active;},
    enter(cfg){return call(cfg.mode==="join"?"join":"create",cfg.mode==="join"?cfg.room:null,cfg);},
    send(cmd){
      if(!active||active.catching||active.out.length>=8){toast("Sincronizando la expedición…");return;}
      active.out.push(cmd);active.due=0;
    },
    finish(score){
      if(!active||active.seat!==0||active.finished)return;
      active.score=score;active.debt=0;active.out=[];poll(active);
    }};
}
