import {residentObjects} from './entity-fragments.js';
import {reliefShade} from './geography.js';
import {makeWorld} from './campaign.js';

export const TERRAIN_COLORS={grass:'#82bb75',forest:'#477f50',mud:'#8b925a',sand:'#dfc68e',rock:'#9d9590',snow:'#e4eee9',ice:'#94d1e3',water:'#6ba9d6',deep:'#487baa',lava:'#e27342',path:'#c9ad81',tilefloor:'#ded4bc',bridge:'#9d7f59',wall:'#3b5850',ruins:'#9798a8'};
const MATERIALS=Object.keys(TERRAIN_COLORS);
const LANDMARKS=new Set(['clinic','shop','tower','lab','captain','environment-building','gate','site-gate','site-clue','site-switch','site-relic','trail-viewpoint']);
export function atlasPreview(campaign,{region,sector,floor}){
 const snapshot={...campaign,region,sector,inside:null,site:floor===null?null:{floor,sequence:[]},collected:{...campaign.collected}};
 const map=makeWorld(snapshot);
 return {
  width:map.width,height:map.height,
  cells:Uint8Array.from(map.grid,kind=>MATERIALS.indexOf(kind)+1),
  trail:map.secondaryTrail?.cells||new Uint8Array(map.grid.length),
  relief:Int8Array.from(map.grid,(_,i)=>reliefShade(map,i%map.width,Math.floor(i/map.width))),
  landmarks:residentObjects(map).filter(object=>LANDMARKS.has(object.kind)).map(({x,y,kind})=>[x,y,kind==='gate'])
 };
}
export function previewColor(material){return TERRAIN_COLORS[MATERIALS[material-1]]||'#b2bc96';}
