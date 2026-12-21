// El lector se equivoca con letras muy grandes: en el BCP el monto
// "Bs. 800.00" es enorme y lo leía como 300 o sin el 8. Las líneas muy
// altas se vuelven a leer solas, achicadas a un tamaño cómodo para el lector.
import { lineasDe, lineaLimpia } from './fantasmas.js'

export const ALTO_GRANDE = 70 // px: más alto que esto es "letra grande"
export const ALTO_COMODO = 45 // px: tamaño al que se achica para releer

/**
 * @param {Array} bloques  lo que leyó el lector en la imagen entera
 * @param {(caja: {x0,y0,x1,y1}, factor: number) => Promise<Array>} releer  lee solo ese pedazo achicado y devuelve sus bloques
 * @param {Function} [tinta]  medidor de tinta de la imagen entera (para las letras fantasma)
 * @returns {Promise<string>} el texto, con las líneas grandes releídas
 */
export async function textoConGrandes(bloques, releer, tinta) {
  const salida = []
  for (const l of lineasDe(bloques)) {
    const alto = l.bbox ? l.bbox.y1 - l.bbox.y0 : 0
    let texto = lineaLimpia(l, tinta)
    if (alto > ALTO_GRANDE) {
      try {
        const otra = lineasDe(await releer(l.bbox, ALTO_COMODO / alto))
          .map((x) => lineaLimpia(x))
          .join(' ')
          .trim()
        if (otra) texto = otra
      } catch {
        // si falla, se queda la primera lectura
      }
    }
    salida.push(texto)
  }
  return salida.join('\n')
}
