// Saca el texto de un comprobante dentro del navegador, gratis y sin enviar
// el archivo a ningún servicio de IA:
// - PDF con texto (la mayoría de los bancos): se lee directo con pdf.js.
// - Foto, o PDF que en realidad es una imagen: se lee con Tesseract (OCR en español).
// Las librerías se cargan solo cuando hacen falta, para que la app abra rápido.

import { textoSinFantasmas } from './fantasmas.js'
import { umbralAdaptativo } from './umbral.js'

const esPdf = (archivo) => archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name)

async function cargarPdf(archivo) {
  const pdfjs = await import('pdfjs-dist')
  const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  return pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise
}

/** Junta los pedazos de texto del PDF en líneas, de arriba hacia abajo. */
async function textoDePdf(pdf) {
  const lineas = []
  for (let n = 1; n <= Math.min(pdf.numPages, 3); n++) {
    const pagina = await pdf.getPage(n)
    const { items } = await pagina.getTextContent()
    const filas = new Map()
    for (const it of items) {
      if (!it.str?.trim()) continue
      const y = Math.round(it.transform[5] / 3) // misma altura ±3pt = misma línea
      if (!filas.has(y)) filas.set(y, [])
      filas.get(y).push({ x: it.transform[4], s: it.str })
    }
    ;[...filas.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, partes]) => lineas.push(partes.sort((a, b) => a.x - b.x).map((p) => p.s).join(' ')))
  }
  return lineas.join('\n')
}

/** Dibuja la primera página del PDF como imagen (para PDFs escaneados). */
async function imagenDePdf(pdf) {
  const pagina = await pdf.getPage(1)
  const vista = pagina.getViewport({ scale: 2.5 })
  const canvas = document.createElement('canvas')
  canvas.width = vista.width
  canvas.height = vista.height
  await pagina.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vista }).promise
  return canvas
}

/**
 * Prepara la imagen para el lector: la agranda, la pasa a blanco y negro y
 * oscurece el texto de color claro (por ejemplo las etiquetas verdes del BNB,
 * que sin esto no se leen). Si el comprobante es oscuro, lo invierte.
 */
async function prepararImagen(origen, adaptativo) {
  const img = origen instanceof HTMLCanvasElement ? origen : await createImageBitmap(origen)
  const escala = img.width < 1400 ? 2 : 1
  const canvas = document.createElement('canvas')
  canvas.width = img.width * escala
  canvas.height = img.height * escala
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const datos = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = datos.data
  let suma = 0
  for (let i = 0; i < px.length; i += 4) suma += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
  const oscuro = suma / (px.length / 4) < 110
  const gris = new Uint8Array(px.length / 4)
  for (let i = 0; i < px.length; i += 4) {
    const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
    gris[i / 4] = oscuro ? 255 - l : l
  }
  const bn = adaptativo ? umbralAdaptativo(gris, canvas.width, canvas.height) : gris.map((l) => (l < 190 ? 0 : 255))
  for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = bn[i / 4]
  ctx.putImageData(datos, 0, 0)
  return canvas
}

let workerOcr = null
async function ocr(imagen, alAvanzar, adaptativo) {
  const { createWorker } = await import('tesseract.js')
  if (!workerOcr) {
    workerOcr = createWorker('spa', 1, {
      logger: (m) => m.status === 'recognizing text' && alAvanzar?.(m.progress),
    })
  }
  const w = await workerOcr
  const { data } = await w.recognize(await prepararImagen(imagen, adaptativo), {}, { text: true, blocks: true })
  return data.blocks?.length ? textoSinFantasmas(data.blocks) : data.text
}

/**
 * @param {File} archivo  PDF o imagen del comprobante
 * @param {(paso: string, progreso?: number) => void} alAvanzar
 * @param {{ adaptativo?: boolean }} op  adaptativo: segunda pasada para fotos con sombras
 * @returns {Promise<{ texto: string, metodo: 'pdf' | 'ocr' }>}
 */
export async function extraerTexto(archivo, alAvanzar = () => {}, { adaptativo = false } = {}) {
  if (esPdf(archivo)) {
    alAvanzar('Abriendo el PDF…')
    const pdf = await cargarPdf(archivo)
    const texto = await textoDePdf(pdf)
    if (texto.replace(/\s/g, '').length >= 20) return { texto, metodo: 'pdf' }
    alAvanzar('El PDF es una imagen, leyéndolo…')
    const canvas = await imagenDePdf(pdf)
    return { texto: await ocr(canvas, (p) => alAvanzar('Leyendo el comprobante…', p), adaptativo), metodo: 'ocr' }
  }
  alAvanzar('Leyendo la foto…')
  return { texto: await ocr(archivo, (p) => alAvanzar('Leyendo la foto…', p), adaptativo), metodo: 'ocr' }
}
