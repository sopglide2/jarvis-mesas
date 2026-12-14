import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluarPago, armarFila } from '../src/lib/registro.js'

const cumple = { id: 1, nombre: 'Cumpleañero', precio: 980 }
const pacha = { id: 2, nombre: 'Pachamama', precio: 1300, es_pachamama: true }
const combosPorId = new Map([[1, cumple], [2, pacha]])
const datos = (o) => ({ area: { id: 3 }, mesa: 4, cliente: 'Ana', combo: cumple, monto: 980, cuenta: { id: 10 }, ...o })

test('mesa nueva con el monto exacto queda completa', () => {
  const e = evaluarPago({ monto: 980, combo: cumple })
  assert.equal(e.caso, 'exacto')
  const f = armarFila({ noche: '2026-12-19', datos: datos(), evaluacion: e })
  assert.equal(f.cierre, 'completo')
  assert.equal(f.comision, 0)
  assert.equal(f.precio_combo, 980)
})

test('880 de un 980: si es comisión, se cierra con 100 de comisión', () => {
  const e = evaluarPago({ monto: 880, combo: cumple })
  assert.equal(e.caso, 'menor')
  const f = armarFila({ noche: '2026-12-19', datos: datos({ monto: 880 }), evaluacion: e, tipoMenor: 'comision' })
  assert.equal(f.cierre, 'completo')
  assert.equal(f.comision, 100)
})

test('500 de un 980 en partes: queda parcial', () => {
  const e = evaluarPago({ monto: 500, combo: cumple })
  const f = armarFila({ noche: '2026-12-19', datos: datos({ monto: 500 }), evaluacion: e, tipoMenor: 'parcial' })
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
  const f = armarFila({ noche: '2026-12-19', datos: datos({ combo: pacha, monto: 1000 }), evaluacion: e, tipoMenor: 'comision' })
  assert.equal(f.comision, 300)
})
