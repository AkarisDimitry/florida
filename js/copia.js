// Copia en este móvil de los datos de la cuenta, para pintar al instante y usar la app sin conexión.
// Cada copia va marcada con la cuenta que la guardó y se borra al cerrar sesión.
import { read, persist } from "./state.js";

const PREFIX = "viaje.copia";
const keyOf = (name) => (name ? `${PREFIX}.${name}` : PREFIX);

export const saveCopy = (name, owner, data) => persist(keyOf(name), { owner, data });

export function readCopy(name, owner) {
  const saved = read(keyOf(name), null);
  return owner && saved?.owner === owner ? saved.data : null;
}

export function clearCopies() {
  try {
    for (const key of Object.keys(localStorage)) if (key === PREFIX || key.startsWith(`${PREFIX}.`)) localStorage.removeItem(key);
  } catch {
    /* sin almacenamiento: no hay nada que borrar */
  }
}
