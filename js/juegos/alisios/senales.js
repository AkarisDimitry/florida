// La misma geometría se anima en Canvas y en las fichas HTML.
export const shapes={
  wind:"M2 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3",
  water:"M12 2C10 7 5 11 5 15a7 7 0 0 0 14 0C19 11 14 7 12 2ZM9 15q0 3 3 3",
  food:"M12 22V9M12 9Q6 6 12 1Q18 6 12 9ZM12 14Q5 15 5 8Q12 8 12 14ZM12 20Q5 21 5 14Q12 14 12 20ZM12 14Q19 15 19 8Q12 8 12 14ZM12 20Q19 21 19 14Q12 14 12 20Z",
  clean:"M21 3C5 4 4 9 6 18C16 21 20 13 21 3ZM3 21l12-12",
  acid:"M8 2h8M10 2v6L3 20q-1 2 2 2h14q3 0 2-2L14 8V2M7 14h10",
  spark:"M14 1L3 14h7L9 23l12-13h-8Z",
  cash:"M12 2l9 5v10l-9 5-9-5V7ZM12 7l4 3v4l-4 3-4-3v-4Z",
  life:"M12 2L3 6v6q1 6 9 10q8-4 9-10V6ZM12 8v8M8 12h8",
  shield:"M12 2L3 6v6q1 6 9 10q8-4 9-10V6ZM7 10l5 3 5-3M7 14l5 3 5-3",
  immune:"M12 2L3 6v6q1 6 9 10q8-4 9-10V6ZM8 9l8 8M16 9l-8 8",
  resist:"M12 2L3 6v6q1 6 9 10q8-4 9-10V6ZM7 13h10M12 9v8",
  reflect:"M5 18l8-10M10 8h3v4M14 18l5-5M19 13v4M3 5l18 0",
  air:"M12 2L9 10 2 16l1 3 9-3 9 3 1-3-7-6-3-8ZM12 16v5M8 21h8",
  scope:"M12 2v5M12 17v5M2 12h5M17 12h5M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  swarm:"M5 3l3 3-3 3-3-3ZM15 3l3 3-3 3-3-3ZM10 10l3 3-3 3-3-3ZM20 10l3 3-3 3-3-3ZM5 17l3 3-3 3-3-3ZM15 17l3 3-3 3-3-3Z",
  switch:"M3 7h14l-4-4M17 7l-4 4M21 17H7l4-4M7 17l4 4",
  focus:"M7 2H2v5M17 2h5v5M22 17v5h-5M2 17v5h5M7 12a5 5 0 1 0 10 0 5 5 0 0 0-10 0Z",
  burst:"M2 20l9-9M5 22l9-9M9 9l6-6M12 10l6-6M15 12l6-6M18 15l4-4",
  blast:"M12 2l3 6 6-3-3 6 5 3-6 2 2 6-7-4-5 4 1-6-6-2 6-3-2-6 5 3Z",
  pulse:"M2 12h4l2-6 4 12 3-12 3 6h4",
  boost:"M4 17l8-8 8 8M4 10l8-8 8 8M12 13v9",
  speed:"M2 4l9 8-9 8M12 4l9 8-9 8",
  pierce:"M3 12h18M14 5l7 7-7 7M6 3v18M11 3v18",
  radar:"M12 22V11M8 22h8M12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 15a9 9 0 1 1 12 0M3 5l3 3",
  execute:"M6 3l15 15M3 6l15 15M13 3l-3 5M21 11l-5 3M3 21l7-7",
  root:"M12 1v22M12 8L4 3M12 11l8-6M12 15l-8 5M12 19l7 3M3 3l1 4M20 5l1-3",
  range:"M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM12 11v2M2 12h4M18 12h4M12 2v4M12 18v4",
  combo:"M9 8l3-3a5 5 0 0 1 7 7l-4 4M15 16l-3 3a5 5 0 0 1-7-7l4-4M9 15l6-6",
  flag:"M5 22V3c6-4 8 4 15 0v11c-6 4-9-4-15 0",
  height:"M2 21h20L15 8l-3 5-3-9ZM9 4l2 4-2 3-2-3M15 8l2 4-2 2-2-2",
  gear:"M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z",
  network:"M5 4h14M5 4L3 19h18L19 4M5 4l7 8 7-8M3 19l9-7 9 7M12 12v7M12 4V1",
  faction:"M12 2l9 6-3 12H6L3 8ZM12 2v18M3 8l18 0M6 20l6-12 6 12",
  captain:"M12 3a5 5 0 1 1-5 5 5 5 0 0 1 5-5ZM3 22v-2a9 9 0 0 1 18 0v2M4 3l-1-2M20 3l1-2",
  prototype:"M12 2l10 10-10 10L2 12ZM12 6l6 6-6 6-6-6ZM12 10v4M10 12h4",
  clock:"M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM12 6v6l5 3",
  storage:"M3 5l9-3 9 3v14l-9 3-9-3ZM3 5l9 3 9-3M12 8v14M7 13h2M15 13h2",
  pipe:"M2 7h8v4h4V5h8v10h-7v4H2ZM5 7v12M19 5v10",
  cold:"M12 1v22M2 6l20 12M2 18L22 6M8 3l4 4 4-4M8 21l4-4 4 4M3 10l4-1 1-4M21 14l-4 1-1 4",
  crown:"M2 6l5 5 5-8 5 8 5-5-3 14H5ZM5 16h14",
  route:"M3 20h7v-6H4V4h15v9h-4v7h7M19 4l2-2M19 4l2 2",
  night:"M17 2a10 10 0 1 0 5 14A10 10 0 0 1 17 2ZM19 2v5M16 4h6",
  vortex:"M12 11a2 2 0 1 1 2 2M14 13a5 5 0 1 1-2-8M12 5a9 9 0 1 1-8 13M4 18a11 11 0 0 0 19-8",
  repair:"M8 3a5 5 0 0 0 5 7l9 9-3 3-9-9a5 5 0 0 1-7-5l4 2 3-3Z",
  jam:"M12 2l10 19H2ZM12 8v5M12 17h.01",
  pause:"M7 4v16M17 4v16",
  crown2:"M3 6l5 5 4-8 4 8 5-5-2 13H5Z",
  check:"M3 12l6 6L21 6",
  arrow:"M3 12h18M14 5l7 7-7 7"
};
const paths=new Map();
const glowMotion=new Set(["boost","scope","cold","air","blast","shield","network","gear","vortex","combo","faction","prototype","spark","clock"]);
export function signalIcon(k,color="#e7d4a1",label="",size=22,anim=true){
  const path=shapes[k]||shapes.flag;
  return '<span class="al-signal-icon'+(anim?' motion':'')+(glowMotion.has(k)?' orbit':'')+'" style="--signal:'+color+';--is:'+size+'px"'+
    (label?' role="img" aria-label="'+label.replaceAll('"',"&quot;")+'" title="'+label.replaceAll('"',"&quot;")+'"':' aria-hidden="true"')+
    '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg></span>';
}
export function drawSignal(c,k,x,y,size,color,t=0,style="normal"){
  if(!paths.has(k))paths.set(k,new Path2D(shapes[k]||shapes.flag));
  const isWarning=style==="warning",plain=style==="plain",pulse=isWarning?.82+.18*Math.sin(t*7):.94+.06*Math.sin(t*3);
  c.save();c.translate(x,y);c.scale(size/24,size/24);c.globalAlpha*=pulse;
  if(!plain){
    c.beginPath();c.arc(0,0,13,0,Math.PI*2);c.fillStyle=isWarning?"#462316e8":"#122b35e4";c.fill();
    c.lineWidth=1.6;c.strokeStyle=color;c.stroke();
    if(isWarning){c.beginPath();c.arc(0,0,15,0,Math.PI*1.18);c.strokeStyle="#ffdd91";c.lineWidth=1.1;c.rotate(t*.8);c.stroke();c.rotate(-t*.8);}
  }
  c.translate(-10,-10);c.scale(20/24,20/24);c.lineWidth=plain?2.4:1.9;c.lineCap="round";c.lineJoin="round";
  c.strokeStyle=color;c.stroke(paths.get(k));
  if(k==="scope"||k==="blast"||k==="cold"||k==="boost"){
    const f=(t*.9)%1;
    c.globalAlpha*=1-f;c.beginPath();c.arc(12,12,3+f*10,0,Math.PI*2);c.stroke();
  }
  c.restore();
}
