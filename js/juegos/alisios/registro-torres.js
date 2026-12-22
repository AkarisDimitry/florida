// Registro atribuible a cada pieza instalada. Los IDs siguen al arma al fusionar
// o cambiar el cabezal principal; una torre nueva en el mismo sitio empieza de cero.
export const towerMetrics=[
  {key:"damage",name:"Daño",color:"#ffb16a",unit:""},
  {key:"kills",name:"Grupos abatidos",color:"#ff7778",unit:""},
  {key:"units",name:"Unidades caídas",color:"#ff94b1",unit:""},
  {key:"shots",name:"Disparos",color:"#efda89",unit:""},
  {key:"scrap",name:"Chatarra",color:"#e4c779",unit:""},
  {key:"water",name:"Agua producida",color:"#7ecfff",unit:""},
  {key:"food",name:"Alimento producido",color:"#aee780",unit:""},
  {key:"pure",name:"Pureza recuperada",color:"#6deaac",unit:"%"},
  {key:"shield",name:"Daño al escudo",color:"#bdc5ff",unit:""},
  {key:"resisted",name:"Impactos resistidos",color:"#d0a9ad",unit:""},
  {key:"waterUsed",name:"Agua consumida",color:"#4c95d3",unit:""},
  {key:"foodUsed",name:"Alimento consumido",color:"#c2b46c",unit:""},
];
const keys=Object.fromEntries(towerMetrics.map((k,i)=>[k.key,i]));
const zeros=()=>towerMetrics.map(()=>0);
export function registerInstallation(s,type){
  const id=s.nextTower=(s.nextTower||0)+1,totals=zeros();
  (s.installations??={})[id]={id,type,created:s.clock,totals,history:[[s.clock,...totals]]};
  return id;
}
export function credit(s,id,values){
  const entry=s.installations?.[id];
  if(!entry)return;
  for(const [key,amount] of Object.entries(values)){
    const i=keys[key];
    if(i!=null&&Number.isFinite(amount))entry.totals[i]+=amount;
  }
}
export function retireInstallation(s,id){
  const r=s.installations?.[id];
  if(r)r.retired=s.clock;
}
export function recordInstallations(s,force=false){
  if(!s.installations||!force&&s.clock%200!==0)return;
  for(const r of Object.values(s.installations)){
    if(r.retired!=null&&s.clock-r.retired>200){delete s.installations[r.id];continue;}
    const point=[s.clock,...r.totals.map(n=>Math.round(n*100)/100)];
    if(r.history.at(-1)?.[0]===s.clock)r.history.pop();
    r.history.push(point);
    // Conserva inicio, evolución y los últimos diez minutos de una
    // expedición larga, compactando el resto gradualmente.
    if(r.history.length>280)r.history.splice(1,1);
  }
}
function idsOf(b){
  return [b,...(b.heads||[])].map(t=>t.uid).filter(Number.isInteger);
}
export function installationStats(s,b,onlyPrimary=false){
  const ids=onlyPrimary?[b.uid]:idsOf(b);
  const entries=ids.map(id=>s.installations?.[id]).filter(Boolean);
  const totals=zeros();
  for(const r of entries)r.totals.forEach((n,i)=>totals[i]+=n);
  const first=entries.length?Math.min(...entries.map(r=>r.created)):s.clock;
  const ticks=[...new Set([first,s.clock,...entries.flatMap(r=>r.history.map(p=>p[0]))])].sort((a,b)=>a-b);
  const cursors=entries.map(()=>-1);
  const series=ticks.map(t=>{
    const sum=zeros();
    for(const [i,r] of entries.entries()){
      while(cursors[i]+1<r.history.length&&r.history[cursors[i]+1][0]<=t)cursors[i]++;
      const point=t===s.clock?r.totals:r.history[cursors[i]]?.slice(1);
      if(point)point.forEach((n,k)=>sum[k]+=n);
    }
    return [t,...sum];
  });
  return {ids,first,totals,series};
}
