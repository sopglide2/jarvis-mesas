import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluarPago, armarFilas, sumarMontos, repetidosEntreSi } from '../src/lib/registro.js'

const cumple = { id: 1, nombre: 'Cumpleañero', precio: 980 }
const pacha = { id: 2, nombre: 'Pachamama', precio: 1300, es_pachamama: true }
const combosPorId = new Map([[1, cumple], [2, pacha]])
const mesa = (o) => ({ area: { id: 3 }, mesa: 4, cliente: 'Ana', combo: cumple, ...o })
const rec = (monto, o) => ({ monto, cuenta: { id: 10 }, operacion: `OP${monto}`, ...o })
const noche = '2026-12-19'

test('un comprobante con el monto exacto queda completo', () => {
  const e = evaluarPago({ monto: 980, combo: cumple })
  assert.equal(e.caso, 'exacto')
  const [f] = armarFilas({ noche, mesa: mesa(), recibos: [rec(980)], evaluacion: e })
  assert.equal(f.cierre, 'completo')
  assert.equal(f.comision, 0)
  assert.equal(f.precio_combo, 980)
})

test('varios comprobantes suman el combo: 500 + 300 + 180 = 980', () => {
  const recibos = [rec(500), rec(300), rec(180)]
  assert.equal(sumarMontos(recibos), 980)
  const e = evaluarPago({ monto: sumarMontos(recibos), combo: cumple })
  assert.equal(e.caso, 'exacto')
  const filas = armarFilas({ noche, mesa: mesa(), recibos, evaluacion: e })
  assert.equal(filas.length, 3)
  assert.deepEqual(filas.map((f) => f.monto), [500, 300, 180])
  assert.ok(filas.every((f) => f.cierre === 'completo' && f.mesa === 4 && f.combo_id === 1))
})

test('dos comprobantes que no llegan: comisión va solo en el último', () => {
  const recibos = [rec(400), rec(480)]
  const e = evaluarPago({ monto: sumarMontos(recibos), combo: cumple })
  assert.equal(e.caso, 'menor')
  const filas = armarFilas({ noche, mesa: mesa(), recibos, evaluacion: e, tipoMenor: 'comision' })
  assert.deepEqual(filas.map((f) => f.comision), [0, 100])
  assert.ok(filas.every((f) => f.cierre === 'completo'))
})

test('500 de un 980 en partes: queda parcial', () => {
  const e = evaluarPago({ monto: 500, combo: cumple })
  const [f] = armarFilas({ noche, mesa: mesa(), recibos: [rec(500)], evaluacion: e, tipoMenor: 'parcial' })
  assert.equal(f.cierre, 'parcial')
  assert.equal(f.comision, 0)
})

test('segundo pago completa lo que faltaba de la mesa', () => {
  const previos = [{ area_id: 3, mesa: 4, combo_id: 1, precio_combo: 980, monto: 500, cliente: 'Ana', comision: 0, cierre: 'parcial', created_at: '1' }]
  const e = evaluarPago({ monto: 480, combo: null, pagosPrevios: previos, combosPorId, cliente: 'ana' })
  assert.equal(e.falta, 480)
  assert.equal(e.yaPagado, 500)
  assert.equal(e.caso, 'exacto')
  assert.equal(e.clientePrevio, null)
  assert.equal(e.comboPrevio.nombre, 'Cumpleañero')
})

test('avisa si la mesa ya está a nombre de otra persona o ya está pagada', () => {
  const previos = [{ area_id: 3, mesa: 4, combo_id: 2, precio_combo: 1300, monto: 1300, cliente: 'Luis', comision: 0, cierre: 'completo', created_at: '1' }]
  const e = evaluarPago({ monto: 1300, combo: pacha, pagosPrevios: previos, combosPorId, cliente: 'Ana' })
  assert.equal(e.clientePrevio, 'Luis')
  assert.equal(e.caso, 'ya-cerrada')
})

test('Pachamama 1300 cobrado como 1000: comisión de 300', () => {
  const e = evaluarPago({ monto: 1000, combo: pacha })
  const [f] = armarFilas({ noche, mesa: mesa({ combo: pacha }), recibos: [rec(1000)], evaluacion: e, tipoMenor: 'comision' })
  assert.equal(f.comision, 300)
})

test('detecta el mismo comprobante subido dos veces en el mismo envío', () => {
  const r = repetidosEntreSi([rec(100, { operacion: '1P-4193' }), rec(200), rec(100, { operacion: '1p 4193' })])
  assert.deepEqual([...r].sort(), [0, 2])
})

test('combo que no está en la lista: se acepta y queda completo', () => {
  const e = evaluarPago({ monto: 400, combo: null })
  assert.equal(e.caso, 'sin-precio')
  const [f] = armarFilas({ noche, mesa: mesa({ combo: null }), recibos: [rec(400)], evaluacion: e })
  assert.equal(f.cierre, 'completo')
  assert.equal(f.combo_id, null)
})
