// Original synthesised soundtrack and short cues. No external media downloads.
const MELODIES={
 home:[57,60,64,67,65,64,60,62,57,60,64,69,67,64,62,60],
 world:[60,64,67,69,67,64,62,64,65,69,72,74,72,69,67,64],
 battle:[57,57,60,64,57,57,62,65,55,55,59,62,55,55,60,64]
};
const frequency=note=>440*2**((note-69)/12);
export function createSound(uid){
 let ctx=null,master=null,muted=false,mode='home',beat=0,next=0,noise=null,lastEvent=-1,lastBattle=null;
 try{muted=localStorage.getItem('viaje.field-league.sound.'+uid)==='off';}catch{}
 function unlock(){if(!ctx){try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;ctx=new Audio();master=ctx.createGain();master.gain.value=muted?0:.18;master.connect(ctx.destination);noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.2),ctx.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;}catch{return;}}if(ctx.state==='suspended')ctx.resume().catch(()=>{});}
 function tone(note,duration,at,volume=.22,type='triangle',slide=null){
  if(!ctx||!master||muted)return;const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=type;osc.frequency.setValueAtTime(frequency(note),at);
  if(slide!==null)osc.frequency.exponentialRampToValueAtTime(frequency(slide),at+duration);
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(volume,at+.009);gain.gain.exponentialRampToValueAtTime(.001,at+duration);osc.connect(gain);gain.connect(master);osc.start(at);osc.stop(at+duration+.02);
 }
 function burst(at,volume=.18,duration=.08){if(!ctx||!noise||muted)return;const src=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();src.buffer=noise;filter.type='lowpass';filter.frequency.value=1600;gain.gain.setValueAtTime(volume,at);gain.gain.exponentialRampToValueAtTime(.001,at+duration);src.connect(filter);filter.connect(gain);gain.connect(master);src.start(at);src.stop(at+duration);}
 function cue(kind,element=1){if(!ctx||muted)return;const at=ctx.currentTime+.005;if(kind==='hit'){burst(at,.3,.09);tone(43,.12,at,.22,'square',30);}
 else if(kind==='cast'){tone(55+element,.16,at,.15,'triangle',65+element);}
 else if(kind==='field'){tone(48,.22,at,.20,'sine',72);burst(at,.13,.14);}
 else if(kind==='powerup'||kind==='capture'||kind==='success'){for(let i=0;i<3;i++)tone([60,64,72][i],.13,at+i*.07,.18);}
 else if(kind==='dodge')burst(at,.12,.05);
 else if(kind==='switch')tone(60,.12,at,.16,'triangle',72);
 else if(kind==='failure')tone(55,.2,at,.16,'triangle',43);
 else tone(72,.06,at,.12,'triangle');
 }
 function update(screen,battle){if(!ctx||muted||ctx.state!=='running'||document.hidden)return;const t=ctx.currentTime;
  if(mode!==screen){mode=screen;beat=0;next=t+.05;}
  const melody=MELODIES[screen]||MELODIES.home,interval=screen==='battle'?.19:.32;
  if(next<t-.5)next=t+.04;
  while(next<t+.12){const note=melody[beat%melody.length];tone(note,interval*.8,next,.105,'triangle');if(beat%4===0)tone(note-24,interval*2.5,next,.13,'sine');if(screen==='battle'&&beat%2===0)burst(next,.05,.035);beat++;next+=interval;}
  if(battle!==lastBattle){lastBattle=battle;lastEvent=-1;}
  if(battle){for(const event of battle.events){if(event.t<=lastEvent)continue;if(['hit','cast','field','powerup','dodge','switch'].includes(event.type))cue(event.type,event.element);}lastEvent=battle.time;}
 }
 return {unlock,cue,update,toggle(){unlock();muted=!muted;if(master)master.gain.value=muted?0:.18;try{localStorage.setItem('viaje.field-league.sound.'+uid,muted?'off':'on');}catch{}return muted;},get muted(){return muted;},close(){ctx?.close().catch(()=>{});}};
}
