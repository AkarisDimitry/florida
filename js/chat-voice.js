import { esc, toast } from "./util.js";
import { clock } from "./media.js";
import { icon } from "./icons.js";

export function voiceHtml(url, seconds) {
  return `<div class="chat-audio voice" data-duration="${Number(seconds)||0}">
    <audio hidden preload="none" src="${esc(url)}"></audio>
    <button type="button" data-voice="play" aria-label="Reproducir audio">${icon("play",18)}</button>
    <label><canvas width="224" height="56" aria-hidden="true"></canvas>
      <input type="range" min="0" max="1000" value="0" aria-label="Posición del audio"></label>
    <small>${clock(seconds||0)}</small>
    <button type="button" data-voice="rate" aria-label="Cambiar velocidad">1×</button></div>`;
}
const waves = new WeakMap();
async function waveform(audio) {
  if (waves.has(audio) || !window.OfflineAudioContext) return;
  waves.set(audio,null);
  try {
    const response = await fetch(audio.src);
    if (!response.ok) return;
    const context = new OfflineAudioContext(1,1,16000);
    const decoded = await context.decodeAudioData(await response.arrayBuffer());
    if (!audio.isConnected) return;
    const samples = decoded.getChannelData(0), n = 40;
    const peaks = Array.from({length:n},(_,i) => {
      let peak=0;
      for (let j=Math.floor(i*samples.length/n);j<(i+1)*samples.length/n;j+=3) peak=Math.max(peak,Math.abs(samples[j]));
      return Math.sqrt(peak);
    });
    const max = Math.max(...peaks,.01);
    waves.set(audio,peaks.map((v)=>v/max));
    paint(audio);
  } catch { /* Si el códec no admite decodificación manual, sigue siendo posible escuchar y avanzar. */ }
}
const duration = (audio) => Number.isFinite(audio.duration) ? audio.duration : Number(audio.closest(".voice").dataset.duration);
function paint(audio) {
  const box = audio.closest(".voice");
  if (!box) return;
  const ratio = audio.currentTime / (duration(audio)||1);
  const btn = box.querySelector('[data-voice="play"]');
  const playing = !audio.paused;
  if (btn.dataset.playing !== String(playing)) {
    btn.dataset.playing = playing;
    btn.innerHTML = icon(playing?"pause":"play",18);
    btn.setAttribute("aria-label",playing?"Pausar audio":"Reproducir audio");
  }
  box.querySelector("input").value = ratio*1000;
  box.querySelector("small").textContent = clock(Math.floor(audio.currentTime || duration(audio)));
  const canvas = box.querySelector("canvas"), ctx = canvas.getContext("2d");
  ctx.clearRect(0,0,224,56);
  ctx.fillStyle = getComputedStyle(box).color;
  const peaks = waves.get(audio);
  if (peaks) peaks.forEach((v,i) => {
    const h = Math.max(5,52*v);
    ctx.globalAlpha = i/peaks.length<ratio ? 1 : .38;
    ctx.fillRect(i*5.6,(56-h)/2,3.8,h);
  });
  else {
    ctx.globalAlpha=.3; ctx.fillRect(0,25,224,6);
    ctx.globalAlpha=1; ctx.fillRect(0,25,224*ratio,6);
  }
}
export function initVoice(root) {
  root.addEventListener("click",async (event) => {
    const button=event.target.closest("[data-voice]");
    if (!button) return;
    const audio=button.closest(".voice").querySelector("audio");
    if (button.dataset.voice==="rate") {
      audio.playbackRate = audio.playbackRate===1 ? 1.5 : audio.playbackRate===1.5 ? 2 : 1;
      button.textContent=audio.playbackRate+"×";
    } else if (audio.paused) {
      for (const other of root.querySelectorAll("audio")) if (other!==audio) other.pause();
      try { await audio.play(); waveform(audio); }
      catch { toast("No se pudo reproducir. Revisá la conexión."); }
    } else audio.pause();
  });
  for (const type of ["play","pause","timeupdate","ended","loadedmetadata"]) {
    root.addEventListener(type,(e) => { if (e.target.matches(".voice audio")) paint(e.target); },true);
  }
  root.addEventListener("input",(e) => {
    if (!e.target.matches(".voice input")) return;
    const audio=e.target.closest(".voice").querySelector("audio");
    audio.currentTime=duration(audio)*Number(e.target.value)/1000;
    paint(audio);
  });
}
export const canDictate = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
let recognition;
export function stopDictation(cancel=false) {
  if (!recognition) return;
  const current = recognition;
  recognition=null;
  if (cancel) current.abort();
  else current.stop();
}
export function dictate(button,transcribe) {
  if (recognition) return stopDictation();
  if (!confirm("El navegador puede enviar tu voz a su servicio de reconocimiento. ¿Transcribir desde ahora? Podés revisar el texto antes de enviar.")) return;
  try {
    const recognizer = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    recognizer.lang = "es-AR";
    recognizer.continuous = true;
    recognizer.interimResults = true;
    recognizer.onresult = (e) => {
      if (recognition!==recognizer) return;
      // Conservar también la última frase si se pulsa Parar antes de la pausa natural.
      transcribe(Array.from(e.results, (r) => r[0].transcript.trim()).join(" "));
    };
    recognizer.onerror = () => { if (recognition===recognizer) toast("No se pudo transcribir. La nota de voz sigue grabándose."); };
    recognizer.onend = () => {
      if (recognition===recognizer) recognition=null;
      button.textContent="Transcribir";
    };
    recognizer.start();
    recognition=recognizer;
    button.textContent="Detener texto";
  } catch { toast("La transcripción no está disponible en este navegador."); }
}
