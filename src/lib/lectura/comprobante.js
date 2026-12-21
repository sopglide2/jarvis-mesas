// Lee el texto de un comprobante bancario (sacado de un PDF o de una foto)
// y devuelve los datos para confirmar. Solo reglas de texto: sin IA, gratis.
import { leerMonto, normalizar } from './texto.js'

const BANCOS = [
  ['BCP', /\bbcp\b|banco de credito/],
  ['BNB', /\bbnb\b|banco nacional de bolivia/],
  ['Banco Unión', /banco union|\bunion\b/],
  ['Mercantil Santa Cruz', /mercantil/],
  ['Banco Ganadero', /ganadero/],
  ['BancoSol', /bancosol|banco sol\b|banco solidario|\baltoke\b/],
  ['Banco Económico', /economico/],
  ['Banco Fassil', /fassil/],
  ['Banco FIE', /\bfie\b/],
  ['Banco Bisa', /\bbisa\b/],
  ['Tigo Money', /tigo ?money/],
  ['Banco Prodem', /prodem/],
]

// Etiquetas que suelen ir antes de cada dato (en texto normalizado)
const ET_MONTO = /(?:la suma de(?: bs\.?)?|monto|importe|total|valor)(?: (?:transferido|debitado|enviado|pagado|de la transaccion|bs|bob))*/
const ET_OPERACION = /(?:n(?:ro|umero|o|°|º)?\.? ?(?:de )?(?:transaccion|operacion|comprobante|tramite|referencia|bancarizacion)|codigo de (?:transaccion|operacion)|id de transaccion|transaccion|bancarizacion|referencia|comprobante|codigo)/
const ET_PAGADOR = /(?:nombre del originante|cuenta de origen|originante|ordenante|remitente|titular de origen|titular origen|enviado por|realizado por|pagador|^de(?= ?:))/
// Etiqueta de n° de transacción con número delante ("Nro. de transacción"), más segura que "transacción" sola
const ET_OPERACION_N = /(?:n(?:ro|umero|o|°|º)?\.? ?(?:de )?(?:transaccion|operacion|comprobante|tramite|bancarizacion)|codigo de (?:transaccion|operacion)|id de transaccion)/
const ET_DESTINO = /(?:cuenta destino|cuenta de destino|cuenta abono|cuenta beneficiario|a la cuenta|destinatario|beneficiario|para|cuenta)/

/** Normaliza cada línea sin juntar las líneas. */
const normalizarLineas = (s) => String(s ?? '').split('\n').map(normalizar).join('\n')

const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 }

const lineasDe = (texto) =>
  String(texto ?? '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

/** Valor que sigue a una etiqueta: en la misma línea ("Monto: 980") o en la siguiente. */
function valorTras(lineas, etiqueta, valido) {
  for (let i = 0; i < lineas.length; i++) {
    const n = normalizar(lineas[i])
    const m = n.match(new RegExp(`^(?:.*?\\b)?${etiqueta.source}\\b\\s*[:\\-.]?\\s*(.*)$`))
    if (!m) continue
    // Recorta el valor original con el mismo largo que el normalizado
    const resto = lineas[i].slice(lineas[i].length - m[1].length).trim()
    if (resto && valido(resto)) return resto
    if (i + 1 < lineas.length && valido(lineas[i + 1])) return lineas[i + 1]
  }
  return null
}

function leerMontoDe(lineas, texto) {
  const conMoneda = (s) => /\d/.test(s) && leerMonto(s.match(/[\d][\d.,\s]*/)?.[0]) != null
  const v = valorTras(lineas, ET_MONTO, conMoneda)
  if (v) return leerMonto(v.match(/\d[\d.,]*(?:\s\d{3})*/)[0])
  // Yape: "¡Yapeaste!" y debajo "Bs 500" (el lector a veces ve "8s 500")
  const iYape = lineas.findIndex((l) => /yap\w{0,3}st/i.test(l))
  if (iYape >= 0) {
    for (const x of lineas.slice(iYape + 1, iYape + 3)) {
      const v = montoYape(x)
      if (v != null) return v
    }
  }
  // Si no hay etiqueta: la cifra que va junto a "Bs" o "BOB"
  // (el lector a veces ve "Bs" como "ss", "8s" o "5s": Altoke "ss 30.00")
  const m =
    texto.match(/(?:bs\.?|bob)[\s:]*(\d[\d.,]*(?: \d{3}\b)*)/i) ||
    texto.match(/(?:^|\n)\W*(?:ss|8s|5s|b5)\.?\s*(\d[\d.,]*(?: \d{3}\b)*)\s*(?:\n|$)/i) ||
    texto.match(/([\d][\d.,]*)\s*(?:bs\.?|bob)\b/i)
  return m ? leerMonto(m[1]) : null
}

// Línea del monto de Yape. El "Bs" va pegado a la cifra y el lector lo ve
// como "8s", "8", "5"…: "8200" es Bs 200 y "5980" es Bs 980.
export function montoYape(linea) {
  // "1 000": el lector separa los miles con espacio
  const t = linea.replace(/[^\dA-Za-z$.,\s]/g, '').trim().replace(/(\d) (?=\d{3}\b)/g, '$1')
  let m = t.match(/^(?:bs|8s|b5|bS|85|[b8536s$])\.?\s+(\d[\d.,]*)$/i) || t.match(/^(?:bs|8s|b5)\.?(\d[\d.,]*)$/i)
  if (m) return leerMonto(m[1])
  m = t.match(/^[b$]?(\d[\d.,]*)$/i)
  if (!m) return null
  let d = m[1]
  const entero = d.replace(/[.,]\d{2}$/, '').replace(/[.,]/g, '')
  if (entero.length >= 4 && /^[35689]/.test(d) && !/^[35689][.,]/.test(d) && d[1] !== '0') d = d.slice(1)
  return leerMonto(d)
}

function leerOperacion(lineas) {
  const esFecha = /\d{1,2}[/.]\d{1,2}[/.]\d{2,4}|\d{1,2}:\d{2}/
  // Nunca tomar el número de cuenta (Yape pone "Cuenta 2015…" debajo de "Datos de la transacción")
  const valido = (s) => !esFecha.test(s) && !/cuenta|destino/i.test(s) && /\d{4,}/.test(s.replace(/[\s-]/g, ''))
  const v = valorTras(lineas, ET_OPERACION_N, valido) ?? valorTras(lineas, ET_OPERACION, valido)
  if (!v) return null
  const m = v.match(/[A-Za-z0-9][A-Za-z0-9\-\s/]{3,}[A-Za-z0-9]/)
  return m ? m[0].replace(/[\s/]+/g, '') : null
}

function leerFecha(texto) {
  const t = normalizarLineas(texto).replace(/(?<![\d/.-])(\d) (\d[/.-]\d{1,2}[/.-]\d{2,4}\b)/g, '$1$2')
  let d, mes, a
  let m = t.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/)
  if (m) [, d, mes, a] = m
  else if ((m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) [, a, mes, d] = m
  else if ((m = t.match(/\b(\d{1,2})(?: de)? (ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?(?: de)?,? (\d{4})\b/))) {
    ;[, d, mes, a] = m
    mes = MESES[mes]
  } else return null
  a = Number(a) < 100 ? 2000 + Number(a) : Number(a)
  // Hora: la de la línea de la fecha o de "hora"; si no, una con segundos.
  // (Así no se toma la hora del reloj del teléfono en una captura de pantalla.)
  const reHora = /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(a\.? ?m|p\.? ?m)?/
  const lineas = t.split('\n')
  const h =
    lineas.filter((l) => l.includes(m[0]) || /\bhora\b/.test(l)).map((l) => l.match(reHora)).find(Boolean) ??
    t.match(/\b(\d{1,2}):(\d{2}):\d{2}\s*(a\.? ?m|p\.? ?m)?/) ??
    t.match(reHora)
  let hora = h ? Number(h[1]) : 0
  if (h?.[3]?.startsWith('p') && hora < 12) hora += 12
  if (h?.[3]?.startsWith('a') && hora === 12) hora = 0
  const pad = (n) => String(n).padStart(2, '0')
  if (Number(mes) < 1 || Number(mes) > 12 || Number(d) < 1 || Number(d) > 31) return null
  // Hora de Bolivia (UTC-4)
  return `${a}-${pad(mes)}-${pad(d)}T${pad(hora)}:${pad(h ? h[2] : 0)}:00-04:00`
}

// Datos de quien paga: nunca se toman como cuenta destino.
const ET_ORIGEN = /\b(?:origen|originante|ordenante|remitente|se debito|debitado de|de la cuenta|desde la cuenta|realizado por|enviado por|pagador)\b/
const ET_DESTINO_TITULO = /\b(?:para|destino|destinatario|beneficiario|a la cuenta|a nombre de|se acredito|cuenta abono)\b/

/**
 * Qué líneas son del que paga. La línea con la etiqueta y, si la etiqueta va
 * sola ("Cuenta origen", "De"), las que siguen hasta 4 o hasta el destino.
 */
export function lineasDeOrigen(lineas) {
  const n = lineas.map(normalizar)
  const origen = new Set()
  n.forEach((l, i) => {
    const sola = l.replace(/[:\s]+$/, '') === 'de'
    if (!sola && !ET_ORIGEN.test(l) && !/^de [a-z]{3,}/.test(l)) return
    if (/^de [a-z]{3,}/.test(l) && /^de bolivia\b/.test(l)) return
    origen.add(i)
    // Etiqueta sola (sin cifras ni nombre largo detrás): las siguientes también
    const resto = l.replace(ET_ORIGEN, '').replace(/^de\b/, '').replace(/[^a-z0-9]/g, '')
    if (sola || resto.length <= 8) {
      for (let k = i + 1; k <= i + 4 && k < n.length; k++) {
        if (ET_DESTINO_TITULO.test(n[k])) break
        origen.add(k)
      }
    }
  })
  return origen
}

/**
 * Cuenta destino: por los últimos dígitos (…307) o por el nombre/titular.
 * Solo mira las líneas del destino: si la cuenta de quien paga termina igual,
 * no se confunde.
 */
function leerCuenta(lineas, texto, cuentas) {
  const origen = lineasDeOrigen(lineas)
  const lineasDestino = lineas.filter((_, i) => !origen.has(i))
  const textoDestino = lineasDestino.join('\n')
  const t = normalizar(textoDestino)
  // Números de cuenta, completos u ocultos: 201-5091234-3-07, 201****307, ****307
  const destino = valorTras(lineasDestino, ET_DESTINO, (s) => /\d{3,}/.test(s)) ?? ''
  for (const f of [destino, textoDestino]) {
    const numeros = f.match(/[\d*xX•][\d*xX•\-\s]{2,}\d/g) ?? []
    for (const num of numeros) {
      const digitos = num.replace(/[^\d]/g, '')
      for (const c of cuentas) {
        if (c.terminacion && digitos.length >= 3 && digitos.endsWith(c.terminacion)) {
          return { cuenta: c, leida: num.trim() }
        }
      }
    }
  }
  // Sin número: por el nombre de la cuenta o de su titular (MAMA no muestra número)
  for (const c of cuentas) {
    if (c.nombre && t.includes(normalizar(c.nombre))) return { cuenta: c, leida: c.nombre }
  }
  for (const c of cuentas) {
    const nombre = (c.titular ?? []).find((n) => n && t.includes(normalizar(n)))
    if (nombre) return { cuenta: c, leida: nombre }
  }
  return { cuenta: null, leida: null }
}

function leerPagador(lineas) {
  const v = valorTras(lineas, ET_PAGADOR, (s) => /\p{L}{3,}/u.test(s) && !/\d{4,}/.test(s))
  return v ? v.replace(/\s+/g, ' ').trim() : null
}

// Formatos reconocibles aunque el logo del banco no se lea
const FORMATOS = [['BNB', /se debito de su caja de ahorro|la suma de bs/]]

/** Banco desde el que se pagó: ignora las líneas del banco destino. */
function leerBanco(texto) {
  // Fuera las líneas del destino y las 3 que siguen a "Para" / "Cuenta destino"
  const lineas = normalizarLineas(texto).split('\n')
  const fuera = new Set()
  lineas.forEach((l, i) => {
    if (/^(?:para|cuenta destino|cuenta de destino)$/.test(l.trim())) for (let k = i; k <= i + 3; k++) fuera.add(k)
  })
  const t = lineas.filter((l, i) => !fuera.has(i) && !/destino|destinatario|beneficiario/.test(l)).join('\n')
  // El que aparece primero (el logo del banco de origen va arriba)
  const hallados = BANCOS.map(([nombre, re]) => [nombre, t.search(re)]).filter(([, i]) => i >= 0)
  hallados.sort((a, b) => a[1] - b[1])
  return hallados[0]?.[0] ?? FORMATOS.find(([, re]) => re.test(t))?.[0] ?? null
}

/**
 * @param {string} texto  texto del comprobante
 * @param {{cuentas: Array}} opciones  cuentas de la base (nombre, terminacion)
 * @returns {{ monto, cuenta, cuenta_leida, fecha, operacion, pagador, banco_origen, faltan: string[] }}
 */
export function leerComprobante(texto, { cuentas = [] } = {}) {
  const lineas = lineasDe(texto)
  const plano = lineas.join('\n')
  const { cuenta, leida } = leerCuenta(lineas, plano, cuentas)
  const r = {
    monto: leerMontoDe(lineas, plano),
    cuenta,
    cuenta_leida: leida,
    fecha: leerFecha(plano),
    operacion: leerOperacion(lineas),
    pagador: leerPagador(lineas),
    banco_origen: leerBanco(plano),
  }
  r.faltan = ['monto', 'cuenta', 'fecha', 'operacion'].filter((k) => r[k] == null)
  return r
}
