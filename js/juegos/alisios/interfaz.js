import {position} from "./instrumentos.js";
import {labs,techs,learned,canStudy,policies,weather,cycles,climate} from "./doctrina.js";
import {crew,factions,powers,facilities,towers,towerList,plans,compactPlans,compactPrototype,combatRoles,basicRole,prototypes,building,isTower,buildPrice,WORK,difficulty,pattern,ink,infusions,ultimate,elements,reactions} from "./catalogo.js";
import {classes,machines,traits,bosses,effectiveness,origins,survivors} from "./bestiario.js";
import {maps,sectors,mapsInSector,soilTypes,regions,siteAt,spacing,joinRadius,dist,mapFor} from "./mapas.js";
import {cards,cardText} from "./cartas.js";
import {planetProgress,restorationLevels} from "./planeta.js";
import {planetRegions} from "./rutas-planeta.js";
import {towerPreviewStats} from "./estadisticas.js";
import {harvestForecast,blocked,components,canMerge,synergy,durationOf,markTime,payday,targets,choices,decision,needs,upgradeCost,refund,preview,output,elementsOf,profile,harvest} from "./motor.js";
import {missions,modes,wavesOf,remaining,endurance,timed,roundInterval,planBreak,missionProgress,incidents,nextIncident,analyze,revealed,bossStages,weakness,resistance} from "./operaciones.js";
import {roles,networkFor,materialBonus,connectionRadius,consumerRadius,connectionCandidates,comboCooldown,requestTypes} from "./logistica.js";
import {works,engineeringPlan,terrainPrice,effectiveSoil} from "./ingenieria.js";
import {campaign,baseProjects,regionSupport,baseCost,hasPilot,equipment,medals,mods} from "./campana.js";
import {heatModes} from "./cartografia.js";
import {supportPrice} from "./motor.js";
import {asset,thumbnail} from "./vista.js";
import {icon} from "../../icons.js";
import {resourceSites,canRecover,environmentBonus} from "./entorno.js";
import {esc} from "../../util.js";
import {signalIcon} from "./senales.js";
import {modern,specialty,clanStyles,captainTraits} from "./identidad.js";
import {buildIdentity,categories,facilitiesUI,installationSignal,powerIcons,elementIcons,patternIcons,resourceLabels} from "./construccion.js";
import {biomes,biomeOf,mapVariant,biomeForecast,biomePrepared} from "./biomas.js";

export const join=(arr,f)=>arr.map(f).join("");
export const button=(key,label,cls="",value="",off=false,title="")=>`<button type="button" data-al="${key}" data-v="${esc(String(value))}" class="${cls}" ${off?"disabled":""} ${title?`title="${esc(title)}" aria-label="${esc(title)}"`:""}>${label}</button>`;
const pick=(key,id,active,name,cls="")=>button(key,name,cls+(id===active?" chosen":""),id);
const mini=(k,key,name)=>button(key,icon(k,20),"al-icon","",false,name);
const glyph={
  kills:"M3 3l4 1 12 12-3 3L4 7ZM21 3l-4 1-3 3 3 3 3-3ZM4 21l5-5M20 21l-4-4M13 19l6-6M5 13l6 6",
  chart:"M3 3v18h18M7 16v-5M12 16V5M17 16V8",

  water:"M12 2C10 7 5 11 5 15a7 7 0 0 0 14 0C19 11 14 7 12 2ZM9 15q0 3 3 3",
  clean:"M21 3C5 4 4 9 6 18C16 21 20 13 21 3ZM3 21l12-12",
  life:"M12 2L3 6v6q1 6 9 10q8-4 9-10V6ZM12 8v8M8 12h8",
  food:"M12 22V9M12 9Q6 6 12 1Q18 6 12 9ZM12 14Q5 15 5 8Q12 8 12 14ZM12 20Q5 21 5 14Q12 14 12 20ZM12 14Q19 15 19 8Q12 8 12 14ZM12 20Q19 21 19 14Q12 14 12 20Z",
  cash:"M12 2l9 5v10l-9 5-9-5V7ZM12 7l4 3v4l-4 3-4-3v-4Z",
  sound:"M3 9h4l6-5v16l-6-5H3ZM17 8q4 4 0 8M20 5q6 7 0 14",
  mute:"M3 9h4l6-5v16l-6-5H3ZM17 9l6 6M23 9l-6 6",
  flag:"M5 22V3c6-4 8 4 15 0v11c-6 4-9-4-15 0",
  wind:"M2 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3",
  acid:"M8 2h8M10 2v6L3 20q-1 2 2 2h14q3 0 2-2L14 8V2M7 14h10",
  spark:"M14 1L3 14h7L9 23l12-13h-8Z",
};
export const symbol=(k,n=21)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyph[k]}"/></svg>`;
const crest=i=>symbol(["wind","water","clean","acid","spark"][i],24);
export const audioButton=on=>button("sound",symbol(on?"sound":"mute"),"al-icon","",false,on?"Silenciar":"Activar sonido");
const cost=n=>`<span class="al-price">${symbol("cash",16)} ${n}</span>`;
export const face=(pilot,pose=0)=>`<span class="al-face" role="img" data-pilot="${pilot}" aria-label="${crew[pilot].name}" style="--portrait:url('${asset("mando-"+pilot)}')"><i style="opacity:1;background-position:${position(pose)}"></i><i></i></span>`;
const tile=(k,turn=false,clan=null)=>{
  const key=/^e\d+$/.test(k)?"orientacion/"+k+"-ficha":/^j\d+(?:-\d+)?$/.test(k)?"orientacion/"+k+(k.includes("-")?"":"-0")+"-ficha":clan!=null&&/^t15[0-9]$/.test(k)?"identidad/p"+clan+"-"+k.slice(1):"fichas/"+k;
  return `<span aria-hidden="true" class="al-model ${turn?"turn":""}" style="background-image:url('${asset(key)}')"></span>`;
};
export const graph=id=>`<canvas width="300" height="180" data-route="${id}" style="background:url('${asset("planeta/prev-"+id)}') center/cover"></canvas>`;
export function routes(root){
  for(const canvas of root.querySelectorAll("[data-route]")){
    const c=canvas.getContext("2d"),map=mapFor({map:Number(canvas.dataset.route)});
    c.setTransform(canvas.width/map.width,0,0,canvas.height/map.height,0,0);thumbnail(c,map,true);
  }
}
const landscape=id=>`background-image:url('${asset("planeta/prev-"+id)}');background-position:center;background-size:cover;`;
const bar=(back,label,tools="")=>`<header>${button(back,icon("chevronL",18)+" Volver","subtle")}<b>${label}</b>${tools}</header>`;
const title=`<svg class="al-sigil" viewBox="0 0 300 68" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M7 30H103L134 56H166L197 30H293M36 36H101L125 56M264 36H199L175 56M70 43h30l15 13M230 43h-30l-15 13M122 39a28 28 0 0 1 56 0"/>
  <path fill="currentColor" stroke="none" d="M150 15l5 18 15 5-15 4-5 22-5-22-15-4 15-5zM150 0l2 7h-4zM112 12l9 4-3 4zM188 12l-6 8-3-4z"/>
</svg>`;
export function home(save,records,online,audio,c){
  const wins=new Set(Object.values(records).filter(r=>r.win).map(r=>r.map)).size;
  return `<section class="al-home" style="--poster:url('${asset("portada")}')">
  <header>${button("exit",icon("chevronL",18)+" Juegos","subtle")}<div class="grow"></div>${audioButton(audio)}${mini("fit","full","Pantalla completa")}</header>
  <div class="al-intro">${title}<h1>Alisios</h1>
  <strong>El último invernadero</strong>
  <p>Detené a la flota de diésel. Devolvé el agua y la vida a un planeta de óxido.</p>
  <nav>${save?button("resume",`Continuar · Oleada ${save.wave||1}/${save.endless?"∞":wavesOf(save)} ${icon("play",17)}`,"primary"):""}
  ${button("new","Nueva expedición "+icon("chevronR",18),save?"":"primary","solo")}
  ${button("tutorial","Aprender a jugar")}${button("coop",icon("users",18)+" Cooperativo")}
  <div>${button("campaign","Campaña y bases","subtle")}${button("replays","Repeticiones","subtle")}</div>
  <div>${button("atlas",icon("layers",17)+" Archivo","subtle")}${button("records",symbol("flag",17)+" Marcas","subtle")}${button("guide","Cómo jugar","subtle")}</div></nav></div>
  <footer><span>${wins} / ${maps.length} &nbsp; zonas restauradas</span><span>${online?"Red de viajeros":"Juego local"}</span></footer></section>`;
}
export function planetPanels(cfg,records){
  const map=mapFor({map:cfg.map,rules:7,minutes:cfg.minutes}),sector=sectors[map.sector],i=map.sector,d=difficulty[cfg.level],progress=planetProgress(records);
  const purity=progress.values[map.id],region=progress.region[i],mode=cfg.orbit?.mode||"globe";
  const camp=cfg.campaign||campaign({},records),support=regionSupport(camp,map.id);
  return {
    summary:`<div><small>Alisios · Cartografía de recuperación</small><h2>Planeta de Alisios</h2></div>
      <div class="al-world-progress"><strong>${progress.purity}%</strong><div><b>Pureza planetaria</b>
      <span class="al-progress-track"><i style="width:${progress.purity}%"></i></span>
      <small>${progress.wins} / ${maps.length} localizaciones recuperadas</small></div></div>`,
    toolbar:`${button("planet-turn","‹","al-icon","-1",mode==="atlas","Girar al oeste")}
      ${pick("planet-view","globe",mode,"Globo")}${pick("planet-view","atlas",mode,"Mapa completo")}
      ${button("planet-turn","›","al-icon","1",mode==="atlas","Girar al este")}`,
    regions:join(sectors,(v,j)=>button("sector",`<i style="--region:${planetRegions[j].color}"></i>
      <span><b>${v.name}</b><small>${progress.region[j].purity}% · ${progress.region[j].wins}/16</small></span>`,j===i?"chosen":"",j,false,v.name+" · "+v.theme)),
    detail:`<small style="color:${planetRegions[i].color}">${sector.theme} · ${regions[i].name}</small>
      <h3>${map.name}</h3><div class="al-map-preview">${graph(map.id)}
      <span class="al-map-purity" style="--p:${purity}%"><b>${purity}%</b> restaurado</span></div>
      <div class="al-map-meta"><span>${map.width.toLocaleString("es-AR")} × ${map.height.toLocaleString("es-AR")} m</span><span>${cfg.minutes===360?"∞":cfg.minutes===180?40+20*cfg.level:cfg.minutes?modes.find(x=>x.minutes===cfg.minutes).waves:map.waves} oleadas</span><span>${map.lanes.length} vía${map.lanes.length!==1?"s":""}</span></div>
      <p>${sector.objective}</p><div class="al-biome-info" style="--tone:${biomes[i].color}">${signalIcon(biomes[i].icon,biomes[i].color,"",31)}<span><b>${mapVariant(map)}</b><small>${biomes[i].height} · ${biomes[i].event}</small><small>${biomes[i].prepare}</small></span></div>
      <div class="al-planet-support"><div><b style="color:#8ce8c3">${100-support.pressure}%</b><small>presión reducida</small></div>
        <div><b>+${support.supply}</b><small>reservas vecinas</small></div><div><b>${support.nearRecovered}/${support.near.length}</b><small>vecinas liberadas</small></div></div>
      <div class="al-row">${button("base",camp.locations[map.id]?"Desarrollar base":"Ver proyectos",camp.locations[map.id]?"primary":"")}
      ${button("neighbors","Regiones vecinas")}</div>
      <div class="al-region-rule"><b>${sector.name}</b><p>${sector.rule} ${regions[i].effect}</p>
      <small>${region.wins} de 16 sitios recuperados</small><span class="al-progress-track"><i style="width:${region.purity}%"></i></span></div>`,
    locations:join(mapsInSector(i),m=>{
      const p=progress.values[m.id];
      return button("map",`<span class="al-location-beacon" style="--region:${planetRegions[i].color};--p:${p}%"></span>
        <span><b>${m.name}</b><small>${m.style} · ${m.waves} oleadas</small></span><strong>${p}%</strong>`,
        m.id===cfg.map?"chosen":"",m.id,false,m.name+" · "+p+" % de restauración");
    }),
    difficulty:`<div><small>Dificultad · Puntos ×${d.points}</small>
      <div class="al-planet-levels">${join(difficulty,(v,j)=>pick("level",j,cfg.level,`<span>${v.name}</span><small>${restorationLevels[j]}% de pureza</small>`))}</div></div>
      <div class="al-expedition-actions">${button("mission-config",missions[cfg.mission??0].name+" · "+(cfg.minutes===360?"Endless":cfg.minutes===180?"Maratón · "+(40+20*cfg.level)+" oleadas":cfg.minutes?cfg.minutes+" min":"Clásica"),"al-mission-pick")}
      ${button("crew","Elegir comandante "+icon("chevronR",17),"primary")}</div>`
  };
}
export function chooseMap(cfg,records){
  const p=planetPanels(cfg,records);
  return `${bar("home","Expediciones · Planeta")}<main class="al-planet-page">
    <div class="al-planet-summary">${p.summary}</div>
    <div class="al-planet-layout">
      <section class="al-orbit">
        <div class="al-orbit-visual">
          <canvas class="al-planet-sphere" aria-hidden="true"></canvas><canvas class="al-planet-flat" aria-hidden="true"></canvas>
          <canvas class="al-planet-markers" aria-label="Planeta interactivo de 128 localizaciones"></canvas>
          <span class="al-planet-status">Arrastrá para girar el planeta</span>
          <div class="al-planet-toolbar">${p.toolbar}</div>
        </div>
        <div class="al-planet-regions">${p.regions}</div>
      </section>
      <section class="al-expedition">
        <div class="al-planet-detail">${p.detail}</div>
        <div class="al-planet-locations">${p.locations}</div>
      </section>
    </div>
    <div class="al-planet-footer">${p.difficulty}</div>
  </main>`;
}
function powerInfo(id,k){
  const a=powers[id];
  return `<div class="al-power-info">${signalIcon(powerIcons[id],"#f4d18b","",35)}<span><b>${a.name}</b> <small>${a.cd} s</small><span>${a.text}</span></span></div>`;
}
export function chooseCrew(cfg){
  const pilot=cfg.pilots[cfg.edit],u=crew[pilot],i=u.faction,f=factions[i],camp=cfg.campaign||campaign();
  const rewards=equipment(camp),role=cfg.roles?.[cfg.edit]??0,mod=cfg.mods?.[cfg.edit]??-1;
  if(cfg.mode!=="join"||cfg.revision>=7){
    const rules=cfg.revision??8,labels=rules>=8?["Sniper","Área","Freno","Antiaérea","Escudos","Apoyo"]:["Aire","Distancia","Grupos","Escudos","Freno","Máquinas"];
    const summary=["3 reacciones → cadencia ×2","Reservas de agua → daño +60%","Huertas vecinas → daño +70%","3 bajas → +6 chatarra","Torres vecinas → cadencia +64%"][i];
    const start=({local:cfg.edit+1>=(cfg.localCount||2)?"Empezar juntos":"Siguiente comandante",join:"Unirme",host:"Crear sala",solo:"Despegar"})[cfg.mode];
    return `${bar(cfg.mode==="join"?"coop":"maps","Tripulación")}
      <main class="al-page al-compact-crew" style="--accent:${ink[i]}">
      <div class="al-factions">${join(factions,(v,j)=>pick("faction",j,i,`<span style="color:${ink[j]}">${crest(j)}</span><span class="al-long">${v.name}</span><span class="al-short">${elements[j]}</span>`))}</div>
      <div class="al-crew-summary"><b>${f.name}</b><span>${signalIcon(["combo","water","food","cash","network"][i],ink[i],"",24)} ${summary}</span></div>
      ${cfg.mode==="local"?`<div class="al-row">${join(cfg.pilots.slice(0,cfg.localCount||2),(v,j)=>pick("seat",j,cfg.edit,"J"+(j+1)))}</div>`:""}
      <div class="al-compact-pilots">${join([i,i+5,i+10],j=>button("pilot",face(j,j===pilot?3:0)+`<b>${crew[j].name}</b><small>${hasPilot(camp,j)?captainTraits[j].name:"🔒"}</small>`,j===pilot?"chosen":"",j,!hasPilot(camp,j)))}</div>
      <div class="al-compact-special">${signalIcon(captainTraits[pilot].icon,ink[i],"",25)}<span>${captainTraits[pilot].text}</span></div>
      <div class="al-fleet al-compact-fleet">${join(compactPlans(pilot,rules),(t,j)=>button("lookup",tile("t"+t.id)+`<strong>${j>=6?signalIcon("crown","#e7c67b","Capitán",14)+specialty(t).name:labels[j]}</strong><small>${t.name}</small>${signalIcon(j<6&&rules>=8?combatRoles[j].icon:elementIcons[t.el],ink[t.el],j<6&&rules>=8?combatRoles[j].text:elements[t.el],18)}`,j>=6?"al-personal":"",t.id))}</div>
      <div class="al-compact-powers">${join(u.powers,(id,j)=>`<span>${signalIcon(powerIcons[id],ink[i],powers[id].name,25)}<b>${"QWE"[j]} · ${powers[id].name}</b></span>`)}</div>
      <details class="al-crew-options"><summary>Opciones avanzadas</summary><div class="al-role-grid">${join(roles,(r,j)=>button("assign-role",`<b style="color:${r.color}">${r.name}</b><small>${r.text}</small>`,j===role?"chosen":"",j))}</div><div class="al-row">${pick("assign-mod",-1,mod,"Sin módulo")}${join(rewards.mods,j=>button("assign-mod",mods[j].name,j===mod?"chosen":"",j,false,mods[j].text))}</div></details>
      <div class="al-compact-launch">${button("guide","Ayuda","subtle")}${button("launch",start+" "+icon("play",18),"primary")}</div></main>`;
  }
  return `${bar(cfg.mode==="join"?"coop":"maps","02  /  Tripulación")}
  <main class="al-page" style="--accent:${ink[i]}">
  <div class="al-between"><div><small>${maps[cfg.map].name} · ${difficulty[cfg.level].name}</small><h2>${cfg.mode==="local"?"Jugador "+(cfg.edit+1)+" / "+(cfg.localCount||2):"Elegí tu facción"}</h2></div>
  ${cfg.mode==="local"?`<div class="al-row">${join(cfg.pilots.slice(0,cfg.localCount||2),(v,j)=>pick("seat",j,cfg.edit,face(v)+" J"+(j+1)))}</div>`:""}</div>
  <div class="al-factions">${join(factions,(v,j)=>pick("faction",j,i,`<span style="color:${ink[j]}">${crest(j)}</span><span class="al-long">${v.name}</span><span class="al-short">${elements[j]}</span>`))}</div>
  <div class="al-crew clan-${i}">
  <section><small>${clanStyles[i].style} · ${f.resource}</small><h3>${f.name}</h3><p>${f.rule}</p><p class="al-clan-focus">${clanStyles[i].focus}</p>
  <div class="al-pros">+ ${f.plus}</div><div class="al-cons">− ${f.minus}</div>
  ${cfg.mode==="join"&&cfg.revision<7?join(["Facción",u.name],(label,j)=>`<small>10 torres · ${label}</small><div class="al-fleet">${join(plans[pilot].slice(j*10,j*10+10),t=>button("lookup",tile("t"+t.id)+`<span>${t.name}</span>${signalIcon(specialty(t).icon,ink[t.el],specialty(t).name,17)}`,"",t.id))}</div>`):`<h4>Arsenal de combate</h4><div class="al-fleet al-compact-fleet">${join(compactPlans(pilot),(t,j)=>button("lookup",tile("t"+t.id)+`<span>${specialty(t).name}</span><small>${j===6?"Capitán":elements[t.el]}</small>${signalIcon(specialty(t).icon,ink[t.el],specialty(t).name,22)}`,"",t.id))}</div>`}
  <p>${infusions[i]}</p></section>
  <section><div class="al-pilots">${join([i,i+5,i+10],j=>button("pilot",face(j,j===pilot?3:0)+`<span>${crew[j].name}<small>${hasPilot(camp,j)?crew[j].job:"🔒 "+(j-9)+" victorias"}</small></span>`,j===pilot?"chosen":"",j,!hasPilot(camp,j)))}</div>
  <div class="al-captain-perk">${signalIcon(captainTraits[pilot].icon,ink[i],"",30)}<span><b>${captainTraits[pilot].name}</b><small>${captainTraits[pilot].text}</small></span></div>${join(u.powers,powerInfo)}
  <h4>Especialización</h4><div class="al-role-grid">${join(roles,(r,j)=>button("assign-role",`<b style="color:${r.color}">${r.name}</b><small>${r.text}</small>`,j===role?"chosen":"",j))}</div>
  <h4>Modificación experimental</h4><div class="al-row">${pick("assign-mod",-1,mod,"Sin módulo")}
  ${join(rewards.mods,j=>button("assign-mod",mods[j].name,j===mod?"chosen":"",j,false,mods[j].text))}</div>
  <small>${rewards.weapons.length} prototipos y ${rewards.tech.length} tecnologías recuperadas disponibles</small>
  <small>Cartas de ${u.name}</small>
  ${join(cards.slice(20+2*pilot,22+2*pilot),a=>`<div>${a.name} · ${a.text}</div>`)}</section></div>
  <div class="al-between">${button("guide","Cómo jugar","subtle")}
  ${button("launch",({local:cfg.edit+1>=(cfg.localCount||2)?"Empezar juntos":"Siguiente comandante",join:"Unirme a la sala",host:"Crear sala",solo:"Iniciar expedición"})[cfg.mode]+" "+icon("play",18),"primary")}</div></main>`;
}
export function dialog(title,body,cls="",close=true){
  return `<div class="al-shade"><section role="dialog" aria-modal="true" aria-label="${esc(title)}" class="al-paper ${cls}">
    <div class="al-between"><h3>${title}</h3>${close?mini("x","close","Cerrar"):""}</div>${body}</section></div>`;
}

const affinity=(n,i)=>`<div style="--tone:${ink[i]}">${signalIcon(elementIcons[i],ink[i],elements[i],26)}<strong>${n}%</strong>${signalIcon(n===0?"immune":n<94?"resist":n>106?"pierce":"shield",n<94?"#ffbf82":"#91ecce",effectiveness(n),19)}<span>${effectiveness(n)}</span></div>`;
export function enemyInfo(e){
  const m=machines[e.model],j=bosses[e.boss],stage=e.bossStage||0;
  const harm=!j&&m.count>1&&e.hp!=null?Math.ceil(e.harm*survivors(e)/m.count):e.harm;
  return `<div class="al-id">${tile(j?"j"+j.id:"e"+e.model,true)}<div><small>${j?"Jefe · ":origins[m.kind]+" · "}${join(m.roles,id=>classes[id].name+" · ")}Niv. ${e.rank}</small>
  <h3>${j?.name||m.name}</h3>
  <b>${Math.ceil(e.hp??e.max)} / ${e.max} vida · ${Math.ceil(e.shield)} escudo</b><p>${Math.round(e.speed)} m/s · −${harm} al núcleo</p></div></div>
  ${!j&&m.count>1?`<p>Escuadra · ${e.hp==null?m.count:survivors(e)} de ${m.count} en pie. Las bajas reducen el daño de fuga.</p>`:""}
  ${j?`<div class="al-boss-phases">${join(bossStages,([name,text],i)=>{
      return `<div class="${i===stage?"chosen":""}">${tile("j"+j.id+"-"+i,true)}<b>${i+1} · ${name}</b><small>${text}</small></div>`;
    })}</div>
  <p class="al-pros">Debilidad actual · ${elements[weakness(e,stage)]} ${resistance(e,weakness(e,stage))}% ${e.stageCast?" · Habilidad en preparación":""}</p>
  <p class="al-cons">${j.text} Aturdimientos e inmovilizaciones duran la mitad. Resiste el 75 % del empuje.</p>`:""}
  ${join(m.traits,k=>`<p>${traits[k]}</p>`)}
  <small>Daño que recibe por elemento</small><div class="al-affinity">${join(m.resist.map((_,i)=>resistance(e,i)),affinity)}</div>
  ${e.marks?`<p>${[["wet","Húmedo"],["stun","Aturdido"],["freeze","Inmóvil"],["acid","Corroído"],["poison","Veneno"]].filter(([k])=>e[k]>0).map(([k,n])=>n+" "+(e[k]/20).toFixed(1)+" s").join(" · ")}</p>`:""}`;
}
function reacts(els){
  return join(reactions.filter(v=>els.includes(v.a)&&els.includes(v.b)),r=>`<p><b>${r.name}</b> · ${r.text}</p>`);
}
const specs=(power,cd,range)=>`<div class="al-stats"><span>${power} daño</span><span>${(cd/20).toFixed(2)} s</span><span>${range} m</span></div>`;
function infusion(i,b,s){
  if(!b)return infusions[i];
  const m=s.players[b.owner].mod;
  return [
    `Empuja ${7+(m.push||0)} m. Pesados y jefes resisten un 75 %.`,
    `Moja y frena ${28+(m.cold||0)} % durante 2,5 s.`,
    `Intoxica 4 s por el ${18+(m.toxin||0)} % del impacto por segundo.`,
    `Corroe 3 s. +${22+(m.acid||0)} % a tus impactos directos.`,
    `Arco a ${120+(m.jump||0)} m con el ${32+(m.arc||0)} % del impacto.`,
  ][i];
}
function roleIcons(id,primary=false,extra=[],rules=7,personal=false){
  const a=buildIdentity(id,rules);
  return `<span class="al-role-badges">${signalIcon(a.icon,a.color,a.name,primary?28:20)}
    ${isTower(id)?join([...new Set([id,...extra].map(t=>towers[t].el))],el=>signalIcon(elementIcons[el],ink[el],elements[el],primary?25:17)):signalIcon(a.output,a.color,a.name,primary?23:16)}
    ${isTower(id)&&rules<8&&a.type!==a.icon?signalIcon(a.type,a.color,pattern(towers[id]),primary?23:16):""}
    ${personal?signalIcon("crown","#f3d271","Exclusiva del capitán",18):""}
    ${isTower(id)&&towers[id].reward?signalIcon("network","#f3d271","Requiere energía",18):""}</span>`;
}
const resourceIcon=k=>signalIcon(k==="pure"?"clean":k==="storage"?"storage":k,({water:"#72d6ff",food:"#b8e77a",pure:"#78edbf",cash:"#efc278",network:"#f7dd76",life:"#91e9b3",storage:"#e7c79c"})[k],resourceLabels[k]||"",22);
function flowGraphic(id,values){
  const a=buildIdentity(id),result=values?.[a.output];
  const ins=a.inputs.map(k=>`<span>${resourceIcon(k)}${k==="water"&&values?.waterUsed!=null?values.waterUsed:k==="food"&&values?.foodUsed!=null?values.foodUsed:""}</span>`);
  return `<div class="al-flow" style="--tone:${a.color}">${ins.length?ins.join("<b>+</b>")+signalIcon("arrow","#e6d0a8","",18,false):""}
    <span>${resourceIcon(a.output)}<b>${result!=null?"+"+Math.round(result)+(a.output==="pure"?"%":""):resourceLabels[a.output]||a.name}</b></span></div>`;
}
function roleSummary(id,b=null,rules=7){
  const a=buildIdentity(id,rules);
  return `<div class="al-role-intro" style="--tone:${a.color}">${roleIcons(id,true,b?.mods||[],rules)}
    <span><b>${a.name}</b><small>${a.short}</small></span></div>`;
}
function statusLine(s,b){
  const state=installationSignal(s,b);
  return `<div class="al-installation-status ${state.warning?"warning":""}" style="--tone:${state.color}">${signalIcon(state.icon,state.color,"",24)}<b>${state.text}</b></div>`;
}
function production(s,b){
  return flowGraphic(b.type,harvestForecast(s).flows.get(b.site))+statusLine(s,b);
}
export function towerInfo(id,b=null,s=null){
  const a=building(id),els=!isTower(id)?[]:b?elementsOf(b):[a.el];
  const stats=b&&isTower(id)?output(s,b):a;
  const list=!isTower(id)?[]:classes.map(c=>[c.name,Math.round(els.reduce((v,j)=>v+c.resist[j],0)/els.length)]).sort((a,b)=>b[1]-a[1]);
  const vs=rows=>rows.map(([name,n])=>name+" "+(n?n+" %":"inmune")).join(" · ");
  return `<div class="al-id">${tile("t"+id,true)}<div><small>${b?"Nivel "+b.lv:"Construcción"} · ${cost(a.cost)}</small>
    <h3>${a.name}</h3>${isTower(id)?specs(stats.power,b?stats.interval:a.cool,stats.range):""}</div></div>
    ${roleSummary(id,b,s?.rules??8)}${!isTower(id)?`<p>${a.text}</p>${b?production(s,b):flowGraphic(id)}`:`<p>${pattern(a)}</p>${join(els,j=>`<p><b style="color:${ink[j]}">${elements[j]}</b> · ${infusion(j,b,s)}</p>`)}
    ${b?`<small>Impacto ×${b.force} · Impulso ×${b.tempo} · Óptica ×${b.sight}</small>`+join(b.mods,j=>`<p>${towers[j].name} · Cañón independiente. ${pattern(towers[j])}</p>`)+reacts(els):""}
    <p class="al-pros">Más eficaz · ${vs(list.slice(0,3))}</p><p class="al-cons">Menos eficaz · ${vs(list.slice(-3))}</p>
    <details><summary>Daño directo por clase</summary><p>Se promedian los elementos. En objetivos de dos clases se promedian las defensas, salvo inmunidad.</p>
    ${join(list,([n,v])=>`<div class="al-between">${n}<b>${effectiveness(v)} · ${v}%</b></div>`)}</details>
    <p><b>Definitiva · ${ultimate[a.el][0]}</b><br>Nivel 10 · +50 % de daño. ${ultimate[a.el][1]}</p>`}`;
}


export function guide(){
  return dialog("Manual de campo",`
    <div class="al-role-intro">${signalIcon("faction","#efa96b","",34)}<span><b>Defendé el núcleo</b><small>Elegí una ubicación y una torre. El icono indica su especialidad.</small></span></div>
    <div class="al-mission-grid"><section>${signalIcon("faction","#efa96b","",34)}<div><b>Defensas</b><small>Seis roles de combate y un arma del capitán.</small></div></section><section>${signalIcon("network","#7bdbea","",34)}<div><b>Economía</b><small>Producí recursos y conectá energía.</small></div></section><section>${signalIcon("prototype","#f4d27d","",34)}<div><b>Prototipo</b><small>Arma recuperada. Necesita energía.</small></div></section></div>
    <h4>Restaurar el planeta</h4>${flowGraphic(WORK)}${flowGraphic(WORK+1)}${flowGraphic(WORK+2)}
    <div class="al-network-recipe"><span>${resourceIcon("network")}Generador</span>${signalIcon("arrow","#a7dcd8","",22)}<span>${signalIcon("network","#85eadd","",25)}Relé</span>${signalIcon("arrow","#a7dcd8","",22)}<span>${signalIcon("prototype","#f6d27b","",25)}Prototipo</span></div>
    <div class="al-role-intro">${signalIcon("jam","#ffbd78","",30)}<span><b>Señal naranja</b><small>Tocá el edificio para ver el requisito pendiente.</small></span></div>
    <div class="al-row"><span>Q W E · Poderes</span><span>1 2 3 · Cartas</span><span>Espacio · Pausa</span></div>
    ${button("tutorial","Practicar paso a paso","primary block")}
  `,"wide");
}
export function recordsView(records){
  return `${bar("home","Diario de vuelo")}<main class="al-page"><h2>Marcas locales</h2>
    <p>Mejor expedición de este dispositivo por ruta y dificultad. La estrella indica una victoria.</p>
    ${Object.keys(records).length?join(Object.values(records).sort((a,b)=>b.score-a.score),r=>`<div class="al-score">
    ${face(r.pilot,r.win?3:0)}<span>${maps[r.map].name}<small>${difficulty[r.level].name} · ${crew[r.pilot].name} · ${r.team} J</small></span>
    <b>${r.win?"★ ":""}${r.score} pts</b>${button("repeat","Repetir","",r.map+"-"+r.level)}</div>`):"<p>Todavía no hay expediciones terminadas.</p>"}</main>`;
}
function cardArt(id,s){
  const pigment=modern(s)?({5:9,20:0,21:8})[id]:undefined;
  const slot=pigment??(id>=70?cards[id].art:id>=50?id-50:id%20);
  const motion=[5,6,7,20,21,30,31].includes(id)?"air":[8,9,10,22,23,32,33].includes(id)?"sea":
    [4,11,12,13,24,25,34,35].includes(id)?"grow":[17,18,19,28,29,38,39].includes(id)?"volt":"fire";
  return `<span class="al-illustration ${motion}" style="background-image:url('${asset(id>=50||pigment!=null?"identidad/cartas":id<20?"cartas":"cartas-mando")}');background-position:${(slot%5)*25}% ${Math.floor(slot/5)*100/3}%">
    <i></i><i></i><i></i><i></i></span>`;
}
export function hand(p,s,net,paused){
  return dialog("Decisión de expedición",`<p>J${p.id+1} · ${crew[p.pilot].name} &nbsp; / &nbsp; ${modern(s)?"Elegí un pacto, una orden para la próxima oleada o una mejora.":"Elegí una mejora para tu expedición."}</p>${prize(s)}<b class="al-wait">Quedan <span data-timer>${Math.ceil(s.wait/20)}</span> s · La primera se elige al terminar el tiempo</b>
    <div class="al-hand">${join(p.choice,(id,i)=>button("card",`${cardArt(id,s)}<div><small>${i+1} · ${cards[id].source}</small><h4>${cards[id].name}</h4>${cardText(id,s)}${cards[id].contract?`<div class="al-contract-effects"><span>${signalIcon(cards[id].icon,"#86ebba","",20)}${cards[id].benefit}</span><span>${signalIcon("jam","#ffb17f","",19)}${cards[id].risk}</span></div>`:""}</div>`,cards[id].contract?"contract":"",id))}</div>
    <div class="al-row">${net?"":button("pause",paused?"Continuar":"Pausar")}${button("reroll","Cambiar cartas "+cost(25),"",0,p.cash<25)} Tenés ${cost(p.cash)}</div>`,"wide",false);
}
export function branches(s,b){
  const list=choices(b);
  return dialog("Nivel "+(b.lv+1)+" · "+towers[b.type].name,`
    <p>${cost(upgradeCost(s,b))} · Elegí una especialidad para este cañón. ${b.lv===9?"Este nivel activa también la definitiva.":""}</p>
    <div class="al-picks">${join(list.slice(0,3),a=>button("up",`<b>${a.name}</b>${a.text}`,"",a.id))}</div>
    `,"wide");
}
const nearby=(s,b)=>s.buildings.filter(q=>canMerge(b,q)).sort((a,c)=>dist(a,b)-dist(c,b));
export function fusions(s,b){
  return dialog("Fusión de torres",`<p>Elegí qué torre trasladar a ${towers[b.type].name}. Sus armas conservan sus niveles y disparan de forma independiente. Hasta tres cañones por base.</p>
    ${join(nearby(s,b),q=>{
      const parts=[...components(b),...components(q)];
      const mix={type:b.type,mods:parts.slice(1).map(h=>h.type)},bonus=synergy(mix);
      return `<div class="al-mix">${tile("t"+q.type)}<div><b>${towers[q.type].name} · ${Math.round(dist(b,q))} m</b>
        <p>${parts.map(h=>towers[h.type].name+" N"+h.lv).join(" + ")}</p>
        <strong class="al-pros">Daño +${bonus.damage} % · Cadencia +${bonus.rate} %</strong>
        ${reacts(elementsOf(mix))}
        ${button("merge","Fusionar · "+parts.length+" cañones","primary",q.site)}</div></div>`;
    })}`);
}
export function balance(s,p){
  const h=harvestForecast(s),g=needs(s);
  return dialog("Balance de la colonia",`<p>Las metas dependen de la misión y la duración. Las instalaciones conectadas aumentan el rendimiento.</p>
  <h4>Presupuesto · próxima paga ${cost(payday(s,p,h))}</h4>
  <div class="al-row">${join(policies,([name],i)=>button("policy",name,p.policy===i?"chosen":"",i,p.ready||!payday(s,p,h)))}</div>
  <p>${!payday(s,p,h)?"Sin intercambios en la última oleada.":policies[p.policy][1]+(p.policy===2&&!h.trade[p.id]?" Faltan insumos para el intercambio.":"")}</p>
  ${join(["water","food","clean"],(k,i)=>`<div class="al-score">${symbol(k)}<span>${["Agua","Alimento","Pureza"][i]} · ${Math.round(s[k])}${i===2?"%":""}<small>Tras la cosecha · ${Math.round(h[k])}${i===2?"%":""}</small></span><b>Meta ${g[k]}${i===2?"%":""}</b></div>`)}
  <p>${sectors[mapFor(s).sector].rule} ${h.dry?"Sin insumos para "+h.dry+" instalación/es.":""}</p>
  ${gridSummary(s)}
  ${join(facilities,(a,i)=>`<div class="al-work">${tile("t"+(WORK+i))}<p><b>${a.name}</b> · ${a.text}</p></div>`)}
  <p>Entradas por oleada antes de los modificadores del sector · 2 de agua, 1 de alimento y 1 % de pureza.</p>`);
}
export function team(s,index,names,network,site=null){
  const p=s.players[index],u=crew[p.pilot],f=factions[u.faction];
  return dialog("Apoyo y tripulación",`${supportPanel(s,p,site)}<h4>Comandantes</h4>${join(s.players,q=>`<div class="al-score" data-team-seat="${q.id}">${face(q.pilot)}<span>J${q.id+1} · ${esc(names[q.id]||crew[q.pilot].name)}
    <small data-team-stats style="color:${roles[q.role||0].color}">${roles[q.role||0].name} · ${q.ready?"Listo · ":""}${q.kills} bajas · ${Math.round(q.damage)} daño</small></span>${cost(q.cash)}
    ${q===p?"Vos":button("gift","Dar 35","",q.id,p.cash<35||p.ready)+(!network?button("switch","Controlar","",q.id):"")}</div>`)}
    <details><summary>Rol de J${p.id+1}</summary><div class="al-role-grid">${join(roles,(r,i)=>button("change-role",`<b style="color:${r.color}">${r.name}</b><small>${r.text}</small>`,i===p.role?"chosen":"",i,p.ready||s.phase!=="plan"))}</div>
    </details><h4>${f.name} · ${f.resource}</h4><p>${f.rule}</p>
    <details><summary>Mejoras y poderes</summary>${join(u.powers,powerInfo)}
    ${join(Object.entries(p.deck),([id,n])=>`<p>${n} × <b>${cards[id].name}</b> · ${cardText(id,s)}</p>`)||"<p>Ganá la primera oleada para elegir una carta.</p>"}</details>
    <p>Semilla ${s.seed} · ${s.score} puntos</p>`,"wide");
}
export function results(s,net,pilot,animate=true,award=null,practice=false){
  const victory=s.phase==="win",g=needs(s);
  return dialog(victory?"Zona restaurada":"Expedición perdida",`
    ${!victory&&animate?`<div class="al-fallen"><div>${face(pilot,12)}</div><b>${crew[pilot].name} · Señal perdida</b></div>`:""}
    <div class="al-result" style="${landscape(s.map)}"><b>${s.score.toLocaleString("es-AR")} pts</b></div>
    <h4>${mapFor(s).name} · ${difficulty[s.level].name}</h4>
    <p>${s.reason} ${s.cleared} oleadas · ${s.bosses} jefes abatidos · ${s.leaks} fugas. ${s.escapedBosses?"Jefes que cruzaron la defensa · "+s.escapedBosses:""}</p>
    <div class="al-row">${symbol("water")} ${s.water}/${g.water} ${symbol("food")} ${s.food}/${g.food} ${symbol("clean")} ${Math.round(s.clean)}/${g.clean}%</div>
    ${join(s.players,p=>`<div class="al-score">${face(p.pilot,victory?3:2)} J${p.id+1} · ${crew[p.pilot].name}<span>${p.kills} bajas · ${Math.round(p.damage)} daño</span></div>`)}
    ${prize(s)}
    ${victory?`<div class="al-result-restoration"><b>${restorationLevels[s.level]}% de regeneración por esta dificultad</b><span class="al-progress-track"><i style="width:${restorationLevels[s.level]}%"></i></span></div>`:""}
    ${practice?"<p>Expedición de práctica · repetición guardada.</p>":award?.credits?`<div class="al-result-restoration"><b>+${award.credits} créditos de campaña</b>
       ${join(award.rewards,m=>`<p>✓ ${m.name} · ${towers[m.weapon].name}${m.pilot!=null?" · "+crew[m.pilot].name:""}</p>`)}
       ${button("campaign","Ver campaña")}</div>`:""}
    ${s.ops?`<p>${s.ops.combos} combinaciones · ${s.ops.joint} conjuntas · ${s.ops.assists} apoyos · ${s.ops.engineering} obras.</p>`:""}
    ${button("statistics",symbol("chart")+" Estadísticas de la partida","block")}
    <div class="al-row">${button("replay-current","Ver repetición")}${button("export-config","Compartir configuración")}${button("export-replay","Guardar bitácora")}</div>
    <div class="al-row">${button("home","Hangar")}${net?button("coop","Salas","primary"):
      button("retry","Reintentar semilla")+button("advance",victory?"Siguiente zona":"Nueva ruta","primary")}</div>`,"",false);
}


export function layout(){
  return `<section class="al-game">
  <div class="al-top"></div>
  <div class="al-field"><canvas class="al-world" aria-label="Mapa de defensa"></canvas>
  <div class="al-camera">${button("zoom-out","−","al-zoom","",false,"Alejar")}
  <input type="range" data-camera min="0" max="100" value="0" step="1" aria-label="Aumento del mapa">
  ${button("zoom-in","+","al-zoom","",false,"Acercar")}<output>100 %</output>${button("zoom-fit",icon("fit",17),"al-zoom","",false,"Ver el mapa completo")}</div>
  <div class="al-wave-hud"></div><div class="al-chief"></div><div class="al-mission-hud"></div><div class="al-tactical"></div><div class="al-alert"></div><div class="al-lesson"></div></div>
  <aside></aside>
  <div class="al-bottom"><canvas class="al-mini" aria-label="Minimapa con orientación del mapa"></canvas><div class="al-radio"></div>
  <div class="al-abilities"></div><div class="al-orders"></div><div class="al-weather"></div></div></section>`;
}
const weatherSprite=index=>`background-image:url('${asset("planeta/clima")}');background-position:${index%4/3*100}% ${Math.floor(index/4)/2*100}%`;
export function forecast(s){
  const {sky,phase,end}=climate(s),sector=mapFor(s).sector,
    representation=sector===3&&sky===1?10:sector===2&&sky===1?11:sky,
    name=representation===10?"Nieve":representation===11?"Lluvia ácida":weather[sky][0];
  return button("intel",`<span class="al-climate-round" style="--day-tone:${cycles[phase][1]}">
    <span class="al-climate-art" style="${weatherSprite(representation)}"></span>
    <span class="al-climate-particles" aria-hidden="true">${Array.from({length:9},(_,j)=>`<i style="--i:${j};--p:${11+j*9}%"></i>`).join("")}</span>
    <span class="al-climate-track"></span><span class="al-climate-phase" style="${weatherSprite(6+phase)}"></span>
    <span class="al-climate-label"><b>${name}</b><small>${s.rules>=7?(weather[sky][2]>=0?elements[weather[sky][2]]+" +8%":"Estable"):cycles[phase][0]}</small>${s.rules>=7?`<small class="al-weather-rounds">${Math.max(1,end-Math.max(0,s.wave-(s.phase==="battle"?1:0)))} rondas</small>`:""}</span>
    </span>`,"al-climate sky-"+sky,"",false,name+" · "+cycles[phase][0]+" · "+weather[sky][1]);
}
function prize(s){
  const b=s.bonus;
  return b?.tier?`<b class="al-pros">Defensa veloz · +${b.cash} chatarra · +${b.water} agua · +${b.food} alimento</b>`:"";
}
export function top(s,p,net){
  const goals=needs(s),out=harvestForecast(s),{phase,sky}=climate(s);
  const items=join(["life","cash","water","food","clean"],(k,i)=>{
    const diff=out[k]-s[k];
    const name=["Núcleo","Chatarra","Agua","Alimento","Pureza"][i];
    return `<span class="al-unit ${k}" title="${name}"><i class="al-meter" role="img" aria-label="${name}" style="background-image:var(--meter${i})"></i><span>${k==="cash"?Math.floor(p.cash):Math.round(s[k])}${i>1?(s.endless?(i===4?"<em>%</em>":""):`<em>/${goals[k]}${i===4?"%":""}</em>`):""}</span>
    ${i>1?`<sup class="${diff<0?"al-cons":"al-pros"}">${diff>=0?"+":""}${Math.round(diff)}</sup>`:""}</span>`;
  });
  return `${mini("more","menu","Menú de vuelo")}${button("balance",items,"al-economy")}
    ${button("research",`<svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2"><path d="M8 3h8M10 3v6L3 20q0 1 2 1h14q2 0 2-1L14 9V3M7 14h10"/></svg><span>Laboratorio</span><b>${p.points}</b>`,"al-lab"+(p.points?" available":""),"",false,"Laboratorio · "+p.points+" puntos")}
    ${mini("search","zoom","Cambiar aumento")}${button("intel",`<span><small>OLEADA</small><strong>${Math.min(wavesOf(s),s.wave+(s.phase==="plan"?1:0))}/${s.endless?"∞":wavesOf(s)}</strong></span>`,"al-count","",false,`${net?"En red · ":""}Oleada ${s.wave} de ${s.endless?"∞":wavesOf(s)} · ${cycles[phase][0]} · ${weather[sky][0]}`)}`;
}
export function bossBar(s){
  const e=s.enemies.find(e=>e.boss!=null&&e.hp>0);
  if(s.wait>0&&!e)return "";
  if(!e)return "";
  return button("boss-live",`${bosses[e.boss].name} · Fase ${(e.bossStage||0)+1} · ${Math.ceil(e.hp)}<span style="width:${100*e.hp/e.max}%"></span>`,"",e.id);
}
export function waveHud(s,ui){
  const next=s.phase==="plan",total=wavesOf(s),wave=Math.min(total,s.wave+(next?1:0)),
    left=Math.max(0,durationOf(wave,s)-s.timer),groups=s.enemies.length+s.queue.length;
  const time=next?s.wait>0?markTime(s.wait):"LISTOS":timed(s)&&wave<total?markTime(Math.max(0,roundInterval(s)-planBreak(s)-s.timer)):left?markTime(left):groups?"COMBATE":"CERRANDO";
  const label=next?s.wait?"Próxima oleada en":"Iniciar cuando quieras":timed(s)&&wave<total?"Próxima oleada en":left?"Último refuerzo en":"Limpiá el frente";
  const tick=next?s.wait?1-s.wait/planBreak(s):0:Math.min(1,1-left/Math.max(1,durationOf(wave,s)));
  return button("intel",`<span class="al-wave-number"><small>OLEADA</small><strong>${wave}<i>/${s.endless?"∞":total}</i></strong></span>
    <span class="al-wave-clock"><small>${label}</small><strong>${time}</strong><span>${next?s.cleared+" superadas":groups+" grupos restantes"}${ui.speed>1?" · ×"+ui.speed:""}</span></span>
    <span class="al-wave-track"><i style="width:${Math.round(tick*100)}%"></i></span>`,"al-wave-clockbox"+(s.wait&&s.wait<=100?" urgent":""));
}
export function wavePanel(s,p=s.players[0]){
  const entries=s.phase==="battle"?[...s.enemies,...s.queue]:s.phase==="plan"?preview(s):[];
  const groups=new Map();
  for(const e of entries){
    const k=e.adapted&&e.hp==null&&!revealed(s,p)?"unknown":e.boss==null?"e"+e.model:"j"+e.boss;
    if(!groups.has(k))groups.set(k,{...e,n:0});
    groups.get(k).n++;
  }
  return `<small>${s.phase==="battle"?"En ruta":"Próxima oleada"} · ${entries.length} grupos · ${markTime(durationOf(s.wave+(s.phase==="plan"?1:0),s))}</small>
    <div class="al-convoy">${join([...groups],([k,e])=>k==="unknown"?button("intel",`<b class="al-unknown">?</b>×${e.n}`,"danger","",false,"Refuerzos especializados sin identificar"):
    button("inspect",tile(k)+"×"+e.n,e.boss!=null?"danger":"",k,false,bosses[e.boss]?.name||machines[e.model].name))}</div>`;
}
export function rail(s,ui){
  const p=s.players[ui.seat],m=mapFor(s),clan=crew[p.pilot].faction;
  if(ui.site==null&&ui.build==null)return `<small>${sectors[m.sector].name}</small><h3>${m.name}</h3>
    ${missionSummary(s,p,true)}<h4>Construcción</h4>${rack(p,ui,s)}
    ${button("engineering","Obras del terreno","al-engineer block","",false,"Elegí un punto del mapa para una obra")}
    <p>${!s.buildings.length?"Tocá un punto del terreno para construir. Las curvas cubren más vía.":s.clean<needs(s).clean?"Producí agua y alimento. El biofiltro los convierte en tierra fértil.":sectors[m.sector].rule}</p>`;
  const spot=siteAt(m,ui.site),b=s.buildings.find(v=>v.site===ui.site);
  const heading=`<div class="al-between"><small>${spot?`${spot.x}, ${spot.y} · ${soilTypes[spot.soil].name} · Altura ${spot.altitude||0}`:"Elegí la ubicación"}</small>${mini("x","clear","Cancelar")}</div>`;
  if(!b){
    const id=ui.build,a=building(id),price=a?buildPrice(p,id):0,estimate=spot&&a&&isTower(id)?output(s,{...spot,site:spot.id,owner:p.id,lv:1,type:id,force:0,sight:0,tempo:0}):a,selected=a?`<div class="al-between"><h3>${a.name}</h3>${button("lookup","Ficha","",id)}</div>${roleSummary(id,null,s.rules)}
    ${isTower(id)?specs(estimate.power,estimate.interval||a.cool,estimate.range)+`<p>${pattern(a)}</p>`:`<p>${a.text}</p>${flowGraphic(id)}`}
    ${spot&&isTower(id)&&a.reward&&!estimate.operational?`<div class="al-installation-status warning">${signalIcon("network","#ffbe78","",24)}El prototipo necesita generador y relés</div>`:""}
    ${spot&&id>=153&&id<160?`<p>Radio de red ${connectionRadius(s,{owner:p.id,work:id-WORK,lv:1})} m · Armas ${consumerRadius(s,{owner:p.id,work:id-WORK,lv:1})} m.
      ${connectionCandidates(s,{...spot,site:spot.id,owner:p.id,work:id-WORK,lv:1}).length} posibles enlaces.</p>`:""}
    ${spot&&isTower(id)&&estimate.range<spot.gap?'<p class="al-cons">No llega a la vía. Probá otra ubicación.</p>':""}
    ${spot&&blocked(s,spot)?`<p class="al-cons">Muy cerca. Dejá ${spacing} m entre centros.</p>`:spot?button("build",(p.cash<price?"Faltan "+(price-p.cash):"Construir "+cost(price)),"primary block",id,p.cash<price||p.ready):"<p>Tocá el terreno para ver el alcance.</p>"}`:"";
    const link=spot&&isTower(id)&&nearby(s,{...spot,owner:p.id,heads:[],work:null}).length&&!blocked(s,spot);
    if(s.rules>=7){
      const signal=a&&buildIdentity(id,s.rules),brief=a?`<div class="al-compact-selection"><div class="al-between">${roleIcons(id,true,[],s.rules)}<div><b>${a.name}</b><small>${signal.name}</small></div>${button("lookup","Ficha","",id)}</div>
        ${isTower(id)?specs(estimate.power,estimate.interval||a.cool,estimate.range):flowGraphic(id)}
        ${spot&&isTower(id)&&a.reward&&!estimate.operational?`<small class="al-cons">${signalIcon("network","#ffbe78","",21)} Conectá un generador</small>`:""}
        ${spot?blocked(s,spot)?'<small class="al-cons">Ubicación fuera del área o demasiado cerca.</small>':button("build","Construir "+cost(price),"primary block",id,p.cash<price||p.ready):'<small>Tocá el terreno para ubicar la defensa.</small>'}</div>`:"";
      return heading+brief+rack(p,ui,s)+(spot?button("engineering","Obras del terreno","al-engineer block",spot.id):"");
    }
    return heading+(spot?terrain({...spot,soil:effectiveSoil(s,spot)}):"")+(spot?button("engineering","Obras del terreno","al-engineer block",spot.id):"")+rack(p,ui,s)+(link?'<b class="al-pros">Fusión disponible al construir</b>':"")+selected;
  }
  const a=building(b.type),work=b.work!=null,stat=!work&&output(s,b),can=b.owner===ui.seat&&!p.ready;
  const price=upgradeCost(s,b),max=b.lv===(work?4:10);
  return heading+`<div class="al-work">${tile("t"+b.type,true,crew[s.players[b.owner].pilot].faction)}<div><small>J${b.owner+1} · Nivel ${b.lv}</small><h3>${a.name}</h3></div></div>${roleSummary(b.type,b,s.rules)}${statusLine(s,b)}
  ${work?`<p>${a.text}</p>${flowGraphic(b.type,harvestForecast(s).flows.get(b.site))}${button("toggle",b.on?"Apagar":"Encender","",0,!can)}`:
    specs(stat.power,stat.interval,stat.range)+`<p>${pattern(a)} ${stat.links?stat.links+" enlaces.":""}</p>
    ${b.mods.length?`<b class="al-pros">+${synergy(b).damage} % daño · +${synergy(b).rate} % cadencia</b>
    <small>Elegí el cañón a mejorar</small>
    <div class="al-heads">${join(components(b),(h,i)=>button("lead",tile("t"+h.type)+" N"+h.lv,i?"":"chosen",i,!can||i===0,towers[h.type].name))}</div>`:""}
    ${can&&b.heads.length<2?(nearby(s,b).length?button("fusions","Fusionar · "+nearby(s,b).length+" en alcance","al-fuse block"):`<p>Para fusionar, construí otra torre a ${spacing}–${joinRadius} m.</p>`):""}
    ${button("targeting","Objetivo · "+(s.enemies.some(e=>e.id===b.mark)?"Marcado":targets[b.target])+" ›","block",0,!can)}`}
  ${s.rules>=8?resourceSites(s).filter(q=>canRecover(s,p.id,q.id)&&dist(q,b)<=270).slice(0,2).map(q=>button("recover",signalIcon(q.icon,q.color,"",20)+q.name+" · +"+q.amount,"block",q.id)).join(""):""}
  ${s.rules>=8&&!work?(()=>{const q=environmentBonus(s,b);return q.power||q.rate||q.range?`<small class="al-pros">Entorno recuperado · +${q.power}% daño · +${q.rate}% cadencia · +${q.range} m</small>`:"";})():""}
  ${networkDetail(s,b,p)}
  ${towerPreviewStats(s,b)}${button("tower-stats",symbol("chart",17)+" Historial","block")}
  ${terrain({...spot,soil:effectiveSoil(s,spot)})}${max?"<h4>"+(work?"Máximo nivel":ultimate[a.el][0])+"</h4>":can?button("upgrade",(decision(b)?"Evolucionar":"Mejorar")+" "+cost(price),"primary block","",price>p.cash):""}
  <div class="al-row">${button("lookup","Ficha","",b.type)}${can?button("sell","Vender "+cost(refund(s,b)),"danger"):""}</div>`;
}
function rack(p,ui,s){
  const compact=s.rules>=7,group=ui.rack||0,clan=crew[p.pilot].faction,category=categories[group]||categories[0];
  function item(id){
    const a=building(id),price=buildPrice(p,id),info=buildIdentity(id,s.rules),personal=compact&&compactPlans(p.pilot,s.rules).slice(6).some(t=>id===t.id);
    return button("choose",`<span class="al-build-preview">${tile("t"+id,false,clan)}${roleIcons(id,false,[],s.rules,personal)}</span>
      <span class="al-build-title">${a.name}<small>${info.name}</small></span>${cost(price)}`,
      "al-build-card "+(personal?"al-personal ":"")+(id===ui.build?"chosen":p.cash<price?"poor":""),id,p.ready,a.name+" · "+info.name+" · "+price+" chatarra");
  }
  if(compact){
    const tabs=[{id:0,name:"Defensas",icon:"faction",color:"#efa96b"},{id:2,name:"Economía",icon:"network",color:"#7bdbea"},{id:3,name:"Prototipo",icon:"prototype",color:"#f4d27d"}];
    const guns=compactPlans(p.pilot,s.rules),protos=[compactPrototype(p)].filter(Boolean);
    const selected=group===2?[150,151,152,153,154,155,156,158]:group===3?protos.map(t=>t.id):guns.map(t=>t.id);
    return `<div class="al-switch al-construction-tabs al-compact-tabs">${join(tabs,cat=>pick("rack",cat.id,group,signalIcon(cat.icon,cat.color,"",24)+`<b>${cat.name}</b>`,"al-construction-tab"))}</div>
      ${group===2?`<div class="al-network-recipe"><span>${resourceIcon("water")}Agua</span>${signalIcon("arrow","#a7dcd8","",16,false)}<span>${resourceIcon("food")}Alimento</span>${signalIcon("arrow","#a7dcd8","",16,false)}<span>${resourceIcon("pure")}Pureza</span><i></i><span>${resourceIcon("network")}Energía</span>${signalIcon("arrow","#a7dcd8","",16,false)}<span>${signalIcon("prototype","#f6d27b","",25)}Prototipo</span></div>`:""}
      ${group===3&&!selected.length?`<div class="al-prototype-empty">${signalIcon("prototype","#f2cb80","",35)}<b>Recuperá un plano</b>${button("campaign","Ver recompensas")}</div>`:`<div class="al-rack al-compact-rack ${group===2?"works":"guns"}">${join(selected,item)}</div>`}`;
  }
  const guns=group<2?plans[p.pilot].slice(group*10,group*10+10):group===3?prototypes.filter(t=>p.loadout?.weapons.includes(t.id)):[];
  return `<div class="al-switch al-construction-tabs">${join(categories,(cat,i)=>pick("rack",i,group,
    signalIcon(cat.icon,cat.color,"",24)+`<b>${cat.name}</b>`,"al-construction-tab"))}</div>
    <div class="al-construction-help" style="--tone:${category.color}">${signalIcon(category.icon,category.color,"",25)}<span>${category.text}</span></div>
    ${group===2?`<div class="al-network-recipe">${signalIcon("spark","#f6d27b","Generador",24)}${signalIcon("arrow","#a7dcd8","",18,false)}${signalIcon("network","#80ddeb","Relé",24)}${signalIcon("arrow","#a7dcd8","",18,false)}${signalIcon("prototype","#f6d27b","Armas",24)}</div><div class="al-rack works al-logistics-rack">${join(facilities.slice(3),(_,i)=>item(WORK+3+i))}</div>`:
      guns.length?`<div class="al-rack guns">${join(guns,t=>item(t.id))}</div>`:group===3?`<div class="al-prototype-empty">${signalIcon("prototype","#f2cb80","",35)}<b>Recuperá un plano</b><small>Completá expediciones o elegí el pacto Prisma recuperado.</small>${button("campaign","Ver recompensas")}</div>`:""}
    ${group!==4?`<div class="al-construction-caption">${signalIcon("clean","#8becb3","",18)} Restauración · agua → alimento → pureza</div>`:""}
    <div class="al-rack works">${join(facilities.slice(0,3),(_,i)=>item(WORK+i))}</div>`;
}
export function radio(s,p){
  const r=s.radio,u=crew[p.pilot];
  const f=factions[u.faction],mod=p.mod;
  const metric=[p.rush>s.clock?"¡Paleta viva!":p.spin+"/"+(modern(s)?Math.max(2,3-Math.floor((mod.flywheel||0)/4)):12-(mod.flywheel||0)),"+"+Math.round(Math.min(60+(mod.tank||0),s.water*2))+"%",(225+(mod.roots||0))+" m",p.kills%3+"/3",(195+(mod.wire||0))+" m"][u.faction];
  return button("team",face(p.pilot,r.mood)+`<strong class="al-captain-name">${u.name}</strong><span><b>${s.players.length>1?"J"+(p.id+1)+" · ":""}${f.name}</b><small>${f.resource} ${metric}${p.tactical!=null?" · "+cards[p.tactical].name:""}</small><span>${r.line}</span></span>`,"al-message");
}
export function abilities(s,p){
  return join(crew[p.pilot].powers,(id,k)=>{
    const a=powers[id];
    const short=({6:"Turbo",4:"Pulso",10:"Polen",12:"Forja",14:"Distorsión",16:"Rebufo",20:"Savia",23:"Descarga",24:"Eco"})[id]||a.name;
    return button("power",`<span>${signalIcon(powerIcons[id],ink[crew[p.pilot].faction],a.name,35)}<b>${p.power[k]>0?Math.ceil(p.power[k]/20)+"s":"QWE"[k]}</b></span><span class="al-pname">${short}</span>`,p.power[k]>0?"poor":"",k,false,`${a.name} · ${a.text} ${a.cd} s`);
  });
}
export function orders(s,p,ui,net){
  return `<div class="al-row">${net?button("team",icon("users",16)+" "+s.players.filter(v=>v.ready).length+"/"+s.players.length)+(ui.seat===0&&modern(s)?button("speed","×"+ui.speed,"al-speed"):""):
    button("speed","×"+ui.speed,"al-speed")+button("pause",icon(ui.paused?"play":"pause",16),"","",false,ui.paused?"Continuar":"Pausar")}
    ${button("guide","?","","",false,"Cómo jugar")}</div>
    ${s.phase==="plan"?button("ready",(p.ready?"Cancelar":s.players.length>1?"Listo":"Oleada "+(s.wave+1))+(s.wait?" · "+Math.ceil(s.wait/20)+"s":icon("play",16)),"primary block"):
      button("statistics",symbol("chart",16)+(ui.paused?" En pausa":" "+s.score+" pts"),"block")}`;
}


export function targeting(s,b){
  const target=s.enemies.find(e=>e.id===b.mark);
  return dialog("Prioridad de tiro",`<p>Elegí qué buscar primero. Si falta ese blanco, se dispara al enemigo más próximo al núcleo que pueda recibir daño.</p>
    <div class="al-targets">${join(targets,(name,i)=>pick("target",i,b.target,name))}</div>
    <h4>Blanco fijo</h4><p>La marca tiene prioridad mientras esté a tiro. Al perderlo vuelve la regla elegida.</p>
    ${target?button("mark","Soltar · "+(bosses[target.boss]?.name||machines[target.model].name),"danger",0):""}
    ${button("aim","Elegir en el mapa","primary",0,!s.enemies.length)}`);
}
export function research(s,p){
  function node(t){
    const level=learned(p,t.id),full=level===t.limit,exclusive=t.exclusive!=null&&p.tech.includes(t.exclusive),
      reward=t.reward&&!p.loadout?.tech.includes(t.id),locked=reward||exclusive||t.prev!=null&&!p.tech.includes(t.prev);
    const state=full?"✓ Activa":reward?"Recompensa de campaña":exclusive?"Incompatible con "+techs[t.exclusive].name:
      locked?"Requiere "+techs[t.prev].name:level?"Nivel "+level+" / "+t.limit:p.points?"Activar · 1 pt":"Falta 1 pt";
    return button("study",`${symbol(t.glyph,24)}<b>${t.name}</b><span>${t.text}</span><strong>${state}</strong>`,
      full?"owned":locked?"locked":canStudy(p,t)?"available":"pending",t.id,p.ready||!canStudy(p,t));
  }
  return dialog("Laboratorio · doctrinas",`<div class="al-progress"><b>Nivel ${s.cleared+1}</b><strong>${symbol("acid",20)} ${p.points} punto${p.points===1?"":"s"}</strong></div>
    <p>Un punto por ronda. Elegí una de las dos especializaciones de cada área. Los proyectos recuperados amplían las ramas.</p>
    <div class="al-labs al-branch-tree">${join(labs.slice(0,3),(name,i)=>`<section style="--tone:${["#80edaf","#ffbe75","#79deff"][i]}"><h4>${name}</h4>
      <div class="al-tech-core">${join(techs.filter(t=>t.branch===i&&t.id<9&&t.id%3<2),node)}</div>
      <div class="al-tech-fork"><div>${node(techs[i*3+2])}${node(techs[9+i])}</div><div>${join(techs.filter(t=>t.id===12+i*4||t.id===14+i*4),node)}</div>
      <div>${join(techs.filter(t=>t.id===13+i*4||t.id===15+i*4),node)}</div></div>
    </section>`)}</div>
    <h4>Proyectos recuperados</h4><div class="al-labs al-reward-tech">${join(techs.filter(t=>t.reward),node)}</div>`,"wide al-tech-dialog");
}
function terrain(p){
  const soil=soilTypes[p.soil];
  return `<p>${p.gantry?"Plataforma sobre la vía. ":""}${p.altitude!=null?signalIcon("height","#e0d3a2","",20)+" Altura "+p.altitude+" · +"+(18*p.altitude)+" m de alcance. ":""}${soil.text}
   ${soil.up!=null?`<b class="al-pros">${elements[soil.up]} +20 %</b> · <b class="al-cons">${elements[soil.down]} −12 %</b>`:""}</p>`;
}
export function captain(i){
  const u=crew[i],f=factions[u.faction];
  return dialog(u.name,`<div class="al-id">${face(i,4)}<div><small>${u.job} · ${f.name}</small><b>«${u.line}»</b><p>${f.rule}</p></div></div>
    <div class="al-captain-perk">${signalIcon(captainTraits[i].icon,ink[u.faction],"",30)}<span><b>${captainTraits[i].name}</b><small>${captainTraits[i].text}</small></span></div>${join(u.powers,powerInfo)}<h4>Cartas de mando</h4>${join(cards.slice(20+i*2,22+i*2),v=>`<p><b>${v.name}</b> · ${v.text}</p>`)}`);
}
export function archives({tab,page,filter,role}){
  const tabs=["Torres","Bestiario","Jefes","Capitanes","Cartas","Terrenos"];
  const kinds=["human","mutant","diesel"];
  let list=[towerList.concat(facilities.map((v,j)=>({...v,id:WORK+j}))),machines,bosses,crew,cards,sectors.map((_,i)=>mapsInSector(i)[0])][tab];
  const groups=tab===1?["Humanos","Mutantes","Autómatas"]:tab===0||tab===3?[...factions.map(f=>f.name),...(tab===0?["Economía"]:[])]:tab===4?["Generales","Facción","Capitán","Pactos"]:[];
  if(filter>=0)list=list.filter(v=>(tab===1?kinds.indexOf(v.kind):tab===0?(v.clan??5):tab===3?v.faction:v.id<5?0:v.id<20?1:v.id<50?2:3)===filter);
  if(tab===1&&role>=0)list=list.filter(v=>v.roles.includes(role));
  const size=20,pages=Math.ceil(list.length/size);
  const render=v=>{
    const i=v.id;
    if(tab===5)return `<section><small>${regions[v.sector].name}</small><h4>${sectors[v.sector].name}</h4>${graph(i)}
      <p>${sectors[v.sector].rule} ${regions[v.sector].effect}</p></section>`;
    if(tab===4)return `<section>${cardArt(i)}<small>${v.source}</small><h4>${v.name}</h4>${v.text}</section>`;
    const art=tab===3?face(i,4):tile(["t","e","j"][tab]+i);
    const label=tab===1?origins[v.kind]+(v.count>1?" ×"+v.count:"")+" · "+v.roles.map(r=>classes[r].name).join(" + "):
      tab===0?(isTower(i)?elements[v.el]:"Economía"):tab===3?v.job:sectors[i%6].name;
    return button(["lookup","foe","boss","captain"][tab],art+`<b>${v.name}</b>${tab===0?roleIcons(i):tab===1?join(v.resist.map((n,j)=>({n,j})).filter(q=>q.n<85).slice(0,3),q=>signalIcon(q.n===0?"immune":"resist",ink[q.j],elements[q.j]+" "+q.n+"%",19)):""}<small>${tab===0?buildIdentity(i).name:label}</small>`,"",i);
  };
  return `${bar("home","Archivo de vuelo")}<main class="al-page">
    <div class="al-row">${join(tabs,(name,i)=>pick("category",i,tab,name))}</div>
    <div class="al-between"><h2>${tabs[tab]} · ${list.length}</h2>
    ${tab===1?`<select aria-label="Clase enemiga" data-class><option value="-1">Todas las clases</option>${join(classes,c=>`<option value="${c.id}" ${role===c.id?"selected":""}>${c.name}</option>`)}</select>`:""}</div>
    ${groups.length?`<div class="al-row">${pick("filter",-1,filter,"Todos")}${join(groups,(name,i)=>pick("filter",i,filter,name))}</div>`:""}
    ${pages>1?`<div class="al-row">${join(Array.from({length:pages}),(_,i)=>pick("page",i,page,i+1))}</div>`:""}
    ${!list.length?"<p>Sin coincidencias. Probá otra clase o grupo.</p>":""}
    <div class="al-gallery">${join(list.slice(size*page,size*(page+1)),render)}</div>
    ${tab===5?join(Object.entries(soilTypes),([k,v])=>`<b style="color:${v.color}">${v.name}</b>${terrain({soil:k})}`):""}</main>`;
}

const artTile=(file,cls="")=>`<img class="al-ops-art ${cls}" src="${asset("ops5/"+file)}" alt="" loading="lazy">`;
const stripTile=(file,dirs=16,rows=8)=>`<span class="al-ops-model" aria-hidden="true" style="background-image:url('${asset("ops5/"+file)}');background-size:${dirs*100}% ${rows*100}%"></span>`;
const gauge=(n,color="#7be4c2")=>`<span class="al-ops-gauge"><i style="width:${Math.max(0,Math.min(100,n))}%;background:${color}"></i></span>`;
export function missionConfig(cfg){
  return dialog("Plan de expedición",`<h4>Duración y condición de victoria</h4><div class="al-mode-grid">
    ${join(modes,m=>button("duration",`<strong>${m.minutes===360?"∞":m.minutes===180?(40+20*cfg.level)+" oleadas":m.minutes?m.minutes+" min":"Clásica"}</strong><b>${m.name}</b><small>${m.text}</small>`,
      m.minutes===cfg.minutes?"chosen":"",m.minutes))}</div>
    <h4>Misión</h4><div class="al-mission-grid">${join(missions,(m,i)=>button("mission-type",stripTile("objetivo-"+m.icon)+
      `<span><b>${m.name}</b><small>${m.text}</small></span>`,i===cfg.mission?"chosen":"",i,cfg.minutes===360&&i!==0))}</div>
    ${button("close","Confirmar operación","primary block")}`,"wide");
}
export function baseSheet(c,id){
  const map=maps[id],levels=c.bases[id]||[0,0,0,0],support=regionSupport(c,id),owned=!!c.locations[id];
  return dialog("Base permanente · "+map.name,`<div class="al-base-hero">${artTile("base-"+(levels.some(Boolean)?1:0))}
    <div><b>${owned?c.locations[id]+" % recuperado":"Territorio por recuperar"}</b><h3>${c.credits} créditos de campaña</h3>
    <p>Las instalaciones benefician este lugar y las localizaciones próximas en futuras expediciones.</p></div></div>
    <div class="al-base-grid">${join(baseProjects,(v,i)=>`<section>${artTile("proyecto-"+i)}<div><b>${v.name}</b>
    <small>Nivel ${levels[i]}/3</small>${gauge(levels[i]/3*100)}
    <p>${v.text}</p>${button("develop",levels[i]>=3?"Máximo":"Construir · "+baseCost(c,id,i)+" créditos","primary",i,!owned||levels[i]>=3||c.credits<baseCost(c,id,i))}</div></section>`)}</div>
    <p>${owned?"Apoyo regional · ":"Primero recuperá esta localización. Apoyo vecino · "}${support.supply} reservas extra · ${100-support.pressure}% menos presión enemiga.</p>`,"wide");
}
export function neighborsSheet(c,id){
  const support=regionSupport(c,id);
  return dialog("Influencia regional",`<p>Las zonas recuperadas abren rutas de abastecimiento y ayudan a contener la flota enemiga.</p>
  <div class="al-mode-grid">${join(support.near,j=>button("neighbor-map",`<span>${graph(j)}<b>${maps[j].name}</b></span><strong>${c.locations[j]||0}%</strong>`,"",j))}</div>
  <p>${Math.round(support.purity)}% de recuperación media · ${100-support.pressure}% menos presión · +${support.supply} agua y alimento por comienzo.</p>`,"wide");
}
export function campaignView(c){
  const count=Object.keys(c.locations).length,next=medals.find(m=>m.at>c.wins);
  return dialog("Campaña planetaria",`<div class="al-campaign-scores"><div><strong>${count}/128</strong><small>Localizaciones recuperadas</small></div>
    <div><strong>${c.wins}</strong><small>Victorias</small></div><div><strong>${c.credits}</strong><small>Créditos de base</small></div></div>
    ${next?`<h4>Próxima recompensa · ${next.name}</h4>${gauge(100*c.wins/next.at)}<p>${next.at-c.wins} victoria(s) para recuperar sus planos.</p>`:"<p>Todos los proyectos experimentales recuperados.</p>"}
    <h4>Recompensas</h4><div class="al-rewards-grid">${join(medals,m=>`<section class="${m.at<=c.wins?"owned":"locked"}">
    ${m.pilot!=null?face(m.pilot,3):tile("t"+m.weapon)}<div><b>${m.name}</b><small>${m.at} victorias · ${m.at<=c.wins?"Recuperado":"Pendiente"}</small>
      <p>${m.pilot!=null?crew[m.pilot].name+" · ":""}${towers[m.weapon].name}${m.mod!=null?" · "+mods[m.mod].name:""}</p></div></section>`)}</div>
    <h4>Bases recuperadas</h4>${count?join(Object.keys(c.locations).map(Number),id=>`<div class="al-score">${artTile("base-0")}<span>${maps[id].name}<small>${c.locations[id]} % · ${(c.bases[id]||[]).reduce((a,b)=>a+b,0)} niveles de instalaciones</small></span>
      ${button("campaign-base","Desarrollar","",id)}</div>`):"<p>Ganá una expedición para establecer tu primera base.</p>"}
    ${button("new","Abrir mapa planetario","primary block","solo")}`,"wide");
}
export function gridSummary(s){
  const g=networkFor(s);
  return `<div class="al-grid-status"><b>${signalIcon("network","#8fe8e9","",22)} Red logística</b><strong>${g.demand} / ${g.capacity} ⚡</strong>
    ${gauge(g.efficiency*100,g.efficiency<.8?"#ffb27b":"#71e0d6")}<small>${g.edges.length} conexiones · ${g.capacity?Math.round(g.efficiency*100)+"% de rendimiento":"Sin generadores conectados"}</small></div>`;
}
function networkDetail(s,b,p){
  const g=networkFor(s),node=g.nodes.get(b.site),pairs=g.pairs.get(b.site)||[],own=b.owner===p.id,bonus=materialBonus(s,b),support=g.supportCount?.get(b.site)||0;
  return `<div class="al-grid-status"><div class="al-between"><b>${signalIcon("network","#91e4de","",22)} ${node?.powered?"En red":b.work>=3||towers[b.type]?.reward?"Sin energía":"Autónoma"}</b><small>${node?.powered?Math.round(node.efficiency*100)+"% · "+node.demand+"/"+Math.round(node.capacity):"Generador → relé → edificio"}</small></div>
    ${node?.powered?gauge(node.efficiency*100):""}
    ${support?`<small class="al-pros">Apoyo de ${support} torres · +${support*15}% daño · +${support*10}% cadencia</small>`:""}
    ${bonus?'<small class="al-pros">Transporte conectado · +'+Math.round(bonus*100)+'% producción</small>':""}
    ${s.rules>=7&&b.work===8?'<small>Repara el núcleo cercano · +2 vida por nivel y ronda.</small>':""}
    ${b.work>=3?`<small>Radio de red ${connectionRadius(s,b)} m · Armas ${consumerRadius(s,b)} m</small>`:""}
    ${node?.allied?"<small class='al-pros'>Red compartida con otro comandante.</small>":""}
    ${b.outage>s.clock?`<p class="al-cons">Avería · ${Math.ceil((b.outage-s.clock)/20)} s</p>${button("repair","Reparar · "+cost(p.role===3?9:18),"primary block",b.site,!own&&p.role!==3)}`:""}
    ${pairs.length?`<h4>${signalIcon("combo","#d9c6ff","",22)} Combinaciones espaciales</h4>${join(pairs,q=>{
      const left=Math.max(0,(s.ops.comboReady[q.key]||0)-s.clock),label=q.online?left?Math.ceil(left/20)+" s":"Activar · 8":"Conectá ambas armas";
      return `<div class="al-spatial"><span style="color:${q.rule.color}"><b>${q.rule.name}</b><small>${towers[q.other.type].name} · J${q.other.owner+1}${q.allied?" · +18% conjunto":""}</small></span>
      <p>${q.rule.text} ${Math.ceil(comboCooldown(s,q)/20)} s de recarga.</p>${button("combo",label,"block",q.other.site,!own||!q.online||left>0||s.phase!=="battle"||p.cash<8)}</div>`;
    })}`:""}</div>`;
}
export function engineering(s,p,site){
  return dialog("Ingeniería del terreno",`<p>${site==null?"Tocá primero un punto del mapa.":"Las obras modifican de verdad las rutas, el agua y las conexiones de la red."}</p>
  <div class="al-mission-grid">${join(works,(w,i)=>{
    const plan=engineeringPlan(s,p,site,i),label=plan.error||"Confirmar obra";
    return `<section>${stripTile("obra-"+[0,2,5,4][i],8,1)}<div><b>${w.name}</b><p>${w.text}</p>
    <small>${cost(terrainPrice(p,i))} ${w.water?symbol("water",15)+" "+w.water:""}</small>
    ${button("engineer",esc(label),"al-engineer",i,!!plan.error||p.ready)}</div></section>`;
  })}</div><p>${s.ops.terrain.length}/18 obras · Las conducciones blindadas y los puentes atraviesan agua.</p>`,"wide");
}
function victoryChecklist(s){
  const ops=s.ops,goals=needs(s),checks=[];
  const add=(icon,name,current,total)=>checks.push({icon,name,current,total});
  add("life","Núcleo",Math.ceil(s.life),ops.minutes===30?25:1);
  if(!s.endless){
    add("flag","Oleadas",s.cleared,wavesOf(s));
    if(ops.mission===0||ops.minutes!==10&&ops.minutes){
      add("water","Agua",Math.floor(s.water),goals.water);
      add("food","Alimento",Math.floor(s.food),goals.food);
      add("clean","Pureza",Math.floor(s.clean),goals.clean);
    }
    if(ops.minutes===10||ops.minutes===20||ops.minutes===30)add("crown","Jefes abatidos",s.bosses,ops.minutes/10);
    if(ops.mission!==0){
      const count=ops.objectives.filter(o=>ops.mission===4?o.capture>=100:ops.mission===3?o.hp>0:o.arrived&&o.hp>0).length;
      add("flag",ops.mission===4?"Puestos capturados":ops.mission===3?"Puestos en pie":"Convoyes a salvo",count,ops.objectives.length);
    }
    if(ops.minutes===30)add("shield","Jefes escapados",s.escapedBosses,0);
  }
  return `<div class="al-victory-list">${checks.map(q=>{
    const ok=q.total===0?q.current===0:q.current>=q.total;
    return `<span class="${ok?"complete":"pending"}">${signalIcon(q.icon,ok?"#8ce4ae":"#f2cf93",q.name,18)}<b>${q.name}</b><strong>${q.icon==="life"&&q.total===1?q.current+"%":q.icon==="clean"?q.current+"/"+q.total+"%":q.current+"/"+q.total}</strong></span>`;
  }).join("")}</div>`;
}
export function missionSummary(s,p,compact=false){
  const ops=s.ops,mission=missions[ops.mission],mode=modes.find(m=>m.minutes===ops.minutes);
  if(s.endless)return `<div class="al-mission-card"><div class="al-between"><b>Supervivencia</b><strong>${Math.ceil(s.life)}% núcleo</strong></div>
    ${gauge(s.life)}<small>${s.cleared} oleadas · ${Math.round(s.territory)} m de radio · ${s.bosses} jefes</small>
    ${compact?"":"<p>Defendé el núcleo y ampliá el cerco construyendo dentro del territorio.</p>"}</div>`;
  const progress=Math.round(ops.mission===0?Math.min(100,100*s.clean/needs(s).clean):missionProgress(s)*100);
  return `<div class="al-mission-card"><div class="al-between"><b>${mission.name}</b><strong>${progress}%</strong></div>
    ${gauge(progress)}${s.rules>=8?victoryChecklist(s):""}<small>${mode.name} ${timed(s)?"· "+markTime(remaining(s)):s.endless?"· ∞":endurance(s)?"· "+wavesOf(s)+" oleadas":""} · ${s.bosses} jefes</small>
    ${compact?"":`<p>${mission.text}</p><p>${mode.text}</p>${join(ops.objectives,o=>`<div class="al-objective"><b>${o.mobile?"Convoy "+(o.id+1):"Puesto "+(o.id+1)}</b>
      <small>${ops.mission===4?Math.floor(o.capture)+"% control":Math.ceil(o.hp)+"% integridad"} · ${o.arrived?"A salvo":o.guard>0?"Cubierto":"Vulnerable"}</small>
      ${gauge(ops.mission===4?o.capture:o.hp,o.hp<35?"#ec805e":"#76e8be")}${button("focus-objective","Localizar","subtle",o.id)}</div>`)}`}</div>`;
}
export function missionHud(s,p,ui){
  if(ui.replay)return "";
  return button("mission-overview",`<div class="al-mission-mini"><small>${roles[p.role||0].name} · ${s.endless?"Endless":endurance(s)?"Maratón":s.ops.minutes?s.ops.minutes+" min":"Clásica"}</small>
    <b>${s.endless?"Núcleo":missions[s.ops.mission].name}</b><strong>${s.endless?Math.ceil(s.life)+"%":timed(s)?markTime(remaining(s)):markTime(s.clock)}</strong>
    ${gauge(s.endless?s.life:100*(s.ops.mission===0?Math.min(1,s.clean/needs(s).clean):missionProgress(s)))}${s.rules>=8?"<small>Ver objetivos de victoria ›</small>":""}</div>`,"al-mission-button");
}
export function biomePanel(s){
  if(!modern(s))return "";
  const e=s.ops.biome||biomeForecast(s),b=biomeOf(s),ready=e.mitigated||biomePrepared(s,e);
  return `<div class="al-biome-info" style="--tone:${b.color}">${signalIcon(b.icon,b.color,"",36)}
    <span><b>${mapVariant(mapFor(s))} · ${b.event}</b><small>${e.active?(e.mitigated?b.result:b.danger):e.resolved?"Fenómeno resuelto":b.prepare}</small>
      <small class="${ready?"al-pros":"al-cons"}">${ready?"Contramedida preparada":"Prepará la contramedida"} · ${s.ops.biomeWins||0} contenidas</small></span></div>`;
}
export function alertHud(s){
  const e=s.ops.event,req=s.ops.requests.filter(r=>!r.done&&r.until>s.clock);
  const incident=e?.announced&&!e.resolved?button("intel",`<span>⚠ ${incidents[e.id].name}</span><small>${e.active?"En curso · "+Math.ceil((e.end-s.timer)/20)+"s":"En "+Math.ceil((e.start-s.timer)/20)+"s"}</small>`,"al-incident-alert"):"";
  const support=req.length?button("team","! "+req.length+" solicitud"+(req.length!==1?"es":"")+" de apoyo","al-request-alert"):"";
  const b=s.ops.biome,regional=b?.announced&&!b.resolved?button("intel",`${signalIcon(b.icon,biomeOf(s).color,"",22)}<span>${biomeOf(s).event}</span><small>${b.active?(b.mitigated?"Contenida":"En curso")+" · "+Math.ceil((b.end-s.timer)/20)+"s":"En "+Math.ceil((b.start-s.timer)/20)+"s"}</small>`,"al-biome-alert"):"";
  return incident+regional+support;
}
export function tacticsHud(s,ui){
  if(ui.replay)return "";
  const heat=heatModes.find(m=>m.id===ui.heat)||heatModes[0];
  return `<div class="al-tactical-tools">${button("tactics",symbol("chart",19)+" "+(heat.id==="none"?"Mapas":heat.name),"al-tactical-button")}
    ${button("net-overlay",`<span class="al-lamp ${ui.showNet===false?"off":""}"></span> Red`,"al-tactical-button")}
    ${button("engineering","Obras","al-engineer")}${button("team","Apoyo","al-tactical-button")}</div>`;
}
export function tacticSheet(s,p,ui){
  return dialog("Cartografía táctica",`<div class="al-mission-grid">${join(heatModes,m=>button("heat",`<span class="al-heat-sample ${m.id}"></span><span><b>${m.name}</b><small>${m.text}</small></span>`,m.id===(ui.heat||"none")?"chosen":"",m.id))}</div>
    ${gridSummary(s)}<p>Combiná el mapa con los enlaces de suministro para decidir dónde invertir.</p>`,"wide");
}
export function strategicIntel(s,p){
  const a=s.phase==="battle"?s.ops.adapt:analyze(s),e=s.ops.event||nextIncident(s),scout=revealed(s,p);
  return `<div class="al-intel-card"><h4>Inteligencia enemiga</h4>${biomePanel(s)}<p>${a?.fraction?`La flota estudia tu predominio de <b>${a.element}</b>. Prepara ${Math.round(a.fraction*100)}% de fuerzas especializadas y busca el carril ${a.weakest+1}.`:"La flota todavía está reconociendo tus defensas."}</p>
    ${a?.coverage.map((n,i)=>`<div class="al-between"><small>Vía ${i+1}</small>${gauge(Math.max(...a.coverage)?100*n/Math.max(...a.coverage):0,i===a.weakest?"#ffba80":"#87e4c2")}</div>`).join("")||""}
    ${scout&&a?.fraction?`<p><b>Contramedidas identificadas</b> · ${esc(a.classes.join(", "))}</p>`:"<p>Un oficial de inteligencia o Cartografía táctica revela las clases de contraataque.</p>"}
    ${s.ops.adaptHistory.length>1?`<details><summary>Historial de contraataques</summary>${join(s.ops.adaptHistory.slice(-5),h=>`<p>Oleada ${h.wave} · ${h.element} · Vía ${h.weakest+1} · ${h.classes.join(", ")||"Reconocimiento"}</p>`)}</details>`:""}
    <h4>${e.active?"Incidente en curso":e.resolved?"Incidente resuelto":"Alerta prevista"}</h4>
    <div class="al-operation-event">${stripTile("fx-"+incidents[e.id].art,5,4)}<div><b>${scout||e.announced?incidents[e.id].name:"Actividad anómala"}</b>
      <p>${scout||e.announced?incidents[e.id].text:"Explorá o esperá el aviso del radar."}</p></div></div></div>`;
}
export function supportPanel(s,p,site){
  return `<h4>Apoyo inmediato</h4><div class="al-support-grid">${join(requestTypes,(q,i)=>button("support",
    `${signalIcon(["storage","blast","repair","radar"][i],roles[i+1].color,"",42)}<b>${i===0?"Suministros":q.name}</b>
     <small>${p.supportReady>s.clock?Math.ceil((p.supportReady-s.clock)/20)+" s":cost(supportPrice(p,i))} · ${i===p.role-1?"Especialidad":"Activar"}</small>
     <span>${["Agua + alimento","Daño en área","Núcleo y equipos","Revelar amenazas"][i]}</span>`,
    "",i,s.phase!=="battle"||p.supportReady>s.clock||p.cash<supportPrice(p,i),q.text))}</div>
    ${site==null?"<small>Sin selección, el mando protege el núcleo. Elegí una ubicación para apuntar.</small>":"<small>El mando actúa sobre la ubicación seleccionada.</small>"}
    ${s.players.length>1?`<h4>Solicitar ayuda</h4><div class="al-row">${join(requestTypes,(q,i)=>button("request",signalIcon(["storage","blast","repair","radar"][i],roles[i+1].color,"",21)+q.name,"",i,s.ops.requests.some(r=>!r.done&&r.until>s.clock&&r.from===p.id&&r.kind===i),q.text))}</div>
    ${join(s.ops.requests.filter(r=>!r.done&&r.until>s.clock),r=>`<div class="al-support-request"><div><b>J${r.from+1} · ${requestTypes[r.kind].name}</b><small>${Math.ceil((r.until-s.clock)/20)} s · ${requestTypes[r.kind].text}</small></div>
      ${r.from===p.id?"Pendiente":button("assist","Colaborar","primary",r.id,r.kind===0?p.cash<35:s.phase!=="battle"||p.supportReady>s.clock||p.cash<supportPrice(p,r.kind))}</div>`)}
    <p>${s.ops.assists} solicitudes atendidas · ${s.ops.joint} sinergias conjuntas · ${s.ops.aid.length} apoyos activos.</p>`:""}`;
}
export function replaysView(list,shared=[],compare=[]){
  return `${bar("home","Archivo de expediciones")}<main class="al-page al-replay-page">
    <h2>Repeticiones completas</h2><div class="al-between"><p>Reproducí cada orden y cada segundo de combate. Seleccioná dos para comparar sus estrategias.</p>
    <div class="al-row"><label class="al-file-button">Importar archivo<input type="file" data-replay-import accept=".json,application/json"></label>${button("paste-config","Pegar código")}</div></div>
    <div class="al-replay-compare">${compare.length===2?button("compare","Comparar seleccionadas","primary block"):""}</div>
    <div class="al-replay-list">${list.length?join(list,r=>`<section>
      <div class="al-replay-map" style="${landscape(r.config.map)}"><strong>${r.result.phase==="win"?"Victoria":r.result.phase==="loss"?"Derrota":"En curso"}</strong></div>
      <div><h4>${maps[r.config.map].name}</h4><small>${difficulty[r.config.level].name} · ${missions[r.config.mission].name} · ${markTime(r.result.elapsed)} ${r.partial?"· Desde guardado":""}</small>
      <p>${r.result.score} pts · ${r.result.kills} bajas · ${r.result.combos} sinergias</p>
      <div class="al-row">${button("replay-open","Reproducir","primary",r.id)}${button("share-saved","Configuración","",r.id)}
        ${button("replay-file","Descargar","",r.id,!!r.partial)}${button("compare-toggle",compare.includes(r.id)?"✓ Comparar":"Comparar",compare.includes(r.id)?"chosen":"",r.id)}</div></div>
    </section>`):"<p>Las expediciones terminadas aparecerán acá.</p>"}</div>
    <h3>Configuraciones de otros viajeros</h3><div class="al-shared-list">${shared.length?join(shared,r=>`<div class="al-score"><span><b>${esc(r.name)}</b><small>${maps[r.config.map]?.name||"Planeta"} · ${r.config.minutes===360?"Endless · ∞":r.config.minutes===180?"Maratón · "+(40+20*r.config.level)+" oleadas":r.config.minutes?r.config.minutes+" min":"Clásica"} · ${missions[r.config.mission]?.name||"Expedición"}</small></span>
        ${button("shared-load","Usar configuración","primary",r.id)}${r.own?button("unshare","Retirar","danger",r.id):""}</div>`):"<p>Las configuraciones compartidas en el hangar aparecerán aquí cuando estén disponibles.</p>"}</div></main>`;
}
export function compareReplays(a,b){
  const metrics=[["score","Puntos"],["elapsed","Duración (s)"],["kills","Grupos abatidos"],["bosses","Jefes"],["leaks","Fugas"],["life","Integridad"],["clean","Pureza"],["water","Agua"],["food","Alimento"],["deployed","Instalaciones"],["combos","Sinergias"],["joint","Conjuntas"],["assists","Apoyos"],["engineering","Obras"]];
  return dialog("Comparar estrategias",`<div class="al-compare-head"><b>${maps[a.config.map].name}</b><b>${maps[b.config.map].name}</b></div>
    ${join(metrics,([k,name])=>{
      const x=k==="elapsed"?Math.round(a.result[k]/20):Math.round(a.result[k]),y=k==="elapsed"?Math.round(b.result[k]/20):Math.round(b.result[k]),max=Math.max(x,y,1);
      return `<div class="al-compare-metric"><div>${gauge(x/max*100,"#79dfc8")}<b>${x}</b></div><span>${name}</span><div><b>${y}</b>${gauge(y/max*100,"#e5b97a")}</div></div>`;
    })}<div class="al-compare-head">${join([a,b],r=>`<div><h4>Doctrinas</h4>${join(r.result.players,p=>`<p><b>${crew[p.pilot].name}</b> · ${roles[p.role||0].name}<br>${p.tech.map(n=>techs[n]?.name).filter(Boolean).join(" · ")||"Sin investigación"}</p>`)}</div>`)}</div>`,"wide");
}
export function replayControls(r,ui){
  return `<div class="al-replay-controls">${button("replay-toggle",ui.paused?"▶":"Ⅱ","al-tactical-button","","",ui.paused?"Reproducir":"Pausar")}
    ${button("replay-speed",ui.speed+"×")}<input type="range" data-replay-seek min="0" max="${r.total}" value="${r.tick}" aria-label="Posición de la repetición">
    <output>${markTime(r.tick)} / ${markTime(r.total)}</output>${button("replay-exit","Salir")}</div>`;
}

// Una sola acción concreta por lección, con comprobación en la partida.
export function lesson(s,ui){
  if(ui.lesson==null)return "";
  const steps=[
    ["1 · Una defensa","air","Construí una torre antiaérea junto al camino.",s.buildings.some(b=>b.work==null)],
    ["2 · Mezclá elementos","combo","Construí una segunda defensa de otro elemento para activar reacciones.",new Set(s.buildings.filter(b=>b.work==null).map(b=>towers[b.type].el)).size>=2],
    ["3 · Apoyo","boost","Colocá una potenciadora cerca de otra defensa. Aumenta su daño y cadencia.",s.buildings.some(b=>b.work==null&&basicRole(b.type,s.rules)===5)],
    ["4 · Agua","water","Abrí Economía. Colocá un pozo para producir agua.",s.buildings.some(b=>b.work===0)],
    ["5 · Alimento","food","Una huerta transforma agua en alimento.",s.buildings.some(b=>b.work===1)],
    ["6 · Restauración","clean","El biofiltro transforma las dos reservas en pureza.",s.buildings.some(b=>b.work===2)],
    ["7 · Energía","spark","Colocá un generador junto a las defensas. Mirá los cables.",s.buildings.some(b=>b.work===3)&&networkFor(s).edges.some(e=>e.power&&e.b.work==null)],
    ["8 · Prototipo","prototype","Construí el prototipo de práctica dentro de la red.",s.buildings.some(b=>towers[b.type]?.reward&&output(s,b).operational)],
    ["9 · Recuperación","storage","Tocá un depósito cercano a tus edificios y recuperá sus recursos.",Object.keys(s.ops.recovered||{}).length>0],
    ["10 · Primera oleada","flag","Pulsá Oleada 1 y mirá el combate. El clima dura varias rondas.",s.cleared>=1],
    ["11 · Una decisión","combo","Elegí una carta con 1, 2 o 3 y mejorá una torre.",s.cleared>=1&&!s.players[0].choice.length&&s.buildings.some(b=>b.work==null&&b.lv>1)],
    ["¡Expedición preparada!","crown","Ya podés iniciar una partida completa.",true]
  ];
  const [title,icon,text,ok]=steps[Math.min(ui.lesson,steps.length-1)];
  return `<div class="al-lesson-card">${signalIcon(icon,"#8be8cf","",32)}<div><b>${title}</b><small>${text}</small></div>${button(ui.lesson===steps.length-1?"home":"lesson-next",ui.lesson===steps.length-1?"Terminar":"Siguiente","primary",0,!ok)}</div>`;
}
