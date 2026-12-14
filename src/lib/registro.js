// Reglas para registrar un pago nuevo en una mesa (funciones puras, con pruebas).
import { resumirMesas } from './calculos.js'
import { normalizar } from './lectura/texto.js'

const c = (v) => Math.round(Number(v || 0) * 100)

/**
 * Compara el monto nuevo con lo que le falta a la mesa.
 * @returns {{ precio, yaPagado, falta, caso, clientePrevio, comboPrevio }}
 *   caso: 'sin-precio' | 'completa' | 'exacto' | 'menor' | 'mayor' | 'ya-cerrada'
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
  else if (!precio) caso = 'sin-precio'
  else if (!monto) caso = 'sin-precio'
  else if (c(monto) === c(falta)) caso = 'exacto'
  else if (c(monto) < c(falta)) caso = 'menor'
  else caso = 'mayor'

  return { precio, yaPagado, falta, caso, clientePrevio, comboPrevio }
}

/**
 * Arma la fila para la tabla pagos.
 * tipoMenor: 'parcial' (paga en partes) | 'comision' (el relacionador se quedó la diferencia)
 */
export function armarFila({ noche, datos, evaluacion, tipoMenor, mensaje }) {
  const { monto } = datos
  let cierre = 'parcial'
  let comision = 0
  if (evaluacion.caso === 'exacto' || evaluacion.caso === 'mayor') cierre = 'completo'
  if (evaluacion.caso === 'menor' && tipoMenor === 'comision') {
    cierre = 'completo'
    comision = (c(evaluacion.falta) - c(monto)) / 100
  }
  const combo = datos.combo ?? null
  return {
    noche,
    area_id: datos.area.id,
    mesa: Number(datos.mesa),
    cliente: datos.cliente?.trim() || null,
    combo_id: combo?.id ?? null,
    precio_combo: combo ? Number(combo.precio) : null,
    monto: Number(monto),
    cierre,
    comision,
    cuenta_id: datos.cuenta?.id ?? null,
    cuenta_leida: datos.cuenta_leida || null,
    fecha_comprobante: datos.fecha || null,
    pagador: datos.pagador?.trim() || null,
    banco_origen: datos.banco_origen?.trim() || null,
    operacion: datos.operacion?.trim() || null,
    mensaje: mensaje?.trim() || null,
  }
}
