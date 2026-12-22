import {markTime} from "./motor.js";
import {installationStats,towerMetrics} from "./registro-torres.js";

// La posición vertical es relativa al máximo de cada magnitud. Los indicadores muestran unidades originales.
const metrics=[
  ["Puntos","flag","#ffce68"],["Bajas","kills","#ff827b"],["Chatarra","cash","#da9eff"],
  ["Agua","water","#63d8ff"],["Alimento","food","#b2ec65"],["Pureza","clean","#47ecc0"],["Núcleo","life","#ff9f55"]
];
export function timeline(s){
  const rows=s.history.slice();
  if(rows.at(-1)?.[0]===s.clock)rows.pop();
  rows.push([s.clock,s.score,s.kills,s.players.reduce((n,p)=>n+p.cash,0),s.water,s.food,s.clean,s.life]);
  const total=rows.at(-1)[0];
  return {rows,total,series:metrics.map(([name,glyph,color],i)=>{
    const peak=Math.max(0,...rows.map(r=>r[i+1]));
    const points=rows.map(r=>[r[0]/(total||1)*100,100-100*r[i+1]/(peak||1)]);
    return {name,glyph,color,peak,points,unit:i===5?"%":""};
  })};
}
const number=n=>n.toLocaleString("es-AR",{maximumFractionDigits:2});
function renderGraph({rows,total,series,start=0},icon,help,title="Tiempo de combate"){
  const span=total-start;
  const grid=[0,25,50,75,100];
  const body=`<div class="al-plot-heading"><b>${title}</b><output></output></div>
    <div class="al-plot">
    ${grid.map(v=>`<i style="bottom:${v}%"><span>${v}%</span></i>`).join("")}
    ${grid.map(v=>`<small style="left:${v}%">${markTime(Math.round(start+span*v/100))}</small>`).join("")}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Evolución en relación al máximo de cada serie">
    ${series.map(({color,points},i)=>`<polyline stroke="${color}" fill="none" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke" stroke-dasharray="${["none","6 3","none","none","10 3","none","3 4"][i%7]}" points="${points.map(([x,y])=>x.toFixed(3)+","+y.toFixed(3)).join(" ")}"/>`).join("")}</svg>
    <em></em>${series.map(m=>`<b style="background:${m.color}"></b>`).join("")}</div>
    <input type="range" aria-label="Instante de la partida" min="0" max="${rows.length-1}" value="${rows.length-1}">
    <div class="al-legend">${series.map(({name,glyph,color,peak})=>`<button type="button" style="--tone:${color}" aria-pressed="true">
      ${icon(glyph,23)}<span>${name}<strong></strong><small>Máx. ${number(peak)}</small></span></button>`).join("")}</div>
    <p>${help} Cada línea alcanza el 100 % en su propio máximo. Tocá un indicador para ocultarlo.</p>`;
  function mount(root){
    const plot=root.querySelector(".al-plot"),slider=root.querySelector("input");
    const labels=root.querySelectorAll(".al-legend button"),dots=plot.querySelectorAll("b"),paths=plot.querySelectorAll("polyline");
    function update(j){
      const row=rows[j],time=markTime(row[0]);
      root.querySelector("output").textContent=time+" / "+markTime(total);
      slider.value=j;slider.setAttribute("aria-valuetext",time);
      plot.querySelector("em").style.left=series[0].points[j][0]+"%";
      labels.forEach((button,i)=>{
        const [x,y]=series[i].points[j];
        dots[i].style.left=x+"%";dots[i].style.top=y+"%";
        button.querySelector("strong").textContent=number(Math.round(row[i+1]*100)/100)+(series[i].unit||"");
      });
    }
    slider.oninput=()=>update(Number(slider.value));
    plot.onpointerdown=plot.onpointermove=e=>{
      if(e.type==="pointermove"&&e.pointerType==="touch"&&!e.buttons)return;
      const box=plot.getBoundingClientRect(),t=start+(e.clientX-box.left)*span/box.width;
      update(rows.reduce((best,r,i)=>Math.abs(r[0]-t)<Math.abs(rows[best][0]-t)?i:best,0));
    };
    labels.forEach((button,i)=>button.onclick=()=>{
      const on=button.getAttribute("aria-pressed")==="true";
      button.setAttribute("aria-pressed",String(!on));
      dots[i].style.display=paths[i].style.display=on?"none":"";
    });
    update(rows.length-1);
  }
  return {body,mount};
}

export function statistics(s,icon){
  return renderGraph(timeline(s),icon,(s.clock?"Deslizá sobre el gráfico para ver los valores.":"Los datos se registran desde la primera oleada.")+
    (s.players.length>1?" La chatarra es la suma del equipo.":""));
}
const meterGlyph={damage:"spark",kills:"kills",units:"kills",shots:"wind",scrap:"cash",water:"water",food:"food",
  pure:"clean",shield:"spark",resisted:"life",waterUsed:"water",foodUsed:"food"};
function recordGraph(s,b,primary=false){
  const data=installationStats(s,b,primary),work=b.work;
  const wanted=work!=null?work===0?["water","scrap"]:work===1?["food","waterUsed","scrap"]:["pure","waterUsed","foodUsed"]:
    ["damage","kills","units","shots","scrap","shield","resisted","water","food"];
  const indices=wanted.map(key=>towerMetrics.findIndex(m=>m.key===key)).filter(i=>i>=0);
  const rows=data.series.map(row=>[row[0],...indices.map(i=>row[i+1])]),total=s.clock,start=data.first;
  const series=indices.map((index,i)=>{
    const value=towerMetrics[index],peak=Math.max(0,...rows.map(row=>row[i+1]));
    return {...value,glyph:meterGlyph[value.key],peak,points:rows.map(row=>[
      (row[0]-start)/Math.max(1,total-start)*100,100-100*row[i+1]/Math.max(1,peak)])};
  });
  return {...data,rows,total,start,series};
}
export function towerStatistics(s,b,icon,primary=false){
  const graph=recordGraph(s,b,primary);
  return renderGraph(graph,icon,"Datos acumulados desde la instalación. Los golpes de escudo, las resistencias, las bajas y la cosecha se atribuyen a su arma o infraestructura.",
    primary?"Cabezal seleccionado":"Evolución de la instalación");
}
export function towerPreviewStats(s,b){
  const {totals,series}=recordGraph(s,b,false);
  const primary=b.work===0?"water":b.work===1?"food":b.work===2?"pure":"damage";
  const wanted=b.work!=null?[primary,b.work===1?"waterUsed":"scrap"]:["damage","kills","scrap"];
  const items=wanted.map(key=>{
    const i=towerMetrics.findIndex(m=>m.key===key),m=towerMetrics[i];
    return {m,value:totals[i]||0};
  });
  const shown=series.filter(m=>wanted.includes(m.key));
  const paths=shown.map(m=>'<polyline fill="none" stroke="'+m.color+'" stroke-width="1.65" vector-effect="non-scaling-stroke" points="'+m.points.map(p=>p.map(v=>v.toFixed(2)).join(",")).join(" ")+'"/>').join("");
  return '<div class="al-tower-telemetry"><div class="al-telemetry-values">'+items.map(({m,value})=>
    '<span style="--tone:'+m.color+'"><small>'+m.name+'</small><b>'+number(Math.round(value))+m.unit+'</b></span>').join("")+
    '</div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Historial de la instalación">'+paths+'</svg></div>';
}
