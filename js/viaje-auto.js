// Criterios compartidos por el chat, las historias y el libro. Los EXIF son horas de cámara.
import { distKm, buildTracks } from "./recorrido.js";

const florida = new Intl.DateTimeFormat("sv-SE", {
  timeZone:"America/New_York", year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23",
});
export function localStamp(iso) {
  const d = new Date(iso);
  return Number.isFinite(+d) ? florida.format(d).replace(" ","T") : "";
}
export const photoStamp = (p) => p.taken_at?.slice(0,16) || localStamp(p.created_at);
const shift = (day,n) => new Date(Date.parse(day+"T12:00Z")+86400000*n).toISOString().slice(0,10);
export function lastNight(now=Date.now()) {
  const t = localStamp(now);
  return shift(t.slice(0,10), Number(t.slice(11,13))>=22 ? 0 : -1);
}
const fold = (s) => String(s||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
const pad = (n) => String(n).padStart(2,"0");
const weekdays = ["domingo","lunes","martes","miercoles","jueves","viernes","sabado"];
const categories = [
  ["comida",/\b(?:cenar|cena|comer|almorzar|almuerzo|desayun\w*|pizza|restaurant\w*|cafe|meriend\w*)\b/],
  ["transporte",/\b(?:vuelo|tren|auto|uber|aeropuerto|bus|taxi|ferry)\b/],
  ["alojamiento",/\b(?:hotel|check[ -]?in|airbnb|alojamiento)\b/],
  ["ocio",/\b(?:disney\w*|universal|playa|parque|cine|show|fiesta|piscina|compras|concierto)\b/],
  ["visita",/\b(?:visit\w*|tour|museo|excursion|paseo|vamos)\b/],
];
export function planFromChat(message, activities=[]) {
  const body = message.body.trim(), plain = fold(body);
  const origin = localStamp(message.created_at || Date.now()).slice(0,10);
  const iso = plain.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  const date = iso ? [iso[0],iso[3],iso[2],iso[1]] : plain.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/);
  const named = weekdays.findIndex((name)=>new RegExp("\\b"+name+"\\b").test(plain));
  let day = origin;
  if (date) {
    let year = date[3] ? (date[3].length===2 ? "20" : "")+date[3] : origin.slice(0,4);
    const md=pad(date[2])+"-"+pad(date[1]);
    if (!date[3] && md<origin.slice(5)) year=String(Number(year)+1);
    const candidate = year+"-"+md;
    if (Number.isFinite(Date.parse(candidate)) && shift(candidate,0)===candidate) day=candidate;
  } else if (/\bpasado manana\b/.test(plain)) day=shift(origin,2);
  else if (/\bmanana\b/.test(plain.replace(/(?:por|de|en) la manana/g,""))) day=shift(origin,1);
  else if (named>=0) day=shift(origin,(named-new Date(origin+"T12:00Z").getUTCDay()+7)%7 || 7);
  const time = (date ? plain.replace(date[0],"") : plain).match(/(?:\b(?:a (?:la|las)|tipo|desde|sobre las)\s+|\b(?=\d{1,2}(?::\d{2}|\s*(?:am|pm|hs?)\b)))([01]?\d|2[0-3])(?::([0-5]\d))?(?!:)\s*(am|pm|hs?)?\b/);
  let start_time="";
  if (time) {
    let hour=Number(time[1]);
    if (time[3]==="am" && hour===12) hour=0;
    else if (hour<12 && (time[3]==="pm" || (!time[3] && /de la (?:tarde|noche)|\bcena(?:r)?\b/.test(plain)))) hour+=12;
    start_time=pad(hour)+":"+(time[2]||"00");
  }
  // Separar la fecha explícita antes de buscar el lugar evita "parque el 23/12".
  const description=date ? body.replace(new RegExp("(?:\\bel\\s+)?"+date[0],"i"),"").replace(/\s+/g," ").trim() : body;
  const placeMatch=description.match(/(?:\b(?:vamos|ir|vamos todos|visitar|vayamos|llegamos|cenar|comer) a(?:l)?|\ben(?: el| la)?)\s+(.+?)(?=\s+(?:a las?|desde|hoy|mañana|el (?:lunes|martes|miércoles|jueves|viernes|sábado|domingo)|tipo|sobre las|\d+[:/])\b|[?!¿¡,.\n]|$)/iu);
  let place=placeMatch?.[1].trim() || "";
  if (/^(las?|el)\s*\d/i.test(place)) place="";
  const known = place && activities.find((a)=>a.place && fold(a.place)===fold(place) && located(a));
  const title=description.replace(/^[¿¡\s]+|[?!\s]+$/gu,"").replace(/^(?:(?:pasado )?mañana|hoy|el (?:lunes|martes|miércoles|jueves|viernes|sábado|domingo))[, ]+/iu,"")
    .replace(/\s+(?:a las?|tipo|desde|sobre las)\s+\d{1,2}(?::\d\d)?\s*(?:am|pm|hs?)?(?: de la (?:mañana|noche|tarde))?/iu,"").trim() || body;
  return {day,start_time,title:(place && /^(?:vamos|ir|vayamos) a(?:l)? /i.test(title)?place:title.charAt(0).toUpperCase()+title.slice(1)).slice(0,120),
    place:place.slice(0,200),category:categories.find(([,r])=>r.test(plain))?.[0] || "otro",notes:body,
    ...(known && {lat:known.lat,lng:known.lng})};
}
export const suggestsPlan = (m) => m.kind==="texto" && !m.media_id && !m.journey && m.body &&
  /\b(?:vamos|vayamos|quedamos|salimos|cenamos|nos vemos|nos juntamos|visitamos|reunion|excursion|cena|almuerzo|vuelo)\b/.test(fold(m.body)) &&
  /\b(?:manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo|a las? \d+|\d{1,2}[:/-]\d{1,2})\b/.test(fold(m.body));

const located = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng);
export function groupPhotos(photos,activities) {
  const groups=[];
  const ordered=photos.filter((p)=>p && !p.expense_id).sort((a,b)=>photoStamp(a).localeCompare(photoStamp(b)));
  for (const p of ordered) {
    const day=photoStamp(p).slice(0,10);
    let stop=activities.find((a)=>a.id && a.id===p.activity_id);
    if (!stop && located(p)) {
      let min=.35;
      for (const a of activities) if (a.day===day && located(a)) {
        const d=distKm(a,p);
        if (d<min) { min=d; stop=a; }
      }
    }
    let group=groups.find((g)=>g.day===day && (stop ? g.stop?.id===stop.id :
      !g.stop && (located(p) ? g.center && distKm(g.center,p)<=.35 : !g.center)));
    if (!group) {
      const center=stop && located(stop)?stop:located(p)?p:null;
      group={day,stop,center,label:stop?.place || stop?.title || (center ? "Zona "+(1+groups.filter((g)=>g.day===day && g.center && !g.stop).length) : "Sin ubicación"),photos:[]};
      groups.push(group);
    }
    group.photos.push(p);
  }
  return groups;
}

// Sin un registro GPS continuo, solo unimos evidencias de cada persona. Nunca sumamos recorridos de personas distintas.
export function nightlyStory(row, data) {
  const photos=new Map(data.photos.filter((p)=>!p.expense_id).map((p)=>[p.id,p]));
  const images=row.photos.map((id)=>photos.get(id)).filter(Boolean);
  const byId=new Map(data.activities.map((a)=>[a.id,a]));
  const activities=row.plans.map((id)=>byId.get(id)).filter(Boolean);
  const groups=groupPhotos(images,activities);
  const visits=groups.filter((g)=>g.center);
  const points=[];
  for (const p of images) if (located(p)) {
    points.push({who:p.created_by_name,day:row.day,t:Date.parse(photoStamp(p)+"Z"),lat:p.lat,lng:p.lng});
  }
  for (const e of data.expenses||[]) if (e.day===row.day && located(e)) {
    points.push({who:e.paid_by,day:row.day,t:Date.parse(localStamp(e.created_at)+"Z"),lat:e.lat,lng:e.lng});
  }
  const tracks=buildTracks(points).sort((a,b)=>b.n-a.n || b.km-a.km);
  const route=tracks[0];
  const names=[...new Set([...visits.map((g)=>g.label),...images.filter((p)=>p.activity_id && !located(p)).map((p)=>activities.find((a)=>a.id===p.activity_id)?.place).filter(Boolean)])];
  const quotes=[...row.quotes];
  const ids=new Set(row.photos);
  for (const c of data.comments||[]) if (c.body && (ids.has(c.on_photo) || row.plans.includes(c.activity_id)) && !/https?:|\d{5}/i.test(c.body)) {
    quotes.push({name:c.created_by_name,body:c.body});
  }
  const selected = [...new Set([...groups.map((g)=>g.photos[0]),...images])].slice(0,4);
  return {day:row.day,images,selected,groups,places:names,activities,route,quotes:quotes.slice(0,5),messages:row.messages};
}
export function analyzeDays(rows, photos) {
  const sums = rows.reduce((a,r)=>({photos:a.photos+r.photos,km:a.km+r.km,spent:a.spent+r.spent,plans:a.plans+r.plans}),{photos:0,km:0,spent:0,plans:0});
  const peak=(key)=>rows.filter((r)=>r[key]>0).sort((a,b)=>b[key]-a[key])[0];
  const times=[0,0,0,0];
  for(const p of photos) {
    const h=Number.parseInt(photoStamp(p).slice(11,13),10);
    if (Number.isFinite(h)) times[h<6?0:h<12?1:h<18?2:3]++;
  }
  return {sums,times,busiest:peak("plans"),mostPhotos:peak("photos"),mostSpent:peak("spent"),longest:peak("km"),
    avgSpent:rows.length?sums.spent/rows.length:0,
    located:photos.length?Math.round(100*photos.filter(located).length/photos.length):0};
}
