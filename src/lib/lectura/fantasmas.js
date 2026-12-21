// El lector (Tesseract) a veces "ve" una letra fantasma encimada sobre la
// siguiente: una raya de 2px antes del 880 que lee como "2" (2880) o un "€"
// delante de un número. Una letra real nunca queda tapada por su vecina, así
// que se descarta la que está casi toda encima de otra más ancha.

const ancho = (s) => Math.max(1, s.bbox.x1 - s.bbox.x0)
const encima = (a, b) => Math.max(0, Math.min(a.bbox.x1, b.bbox.x1) - Math.max(a.bbox.x0, b.bbox.x0))

/** ¿La letra queda tapada (60% o más) por la de al lado, que es más ancha? */
const esFantasma = (s, vecinas) =>
  vecinas.some((v) => v && ancho(v) > ancho(s) && encima(s, v) >= 0.6 * ancho(s))

/** Texto de una palabra sin letras fantasma. */
export function palabraLimpia(palabra) {
  const sim = palabra.symbols ?? []
  if (sim.length < 2) return palabra.text
  return sim
    .filter((s, i) => !esFantasma(s, [sim[i - 1], sim[i + 1]]))
    .map((s) => s.text)
    .join('')
}

/** Rearma el texto del lector, línea por línea, sin letras fantasma. */
export function textoSinFantasmas(bloques) {
  const lineas = []
  for (const b of bloques ?? [])
    for (const p of b.paragraphs ?? [])
      for (const l of p.lines ?? []) lineas.push((l.words ?? []).map(palabraLimpia).join(' '))
  return lineas.join('\n')
}
