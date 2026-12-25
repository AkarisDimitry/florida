// Datos automáticos de los lugares: ciudad de cada día (Nominatim) y curiosidades cercanas (Wikipedia).
// Los resultados se guardan en el navegador: las consultas se hacen una sola vez por zona.
import { read, persist } from "./state.js";
import { reverseCity } from "./geo.js";

const KEY = "viaje.lugares";
const cache = read(KEY, {});
const cell = (lat, lng) => `${lat.toFixed(2)},${lng.toFixed(2)}`;
const save = (key, value) => {
  cache[key] = value;
  persist(KEY, cache);
  return value;
};

const asking = new Map(); // zona -> consulta en curso o recién fallida: un viaje largo pregunta por la misma zona todos los días
export function cityName(lat, lng) {
  const key = `c:${cell(lat, lng)}`;
  if (key in cache) return Promise.resolve(cache[key]);
  const last = asking.get(key);
  if (last && Date.now() - last.t < 300_000) return last.name;
  const name = reverseCity(lat, lng).then((n) => (n ? save(key, n) : null)); // si falla no se guarda: se reintenta más tarde
  asking.set(key, { t: Date.now(), name });
  return name;
}

// Hasta `limit` artículos de Wikipedia (en español) cerca de unas coordenadas.
export async function nearbyWiki(lat, lng, limit = 3) {
  const key = `w:${cell(lat, lng)}:${limit}`;
  if (cache[key]) return cache[key];
  for (const radius of [2500, 9000]) {
    const url = new URL("https://es.wikipedia.org/w/api.php");
    url.search = new URLSearchParams({
      action: "query", generator: "geosearch", ggscoord: `${lat}|${lng}`, ggsradius: String(radius), ggslimit: String(limit),
      prop: "extracts|pageimages", exintro: "1", explaintext: "1", exchars: "240", piprop: "thumbnail", pithumbsize: "240",
      format: "json", formatversion: "2", origin: "*",
    });
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Wikipedia respondió ${response.status}`);
    const pages = (await response.json()).query?.pages ?? [];
    if (!pages.length) continue;
    return save(
      key,
      pages
        .sort((a, b) => a.index - b.index)
        .map((p) => ({
          title: p.title,
          extract: (p.extract ?? "").replace(/\s+/g, " ").trim(),
          url: `https://es.wikipedia.org/wiki/${encodeURIComponent(p.title.replaceAll(" ", "_"))}`,
          thumb: p.thumbnail?.source ?? null,
        })),
    );
  }
  return save(key, []);
}
