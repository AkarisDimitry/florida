import {MOVES,TYPES,moveProfile} from './rules.js';
import {COMBAT_ART} from './combat-art.js';
import {drawCombatSprite,moveIconStyle,prefetchCombat} from './combat-sprites.js';
import {beginElementalFrame,flushElementalFrame,drawTechniqueCue} from './elemental-vfx.js';
import {rangedVisualFor} from './ranged-visuals.js';
import {drawRangedShot,drawRangedBeam,drawRangedImpact} from './ranged-effects.js';
import {drawEffect} from './effects.js';
import {nominalEnergy,refinedMoveGeometry} from './elemental-rules-v6.js';

const $=id=>document.getElementById(id),canvas=$('preview'),ctx=canvas.getContext('2d');
const entries=[...MOVES.values(),{id:165,name:'Struggle',slug:'struggle',type:1,role:'Specialist',power:32,range:1.3,windup:.27,cooldown:2.8,fatigue:0,recovery:.27,description:'Emergency action after all four equipped techniques run out of PP.'}].map(raw=>{
 const move={...raw,...(moveProfile(raw.id)||{})};
 return {...refinedMoveGeometry(move),recipe:rangedVisualFor(move)};
});
for(const [id,name] of Object.entries(TYPES)){const option=document.createElement('option');option.value=id;option.textContent=name[0].toUpperCase()+name.slice(1);$('element').append(option);}
for(const role of [...new Set(entries.map(m=>m.role))].filter(Boolean).sort()){const option=document.createElement('option');option.value=role;option.textContent=role;$('role').append(option);}
let selected=entries.find(m=>m.slug==='flamethrower')||entries[0],started=performance.now(),paused=false;
function filter(){
 const search=$('search').value.toLowerCase().trim(),element=$('element').value,role=$('role').value,shape=$('shape').value;
 const matches=entries.filter(m=>(!search||m.name.toLowerCase().includes(search))&&(!element||m.type===Number(element))&&(!role||m.role===role)&&(!shape||shape==='ranged'&&m.recipe||shape==='projectile'&&m.recipe?.kind==='projectile'||shape===m.shape));
 $('count').textContent=`${matches.length} ${matches.length===1?'technique':'techniques'}`;
 const nodes=matches.map(m=>{const button=document.createElement('button');button.type='button';button.setAttribute('aria-selected',String(m.id===selected.id));const icon=document.createElement('span');icon.className='icon';icon.style.cssText=moveIconStyle(m.id);button.append(icon,document.createTextNode(m.name));button.onclick=()=>select(m);return button;});
 $('moves').replaceChildren(...nodes);
}
function select(move){
 selected=move;started=performance.now();prefetchCombat([move.id]);const art=COMBAT_ART[move.id],live=Boolean(move.recipe);
 const details={title:move.name,classification:`${TYPES[move.type][0].toUpperCase()+TYPES[move.type].slice(1)} · ${move.role} · ${move.shape}`,focus:move.fatigue??0,cooldown:`${move.cooldown}s`,power:nominalEnergy(move),potency:move.tacticalPotency??move.power,range:`${move.range} m`,windup:`${move.windup}s`,recovery:`${move.recovery||0}s`,frames:live?'Live':art?['prep','active','impact','loop'].reduce((n,p)=>n+art[p].length,0):'—',native:live?'48 px':art?`${art.size} px`:'—',description:move.description||'',visual:move.recipe?(move.recipe.label+(move.impactRadius>0?` · Landing radius ${move.impactRadius.toFixed(2)} m.`:'')):''};
 for(const [id,value] of Object.entries(details))$(id).textContent=value;
 filter();
}
for(const id of ['search','element','role','shape'])$(id).addEventListener('input',filter);
$('toggle').onclick=()=>{paused=!paused;$('toggle').textContent=paused?'Play':'Pause';if(!paused)started=performance.now();};$('sequence').onchange=()=>{started=performance.now();};
function drawLive(move,phase,progress,direction,scale,time){
 const tile=16*scale,ux=Math.cos(direction),uy=Math.sin(direction),length=Math.min(520/(Math.abs(ux)||.01),244/(Math.abs(uy)||.01),Math.max(70,move.range*tile*.88));
 const a={x:canvas.width/2-ux*length*.5,y:canvas.height/2-uy*length*.5},b={x:canvas.width/2+ux*length*.5,y:canvas.height/2+uy*length*.5};
 const radius=Math.max(5,move.radius*tile*.82);beginElementalFrame(ctx,canvas.width,canvas.height);
 if(phase==='prep')drawTechniqueCue(ctx,move,a.x,a.y,Math.max(12,scale*7),progress,time);
 else if(move.id===117||move.id===669){const x=move.id===117?canvas.width/2:a.x,y=move.id===117?canvas.height/2:a.y;drawEffect(ctx,{x:x/tile,y:y/tile,move:move.id,element:move.type,power:nominalEnergy(move),shape:move.shape,angle:direction,radius:move.id===117?move.radius:move.range,t:0},progress*.65,tile);}
 else if(phase==='active'&&move.recipe.kind==='beam')drawRangedBeam(ctx,move,a,{x:a.x+(b.x-a.x)*Math.min(1,.3+progress*3),y:a.y+(b.y-a.y)*Math.min(1,.3+progress*3)},radius,time,Math.min(1,.4+progress*3));
 else if(phase==='active')drawRangedShot(ctx,move,a.x+(b.x-a.x)*progress,a.y+(b.y-a.y)*progress,direction,radius,length*progress,time,{progress});
 else drawRangedImpact(ctx,move,b.x,b.y,Math.min(canvas.height*.36,Math.max(radius*1.9,(move.impactRadius||0)*tile)),progress,direction);
 flushElementalFrame(ctx);
}
function draw(time){requestAnimationFrame(draw);if(paused)return;
 const elapsed=(time-started)/1000,art=COMBAT_ART[selected.id],direction=Number($('direction').value)*Math.PI/8,scale=Number($('scale').value);
 ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.fillStyle='#253938';ctx.fillRect(0,0,canvas.width,canvas.height);
 for(let y=0;y<canvas.height;y+=32)for(let x=0;x<canvas.width;x+=32){ctx.fillStyle=(x/32+y/32)%2?'#293e3c':'#2c413f';ctx.fillRect(x,y,32,32);}
 const phases=selected.recipe?['prep','active','impact']:['prep','active','impact','loop'].filter(p=>art?.[p]?.length),only=$('sequence').value,cycle=only==='all'?phases:[only];
 const durations=cycle.map(p=>selected.recipe?({prep:Math.max(.25,selected.windup),active:selected.recipe.kind==='beam'?1.5:.85,impact:.65,loop:.65}[p]):Math.max(.25,(art?.[p]?.length||1)/12));
 let tick=elapsed%durations.reduce((n,v)=>n+v,0),index=0;while(index<cycle.length-1&&tick>=durations[index])tick-=durations[index++];
 const phase=cycle[index],progress=tick/durations[index];$('phase').textContent={prep:'Preparation',active:'Release',impact:'Impact',loop:'Persistent effect'}[phase];
 if(selected.recipe)drawLive(selected,phase,progress,direction,scale,elapsed);
 else if(art){const offset=phase==='active'?64*progress:phase==='impact'?64:0;drawCombatSprite(ctx,selected.id,phase,progress,352+Math.cos(direction)*offset,192+Math.sin(direction)*offset,art.size*scale,direction);}
}
select(selected);requestAnimationFrame(draw);
