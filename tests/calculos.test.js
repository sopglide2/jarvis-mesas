import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resumirMesas, totalesNoche, cuadrePorCuenta, reporteNoche } from '../src/lib/calculos.js'

const combos = new Map([
  [1, { id: 1, nombre: 'Cumpleañero', precio: 980, es_pachamama: false }],
  [2, { id: 2, nombre: 'Pachamama', precio: 1300, es_pachamama: true }],
])
const cuentas = [
  { id: 10, nombre: 'PACHA SUNSET', es_principal: true },
  { id: 11, nombre: 'MAMA', es_mama: true },
  { id: 12, nombre: 'PARTHIUM' },
]
let n = 0
const pago = (o) => ({ id: ++n, created_at: `2026-12-1${n % 9}T10:00:00Z`, comision: 0, cierre: 'parcial', ...o })

test('pago en dos partes completa el combo', () => {
  const m = resumirMesas([
    pago({ area_id: 1, mesa: 2, combo_id: 1, precio_combo: 980, monto: 500, cliente: 'Mikaela' }),
    pago({ area_id: 1, mesa: 2, monto: 480 }),
  ], combos).get('1|2')
  assert.equal(m.pagado, 980)
  assert.equal(m.completo, true)
  assert.equal(m.falta, 0)
  assert.equal(m.cliente, 'Mikaela')
})

test('pago parcial deja saldo por cobrar', () => {
  const t = totalesNoche([pago({ area_id: 1, mesa: 3, combo_id: 1, precio_combo: 980, monto: 500 })], combos)
  assert.equal(t.porCobrar, 480)
  assert.equal(t.mesasVendidas, 1)
})

test('comisión del relacionador cierra el combo sin deuda', () => {
  const m = resumirMesas([
    pago({ area_id: 2, mesa: 1, combo_id: 1, precio_combo: 980, monto: 880, cierre: 'completo', comision: 100 }),
  ], combos).get('2|1')
  assert.equal(m.completo, true)
  assert.equal(m.falta, 0)
  assert.equal(m.comision, 100)
})

test('decimales exactos (sin errores de coma flotante)', () => {
  const t = totalesNoche([
    pago({ area_id: 3, mesa: 1, monto: 0.1 }),
    pago({ area_id: 3, mesa: 2, monto: 0.2 }),
  ], combos)
  assert.equal(t.total, 0.3)
})

test('reproduce el cuadre real del 06-12-25 (saldo 18.970)', () => {
  // PACHA SUNSET cobró 21.670, con 6 Pachamama de 1.300 (50% a MAMA = 3.900).
  // MAMA cobró 2 Pachamama: 1.400 y 1.000 (50% vuelve a PACHA = 1.200).
  const pagos = [
    ...Array.from({ length: 6 }, (_, i) => pago({ area_id: 4, mesa: i + 1, combo_id: 2, monto: 1300, cuenta_id: 10 })),
    pago({ area_id: 4, mesa: 20, combo_id: 1, monto: 21670 - 7800, cuenta_id: 10 }),
    pago({ area_id: 4, mesa: 7, combo_id: 2, monto: 1400, cuenta_id: 11 }),
    pago({ area_id: 4, mesa: 8, combo_id: 2, monto: 1000, cuenta_id: 11 }),
  ]
  const r = cuadrePorCuenta(pagos, cuentas, combos)
  assert.equal(r.filas.find((f) => f.cuenta.id === 10).total, 21670)
  assert.equal(r.filas.find((f) => f.cuenta.id === 11).total, 2400)
  assert.equal(r.transferenciaAMama, 3900)
  assert.equal(r.transferenciaAPrincipal, 1200)
  assert.equal(r.saldoPrincipal, 18970)
})

test('pagos sin cuenta se separan y no entran al reparto', () => {
  const r = cuadrePorCuenta([pago({ area_id: 1, mesa: 1, combo_id: 2, monto: 1300, cuenta_id: null })], cuentas, combos)
  assert.equal(r.filas.at(-1).cuenta.nombre, 'SIN CUENTA')
  assert.equal(r.transferenciaAMama, 0)
})

const areas = [
  { id: 1, nombre: 'Pacha', mesas: 10, orden: 1 },
  { id: 4, nombre: 'Parrales', mesas: 18, orden: 4 },
]

test('reporte: mapa de mesas con vendido, parcial y libre', () => {
  const r = reporteNoche([
    pago({ area_id: 1, mesa: 1, combo_id: 2, precio_combo: 1300, monto: 1300, cuenta_id: 10, cierre: 'completo' }),
    pago({ area_id: 1, mesa: 2, combo_id: 1, precio_combo: 980, monto: 500, cuenta_id: 10 }),
  ], { areas, cuentas, combosPorId: combos })
  const pacha = r.mapa.find((a) => a.area.id === 1)
  assert.equal(pacha.mesas.length, 10)
  assert.equal(pacha.mesas[0].estado, 'vendido')
  assert.equal(pacha.mesas[1].estado, 'parcial')
  assert.equal(pacha.mesas[1].falta, 480)
  assert.equal(pacha.mesas[2].estado, 'libre')
  assert.equal(pacha.vendidas, 2)
  assert.equal(pacha.completas, 1)
})

test('reporte: detalle por cuenta agrupa los pagos de cada mesa', () => {
  const r = reporteNoche([
    pago({ area_id: 4, mesa: 5, combo_id: 1, precio_combo: 980, monto: 500, cuenta_id: 10 }),
    pago({ area_id: 4, mesa: 5, monto: 480, cuenta_id: 10 }),
    pago({ area_id: 1, mesa: 7, combo_id: 1, precio_combo: 980, monto: 980, cuenta_id: 12 }),
  ], { areas, cuentas, combosPorId: combos })
  assert.equal(r.cuentas[0].cuenta.nombre, 'PACHA SUNSET')
  assert.equal(r.cuentas[0].transacciones, 2)
  assert.deepEqual(r.cuentas[0].items.map((x) => [x.etiqueta, x.monto, x.pagos]), [['Parrales 5', 980, 2]])
  assert.equal(r.cuentas[1].cuenta.nombre, 'PARTHIUM')
  assert.equal(r.total, 1960)
})

test('reporte: Pachamama pagado en dos partes cuenta las dos para el 50%', () => {
  const r = reporteNoche([
    pago({ area_id: 1, mesa: 1, combo_id: 2, precio_combo: 1300, monto: 800, cuenta_id: 10 }),
    pago({ area_id: 1, mesa: 1, monto: 500, cuenta_id: 10 }),
  ], { areas, cuentas, combosPorId: combos })
  assert.deepEqual(r.enviarAMama.items.map((x) => [x.etiqueta, x.cobrado, x.mitad]), [['Pacha 1', 1300, 650]])
  assert.equal(r.saldo.final, 650)
})

test('reporte: reproduce el cuadre real del 06-12-25 y el saldo de cada cuenta', () => {
  const pagos = [
    ...Array.from({ length: 6 }, (_, i) => pago({ area_id: 4, mesa: i + 1, combo_id: 2, monto: 1300, cuenta_id: 10 })),
    pago({ area_id: 4, mesa: 10, combo_id: 1, monto: 21670 - 7800, cuenta_id: 10 }),
    pago({ area_id: 4, mesa: 7, combo_id: 2, monto: 1400, cuenta_id: 11 }),
    pago({ area_id: 4, mesa: 8, combo_id: 2, monto: 1000, cuenta_id: 11 }),
    pago({ area_id: 1, mesa: 3, combo_id: 2, monto: 1300, cuenta_id: 12 }),
  ]
  const r = reporteNoche(pagos, { areas, cuentas, combosPorId: combos })
  assert.equal(r.saldo.ingresos, 21670)
  assert.equal(r.enviarAMama.total, 3900)
  assert.equal(r.enviarAMama.items.length, 6)
  assert.equal(r.vuelveAPrincipal.total, 1200 + 650)
  assert.equal(r.saldo.final, 18970 + 650)
  const final = Object.fromEntries(r.saldos.map((s) => [s.cuenta.nombre, s.final]))
  assert.deepEqual(final, { 'PACHA SUNSET': 19620, PARTHIUM: 650, MAMA: 2400 - 1200 + 3900 })
})

test('mapa: la mesa dice a qué cuenta entró cada pago', () => {
  const areas = [{ id: 1, nombre: 'Pacha', mesas: 2 }]
  const cuentas = [{ id: 1, nombre: 'PACHA SUNSET', es_principal: true }, { id: 2, nombre: 'PARTHIUM' }]
  const combosPorId = new Map([[1, { id: 1, nombre: 'Jager', precio: 700 }]])
  const pagos = [
    { area_id: 1, mesa: 1, combo_id: 1, precio_combo: 700, monto: 500, cuenta_id: 1, cierre: 'parcial', comision: 0 },
    { area_id: 1, mesa: 1, combo_id: 1, precio_combo: 700, monto: 200, cuenta_id: 2, cierre: 'completo', comision: 0 },
  ]
  const r = reporteNoche(pagos, { areas, cuentas, combosPorId })
  assert.deepEqual(r.mapa[0].mesas[0].cuentas, [{ nombre: 'PACHA SUNSET', monto: 500 }, { nombre: 'PARTHIUM', monto: 200 }])
})
