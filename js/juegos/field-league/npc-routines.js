import {residentObjects} from './entity-fragments.js';
import {tideLevel} from './hydrology.js';

const STEPS=[[0,1],[1,0],[0,-1],[-1,0]];
const SHELTERS=new Set(['clinic','shop','lab','tower','camp','environment-building']);
const JOB_SITES={
 0:['windmill','watermill','shop','camp'],1:['lab','site-gate','camp'],2:['ore','stone','site-gate'],
 3:['shore','watermill','shop'],4:['conveyor','copper-pipe','beacon'],5:['camp','clinic','beacon'],
 6:['lab','site-gate','environment-building'],7:['shore','watermill','lab'],8:['camp','clinic','tower']
};
const metric=(cell,object)=>Math.hypot(cell.x-object.x,cell.y-object.y);
const pointKey=(x,y)=>x+':'+y;
const at=(cell,map)=>cell.y*map.width+cell.x;
function pathTo(target){
 const path=[];
 for(let p=target;p;p=p.parent)path.unshift([p.x,p.y]);
 return path;
}

export function planNpcRoutine(map,object,occupied,passable){
 const start={x:object.x,y:object.y,parent:null,steps:0};
 const queue=[start],seen=new Set([pointKey(start.x,start.y)]);
 const jobs=JOB_SITES[map.region]||[];
 const targets=map.objects.filter(o=>jobs.includes(o.base||o.material||o.kind));
 const shelters=map.objects.filter(o=>SHELTERS.has(o.kind));
 let work=start,home=start,workScore=-Infinity,homeScore=-Infinity,workName='Survey post',homeName='Field shelter',homeRoom=null;
 for(const cell of queue){
  const index=at(cell,map);
  if(cell.steps<=5){
   const location=targets.reduce((best,o)=>!best||metric(cell,o)<metric(cell,best)?o:best,null);
   const coast=jobs.includes('shore')&&map.hydrology?.bank[index];
   const score=(coast?11:location?Math.max(0,10-metric(cell,location)*1.5):0)-cell.steps*.35;
   if(score>workScore){
    workScore=score;work=cell;
    workName=coast?'Shore patrol':location?.name||'Survey post';
   }
  }
  if(cell.steps>=2){
   const shelter=shelters.reduce((best,o)=>!best||metric(cell,o)<metric(cell,best)?o:best,null);
   const access=(map.roadCells?.[index]?2:0)+(map.townCells?.[index]?1:0);
   const score=access+(shelter?Math.max(0,18-metric(cell,shelter)*2.1):0)-cell.steps*.24;
   if(score>homeScore){
    homeScore=score;home=cell;homeName=shelter?.name||'Field shelter';
    homeRoom=shelter&&metric(cell,shelter)<3.2&&shelter.kind!=='camp'?(shelter.room||shelter.kind):null;
   }
  }
  if(cell.steps>=13)continue;
  for(const [dx,dy] of STEPS){
   const x=cell.x+dx,y=cell.y+dy,key=pointKey(x,y);
   if(seen.has(key)||occupied.has(key)||!passable(map,x,y))continue;
   seen.add(key);queue.push({x,y,parent:cell,steps:cell.steps+1});
  }
 }
 const toWork=pathTo(work),toHome=pathTo(home);
 let common=0;
 while(common+1<toWork.length&&common+1<toHome.length&&
  toWork[common+1][0]===toHome[common+1][0]&&toWork[common+1][1]===toHome[common+1][1])common++;
 const route=[...toWork.slice(common).reverse(),...toHome.slice(common+1)];
 return {route,workName,homeName,homeRoom};
}
export function planIndoorRoutine(map,npc,occupied,passable){
 const start={x:Math.floor(npc.x),y:Math.floor(npc.y),parent:null,steps:0};
 const queue=[start],seen=new Set([pointKey(start.x,start.y)]);
 let target=start,best=-Infinity,task='Checking supplies';
 for(const cell of queue){
  if(cell.steps>=2){
   const fixture=map.features.find(f=>Math.abs(f.x-cell.x-.5)+Math.abs(f.y-cell.y-.5)<1.15);
   const score=(fixture?8:0)+cell.steps*.2;
   if(score>best){
    best=score;target=cell;
    task=fixture?.kind==='desk'||fixture?.kind==='shelf'?'Reviewing records':
     fixture?.kind==='console'?'Checking instruments':fixture?.kind==='counter'?'Sorting supplies':'Checking supplies';
   }
  }
  if(cell.steps>=8)continue;
  for(const [dx,dy] of STEPS){
   const x=cell.x+dx,y=cell.y+dy,key=pointKey(x,y);
   if(seen.has(key)||occupied.has(key)||y>=map.height-3&&Math.abs(x-9)<=2||!passable(map,x+.5,y+.5))continue;
   seen.add(key);queue.push({x,y,parent:cell,steps:cell.steps+1});
  }
 }
 return {route:pathTo(target).map(([x,y])=>[x+.5,y+.5]),task};
}
function targetAt(map,npc,playtime){
 if(map.interior){
  const working=(playtime+npc.index*7)%64>=26;
  return {shelter:working,activity:working?npc.task:npc.visitor?'Resting indoors':'On standby'};
 }
 const hour=(9+playtime/30)%24;
 const severe=['snow','sandstorm'].includes(map.weather)||map.ecology?.event?.id==='storm';
 if(severe)return {shelter:true,activity:'Sheltering from the weather',running:map.ecology?.event?.id==='storm'};
 if(map.weather==='rain'&&hour>=12&&hour<15)return {shelter:true,activity:'Waiting out the rain'};
 if(map.region===3&&npc.workName==='Shore patrol'&&tideLevel(playtime)>.68)
  return {shelter:true,activity:'Waiting for the tide to fall'};
 const work=hour>=7+(npc.index%5)*.12&&hour<16+(npc.index%5)*.12;
 return {shelter:!work,activity:work?'On duty':'Off duty'};
}
function positionAt(route,progress){
 const index=Math.floor(progress),fraction=progress-index;
 const a=route[index],b=route[Math.min(route.length-1,index+1)];
 return {x:a[0]+(b[0]-a[0])*fraction,y:a[1]+(b[1]-a[1])*fraction};
}
export function advanceNpcRoutines(map,playtime,player,passable){
 let changed=false;
 const elapsed=Math.max(0,playtime-(map.npcUpdatedAt??playtime));
 map.npcUpdatedAt=playtime;
 for(const npc of map.routineNpcs||[]){
  const target=targetAt(map,npc,playtime),goal=target.shelter?npc.route.length-1:0;
  if(npc.routeProgress==null){
   const position=positionAt(npc.route,goal);
   npc.routeProgress=goal;Object.assign(npc,position);
   npc.activity=target.activity;npc.indoors=Boolean(npc.homeRoom&&target.shelter);
   continue;
  }
  const start=npc.routeProgress,sign=Math.sign(goal-start);
  npc.running=Boolean(target.running&&sign);
  let progress=start,remaining=Math.min(elapsed,1.5)*(npc.running?2.15:1.45);
  while(sign&&remaining>.001&&Math.abs(goal-progress)>.001){
   const step=Math.min(.24,remaining,Math.abs(goal-progress));
   const next=progress+sign*step,position=positionAt(npc.route,next);
   if(passable&&!passable(map,position.x,position.y)||player&&metric(player,position)<.85||
      residentObjects(map).some(o=>o!==npc&&o.kind==='npc'&&!o.indoors&&metric(o,position)<.72))break;
   progress=next;remaining-=step;
  }
  const position=positionAt(npc.route,progress);
  npc.moving=Math.abs(progress-start)>.001;
  const walking=Math.abs(goal-progress)>.01;
  npc.activity=walking?(map.interior?'Moving indoors':target.shelter?'Walking to shelter':'Walking to work'):target.activity;
  const indoors=Boolean(npc.homeRoom&&target.shelter&&!walking);
  if(indoors!==npc.indoors){npc.indoors=indoors;changed=true;}
  if(!npc.moving)continue;
  npc.angle=Math.atan2(position.y-npc.y,position.x-npc.x);
  Object.assign(npc,position);npc.routeProgress=progress;changed=true;
 }
 return changed;
}

export function preserveNpcRoutines(previous,next){
 if(!previous||previous.seed!==next.seed||previous.region!==next.region||previous.name!==next.name)return;
 const old=new Map((previous.routineNpcs||[]).map(npc=>[npc.id,npc]));
 for(const npc of next.routineNpcs||[]){
  const saved=old.get(npc.id);
  if(!saved||JSON.stringify(saved.route)!==JSON.stringify(npc.route))continue;
  for(const key of ['routeProgress','x','y','angle','moving','running','activity','indoors'])npc[key]=saved[key];
 }
}
