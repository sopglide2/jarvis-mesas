import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comboPorMonto, datosMesa, repetidosEnLote, revisarMesa, claveMesa } from '../src/lib/lote.js'

const pachaA = { id: 1, nombre: 'Pacha', mesas: 12 }
const lounge = { id: 2, nombre: 'Lounge', mesas: 12 }
const areas = [pachaA, lounge]
const cumple = { id: 1, nombre: 'Cumpleañero', precio: 980 }
const jager = { id: 3, nombre: 'Cumpleañero Jager', precio: 980 }
const mama = { id: 2, nombre: 'Pachamama', precio: 1300, es_pachamama: true }
const combos = [mama, cumple]
const combosPorId = new Map([[1, cumple], [2, mama], [3, jager]])
const cuenta = { id: 10, nombre: 'PACHA SUNSET' }
const rec = (monto, o) => ({ monto, cuenta, operacion: `OP${monto}`, ...o })

test('la mesa viene de la fila; del mensaje salen cliente y combo', () => {
  const { mesa, otra } = datosMesa({ area: pachaA, numero: 1, texto: 'Mikaela Rojas\ncumpleañero', combos, areas })
  assert.equal(mesa.area.id, 1)
  assert.equal(mesa.mesa, 1)
  assert.equal(mesa.cliente, 'Mikaela Rojas')
  assert.equal(mesa.combo.id, 1)
  assert.equal(otra, null)
})

test('si el mensaje trae su línea de mesa igual, no molesta; si es otra, avisa', () => {
  assert.equal(datosMesa({ area: pachaA, numero: 2, texto: 'pacha 2\nAna\ncumple', combos, areas }).otra, null)
  const r = datosMesa({ area: pachaA, numero: 2, texto: 'lounge 5\nAna\ncumple', combos, areas })
  assert.equal(r.otra, 'Lounge 5')
  assert.equal(r.mesa.cliente, 'Ana')
})

test('sin combo en el mensaje se deduce del monto si un solo combo tiene ese precio', () => {
  assert.equal(comboPorMonto(1300, combos).id, 2)
  assert.equal(comboPorMonto(980, [...combos, jager]), null) // dos combos de 980: no adivina
  assert.equal(comboPorMonto(500, combos), null)
  const { mesa } = datosMesa({ area: pachaA, numero: 3, texto: 'Jorge', combos, areas, monto: 1300 })
  assert.equal(mesa.combo.id, 2)
})

test('el combo de pagos anteriores de la mesa gana al deducido', () => {
  const { mesa } = datosMesa({ area: pachaA, numero: 3, texto: 'Jorge', combos, areas, monto: 980, comboPrevio: mama })
  assert.equal(mesa.combo.id, 2)
})

test('mesa que cuadra queda lista sin preguntar nada', () => {
  const { mesa } = datosMesa({ area: pachaA, numero: 1, texto: 'Ana\ncumple', combos, areas })
  const r = revisarMesa({ clave: '1|1', mesa, recibos: [rec(490), rec(490, { operacion: 'X2' })], combosPorId })
  assert.equal(r.evaluacion.caso, 'exacto')
  assert.equal(r.total, 980)
  assert.ok(r.lista())
})

test('entra menos: pregunta paga después o comisión', () => {
  const { mesa } = datosMesa({ area: pachaA, numero: 4, texto: 'Ana\ncumple', combos, areas })
  const r = revisarMesa({ clave: '1|4', mesa, recibos: [rec(880)], combosPorId })
  assert.ok(r.pregunta)
  assert.ok(!r.lista(null))
  assert.ok(r.lista('comision'))
})

test('falta monto o cuenta: no se guarda hasta completarlo', () => {
  const { mesa } = datosMesa({ area: pachaA, numero: 1, texto: 'Ana\ncumple', combos, areas })
  const r = revisarMesa({ clave: '1|1', mesa, recibos: [rec('', { cuenta: null })], combosPorId })
  assert.deepEqual(r.faltan, ['0.monto', '0.cuenta'])
  assert.ok(!r.lista('parcial', true))
  assert.deepEqual(revisarMesa({ clave: '1|1', mesa, recibos: [], combosPorId }).faltan, ['comprobante'])
})

test('el mismo comprobante pegado en dos mesas se bloquea en ambas', () => {
  const lote = [
    { clave: claveMesa(1, 1), recibos: [rec(980, { operacion: 'AB-12' })] },
    { clave: claveMesa(2, 3), recibos: [rec(100), rec(980, { operacion: 'ab12' })] },
  ]
  const rep = repetidosEnLote(lote)
  assert.deepEqual([...rep].sort(), ['1|1|0', '2|3|1'])
  const { mesa } = datosMesa({ area: pachaA, numero: 1, texto: 'Ana\ncumple', combos, areas })
  const r = revisarMesa({ clave: '1|1', mesa, recibos: lote[0].recibos, combosPorId, repetidos: rep })
  assert.equal(r.bloqueos.length, 1)
  assert.ok(!r.lista(null, true))
})

test('ya registrado en la base bloquea; avisos piden "guardar igual"', () => {
  const { mesa } = datosMesa({ area: pachaA, numero: 1, texto: 'Ana\ncumple', combos, areas })
  const b = revisarMesa({ clave: '1|1', mesa, recibos: [rec(980)], combosPorId, enBase: { 0: { monto: 980 } } })
  assert.ok(!b.lista(null, true))
  const a = revisarMesa({ clave: '1|1', mesa, recibos: [rec(1000)], combosPorId })
  assert.equal(a.evaluacion.caso, 'mayor')
  assert.ok(!a.lista())
  assert.ok(a.lista(null, true))
})

// ---------- Un comprobante para varias mesas ----------
import { mesasDelMensaje, combosDelMensaje, dividirMonto, cuentaDelTexto } from '../src/lib/lote.js'

const msgDoble = 'lounge 9 y 10\nGary Salas Esprella\nCombo cumpleañero\nCombo cumpleañero'

test('"lounge 9 y 10" son dos mesas de Lounge; una sola mesa no cuenta', () => {
  const r = mesasDelMensaje(msgDoble, areas)
  assert.equal(r.area.id, 2)
  assert.deepEqual(r.numeros, [9, 10])
  assert.deepEqual(mesasDelMensaje('pacha 3, 4 y 5\nAna', areas).numeros, [3, 4, 5])
  assert.equal(mesasDelMensaje('pacha 2\nAna\npachamama', areas), null)
  assert.equal(mesasDelMensaje('Ana\ncumple', areas), null)
})

test('un combo por línea, en orden', () => {
  assert.deepEqual(combosDelMensaje(msgDoble, combos, areas).map((c) => c.id), [1, 1])
  assert.deepEqual(combosDelMensaje('lounge 1 y 2\nAna\npachamama\ncumple', combos, areas).map((c) => c.id), [2, 1])
})

test('dividir: cabal, sobra, no alcanza y sin precios', () => {
  assert.deepEqual(dividirMonto(1960, [980, 980]), [980, 980])
  assert.deepEqual(dividirMonto(2000, [980, 980]), [980, 1020])
  assert.deepEqual(dividirMonto(1760, [980, 980]), [880, 880])
  assert.deepEqual(dividirMonto(2280, [1300, 980]), [1300, 980])
  assert.deepEqual(dividirMonto(1001, [0, 0]), [500, 501])
  const p = dividirMonto(1777, [980, 980])
  assert.equal(p[0] + p[1], 1777)
})

test('"pagado en parthium" elige la cuenta', () => {
  const cs = [{ id: 1, nombre: 'PACHA SUNSET' }, { id: 2, nombre: 'PARTHIUM' }, { id: 3, nombre: 'MAMA' }]
  assert.equal(cuentaDelTexto('lounge 8\nWaldo aliaga\nCombo gin\npagado en parthium', cs).id, 2)
  assert.equal(cuentaDelTexto('pagó en pacha sunset', cs).id, 1)
  assert.equal(cuentaDelTexto('pago en mama', cs).id, 3)
  assert.equal(cuentaDelTexto('Ana\ncumple', cs), null)
})

test('"Combo Pachamama": 900/1000 es Pachamama; 1200/1300 es Pachamama Cumpleañero', () => {
  const pm = { id: 9, nombre: 'Pachamama', precio: 1000, es_pachamama: true }
  const pmc = { id: 2, nombre: 'Pachamama Cumpleañero', precio: 1300, es_pachamama: true }
  const cs = [cumple, pm, pmc]
  const combo = (monto, texto = 'Ana\nCombo Pachamama') => datosMesa({ area: pachaA, numero: 1, texto, combos: cs, areas, monto }).mesa.combo.id
  assert.equal(combo(900), 9)
  assert.equal(combo(1000), 9)
  assert.equal(combo(1200), 2)
  assert.equal(combo(1300), 2)
  assert.equal(combo(0), 9) // sin monto aún: el que dice el mensaje
  assert.equal(combo(980, 'Ana\ncumpleañero'), 1) // otros combos no cambian
})
