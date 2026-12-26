import { travelPack } from "./chat-stickers.js";

export const effects=[
  ["party","Confeti","party"], ["shaka","Shaka","shaka"], ["lights","Luces","disco"],
  ["love","Corazones","heart"], ["shake","Sacudida","pop"], ["bubbles","Burbujas","float"],
  ["stars","Estrellas","star"], ["sun","Sol","sun"],
].map(([id,name,hero])=>({id,name,hero:travelPack.find(item=>item.id==="miami-"+hero)}));
export const effectById=id=>effects.find(f=>f.id===id);
const themes=[
  ["love",/amor|beso|abrazo|gracias|corazon|quiero|love|heart|te banco/],
  ["shaka",/shaka|surf|playa|vacaciones|palmera|relax|florida/],
  ["party",/fiesta|festej|brindis|llegamos|confeti|cumple|gol\b|vamos|party/],
  ["shake",/fuego|jaj|risa|hambre|boom|enojo|fail|drama|pizza|temblor/],
  ["lights",/foto|baile|musica|luces|disco|miami|neon/],
  ["bubbles",/agua|mar\b|piscina|pileta|burbuj|swim|buce/],
  ["sun",/calor|sol\b|dia\b|verano|mate|desayuno|sunny/],
  ["stars",/vuelo|camino|auto|avion|noche|dormir|estrella|viaje|despegamos/],
  ["love",/familia/],
];
// Los stickers familiares se reconocen por su nombre, sin analizar ni subir su imagen.
export function stickerEffect(item) {
  if (!item) return;
  if (effectById(item.effect)) return item.effect;
  const text=(item.label||"").toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
  for (const [effect,pattern] of themes) if (pattern.test(text)) return effect;
  let index=0;
  for (const c of item.id||text) index=(index*31+c.charCodeAt(0))%effects.length;
  return effects[index].id;
}
export function entranceEffect(mode,last,previous,random=Math.random()) {
  if (effectById(mode)) return mode;
  if (last?.kind==="sticker") return stickerEffect(last);
  const choices=effects.filter(e=>e.id!==previous);
  return choices[Math.floor(random*choices.length)].id;
}

const colors=["#ff4879","#fac431","#12c099","#7c55ff","#28c9ff","#ff8030"];
const rand=(a,b)=>a+Math.random()*(b-a);
const move=(x,y,turn=0,scale=1)=>`translate3d(${x}px,${y}px,0) rotate(${turn}deg) scale(${scale})`;
// "off": apagadas en Ajustes. "calm": el sistema pide menos movimiento (accesibilidad, ahorro de batería). "full": todas.
export function motionLevel() {
  const own=document.documentElement.dataset.motion;
  if (own==="off" || typeof Element.prototype.animate!=="function") return "off";
  return own!=="on" && matchMedia("(prefers-reduced-motion: reduce)").matches ? "calm" : "full";
}
export const effectsAllowed=()=>motionLevel()==="full";

// Una sola ráfaga por chat, confinada al historial o a la previsualización.
// El navegador anima únicamente transformaciones y opacidad, sin un bucle permanente.
export function effectPlayer() {
  let layer,timer,shake;
  function stop() {
    clearTimeout(timer);
    shake?.cancel();
    shake=null;
    layer?.remove();
    layer=null;
  }
  function play(host,id,{hero=false,small=false}={}) {
    stop();
    const effect=effectById(id);
    if (!host?.isConnected || document.hidden || !effectsAllowed() || !effect) return;
    const w=host.clientWidth,h=host.clientHeight;
    if (!w || !h) return;
    layer=document.createElement("div");
    layer.className="chat-fx";
    layer.dataset.fx=id;
    layer.setAttribute("aria-hidden","true");
    host.append(layer);
    const scale=small ? .68 : 1;
    function piece(cls,left,top,size,color,frames,duration,delay=0) {
      const node=document.createElement("i");
      node.className="fx-"+cls;
      Object.assign(node.style,{left:left+"px",top:top+"px",width:size+"px",height:size+"px",color});
      layer.append(node);
      node.animate(frames,{duration,delay,fill:"both",easing:"linear"});
      return node;
    }
    const centerY=small?h*.44:Math.min(h*.4,290);
    if (hero) {
      const size=Math.min(w*.35,h*.48,145);
      const promo=piece("hero",w/2-size/2,centerY-size/2,size,"",[
        {transform:move(0,30,-24,.25),opacity:0},
        {transform:move(0,-5,9,1.15),opacity:1,offset:.18},
        {transform:move(0,0,-5,1),opacity:1,offset:.39},
        {transform:move(0,0,4,1.04),opacity:1,offset:.7},
        {transform:move(0,-38,-7,.83),opacity:0}
      ],1450,60);
      if (hero.emoji) {
        promo.textContent=hero.emoji;
        promo.style.fontSize=size*.8+"px";
      } else {
        const image=new Image();
        image.alt="";
        // La biblioteca familiar ya carga y comparte las imágenes visibles por id.
        if (hero===true || hero.klipy) image.src=effect.hero.src;
        else if (hero.src) image.src=hero.src;
        else image.dataset.chatMedia=hero.id;
        promo.append(image);
      }
    }
    if (id==="shake" || id==="shaka") {
      const target=host.querySelector(".chat-list, .look-chat, .art-large>img, .travel-sticker");
      if (target) shake=target.animate([0,-1,1,-.75,.65,-.4,.25,0].map(n=>({
        transform:move(n*(id==="shake"?8:3),n*-2,n*.6)
      })),{duration:id==="shake"?470:650,delay:90});
    }
    if (id==="lights" || id==="shaka" || id==="sun") {
      for(let i=0;i<3;i++){
        const from=i%2?1:-1, width=id==="shaka"?w*1.6:Math.max(w*.55,h*.68);
        const color=id==="lights"?["#ff36b8","#04dffd","#7e5fff"][i]:
          id==="shaka"?["#04b5c6","#98f6f2","#2999e9"][i]:["#ff9638","#ffde52","#ff7f5a"][i];
        piece(id,id==="shaka"?-w*.3:w*(.15+i*.35)-width/2,id==="shaka"?h:0,width,color,[
          {opacity:0,transform:move(0,0,from*24,.8)},
          {opacity:.75,transform:move(from*w*.1,id==="shaka"?-h*.29:0,from*4,1),offset:.42},
          {opacity:0,transform:move(-from*w*.11,id==="shaka"?-h*.15:0,-from*36,1.24)}
        ],1350,i*145);
      }
    }
    const count=(small?17:32)+(id==="party"?16:0);
    for (let i=0;i<count;i++){
      const dir=i%2?1:-1, color=colors[i%colors.length];
      const delay=rand(0,290),duration=rand(1100,1680),size=scale*rand(12,28);
      if(id==="party"){
        const vx=dir*w*rand(.23,1.06),jump=h*rand(.4,.98),turn=rand(340,990)*dir;
        const frames=Array.from({length:11},(_,n)=>{
          const t=n/10;
          return {transform:move(vx*t,-jump*4*t*(1-t)+35*t,turn*t,.74+.35*Math.cos(t*19)),opacity:t>.7?(1-t)/.3:1};
        });
        piece(i%4?"paper":"spark",dir>0?-8:w-3,h*.96,size*.63,color,frames,duration,delay);
      } else if (id==="love" || id==="bubbles" || id==="shaka") {
        const drift=rand(18,55)*dir;
        piece(id==="love"?"heart":"bubble",rand(0,w-10),h,size*1.2,id==="love"?["#ff557d","#ed3c99","#ff949f"][i%3]:skyBlue(i),[
          {transform:move(0,12,0,.5),opacity:0},
          {transform:move(drift,-h*.34,dir*12,1),opacity:.96,offset:.33},
          {transform:move(0,-h*.67,-dir*11,.95),opacity:.85,offset:.68},
          {transform:move(-drift,-h*1.12,dir*16,.55),opacity:0}
        ],duration,delay);
      } else if(id==="shake" || id==="sun"){
        const angle=Math.PI*2*i/count;
        const x=Math.cos(angle)*w*.62,y=Math.sin(angle)*h*.69;
        piece(i%3?"ray":"spark",w/2,centerY,size,id==="sun"?["#ffab26","#ffdd44","#ff7432"][i%3]:color,[
          {transform:move(0,0,0,.25),opacity:0},
          {transform:move(x*.49,y*.49,angle*180/Math.PI,1.2),opacity:1,offset:.24},
          {transform:move(x,y,angle*180/Math.PI,.42),opacity:0}
        ],duration*.75,delay);
      } else {
        const falling=id==="stars";
        piece("spark",rand(0,falling?w*1.35:w),rand(0,h),size,falling?["#ffb31c","#fff2a0","#ae77ff"][i%3]:color,[
          {transform:move(0,0,0,.1),opacity:0},
          {transform:move(falling?-w*.19:0,falling?h*.17:-8,90,1.25),opacity:1,offset:.4},
          {transform:move(falling?-w*.5:0,falling?h*.48:-20,240,.3),opacity:0}
        ],duration,delay);
      }
    }
    timer=setTimeout(stop,2040);
  }
  return {play,stop};
}
const skyBlue=i=>["#00bbda","#1889ec","#08c6a9"][i%3];
