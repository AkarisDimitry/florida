// Tiras compartidas de 32 cuadros. Se dibujan una sola vez, a 2×, sin peticiones de red.
const tau=Math.PI*2,frames=32,cache=[];
export function strip(k){
  if(cache[k])return cache[k];
  const sheet=document.createElement("canvas");sheet.width=64*frames;sheet.height=64;
  const c=sheet.getContext("2d");
  const colors=["#ff6451","#ffbd46","#30bcff","#ffdf68","#6dea9a"];
  for(let j=0;j<frames;j++){
    const a=tau*j/frames,b=Math.sin(a),d=Math.cos(a),col=colors[k];
    c.save();c.translate(32+64*j,32);
    c.lineWidth=3;c.lineJoin=c.lineCap="round";
    const stroke=(path,color,width=3)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(path));};
    const fill=(path,color)=>{c.fillStyle=color;c.fill(new Path2D(path));};
    const dot=(x,y,r,color)=>{c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();};
    c.save();
    if(k===0){
      c.scale(1+.055*b,1+.055*b);
      const heart="M0 23 C-46 -7 -17 -35 0 -16 C17 -35 46 -7 0 23Z";
      fill(heart,col);stroke(heart,"#ffbf99");
      stroke("M-19 0H-9L-5 -9L1 9L6 -3L9 0H18","#fff",4);
    }else if(k===1){
      c.rotate(a);
      for(let n=0;n<8;n++){c.rotate(tau/8);c.fillStyle=col;c.fillRect(-5,-27,10,11);}
      dot(0,0,21,col);dot(0,0,14,"#ad5726");dot(0,0,11,"#ffe5a0");dot(0,0,7,"#29343c");
      stroke("M-18 0Q-17 -17 1 -18","#fffece",4);
    }else if(k===2){
      const drop="M0 -27 C-7 -14 -20 -4 -20 7 A20 20 0 0 0 20 7 C20 -4 7 -14 0 -27Z";
      fill(drop,"#2573da");c.save();c.clip(new Path2D(drop));
      fill(`M-23 4 Q-13 ${b*15} 0 3 T23 4 V28H-23Z`,col);c.restore();
      stroke(drop,"#a4faff");stroke("M-12 5 Q-14 12 -7 16","#fff",5);
    }else if(k===3){
      c.rotate(b*.12+.36);
      stroke("M0 -14V28",col,4);
      for(let n=0;n<7;n++){
        const side=n%2?1:-1;
        c.fillStyle=n%2?"#ffa62f":col;
        c.beginPath();c.ellipse(n===6?0:9*side,13-n*5.7-(n===6?4:0),5,10,n===6?0:-side*.86,0,tau);c.fill();
      }
    }else{
      c.rotate(.1*b);
      fill("M-18 18 Q-32 -13 1 -15 Q17 -17 23 -25 Q28 20 -9 22Z",col);
      stroke("M-22 25L10 -8M-5 7L-7 -6M-5 7L9 8","#077e64",4);
      stroke("M-24 -18H-10 M-17 -25V-11","#fff",4);
    }
    c.restore();
    c.translate(23*d,-22*b);c.rotate(a);
    fill("M-6 0L-1 -2L0 -7L2 -1L6 0L1 2L0 7L-2 1Z","#fffce0");
    c.restore();
  }
  return cache[k]=sheet.toDataURL();
}
const moods=[
  [0,5,0,2,1,0,4,3,0,2,0],
  [6,7,5,3,8,3,1,3,9,5,3],
  [11,6,12,13,10,14,12,8,10,1,3],
  [15,16,17,16,18,4,19,9,4,1,0],
];
const times=[.34,.74,1.16,1.7,1.94,2.72,3.32,4.1,5.2,5.45,6.5];
export const position=i=> (i%5)*25+"% "+Math.floor(i/5)*100/3+"%";
export function animateRadio(root,s,now){
  const face=root.querySelector(".al-radio .al-face");
  if(!face)return;
  if(face._n!==s.radio.n){face._n=s.radio.n;face._since=now;}
  const seconds=(now-face._since)*.001;
  const mood=seconds<6.5?s.radio.mood:s.life<35?2:s.phase==="plan"?0:s.enemies.some(e=>e.boss!=null)?2:1;
  const i=times.findIndex(t=>seconds%6.5<t),frame=moods[mood][i];
  if(face._frame===frame)return;
  face._frame=frame;
  const [a,b]=face.children;
  const next=a.style.opacity==="1"?b:a;
  next.style.backgroundPosition=position(frame);
  next.style.opacity="1";(next===b?a:b).style.opacity="0";
}
