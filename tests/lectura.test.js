import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerMensaje } from '../src/lib/lectura/mensaje.js'
import { leerComprobante } from '../src/lib/lectura/comprobante.js'
import { leerMonto } from '../src/lib/lectura/texto.js'

const areas = [
  { id: 1, nombre: 'Pacha', mesas: 10 }, { id: 2, nombre: 'Lounge', mesas: 11 },
  { id: 3, nombre: 'Cholet', mesas: 12 }, { id: 4, nombre: 'Parrales', mesas: 18 },
  { id: 5, nombre: 'VIP', mesas: 6 },
]
const combos = [
  { id: 1, nombre: 'Cumpleañero', precio: 980 }, { id: 2, nombre: 'Pachamama', precio: 1300, es_pachamama: true },
  { id: 3, nombre: 'Cumpleañero Jager', precio: 1680 }, { id: 4, nombre: 'Jager', precio: 700 },
]
const cuentas = [
  { id: 10, nombre: 'PACHA SUNSET', terminacion: '307', es_principal: true },
  { id: 11, nombre: 'PARTHIUM', terminacion: '306' },
  { id: 12, nombre: 'MAMA', terminacion: null, es_mama: true },
]
const cfg = { areas, combos }

// ---------- Mensaje de WhatsApp ----------
test('mensaje normal de 3 líneas', () => {
  const r = leerMensaje('pacha 2\nMikaela Rojas\ncumpleañero', cfg)
  assert.equal(r.area.nombre, 'Pacha')
  assert.equal(r.mesa, 2)
  assert.equal(r.cliente, 'Mikaela Rojas')
  assert.equal(r.combo.nombre, 'Cumpleañero')
  assert.deepEqual(r.faltan, [])
})

test('cholet sin número: falta la mesa y Jarvis la pide', () => {
  const r = leerMensaje('Cholet\nJuan Pérez\nPachamama', cfg)
  assert.equal(r.area.nombre, 'Cholet')
  assert.equal(r.mesa, null)
  assert.deepEqual(r.faltan, ['mesa'])
  assert.equal(r.combo.nombre, 'Pachamama')
})

test('"pacha" del área no se confunde con el combo Pachamama', () => {
  const r = leerMensaje('Pachamama\nLucía\nlounge 7', cfg)
  assert.equal(r.area.nombre, 'Lounge')
  assert.equal(r.mesa, 7)
  assert.equal(r.combo.nombre, 'Pachamama')
  assert.equal(r.cliente, 'Lucía')
})

test('variantes: "mesa 5", "#12", pegado y en mayúsculas', () => {
  assert.equal(leerMensaje('CHOLET MESA 5\nAna\nJager', cfg).mesa, 5)
  assert.equal(leerMensaje('parrales #12\nAna\nJager', cfg).mesa, 12)
  assert.equal(leerMensaje('vip3\nAna\nJager', cfg).mesa, 3)
})

test('combo más largo gana: cumpleañero jager', () => {
  assert.equal(leerMensaje('pacha 1\nAna\nCumpleañero Jager', cfg).combo.nombre, 'Cumpleañero Jager')
  assert.equal(leerMensaje('pacha 1\nAna\ncumple', cfg).combo.nombre, 'Cumpleañero')
})

test('quita el encabezado de WhatsApp al copiar', () => {
  const r = leerMensaje('[13/12/26, 22:15] Relacionador: lounge 4\n[13/12/26, 22:15] Relacionador: Carla Vaca\n[13/12/26, 22:16] Relacionador: pachamama', cfg)
  assert.equal(r.area.nombre, 'Lounge')
  assert.equal(r.mesa, 4)
  assert.equal(r.cliente, 'Carla Vaca')
})

test('mesa fuera de rango da aviso', () => {
  const r = leerMensaje('vip 9\nAna\nJager', cfg)
  assert.equal(r.avisos.length, 1)
})

test('mensaje vacío: falta todo', () => {
  assert.deepEqual(leerMensaje('', cfg).faltan, ['area', 'mesa', 'cliente', 'combo'])
})

// ---------- Montos ----------
test('montos escritos de varias formas', () => {
  assert.equal(leerMonto('1.300,00'), 1300)
  assert.equal(leerMonto('1,300.00'), 1300)
  assert.equal(leerMonto('980'), 980)
  assert.equal(leerMonto('Bs. 980.50'), 980.5)
  assert.equal(leerMonto('1.300'), 1300)
  assert.equal(leerMonto('abc'), null)
})

// ---------- Comprobantes (texto de PDF o de foto) ----------
test('comprobante tipo BCP con cuenta oculta', () => {
  const texto = `BCP
Constancia de transferencia
Fecha: 13/12/2026 22:41
Nombre del originante: MARIA FERNANDA LOPEZ
Cuenta destino: 201-****-307
Monto: Bs. 980,00
Nro. de operación: 0045 1234 5678`
  const r = leerComprobante(texto, { cuentas })
  assert.equal(r.monto, 980)
  assert.equal(r.cuenta.nombre, 'PACHA SUNSET')
  assert.equal(r.fecha, '2026-12-13T22:41:00-04:00')
  assert.equal(r.operacion, '004512345678')
  assert.equal(r.pagador, 'MARIA FERNANDA LOPEZ')
  assert.equal(r.banco_origen, 'BCP')
  assert.deepEqual(r.faltan, [])
})

test('comprobante con etiqueta y valor en líneas separadas y nombre de la cuenta', () => {
  const texto = `Banco Nacional de Bolivia
Transferencia exitosa
Importe
BOB 1,300.00
Destinatario
PACHA SUNSET SRL
Número de transacción
TRX-99812233
14 dic. 2026 01:05 a. m.
Ordenante
Carlos Méndez`
  const r = leerComprobante(texto, { cuentas })
  assert.equal(r.monto, 1300)
  assert.equal(r.cuenta.nombre, 'PACHA SUNSET')
  assert.equal(r.operacion, 'TRX-99812233')
  assert.equal(r.fecha, '2026-12-14T01:05:00-04:00')
  assert.equal(r.pagador, 'Carlos Méndez')
  assert.equal(r.banco_origen, 'BNB')
})

test('cuenta PARTHIUM por los últimos dígitos y monto sin etiqueta', () => {
  const r = leerComprobante('Banco Unión\nTransferiste Bs 500\na la cuenta ******306\n12/12/26 23:10\nComprobante 7788990', { cuentas })
  assert.equal(r.monto, 500)
  assert.equal(r.cuenta.nombre, 'PARTHIUM')
  assert.equal(r.operacion, '7788990')
  assert.equal(r.banco_origen, 'Banco Unión')
})

test('texto ilegible: avisa todo lo que falta', () => {
  const r = leerComprobante('@@ ## foto borrosa', { cuentas })
  assert.deepEqual(r.faltan, ['monto', 'cuenta', 'fecha', 'operacion'])
})
