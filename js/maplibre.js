// El chat, el plan y la galería pueden arrancar antes de descargar el mapa.
let loading;
export function loadMapLibrary() {
  if (window.maplibregl) return Promise.resolve(true);
  if (loading) return loading;
  const base = "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl";
  if (!document.getElementById("maplibre-css")) {
    const style = Object.assign(document.createElement("link"), { id: "maplibre-css", rel: "stylesheet", crossOrigin: "anonymous", href: base + ".css" });
    style.onerror = () => style.remove();
    // Antes que las hojas de la app: si va detrás, su `.maplibregl-map { position: relative }` deja el mapa con 0 px de alto.
    document.head.insertBefore(style, document.head.querySelector('link[rel="stylesheet"]'));
  }
  loading = new Promise((resolve) => {
    const js = Object.assign(document.createElement("script"), { crossOrigin: "anonymous", src: base + ".js" });
    js.onload = () => resolve(Boolean(window.maplibregl));
    js.onerror = () => {
      js.remove();
      loading = null;
      resolve(false);
    };
    document.head.append(js);
  });
  return loading;
}
