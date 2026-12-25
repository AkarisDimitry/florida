import data from './tile-data.js';
const colors=data.sourcePalette,cache=new Map();
export function paletteColor(hex){
 if(!hex||!/^#[\da-f]{6}([\da-f]{2})?$/i.test(hex))return hex;
 if(cache.has(hex))return cache.get(hex);
 const rgb=[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
 let closest=colors[0],best=Infinity;
 for(const q of colors){const d=(q[0]-rgb[0])**2+(q[1]-rgb[1])**2+(q[2]-rgb[2])**2;if(d<best){best=d;closest=q;if(!d)break;}}
 const result='#'+closest.map(v=>v.toString(16).padStart(2,'0')).join('')+hex.slice(7);
 cache.set(hex,result);return result;
}
