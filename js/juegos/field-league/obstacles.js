// A small fraction of scenic props are solid, destructible battle cover.
// Decorative vegetation remains cheap to render and never obstructs movement.
export function prepareCover(arena,allSolid=false){
 const cover=[],blocked=arena.blocked??new Uint8Array(arena.width*arena.height);
 for(const f of arena.features){
  if(!['tree','stone'].includes(f.kind)||(!allSolid&&(cover.length>=14||!f.battleCover&&((Math.floor(f.x)*13+Math.floor(f.y)*7)%5))))continue;
  if(!allSolid&&((!f.battleCover&&(f.x<arena.width*.30||f.x>arena.width*.70||Math.abs(f.y-arena.height/2)<2))||arena.objectives.some(o=>Math.hypot(o.x-f.x,o.y-f.y)<2.5)))continue;
  const index=Math.floor(f.y)*arena.width+Math.floor(f.x);
  if(['water','deep','lava','path','wall'].includes(arena.grid[index])||allSolid&&arena.objectives.some(o=>Math.hypot(o.x-f.x,o.y-f.y)<1.2)){
   if(allSolid)f.destroyed=true;
   continue;
  }
  const material=f.kind==='tree'?'wood':'rock',maxHp=material==='wood'?38:65;
  cover.push({id:cover.length,index,x:f.x,y:f.y,material,maxHp,hp:maxHp,radius:.63,feature:f});
  blocked[index]=1;arena.layout.collision[index]=1;
 }
 arena.blocked=blocked;arena.cover=cover;
}
export function damageCover(arena,cover,move,materialMultiplier){
 if(!cover||cover.hp<=0||move.class===1)return false;
 const multiplier=materialMultiplier??(cover.material==='wood'?(move.type===10?2.5:[7,2,3].includes(move.type)?1.3:.8):[2,5,6,9].includes(move.type)?1.9:[10,13].includes(move.type)?.55:1);
 cover.hp=Math.max(0,cover.hp-Math.max(4,Math.round((move.power||35)*.42*multiplier)));
 if(cover.hp>0)return false;
 arena.blocked[cover.index]=0;arena.layout.collision[cover.index]=0;
 cover.feature.destroyed=true;
 return true;
}
