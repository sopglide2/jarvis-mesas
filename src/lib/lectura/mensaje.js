// Lee el mensaje de WhatsApp de una reserva:
//   línea 1: área + mesa   ("pacha 2", "Cholet mesa 5", "parrales #12")
//   línea 2: cliente       ("Mikaela Rojas")
//   línea 3: combo         ("cumpleañero", "pachamama")
// Es tolerante: busca cada dato en cualquier línea y avisa lo que falta.
import { normalizar } from './texto.js'

// Otras formas de escribir un combo (normalizadas) -> nombre en la base
const ALIAS_COMBO = {
  cumple: 'Cumpleañero',
  cumpleanos: 'Cumpleañero',
  'cumple jager': 'Cumpleañero Jager',
  'cumpleanero jagger': 'Cumpleañero Jager',
  jagger: 'Jager',
  'pacha mama': 'Pachamama',
  'pacha mama cumple': 'Pachamama Cumpleañero',
  'pacha mama cumpleanero': 'Pachamama Cumpleañero',
  'pachamama cumple': 'Pachamama Cumpleañero',
  'pachamama cumpleanos': 'Pachamama Cumpleañero',
  'cumple pachamama': 'Pachamama Cumpleañero',
  'cumpleanero pachamama': 'Pachamama Cumpleañero',
}

// Quita el encabezado que agrega WhatsApp al copiar: "[13/12/26, 22:15] Ana: "
const sinEncabezado = (l) => l.replace(/^\s*\[[^\]]*\]\s*[^:]{1,40}:\s*/, '').trim()

const palabras = (s) => normalizar(s).replace(/([a-z])(\d)/g, '$1 $2').replace(/[^a-z0-9#]+/g, ' ').trim().split(' ').filter(Boolean)

/** Busca un área como palabra completa ("pacha" no coincide con "pachamama"). */
export function buscarArea(linea, areas) {
  const ws = palabras(linea)
  // Las áreas de nombre más largo primero
  const orden = [...areas].sort((a, b) => b.nombre.length - a.nombre.length)
  for (const a of orden) {
    const nombre = palabras(a.nombre)
    for (let i = 0; i + nombre.length <= ws.length; i++) {
      if (nombre.every((w, j) => ws[i + j] === w)) return a
    }
  }
  return null
}

/** Número de mesa en la línea del área: "cholet 5", "cholet mesa 5", "mesa #5 cholet", "cholet5" */
function buscarMesa(linea) {
  const t = normalizar(linea)
  const m = t.match(/(?:mesa|m|#|n[°ºo]?\.?)\s*#?\s*(\d{1,3})\b/) || t.match(/[a-z]\s*#?\s*(\d{1,3})\b/) || t.match(/\b(\d{1,3})\b/)
  return m ? Number(m[1]) : null
}

/** Combo más largo que aparezca en la línea ("cumpleañero jager" gana a "cumpleañero"). */
export function buscarCombo(linea, combos) {
  const t = ` ${palabras(linea).join(' ')} `
  const candidatos = [
    ...combos.map((c) => ({ clave: palabras(c.nombre).join(' '), combo: c })),
    ...Object.entries(ALIAS_COMBO)
      .map(([clave, nombre]) => ({ clave, combo: combos.find((c) => c.nombre === nombre) }))
      .filter((x) => x.combo),
  ].sort((a, b) => b.clave.length - a.clave.length)
  return candidatos.find((x) => t.includes(` ${x.clave} `))?.combo ?? null
}

/**
 * @returns {{ area, mesa, cliente, combo, faltan: string[], avisos: string[] }}
 *   area/combo son filas de la base (o null); faltan lista lo que hay que pedir.
 */
export function leerMensaje(texto, { areas = [], combos = [] } = {}) {
  const lineas = String(texto ?? '')
    .split(/\r?\n/)
    .map(sinEncabezado)
    .filter(Boolean)

  let area = null
  let mesa = null
  let combo = null
  let iArea = -1
  let iCombo = -1

  lineas.forEach((l, i) => {
    if (!area) {
      const a = buscarArea(l, areas)
      if (a) { area = a; iArea = i; mesa = buscarMesa(l.replace(new RegExp(a.nombre, 'i'), ' ')) }
    }
  })
  lineas.forEach((l, i) => {
    if (!combo && i !== iArea) {
      const c = buscarCombo(l, combos)
      if (c) { combo = c; iCombo = i }
    }
  })
  // Si el combo vino en la misma línea del área ("pacha 2 pachamama")
  if (!combo && iArea >= 0) {
    const c = buscarCombo(lineas[iArea], combos)
    if (c) { combo = c; iCombo = iArea }
  }

  // Cliente: la primera línea que no es ni área ni combo y tiene letras
  const cliente = lineas.find((l, i) => i !== iArea && i !== iCombo && /\p{L}/u.test(l)) ?? ''

  const faltan = []
  const avisos = []
  if (!area) faltan.push('area')
  if (mesa == null) faltan.push('mesa')
  if (!cliente) faltan.push('cliente')
  if (!combo) faltan.push('combo')
  if (area && mesa != null && (mesa < 1 || mesa > area.mesas)) {
    avisos.push(`${area.nombre} tiene mesas del 1 al ${area.mesas}, pero el mensaje dice ${mesa}.`)
  }

  return { area, mesa, cliente: cliente.replace(/\s+/g, ' '), combo, faltan, avisos }
}
