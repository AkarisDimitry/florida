import {ELEMENT_VFX,elementalGlow,elementalFlare,elementalBurst,reserveElementalParticles,moveVisualProfile} from './elemental-vfx.js';
import {rangedVisualFor,beamVisualFor} from './ranged-visuals.js';
import {drawRangedGlyph,rangedPalette} from './ranged-glyphs.js';
import {fieldInfoV6} from './elemental-rules-v6.js';

const TAU=Math.PI*2,clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const fraction=n=>n-Math.floor(n);
const samples=new Float32Array(2048);let seed=0x93f2aa27;for(let i=0;i<samples.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;samples[i]=seed/4294967296;}
const noise=(i,salt=0)=>samples[(Math.imul(i,73)+Math.imul(salt|0,179))&2047];
function stroke(ctx,points,color,width,alpha=1,close=false){
 if(width<=0||alpha<=0)return;ctx.globalAlpha=clamp(alpha,0,1);ctx.strokeStyle=color;ctx.lineWidth=Math.max(.75,width);ctx.lineCap='square';ctx.lineJoin='bevel';ctx.beginPath();
 for(let i=0;i<points.length;i++){const p=points[i];i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);}if(close)ctx.closePath();ctx.stroke();
}
function fill(ctx,points,color,alpha=1){
 ctx.globalAlpha=clamp(alpha,0,1);ctx.fillStyle=color;ctx.beginPath();for(let i=0;i<points.length;i++){const p=points[i];i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);}ctx.closePath();ctx.fill();
}
function rect(ctx,x,y,w,h,color,alpha=1){ctx.globalAlpha=clamp(alpha,0,1);ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)));}
function line(ctx,x,y,dx,dy,color,width,alpha){stroke(ctx,[[x,y],[x+dx,y+dy]],color,width,alpha);}
function ring(ctx,x,y,rx,ry,color,width,alpha,rotation=0){ctx.globalAlpha=clamp(alpha,0,1);ctx.strokeStyle=color;ctx.lineWidth=Math.max(.75,width);ctx.beginPath();ctx.ellipse(x,y,Math.max(.5,rx),Math.max(.5,ry),rotation,0,TAU);ctx.stroke();}
const trailGlyph={coin:'coin',blade:'crescent',wind:'gust',needle:'needle',pressure:'shock-ring',drip:'water-drop',ember:'ember',bubble:'bubble',tether:'drain-orb',leaf:'leaf',arc:'bolt',debris:'pellet',ripple:'mind-ring',wisp:'mirage',mist:'cloud',starlight:'star',tri:'tri-orb',sonic:'sound-wave',frost:'ice-shard',rune:'rune',reflection:'mirror-shard',foam:'water-ring',weather:'weather-orb',pollen:'pollen-puff',aura:'aura-orb',dark:'shadow-orb',seed:'seed',dragon:'dragon-scale',meteor:'meteor',metal:'metal-orb',shard:'ice-prism'};
export const hasRangedTrail=name=>Boolean(trailGlyph[name]);

function trail(ctx,recipe,p,x,y,angle,radius,length,time,visual,alpha,offsetY=0){
 const kind=recipe.trail,ux=Math.cos(angle),uy=Math.sin(angle),r=radius;
 const count=reserveElementalParticles(ctx,Math.round((5+visual.particles*.54)*Math.min(1.4,recipe.trailScale)));
 if(!count||length<1)return;
 const wide=['mist','pollen','wind','foam','bubble','debris','starlight'].includes(kind),filament=['tether','needle','pressure','blade','dragon','aura','metal'].includes(kind),electric=kind==='arc';
 const speed=recipe.flow*(1.4+visual.radius*.35);
 ctx.save();
 if(filament||electric){
  const pts=[],n=electric?7:5;
  for(let i=0;i<=n;i++){
   const q=i/n,shear=(electric?(i%2?1:-1):Math.sin(q*8-time*8))*r*.46*q;
   pts.push([x-ux*length*q-uy*shear,y-uy*length*q+ux*shear+offsetY*q]);
  }
  stroke(ctx,pts,p.mid,r*.26,alpha*.62);stroke(ctx,pts,p.light,r*.10,alpha*.84);
 }
 for(let i=0;i<count;i++){
  const q=fraction(time*speed+i/count),h=noise(i,visual.seed),scatter=(h*2-1)*r*(.3+q*(wide?1.8:.85)),distance=length*q;
  const wobble=kind==='tether'||kind==='ripple'?Math.sin(q*9-time*5)*r*.7:0,px=x-ux*distance-uy*(scatter+wobble),py=y-uy*distance+ux*(scatter+wobble)+offsetY*q;
  const size=Math.max(1,r*(.12+noise(i+7,visual.seed)*.38)*(1-.64*q)),fade=alpha*(1-q)*(kind==='mist'?.39:.88);
  if(electric){stroke(ctx,[[px-ux*size*2,py-uy*size*2],[px-uy*size*1.6,py+ux*size*1.6],[px+ux*size*2,py+uy*size*2]],i%2?p.light:p.core,size*.5,fade);}
  else if(i%3===0||['bubble','blade','leaf','coin','frost','seed','meteor','shard'].includes(kind))drawRangedGlyph(ctx,trailGlyph[kind],p,px,py,size*(kind==='mist'?6:3.9),size*3.2,angle+(i%4-1.5)*.22+time*(kind==='coin'?4:0),fade);
  else{const l=kind==='wind'||filament?size*3:size;line(ctx,px,py,ux*l,uy*l,i%3?p.light:p.core,size*.7,fade);}
 }
 ctx.restore();
}

// The display uses actual collision radius, with the remaining attack energy
// influencing the luminous shell and density. All heads are material sprites.
export function drawRangedShot(ctx,move,x,y,angle,radius,length,time,options={}){
 const recipe=rangedVisualFor(move);if(recipe?.kind!=='projectile')return false;
 const visual=moveVisualProfile(move),p=rangedPalette(move,recipe),residual=Math.sqrt(clamp(options.residual??1,.04,1.25)),power=visual.radius;
 const r=Math.max(2,radius*residual),strength=visual.intensity*residual,alpha=options.alpha??1,progress=clamp(options.progress??.5,0,1);
 const motion=recipe.motion,arc=motion==='arc'&&!options.projectedArc?Math.sin(progress*Math.PI)*r*.85:0;
 const headSize=r*2.4,tailLength=Math.min(Math.max(0,length),r*(4.6+power*1.6)*recipe.trailScale);
 ctx.save();ctx.imageSmoothingEnabled=false;
 if(arc>0){ctx.globalAlpha=.22;ctx.fillStyle='#1c322e';ctx.beginPath();ctx.ellipse(x,y,r*.6,r*.22,0,0,TAU);ctx.fill();}
 y-=arc;
 elementalGlow(ctx,move.type,x,y,r*(2.5+power*.65),strength*.70*alpha);
 trail(ctx,recipe,p,x,y,angle,r,tailLength,time,visual,strength*alpha,arc*.6);
 const count=options.single?1:recipe.count,pace=time*recipe.flow,aspect=Math.sqrt(recipe.aspect),spread=r*recipe.spread*2;
 for(let i=count-1;i>=0;i--){
  const center=(i-(count-1)/2)/Math.max(1,count-1),beat=pace*TAU+i*1.2,back=count>1?Math.abs(center)*r*.5+(i%2)*r*.18:0;
  let ox=-Math.cos(angle)*back-Math.sin(angle)*center*spread,oy=-Math.sin(angle)*back+Math.cos(angle)*center*spread;
  if(motion==='orbit'){ox+=Math.cos(beat)*r*.27;oy+=Math.sin(beat)*r*.27;}
  if(motion==='wobble'){ox-=Math.sin(angle)*Math.sin(beat)*r*.18;oy+=Math.cos(angle)*Math.sin(beat)*r*.18;}
  const turn=motion==='spin'?pace*recipe.spin:motion==='flutter'?Math.sin(beat)*.45:motion==='orbit'?Math.sin(beat)*.18:0;
  const pulse=motion==='pulse'?1+Math.sin(beat)*.10:1,flip=motion==='flip'?.35+.65*Math.abs(Math.cos(pace*(recipe.spin||4))):1;
  const multi=count===1?1:Math.max(.42,.85-Math.log2(count)*.14);
  const w=headSize*aspect*multi*pulse*flip,h=headSize/aspect*multi*pulse;
  drawRangedGlyph(ctx,recipe.head,p,x+ox,y+oy,w,h,angle+turn,alpha);
  if(motion==='flip'&&flip>.8)rect(ctx,x+ox-1,y+oy-h*.22,Math.max(1,w*.23),Math.max(1,h*.07),p.core,.8*alpha);
 }
 if(options.infusion){
  const type=typeof options.infusion==='number'?options.infusion:options.infusion.type;
  const element=ELEMENT_VFX[type];if(element){const infused=rangedPalette({type},{}),glyph=type===13?'bolt':type===4?'venom-orb':type===15?'ice-shard':'ember';
   for(let i=0;i<3;i++){const a=pace*4+i*TAU/3;drawRangedGlyph(ctx,glyph,infused,x+Math.cos(a)*r*.8,y+Math.sin(a)*r*.8,r*.9,r*.9,a,.9*alpha);}
   elementalGlow(ctx,type,x,y,r*2.2,strength*.5);
  }
 }
 ctx.restore();return true;
}

// All beam coordinates below are local to the actual collision segment. The
// pixel size follows the projected radius so the effect remains crisp at zoom.
function ribbon(ctx,length,width,color,alpha,time,recipe,band=0,amplitude=1){
 if(width<=0)return;
 const n=clamp(Math.ceil(length/Math.max(3,width*.40)),12,80),points=[],right=[],pixel=Math.max(1,width*.05),snap=v=>Math.round(v/pixel)*pixel;
 for(let i=0;i<=n;i++){
  const q=i/n,opening=Math.min(1,.18+q*7),closing=Math.min(1,.24+(1-q)*8);
  const swell=(.88+.12*Math.sin(q*25-time*21+band)+recipe.turbulence*.22*Math.sin(q*83-time*39+band))*opening*closing;
  const sway=Math.sin(q*16-time*13+band)*width*recipe.turbulence*.5*amplitude*Math.sin(q*Math.PI);
  points.push([snap(q*length),snap(sway-width*swell)]);right.push([snap(q*length),snap(sway+width*swell)]);
 }
 fill(ctx,points.concat(right.reverse()),color,alpha);
}
function travellingPackets(ctx,length,width,time,recipe,p,options={}){
 const spacing=Math.max(9,width*(options.step??1.65)/recipe.spacing),count=clamp(Math.ceil(length/spacing),3,24),phase=fraction(time*recipe.flow*2.7);
 for(let i=count-1;i>=0;i--){
  const q=(i+phase)/count,opening=Math.min(1,.36+q*5),end=Math.min(1,.45+(1-q)*5),r=width*opening*end;
  const y=Math.sin(i*2.34+time*13)*r*recipe.turbulence*(options.offset??.7),w=r*(options.aspect??2.6),h=r*(options.height??1.95);
  drawRangedGlyph(ctx,options.glyph||recipe.packet,p,q*length,y,w,h,(options.turn??.07)*Math.sin(i*2+time*4),options.alpha??1);
 }
}
function electricBeam(ctx,length,width,time,recipe,p,alpha){
 const lattice=recipe.pattern==='lightning-lattice',step=recipe.pattern==='lightning-step',n=clamp(Math.ceil(length/Math.max(6,width*(step?1.7:1.05))),6,56),phase=Math.floor(time*recipe.flow*21);
 const points=[];
 for(let i=0;i<=n;i++){
  const q=i/n,s=(i%2?1:-1)*(noise(i,phase)*.36+.30),y=i===0||i===n?0:width*s*recipe.turbulence*Math.min(1,q*6,(1-q)*6);
  points.push([Math.round(length*q),Math.round(y)]);
 }
 stroke(ctx,points,p.shadow,width*.82,alpha*.82);stroke(ctx,points,p.mid,width*.62,alpha);stroke(ctx,points,p.light,width*.30,alpha);stroke(ctx,points,p.core,width*.12,alpha);
 const count=clamp(Math.floor(length/Math.max(9,width*1.45)),4,lattice?20:28);
 for(let i=0;i<count;i++){
  const q=fraction((i+.5)/count+time*recipe.flow*.65),x=q*length,sign=i%2?1:-1,reach=width*(step?.75:1.0)*(.5+noise(i,phase)*.5),offset=width*(lattice?.6:.34)*sign;
  const triangle=[[x-width*.6,offset],[x,sign*reach],[x+width*.7,offset]];
  stroke(ctx,triangle,p.mid,width*.13,alpha*.9,lattice);stroke(ctx,triangle,p.light,width*.065,alpha,lattice);
  if(!step&&i%2===0){const fork=[[x,sign*reach],[x+width*.3,sign*reach*.56],[x+width*.72,sign*(reach+width*.18)]];stroke(ctx,fork,p.light,width*.055,alpha*.8);stroke(ctx,fork,p.core,width*.025,alpha*.8);}
  if(lattice&&i%3===0)stroke(ctx,[[x-width*.55,0],[x,sign*reach*.63],[x+width*.55,0]],p.core,width*.07,alpha,true);
 }
}
function currentBeam(ctx,length,width,time,recipe,p,alpha){
 const stream=recipe.pattern==='water-stream',cold=recipe.pattern==='cold-stream';
 ribbon(ctx,length,width*1.03,p.shadow,alpha*.40,time,recipe);
 ribbon(ctx,length,width*.75,p.mid,alpha*.68,time,recipe,1);
 ribbon(ctx,length,width*.40,p.light,alpha*.88,time,recipe,2);
 travellingPackets(ctx,length,width,time,recipe,p,{step:stream?2.6:1.03,aspect:stream?2.35:2.1,height:stream?1.0:1.35,offset:1.2,alpha:alpha*.91});
 ribbon(ctx,length,width*.12,p.core,alpha*.86,time,recipe,3);
 for(let band=0;band<(cold?1:recipe.bands);band++){
  const n=clamp(Math.ceil(length/Math.max(5,width*.5)),8,60),points=[];
  for(let i=0;i<=n;i++){const q=i/n,y=Math.sin(q*20-time*24+band*TAU/recipe.bands)*width*(.18+band*.11)*Math.sin(Math.PI*q)**.4;points.push([Math.round(length*q),Math.round(y)]);}
  stroke(ctx,points,band%2?p.accent:p.core,width*.042,alpha*.76);
 }
}
function flameBeam(ctx,length,width,time,recipe,p,alpha){
 const burst=recipe.pattern==='flame-burst',mystic=recipe.pattern==='mystic-flame';
 ribbon(ctx,length,width*1.12,p.shadow,alpha*.36,time,recipe);
 ribbon(ctx,length,width*.76,p.mid,alpha*.70,time,recipe,1);
 ribbon(ctx,length,width*.41,p.light,alpha*.85,time,recipe,2);
 travellingPackets(ctx,length,width,time,recipe,p,{step:burst?.84:1.02,aspect:burst?2.15:1.85,height:burst?1.82:1.42,offset:1.85,alpha:alpha*.96});
 ribbon(ctx,length,width*.12,p.core,alpha*.82,time,recipe,3);
 if(mystic)for(let i=0;i<2;i++){
  const points=[];for(let j=0;j<=30;j++){const q=j/30;points.push([q*length,Math.sin(q*24-time*14+i*Math.PI)*width*.74]);}stroke(ctx,points,p.accent,width*.10,alpha*.8);
 }
}
function crystallineBeam(ctx,length,width,time,recipe,p,alpha){
 const needle=recipe.pattern==='freeze-needle',metal=recipe.pattern==='metal-streak'||recipe.pattern==='steel-lattice',gem=recipe.pattern==='gem-refraction';
 const n=clamp(Math.ceil(length/Math.max(6,width*1.4/recipe.spacing)),5,32),points=[[0,0]];
 for(let i=1;i<n;i++)points.push([Math.round(length*i/n),Math.round((noise(i,13)-.5)*width*(needle?.29:.58))]);points.push([length,0]);
 stroke(ctx,points,p.shadow,width*(needle?1.0:1.72),alpha*.9);stroke(ctx,points,p.mid,width*(needle?.77:1.3),alpha);stroke(ctx,points,p.light,width*.68,alpha);stroke(ctx,points,p.core,width*.16,alpha);
 travellingPackets(ctx,length,width,time,recipe,p,{step:metal?1.32:1.7,aspect:needle?3.1:2.7,height:needle?.9:1.55,turn:gem?.38:metal?.27:.11,alpha:alpha*.95});
 if(recipe.pattern==='steel-lattice'){
  for(let i=0;i<n;i++){const x=(i+fraction(time*recipe.flow*2))/n*length;stroke(ctx,[[x-width*.46,-width*.68],[x+width*.6,width*.68],[x+width*.92,width*.38]],p.core,width*.065,alpha*.82);}
 }
}
function ringBeam(ctx,length,width,time,recipe,p,alpha){
 ribbon(ctx,length,width*.54,p.mid,alpha*.32,time,recipe);
 const n=clamp(Math.ceil(length/Math.max(7,width*1.3/recipe.spacing)),5,24);
 for(let i=n-1;i>=0;i--){
  const q=fraction((i+time*recipe.flow*2)/n),x=q*length,r=width*(.4+.6*Math.sin(q*Math.PI)**.35),y=Math.sin(q*22-time*8)*r*.2;
  ring(ctx,x,y,r*.35,r,p.mid,width*.19,alpha*.9,.24);ring(ctx,x,y,r*.28,r*.83,p.light,width*.1,alpha,.24);ring(ctx,x,y,r*.16,r*.57,p.core,width*.045,alpha*.9,.24);
 }
}
function filamentBeam(ctx,length,width,time,recipe,p,alpha){
 const solar=recipe.pattern==='solar-filaments',aurora=recipe.pattern==='aurora-ribbon';
 ribbon(ctx,length,width*.92,p.mid,alpha*(aurora?.29:.36),time,recipe);
 if(!aurora){ribbon(ctx,length,width*.55,p.light,alpha*.72,time,recipe,1);ribbon(ctx,length,width*.23,p.core,alpha*.93,time,recipe,2);}
 const bands=recipe.bands,n=clamp(Math.ceil(length/Math.max(4,width*.28)),12,76);
 for(let band=0;band<bands;band++){
  const points=[];
  for(let i=0;i<=n;i++){const q=i/n,envelope=Math.sin(q*Math.PI)**.47,phase=q*(solar?28:18)-time*recipe.flow*12+band*TAU/bands,y=Math.sin(phase)*width*(solar?.66:1.05)*envelope;points.push([Math.round(q*length),Math.round(y)]);}
  stroke(ctx,points,band%3===0?p.accent:band%2?p.light:p.core,width*(aurora?.23:.075),alpha*.84);
  if(solar)stroke(ctx,points,p.core,width*.035,alpha*.92);
 }
 if(solar)travellingPackets(ctx,length,width,time,recipe,p,{glyph:'solar-cell',step:3.8,aspect:1.5,height:.24,alpha:alpha*.56});
}
function pressureBeam(ctx,length,width,time,recipe,p,alpha){
 const signal=recipe.pattern==='signal-dashes',dragon=recipe.pattern==='dragon-breath',acid=recipe.pattern==='acid-spray',meteor=recipe.pattern==='meteor-stream';
 ribbon(ctx,length,width*.94,p.shadow,alpha*(signal?.24:.82),time,recipe);
 ribbon(ctx,length,width*.65,p.mid,alpha*(signal?.29:.9),time,recipe,1);
 if(!signal){ribbon(ctx,length,width*.41,p.light,alpha*.9,time,recipe,2);ribbon(ctx,length,width*.15,p.core,alpha*.90,time,recipe,3);}
 travellingPackets(ctx,length,width,time,recipe,p,{step:signal?2.2:1.45,aspect:dragon?2.1:meteor?2.9:acid?2.3:2.7,height:signal?1.05:acid?1.62:1.75,offset:signal?2:1.2,alpha:alpha*.92});
 if(signal){const n=clamp(Math.ceil(length/Math.max(8,width*1.1)),5,38);for(let i=0;i<n;i++){const q=fraction((i+time*recipe.flow*5)/n),x=q*length;for(let side=-1;side<=1;side+=2)line(ctx,x,side*width*.58,width*.54,0,i%2?p.accent:p.light,width*.16,alpha);}}
}
const beamPainters={
 'lightning-forks':electricBeam,'lightning-step':electricBeam,'lightning-lattice':electricBeam,
 'water-stream':currentBeam,'water-surge':currentBeam,'water-cannon':currentBeam,'steam-jet':currentBeam,'cold-stream':currentBeam,
 'flame-jet':flameBeam,'flame-burst':flameBeam,'mystic-flame':flameBeam,
 'ice-lance':crystallineBeam,'freeze-needle':crystallineBeam,'gem-refraction':crystallineBeam,'metal-streak':crystallineBeam,'steel-lattice':crystallineBeam,
 'psychic-rings':ringBeam,'aurora-ribbon':filamentBeam,'solar-filaments':filamentBeam,'solar-blade':filamentBeam,
 'pressure-lance':pressureBeam,'counter-pulse':pressureBeam,'dragon-breath':pressureBeam,'signal-dashes':pressureBeam,'acid-spray':pressureBeam,'meteor-stream':pressureBeam
};
export const hasBeamPattern=name=>Boolean(beamPainters[name]);

export function drawRangedBeam(ctx,move,a,b,radius,time,intensity=1,residual=1,infusion=null){
 const recipe=beamVisualFor(move),visual=moveVisualProfile(move),p=rangedPalette(move,recipe),dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
 if(length<2||intensity<=0)return;
 const strength=Math.sqrt(clamp(residual,.04,1.25)),width=Math.max(2,radius*strength*(.52+.48*recipe.spread)*(1+Math.sin(time*31)*.045)),alpha=clamp(intensity,0,1);
 const samples=clamp(Math.ceil(length/Math.max(20,width*1.8)),3,13);
 for(let i=0;i<samples;i++){const q=i/(samples-1);elementalGlow(ctx,move.type,a.x+dx*q,a.y+dy*q,width*(2.4+visual.radius*.65),alpha*visual.intensity*.58*strength);}
 ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(dy,dx));ctx.imageSmoothingEnabled=false;
 beamPainters[recipe.pattern](ctx,length,width,time,recipe,p,alpha);
 const count=reserveElementalParticles(ctx,Math.round(16+visual.particles*1.65*recipe.flashes)),electric=recipe.pattern.startsWith('lightning'),cloud=recipe.pattern==='steam-jet'||recipe.pattern==='cold-stream';
 for(let i=0;i<count;i++){
  const q=fraction(time*recipe.flow*(1.1+noise(i,4)*1.3)+noise(i,9)),side=i%2?1:-1,h=noise(i,2),y=side*width*(.34+h*1.22)*Math.sin(Math.PI*q)**.32,x=q*length;
  const size=Math.max(1,width*(.04+h*.08)),fade=alpha*visual.intensity*(.4+.6*noise(i,8));
  if(electric){stroke(ctx,[[x-size*3,y],[x,y-side*size*3],[x+size*3,y]],i%3?p.light:p.core,size*.7,fade);}
  else if(cloud&&i%3===0)drawRangedGlyph(ctx,'cloud',p,x,y-side*width*.25,size*7,size*5,0,fade*.43);
  else if(i%4===0)drawRangedGlyph(ctx,recipe.packet,p,x,y,size*4.5,size*3.5,0,fade);
  else if(i%3===0)line(ctx,x,y,Math.min(length-x,width*(.46+h*1.45)),0,i%2?p.light:p.core,size*.75,fade);
  else rect(ctx,x,y,size,size,i%2?p.accent:p.core,fade);
 }
 if(infusion&&infusion!==move.type&&ELEMENT_VFX[infusion]){
  const mix=rangedPalette({type:infusion},{}),glyph={13:'bolt',4:'venom-orb',10:'ember',15:'ice-shard'}[infusion]||'star',count=Math.max(3,Math.min(12,Math.ceil(length/(width*3))));
  for(let i=0;i<count;i++){const q=fraction(time*2+(i+.35)/count),x=q*length,y=Math.sin(q*32-time*13)*width*.82;drawRangedGlyph(ctx,glyph,mix,x,y,width*.68,width*.52,0,alpha*.83);if(i%3===0)elementalGlow(ctx,infusion,x,y,width*2,alpha*.28);}
 }
 ctx.restore();
 elementalFlare(ctx,move.type,a.x,a.y,width*.52,alpha*visual.intensity*.80*strength,time*1.3);
 elementalFlare(ctx,move.type,b.x,b.y,width*.43,alpha*visual.intensity*.70*strength,-time*.7);
}

// Typed impact materials are independent from the in-flight silhouette. A
// seed scatters plant fragments, a water shell breaks into foam, electrical
// attacks create triangles, and hard impacts leave mineral debris.
const impacts={
 metal:['mirror-shard','metal'],slice:['crescent','slash'],dust:['cloud','cloud'],toxin:['venom-orb','drip'],shard:['ice-shard','shard'],pressure:['shock-ring','wave'],fire:['ember','flame'],splash:['water-drop','water'],drain:['drain-orb','inward'],shock:['dragon-scale','wave'],vortex:['water-ring','vortex'],electric:['bolt','electric'],stone:['stone','debris'],mind:['mind-ring','wave'],haunt:['mirage','cloud'],shatter:['egg','debris'],'star-fire':['ember','star'],star:['star','star'],tri:['tri-orb','star'],frost:['ice-shard','shard'],'toxin-bomb':['sludge','cloud'],mud:['mud-ball','drip'],ink:['ink-drop','drip'],'electric-bomb':['electric-orb','electric'],adaptive:['terrain-orb','star'],reflect:['mirror-shard','shard'],delayed:['mind-prism','column'],swarm:['swarm','cloud'],'splash-bomb':['water-ring','water'],freeze:['ice-prism','shard'],seed:['seed','debris'],aura:['aura-orb','wave'],'seed-bomb':['seed','growth'],growth:['leaf','growth'],meteor:['meteor','debris'],'metal-bomb':['mirror-shard','debris'],'mind-shard':['mind-shard','shard'],'fire-bomb':['flame-bomb','flame'],cleanse:['star','inward'],'column-fire':['fire-column','column'],'column-water':['water-column','column'],'column-grass':['root-column','column'],lunar:['moon-orb','star'],'swarm-bomb':['pollen-puff','cloud'],'column-electric':['rising-bolt','column'],prism:['gem-orb','shard']
};
export const hasRangedImpact=name=>Boolean(impacts[name]);
function materialImpact(ctx,kind,p,type,x,y,radius,progress,visual,angle=0,alpha=1){
 const entry=impacts[kind];if(!entry)return;
 const [glyph,pattern]=entry,t=clamp(progress,0,1),fade=(1-t)*alpha,spread=radius*(.26+t*.89),power=visual.radius;
 if(fade<=0)return;
 elementalGlow(ctx,type,x,y,radius*(.7+t*.85),fade*visual.intensity*.72);
 ctx.save();
 if(pattern==='water'){
  ring(ctx,x,y,radius*(.30+t*.7),radius*(.15+t*.38),p.light,radius*.035,fade*.58);drawRangedGlyph(ctx,'water-crest',p,x,y-radius*.22*Math.sin(t*Math.PI),radius*(.60+t*.75),radius*(.55-t*.18),angle*.25,fade*.74);
 }else if(pattern==='growth')drawRangedGlyph(ctx,'root-column',p,x,y-radius*.35,radius*.70,radius*(.70+t*.30),0,fade);
 else if(pattern==='flame'){
  for(let i=0;i<3;i++)drawRangedGlyph(ctx,'fire-column',p,x+(i-1)*radius*.28,y-radius*.22*Math.sin(t*Math.PI),radius*.38,radius*(.57+.36*Math.sin(t*Math.PI)),(i-1)*.25,fade*.72);
 }else if(pattern==='drip')drawRangedGlyph(ctx,glyph,p,x,y+radius*.06,radius*(.50+t*.85),radius*.42,0,fade*.55);
 else if(pattern==='cloud'){
  for(let i=0;i<3;i++)drawRangedGlyph(ctx,glyph,p,x+(i-1)*radius*.34,y-radius*(.18+t*.55),radius*(.44+t*.28),radius*.45,0,fade*.33);
 }else if(pattern==='debris'||pattern==='shard'||pattern==='metal'){
  for(let i=0;i<5;i++){const a=i*TAU/5+angle,dx=Math.cos(a)*spread,dy=Math.sin(a)*spread*.62;stroke(ctx,[[x,y],[x+dx*.35-dy*.12,y+dy*.35+dx*.12],[x+dx*.63,y+dy*.63],[x+dx,y+dy]],p.shadow,radius*.028,fade*.66);}
 }
 if(pattern==='column'){
  const height=radius*(.6+Math.sin(t*Math.PI)*1.75);drawRangedGlyph(ctx,glyph,p,x,y-height*.40,radius*.95,height,0,fade);
 }else if(pattern==='wave'||pattern==='vortex'){
  for(let i=0;i<3;i++){const r=radius*(.24+t*(.85-i*.21));ring(ctx,x,y,r,r*(pattern==='vortex'?.52:.72),i%2?p.light:p.mid,Math.max(1,radius*.047),fade*(1-i*.18),angle+t*(pattern==='vortex'?3:.1));}
 }else if(pattern==='electric'){
  const n=Math.round(4+power*3);
  for(let i=0;i<n;i++){const a=i*TAU/n+angle,dx=Math.cos(a)*spread,dy=Math.sin(a)*spread;stroke(ctx,[[x,y],[x+dx*.46-dy*.22,y+dy*.46+dx*.22],[x+dx*.64+dy*.11,y+dy*.64-dx*.11],[x+dx,y+dy]],p.light,radius*.045,fade);stroke(ctx,[[x+dx*.46-dy*.22,y+dy*.46+dx*.22],[x+dx*.64+dy*.11,y+dy*.64-dx*.11],[x+dx*.7+dy*.5,y+dy*.7-dx*.5]],p.core,radius*.023,fade);}
 }
 const count=reserveElementalParticles(ctx,Math.round(8+visual.particles*(pattern==='cloud'?.77:1.25)));
 for(let i=0;i<count;i++){
  const a=pattern==='slash'?angle+(i/Math.max(1,count-1)-.5)*Math.PI*1.25:i*2.399+angle*.3,h=noise(i,visual.seed),velocity=.35+.92*h,reverse=pattern==='inward'?1-t:t;
  let r=radius*(.08+reverse*velocity),lift=Math.sin(t*Math.PI)*radius*(pattern==='cloud'||pattern==='flame'?.68:pattern==='water'?.86:pattern==='debris'?.5:.27);
  if(pattern==='slash')r=spread*(.42+h*.52);
  const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r*(pattern==='cloud'?.6:.78)-lift;
  const size=Math.max(1,radius*(.085+h*.075)*(1-t*.55)),opacity=fade*(.55+h*.45);
  if(pattern==='electric')drawRangedGlyph(ctx,glyph,p,px,py,size*2.1,size*1.4,a,opacity);
  else if(i%3===0||['drip','water','growth','debris','shard'].includes(pattern)){
   const factor=pattern==='cloud'?3.8:pattern==='flame'?2.9:2.3;drawRangedGlyph(ctx,glyph,p,px,py,size*factor,size*factor*(pattern==='column'?1.4:1),pattern==='cloud'?0:a+t*3,opacity*(pattern==='cloud'?.43:1));
  }else if(pattern==='slash'||pattern==='star')line(ctx,px,py,Math.cos(a)*size*2.5,Math.sin(a)*size*2.5,i%2?p.light:p.core,size*.46,opacity);
  else rect(ctx,px,py,size*.65,size*.65,i%2?p.light:p.core,opacity);
 }
 if(t<.27)elementalFlare(ctx,type,x,y,radius*.37,fade*visual.intensity,timePhase(visual.seed,t));
 ctx.restore();
}
const timePhase=(seed,t)=>seed*.12+t*3;
export function drawRangedImpact(ctx,move,x,y,radius,progress,angle=0,options={}){
 const recipe=rangedVisualFor(move);if(!recipe)return false;
 const visual=moveVisualProfile(move),p=rangedPalette(move,recipe);
 materialImpact(ctx,recipe.impact,p,move.type,x,y,Math.max(4,radius),progress,visual,angle,options.alpha??1);
 if(options.infusion){const type=typeof options.infusion==='number'?options.infusion:options.infusion.type,kind={13:'electric',4:'toxin',10:'fire',15:'freeze'}[type];if(kind)materialImpact(ctx,kind,rangedPalette({type},{}),type,x,y,radius*.66,progress,visual,angle,.8);}
 return true;
}
const reactionImpacts={steam:'dust',mist:'dust','water-mist':'splash',wet:'splash',flood:'splash-bomb',current:'vortex','cooled-rock':'shatter',wildfire:'fire-bomb',flame:'fire',scorch:'fire',molten:'fire-bomb','heat-metal':'metal',shock:'electric-bomb',static:'electric',grounded:'dust',frozen:'freeze',rime:'frost',brittle:'shatter','hail-field':'freeze',mud:'mud',dust:'dust',rubble:'stone',fracture:'shatter',splinters:'shard','metal-shards':'metal-bomb','toxic-smoke':'toxin-bomb','toxic-residue':'toxin','toxic-growth':'growth','toxic-water':'toxin',corrosion:'toxin',growth:'growth','root-patch':'seed-bomb','sticky-web':'swarm',pollen:'swarm-bomb',swarm:'swarm',wind:'slice',haunt:'haunt','shadow-mist':'haunt',distortion:'mind',dispel:'cleanse',shockwave:'shock'};
export function drawReactionBurst(ctx,event,x,y,radius,progress){
 const nominal=event.power??Math.max(event.powerA||0,event.powerB||0,50),visual=moveVisualProfile({id:Math.floor((event.t||0)*30),type:event.element,power:nominal}),kind=event.reaction||event.kind;
 const type=fieldInfoV6(kind)?.type||event.element||1,p=rangedPalette({type},{}),mode=event.mode;
 const r=radius*(.58+.46*visual.radius),impact=reactionImpacts[kind]||({deflect:'slice',ground:'dust',phase:'haunt',disperse:'pressure',purify:'cleanse'}[mode])||'pressure';
 materialImpact(ctx,impact,p,type,x,y,r,progress,visual,0,.95);
 if(mode!=='phase'&&progress<.75){const n=Math.round(12*visual.radius);elementalBurst(ctx,event.element,x,y,r*.92,progress,visual.seed,.85,n);elementalBurst(ctx,event.otherElement||type,x,y,r*.88,progress,visual.seed+7,.77,n);}
}
