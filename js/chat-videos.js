// Reels de Instagram, Shorts y vídeos de YouTube y TikTok dentro del chat. En la lista solo hay una tarjeta ligera: el reproductor
// (de la propia red) se carga al tocarla, así no gasta datos ni memoria mientras se lee.
import { esc } from "./util.js";
import { icon } from "./icons.js";

const URLS = /https?:\/\/[^\s<>"']+/g;

export function parseVideo(raw) {
  let url;
  try {
    url = new URL(String(raw).replace(/[.,;:!?)\]]+$/, ""));
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
  const path = url.pathname;
  let m;
  if (host === "instagram.com") {
    if (!(m = /^\/(?:[\w.]+\/)?(reel|reels|p|tv)\/([\w-]{5,})/.exec(path))) return null;
    const kind = m[1] === "reels" ? "reel" : m[1];
    return { net: "instagram", id: m[2], name: kind === "p" ? "Publicación de Instagram" : "Reel de Instagram", url: `https://www.instagram.com/${kind}/${m[2]}/`, embed: `https://www.instagram.com/${kind}/${m[2]}/embed`, tall: true };
  }
  if (host === "youtube.com" || host === "youtu.be") {
    const short = /^\/shorts\/([\w-]{11})/.exec(path);
    const id = short?.[1] ?? (host === "youtu.be" ? /^\/([\w-]{11})/.exec(path)?.[1] : path === "/watch" ? url.searchParams.get("v") : /^\/(?:live|embed)\/([\w-]{11})/.exec(path)?.[1]);
    if (!/^[\w-]{11}$/.test(id ?? "")) return null;
    return { net: "youtube", id, name: short ? "Short de YouTube" : "Vídeo de YouTube", url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`, embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`, poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, tall: Boolean(short) };
  }
  if (host === "tiktok.com") {
    if (!(m = /^\/@[\w.-]+\/video\/(\d{8,})/.exec(path))) return null;
    return { net: "tiktok", id: m[1], name: "Vídeo de TikTok", url: url.origin + path, embed: `https://www.tiktok.com/player/v1/${m[1]}?autoplay=1`, tall: true };
  }
  return null;
}

// El primer enlace de vídeo de un texto.
export function videoOf(text) {
  for (const found of String(text ?? "").match(URLS) ?? []) {
    const video = parseVideo(found);
    if (video) return { ...video, raw: found };
  }
  return null;
}

export const videoCard = (v) => `<button type="button" class="video-card net-${v.net} ${v.tall ? "tall" : ""}" data-chat="video" data-id="${esc(v.url)}" aria-label="Ver: ${esc(v.name)}">
  ${v.poster ? `<img src="${esc(v.poster)}" alt="" loading="lazy" decoding="async">` : ""}
  <span class="video-play" aria-hidden="true">${icon("play", 26)}</span><span class="video-name">${esc(v.name)}</span></button>`;

export const playerHtml = (v) => `<div class="video-player ${v.tall ? "tall" : ""}">
    <iframe src="${esc(v.embed)}" title="${esc(v.name)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
  </div>
  <p class="video-open"><a class="btn small ghost" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Abrir en ${v.net === "youtube" ? "YouTube" : v.net === "tiktok" ? "TikTok" : "Instagram"}</a></p>`;
