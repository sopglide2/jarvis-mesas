// Cargar varias mesas de una vez: se pega texto y comprobantes en cada mesa y
// al final "Calcular todo" revisa cada una (funciones puras, con pruebas).
import { leerMensaje } from './lectura/mensaje.js'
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
 * Datos de la mesa a partir de lo pegado. La mesa ya está elegida (fila de la lista);
 * del mensaje solo se toman cliente y combo, y se avisa si dice otra mesa.
 */
export function datosMesa({ area, numero, texto, combos = [], areas = [], monto = 0, comboPrevio = null }) {
  const m = leerMensaje(texto, { areas, combos })
  const combo = m.combo ?? comboPrevio ?? (monto ? comboPorMonto(monto, combos) : null)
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
