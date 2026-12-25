import {buildHydrology} from './hydrology.js';
import {lazyLayout} from './tile-layout.js';
import {environmentHash,propAsset} from './environment.js';
import {enforceTerrainNeighbors,featureAllowed} from './generation-rules.js';

// Optional expeditions, each with an original local purpose, two traversable
// levels and a clue that controls the access panel in the deeper chamber.
export const SITES=[
 {name:'Tideglass Grotto',floors:['Salt chambers','The glass vault'],theme:'coast',ground:'sand',hazard:'water',climate:'spring',clue:'The lens must be dry before it can focus the beacon.',order:['Drain','Focus'],relic:'Tideglass lens',species:[54,60,79,129]},
 {name:'Root Archive',floors:['Fungal passages','The living archive'],theme:'marsh',ground:'mud',hazard:'forest',climate:'wet',clue:'Open the growth channel before connecting the archive.',order:['Irrigate','Connect'],relic:'Living seed record',species:[10,13,43,46,48,69]},
 {name:'Echo Mine',floors:['Abandoned gallery','Resonance chamber'],theme:'crag',ground:'rock',hazard:'sand',climate:'dry',clue:'Brace the gallery before sending a resonance pulse.',order:['Brace','Pulse'],relic:'Echo core',species:[27,50,66,74,95,104]},
 {name:'Drowned Signalworks',floors:['Pump tunnels','The tidal regulator'],theme:'coast',ground:'sand',hazard:'water',climate:'summer',clue:'Isolate the conductor before pumping out the lower chamber.',order:['Isolate','Pump'],relic:'Tide regulator',species:[54,60,72,98,118,129]},
 {name:'Ember Furnace',floors:['Cooling galleries','The ember chamber'],theme:'volcano',ground:'rock',hazard:'lava',climate:'burned',clue:'The pressure valve must open before the cooling loop.',order:['Vent','Cool'],relic:'Thermal prism',species:[4,37,58,77,109]},
 {name:'Frost Observatory',floors:['Glacial passage','The ice archive'],theme:'frost',ground:'snow',hazard:'ice',climate:'winter',clue:'Warm the isolated contacts before transmitting.',order:['Thaw','Transmit'],relic:'Frost archive',species:[86,90,116,124,131]},
 {name:'Lost Conduit',floors:['Maintenance tunnels','The old receiver'],theme:'ruins',ground:'ruins',hazard:'rock',climate:'autumn',clue:'Separate the two sources, then synchronize the receiver.',order:['Separate','Synchronize'],relic:'Receiver schematic',species:[25,81,88,100,109,137]},
 {name:'Moonwell Sanctuary',floors:['Quiet passages','The moonwell'],theme:'hybrid',ground:'forest',hazard:'mud',climate:'wet',clue:'Measure the natural cycle before redirecting its excess.',order:['Measure','Redirect'],relic:'Moonwell record',species:[29,32,41,63,92,96]},
 {name:'Summit Vault',floors:['The high passage','The regional vault'],theme:'hybrid',ground:'rock',hazard:'forest',climate:'spring',clue:'Enable the backup path before committing the main network.',order:['Backup','Commit'],relic:'Summit network key',species:[56,106,107,113,123,147]}
];
const SITE_LANDMARKS=[
 [['Salt marker','Mineral lines show where the spring tides reach.','scenery-stone-pile-original'],
  ['Lens cradle','The cradle keeps the lens steady above the waterline.','interior-work-table-original']],
 [['Spore beds','The oldest beds sit in the damp shade of the roots.','veg-moss-bush-wet-mature'],
  ['Irrigation collector','Fresh water follows the channel into the seed beds.','scenery-jade-crystal-original']],
 [['Survey shaft','The timber braces keep the unused gallery stable.','infrastructure-wood-post-original'],
  ['Resonance frame','The frame marks where the two gallery echoes overlap.','scenery-ore-stone-original']],
 [['Tidal gauge','Water stains along the gauge mark the recent peak tide.','scenery-tide-buoy-original'],
  ['Drain union','The lower outlet carries water away from the regulator.','infrastructure-green-pipe-original']],
 [['Cooling grate','Air from the side gallery keeps the floor passable.','infrastructure-metal-grate-original'],
  ['Pressure line','Copper pipes carry excess pressure toward the open vent.','infrastructure-copper-pipe-original']],
 [['Ice gauge','The gauge tracks movement along the edge of the old ice.','scenery-ice-rock-original'],
  ['Frost transmitter','The contacts stay dry inside the archive housing.','interior-terminal-blue-original']],
 [['Broken marker','Scratches record the old position of the receiver.','scenery-broken-pillar-original'],
  ['Coil junction','Two insulated lines run into the receiver chamber.','infrastructure-pipe-joint-original']],
 [['Moonwell marker','Marks along the stone track the water level.','scenery-small-statue-original'],
  ['Quiet altar','The polished stone faces the basin and its reflected light.','scenery-stone-statue-original']],
 [['Ridge cache','A supply chest was left at the sheltered side of the passage.','interior-storage-chest-original'],
  ['Backup relay','The isolated relay protects the vault from a failed connection.','interior-glowing-terminal-original']]
];

export const siteKey=region=>'site-relic-'+region;
export function siteProgress(c){
 return {found:SITES.filter((_,i)=>c.missions?.[siteKey(i)]).length,total:SITES.length};
}
export function createSiteMap(c){
 const region=c.region,floor=c.site.floor,site=SITES[region],width=34,height=25;
 const seed=(c.seed+region*7919+floor*149003)>>>0,grid=Array(width*height).fill('wall');
 const blocked=new Uint8Array(width*height),habitatCells=new Uint8Array(width*height),features=[];
 const map={id:site.theme,seed,width,height,grid,blocked,habitatCells,features,weather:'clear',zoneClimate:site.climate,site:true,sunHour:18,
  name:site.name+' · '+site.floors[floor],nextResourceAt:Infinity};
 const carve=(x,y,w,h,kind=site.ground)=>{
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(i>0&&j>0&&i<width-1&&j<height-1)grid[j*width+i]=kind;
 };
 // Chambers trade sides between levels and regions. Broad connectors keep the
 // critical path accessible while dead ends reward optional exploration.
 const mirror=(region+floor)%2===1;
 const chamber=(x,y,w,h,kind)=>carve(mirror?width-x-w:x,y,w,h,kind);
 chamber(2,16,9,7);chamber(11,17,12,5);chamber(24,15,8,8);
 chamber(6,7,10,7);chamber(19,7,10,7);chamber(13,2,8,4);
 chamber(8,13,3,5,'path');chamber(22,13,4,5,'path');chamber(15,10,5,3,'path');chamber(15,5,4,5,'path');
 chamber(6,18,22,2,'path');
 // Regional pools and ore deposits occupy side pockets outside the passages.
 chamber(3,17,3,3,site.hazard);chamber(26,16,4,3,site.hazard);
 // Different sites and levels open distinct side alcoves around the safe
 // network. No branch is required to leave, descend or operate a panel.
 const pockets=[[2,8,4,4],[29,8,3,5],[3,3,6,4],[24,3,6,4],[12,21,5,2],[20,21,4,2]];
 for(let i=0;i<3;i++){
  const [x,y,w,h]=pockets[(region*2+floor+i)%pockets.length];
  chamber(x,y,w,h,i===1?site.hazard:site.ground);
  if(y<7)chamber(x+Math.floor(w/2),y+h,2,Math.max(1,8-y-h),'path');
 }

 const px=x=>mirror?width-1-x:x;
 const [landmark,note,asset]=SITE_LANDMARKS[region][floor];
 const objects=[
  {id:'site-back',kind:'site-gate',name:floor?'Return to entrance level':'Return to the surface',target:floor?'up':'exit',x:px(6),y:21},
  {id:'site-clue',kind:'site-clue',name:'Survey record',x:px(12),y:19},
  {id:'site-landmark',kind:'site-landmark',name:landmark,note,asset,x:px(floor?26:7),y:9}
 ];
 if(!floor)objects.push({id:'site-down',kind:'site-gate',name:'Descend to '+site.floors[1],target:'down',x:px(17),y:3});
 else{
  const sequence=c.site.sequence||[];
  const controls=region%2?[...site.order].reverse():site.order;
  objects.push(...controls.map((name,i)=>({id:'site-switch-'+i,kind:'site-switch',name,active:sequence.includes(name),x:px(i?24:10),y:10})));
  objects.push({id:'site-relic',kind:'site-relic',name:site.relic,x:px(17),y:3,active:Boolean(c.missions?.[siteKey(region)])});
 }
 // Site-specific treasure deposits are coherent with the substrate. The
 // active walkable chambers themselves act as encounter ground.
 for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
  const index=y*width+x,kind=grid[index];
  if(kind==='wall'||kind==='path'||kind==='lava'||kind==='deep'||kind==='water'||objects.some(o=>Math.hypot(o.x-x,o.y-y)<2))continue;
  habitatCells[index]=1;
  if(environmentHash(seed,x,y,31)%17===0){
   const f={kind:'stone',x:x+.5,y:y+.5,asset:propAsset(map,region===5?'ice-rock':region===4?'copper-deposit':'ore-stone',x,y),variant:index%4,scale:.67};
   if(featureAllowed(map,f))features.push(f);
  }
 }
 for(const object of objects)grid[object.y*width+object.x]='path';
 enforceTerrainNeighbors(map);
 map.objects=objects;map.hydrology=buildHydrology(map);map.layout=lazyLayout(map);
 return map;
}
export function siteSpawn(region,floor,from='surface'){
 const mirror=(region+floor)%2===1;
 const x=from==='below'?17:6,y=from==='below'?4:20;
 return {x:mirror?33-x+.5:x+.5,y:y+.5};
}
