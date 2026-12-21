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

// ---------- Texto real sacado con OCR de capturas (nombres y cuentas cambiados) ----------
test('captura BNB interbancaria: "La suma de Bs.", bancarización y hora del reloj del teléfono', () => {
  const texto = `4:27 N . = ED
Xx Comprobante <-
E 1de1 ferencia interbancaria
Referencia: PACHA BOLIVIAN SUNSETS
Fecha de la transacción: 08/12/2026
Hora de la transacción: 18:32:49
Nombre del originante: PEREZ ROJAS ANA
Se debitó de su caja de ahorro: 150****111
Nombre del destinatario: PACHA BOLIVIAN SUNSETS
Banco destino: BANCO DE CREDITO
Se acreditó a la cuenta: 201******X*307
La suma de Bs.: 800
Bancarización: 1P90000001
O E Q a`
  const r = leerComprobante(texto, { cuentas })
  assert.equal(r.monto, 800)
  assert.equal(r.cuenta.nombre, 'PACHA SUNSET')
  assert.equal(r.fecha, '2026-12-08T18:32:00-04:00')
  assert.equal(r.operacion, '1P90000001')
  assert.equal(r.pagador, 'PEREZ ROJAS ANA')
  assert.equal(r.banco_origen, 'BNB')
  assert.deepEqual(r.faltan, [])
})

test('captura BCP Banca Móvil: cuenta destino completa y n° de transacción', () => {
  const texto = `Comprobante O
Enviado por: Juan Carlos Prueba Uno
Monto: Bs. 100.00

Monto

Bs. 100.00

Fecha y hora

09/12/2026 13:31:28

Motivo

PACHA BOLIVIAN SUNSETS
A la cuenta

20100000000307

A nombre de

PACHA BOLIVIAN SUNSETS
Del banco

BCP

De la cuenta
201-11111111-3-15

A nombre de

Juan Carlos Prueba Uno
Del banco

Banco de Crédito de Bolivia S.A-
Número de transacción
410000000000001`
  const r = leerComprobante(texto, { cuentas })
  assert.equal(r.monto, 100)
  assert.equal(r.cuenta.nombre, 'PACHA SUNSET')
  assert.equal(r.fecha, '2026-12-09T13:31:00-04:00')
  assert.equal(r.operacion, '410000000000001')
  assert.equal(r.pagador, 'Juan Carlos Prueba Uno')
  assert.equal(r.banco_origen, 'BCP')
})

test('captura BNB con valores partidos en dos líneas (texto ya preparado en blanco y negro)', () => {
  const texto = `Comprobante Electrónico
Transferencia interbancaria
Referencia: PACHA BOLIVIAN
-. SUNSETS
Fecha de la transacción: 20/11/2026
Hora de la transacción: 11:22:47
Nombre del originante: LUIS PRUEBA DOS
Se debitó de su caja 150****222
de ahorro:
. ._... PACHA BOLIVIAN
Nombre del destinatario: SUNSETS
Banco destino: BANCO DE CREDITO
Se acreditó a la cuenta: 201X*****x**307
La suma de Bs.: 100
Bancarización: 1P40000002`
  const r = leerComprobante(texto, { cuentas })
  assert.equal(r.monto, 100)
  assert.equal(r.cuenta.nombre, 'PACHA SUNSET')
  assert.equal(r.fecha, '2026-11-20T11:22:00-04:00')
  assert.equal(r.operacion, '1P40000002')
  assert.equal(r.pagador, 'LUIS PRUEBA DOS')
  assert.equal(r.banco_origen, 'BNB')
})

// ---------- Yape (BCP) ----------
const yape = (monto, op) => `6

¡Yapeaste!

${monto}

Pacha Bolivian Sunsets

S 12 dic. 2026 (12:25 a.m.

E PACHA BOLIVIAN SUNSETS

DATOS DE LA TRANSACCIÓN

Cuenta 20150000000307

Destino Banco De Crédito De

Bolivia

Nro. de transacción ${op}

Realizado por Juan Perez
Lopez

Con el respaldo del Y»BCP>`

test('Yape: monto bajo "¡Yapeaste!" aunque el lector vea "8s 500"', () => {
  const r = leerComprobante(yape('8s 500', '1111111111'), { cuentas })
  assert.equal(r.monto, 500)
  assert.equal(r.cuenta.nombre, 'PACHA SUNSET')
  assert.equal(r.fecha, '2026-12-12T00:25:00-04:00')
  assert.equal(r.pagador, 'Juan Perez')
  assert.equal(leerComprobante(yape('Bs 1.300', '1'), { cuentas }).monto, 1300)
})

test('Yape: el n° de transacción no es el número de cuenta (dos Yape distintos no son repetidos)', () => {
  const a = leerComprobante(yape('Bs 500', '1165000001'), { cuentas })
  const b = leerComprobante(yape('Bs 480', '1165000002'), { cuentas })
  assert.equal(a.operacion, '1165000001')
  assert.equal(b.operacion, '1165000002')
})

test('cuenta reconocida por el nombre del titular (MAMA no muestra número)', () => {
  const cs = [...cuentas.slice(0, 2), { ...cuentas[2], titular: ['Ana Maria Prueba'] }]
  const r = leerComprobante('Transferencia exitosa\nMonto Bs 880\nDestinatario ANA MARIA PRUEBA\nNro. de operación 55512345', { cuentas: cs })
  assert.equal(r.cuenta.nombre, 'MAMA')
  assert.equal(r.monto, 880)
})

test('Yape: la cuenta sale del comprobante (PARTHIUM, MAMA por titular), no se asume PACHA SUNSET', () => {
  const cs = [...cuentas.slice(0, 2), { ...cuentas[2], titular: ['Ana Maria Prueba'] }]
  const aParthium = yape('Bs 980', '2222222222').replace(/Pacha Bolivian Sunsets|PACHA BOLIVIAN SUNSETS/g, 'Parthium Bolivia').replace('20150000000307', '20150000000306')
  assert.equal(leerComprobante(aParthium, { cuentas: cs }).cuenta.nombre, 'PARTHIUM')
  const aMama = yape('Bs 880', '3333333333').replace(/Pacha Bolivian Sunsets|PACHA BOLIVIAN SUNSETS/g, 'Ana Maria Prueba').replace('20150000000307', '40150000000999')
  const r = leerComprobante(aMama, { cuentas: cs })
  assert.equal(r.cuenta.nombre, 'MAMA')
  assert.equal(r.monto, 880)
  // Si quien paga es la titular de MAMA pero el destino es …307, es PACHA SUNSET
  const pagaTitular = yape('Bs 500', '4444444444').replace('Juan Perez', 'Ana Maria Prueba')
  assert.equal(leerComprobante(pagaTitular, { cuentas: cs }).cuenta.nombre, 'PACHA SUNSET')
})

test('Pachamama 1000 y Pachamama Cumpleañero 1300; Gin', () => {
  const cs = [
    { id: 1, nombre: 'Cumpleañero', precio: 980 }, { id: 2, nombre: 'Pachamama Cumpleañero', precio: 1300, es_pachamama: true },
    { id: 9, nombre: 'Pachamama', precio: 1000, es_pachamama: true }, { id: 10, nombre: 'Gin', precio: 400 },
  ]
  const c = (t) => leerMensaje(`pacha 1\nAna\n${t}`, { areas, combos: cs }).combo?.id
  assert.equal(c('pachamama'), 9)
  assert.equal(c('Pachamama cumpleañero'), 2)
  assert.equal(c('pachamama cumple'), 2)
  assert.equal(c('cumple'), 1)
  assert.equal(c('Combo gin'), 10)
})

test('Yape: el "Bs" pegado a la cifra no se suma al monto', async () => {
  const { montoYape } = await import('../src/lib/lectura/comprobante.js')
  assert.equal(montoYape('8200'), 200)
  assert.equal(montoYape('5980'), 980)
  assert.equal(montoYape('8s 500'), 500)
  assert.equal(montoYape('Bs 500'), 500)
  assert.equal(montoYape('Bs1300'), 1300)
  assert.equal(montoYape('81300'), 1300)
  assert.equal(montoYape('51.300'), 1300)
  assert.equal(montoYape('1300'), 1300)
  assert.equal(montoYape('880'), 880)
  assert.equal(montoYape('Pacha Bolivian Sunsets'), null)
})

test('Yape: lectura completa con el Bs pegado', () => {
  const t = '¡Yapeaste!\n\n8200\n\nPacha Bolivian Sunsets\n12 dic. 2026 09:48 a. m.\nDATOS DE LA TRANSACCIÓN\nCuenta 20151500000307\nNro. de transacción 1100000001\nRealizado por Cliente Prueba'
  const r = leerComprobante(t, { cuentas: [{ id: 1, nombre: 'PACHA SUNSET', terminacion: '307', es_principal: true, titular: [] }] })
  assert.equal(r.monto, 200)
  assert.equal(r.operacion, '1100000001')
})

// ---------- Letras fantasma del lector (BNB 880 leído como 2880) ----------
import { textoSinFantasmas } from '../src/lib/lectura/fantasmas.js'

const palabra = (simbolos) => ({
  text: simbolos.map(([t]) => t).join(''),
  symbols: simbolos.map(([text, x0, x1]) => ({ text, bbox: { x0, x1 } })),
})

test('BNB: la raya fantasma antes del 880 no se lee como 2880', () => {
  // Posiciones reales que dio el lector en el comprobante del usuario
  const bloques = [{ paragraphs: [{ lines: [
    { words: [palabra([['L', 400, 418], ['a', 422, 442]]), palabra([['s', 459, 475], ['u', 481, 499], ['m', 506, 538], ['a', 543, 562]]),
      palabra([['d', 579, 599], ['e', 605, 624]]), palabra([['B', 644, 664], ['s', 668, 685], ['.', 690, 695], [':', 702, 707]]),
      palabra([['2', 768, 770], ['8', 768, 788], ['8', 792, 812], ['0', 817, 838]])] },
    { words: [palabra([['€', 768, 775], ['6', 768, 788], ['P', 794, 813], ['0', 817, 838], ['9', 842, 862]])] },
  ] }] }]
  const t = textoSinFantasmas(bloques)
  assert.equal(t, 'La suma de Bs.: 880\n6P09')
  assert.equal(leerComprobante(t, { cuentas }).monto, 880)
})

test('letras finas reales (1, punto) no se borran', () => {
  const bloques = [{ paragraphs: [{ lines: [{ words: [palabra([['1', 100, 108], ['.', 112, 116], ['3', 120, 140], ['0', 144, 164], ['0', 168, 188]])] }] }] }]
  assert.equal(textoSinFantasmas(bloques), '1.300')
})

// ---------- Todos los bancos (texto tal como lo da el lector; nombres y cuentas inventados) ----------
const leer = (t) => leerComprobante(t, { cuentas })

test('Yape: "¡Yapest!" y "Bs 1 000" (miles separados) es 1000, no 1', () => {
  const r = leer(`¡Yapest!
Bs 1 000
I
Pacha Bolivian Sunsets
E 18 dic. 2026 O 11:00 p.m.
DATOS DE LA TRANSACCIÓN
Cuenta 20100000000307
Destino Banco De Crédito
De Bolivia
Nro. de transacción 1181800000
Realizado por Ana Pérez`)
  assert.equal(r.monto, 1000)
  assert.equal(r.cuenta.nombre, 'PACHA SUNSET')
  assert.equal(r.operacion, '1181800000')
})

test('Altoke (BancoSol): "ss 30.00" es Bs 30 y la transacción va completa', () => {
  const r = leer(`¡Pago realizado!
ss 30.00
Para
PACHA BOLIVIAN SUNSETS
2010*****00307
Banco de Crédito de Bolivia
De
ANA PEREZ
2758******0-001
Banco Solidario S.A.
Realizado en
21/11/2026 - 00:29
Transacción 20112026/295/398/106/4536
altoke`)
  assert.equal(r.monto, 30)
  assert.equal(r.operacion, '201120262953981064536')
  assert.equal(r.banco_origen, 'BancoSol')
  assert.equal(r.fecha, '2026-11-21T00:29:00-04:00')
})

test('Mercantil: "Código" es el n° de transacción y el banco es Mercantil (no el destino)', () => {
  const r = leer(`Mercantil Santa Cruz
¡rnsferencia exitosa!
15 de Diciembre, 2026
19:07:44
Bs 600.00
CUENTA DESTINO
PACHA BOLIVIAN SUNSETS
Cl / NIT 123456
BANCO DE CREDITO DE BOLIVIA
20100000000307
CUENTA DE ORIGEN
ANA PEREZ
1000000000
Código 1003202612150000000`)
  assert.equal(r.monto, 600)
  assert.equal(r.operacion, '1003202612150000000')
  assert.equal(r.banco_origen, 'Mercantil Santa Cruz')
  assert.equal(r.pagador, 'ANA PEREZ')
})

test('BISA foto de pantalla: "1 5/12/2026" es el 15 y "Bs350.00" es 350', () => {
  const r = leer(`Tu pago e realizó correctamente
. Fechade creación: 1 5/12/2026 22:37:59 í
Númro de transacción: 59727500000
Númro de operación e-BISA: 156400000
Monto a transferir:
— Bs350.00
Para
PACHA BOLIVIAN SUNSETS
CI/NIT: 123456
201000000307
Banco Creito`)
  assert.equal(r.monto, 350)
  assert.equal(r.fecha, '2026-12-15T22:37:00-04:00')
  assert.equal(r.operacion, '59727500000')
  assert.equal(r.cuenta.nombre, 'PACHA SUNSET')
})

test('umbral adaptativo: lee letra oscura sobre fondo con sombra', async () => {
  const { umbralAdaptativo } = await import('../src/lib/lectura/umbral.js')
  // Fondo que va de 230 (claro) a 120 (sombra) y una "letra" 80 más oscura que su fondo
  const w = 60, h = 20
  const g = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = 230 - x * 1.8 - (x % 10 < 2 ? 80 : 0)
  const bn = umbralAdaptativo(g, w, h, { radio: 6 })
  assert.equal(bn[10 * w + 50], 0) // letra en la sombra: tinta
  assert.equal(bn[10 * w + 55], 255) // fondo en la sombra: blanco
  assert.equal(bn[10 * w + 0], 0)
  assert.equal(bn[10 * w + 5], 255)
})

// ---------- BCP con monto enorme ("Bs. 800.00" leído como 8 / 300) ----------
test('letra real con caja mal hecha (el 8 de 800) se queda si hay tinta antes', async () => {
  const { textoSinFantasmas, medidorTinta } = await import('../src/lib/lectura/fantasmas.js')
  // Posiciones reales: el 8 vino con caja 203-204 encima del 0; el dibujo del 8 está en 158-200
  const W = 400, H = 500
  const bn = new Uint8Array(W * H).fill(255)
  for (let y = 433; y <= 487; y++) for (let x = 160; x <= 198; x += 2) bn[y * W + x] = 0
  const bloques = [{ paragraphs: [{ lines: [{ words: [
    { text: 'Bs.', symbols: [{ text: 'B', bbox: { x0: 57, x1: 94, y0: 434, y1: 486 } }, { text: 's', bbox: { x0: 98, x1: 127, y0: 448, y1: 487 } }, { text: '.', bbox: { x0: 134, x1: 141, y0: 480, y1: 486 } }] },
    { text: '800.00', symbols: [['8', 203, 204], ['0', 203, 241], ['0', 248, 285], ['.', 291, 296], ['0', 299, 319], ['0', 322, 341]].map(([text, x0, x1]) => ({ text, bbox: { x0, x1, y0: 433, y1: 487 } })) },
  ] }] }] }]
  assert.equal(textoSinFantasmas(bloques, medidorTinta(bn, W, H)), 'Bs. 800.00')
  // Sin tinta antes (como el 2880 del BNB), sí se quita
  assert.equal(textoSinFantasmas(bloques, medidorTinta(new Uint8Array(W * H).fill(255), W, H)), 'Bs. 00.00')
})

test('líneas con letra muy grande se releen achicadas', async () => {
  const { textoConGrandes } = await import('../src/lib/lectura/grandes.js')
  const linea = (texto, y0, y1) => ({ bbox: { x0: 0, x1: 500, y0, y1 }, words: texto.split(' ').map((t) => ({ text: t })) })
  const bloques = [{ paragraphs: [{ lines: [linea('Monto', 800, 830), linea('Bs. 300.00', 866, 974), linea('Fecha 17/12/2026', 1000, 1030)] }] }]
  const pedidos = []
  const releer = async (caja, factor) => {
    pedidos.push(Math.round(factor * 100) / 100)
    return [{ paragraphs: [{ lines: [linea('Bs. 800.00', 0, 45)] }] }]
  }
  const t = await textoConGrandes(bloques, releer)
  assert.equal(t, 'Monto\nBs. 800.00\nFecha 17/12/2026')
  assert.deepEqual(pedidos, [0.42]) // solo la línea grande, achicada a 45px
  assert.equal(leerComprobante(t, { cuentas }).monto, 800)
})

// ---------- Cuenta destino: nunca la de quien paga ----------
test('BCP: si la cuenta de quien paga termina en 307, no se toma como PACHA SUNSET', () => {
  const t = `Monto
Bs. 500.00
A la cuenta
20100000000306
A nombre de
PARTHIUM PRUEBA
De la cuenta
201-00000000-3-07
A nombre de
Ana Perez
Número de transacción
410200000000000`
  // Antes que nada: el destino es PARTHIUM (…306) aunque el origen termine en 307
  assert.equal(leerComprobante(t, { cuentas }).cuenta.nombre, 'PARTHIUM')
  // Y si el destino no es ninguna cuenta nuestra, queda sin cuenta (se pregunta)
  const otro = t.replace('20100000000306', '30100000000999').replace('PARTHIUM PRUEBA', 'OTRO NEGOCIO')
  assert.equal(leerComprobante(otro, { cuentas }).cuenta, null)
})

test('cuenta de origen en bloque ("Cuenta origen" / "De" + líneas debajo) no cuenta como destino', () => {
  const bisa = `Monto a transferir:
Bs 350.00
Cuenta origen
Caja de ahorro
(Alias)
1000000307 | Multi-BISA Ahorro
Para
OTRO NEGOCIO
30100000000999`
  assert.equal(leerComprobante(bisa, { cuentas }).cuenta, null)
  const altoke = `¡Pago realizado!
Bs 30.00
Para
PACHA BOLIVIAN SUNSETS
2010*****00307
De
ANA PEREZ
2758******0-306
Banco Solidario S.A.`
  assert.equal(leerComprobante(altoke, { cuentas }).cuenta.nombre, 'PACHA SUNSET')
})

test('BNB: "Se debitó de su caja de ahorro" es origen', () => {
  const t = `Se debitó de su caja de ahorro: 650****306
Nombre del destinatario: PACHA BOLIVIAN SUNSETS
Se acreditó a la cuenta: 201********307
La suma de Bs.: 880`
  assert.equal(leerComprobante(t, { cuentas }).cuenta.nombre, 'PACHA SUNSET')
})
