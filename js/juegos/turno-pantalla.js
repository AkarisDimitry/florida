export function connectFullscreen(dialog, button, scene, signal, labels = {
  enter: "Pantalla completa", exit: "Salir de pantalla completa",
}) {
  const root = document.documentElement;
  let active = false;
  let native = false;
  let busy = false;

  function paint() {
    dialog.classList.toggle("is-immersive", active);
    const label = active ? labels.exit : labels.enter;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(active));
    button.title = label + " · P";
  }

  async function close() {
    active = false;
    paint();
    if (native && document.fullscreenElement === root) {
      try { await document.exitFullscreen(); } catch { /* el navegador conserva su modo */ }
    }
    native = false;
  }

  async function toggle() {
    if (busy || !dialog.open) return;
    busy = true;
    try {
      if (active) { await close(); return; }
      active = true;
      paint();
      scene.focus({ preventScroll: true });
      if (!document.fullscreenElement && document.fullscreenEnabled && root.requestFullscreen) {
        try {
          await root.requestFullscreen({ navigationUI: "hide" });
          native = document.fullscreenElement === root;
          if (!dialog.open) await close();
        } catch { /* se mantiene el juego a todo el espacio visible */ }
      }
    } finally {
      busy = false;
    }
  }

  button.addEventListener("click", toggle, { signal });
  document.addEventListener("fullscreenchange", () => {
    if (native && document.fullscreenElement !== root) {
      native = active = false;
      paint();
    }
  }, { signal });
  document.addEventListener("keydown", (event) => {
    if (!dialog.open || event.code !== "KeyP" || event.repeat || event.altKey || event.ctrlKey || event.metaKey
      || event.target.closest?.("input, textarea, select")) return;
    event.preventDefault();
    toggle();
  }, { signal });
  paint();
  return { close, toggle, get fallback() { return active && !native; } };
}
