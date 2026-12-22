import {maps,dist,at,mapFor} from "./mapas.js";
import {output} from "./motor.js";
import {activeRoutes} from "./ingenieria.js";
import {networkFor,productionNetwork} from "./logistica.js";
import {installationStats} from "./registro-torres.js";

export const heatModes=[
  {id:"none",name:"Terreno",text:"Vista normal de la cartografía."},
  {id:"damage",name:"Daño",text:"Impactos reales acumulados en cada celda."},
  {id:"coverage",name:"Cobertura",text:"Potencial de fuego por posición. Rojo indica mayor cobertura."},
  {id:"efficiency",name:"Eficiencia",text:"Rendimiento por chatarra, ajustado por suministro."},
  {id:"production",name:"Producción",text:"Cosechas observadas y capacidad industrial alimentada."},
  {id:"weak",name:"Puntos débiles",text:"Corredores sin fuego suficiente y zonas de mayor presión."}
];
const cache=new WeakMap();
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
function color(f,mode){
  const a=mode==="weak"?[246,178,70]:mode==="production"?[67,170,126]:[62,146,205];
  const b=mode==="weak"?[255,60,69]:mode==="production"?[219,245,119]:[255,105,48];
  return mix(a,b,Math.min(1,f));
}
export function heatGrid(s,mode){
  const map=mapFor(s),cell=150,cols=Math.ceil(map.width/cell),rows=Math.ceil(map.height/cell);
  const values=new Float32Array(cols*rows),grid=networkFor(s);
  const guns=s.buildings.filter(b=>b.work==null&&b.on&&!(b.outage>s.clock)).flatMap(b=>[b,...b.heads].map(t=>{
    const o=output(s,t);return {...t,...o,dps:o.power*20/o.interval};
  }));
  const farms=s.buildings.filter(b=>b.work!=null&&b.on).map(b=>{
    const r=installationStats(s,b).totals,eff=productionNetwork(s,b);
    const production=(r[5]+r[6]+r[7]+r[4])/(1+s.cleared)+([5,8,8,0,0,12,0,7,5,0][b.work]||0)*b.lv*(b.work<3?1:eff);
    return {...b,production};
  });
  const paths=mode==="weak"?activeRoutes(s).flatMap(r=>Array.from({length:Math.ceil(r.length/110)},(_,i)=>at(r,i*110))):[];
  let highest=0;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const p={x:(x+.5)*cell,y:(y+.5)*cell};
    let value=0;
    if(mode==="damage")value=s.ops.heat.damage[x+":"+y]||0;
    else if(mode==="production"){
      for(const b of farms){const d=dist(b,p);if(d<410)value+=b.production*(1-d/410);}
    }else{
      let total=0,efficient=0;
      for(const t of guns){
        const d=dist(t,p);
        if(d<t.range){
          const falloff=.5+.5*(1-d/t.range);
          total+=t.dps*falloff;efficient+=t.dps*falloff/Math.max(40,t.paid)*(grid.nodes.get(t.site)?.efficiency||.65);
        }
      }
      if(mode==="coverage")value=total;
      else if(mode==="efficiency")value=efficient;
      else if(mode==="weak"){
        let gap=Infinity;for(const q of paths)gap=Math.min(gap,dist(p,q));
        if(gap<250)value=(1-gap/250)*(50/(1+total/22)+(s.ops.heat.weak[x+":"+y]||0)*.2);
      }
    }
    values[y*cols+x]=value;highest=Math.max(highest,value);
  }
  return {values,cols,rows,highest,cell};
}
export function drawHeatmap(c,s,mode,now){
  if(!mode||mode==="none")return;
  const topology=s.buildings.map(b=>b.uid+":"+b.lv+":"+b.on+":"+b.outage).join(",")+"|"+s.ops.terrain.length+"|"+s.players.map(p=>[p.role,p.tech,p.loadout?.mod,p.mod.damage,p.mod.rate]).join(";");
  let record=cache.get(s);
  if(!record||record.mode!==mode||record.topology!==topology||s.clock!==record.tick&&now-record.at>850){
    const grid=heatGrid(s,mode),canvas=document.createElement("canvas");
    canvas.width=grid.cols;canvas.height=grid.rows;
    const cx=canvas.getContext("2d"),im=cx.createImageData(canvas.width,canvas.height);
    for(const [i,v] of grid.values.entries()){
      const f=grid.highest?Math.sqrt(v/grid.highest):0,[r,g,b]=color(f,mode);
      const j=i*4;im.data[j]=r;im.data[j+1]=g;im.data[j+2]=b;im.data[j+3]=Math.round(f*204);
    }
    cx.putImageData(im,0,0);
    record={mode,canvas,topology,at:now,tick:s.clock};cache.set(s,record);
  }
  c.save();c.globalAlpha=.82;c.imageSmoothingEnabled=true;
  c.drawImage(record.canvas,0,0,mapFor(s).width,mapFor(s).height);c.restore();
}
