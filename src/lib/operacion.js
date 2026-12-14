/** Igual que la columna operacion_norm de la base: sin espacios, guiones ni mayúsculas. */
export const normalizarOperacion = (op) => String(op ?? '').replace(/[^A-Za-z0-9]/g, '').toLowerCase()
