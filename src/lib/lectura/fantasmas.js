// El lector (Tesseract) a veces "ve" una letra fantasma encimada sobre la
// siguiente: una raya de 2px antes del 880 que lee como "2" (2880) o un "€"
// delante de un número. Una letra real nunca queda tapada por su vecina, así
// que se descarta la que está casi toda encima de otra más ancha.
// Pero ojo: a veces la letra es real y solo su caja salió mal (el 8 de
// "Bs. 800" del BCP). Por eso, si se puede mirar la imagen, se revisa si hay
// tinta justo antes: si la hay, la letra es real y se queda.

const ancho = (s) => Math.max(1, s.bbox.x1 - s.bbox.x0)
const encima = (a, b) => Math.max(0, Math.min(a.bbox.x1, b.bbox.x1) - Math.max(a.bbox.x0, b.bbox.x0))

/**
 * ¿La letra queda tapada (60% o más) por la de al lado, que es más ancha,
 * y no hay tinta donde debería estar si fuera real?
 * @param {(x0: number, y0: number, x1: number, y1: number) => number} [tinta]  parte oscura (0 a 1) de un cuadro
 */
function esFantasma(s, vecinas, previa, tinta) {
  const tapa = vecinas.find((v) => v && ancho(v) > ancho(s) && encima(s, v) >= 0.6 * ancho(s))
  if (!tapa || !tinta) return Boolean(tapa)
  // Donde iría la letra si fuera real: justo a la izquierda, del ancho de la vecina
  const x1 = s.bbox.x0 - 1
  const x0 = Math.max(previa ? previa.bbox.x1 + 1 : 0, x1 - ancho(tapa))
  if (x1 - x0 < ancho(tapa) / 3) return true
  return tinta(x0, tapa.bbox.y0, x1, tapa.bbox.y1) < 0.08
}

/** Texto de una palabra sin letras fantasma. */
export function palabraLimpia(palabra, tinta, previa) {
  const sim = palabra.symbols ?? []
  if (sim.length < 2) return palabra.text
  return sim
    .filter((s, i) => !esFantasma(s, [sim[i - 1], sim[i + 1]], i > 0 ? sim[i - 1] : previa, tinta))
    .map((s) => s.text)
    .join('')
}

/**
 * Rearma el texto del lector, línea por línea, sin letras fantasma.
 * @param {Array} bloques  data.blocks de Tesseract
 * @param {(x0: number, y0: number, x1: number, y1: number) => number} [tinta]  parte oscura de un cuadro de la imagen
 */
export function textoSinFantasmas(bloques, tinta) {
  return lineasDe(bloques).map((l) => lineaLimpia(l, tinta)).join('\n')
}

/** Las líneas que encontró el lector, en orden. */
export const lineasDe = (bloques) => (bloques ?? []).flatMap((b) => (b.paragraphs ?? []).flatMap((p) => p.lines ?? []))

/** Texto de una línea sin letras fantasma. */
export function lineaLimpia(linea, tinta) {
  const palabras = linea.words ?? []
  return palabras.map((w, i) => palabraLimpia(w, tinta, palabras[i - 1]?.symbols?.at(-1))).join(' ')
}

/** Medidor de tinta para una imagen en blanco y negro (0 = tinta), fila por fila. */
export function medidorTinta(bn, ancho, alto) {
  return (x0, y0, x1, y1) => {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0))
    x1 = Math.min(ancho - 1, Math.ceil(x1)); y1 = Math.min(alto - 1, Math.ceil(y1))
    let n = 0, total = 0
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { total++; if (bn[y * ancho + x] < 128) n++ }
    return total ? n / total : 0
  }
}
