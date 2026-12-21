// Deterministic economic forecast shared by humans and AI. A minute of
// estimated recruitment is constrained by each resource, not their total.
import {BT, UF, UNITS, UT} from "./imperio-datos.js";
import {productionLines, productionCounts, villagerGoal, landGoal} from "./imperio-plan.js";
import {activeStrategy, strategyProfile} from "./imperio-estrategia.js";

const sum = values => values.reduce((total,n)=>total+n,0);
const resourceKeys = ["f","w","g","s"];
const planningSeconds = 100;

export function selectedProduction(g,p,preferred) {
  const P=g.P[p],mix=P.dec.plan?.mix?.land;
  if (P.dec.plan?.strategyLandOff) return [];
  const lines=productionLines(g,p,"land").filter(line=>line.unlocked);
  if (mix) return lines.filter(line=>mix[line.key]>0).map(line=>({...line,weight:mix[line.key]}));
  return preferred.filter(row=>row.type>=0&&UNITS[row.type].age<=P.age&&row.weight>0)
    .map(row=>({key:UNITS[row.type].line||UNITS[row.type].key,type:row.type,bld:UNITS[row.type].bld,weight:row.weight}));
}

function incomes(g,p,s) {
  const P=g.P[p],ai=P.ai,stock=g.res(p),latest=ai.cashflow;
  const rates=g.views().pgat.subarray(p*8,p*8+7);
  const potential=[
    s.foodSub[0]*rates[0]+s.foodSub[1]*rates[1]+s.foodSub[2]*rates[2],
    s.gather[1].length*rates[3],
    s.gather[2].length*rates[4],
    s.gather[3].length*rates[5],
  ].map(n=>n*.72);
  const dt=latest?(g.tick-latest.tick)/10:0;
  const paid=ai.cashPaid||[0,0,0,0],gifts=ai.cashGifts||[0,0,0,0];
  const measured=dt>0?stock.map((n,i)=>Math.max(0,(n-latest.stock[i]+paid[i]-gifts[i])/dt)):potential;
  const smooth=latest?measured.map((n,i)=>latest.measured[i]*.72+n*.28):potential;
  ai.cashflow={stock,tick:g.tick,measured:smooth};
  ai.cashPaid=[0,0,0,0];ai.cashGifts=[0,0,0,0];
  return smooth.map((n,i)=>Math.max(potential[i]*.45,n*.65+potential[i]*.35));
}

export function forecastProduction(g,p,s,lines,reserves) {
  const P=g.P[p],ai=P.ai,d=P.dec,stock=g.res(p);
  const income=incomes(g,p,s);
  const share=activeStrategy(P)?.share??(d.budget?100*(d.budget.army+d.budget.mil)/Math.max(1,sum(Object.values(d.budget))):d.posture==="atacar"?78:d.posture==="defender"?60:48);
  const weight=sum(lines.map(line=>line.weight))||1;
  const cost=[0,0,0,0];
  for(const line of lines) {
    const price=g.unitCost(p,line.type);
    price.forEach((n,i)=>cost[i]+=n*line.weight/weight);
  }
  const counts=productionCounts(g,p);
  const live=counts.live.reduce((total,n,t)=>total+(t!==UT.aldeano&&!(UNITS[t].flags&UF.NAVAL)?n:0),0);
  const queued=counts.queued.reduce((total,n,t)=>total+(t!==UT.aldeano&&!(UNITS[t].flags&UF.NAVAL)?n:0),0);
  const villagersOn=d.plan?.autoVillagers!==false;
  const villGoal=villagersOn?villagerGoal(g,p):counts.live[UT.aldeano]+counts.queued[UT.aldeano];
  const remainingVill=Math.max(0,villGoal-counts.live[UT.aldeano]-counts.queued[UT.aldeano]);
  const tcRate=s.countDone("centro")*P.work[BT.centro]*P.tempWork/UNITS[UT.aldeano].time;
  const villRate=Math.min(tcRate,remainingVill/planningSeconds);
  const villFood=villRate*g.unitCost(p,UT.aldeano)[0];
  const popLimit=g.settings.popLimit+P.popBonus;
  // Room considers the long-term worker target, while current replacements
  // and short-term military investment can still use unoccupied population.
  const target=Math.min(landGoal(g,p,s.vills.length),Math.max(0,popLimit-(villagersOn?Math.min(villGoal,counts.live[UT.aldeano]+Math.ceil(villRate*planningSeconds)):counts.live[UT.aldeano])-s.fleet.length));
  const missing=Math.max(0,target-live-queued);
  const spare=stock.map((n,i)=>Math.max(0,n-Math.max(reserves[i],d.plan?.reserves?.[i]||0)-(i===0?remainingVill?100:30:i===1?180:40)));
  const demand=cost.map((n,i)=>n*(Math.max(1,s.vills.length/9))+(i===0?villFood*60:0)+(i===1?80:0));
  const pressure=strategyProfile(P)?.pressure||(activeStrategy(P)?.key==="tower"?"torre":null);
  if (pressure && share>0) {
    const price=g.bldCost(p,BT[pressure]);
    price.forEach((n,i)=>demand[i]+=n*.8);
  }
  if (lines.some(l=>l.bld==="castillo")&&P.age>=2&&!s.count("castillo"))demand[3]+=g.bldCost(p,BT.castillo)[3]*.7;
  reserves.forEach((n,i)=>demand[i]+=n*.65);
  if (ai.techSaving) g.techCost(p,ai.techSaving).forEach((n,i)=>demand[i]+=n*.55);
  // Work crews follow the actual mix, while retaining wood for infrastructure
  // and food for villagers. A large stock reduces the need for that resource.
  const base=resourceKeys.map(key=>d.eco[key]||0);
  const weights=demand.map((n,i)=>{
    const stockCover=spare[i]/Math.max(100,n);
    const bias=base[i]*.35+n/Math.max(1,sum(demand))*65;
    return Math.max(i===0&&remainingVill?12:i===1&&s.vills.length<25?10:1,bias/(1+Math.min(6,stockCover)*.5));
  });
  const totalWeight=sum(weights)||1;
  const allocation=weights.map(n=>100*n/totalWeight);
  const available=income.map((n,i)=>Math.max(0,n-(i===0?villFood:0))*share/100+spare[i]*share/100/planningSeconds);
  let unitsPerSecond=lines.length&&share>0?Math.min(...cost.map((n,i)=>n>0?available[i]/n:Infinity)):0;
  if (!Number.isFinite(unitsPerSecond)) unitsPerSecond=0;
  // Leave production open to replace losses, but don't add factories simply
  // because stock is high when the selected army target is already full.
  unitsPerSecond=Math.min(unitsPerSecond,missing/45);
  const targets={},byBuilding={};
  if(missing>0&&share>0)for(const line of lines) {
    const rate=unitsPerSecond*line.weight/weight;
    const time=UNITS[line.type].time/Math.max(.1,P.work[BT[line.bld]]*P.tempWork);
    byBuilding[line.bld]=(byBuilding[line.bld]||0)+rate*time;
  }
  const forgiving=P.kind==="ai"&&P.level==="facil";
  for(const [key,slots] of Object.entries(byBuilding)) {
    const buildCost=g.bldCost(p,BT[key]);
    const canStart=buildCost.every((n,i)=>n<=spare[i]+income[i]*75);
    const cap=forgiving?1:Math.max(1,Math.min(18,Math.ceil(s.vills.length/4)));
    const current=s.count(key);
    const needed=Math.max(1,Math.ceil(slots*.93));
    if(!current&&canStart||current&&needed>current&&canStart&&missing>Math.max(3,current))targets[key]=Math.min(needed,cap);
    else targets[key]=Math.min(current,cap);
  }
  return ai.productionForecast={income:income.map(n=>n*60),unitsPerMinute:unitsPerSecond*60,allocation,targets,demand,share,remaining:missing,at:g.tick};
}
