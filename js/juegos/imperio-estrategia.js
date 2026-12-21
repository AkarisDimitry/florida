// Staged plans are deterministic orders; the same selections drive both online
// replay and the solo simulation. Spending shares apply to discretionary costs.
import {BUILDINGS,BT,UNITS} from "./imperio-datos.js";
import { setBudget } from "./imperio-macro.js";
import { MIX_PRESETS, apportion, productionLines } from "./imperio-plan.js";

const profile = (name, icon, share, mix, eco, build, extra = {}) =>
  ({ name, icon, share, mix, eco, build, ...extra });

export const STRATEGIES = {
  balanced: profile("Balanced", "⚖️", 50, MIX_PRESETS.mixto, [48,30,17,5], {}, { posture:"crecer", focus:"eco" }),
  tower: profile("Tower rush", "🗼", 80, { arco:65, lanza:35 }, [38,29,8,25], { torre:3, galeria:1 }, { first:"torre", focus:"defensa" }),
  maa: profile("Men-at-Arms rush", "⚔️", 80, { espada:100 }, [59,22,19,0], { cuartel:2 }, { first:"cuartel", techs:["up_armas","forja1"] }),
  archers: profile("Archer rush / archers", "🏹", 75, { arco:80, hostig:20 }, [33,34,31,2], { galeria:2 }, { first:"galeria", techs:["flecha1","up_balle","anillo","flecha2","up_arba","flecha3"] }),
  scouts: profile("Scout rush / light cavalry", "🐎", 80, { ligera:100 }, [73,21,5,1], { establo:2 }, { first:"establo", techs:["forja1","linajes","up_ligera","acab1"] }),
  castle: profile("Fast Castle", "👑", 0, {}, [57,22,19,2], {}, { economyOnly:true, fastAge:true, posture:"crecer", focus:"eco" }),
  boom: profile("Boom", "🌾", 0, {}, [49,32,12,7], { centro:3 }, { economyOnly:true, posture:"crecer", focus:"eco" }),
  defensive: profile("Defensive + boom", "🛡️", 25, { lanza:60, arco:40 }, [45,30,13,12], { centro:2, torre:2 }, { posture:"defender", focus:"defensa" }),
  infantry: profile("Infantry", "🗡️", 70, MIX_PRESETS.infanteria, [51,25,20,4], { cuartel:3 }, { techs:["up_armas","up_espada","forja1","up_pica"] }),
  cavalry: profile("Heavy cavalry", "🐴", 75, MIX_PRESETS.caballeria, [50,18,29,3], { establo:3 }, { techs:["linajes","up_ligera","forja1","up_pesada"] }),
  monks: profile("Monks + siege", "⛪", 75, { monje:40, ariete:25, mangonel:25, escorpion:10 }, [26,39,32,3], { monasterio:2, taller:2 }, { first:"monasterio" }),
  siege: profile("Infantry + siege", "☄️", 75, MIX_PRESETS.asedio, [30,37,29,4], { taller:2, cuartel:2 }),
  pikes: profile("Spearmen / pikes", "🔱", 75, {lanza:100}, [52,43,3,2], {cuartel:1}, {techs:["up_pica","up_alab","ainf1","ainf2","ainf3"]}),
  archer_pike: profile("Archers + pikes", "🏹", 80, {arco:60,lanza:40}, [35,39,24,2], {galeria:1,cuartel:1}, {techs:["flecha1","up_pica","up_balle","flecha2","up_alab","up_arba","flecha3"]}),
  trash: profile("Pikes + skirmishers", "🛡️", 80, {lanza:50,hostig:50}, [50,42,6,2], {cuartel:1,galeria:1}, {techs:["up_pica","up_hostig","flecha1","up_alab","ainf1","aarc1"]}),
  knights_pike: profile("Knights + pikes", "🐴", 80, {pesada:70,lanza:30}, [51,21,26,2], {establo:1,cuartel:1}, {techs:["linajes","up_pica","forja1","acab1","up_pesada"]}),
  mounted: profile("Mounted archers", "🏇", 80, {jinete:75,ligera:25}, [29,35,34,2], {galeria:1,establo:1}, {techs:["flecha1","flecha2","linajes","anillo","balistica","up_ligera","flecha3"]}),
  camel: profile("Camel counter", "🐪", 80, {camello:75,lanza:25}, [50,22,26,2], {establo:1,cuartel:1}, {techs:["linajes","forja1","acab1","up_pica","acab2","up_alab"]}),
  unique: profile("Unique units + siege", "🏰", 85, {unica:75,ariete:15,trebuchet:10}, [30,24,26,20], {castillo:1,taller:1}, {techs:["unica","up_unica","conscripcion"]}),
  treb: profile("Siege push", "💣", 90, {trebuchet:40,ariete:25,lanza:35}, [28,38,29,5], {castillo:1,taller:1,cuartel:1}, {techs:["up_pica","up_alab","forja1","conscripcion"]}),
  tower_control: profile("Forward tower control", "🗼", 85, {arco:55,lanza:45}, [30,29,11,30], {torre:5,galeria:1,cuartel:1}, {pressure:"torre",focus:"defensa",techs:["flecha1","torres2","flecha2","mamposteria","flecha3"]}),
  castle_drop: profile("Forward castle push", "🏰", 85, {unica:55,lanza:25,mangonel:20}, [28,27,15,30], {castillo:2,cuartel:1,taller:1}, {pressure:"castillo",techs:["unica","up_unica","conscripcion","mamposteria"]}),
};
export const STRATEGY_STAGES = [
  { key:"opening", name:"Opening", age:"Village · Feudal", choices:["balanced","tower","maa","archers","scouts","castle","boom","defensive"] },
  { key:"follow", name:"Follow-up", age:"Kingdom", choices:["balanced","monks","archers","infantry","cavalry","scouts","siege","boom","defensive"] },
  { key:"final", name:"Final composition", age:"Imperial", choices:["balanced","monks","archers","infantry","cavalry","scouts","siege","boom","defensive"] },
];
const EXTRA_CHOICES = {
  opening:["pikes","archer_pike","trash","tower_control"],
  follow:["pikes","archer_pike","trash","knights_pike","mounted","camel","unique","tower_control","castle_drop"],
  final:["pikes","archer_pike","trash","knights_pike","mounted","camel","unique","treb","tower_control","castle_drop"],
};
export const strategyChoices = (stage, revision=6) => [...stage.choices,...(revision>=7?EXTRA_CHOICES[stage.key]:[])];
export function strategyMix(choice, revision=6) {
  if (revision>=7 && Array.isArray(choice.lines)) return apportion(Object.fromEntries(choice.lines.map(key=>[key,1])),100);
  return {...(choice.key==="castle"&&revision>=6?MIX_PRESETS.mixto:STRATEGIES[choice.key].mix)};
}
export const strategyStage = age => age >= 3 ? "final" : age >= 2 ? "follow" : "opening";
export function newStrategy() {
  return Object.fromEntries(STRATEGY_STAGES.map(({key}) => [key, { key:"balanced", share:50 }]));
}
export function activeStrategy(P) {
  return P.dec.strategy?.[strategyStage(P.age)];
}
export function strategyProfile(P) {
  return STRATEGIES[activeStrategy(P)?.key];
}

// Cumulative targets in build order, with strategy-specific production
// buildings early. Every row can be edited without changing the composition.
export function buildOrderFor(choice,stage,revision=6) {
  if(choice.buildOrder)return choice.buildOrder.map(row=>({...row}));
  const spec=STRATEGIES[choice.key],targets=new Map();
  const add=(key,n)=>{if(!targets.has(key))targets.set(key,n);};
  if(stage==="opening"){add("casa",2);add("molino",1);add("aserradero",1);}
  const wantedBuildings = new Set(Object.keys(strategyMix(choice,revision)).map(line=>UNITS.find(u=>(u.line||u.key)===line)?.bld));
  const wanted = key => revision<7 || !choice.lines || !UNITS.some(unit=>unit.bld===key&&unit.key!=="aldeano") || wantedBuildings.has(key) || spec.pressure===key;
  if(spec.first&&wanted(spec.first))add(spec.first,revision>=7&&UNITS.some(unit=>unit.bld===spec.first)?1:spec.build[spec.first]||1);
  for(const [key,n] of Object.entries(spec.build)) {
    if(!wanted(key))continue;
    const producer = UNITS.some(unit=>unit.key!=="aldeano" && unit.bld===key);
    add(key,revision>=7&&producer&&key!=="centro"&&key!=="castillo"?1:n);
  }
  if(choice.share>0){
    for(const [line,pct] of Object.entries(revision>=7?strategyMix(choice,revision):spec.mix)){
      if(!pct)continue;
      const unit=UNITS.find(u=>(u.line||u.key)===line);
      if(unit)add(unit.bld,1);
    }
    add("herreria",1);
  }
  if(stage==="opening")add("campamento",1);
  if(stage!=="opening"&&choice.share>0)add("universidad",1);
  return [...targets].map(([key,n])=>({key,n}));
}
export function editBuildOrder(g,p,cmd){
  if(g.revision<6||!STRATEGY_STAGES.some(stage=>stage.key===cmd.stage))return false;
  const P=g.P[p];P.dec.strategy??=newStrategy();
  const choice=P.dec.strategy[cmd.stage];
  if(cmd.reset){delete choice.buildOrder;}
  else if(cmd.op){
    const rows=buildOrderFor(choice,cmd.stage,g.revision),index=rows.findIndex(row=>row.key===cmd.key);
    if(!Object.hasOwn(BT,cmd.key)||!g.availableBuilding(BT[cmd.key]))return false;
    if(cmd.op==="add"&&index<0)rows.push({key:cmd.key,n:1});
    else if(cmd.op==="up"&&index>0)[rows[index-1],rows[index]]=[rows[index],rows[index-1]];
    else if(cmd.op==="down"&&index>=0&&index<rows.length-1)[rows[index+1],rows[index]]=[rows[index],rows[index+1]];
    else if(cmd.op==="plus"&&index>=0)rows[index].n=Math.min(40,rows[index].n+1);
    else if(cmd.op==="minus"&&index>=0){if(rows[index].n===1)rows.splice(index,1);else rows[index].n--;}
    else return false;
    choice.buildOrder=rows;
  } else {
    if(!Array.isArray(cmd.order)||cmd.order.length>BUILDINGS.length)return false;
    const seen=new Set(),rows=[];
    for(const row of cmd.order){
      if(!row||!Object.hasOwn(BT,row.key)||!g.availableBuilding(BT[row.key])||seen.has(row.key)||!Number.isInteger(row.n)||row.n<1||row.n>40)return false;
      seen.add(row.key);rows.push({key:row.key,n:row.n});
    }
    choice.buildOrder=rows;
  }
  P.ai.planBuildRetry={};return true;
}
export function activeBuildOrder(P,revision=6){
  const stage=strategyStage(P.age),choice=activeStrategy(P);
  return choice?buildOrderFor(choice,stage,revision):[];
}

export function applyStrategy(g, p) {
  const P = g.P[p], d = P.dec, stage = strategyStage(P.age), choice = activeStrategy(P);
  if (!choice) return;
  const spec=STRATEGIES[choice.key],share=choice.key==="boom"||g.revision<6&&spec.economyOnly?0:choice.share;
  d.plan ??= {};
  d.plan.mix ??= {};
  d.plan.mix.land = share||g.revision>=6 ? strategyMix(choice,g.revision) : {};
  d.plan.strategyLandOff = share === 0;
  d.plan.priority = share >= 70 ? "army" : "eco";
  d.plan.research = true;
  d.posture = share ? spec.posture || "atacar" : "crecer";
  d.focus = share ? spec.focus || "ataque" : "eco";
  d.eco = Object.fromEntries(["f","w","g","s"].map((key,i) => [key,spec.eco[i]]));
  d.vill = g.revision>=6 ? Math.floor(g.settings.popLimit * (choice.key==="boom"?.75:.54)) :
    share === 100 ? Math.min(42, Math.floor(g.settings.popLimit*.45)) : share ? Math.floor(g.settings.popLimit * (.65 - share / 250)) : Math.floor(g.settings.popLimit * .75);
  if(g.revision>=6&&d.plan.autoVillagers==null)d.plan.autoVillagers=true;
  applySpending(g,p,share);
  P.ai.strategyStage = stage;
  if(g.revision>=7){P.ai.forecastAt=-Infinity;delete P.ai.techSaving;}
  P.ai.planBuildRetry = {};
}
function applySpending(g,p,share){
  const d=g.P[p].dec,economy=100-share,villagers=Math.round(economy*.65),army=Math.round(share*.78);
  d.plan??={};
  d.plan.strategyLandOff=share===0;
  d.plan.priority=share>=70?"army":"eco";
  setBudget(g,p,{vill:villagers,eco:economy-villagers,army,mil:share-army});
}
export function initStrategy(g, p) {
  const P = g.P[p];
  if (g.revision < 5 || P.kind !== "human" || P.dec.strategy) return;
  P.dec.strategy = newStrategy();
  applyStrategy(g,p);
}
export function strategyCommand(g, p, cmd) {
  if (g.revision < 5) return false;
  const stage = STRATEGY_STAGES.find(s => s.key === cmd.stage);
  if (!stage) return false;
  const P = g.P[p];
  P.dec.strategy ??= newStrategy();
  const choice = P.dec.strategy[stage.key];
  if (cmd.t === "strategy") {
    if (!strategyChoices(stage,g.revision).includes(cmd.key)) return false;
    const previous=choice.key;
    choice.key=cmd.key;
    if(g.revision<6||!choice.shareCustom||previous==="boom"||cmd.key==="boom")choice.share=STRATEGIES[cmd.key].share;
    if(g.revision>=6&&previous!==cmd.key){delete choice.buildOrder;if(g.revision>=7)delete choice.lines;if(cmd.key==="boom")delete choice.shareCustom;}
  } else if (cmd.t === "strategy_line") {
    if (g.revision<7 || choice.key==="boom") return false;
    if (cmd.reset) delete choice.lines;
    else if(cmd.clear)choice.lines=[];
    else {
      if(!productionLines(g,p,"land").some(line=>line.key===cmd.line))return false;
      const current=stage.key===strategyStage(P.age)?P.dec.plan?.mix?.land:null;
      const initial=current||strategyMix(choice,g.revision);
      const selected = new Set(Object.keys(initial).filter(key=>initial[key]>0));
      if(cmd.v)selected.add(cmd.line);else selected.delete(cmd.line);
      choice.lines=[...selected];
    }
    if(stage.key===strategyStage(P.age)){
      P.dec.plan??={};P.dec.plan.mix??={};
      P.dec.plan.mix.land=strategyMix(choice,g.revision);P.ai.forecastAt=-Infinity;delete P.ai.techSaving;
    }
    return true;
  } else {
    if(!Number.isFinite(Number(cmd.n))||choice.key==="boom"||g.revision<6&&STRATEGIES[choice.key].economyOnly)return false;
    if(g.revision>=6)choice.shareCustom=true;
    choice.share = Math.max(0, Math.min(100, Math.round(Number(cmd.n))));
  }
  if(stage.key===strategyStage(P.age)){
    if(g.revision>=6&&cmd.t==="strategy_share"){
      applySpending(g,p,choice.share);P.ai.planBuildRetry={};if(g.revision>=7)P.ai.forecastAt=-Infinity;
    }else applyStrategy(g,p);
  }
  return true;
}
export function strategyThink(g, p) {
  const P = g.P[p];
  if (P.dec.strategy && P.ai.strategyStage !== strategyStage(P.age)) applyStrategy(g,p);
}
export function strategyBuildings(P,revision=5) {
  const choice = activeStrategy(P), spec = strategyProfile(P);
  if (!spec || P.dec.city === "manual") return {};
  const targets = {};
  const rows=revision>=6?activeBuildOrder(P,revision).map(row=>[row.key,row.n]):Object.entries(spec.build);
  for (const [key, count] of rows) {
    if (key === "centro") {
      if (choice.share < 100 && P.age >= 1) targets[key] = P.age === 1 ? Math.min(2,count) : count;
    } else if(choice.share>0||["casa","molino","aserradero","campamento","granja","mercado"].includes(key))targets[key]=count;
  }
  return targets;
}
