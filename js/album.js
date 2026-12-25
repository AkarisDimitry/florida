// Modelo del álbum: reúne todo lo recogido (actividades, comentarios, fotos, rutas, gastos, comida) en una
// estructura lista para mostrarse en la página (albumview.js) o para el PDF (pdf.js). No toca el DOM.
import { config } from "./config.js";
import { state } from "./state.js";
import { hasCoords, categoryOf, utc, capitalize, fmtDayLong, fmtDayShort, dayColor, groupBy, formatKm, formatTemp, money } from "./util.js";
import { describeWeather } from "./weather.js";
import { allDays, byTime, locatedStops, currentRoutes, infoOfDay, tripDays } from "./trip.js";
import { keyPoint, keyPoints, stays, together } from "./hitos.js";
import { photoStamp, groupPhotos, localStamp } from "./viaje-auto.js";
import { balances, settlements, totalCents, fromCents, shares, people, isValid } from "./ledger.js";
import { categorySummary } from "./categorias.js";
import { reactionsOf } from "./reacciones.js";
import { gameSummaries } from "./juegos/carga.js";

const pad = (n) => String(n).padStart(2, "0");

// Hora de cámara si la hay, de lo contrario la hora del viaje.
export const photoDay = (photo) => photoStamp(photo).slice(0, 10);

// Cuenta por clave; las claves de texto se unen sin distinguir mayúsculas ("Ana" y "ana" son la misma persona).
const count = (items, key, weight = () => 1) => {
  const counts = new Map();
  const shown = new Map();
  for (const item of items) {
    const k = key(item);
    if (k === undefined || k === null || k === "" || Number.isNaN(k)) continue;
    const id = typeof k === "string" ? k.trim().toLowerCase() : k;
    if (!shown.has(id)) shown.set(id, typeof k === "string" ? k.trim() : k);
    counts.set(id, (counts.get(id) ?? 0) + weight(item));
  }
  return new Map([...counts].map(([id, n]) => [shown.get(id), n]));
};

const push = (map, key, value) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
};

// Gastos y compras repartidos (válidos) de un día.
const sharedOn = (day) => state.expenses.filter((e) => e.day === day && isValid(e)).reduce((sum, e) => sum + Number(e.amount || 0), 0);

export function buildAlbum() {
  const days = allDays();
  const dayIndex = new Map(days.map((d, i) => [d, i]));
  const plans = state.activities.filter((a) => !keyPoint(a)), points = keyPoints(state.activities); // los puntos clave no cuentan como planes
  const stops = locatedStops(days).filter((s) => !keyPoint(s));
  const stopById = new Map(stops.map((s) => [s.id, s]));
  const commentsByActivity = groupBy(
    [...state.comments].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    (c) => c.activity_id,
  );
  // Los tickets de las compras no son recuerdos: se quedan en Cuentas.
  const photos = state.photos.filter((p) => !p.expense_id).sort((a, b) => photoStamp(a).localeCompare(photoStamp(b)));
  // Igual que en el chat, respetar las asociaciones manuales y agrupar el resto por día y lugar.
  const byActivity = new Map(), byDay = new Map(), near = new Map(), orphans = [];
  for (const group of groupPhotos(photos, state.activities)) {
    for (const photo of group.photos) {
      if (group.stop && !keyPoint(group.stop)) {
        push(byActivity, group.stop.id, photo);
        near.set(photo.id, group.stop);
      } else if (group.day) push(byDay, group.day, photo);
      else orphans.push(photo);
    }
  }

  // 2. Capítulos: un día entra si tiene actividades o fotos.
  const routes = currentRoutes();
  const routeByDay = new Map(routes.map((r) => [r.day, r]));
  const chapters = [], today = localStamp(Date.now()).slice(0, 10);
  for (const day of [...new Set([...days, ...byDay.keys()])].sort()) {
    const i = dayIndex.get(day);
    const activities = plans.filter((a) => a.day === day).sort(byTime);
    const milestones = points.filter((p) => p.day === day), info = infoOfDay(day);
    const loosePhotos = byDay.get(day) ?? [], cost = state.activities.reduce((sum, a) => sum + (a.day === day ? a.cost || 0 : 0), 0);
    // Un punto clave que todavía no pasó va en la cronología, no abre capítulo.
    if (!activities.length && !loosePhotos.length && !(milestones.length && day <= today)) continue;
    const route = routeByDay.get(day) ?? null;
    const dayActivities = activities.map((a) => ({
      ...a,
      cat: categoryOf(a.category),
      stop: stopById.get(a.id) ?? null,
      order: stopById.get(a.id)?.order ?? null,
      photos: byActivity.get(a.id) ?? [],
      // Notas de voz de la actividad; las que llegaron dentro de un comentario se ven en ese comentario.
      audios: state.audios.filter((x) => x.activity_id === a.id && !state.comments.some((c) => c.attached_audio === x.id)),
      comments: commentsByActivity.get(a.id) ?? [],
    }));
    const city = state.places[day] ?? "";
    const weather = state.weather.get(day) ?? null;
    chapters.push({
      day,
      number: info.number ?? (config.trip.start || i == null ? null : i + 1),
      phase: info.phase,
      phaseName: info.phase === "viaje" ? "" : info.name,
      phaseText: info.phase === "viaje" ? "" : info.text,
      milestones,
      color: i == null ? '#0f766e' : dayColor(i),
      title: capitalize(fmtDayLong.format(utc(day))),
      shortTitle: capitalize(fmtDayShort.format(utc(day))),
      activities: dayActivities,
      city,
      weather,
      center: stops.find((s) => s.day === day) ?? null,
      spentShared: sharedOn(day), // gastos y compras repartidos de ese día
      summary: summarizeDay({ activities: dayActivities, loosePhotos, route, city, weather, cost }),
      loosePhotos,
      route,
      km: route?.km ?? 0,
      cost,
      stops: stops.filter((s) => s.day === day),
    });
  }

  // 3. Gastos.
  const withCost = state.activities.filter((a) => a.cost > 0);
  const total = withCost.reduce((sum, a) => sum + a.cost, 0);
  const byCategory = [...groupBy(withCost, (a) => a.category)]
    .map(([key, list]) => ({ key, ...categoryOf(key), total: list.reduce((s, a) => s + a.cost, 0), count: list.length }))
    .sort((a, b) => b.total - a.total);
  const byDayCost = chapters.filter((c) => c.cost > 0).map((c) => ({ day: c.day, label: c.shortTitle, color: c.color, total: c.cost }));
  const expenses = {
    total,
    daysWithCost: byDayCost.length,
    perDay: byDayCost.length ? total / byDayCost.length : 0,
    byCategory,
    byDay: byDayCost,
    top: [...withCost].sort((a, b) => b.cost - a.cost).slice(0, 5),
  };

  // 4. Dónde comimos: mejor valorados primero.
  const activityPhotos = (a) => byActivity.get(a.id) ?? [];
  const food = state.activities
    .filter((a) => a.category === "comida")
    .map((a) => ({ ...a, photos: activityPhotos(a), dayTitle: capitalize(fmtDayShort.format(utc(a.day))) }))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.day.localeCompare(b.day) || byTime(a, b));
  const rated = food.filter((f) => f.rating);

  // 5. Cifras y destacados.
  const km = routes.reduce((sum, r) => sum + r.km, 0);
  const authors = [...count([...state.activities, ...state.comments, ...state.photos], (x) => x.created_by_name).keys()];
  const busiest = [...chapters].sort((a, b) => b.activities.length - a.activities.length)[0];
  const longest = [...chapters].sort((a, b) => b.km - a.km)[0];
  const stats = {
    days: chapters.length,
    places: stops.length,
    tripDays: tripDays().length,
    activities: plans.length,
    km,
    kmByRoad: routes.length > 0 && routes.every((r) => r.road),
    photos: photos.length,
    photosLocated: photos.filter(hasCoords).length,
    comments: state.comments.length,
    spent: total,
    foodPlaces: food.length,
    foodAverage: rated.length ? rated.reduce((s, f) => s + f.rating, 0) / rated.length : null,
    authors,
  };
  const highlights = {
    topFood: rated[0] ?? null,
    priciest: expenses.top[0] ?? null,
    busiest: busiest && busiest.activities.length > 1 ? busiest : null,
    longest: longest && longest.km > 0 ? longest : null,
  };

  // 6. Portada: una foto por día (en orden) y, si faltan, las más recientes.
  const firstPerDay = new Map();
  for (const p of photos) if (!firstPerDay.has(photoDay(p))) firstPerDay.set(photoDay(p), p);
  const cover = [...firstPerDay.values()].slice(0, 5);
  for (const p of [...photos].reverse()) if (cover.length < 5 && !cover.includes(p)) cover.push(p);

  // 7. Anexos con los metadatos: lugares y fotos.
  const placeIndex = stops.map((s) => ({ ...s, dayTitle: capitalize(fmtDayShort.format(utc(s.day))) }));
  const photoIndex = photos.map((p, i) => ({
    n: i + 1,
    photo: p,
    day: photoDay(p),
    author: p.created_by_name || "",
    near: near.get(p.id) ?? null,
  }));

  const ledger = state.expenses.length
    ? {
        total: fromCents(totalCents()),
        count: state.expenses.length,
        rows: balances().map((r) => ({ name: r.name, paid: fromCents(r.paid), owed: fromCents(r.owed), balance: fromCents(r.balance) })),
        payments: settlements().map((p) => ({ from: p.from, to: p.to, amount: fromCents(p.cents) })),
        items: [...state.expenses].sort((a, b) => a.day.localeCompare(b.day) || a.created_at.localeCompare(b.created_at)).map((e) => ({ ...e, amount: Number(e.amount), people: shares(e).size })),
      }
    : null;

  // Por persona: qué ha aportado cada viajero (fotos, lugares, comentarios, notas de voz) y cómo van las cuentas.
  const key = (n) => String(n ?? "").trim().toLowerCase();
  const balanceOf = new Map(balances().map((r) => [key(r.name), r]));
  const names = new Map();
  for (const n of [...people(), ...stats.authors]) if (key(n) && !names.has(key(n))) names.set(key(n), String(n).trim());
  const countBy = (list, pick = (x) => x.created_by_name) => {
    const m = new Map();
    for (const x of list) m.set(key(pick(x)), (m.get(key(pick(x))) ?? 0) + 1);
    return m;
  };
  const photosBy = countBy(photos);
  const placesBy = countBy(plans);
  const commentsBy = countBy(state.comments);
  const audiosBy = countBy(state.audios);
  const purchasesBy = countBy(state.expenses.filter((e) => e.kind === "compra"), (e) => e.paid_by);
  const perPerson = [...names].map(([k, name]) => {
    const b = balanceOf.get(k);
    return {
      name,
      photos: photosBy.get(k) ?? 0,
      places: placesBy.get(k) ?? 0,
      comments: commentsBy.get(k) ?? 0,
      audios: audiosBy.get(k) ?? 0,
      purchases: purchasesBy.get(k) ?? 0,
      paid: b ? fromCents(b.paid) : 0,
      owed: b ? fromCents(b.owed) : 0,
      balance: b ? fromCents(b.balance) : 0,
    };
  }).sort((a, b) => b.photos + b.places + b.comments + b.audios - (a.photos + a.places + a.comments + a.audios) || a.name.localeCompare(b.name, "es"));

  // Por día: una fila con lo esencial de cada jornada, y también los días con gastos aunque no tengan capítulo (sin planes ni fotos),
  // para que el total coincida con el de Cuentas. «Gasto» son los gastos y compras repartidos; si el viaje no tiene ninguno, lo planificado.
  const anyShared = state.expenses.some(isValid);
  const spentOf = (shared, planned) => (anyShared ? shared : planned);
  const perDay = chapters.map((c) => ({
    day: c.day,
    label: c.shortTitle,
    number: c.number,
    phase: c.phase,
    color: c.color,
    city: c.city,
    plans: c.activities.length,
    km: c.km,
    photos: c.activities.reduce((n, a) => n + a.photos.length, c.loosePhotos.length),
    spent: spentOf(c.spentShared, c.cost),
    weather: c.weather,
  }));
  if (anyShared) {
    const have = new Set(perDay.map((r) => r.day));
    for (const day of [...new Set(state.expenses.filter(isValid).map((e) => e.day))]) {
      if (!day || have.has(day)) continue;
      const i = dayIndex.get(day);
      perDay.push({ day, label: capitalize(fmtDayShort.format(utc(day))), number: infoOfDay(day).number, phase: infoOfDay(day).phase, color: i == null ? "#94a3b8" : dayColor(i), city: state.places[day] ?? "", plans: 0, km: 0, photos: 0, spent: sharedOn(day), weather: null });
    }
    perDay.sort((a, b) => a.day.localeCompare(b.day));
  }

  return {
    trip: config.trip,
    weather: state.weather, // también de los días sin capítulo: lo usa el calendario del PDF
    timeline: points.length ? { points: points.map((p) => ({ ...p, info: infoOfDay(p.day), label: capitalize(fmtDayShort.format(utc(p.day))) })), stays: stays(points, config.trip), together: together(stays(points, config.trip)), today } : null,
    generatedAt: new Date(),
    chapters,
    perPerson,
    perDay,
    games: gameSummaries(),
    orphans,
    ledger,
    categories: state.expenses.some(isValid) ? categorySummary() : null, // gastos por categoría y por persona (céntimos)
    awards: buildAwards({ photos, chapters, stops, byActivity, highlights, ledger }),
    expenses,
    food,
    stats,
    highlights,
    cover,
    routes,
    placeIndex,
    photoIndex,
    isEmpty: !state.activities.length && !photos.length && !anyShared && !gameSummaries().length,
  };
}

const hourOf = (p) => Number(photoStamp(p).slice(11, 13));

// Datos curiosos del viaje. Solo entran los que tienen datos suficientes (y los que comparan personas, si hay varias).
function buildAwards({ photos, chapters, stops, byActivity, highlights, ledger }) {
  const awards = [];
  const top = (counts) => [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "es"))[0];
  const photoAuthors = count(photos, (p) => p.created_by_name);
  if (photoAuthors.size >= 2) {
    const [name, n] = top(photoAuthors);
    awards.push({ emoji: "📸", title: "Fotógrafo del viaje", winner: name, detail: `${n} de ${photos.length} fotos` });
  }
  // Lo más querido: quién junta más reacciones en sus fotos.
  const love = count(photos, (p) => p.created_by_name, (p) => reactionsOf("photo", p.id).reduce((n, r) => n + r.count, 0));
  for (const [name, n] of love) if (!n) love.delete(name);
  if (love.size) {
    const [name, n] = top(love);
    awards.push({ emoji: "💖", title: "El más reaccionado", winner: name, detail: `${n} ${n === 1 ? "reacción" : "reacciones"} en sus fotos` });
  }
  const commenters = count(state.comments, (c) => c.created_by_name);
  if (commenters.size >= 2) {
    const [name, n] = top(commenters);
    awards.push({ emoji: "💬", title: "El que más comenta", winner: name, detail: `${n} comentarios` });
  }
  if (ledger) {
    const payers = count(state.expenses, (e) => e.paid_by, (e) => Number(e.amount) || 0);
    if (payers.size >= 2) {
      const [name, amount] = top(payers);
      awards.push({ emoji: "💳", title: "El que más ha pagado", winner: name, detail: money.format(amount) });
    }
  }
  if (highlights.topFood) awards.push({ emoji: "🍽️", title: "Mejor sitio para comer", winner: highlights.topFood.title, detail: `${highlights.topFood.rating} de 5 estrellas` });
  if (highlights.priciest) awards.push({ emoji: "💸", title: "El plan más caro", winner: highlights.priciest.title, detail: money.format(highlights.priciest.cost) });
  if (highlights.longest) awards.push({ emoji: "🚗", title: "Ruta más larga", winner: highlights.longest.shortTitle, detail: formatKm(highlights.longest.km) });
  if (highlights.busiest) awards.push({ emoji: "🎯", title: "Día más movido", winner: highlights.busiest.shortTitle, detail: `${highlights.busiest.activities.length} planes` });

  const photosByDay = count(photos, (p) => photoDay(p));
  if (photosByDay.size >= 2) {
    const [day, n] = top(photosByDay);
    const chapter = chapters.find((c) => c.day === day);
    if (n >= 3 && chapter) awards.push({ emoji: "🔥", title: "Día con más fotos", winner: chapter.shortTitle, detail: `${n} fotos` });
  }
  const stopPhotos = [...byActivity].map(([id, list]) => [stops.find((s) => s.id === id)?.title, list.length]).filter(([title, n]) => title && n >= 3);
  if (stopPhotos.length) {
    const [title, n] = top(stopPhotos);
    awards.push({ emoji: "🏞️", title: "Lugar más fotografiado", winner: title, detail: `${n} fotos` });
  }
  const hours = count(photos, (p) => hourOf(p));
  if (photos.length >= 5 && hours.size) {
    const [hour, n] = top(hours);
    awards.push({ emoji: "🌅", title: "Hora favorita para fotos", winner: `${pad(hour)}:00 - ${pad((hour + 1) % 24)}:00`, detail: `${n} fotos` });
  }
  return awards.slice(0, 8);
}

// Frase automática con lo más destacado del día.
function summarizeDay({ activities, loosePhotos, route, city, weather, cost }) {
  const bits = [];
  if (activities.length) bits.push(`${activities.length} ${activities.length === 1 ? "plan" : "planes"}${city ? ` en ${city}` : ""}`);
  else if (city) bits.push(`Día en ${city}`);
  if (route) bits.push(`${formatKm(route.km)} ${route.road ? "por carretera" : "en línea recta"}`);
  if (cost) bits.push(`${money.format(cost)} previstos`);
  let text = bits.length ? `${bits.slice(0, -1).join(", ")}${bits.length > 1 ? " y " : ""}${bits.at(-1)}.` : "";
  const best = [...activities].filter((a) => a.rating).sort((a, b) => b.rating - a.rating)[0];
  if (best) text += ` Lo mejor valorado: «${best.title}» (${best.rating}/5).`;
  const photos = activities.reduce((n, a) => n + a.photos.length, loosePhotos.length);
  if (photos) text += ` ${photos} ${photos === 1 ? "foto" : "fotos"}.`;
  if (weather?.tmax != null) {
    const [, label] = describeWeather(weather.code);
    text += ` ${weather.kind === "typical" ? "Tiempo típico de esas fechas" : "Tiempo"}: ${label.toLowerCase()}, ${formatTemp(weather.tmax)}/${formatTemp(weather.tmin)}.`;
  }
  return text.trim();
}
