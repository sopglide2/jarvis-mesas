// Ayudas de texto compartidas por los lectores del mensaje y del comprobante.

/** minúsculas, sin tildes ni ñ, espacios simples: "Cumpleañero" -> "cumpleanero" */
export const normalizar = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Convierte un monto escrito de cualquier forma a número:
 * "1.300,00" "1,300.00" "1300" "980.50" "Bs. 1 300" -> 1300 / 980.5
 */
export function leerMonto(s) {
  let t = String(s ?? '').replace(/[^\d.,]/g, '')
  if (!t) return null
  const ultPunto = t.lastIndexOf('.')
  const ultComa = t.lastIndexOf(',')
  const sep = Math.max(ultPunto, ultComa)
  // Hay decimales solo si el último separador va seguido de 1 o 2 cifras
  if (sep >= 0 && t.length - sep - 1 <= 2) {
    t = t.slice(0, sep).replace(/[.,]/g, '') + '.' + t.slice(sep + 1)
  } else {
    t = t.replace(/[.,]/g, '')
  }
  const n = Number(t)
  return Number.isFinite(n) && n > 0 ? n : null
}
