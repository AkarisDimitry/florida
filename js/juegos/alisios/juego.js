import {crew,powers,difficulty,ink} from "./catalogo.js";
import {climate,weather,cycles} from "./doctrina.js";
import {strip,animateRadio} from "./instrumentos.js";
import {maps,sectors,mapsInSector,dist,location,regions,pointId,mapFor} from "./mapas.js";
import {bosses} from "./bestiario.js";
import {REV,TICK,create,order,step,done,checkpoint,decision,profile,preview,refund,markTime} from "./motor.js";
import {battlefield,release} from "./vista.js";
import {orchestra} from "./sonido.js";
import * as html from "./interfaz.js";
import {statistics,towerStatistics} from "./estadisticas.js";
import {mountPlanet,orientPlanet,mapPurity} from "./planeta.js";
import {migrateV3Save,migrateV4Save,migrateV5Save,migrateV6Save,migrateV7Save} from "./migracion.js";
import {network} from "./red.js";
import {campaign,award,develop,regionSupport,equipment,hasPilot} from "./campana.js";
import {missions,modes,endurance,wavesOf} from "./operaciones.js";
import {roles} from "./logistica.js";
import {heatModes} from "./cartografia.js";
import {replayArchive,replayOf,driver,sameResult,validConfig,decodeArtifact,exportConfig,openingOf,practiceState,downloadArtifact} from "./repeticiones.js";
import {resourceAt,canRecover} from "./entorno.js";
import {esc} from "../../util.js";
const {button,dialog}=html,htmlTime=markTime;

export function mount({sb,uid,name,exit}){
  const root=document.createElement("dialog");
  root.id="alisios";root.setAttribute("aria-label","Alisios · El último invernadero");
  root.innerHTML='<div class="al-screen"></div><div class="al-modal"></div><div role="status" class="al-toast"></div>';
  document.body.append(root);root.showModal();
  const $=sel=>root.querySelector(sel);
  const screen=$(".al-screen"),modal=$(".al-modal");
  const ns="alisios-"+REV+"-"+uid+"-";
  const load=(key,def)=>{try{return JSON.parse(localStorage.getItem(ns+key))??def;}catch{return def;}};
  const save=(key,v)=>{try{localStorage.setItem(ns+key,JSON.stringify(v));}catch{toast("No hay espacio para guardar en este dispositivo.");}};
  const oldLoad=(key,rev=5)=>{try{return JSON.parse(localStorage.getItem("alisios-"+rev+"-"+uid+"-"+key));}catch{return null;}};
  const isNew=key=>{try{return localStorage.getItem(ns+key)===null;}catch{return true;}};
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const records=load("scores",oldLoad("scores",7)||oldLoad("scores",6)||oldLoad("scores")||oldLoad("scores",4)||oldLoad("scores",3)||{}),music=orchestra(load("audio",oldLoad("audio",7)??oldLoad("audio",6)??oldLoad("audio")??oldLoad("audio",4)??oldLoad("audio",3)??true));
  const camp=campaign(load("campaign",oldLoad("campaign",7)||oldLoad("campaign",6)||oldLoad("campaign")||{}),records),archive=replayArchive(uid);
  let pending=isNew("save")?(migrateV7Save(oldLoad("save",7))||migrateV6Save(oldLoad("save",6))||migrateV5Save(oldLoad("save"))||migrateV4Save(oldLoad("save",4))||migrateV3Save(oldLoad("save",3))):load("save",null);
  let archiveGeneration=0,replayList=[],shared=[],compare=[],replay=null,replayRecord=null,replayTarget=null,shareData=null,shareRecord=null,importData=null,practice=false,awardResult=null;
  try{
    if(isNew("save"))localStorage.setItem(ns+"save",JSON.stringify(pending));
    if(isNew("scores"))localStorage.setItem(ns+"scores",JSON.stringify(records));
  }catch{}
  let s,view="home",sheet="",catalog={},board,planet,stop=false,raf;
  let cfg={pilot:0,pilots:[0,1,2,3],map:0,level:1,mode:"solo",edit:0,minutes:20,mission:0,roles:[0,2,3,4],mods:[-1,-1,-1,-1],localCount:2,campaign:camp},ui={},names=[];
  let previous=0,lastHud=0,elapsed=0,lastSave=0,toastTimer,completed=false;
  const net=network({sb,uid,name,toast,update:()=>{if(!stop&&view!=="board")show("coop");},
    play(row,index){if(stop)return;names=row.names;begin(create({...row.settings,rules:row.revision,pilots:row.pilots,seed:row.seed,map:row.zone,level:row.level}),index,{id:"room-"+row.id});},
    ended(){if(!stop&&view==="board"&&!completed){home();toast("La sala se cerró.");}}});
  function toast(text){
    $(".al-toast").textContent=text;clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>$(".al-toast").textContent="",3300);
  }
  const mine=()=>s.players[ui.seat];
  const selected=()=>s.buildings.find(b=>b.site===ui.site);
  function overlay(content="",id=""){
    sheet=id;modal.innerHTML=content;
    screen.inert=!!id;
    if(id)modal.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
  }
  function show(next){
    if(next==="replays"&&view==="replays"&&$(".al-replay-page")){
      const fresh=document.createElement("template");fresh.innerHTML=html.replaysView(replayList,shared,compare);
      for(const selector of [".al-replay-compare",".al-replay-list",".al-shared-list"]){
        const old=$(selector),replacement=fresh.content.querySelector(selector);
        if(old&&replacement)old.replaceChildren(...replacement.childNodes);
      }
      return;
    }
    if(next==="maps"&&view==="maps"&&planet){
      const panels=html.planetPanels(cfg,records);
      const selectors={summary:".al-planet-summary",toolbar:".al-planet-toolbar",regions:".al-planet-regions",
        detail:".al-planet-detail",locations:".al-planet-locations",difficulty:".al-planet-footer"};
      for(const [k,sel] of Object.entries(selectors)){
        const el=$(sel),scroll=el.scrollTop;
        el.innerHTML=panels[k];el.scrollTop=scroll;
      }
      html.routes(screen);planet.update(records);return;
    }
    if(view!==next){screen.scrollTop=0;overlay();}
    if(planet){planet.destroy();planet=null;}
    view=next;
    const scroll=screen.scrollTop;
    if(next==="maps"&&!cfg.orbit)orientPlanet(cfg);
    screen.innerHTML=next==="home"?html.home(pending,records,!!sb,music.on,camp):next==="maps"?html.chooseMap(cfg,records):
      next==="crew"?html.chooseCrew(cfg):next==="atlas"?html.archives(catalog):next==="coop"?net.lobby():next==="replays"?html.replaysView(replayList,shared,compare):html.recordsView(records);
    html.routes(screen);screen.scrollTop=scroll;
    if(next==="maps")planet=mountPlanet($(".al-orbit-visual"),cfg,records,id=>act("map",String(id)));
  }
  async function saveGame(manual=false){
    if(!s||replay||practice||net.playing||done(s))return false;
    pending={...checkpoint(s),savedAt:Date.now()};
    const snapshot=pending,raw=JSON.stringify(snapshot);
    let local=false;
    if(raw.length<1500000)try{localStorage.setItem(ns+"save",raw);local=true;}catch{}
    try{
      if(!local||manual)await archive.putCheckpoint(raw);
      if(manual)toast("Expedición guardada · oleada "+(snapshot.wave||1)+"/"+wavesOf(snapshot));
      return true;
    }catch{
      if(!local)try{localStorage.setItem(ns+"save",raw);local=true;}catch{}
      if(manual||!local)toast(local?"Expedición guardada en este dispositivo.":"No hay espacio para guardar esta expedición.");
      return local;
    }
  }
  function home(){
    saveGame();music.leaveScene();board?.destroy();board=s=null;replay=null;replayTarget=null;practice=false;root.removeAttribute("data-replay");net.disconnect();
    names=[];overlay();show("home");
  }
  function begin(state,index=0,options={}){
    board?.destroy();s=state;view="board";completed=false;replay=null;replayRecord=null;practice=!!options.practice;awardResult=null;
    s.runId=options.id||s.runId||crypto.randomUUID();root.removeAttribute("data-replay");
    ui={seat:index,paused:false,speed:1,build:null,site:null,enemy:null,heat:"none",showNet:true};
    elapsed=previous=lastHud=0;
    for(let i=0;i<5;i++)root.style.setProperty("--meter"+i,"url("+strip(i)+")");
    overlay();screen.innerHTML=html.layout();
    board=battlefield($(".al-world"),$(".al-mini"),mapFor(s),select,music.fx,$(".al-camera"));
    music.prepare(s);hud();saveGame();
  }
  function chooseSeat(i){
    ui.seat=i;clear();toast("J"+(i+1)+" · "+crew[mine().pilot].name);
  }
  function clear(){ui.aim=false;ui.engineering=false;ui.site=ui.build=ui.enemy=null;overlay();hud();}
  // Mantener los botones vivos mientras avanzan la puntuación, las cargas y
  // el reloj, incluso con ocho veces más pasos. Un toque nunca se pierde por
  // volver a crear el elemento en medio de un evento de puntero.
  function reconcile(current,fresh){
    if(current.nodeType!==fresh.nodeType||current.nodeName!==fresh.nodeName||
      current.nodeType===1&&current.tagName==="BUTTON"&&(current.dataset.al!==fresh.dataset.al||current.dataset.v!==fresh.dataset.v)){
      current.replaceWith(fresh);return;
    }
    if(current.nodeType===3){if(current.nodeValue!==fresh.nodeValue)current.nodeValue=fresh.nodeValue;return;}
    if(current.nodeType!==1)return;
    if(current.classList.contains("al-face")&&current.dataset.pilot===fresh.dataset.pilot)return;
    for(const attr of [...current.attributes])if(!fresh.hasAttribute(attr.name)&&!(current.tagName==="DETAILS"&&attr.name==="open"))current.removeAttribute(attr.name);
    for(const attr of fresh.attributes)if(current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
    const old=[...current.childNodes],next=[...fresh.childNodes],count=Math.max(old.length,next.length);
    for(let i=0;i<count;i++){
      if(!old[i])current.append(next[i]);
      else if(!next[i])old[i].remove();
      else reconcile(old[i],next[i]);
    }
  }
  const stableControls=new Set([".al-top",".al-orders",".al-abilities",".al-wave-hud",".al-alert",".al-tactical",".al-radio"]);
  function hud(){
    if(!s)return;
    const p=mine();
    root.style.setProperty("--accent",ink[p.pilot%5]);
    const set=(sel,val)=>{
      const el=$(sel);
      if(el._prev!==val){
        if(stableControls.has(sel)&&el.children.length){
          const template=document.createElement("template");template.innerHTML=val;
          const shell=el.cloneNode(false);shell.append(...template.content.childNodes);
          reconcile(el,shell);el._prev=val;return;
        }
        if(sel==="aside"&&el.querySelector(".al-tower-telemetry")){
          const temp=document.createElement("template");temp.innerHTML=val;
          const telemetry=temp.content.querySelector(".al-tower-telemetry");
          if(telemetry){
            const current=el.querySelector(".al-tower-telemetry");
            const oldBody=el.cloneNode(true),newBody=temp.content.cloneNode(true);
            oldBody.querySelector(".al-tower-telemetry").innerHTML="";
            newBody.querySelector(".al-tower-telemetry").innerHTML="";
            const check=document.createElement("div");check.append(newBody);
            if(oldBody.innerHTML===check.innerHTML){
              current.replaceChildren(...telemetry.childNodes);el._prev=val;return;
            }
          }
        }
        const scroll=el.scrollTop;
        const prev=sel===".al-radio"&&el.querySelector(".al-face");
        el.innerHTML=val;
        if(prev&&prev.dataset.pilot===String(p.pilot))el.querySelector(".al-face").replaceWith(prev);
        el._prev=val;el.scrollTop=scroll;
      }
    };
    root.dataset.clan=p.pilot%5;
    set(".al-top",html.top(s,p,net.playing));
    set(".al-radio",html.radio(s,p));
    set(".al-weather",html.forecast(s));
    set(".al-wave-hud",html.waveHud(s,ui));
    set(".al-chief",ui.aim?`<div class="al-countdown">Tocá el objetivo · Esc cancela</div>`:html.bossBar(s));
    set(".al-mission-hud",html.missionHud(s,p,ui));
    set(".al-alert",replay?"":html.alertHud(s));
    set(".al-lesson",html.lesson(s,ui));
    if(replay){
      const controls=$(".al-tactical"),key=[ui.paused,ui.speed].join("/");
      if(controls._replay!==key||!controls.querySelector("input")){
        controls._replay=key;controls.innerHTML=html.replayControls(replay,ui);
      }
      const slider=controls.querySelector("input"),out=controls.querySelector("output");
      if(document.activeElement!==slider)slider.value=replayTarget??replay.tick;
      out.textContent=htmlTime(replay.tick)+" / "+htmlTime(replay.total);
    }else set(".al-tactical",html.tacticsHud(s,ui));
    set(".al-abilities",replay?"":html.abilities(s,p));
    set(".al-orders",replay?"":html.orders(s,p,ui,net.playing));
    const selectedPanel=!ui.aim&&(ui.site!=null||ui.build!=null);
    const desktopPanel=!matchMedia("(max-width:950px),(max-height:580px)").matches;
    if(replay||selectedPanel||desktopPanel)set("aside",replay?"":html.rail(s,ui));
    $("aside").classList.toggle("visible",selectedPanel);
    if(replay)return;
    if(!done(s)&&p.choice.length&&sheet!=="hand")overlay(html.hand(p,s,net.playing,ui.paused),"hand");
    if(sheet==="hand")$("[data-timer]").textContent=Math.ceil(s.wait/TICK);
    if(sheet==="hand"&&!p.choice.length)overlay();
    if(sheet==="team"){
      const key=[s.phase,p.role,p.ready,p.supportReady>s.clock,Math.ceil(Math.max(0,p.supportReady-s.clock)/20),
        [18,28,35].map(n=>p.cash>=n),s.ops.requests.map(r=>[r.id,r.done]),s.players.map(q=>q.role)].join("/");
      if(modal._team!==key&&$(".al-paper")){
        modal._team=key;const scroll=$(".al-paper").scrollTop;
        const template=document.createElement("template");template.innerHTML=html.team(s,ui.seat,names,net.playing,ui.site);
        reconcile(modal.firstElementChild,template.content.firstElementChild);$(".al-paper").scrollTop=scroll;
      }
      for(const q of s.players){
        const row=modal.querySelector('[data-team-seat="'+q.id+'"]');
        if(!row)continue;
        const cash=row.querySelector(".al-price")?.lastChild,stats=row.querySelector("[data-team-stats]");
        if(cash?.nodeType===3)cash.nodeValue=" "+q.cash;
        if(stats)stats.textContent=roles[q.role||0].name+" · "+(q.ready?"Listo · ":"")+q.kills+" bajas · "+Math.round(q.damage)+" daño";
      }
    }
    if(sheet==="detail"&&ui.enemy!=null){
      const e=s.enemies.find(e=>e.id===ui.enemy),key=e?[e.id,e.bossStage,Math.floor(e.hp/e.max*20),e.shield>0,!!e.stageCast].join("/"):"gone";
      if(modal._enemy!==key&&$(".al-paper")){
        modal._enemy=key;const scroll=$(".al-paper").scrollTop;
        overlay(dialog("Telemetría de combate",e?html.enemyInfo(e):"<p>El objetivo salió del radar.</p>"),"detail");$(".al-paper").scrollTop=scroll;
      }
    }
    if(sheet==="research"||sheet==="balance"){
      const key=[sheet,p.cash,p.policy,p.tech,s.water,s.food,s.clean,s.wave,s.buildings.length,climate(s).sky,climate(s).phase].join("/");
      if(modal._last!==key){
        const scroll=$(".al-paper").scrollTop;
        modal._last=key;overlay(sheet==="balance"?html.balance(s,p):html.research(s,p),sheet);
        $(".al-paper").scrollTop=scroll;
      }
    }
  }
  function process(index,cmd){
    const result=order(s,index,cmd);
    if(index!==ui.seat)return;
    if(!result&&cmd.op==="power"&&!s.enemies.length){toast("Todavía no hay blancos en la vía. El poder sigue listo.");return;}
    if(!result){toast("Orden no disponible. Revisá los recursos y el estado de la oleada.");return;}
    if(["support","assist","request","repair","combo","engineer","role"].includes(cmd.op)){modal._team="";if(["repair","combo","engineer"].includes(cmd.op))overlay();}
    if(cmd.op==="card")music.fx("card");
    if(cmd.op==="mark")toast(cmd.value?"Blanco prioritario fijado.":"Marca retirada.");
    if(["merge","lead","reroll","card","sell","up","ready","build","target","mark"].includes(cmd.op))overlay();
    if(["build","sell","ready","card"].includes(cmd.op)){
      ui.site=ui.build=null;$("aside").scrollTop=0;
    }
    if(!net.playing&&s.players.length>1&&(cmd.op==="ready"&&cmd.value||cmd.op==="card")){
      const other=s.players.find(q=>q!==mine()&&(cmd.op==="card"?q.choice.length:!q.ready&&s.phase==="plan"));
      if(other)chooseSeat(other.id);
    }
  }
  function send(op,value,site=ui.site){
    if(!s||replay)return;
    const cmd={op,value,site};
    if(net.playing)net.send(cmd);
    else{process(ui.seat,cmd);saveGame();hud();}
  }
  function select(p,held=false,prop=null){
    if(sheet||done(s)||replay)return;
    const machine=s.enemies.filter(e=>dist(p,e)<(e.boss!=null?80:ui.aim?76:47)).sort((a,b)=>dist(a,p)-dist(b,p))[0];
    const near=s.buildings.filter(b=>dist(b,p)<42||dist({x:b.x,y:b.y-(b.altitude||0)*10},p)<44)
      .sort((a,b)=>dist(a,p)-dist(b,p))[0];
    const spot=near?{...near,id:near.site}:location(mapFor(s),p);
    if(ui.aim){
      if(machine){ui.aim=false;send("mark",machine.id);}
      else{ui.aim=false;toast("Selección cancelada.");hud();}
      return;
    }
    if(ui.engineering&&spot){ui.engineering=false;ui.site=spot.id;overlay(html.engineering(s,mine(),ui.site),"engineering");return;}
    const objective=s.ops.objectives.filter(o=>dist(o,p)<65).sort((a,b)=>dist(p,a)-dist(p,b))[0];
    if(!held&&objective&&ui.build==null&&(!machine||dist(objective,p)<dist(machine,p))){
      ui.site=pointId(objective.x,objective.y,mapFor(s));overlay(dialog("Objetivo de misión",html.missionSummary(s,mine())),"mission");return;
    }
    const resource=resourceAt(s,p);
    if(!held&&!near&&!machine&&resource&&ui.build==null){
      const used=s.ops.recovered?.[resource.id]!=null;
      overlay(dialog(resource.name,`<p>${resource.amount} ${({cash:"chatarra",water:"agua",food:"alimento"})[resource.resource]}</p>
        <p>${resource.benefit} en las defensas dentro de 230 m tras recuperarlo.</p>
        ${used?"<b>Recuperado</b>":button("recover",canRecover(s,ui.seat,resource.id)?"Recuperar":"Construí una instalación a menos de 270 m","primary block",resource.id,!canRecover(s,ui.seat,resource.id))}`),"resource");return;
    }
    if(!held&&machine&&ui.build==null&&(!spot||!s.buildings.some(b=>b.site===spot.id)||dist(machine,p)<dist(spot,p))){
      ui.enemy=machine.id;
      overlay(dialog("Telemetría de combate",html.enemyInfo(machine)),"detail");return;
    }
    if(s.rules>=8&&!held&&!near&&!machine&&prop&&ui.build==null&&spot){
      overlay(dialog(prop.name,`<p>${esc(prop.text)}</p>${button("terrain-build","Construir aquí","primary block",spot.id)}`),"terrain-detail");return;
    }
    if(!spot){toast("Dejá libre el núcleo y un margen en los bordes.");return;}
    ui.site=spot.id;ui.enemy=null;if(selected())ui.build=null;
    hud();$("aside").scrollTop=0;
  }
  function finish(){
    completed=true;music.fx(s.phase);
    if(!practice&&!net.playing){pending=null;save("save",null);archive.clearCheckpoint().catch(()=>{});}
    const r=replayOf(s,s.runId);if(r){replayRecord=r;archive.put(r).catch(()=>toast("No se pudo guardar la repetición. Podés exportarla."));}
    if(!practice){
      awardResult=award(camp,s,s.runId);save("campaign",camp);
      if(awardResult?.rewards.length)toast("¡"+awardResult.rewards.map(m=>m.name).join(" · ")+"!");
    }
    const k=s.map+"-"+s.level,old=records[k],win=s.phase==="win";
    if(!practice&&(!old||win&&!old.win||win===old.win&&old.score<s.score)){
      records[k]={map:s.map,level:s.level,seed:s.seed,score:s.score,win,team:s.players.length,pilot:mine().pilot,minutes:s.ops.minutes,mission:s.ops.mission};
      save("scores",records);
    }
    if(!practice&&net.playing)net.finish(s.score);
    showResults();
  }
  function loop(now){
    if(stop)return;
    raf=requestAnimationFrame(loop);
    const diff=Math.max(0,Math.min(.2,(now-(previous||now))/1000));
    previous=now;
    if(!s||document.hidden)return;
    if(replay){replayLoop(now,diff);return;}
    const phase=s.phase;
    if(!completed){
      if(net.playing)net.advance(s,diff,process,ui.speed);
      else if(!ui.aim&&!ui.paused&&(!sheet||sheet==="hand")&&(phase==="battle"||s.wait>0)){
        elapsed+=diff*TICK*(phase==="plan"?1:ui.speed);
        const deadline=performance.now()+9;
        while(elapsed>=1&&s.phase===phase){elapsed--;step(s);if(performance.now()>deadline)break;}
        // Limita la deuda visual durante picos de carga sin saltar ticks.
        elapsed=Math.min(elapsed,8*TICK);
      }
      if(s.phase!==phase){
        ui.site=ui.build=null;ui.aim=false;
        if(s.phase==="battle"){elapsed=0;overlay();}
        if(s.phase==="plan"){ui.paused=ui.lesson!=null;elapsed=0;if(!net.playing)ui.seat=0;overlay();}
      }
      if(now-lastHud>225||s.phase!==phase){hud();lastHud=now;}
      if(done(s))finish();
      else if(now-lastSave>(endurance(s)?6000:4000)||s.phase!==phase){saveGame();lastSave=now;}
    }
    if(!reduced.matches)animateRadio(root,s,now);
    const dial=$(".al-climate-round");
    if(dial)dial.style.setProperty("--day-angle",(s.clock%2000)/2000*360+"deg");
    board.draw(s,ui,now);
    music.score(s.phase==="battle"&&!ui.paused&&!sheet,s,now,board.fires);
  }
  function menu(){
    overlay(dialog(mapFor(s).name,`<p>${difficulty[s.level].name} · Semilla ${s.seed} · ${s.score} pts</p>
      <p>${net.playing?"El tiempo sigue en red. Volvé desde Cooperativo para retomar la sala.":"La partida se guarda automáticamente en este dispositivo."}</p>
      <div class="al-row">${button("close","Continuar","primary")}${html.audioButton(music.on)}${button("full","Pantalla completa")}
      ${!net.playing&&!practice?button("save-now","Guardar ahora"):""}${button("statistics","Estadísticas")}${button("team","Tripulación")}${button("guide","Cómo jugar")}${button("home","Volver al hangar")}</div>`),"menu");
  }
  function ready(force){
    if(ui.lesson!=null&&ui.lesson!==9){toast("Completá la lección antes de lanzar la oleada.");return;}
    if(!force&&!s.buildings.some(b=>b.work==null)&&!mine().ready){
      overlay(dialog("No hay defensas",`<p>Instalá al menos una torre cerca de una curva para cubrir la ruta.</p>
        ${button("clear","Construir","primary")} ${button("force","Igual iniciar")}`),"warning");return;
    }
    send("ready",!mine().ready);
  }
  const close=()=>{
    if(sheet==="statistics"&&done(s)&&!replay){showResults(false);return;}
    if(sheet==="end"){home();return;}
    if(sheet==="campaign-base"){overlay(html.campaignView(camp),"campaign");return;}
    if((sheet==="campaign"||sheet==="share")&&s&&done(s)&&!replay){showResults(false);return;}
    if(sheet==="hand")return;
    ui.enemy=null;overlay();
  };
  function back(){
    if(sheet)return close();
    if(replay){openReplayArchive();return;}
    if(view==="board")return ui.site!=null||ui.build!=null?clear():menu();
    if(view==="home")exit();else home();
  }
  const launch=force=>{
    const eq=equipment(camp),count=cfg.mode==="local"?cfg.localCount:1;
    cfg.loadouts=Array.from({length:count},(_,i)=>({weapons:eq.weapons,tech:eq.tech,mod:eq.mods.includes(cfg.mods[i])?cfg.mods[i]:-1}));
    cfg.support=regionSupport(camp,cfg.map);
    if(cfg.mode==="host"||cfg.mode==="join")return net.enter(cfg);
    if(cfg.mode==="local"&&cfg.edit+1<count){cfg.edit++;show("crew");return;}
    if(!force&&pending)return overlay(dialog("Reemplazar partida",`<p>La expedición guardada de ${maps[pending.map].name} se reemplazará.</p>
      ${button("replace","Nueva expedición","primary")} ${button("resume","Retomar la anterior")}`),"confirm");
    const seed=cfg.seed??crypto.getRandomValues(new Uint32Array(1))[0];
    begin(create({...cfg,rules:8,seed,pilots:cfg.pilots.slice(0,count)}));
  };
  function showResults(animate=true){
    overlay(html.results(s,net.playing,mine().pilot,animate,awardResult,practice),"end");
  }
  async function openReplayArchive(){
    if(s)home();else overlay();
    const generation=++archiveGeneration;
    show("replays");
    const current=()=>!stop&&view==="replays"&&generation===archiveGeneration;
    try{
      const records=await archive.list();if(!current())return;
      replayList=records;compare=compare.filter(id=>replayList.some(r=>r.id===id));show("replays");
    }catch{if(current())toast("No se pudo abrir el archivo de repeticiones.");}
    if(!sb||!current())return;
    try{
      const results=await Promise.all([5,6,7,8].map(async revision=>{
        const {data,error}=await sb.from("alisios_configs_v"+revision).select("id,owner_id,name,config,created_at").order("created_at",{ascending:false}).limit(60);
        return error?[]:(data||[]).map(r=>({...r,revision}));
      }));
      if(!current())return;
      shared=results.flat().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).flatMap(r=>{try{return [{...r,own:r.owner_id===uid,config:validConfig({...r.config,rules:r.revision===5?5:r.config.rules})}];}catch{return [];}});
      show("replays");
    }catch{}
  }
  function resetReplayBoard(){
    board?.destroy();screen.innerHTML=html.layout();
    board=battlefield($(".al-world"),$(".al-mini"),mapFor(s),()=>{},music.fx,$(".al-camera"));
    lastHud=0;hud();
  }
  function openReplay(record){
    if(!record)return;
    try{
      if(s&&!done(s))saveGame();
      replay=driver(record,true);replayRecord=record;s=replay.state;
      view="board";completed=true;replayTarget=null;elapsed=previous=0;
      root.dataset.replay="yes";
      ui={seat:0,paused:false,speed:4,replay:true,site:null,enemy:null,heat:"none",showNet:true};
      for(let i=0;i<5;i++)root.style.setProperty("--meter"+i,"url("+strip(i)+")");
      overlay();resetReplayBoard();music.prepare(s);
    }catch(err){toast(err.message);replay=null;}
  }
  function replayLoop(now,diff){
    try{
      const before=s;
      if(replayTarget!=null){
        if(replay.advance(replayTarget,600))replayTarget=null;
      }else if(!ui.paused&&!replay.complete){
        elapsed+=diff*TICK*ui.speed;
        const n=Math.floor(elapsed);elapsed-=n;
        if(n)replay.advance(replay.tick+n);
      }
      s=replay.state;if(s!==before)resetReplayBoard();
      if(replay.complete&&!ui.verified){
        ui.paused=true;ui.verified=true;
        toast(sameResult(s,replay.data.result)?"Repetición completa · resultado verificado.":"El resultado no coincide con el archivo.");
      }
      if(now-lastHud>120){hud();lastHud=now;}
      board.draw(s,ui,now);music.score(!ui.paused&&s.phase==="battle",s,now,board.fires);
    }catch(err){ui.paused=true;replayTarget=null;toast(err.message);}
  }
  function replaySeek(value){
    if(!replay)return;
    replayTarget=Math.max(0,Math.min(replay.total,Number(value)||0));ui.paused=true;ui.verified=false;elapsed=0;
  }
  function sharing(config,record=null){
    shareData={kind:"alisios-config",revision:REV,config:validConfig({...config,opening:record?openingOf(record):config.opening})};shareRecord=record;
    const c=shareData.config;
    overlay(dialog("Compartir configuración",`<h4>${maps[c.map].name} · ${missions[c.mission].name}</h4>
      <p>Semilla ${c.seed} · ${difficulty[c.level].name} · ${c.minutes===360?"Endless · ∞":c.minutes===180?"Maratón · "+(40+20*c.level)+" oleadas":c.minutes?c.minutes+" min":"Clásica"} · ${c.pilots.length} comandante(s).</p>
      <p>Incluye planos, comandantes, roles, apoyo regional y ${c.opening.length} decisiones del despliegue inicial.</p>
      <div class="al-row">${button("download-config","Descargar archivo","primary")}${button("copy-config","Copiar código")}
      ${sb?button("publish-config","Compartir en el hangar"):""}${record&&!record.partial?button("download-shared-replay","Descargar repetición"):""}</div>`),"share");
  }
  async function publishConfig(){
    if(!sb||!shareData)return;
    try{
      const {error}=await sb.rpc("alisios_share_v"+REV,{p_name:(name.trim()||"Viajero").slice(0,40),p_config:shareData.config});
      if(error)throw error;
      toast("Configuración compartida en el hangar.");
      if(view==="replays")openReplayArchive();else close();
    }catch{toast("El hangar compartido necesita la parte 32 de Supabase.");}
  }
  function practiceConfig(config){
    importData=validConfig(config);
    const c=importData;
    overlay(dialog("Practicar una configuración",`<h4>${maps[c.map].name} · ${missions[c.mission].name}</h4>
      <p>${difficulty[c.level].name} · ${c.minutes===360?"Endless · ∞":c.minutes===180?"Maratón · "+(40+20*c.level)+" oleadas":c.minutes?c.minutes+" min":"Clásica"} · Semilla ${c.seed}</p>
      <div class="al-row">${html.join(c.pilots,(p,i)=>`<span>${html.face(p)} J${i+1} · ${crew[p].name}</span>`)}</div>
      <p>Probá el equipamiento y las ${c.opening.length} decisiones del despliegue inicial en una expedición de práctica. Se archiva la repetición y se conserva tu campaña actual.</p>
      ${button("play-import","Iniciar práctica","primary block")}`),"import");
  }
  async function importArtifact(raw){
    try{
      const data=decodeArtifact(raw);
      if(data.kind==="alisios-config")practiceConfig(data.config);
      else{
        data.id="import-"+crypto.randomUUID();await archive.put(data);toast("Repetición importada.");overlay();openReplayArchive();
      }
    }catch(err){toast(err.message||"El archivo no es válido.");}
  }
  function act(key,v){
    const n=Number(v),b=s&&selected();
    if(replay&&!["replay-toggle","replay-speed","replay-exit","zoom","zoom-in","zoom-out","zoom-fit","close","statistics","intel","mission-overview","focus-objective","tactics","heat","net-overlay","boss-live"].includes(key))return;
    if(sheet==="hand"&&!["card","reroll","pause"].includes(key))return;
    switch(key){
      case "exit":exit();break;
      case "close":close();break;
      case "home":home();break;
      case "tutorial":{
        if(s)home();net.disconnect();const lesson=create({rules:8,map:0,level:0,pilots:[0],minutes:10,mission:0,loadouts:[{weapons:[160]}]});
        lesson.players[0].cash=1100;begin(lesson,0,{practice:true});ui.lesson=0;hud();break;
      }
      case "lesson-next":if(ui.lesson!=null){ui.lesson++;hud();}break;
      case "full":(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>toast("Pantalla completa no disponible."));break;
      case "sound":music.toggle();save("audio",music.on);s?menu():show(view);break;
      case "guide":overlay(html.guide(),"guide");break;
      case "records":case "maps":show(key);break;
      case "campaign":overlay(html.campaignView(camp),"campaign");break;
      case "base":overlay(html.baseSheet(camp,cfg.map),"base");break;
      case "campaign-base":cfg.map=n;overlay(html.baseSheet(camp,n),"campaign-base");break;
      case "develop":
        if(develop(camp,cfg.map,n)){
          save("campaign",camp);
          if(view==="maps")show("maps");
          overlay(html.baseSheet(camp,cfg.map),sheet==="campaign-base"?"campaign-base":"base");
        }else toast("Precisás créditos y un territorio recuperado.");
        break;
      case "neighbors":overlay(html.neighborsSheet(camp,cfg.map),"neighbors");html.routes(modal);break;
      case "neighbor-map":overlay();act("map",v);break;
      case "mission-config":overlay(html.missionConfig(cfg),"mission-config");break;
      case "duration":
        if(modes.some(m=>m.minutes===n)){cfg.minutes=n;if(n===360)cfg.mission=0;show("maps");overlay(html.missionConfig(cfg),"mission-config");}break;
      case "mission-type":
        if(missions[n]&&cfg.minutes!==360){cfg.mission=n;show("maps");overlay(html.missionConfig(cfg),"mission-config");}break;
      case "replays":openReplayArchive();break;
      case "replay-current":openReplay(replayRecord||replayOf(s,s.runId));break;
      case "replay-open":openReplay(replayList.find(r=>r.id===v));break;
      case "replay-toggle":
        if(replay.complete){replaySeek(0);ui.paused=false;}else ui.paused=!ui.paused;
        hud();break;
      case "replay-speed":ui.speed=ui.speed===1?2:ui.speed===2?4:ui.speed===4?8:1;hud();break;
      case "replay-exit":openReplayArchive();break;
      case "replay-file":{
        const r=replayList.find(r=>r.id===v);if(r&&!r.partial)downloadArtifact(r);break;
      }
      case "export-replay":
        if(replayRecord?.partial)toast("Guardado migrado. Reproducible desde este dispositivo.");
        else if(replayRecord)downloadArtifact(replayRecord);
        break;
      case "compare-toggle":compare=compare.includes(v)?compare.filter(id=>id!==v):[...compare.slice(-1),v];show("replays");break;
      case "compare":{
        const pair=compare.map(id=>replayList.find(r=>r.id===id));if(pair.length===2&&pair.every(Boolean))overlay(html.compareReplays(...pair),"compare");break;
      }
      case "export-config":sharing(exportConfig(s).config,replayRecord);break;
      case "share-saved":{
        const r=replayList.find(r=>r.id===v);if(r)sharing(r.config,r);break;
      }
      case "download-config":if(shareData)downloadArtifact(shareData);break;
      case "download-shared-replay":if(shareRecord&&!shareRecord.partial)downloadArtifact(shareRecord);break;
      case "copy-config":if(shareData)navigator.clipboard.writeText(JSON.stringify(shareData)).then(()=>toast("Configuración copiada.")).catch(()=>toast("Usá Descargar archivo para compartir."));break;
      case "publish-config":publishConfig();break;
      case "unshare":{
        const r=shared.find(r=>r.id===v&&r.own);if(!sb||!r)break;
        sb.from("alisios_configs_v"+r.revision).delete().eq("id",r.id).then(({error})=>{if(error)toast("No se pudo retirar la configuración.");else{shared=shared.filter(q=>q.id!==v);if(view==="replays")show("replays");}});
        break;
      }
      case "shared-load":{
        const r=shared.find(r=>r.id===v);if(r)practiceConfig(r.config);break;
      }
      case "play-import":
        if(importData)try{const state=practiceState(importData);net.disconnect();begin(state,0,{practice:true});}catch(err){toast(err.message);}
        break;
      case "paste-config":overlay(dialog("Importar código",`<textarea data-config-code rows="6" placeholder="Pegá el código de configuración"></textarea>${button("parse-config","Importar","primary block")}`),"paste");break;
      case "parse-config":try{importArtifact(JSON.parse($("[data-config-code]").value));}catch{toast("Código inválido.");}break;
      case "atlas":case "category":
        catalog={tab:n||0,filter:-1,role:-1,page:0};show("atlas");screen.scrollTop=0;break;
      case "filter":case "page":case "role":
        catalog.page=0;catalog[key]=n;show("atlas");screen.scrollTop=0;break;
      case "captain":overlay(html.captain(n),"detail");break;
      case "repeat":{
        const r=records[v];cfg={...cfg,map:r.map,level:r.level,pilots:[r.pilot,1,2,3],seed:r.seed,edit:0,mode:"solo",minutes:r.minutes??20,mission:r.mission??0,roles:[0,2,3,4]};show("crew");break;
      }
      case "resume":if(pending)begin(pending);break;
      case "save-now":saveGame(true);break;
      case "new":{
        if(s)home();net.disconnect();const local=v.startsWith("local"),count=local?Number(v.slice(5))||2:1;
        cfg={...cfg,revision:REV,mode:local?"local":v,localCount:local?count:2,seed:null,edit:0,roles:local||v==="host"?[1,2,3,4]:[0,2,3,4]};
        overlay();show("maps");break;
      }
      case "sector":{
        if(!sectors[n])break;
        const options=mapsInSector(n);
        cfg.map=(options.find(m=>mapPurity(records,m.id)<100)||options[0]).id;
        if(planet)planet.focus(cfg.map);else orientPlanet(cfg);
        show("maps");break;
      }
      case "level":if(difficulty[n]){cfg.level=n;show("maps");}break;
      case "map":
        if(maps[n]){cfg.map=n;if(planet)planet.focus(n);else orientPlanet(cfg);show("maps");}break;
      case "planet-view":if(planet){planet.setMode(v);show("maps");}break;
      case "planet-turn":planet?.turn(n);break;
      case "crew":cfg.edit=0;show("crew");break;
      case "seat":cfg.edit=n;show("crew");break;
      case "pilot":case "faction":if(hasPilot(camp,n)){cfg.pilots[cfg.edit]=n;show("crew");}break;
      case "assign-role":if(roles[n]){cfg.roles[cfg.edit]=n;show("crew");}break;
      case "assign-mod":if(n===-1||equipment(camp).mods.includes(n)){cfg.mods[cfg.edit]=n;show("crew");}break;
      case "launch":case "replace":launch(key==="replace");break;
      case "advance":{
        const next=s.phase==="win"?(s.map+1)%maps.length:s.map;
        cfg={...cfg,map:next,level:s.level,pilots:[...s.players.map(p=>p.pilot),1,2,3].slice(0,4),edit:0,
          minutes:s.ops.minutes,mission:s.ops.mission,roles:[...s.players.map(p=>p.role),2,3,4].slice(0,4),localCount:s.players.length,mode:s.players.length>1?"local":"solo",campaign:camp};
        home();show("maps");break;
      }
      case "retry":begin(create(s.replay.config),0,{practice});break;
      case "coop":home();show("coop");net.watch();break;
      case "join":case "rejoin":case "leave":case "start":case "lobby-role":
        net.action(key,v,row=>{cfg={...cfg,map:row.zone,level:row.level,minutes:row.settings?.minutes??20,mission:row.settings?.mission??0,
          room:row.id,revision:row.revision,edit:0,mode:"join",roles:[Math.min(4,row.users.length+1),2,3,4]};show("crew");});break;
      case "boss-live":{
        const e=s.enemies.find(e=>e.id===n);
        if(e){ui.enemy=n;overlay(dialog("Acorazado",html.enemyInfo(e)),"detail");}
        break;
      }
      case "lookup":overlay(dialog("Ficha técnica",html.towerInfo(n,b,s)),"detail");break;
      case "foe":case "boss":case "inspect":{
        const j=key==="boss"?n:key==="inspect"&&v[0]==="j"?Number(v.slice(1)):null;
        const context=s||{level:1,map:0,players:[{}]},wave=s?s.wave+(s.phase==="plan"?1:0):1;
        const model=j!=null?(s?[...s.enemies,...s.queue,...preview(s)].find(e=>e.boss===j)?.model:null)??bosses[j].hull*8+7:key==="foe"?n:Number(v.slice(1));
        overlay(dialog(s?"Informe de oleada":"Perfil base · Alisio",html.enemyInfo({model,boss:j,...profile(context,model,wave,j)})),"detail");break;
      }
      case "menu":menu();break;
      case "tower-stats":if(b){
        const chart=towerStatistics(s,b,html.symbol);
        overlay(dialog((b.work!=null?"Historial de producción":"Historial de la defensa"),chart.body,"wide al-analytics"),"towerStats");
        chart.mount(modal);
      }break;
      case "statistics":{
        const chart=statistics(s,html.symbol);
        overlay(dialog("Estadísticas",chart.body,"wide al-analytics"),"statistics");
        chart.mount(modal);break;
      }
      case "rack":ui.rack=n;ui.build=null;hud();break;
      case "fusions":if(b)overlay(html.fusions(s,b),"fusions");break;
      case "merge":case "lead":send(key,n);break;
      case "mission-overview":overlay(dialog("Objetivos · "+mapFor(s).name,html.missionSummary(s,mine())+html.gridSummary(s)),"mission");break;
      case "focus-objective":{
        const o=s.ops.objectives.find(o=>o.id===n);if(o){overlay();board.focus(o);ui.site=pointId(o.x,o.y,mapFor(s));hud();}break;
      }
      case "engineering":
        if(ui.site==null){overlay();ui.engineering=true;toast("Tocá un punto cerca de una vía o un acuífero.");}
        else overlay(html.engineering(s,mine(),ui.site),"engineering");break;
      case "engineer":send("engineer",n);break;
      case "repair":send("repair",null,n);break;
      case "combo":send("combo",n);break;
      case "tactics":overlay(html.tacticSheet(s,mine(),ui),"tactics");break;
      case "heat":if(heatModes.some(m=>m.id===v)){ui.heat=v;overlay();hud();}break;
      case "net-overlay":ui.showNet=ui.showNet===false;hud();break;
      case "change-role":send("role",n);break;
      case "support":case "request":case "assist":send(key,n);break;
      case "intel":{
        const {sector,name}=mapFor(s),{sky,phase}=climate(s);
        overlay(dialog(name,`<p>${sectors[sector].rule} ${regions[sector].effect}</p>
          <b>${cycles[phase][0]} · ${weather[sky][0]}</b><p>${weather[sky][1]} Luz · alcance ${cycles[phase][3]} %.</p>
          ${html.strategicIntel(s,mine())}${html.wavePanel(s,mine())}<p>Seleccioná un grupo para consultar sus resistencias.</p>`),"intel");break;
      }
      case "targeting":if(b)overlay(html.targeting(s,b),"targeting");break;
      case "aim":ui.aim=true;overlay();hud();break;
      case "research":overlay(html.research(s,mine()),"research");break;
      case "study":case "policy":case "mark":send(key,n);break;
      case "balance":overlay(html.balance(s,mine()),"balance");break;
      case "team":modal._team="";overlay(html.team(s,ui.seat,names,net.playing,ui.site),"team");break;
      case "switch":if(!net.playing&&s.players[n])chooseSeat(n);break;
      case "gift":send("gift",n);close();break;
      case "speed":ui.speed=ui.speed===1?2:ui.speed===2?4:ui.speed===4?8:1;hud();break;
      case "pause":if(s.phase==="plan"&&!s.wait){toast("El reloj arranca al iniciar la primera oleada.");break;}ui.paused=!ui.paused;if(sheet==="hand")overlay(html.hand(mine(),s,net.playing,ui.paused),"hand");hud();break;
      case "zoom":case "zoom-in":board.zoom(ui.site);break;
      case "zoom-out":board.zoom(null,-1);break;
      case "zoom-fit":board.fit();break;
      case "clear":clear();break;
      case "choose":ui.build=n;hud();$("aside").scrollTop=s.rules>=7?0:$("aside").scrollHeight;break;
      case "ready":case "force":ready(key==="force");break;
      case "upgrade":if(b&&decision(b))overlay(html.branches(s,b),"branches");else send("up");break;
      case "sell":if(b)overlay(dialog("Desmontar instalación",`<p>Recuperás ${refund(s,b)} de chatarra.</p>${button("confirm-sell","Vender","danger")} ${button("close","Cancelar")}`),"sell");break;
      case "confirm-sell":send("sell");break;
      case "power":{
        const a=powers[crew[mine().pilot].powers[n]];
        if(s.phase==="plan"||mine().power[n]>0)toast(a.name+" · "+a.text+" Recarga "+a.cd+" s. "+(s.phase==="plan"?"Usalo durante la oleada.":""));
        else send("power",n);break;
      }
      case "terrain-build":ui.site=n;ui.enemy=null;overlay();hud();break;
      case "recover":send(key,n,null);overlay();break;
      case "card":case "reroll":case "toggle":case "up":case "target":case "build":send(key,n);break;
    }
  }
  root.onchange=async e=>{
    if(e.target.matches("[data-class]"))act("role",e.target.value);
    if(e.target.matches("[data-replay-import]")){
      const file=e.target.files?.[0];if(!file)return;
      e.target.value="";
      if(file.size>24*1024*1024)return toast("El archivo supera el límite de 24 MB.");
      try{await importArtifact(JSON.parse(await file.text()));}catch{toast("Archivo JSON inválido.");}
    }
  };
  root.oninput=e=>{if(e.target.matches("[data-camera]"))board?.zoomAt(e.target.value);if(e.target.matches("[data-replay-seek]"))replaySeek(e.target.value);};
  root.onclick=e=>{
    const el=e.target.closest("[data-al]");
    if(!el||el.disabled)return;
    music.wake();music.fx("click");act(el.dataset.al,el.dataset.v);
  };
  root.oncancel=e=>{e.preventDefault();back();};
  root.onkeydown=e=>{
    e.stopPropagation();
    if(e.repeat||e.metaKey||e.altKey||e.ctrlKey||!s)return;
    const k=e.key.toLowerCase();
    if(replay&&!sheet){if(k===" "){e.preventDefault();act("replay-toggle");}if(k==="arrowleft"||k==="arrowright"){e.preventDefault();replaySeek(replay.tick+(k==="arrowleft"?-200:200));}return;}
    if(sheet==="hand"&&/^[123]$/.test(k))act("card",mine().choice[Number(k)-1]);
    if(sheet)return;
    if(k===" "&&e.target.tagName!=="BUTTON"){e.preventDefault();if(s.phase==="plan")act("ready");else if(!net.playing)act("pause");}
    if(["q","w","e"].includes(k))act("power","qwe".indexOf(k));
    if(k==="+"||k==="="){e.preventDefault();board?.zoom(ui.site);}
    if(k==="-"){e.preventDefault();board?.zoom(null,-1);}
    if(k==="0"){board?.fit();}
  };
  const visibility=()=>{music.visibility(document.hidden);if(document.hidden){saveGame();if(s&&!net.playing&&s.phase==="battle")ui.paused=true;}};
  document.addEventListener("visibilitychange",visibility);
  const pagehide=()=>saveGame();
  window.addEventListener("pagehide",pagehide);
  show("home");raf=requestAnimationFrame(loop);
  archive.getCheckpoint().then(large=>{
    if(large?.rev===5)large=migrateV5Save(large);
    if(large?.rev===6)large=migrateV6Save(large);
    if(large?.rev===7)large=migrateV7Save(large);
    if(stop||s||!large||large.rev!==REV||camp.completed.includes(large.runId)||large.savedAt<=(pending?.savedAt||0))return;
    pending=large;if(view==="home")show("home");
  }).catch(()=>{});
  return ()=>{
    stop=true;saveGame();net.disconnect();cancelAnimationFrame(raf);clearTimeout(toastTimer);
    document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",pagehide);
    music.destroy();planet?.destroy();board?.destroy();release();root.close();root.remove();
  };
}
