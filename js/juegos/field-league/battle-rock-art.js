// Original pixel-textured rock clusters. The same native sprite is reused for
// shadows, directional lighting and rendering, with biome-specific minerals.
const cache=new Map();
const hash=(x,y,s)=>{let n=Math.imul(x+37,374761393)^Math.imul(y+21,668265263)^Math.imul(s+3,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;};
const palettes={
 meadow:{rock:['#414b3d','#59624a','#747964','#9a9e83','#cac7a0'],moss:['#354e25','#597f27','#83a73c','#bac85c']},
 marsh:{rock:['#343f39','#4c5d4d','#697b61','#9ca38c','#d2cbb0'],moss:['#254b33','#376c3d','#669b49','#a2c66c']},
 crag:{rock:['#554333','#735b42','#978365','#b7a386','#e2c89a'],moss:['#675a36','#807745','#a49d5d','#c3b97c']},
 frost:{rock:['#3a5466','#597c8a','#7f9da8','#bad1d5','#edf2e8'],moss:['#647d8b','#96b2b9','#c3d9d9','#eef8f0']},
 volcano:{rock:['#3c3038','#55434a','#75605b','#977d69','#d2a47a'],moss:['#544437','#73573c','#997047','#c29a62']}
};
function drawVolume(ctx,ox,oy,rx,ry,seed,palette,moss){
 for(let y=Math.max(0,Math.floor(oy-ry-2));y<Math.min(40,Math.ceil(oy+ry+2));y++)for(let x=Math.max(0,Math.floor(ox-rx-2));x<Math.min(42,Math.ceil(ox+rx+2));x++){
  const nx=(x-ox)/rx,ny=(y-oy)/ry,angle=Math.atan2(ny,nx),wave=.07*Math.sin(angle*5+seed)+.045*Math.sin(angle*9-seed);
  const radius=Math.hypot(nx,ny)/(1+wave);if(radius>1)continue;
  const n=hash(x,y,seed),coarse=hash(Math.floor(x/3),Math.floor(y/3),seed);
  const facet=Math.sin(Math.floor((nx+ny*.45)*3)*2.1+seed)*.16;
  const light=.60-nx*.23-ny*.32+facet+(coarse-.5)*.22+(n-.5)*.11;
  let band=Math.max(0,Math.min(4,Math.floor(light*4.6)));
  if(radius>.91)band=Math.min(band,1);
  const crack=Math.abs(nx+ny*.4+.15*Math.sin(ny*9+seed))<.038&&ny>-.65&&ny<.65;
  if(crack)band=Math.max(0,band-2);
  if(moss&&(ny<-.28&&coarse>.44||ny>.45&&radius>.73&&coarse>.38||nx<-.4&&ny<.2&&coarse>.69)){
   ctx.fillStyle=palette.moss[Math.max(0,Math.min(3,band-1+(n>.8?1:0)))];
  }else ctx.fillStyle=palette.rock[band];
  ctx.fillRect(x,y,1,1);
 }
}
export function battleRockSprite(biome,variant=0){
 const region=palettes[biome]?biome:'meadow',key=region+':'+(variant%8);
 if(cache.has(key))return cache.get(key);
 const image=document.createElement('canvas');image.width=42;image.height=40;const ctx=image.getContext('2d'),p=palettes[region],seed=variant%8+3;
 // Smaller irregular rocks embed into the base of the larger mass.
 drawVolume(ctx,10,29,8,7,seed+7,p,true);
 drawVolume(ctx,32,29,8,7,seed+2,p,true);
 drawVolume(ctx,22,20,14,15,seed,p,true);
 drawVolume(ctx,15,29,9,8,seed+4,p,true);
 for(let i=0;i<25;i++){
  const x=4+Math.floor(hash(i,3,seed)*34),y=33+Math.floor(hash(i,8,seed)*5);
  if(hash(x,y,seed)>.35){ctx.fillStyle=p.moss[i%3];ctx.fillRect(x,y,1+i%2,1);if(i%4===0)ctx.fillRect(x+1,y-2,1,2);}
 }
 cache.set(key,image);return image;
}
export function drawBattleRock(ctx,rock,tile,biome){
 const sprite=battleRockSprite(biome,rock.variant||0),scale=tile/20*(rock.scale||1),x=rock.x*tile,y=rock.y*tile;
 ctx.imageSmoothingEnabled=false;ctx.drawImage(sprite,Math.round(x-sprite.width*scale/2),Math.round(y-sprite.height*scale),Math.round(sprite.width*scale),Math.round(sprite.height*scale));
}
