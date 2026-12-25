// Filtros de la cámara. La vista previa usa `filter` de CSS y la foto guardada aplica las mismas matrices de color píxel a píxel
// (Safari no admite `filter` en canvas), así que lo que se ve es lo que se guarda.
export const FILTERS = [
  ["normal", "Normal", []],
  ["vivo", "Vivo", [["saturate", 1.45], ["contrast", 1.08]]],
  ["calido", "Cálido", [["sepia", 0.28], ["saturate", 1.3]]],
  ["playa", "Playa", [["brightness", 1.08], ["saturate", 1.35], ["contrast", 0.96]]],
  ["vintage", "Vintage", [["sepia", 0.55], ["contrast", 0.9], ["brightness", 1.05]]],
  ["drama", "Drama", [["contrast", 1.35], ["saturate", 0.8]]],
  ["bn", "B y N", [["grayscale", 1], ["contrast", 1.12]]],
  ["atardecer", "Atardecer", [["sepia", 0.4], ["saturate", 1.7], ["hue-rotate", -12]]],
  ["pastel", "Pastel", [["brightness", 1.12], ["saturate", 0.75], ["contrast", 0.9]]],
  ["pop", "Pop", [["saturate", 1.9], ["contrast", 1.22]]],
  ["cine", "Cine", [["contrast", 1.18], ["saturate", 0.7], ["sepia", 0.18], ["brightness", 0.95]]],
];

const stepsOf = (id, light) => [...(FILTERS.find((f) => f[0] === id)?.[2] ?? []), ...(light === 1 ? [] : [["brightness", light]])];

export const cssFilter = (id, light = 1) => stepsOf(id, light).map(([name, v]) => `${name}(${v}${name === "hue-rotate" ? "deg" : ""})`).join(" ") || "none";

// Matriz 3x4 (tres filas r, g, b con su desplazamiento) de cada función, como las define la especificación de CSS.
function matrix(name, v) {
  if (name === "brightness") return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
  if (name === "contrast") {
    const o = 255 * (0.5 - 0.5 * v);
    return [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o];
  }
  if (name === "saturate") {
    return [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0,
      0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0,
      0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0];
  }
  if (name === "hue-rotate") {
    const c = Math.cos((v * Math.PI) / 180), n = Math.sin((v * Math.PI) / 180);
    return [0.213 + 0.787 * c - 0.213 * n, 0.715 - 0.715 * c - 0.715 * n, 0.072 - 0.072 * c + 0.928 * n, 0,
      0.213 - 0.213 * c + 0.143 * n, 0.715 + 0.285 * c + 0.14 * n, 0.072 - 0.072 * c - 0.283 * n, 0,
      0.213 - 0.213 * c - 0.787 * n, 0.715 - 0.715 * c + 0.715 * n, 0.072 + 0.928 * c + 0.072 * n, 0];
  }
  const a = 1 - Math.min(1, v);
  if (name === "grayscale") {
    return [0.2126 + 0.7874 * a, 0.7152 - 0.7152 * a, 0.0722 - 0.0722 * a, 0,
      0.2126 - 0.2126 * a, 0.7152 + 0.2848 * a, 0.0722 - 0.0722 * a, 0,
      0.2126 - 0.2126 * a, 0.7152 - 0.7152 * a, 0.0722 + 0.9278 * a, 0];
  }
  return [0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a, 0, // sepia
    0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a, 0,
    0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a, 0];
}

export function applyFilter(data, id, light = 1) {
  const steps = stepsOf(id, light).map(([name, v]) => matrix(name, v));
  if (!steps.length) return data;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i], g = data[i + 1], b = data[i + 2];
    for (const m of steps) {
      const nr = m[0] * r + m[1] * g + m[2] * b + m[3];
      const ng = m[4] * r + m[5] * g + m[6] * b + m[7];
      const nb = m[8] * r + m[9] * g + m[10] * b + m[11];
      r = nr < 0 ? 0 : nr > 255 ? 255 : nr;
      g = ng < 0 ? 0 : ng > 255 ? 255 : ng;
      b = nb < 0 ? 0 : nb > 255 ? 255 : nb;
    }
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
  return data;
}
