// Aviso de «hay una versión nueva». La app se abre desde la copia guardada en el móvil, así que al abrirla, al volver a ella y cada
// 10 minutos se pide al service worker que mire si hay una publicación nueva. Cuando ya la ha descargado entera, sale un aviso
// discreto con el botón «Actualizar» (y si no se pulsa, se estrena sola la próxima vez que se abra). Sin service worker (en local)
// se compara version.json.
const FILE = "version.json";
const EVERY_MS = 10 * 60_000;
let current = null;
let shown = false;

async function fetchVersion() {
  try {
    const response = await fetch(`${FILE}?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json();
    return typeof data?.version === "string" && data.version ? data.version : null;
  } catch {
    return null; // sin conexión o sin archivo: no se avisa de nada
  }
}

function show() {
  if (shown) return;
  shown = true;
  const bar = document.createElement("div");
  bar.className = "update-bar";
  bar.setAttribute("role", "status");
  bar.innerHTML = `<span aria-hidden="true">✨</span><strong>Hay una versión nueva de la app</strong><button type="button" class="update-go">Actualizar</button><button type="button" class="update-later" aria-label="Más tarde">✕</button>`;
  bar.querySelector(".update-go").addEventListener("click", async () => {
    try {
      await (await navigator.serviceWorker?.getRegistration())?.update();
    } catch {
      /* se recarga igualmente */
    }
    location.reload();
  });
  bar.querySelector(".update-later").addEventListener("click", () => {
    bar.remove();
    shown = false; // vuelve a avisar dentro de un rato si sigue habiendo versión nueva
    current = null;
    fetchVersion().then((v) => (current = v ?? current));
  });
  document.body.append(bar);
}

async function check() {
  if (document.hidden) return;
  const worker = navigator.serviceWorker?.controller;
  if (worker) return worker.postMessage({ type: "check-update" });
  if (!current) return;
  const latest = await fetchVersion();
  if (latest && latest !== current) show();
}

export async function initUpdates() {
  const sw = navigator.serviceWorker;
  sw?.addEventListener("message", (event) => event.data?.type === "version-ready" && show());
  // La primera vez el worker toma el control después de abrir: entonces baja también lo opcional (los juegos).
  sw?.addEventListener("controllerchange", () => setTimeout(check, 3000));
  document.addEventListener("visibilitychange", check);
  setInterval(check, EVERY_MS);
  if (sw?.controller) setTimeout(check, 3000);
  else current = await fetchVersion();
}
