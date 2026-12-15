// Cargar varias mesas de una vez: se pega texto y comprobantes en cada mesa y
// al final "Calcular todo" revisa cada una (funciones puras, con pruebas).
import { buscarArea, buscarCombo, leerMensaje } from './lectura/mensaje.js'
import { normalizar } from './lectura/texto.js'
import { evaluarPago, sumarMontos } from './registro.js'
import { normalizarOperacion } from './operacion.js'
import { bs } from './formato.js'

const vacio = (v) => v == null || v === ''
export const claveMesa = (areaId, numero) => `${areaId}|${numero}`

/** Si el mensaje no trae combo, se deduce del monto cuando un solo combo tiene ese precio. */
export function comboPorMonto(monto, combos = []) {
  const c = (v) => Math.round(Number(v || 0) * 100)
  const iguales = combos.filter((x) => c(x.precio) === c(monto))
  return iguales.length === 1 ? iguales[0] : null
}

/**
 * "Combo Pachamama" sirve para los dos: según lo que entró, Pachamama (1000; 900 con comisión)
 * o Pachamama Cumpleañero (1300; 1200 con comisión). Se elige el más barato que cubra el monto.
 */
export function pachamamaPorMonto(combo, monto, combos = []) {
  if (!combo?.es_pachamama || !monto) return combo
  const pm = combos.filter((c) => c.es_pachamama).sort((a, b) => a.precio - b.precio)
  return pm.find((c) => Number(c.precio) >= Number(monto)) ?? pm[pm.length - 1] ?? combo
}

/**
 * Datos de la mesa a partir de lo pegado. La mesa ya está elegida (fila de la lista);
 * del mensaje solo se toman cliente y combo, y se avisa si dice otra mesa.
 */
export function datosMesa({ area, numero, texto, combos = [], areas = [], monto = 0, comboPrevio = null }) {
  const m = leerMensaje(texto, { areas, combos })
  const combo = comboPrevio ?? pachamamaPorMonto(m.combo, monto, combos) ?? (monto ? comboPorMonto(monto, combos) : null)
  const otra = m.area && m.mesa != null && (m.area.id !== area.id || m.mesa !== numero) ? `${m.area.nombre} ${m.mesa}` : null
  return { mesa: { area, mesa: numero, cliente: m.cliente, combo }, otra }
}

/** Operaciones repetidas en todo el lote: devuelve Set de "clave|índice". */
export function repetidosEnLote(mesas) {
  const vistos = new Map()
  const rep = new Set()
  for (const { clave, recibos } of mesas) {
    recibos.forEach((r, i) => {
      const k = normalizarOperacion(r.operacion)
      if (!k) return
      const id = `${clave}|${i}`
      if (vistos.has(k)) { rep.add(id); rep.add(vistos.get(k)) } else vistos.set(k, id)
    })
  }
  return rep
}

/**
 * Revisa una mesa del lote.
 * enBase: { índice: pago existente } · repetidos: Set de "clave|índice" (de repetidosEnLote)
 * @returns {{ evaluacion, faltan, bloqueos, avisos, pregunta, lista(tipoMenor, aceptaAvisos) }}
 */
export function revisarMesa({ clave, mesa, recibos, pagosPrevios = [], combosPorId = new Map(), enBase = {}, repetidos = new Set(), otra = null }) {
  const total = sumarMontos(recibos)
  const evaluacion = evaluarPago({ monto: total, combo: mesa.combo, pagosPrevios, combosPorId, cliente: mesa.cliente })
  const faltan = []
  if (!recibos.length) faltan.push('comprobante')
  recibos.forEach((r, i) => {
    if (vacio(r.monto) || !(Number(r.monto) > 0)) faltan.push(`${i}.monto`)
    if (!r.cuenta) faltan.push(`${i}.cuenta`)
  })
  const bloqueos = []
  Object.values(enBase).forEach((p) => bloqueos.push(`Comprobante ya registrado (${bs(p.monto)}).`))
  if (recibos.some((_, i) => repetidos.has(`${clave}|${i}`))) bloqueos.push('Comprobante repetido en otra mesa.')
  const avisos = []
  if (otra) avisos.push(`El mensaje dice ${otra}.`)
  if (evaluacion.clientePrevio) avisos.push(`Ya está a nombre de ${evaluacion.clientePrevio}.`)
  if (evaluacion.caso === 'ya-cerrada') avisos.push('Ya estaba pagada.')
  if (evaluacion.caso === 'mayor') avisos.push(`Entró ${bs(total)}, faltaban ${bs(evaluacion.falta)}.`)
  const pregunta = evaluacion.caso === 'menor'
  return {
    total,
    evaluacion,
    faltan,
    bloqueos,
    avisos,
    pregunta,
    /** ¿Se puede guardar? */
    lista: (tipoMenor, aceptaAvisos) =>
      !faltan.length && !bloqueos.length && (!pregunta || !!tipoMenor) && (!avisos.length || !!aceptaAvisos),
  }
}

// ---------- Un comprobante para varias mesas ("lounge 9 y 10") ----------

/** Si el mensaje nombra varias mesas de un área ("lounge 9 y 10", "pacha 3, 4"), las devuelve. */
export function mesasDelMensaje(texto, areas = []) {
  for (const linea of String(texto ?? '').split(/\r?\n/)) {
    const area = buscarArea(linea, areas)
    if (!area) continue
    const resto = normalizar(linea).replace(normalizar(area.nombre), ' ')
    const numeros = [...new Set((resto.match(/\d{1,3}/g) ?? []).map(Number))].filter((n) => n >= 1)
    return numeros.length >= 2 ? { area, numeros } : null
  }
  return null
}

/** Combos en el orden en que aparecen, uno por línea ("Combo cumpleañero" dos veces = dos combos). */
export function combosDelMensaje(texto, combos = [], areas = []) {
  return String(texto ?? '').split(/\r?\n/)
    .filter((l) => !buscarArea(l, areas))
    .map((l) => buscarCombo(l, combos))
    .filter(Boolean)
}

/**
 * Reparte un monto entre mesas según lo que le falta a cada una.
 * Alcanza: cada una recibe lo suyo y lo que sobra va a la última.
 * No alcanza: en proporción, en Bs enteros, la última se lleva el redondeo.
 */
export function dividirMonto(total, faltas) {
  const c = (v) => Math.round(Number(v || 0) * 100)
  const t = c(total)
  const fs = faltas.map(c)
  const suma = fs.reduce((s, x) => s + x, 0)
  let partes
  if (suma && t >= suma) partes = fs.map((x, i) => (i === fs.length - 1 ? x + t - suma : x))
  else {
    // Sin precios se reparte igual; si no alcanza, en proporción a lo que falta
    const peso = suma ? fs : fs.map(() => 1)
    const total = suma || fs.length
    partes = peso.map((x) => Math.floor((t * x) / total / 100) * 100)
    partes[partes.length - 1] += t - partes.reduce((s, x) => s + x, 0)
  }
  return partes.map((x) => x / 100)
}

/** "pagado en parthium" → la cuenta PARTHIUM. */
export function cuentaDelTexto(texto, cuentas = []) {
  const t = normalizar(texto)
  const m = t.match(/pag(?:ado|ada|o|ó)\s+(?:en|a)\s+(?:la\s+)?(?:cuenta\s+)?([a-z ]+)/)
  if (!m) return null
  return cuentas.find((c) => m[1].trim().startsWith(normalizar(c.nombre))) ??
    cuentas.find((c) => m[1].trim().startsWith(normalizar(c.nombre).split(' ')[0])) ?? null
}
