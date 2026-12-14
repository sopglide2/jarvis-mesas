// Cálculos del cuadre. Funciones puras: reciben filas de Supabase y devuelven números.
// Montos con 2 decimales exactos: se trabaja en centavos para evitar errores de coma flotante.

const c = (v) => Math.round(Number(v || 0) * 100)
const bs = (cent) => cent / 100

/** Agrupa los pagos por mesa y calcula pagado, comisión y lo que falta. */
export function resumirMesas(pagos, combosPorId = new Map()) {
  const mesas = new Map()
  for (const p of pagos) {
    const k = `${p.area_id}|${p.mesa}`
    if (!mesas.has(k)) mesas.set(k, { area_id: p.area_id, mesa: p.mesa, pagos: [] })
    mesas.get(k).pagos.push(p)
  }
  for (const m of mesas.values()) {
    m.pagos.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    const conCombo = m.pagos.find((p) => p.combo_id != null)
    m.combo_id = conCombo?.combo_id ?? null
    m.cliente = m.pagos.find((p) => p.cliente)?.cliente ?? ''
    const precio = conCombo?.precio_combo ?? combosPorId.get(m.combo_id)?.precio ?? 0
    const pagado = m.pagos.reduce((s, p) => s + c(p.monto), 0)
    const comision = m.pagos.reduce((s, p) => s + c(p.comision), 0)
    const completo = m.pagos.some((p) => p.cierre === 'completo') || (c(precio) > 0 && pagado >= c(precio))
    m.precio = Number(precio)
    m.pagado = bs(pagado)
    m.comision = bs(comision)
    m.completo = completo
    m.falta = completo ? 0 : bs(Math.max(0, c(precio) - pagado - comision))
  }
  return mesas
}

/** Totales de la noche para las tarjetas de inicio. */
export function totalesNoche(pagos, combosPorId) {
  const mesas = resumirMesas(pagos, combosPorId)
  let falta = 0
  for (const m of mesas.values()) falta += c(m.falta)
  return {
    total: bs(pagos.reduce((s, p) => s + c(p.monto), 0)),
    comprobantes: pagos.length,
    mesasVendidas: mesas.size,
    porCobrar: bs(falta),
    mesas,
  }
}

/**
 * Cuadre por cuenta y reparto del 50% del Pachamama:
 * - pagado a la cuenta principal (PACHA SUNSET) -> 50% se envía a MAMA
 * - pagado a otra cuenta -> 50% vuelve a la principal
 */
export function cuadrePorCuenta(pagos, cuentas, combosPorId = new Map()) {
  const principal = cuentas.find((x) => x.es_principal)
  const porCuenta = new Map(cuentas.map((x) => [x.id, { cuenta: x, total: 0, pagos: [] }]))
  const sinCuenta = { cuenta: { id: null, nombre: 'SIN CUENTA' }, total: 0, pagos: [] }
  let aMama = 0
  let aPrincipal = 0
  const recibidoDe = new Map()

  for (const p of pagos) {
    const fila = porCuenta.get(p.cuenta_id) ?? sinCuenta
    fila.total += c(p.monto)
    fila.pagos.push(p)
    if (!combosPorId.get(p.combo_id)?.es_pachamama || p.cuenta_id == null) continue
    const mitad = Math.round(c(p.monto) / 2)
    if (principal && p.cuenta_id === principal.id) aMama += mitad
    else {
      aPrincipal += mitad
      recibidoDe.set(p.cuenta_id, (recibidoDe.get(p.cuenta_id) ?? 0) + mitad)
    }
  }

  const filas = [...porCuenta.values(), ...(sinCuenta.pagos.length ? [sinCuenta] : [])]
    .map((f) => ({ ...f, total: bs(f.total) }))
  const totalPrincipal = principal ? porCuenta.get(principal.id).total : 0 // en centavos
  return {
    filas,
    transferenciaAMama: bs(aMama),
    transferenciaAPrincipal: bs(aPrincipal),
    recibidoDe: new Map([...recibidoDe].map(([k, v]) => [k, bs(v)])),
    saldoPrincipal: bs(totalPrincipal - aMama + aPrincipal),
  }
}
