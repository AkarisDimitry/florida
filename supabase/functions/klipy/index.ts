// Pegar como función «klipy» en Supabase. Guardar KLIPY_API_KEY en Secrets.
// La RPC is_member verifica la sesión y el acceso al viaje con el JWT del solicitante.
// No recibe fotos, mensajes ni correos. No se guardan resultados ni se registra la URL con la clave.
declare const Deno: any;

type Options = { project: string; anon: string; key: string; fetch: typeof fetch };
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
};
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const validSlug = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(value);
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const clean = (s: unknown) => typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, 120) : "";
const formats = ["webp", "gif", "png", "jpg"];
const categories = ["gifs", "stickers", "static-memes", "emojis"];
const cdn = /^https:\/\/static[12]?\.klipy\.com\/[a-z0-9_./%-]+\.(webp|gif|png|jpe?g)(?:\?[^#\s]*)?$/i;

function normalize(item: any) {
  if (!validSlug(item?.slug) || !item.file || item.type === "ad") return null;
  function pick(sizes: string[]) {
    for (const size of sizes) for (const format of formats) {
      const url = item.file[size]?.[format]?.url;
      if (typeof url === "string" && url.length < 1500 && cdn.test(url)) return url;
    }
  }
  const image = pick(["md", "hd", "sm", "xs"]);
  if (!image) return null;
  const credit = [item.username, item.user?.username, item.creator?.username, item.creator?.name,
    item.source?.name, item.source, item.source_url].map(clean).filter(Boolean);
  return { slug: item.slug, title: clean(item.title), credit: [...new Set(credit)].join(" · "),
    image, preview: pick(["sm", "xs"]) || image };
}

function providerRequest(key: string, input: any) {
  if (!categories.includes(input?.kind)) return;
  const base = `https://api.klipy.com/api/v1/${encodeURIComponent(key)}/${input.kind}/`;
  const query = clean(input.query);
  const init: RequestInit = { redirect: "error", signal: AbortSignal.timeout(9000) };
  if (input.action === "items") {
    const ids = input.slugs;
    if (!Array.isArray(ids) || !ids.length || ids.length > 16 || !ids.every(validSlug)) return;
    return { url: base + "items?slugs=" + ids.join(","), init };
  }
  if (typeof input.customer !== "string" || !uuid.test(input.customer)) return;
  if (input.action === "share") {
    if (!validSlug(input.slug)) return;
    init.method = "POST";
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify({ customer_id: input.customer, q: query });
    return { url: base + "share/" + input.slug, init };
  }
  if (input.action !== "browse" || !Number.isInteger(input.page) || input.page < 1 || input.page > 100 ||
      !["ar", "es", "us"].includes(input.locale) || !["high", "medium", "low"].includes(input.filter)) return;
  const params = new URLSearchParams({
    page: String(input.page), per_page: "16", locale: input.locale, content_filter: input.filter, customer_id: input.customer,
  });
  if (query) params.set("q", query);
  return { url: base + (query ? "search?" : "trending?") + params, init };
}

export function handler(opt: Options) {
  return async (req: Request) => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method === "GET" && new URL(req.url).searchParams.get("status") === "1") {
      return response({ configured: !!(opt.key && opt.project && opt.anon) });
    }
    if (req.method !== "POST") return response({ error: "method" }, 405);
    const authorization = req.headers.get("authorization") || "";
    if (!/^Bearer \S+$/i.test(authorization)) return response({ error: "session" }, 401);
    if (!opt.project || !opt.anon || !opt.key) return response({ error: "setup" }, 503);
    if (Number(req.headers.get("content-length")) > 6000) return response({ error: "size" }, 413);
    const raw = await req.text().catch(() => "");
    if (raw.length > 6000) return response({ error: "size" }, 413);
    let input;
    try { input = JSON.parse(raw); } catch { return response({ error: "invalid" }, 400); }
    const request = providerRequest(opt.key, input);
    if (!request) return response({ error: "invalid" }, 400);
    try {
      const member = await opt.fetch(opt.project + "/rest/v1/rpc/is_member", {
        method: "POST", headers: { authorization, apikey: opt.anon, "Content-Type": "application/json" },
        body: "{}", redirect: "error", signal: AbortSignal.timeout(4500),
      });
      if (!member.ok || await member.json() !== true) return response({ error: "access" }, 403);
      const upstream = await opt.fetch(request.url, request.init);
      if (upstream.status === 429) return response({ error: "limit" }, 429);
      if (!upstream.ok) return response({ error: "provider" }, 502);
      if (input.action === "share") return response({ ok: true });
      const result = await upstream.json();
      const rows = Array.isArray(result?.data) ? result.data : result?.data?.data;
      if (result?.result === false || !Array.isArray(rows)) return response({ error: "provider" }, 502);
      const items = rows.slice(0, 16).map(normalize).filter(Boolean);
      return response({ items, more: result.data.has_next === true && input.page < 100 });
    } catch {
      return response({ error: "unavailable" }, 502);
    }
  };
}

if (typeof Deno !== "undefined") {
  Deno.serve(handler({
    project: Deno.env.get("SUPABASE_URL") || "",
    anon: Deno.env.get("SUPABASE_ANON_KEY") || "",
    key: Deno.env.get("KLIPY_API_KEY")?.trim() || "",
    fetch: (url, init) => fetch(url, init),
  }));
}
