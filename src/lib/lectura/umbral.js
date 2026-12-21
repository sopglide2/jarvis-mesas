// Pasa la imagen a blanco y negro comparando cada punto con lo que lo rodea
// (umbral adaptativo). Así se lee igual una captura limpia que una foto de
// la pantalla con sombras o luz desigual (por ejemplo, un BISA fotografiado),
// donde un corte fijo deja todo negro o todo blanco.

/**
 * @param {Uint8Array|number[]} gris  brillo de cada punto (0-255), fila por fila
 * @param {number} ancho
 * @param {number} alto
 * @param {{ radio?: number, margen?: number }} op  radio de la vecindad y cuánto más oscuro debe ser (0.15 = 15%)
 * @returns {Uint8Array} 0 = tinta, 255 = fondo
 */
export function umbralAdaptativo(gris, ancho, alto, { radio = Math.max(8, Math.round(ancho / 24)), margen = 0.15 } = {}) {
  // Suma acumulada para sacar el promedio de cualquier cuadro al instante
  const W = ancho + 1
  const suma = new Float64Array(W * (alto + 1))
  for (let y = 0; y < alto; y++) {
    let fila = 0
    for (let x = 0; x < ancho; x++) {
      fila += gris[y * ancho + x]
      suma[(y + 1) * W + x + 1] = suma[y * W + x + 1] + fila
    }
  }
  const out = new Uint8Array(ancho * alto)
  for (let y = 0; y < alto; y++) {
    const y0 = Math.max(0, y - radio)
    const y1 = Math.min(alto, y + radio + 1)
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.max(0, x - radio)
      const x1 = Math.min(ancho, x + radio + 1)
      const total = suma[y1 * W + x1] - suma[y0 * W + x1] - suma[y1 * W + x0] + suma[y0 * W + x0]
      const prom = total / ((x1 - x0) * (y1 - y0))
      out[y * ancho + x] = gris[y * ancho + x] < prom * (1 - margen) ? 0 : 255
    }
  }
  return out
}
