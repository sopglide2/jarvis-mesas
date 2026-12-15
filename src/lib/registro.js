// Reglas para registrar pagos nuevos en una mesa (funciones puras, con pruebas).
import { resumirMesas } from './calculos.js'
import { normalizar } from './lectura/texto.js'
import { normalizarOperacion } from './operacion.js'

const c = (v) => Math.round(Number(v || 0) * 100)

/**
 * Compara lo que entra ahora (uno o varios comprobantes) con lo que le falta a la mesa.
 * @returns {{ precio, yaPagado, falta, caso, clientePrevio, comboPrevio }}
 *   caso: 'sin-precio' | 'exacto' | 'menor' | 'mayor' | 'ya-cerrada'
 */
export function evaluarPago({ monto, combo, pagosPrevios = [], combosPorId = new Map(), cliente = '' }) {
  const previa = pagosPrevios.length ? [...resumirMesas(pagosPrevios, combosPorId).values()][0] : null
  const comboPrevio = previa?.combo_id != null ? combosPorId.get(previa.combo_id) ?? null : null
  const precio = previa?.precio || Number(combo?.precio ?? 0)
  const yaPagado = previa?.pagado ?? 0
  const falta = previa ? previa.falta : precio
  const clientePrevio = previa?.cliente && cliente && normalizar(previa.cliente) !== normalizar(cliente) ? previa.cliente : null

  let caso
  if (previa?.completo) caso = 'ya-cerrada'
  else if (!precio || !monto) caso = 'sin-precio'
  else if (c(monto) === c(falta)) caso = 'exacto'
  else if (c(monto) < c(falta)) caso = 'menor'
  else caso = 'mayor'

  return { precio, yaPagado, falta, caso, clientePrevio, comboPrevio }
}

/** Suma de los montos de varios comprobantes, sin errores de coma flotante. */
export const sumarMontos = (recibos) => recibos.reduce((s, r) => s + c(r.monto), 0) / 100

/** Números de transacción repetidos dentro de los mismos comprobantes que se están subiendo. */
export function repetidosEntreSi(recibos) {
  const vistos = new Map()
  const repetidos = new Set()
  recibos.forEach((r, i) => {
    const k = normalizarOperacion(r.operacion)
    if (!k) return
    if (vistos.has(k)) { repetidos.add(i); repetidos.add(vistos.get(k)) } else vistos.set(k, i)
  })
  return repetidos
}

/**
 * Arma una fila de la tabla pagos por cada comprobante.
 * tipoMenor: 'parcial' (paga en partes) | 'comision' (el relacionador se quedó la diferencia)
 * Si es comisión, la comisión va en la última fila.
 */
export function armarFilas({ noche, mesa, recibos, evaluacion, tipoMenor, mensaje }) {
  const total = sumarMontos(recibos)
  // Sin combo de la lista ("combo gin" sin precio cargado): se acepta como pagado
  const cierra = evaluacion.caso === 'exacto' || evaluacion.caso === 'mayor' || evaluacion.caso === 'sin-precio' || (evaluacion.caso === 'menor' && tipoMenor === 'comision')
  const comision = evaluacion.caso === 'menor' && tipoMenor === 'comision' ? (c(evaluacion.falta) - c(total)) / 100 : 0
  const combo = mesa.combo ?? null
  return recibos.map((r, i) => ({
    noche,
    area_id: mesa.area.id,
    mesa: Number(mesa.mesa),
    cliente: mesa.cliente?.trim() || null,
    combo_id: combo?.id ?? null,
    precio_combo: combo ? Number(combo.precio) : null,
    monto: Number(r.monto),
    cierre: cierra ? 'completo' : 'parcial',
    comision: i === recibos.length - 1 ? comision : 0,
    cuenta_id: r.cuenta?.id ?? null,
    cuenta_leida: r.cuenta_leida || null,
    fecha_comprobante: r.fecha || null,
    pagador: r.pagador?.trim() || null,
    banco_origen: r.banco_origen?.trim() || null,
    operacion: r.operacion?.trim() || null,
    mensaje: mensaje?.trim() || null,
  }))
}
