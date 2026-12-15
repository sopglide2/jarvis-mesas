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
  const combos = comboDeMesa(pagos, combosPorId)

  for (const p of pagos) {
    const fila = porCuenta.get(p.cuenta_id) ?? sinCuenta
    fila.total += c(p.monto)
    fila.pagos.push(p)
    if (!combos.get(`${p.area_id}|${p.mesa}`)?.es_pachamama || p.cuenta_id == null) continue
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

/** Combo de cada mesa (el que se eligió en cualquiera de sus pagos). */
function comboDeMesa(pagos, combosPorId) {
  const r = new Map()
  for (const m of resumirMesas(pagos, combosPorId).values()) r.set(`${m.area_id}|${m.mesa}`, combosPorId.get(m.combo_id) ?? null)
  return r
}

/**
 * Reporte completo de la noche, con todo el detalle:
 * - mapa: cada área con sus mesas (libre / parcial / vendido)
 * - cuentas: qué mesa entró a qué cuenta y cuánto
 * - pachamama: 50% que PACHA SUNSET envía a MAMA y 50% que vuelve a PACHA SUNSET desde otras cuentas
 * - saldo: cómo queda PACHA SUNSET y cada cuenta después de esas transferencias
 * El 50% se calcula sobre lo cobrado (si se cobró 1.000 por comisión, va 500).
 */
export function reporteNoche(pagos, { areas = [], cuentas = [], combosPorId = new Map() } = {}) {
  const mesas = resumirMesas(pagos, combosPorId)
  const combos = comboDeMesa(pagos, combosPorId)
  const areaPorId = new Map(areas.map((a) => [a.id, a]))
  const etiqueta = (areaId, mesa) => `${areaPorId.get(areaId)?.nombre ?? 'Mesa'} ${mesa}`
  const principal = cuentas.find((x) => x.es_principal) ?? null
  const mama = cuentas.find((x) => x.es_mama) ?? null

  // Cuánto entró a cada cuenta en una mesa
  const nombreCuenta = new Map(cuentas.map((x) => [x.id, x.nombre]))
  const porCuenta = (lista) => {
    const t = new Map()
    for (const p of lista) {
      const n = nombreCuenta.get(p.cuenta_id) ?? 'Sin cuenta'
      t.set(n, (t.get(n) ?? 0) + Math.round(Number(p.monto || 0) * 100))
    }
    return [...t].map(([nombre, c]) => ({ nombre, monto: c / 100 }))
  }

  // Mapa de mesas por área
  const mapa = areas.map((a) => {
    const propias = [...mesas.values()].filter((m) => m.area_id === a.id)
    const tope = Math.max(a.mesas, ...propias.map((m) => m.mesa))
    const lista = Array.from({ length: tope }, (_, i) => {
      const m = mesas.get(`${a.id}|${i + 1}`)
      if (!m) return { numero: i + 1, estado: 'libre' }
      return {
        numero: i + 1,
        estado: m.completo ? 'vendido' : 'parcial',
        cliente: m.cliente,
        combo: combosPorId.get(m.combo_id)?.nombre ?? null,
        pagado: m.pagado,
        falta: m.falta,
        comision: m.comision,
        pagos: m.pagos.length,
        cuentas: porCuenta(m.pagos),
      }
    })
    return { area: a, mesas: lista, vendidas: propias.length, completas: propias.filter((m) => m.completo).length }
  })

  // Ingresos por cuenta, agrupados por mesa
  const grupos = new Map()
  const grupo = (cuenta) => {
    const k = cuenta?.id ?? 'sin'
    if (!grupos.has(k)) grupos.set(k, { cuenta: cuenta ?? { id: null, nombre: 'SIN CUENTA' }, total: 0, transacciones: 0, items: new Map() })
    return grupos.get(k)
  }
  if (principal) grupo(principal)
  const cuentaPorId = new Map(cuentas.map((x) => [x.id, x]))

  const aMama = new Map()
  const aPrincipal = new Map()
  for (const p of pagos) {
    const g = grupo(cuentaPorId.get(p.cuenta_id))
    const km = `${p.area_id}|${p.mesa}`
    const combo = combos.get(km)
    g.total += c(p.monto)
    g.transacciones += 1
    if (!g.items.has(km)) g.items.set(km, { clave: km, area_id: p.area_id, mesa: p.mesa, etiqueta: etiqueta(p.area_id, p.mesa), combo: combo?.nombre ?? null, pachamama: !!combo?.es_pachamama, monto: 0, pagos: 0 })
    const it = g.items.get(km)
    it.monto += c(p.monto)
    it.pagos += 1

    if (!combo?.es_pachamama || p.cuenta_id == null || !principal) continue
    const destino = p.cuenta_id === principal.id ? aMama : aPrincipal
    const kk = `${p.cuenta_id}|${km}`
    if (!destino.has(kk)) destino.set(kk, { etiqueta: it.etiqueta, cuenta: g.cuenta, cobrado: 0 })
    destino.get(kk).cobrado += c(p.monto)
  }

  const orden = (g) => (g.cuenta.es_principal ? 0 : g.cuenta.id == null ? 3 : g.cuenta.es_mama ? 2 : 1)
  const porArea = (a, b) => (areaPorId.get(a.area_id)?.orden ?? 99) - (areaPorId.get(b.area_id)?.orden ?? 99) || a.mesa - b.mesa
  const cuentasRep = [...grupos.values()]
    .sort((a, b) => orden(a) - orden(b))
    .map((g) => ({
      cuenta: g.cuenta,
      total: bs(g.total),
      transacciones: g.transacciones,
      items: [...g.items.values()].sort(porArea).map((it) => ({ ...it, monto: bs(it.monto) })),
    }))

  const lista = (m) => {
    const items = [...m.values()].map((x) => ({ ...x, mitad: bs(Math.round(x.cobrado / 2)), cobrado: bs(x.cobrado) }))
    return { items, total: bs(items.reduce((s, x) => s + c(x.mitad), 0)) }
  }
  const enviarAMama = lista(aMama)
  const vuelveAPrincipal = lista(aPrincipal)

  // Cómo queda cada cuenta después del reparto del 50%
  const saldos = cuentasRep.filter((g) => g.cuenta.id != null).map((g) => {
    let final = c(g.total)
    if (g.cuenta.es_principal) final += -c(enviarAMama.total) + c(vuelveAPrincipal.total)
    else final -= vuelveAPrincipal.items.filter((x) => x.cuenta.id === g.cuenta.id).reduce((s, x) => s + c(x.mitad), 0)
    if (g.cuenta.es_mama) final += c(enviarAMama.total)
    return { cuenta: g.cuenta, entro: g.total, final: bs(final) }
  })
  if (mama && enviarAMama.items.length && !saldos.some((s) => s.cuenta.id === mama.id))
    saldos.push({ cuenta: mama, entro: 0, final: enviarAMama.total })

  const ingresosPrincipal = cuentasRep.find((g) => g.cuenta.es_principal)?.total ?? 0
  return {
    mapa,
    cuentas: cuentasRep,
    total: bs(pagos.reduce((s, p) => s + c(p.monto), 0)),
    enviarAMama,
    vuelveAPrincipal,
    saldo: {
      cuenta: principal,
      ingresos: ingresosPrincipal,
      enviarAMama: enviarAMama.total,
      recibe: vuelveAPrincipal.total,
      final: bs(c(ingresosPrincipal) - c(enviarAMama.total) + c(vuelveAPrincipal.total)),
    },
    saldos,
  }
}
