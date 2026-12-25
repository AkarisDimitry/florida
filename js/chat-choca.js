// «Choca esos cinco»: dos personas agitan el móvil casi a la vez y estalla un efecto en el chat. Cada sacudida se anuncia en directo por
// el canal del chat (mensaje efímero de Realtime: no se guarda nada). Quien no tenga sensor o permiso choca con el botón del mensaje.
const TOGETHER = 2500; // margen entre las dos sacudidas

// Reconoce una sacudida: tres golpes fuertes en menos de un segundo. Recibe la aceleración sin la gravedad (m/s²).
export function shakeDetector(onShake) {
  let hits = [], quiet = 0;
  return (force, now) => {
    if (force < 13 || now < quiet || now - (hits.at(-1) ?? -1e9) < 90) return;
    hits = [...hits.filter((t) => now - t < 900), now];
    if (hits.length < 3) return;
    hits = [];
    quiet = now + 1500;
    onShake();
  };
}

// Empareja las sacudidas. Los dos móviles llegan a la misma conclusión; solo uno (`poster`) lo escribe en el chat.
export function fiveMatcher({ me, nameOf, send, onMatch, onAlone, onInvite, clock = Date.now }) {
  const theirs = new Map();
  let mine = -1e9, last = -1e9;
  const match = (id) => {
    if (clock() - last < 4000) return;
    last = clock();
    mine = -1e9;
    theirs.clear();
    onMatch({ id, name: nameOf(id), poster: String(me()) < String(id) });
  };
  return {
    shake() {
      if (clock() - last < 4000) return;
      mine = clock();
      send({ id: me() });
      const other = [...theirs].find(([, t]) => clock() - t < TOGETHER)?.[0];
      if (other) match(other);
      else onAlone();
    },
    receive(data) {
      const id = data?.id;
      if (typeof id !== "string" || id === me() || !nameOf(id)) return; // solo gente conocida del viaje
      theirs.set(id, clock());
      if (clock() - mine < TOGETHER) match(id);
      else onInvite(nameOf(id));
    },
    recent: () => clock() - last < 6000,
  };
}

let stop = null;
// Empieza a escuchar el sensor. En iPhone hay que llamarla desde un toque (pide permiso). Devuelve si se puede agitar.
export async function listenShakes(onShake) {
  if (stop) return true;
  if (typeof DeviceMotionEvent === "undefined") return false;
  try {
    if (typeof DeviceMotionEvent.requestPermission === "function" && (await DeviceMotionEvent.requestPermission()) !== "granted") return false;
  } catch {
    return false;
  }
  if (stop) return true;
  const detect = shakeDetector(onShake);
  const listen = (event) => {
    const clean = event.acceleration?.x != null, a = clean ? event.acceleration : event.accelerationIncludingGravity;
    if (a?.x == null) return;
    detect(Math.abs(Math.hypot(a.x, a.y, a.z) - (clean ? 0 : 9.8)), performance.now());
  };
  addEventListener("devicemotion", listen);
  stop = () => removeEventListener("devicemotion", listen);
  return true;
}
export function ignoreShakes() {
  stop?.();
  stop = null;
}
