import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, SpotlightCard } from '@/components/ui'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'
import { cn } from '@/lib/cn'
import { leerMensaje } from '@/lib/lectura/mensaje'
import { leerComprobante } from '@/lib/lectura/comprobante'
import { extraerTexto } from '@/lib/lectura/extraer'
import { buscarRepetido, guardarPagos, pagosDeMesa } from '@/lib/pagos'
import { armarFilas, evaluarPago, repetidosEntreSi, sumarMontos } from '@/lib/registro'
import { nocheLegible } from '@/lib/noche'

const bs = (n) => `Bs. ${Number(n).toLocaleString('es-BO', { maximumFractionDigits: 2 })}`

// Fecha guardada (ISO con -04:00) <-> campo de fecha del teléfono
const aInput = (iso) => (iso ? iso.slice(0, 16) : '')
const deInput = (v) => (v ? `${v}:00-04:00` : null)
const fechaLegible = (iso) => {
  if (!iso) return ''
  const [f, h] = iso.slice(0, 16).split('T')
  const [y, m, d] = f.split('-')
  return `${d}/${m}/${y} ${h}`
}

// Datos de la mesa (uno solo) y de cada comprobante (uno por archivo)
const CAMPOS_MESA = [
  { k: 'area', label: 'Área', req: true },
  { k: 'mesa', label: 'Mesa', req: true },
  { k: 'cliente', label: 'Cliente' },
  { k: 'combo', label: 'Combo' },
]
const CAMPOS_RECIBO = [
  { k: 'monto', label: 'Monto', req: true },
  { k: 'cuenta', label: 'Cuenta donde entró', req: true },
  { k: 'fecha', label: 'Fecha del comprobante' },
  { k: 'operacion', label: 'N° de transacción' },
  { k: 'pagador', label: 'Quién pagó' },
  { k: 'banco_origen', label: 'Banco' },
]

const vacio = (v) => v == null || v === ''
const reciboVacio = () => ({ archivo: null, url: null, texto: '', monto: '', cuenta: null, cuenta_leida: null, fecha: null, operacion: '', pagador: '', banco_origen: '' })

export default function NuevoComprobante({ noche, areas, combos, cuentas, combosPorId, alCerrar }) {
  const raiz = useRef(null)
  const [paso, setPaso] = useState('entrada') // entrada | leyendo | confirmar | guardando | listo
  const [mensaje, setMensaje] = useState('')
  const [archivos, setArchivos] = useState([])
  const [avance, setAvance] = useState({ texto: '', p: null })
  const [mesa, setMesa] = useState({})
  const [recibos, setRecibos] = useState([])
  const [ok, setOk] = useState(new Set())
  const [editando, setEditando] = useState(null)
  const [previos, setPrevios] = useState([])
  const [enBase, setEnBase] = useState({}) // índice -> pago ya registrado con ese n° de transacción
  const [tipoMenor, setTipoMenor] = useState(null)
  const [leyendoMas, setLeyendoMas] = useState(false)
  const [error, setError] = useState(null)

  // Vistas previas de las imágenes elegidas (se liberan al cambiar)
  const vistas = useMemo(() => archivos.map((a) => (a.type.startsWith('image/') ? URL.createObjectURL(a) : null)), [archivos])
  useEffect(() => () => vistas.forEach((u) => u && URL.revokeObjectURL(u)), [vistas])

  useGSAP(() => {
    if (prefersReducedMotion()) return
    gsap.from('[data-paso] > *', { y: 16, opacity: 0, duration: 0.6, ease: 'expo.out', stagger: 0.04 })
  }, { scope: raiz, dependencies: [paso] })

  useEffect(() => {
    const f = (e) => e.key === 'Escape' && paso !== 'guardando' && alCerrar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [paso, alCerrar])

  // Pagos que ya tiene la mesa (para saber cuánto falta)
  const areaId = mesa.area?.id
  const nMesa = Number(mesa.mesa) || null
  useEffect(() => {
    if (paso !== 'confirmar' || !areaId || !nMesa) { setPrevios([]); return }
    let cancelado = false
    pagosDeMesa(noche, areaId, nMesa).then((p) => !cancelado && setPrevios(p)).catch(() => !cancelado && setPrevios([]))
    return () => { cancelado = true }
  }, [paso, noche, areaId, nMesa])

  // ¿Algún comprobante ya está registrado?
  const operaciones = recibos.map((r) => r.operacion ?? '').join('|')
  useEffect(() => {
    if (paso !== 'confirmar') return
    let cancelado = false
    const t = setTimeout(async () => {
      const res = {}
      await Promise.all(recibos.map(async (r, i) => {
        if (!r.operacion) return
        try { const p = await buscarRepetido(r.operacion); if (p) res[i] = p } catch { /* sin conexión: se avisa al guardar */ }
      }))
      if (!cancelado) setEnBase(res)
    }, 300)
    return () => { cancelado = true; clearTimeout(t) }
  }, [paso, operaciones]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = sumarMontos(recibos)
  const evaluacion = useMemo(
    () => evaluarPago({ monto: total, combo: mesa.combo, pagosPrevios: previos, combosPorId, cliente: mesa.cliente }),
    [total, mesa.combo, mesa.cliente, previos, combosPorId],
  )
  useEffect(() => { if (evaluacion.caso !== 'menor') setTipoMenor(null) }, [evaluacion.caso])
  const repetidosAqui = repetidosEntreSi(recibos)

  // ---------- Leer ----------
  async function leerArchivos(lista, desde = 0) {
    const nuevos = []
    for (let i = 0; i < lista.length; i++) {
      const archivo = lista[i]
      const etiqueta = lista.length + desde > 1 ? ` (${desde + i + 1} de ${desde + lista.length})` : ''
      const { texto } = await extraerTexto(archivo, (t, p = null) => setAvance({ texto: `${t.replace('…', '')}${etiqueta}…`, p }))
      const c = leerComprobante(texto, { cuentas })
      nuevos.push({
        archivo, url: URL.createObjectURL(archivo), texto,
        monto: c.monto ?? '', cuenta: c.cuenta, cuenta_leida: c.cuenta_leida, fecha: c.fecha,
        operacion: c.operacion ?? '', pagador: c.pagador ?? '', banco_origen: c.banco_origen ?? '',
      })
    }
    return nuevos
  }

  async function leer({ aMano = false } = {}) {
    setError(null)
    const m = leerMensaje(mensaje, { areas, combos })
    setMesa({ area: m.area, mesa: m.mesa ?? '', cliente: m.cliente, combo: m.combo })
    setOk(new Set())
    setEditando(null)
    if (aMano || !archivos.length) {
      setRecibos([reciboVacio()])
      setPaso('confirmar')
      return
    }
    setPaso('leyendo')
    try {
      setRecibos(await leerArchivos(archivos))
      setPaso('confirmar')
    } catch (e) {
      setError(`No pude leer un comprobante (${e.message}). Prueba con otra foto o escribe los datos a mano.`)
      setPaso('entrada')
    }
  }

  async function agregarMas(lista) {
    if (!lista.length) return
    setLeyendoMas(true)
    setError(null)
    try {
      const conDatos = recibos.filter((x) => x.archivo || !vacio(x.monto))
      const nuevos = await leerArchivos(lista, conDatos.length)
      setRecibos([...conDatos, ...nuevos])
    } catch (e) {
      setError(`No pude leer ese comprobante (${e.message}).`)
    }
    setLeyendoMas(false)
    setAvance({ texto: '', p: null })
  }

  // ---------- Editar y confirmar ----------
  const sacarOk = (clave) => setOk((s) => { const n = new Set(s); n.delete(clave); return n })
  const cambiarMesa = (k, v) => { setMesa((d) => ({ ...d, [k]: v })); sacarOk(`m.${k}`) }
  const cambiarRecibo = (i, k, v) => { setRecibos((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r))); sacarOk(`${i}.${k}`) }
  const confirmar = (clave) => { setOk((s) => new Set(s).add(clave)); setEditando(null) }

  function quitarRecibo(i) {
    setRecibos((rs) => rs.filter((_, j) => j !== i))
    setEditando(null)
    // Las confirmaciones de los comprobantes siguientes se corren un lugar
    setOk((s) => new Set([...s].flatMap((k) => {
      const [a, campo] = k.split('.')
      if (a === 'm') return [k]
      const n = Number(a)
      return n < i ? [k] : n > i ? [`${n - 1}.${campo}`] : []
    })))
  }

  const todas = [
    ...CAMPOS_MESA.map((c) => ({ ...c, clave: `m.${c.k}`, valor: mesa[c.k] })),
    ...recibos.flatMap((r, i) => CAMPOS_RECIBO.map((c) => ({ ...c, clave: `${i}.${c.k}`, valor: r[c.k] }))),
  ]
  const pendientes = todas.filter((c) => !ok.has(c.clave) || (c.req && vacio(c.valor)))
  const confirmarTodo = () => setOk(new Set(todas.filter((c) => !(c.req && vacio(c.valor))).map((c) => c.clave)))
  const hayRepetido = Object.keys(enBase).length > 0 || repetidosAqui.size > 0
  const necesitaTipo = evaluacion.caso === 'menor' && !tipoMenor
  const puedeGuardar = recibos.length > 0 && !pendientes.length && !hayRepetido && !necesitaTipo

  async function guardar() {
    setError(null)
    setPaso('guardando')
    try {
      const filas = armarFilas({ noche, mesa, recibos, evaluacion, tipoMenor, mensaje })
      await guardarPagos(filas, recibos.map((r) => r.archivo))
      setPaso('listo')
    } catch (e) {
      setError(e.message)
      setPaso('confirmar')
    }
  }

  function otro() {
    recibos.forEach((r) => r.url && URL.revokeObjectURL(r.url))
    setMensaje(''); setArchivos([]); setMesa({}); setRecibos([]); setOk(new Set()); setPrevios([]); setEnBase({})
    setTipoMenor(null); setError(null); setPaso('entrada')
  }

  // ---------- Vista de cada dato ----------
  function legible(k, v, r) {
    if (vacio(v)) return null
    if (k === 'area') return v.nombre
    if (k === 'combo') return `${v.nombre} · ${bs(v.precio)}`
    if (k === 'monto') return bs(v)
    if (k === 'cuenta') return r?.cuenta_leida && r.cuenta_leida !== v.nombre ? `${v.nombre} (${r.cuenta_leida})` : v.nombre
    if (k === 'fecha') return fechaLegible(v)
    return String(v)
  }

  function entrada(clave, k, valor, alCambiar) {
    const props = { autoFocus: editando === clave, className: 'h-11 w-full rounded-xl border border-line bg-night/60 px-3 text-[16px] text-ink outline-none focus:border-gold' }
    const lista = (opciones, vacioTxt, texto) => (
      <select {...props} value={valor?.id ?? ''} onChange={(e) => alCambiar(opciones.find((o) => o.id === Number(e.target.value)) ?? null)}>
        <option value="">{vacioTxt}</option>
        {opciones.map((o) => <option key={o.id} value={o.id}>{texto(o)}</option>)}
      </select>
    )
    if (k === 'area') return lista(areas, 'Elige el área…', (a) => a.nombre)
    if (k === 'combo') return lista(combos, 'Sin combo (la mesa ya estaba registrada)', (c) => `${c.nombre} · ${bs(c.precio)}`)
    if (k === 'cuenta') return lista(cuentas, 'Elige la cuenta…', (c) => `${c.nombre}${c.terminacion ? ` (…${c.terminacion})` : ''}`)
    if (k === 'fecha') return <input {...props} type="datetime-local" value={aInput(valor)} onChange={(e) => alCambiar(deInput(e.target.value))} />
    if (k === 'mesa' || k === 'monto') return (
      <input {...props} type="number" inputMode={k === 'monto' ? 'decimal' : 'numeric'} min={k === 'mesa' ? 1 : 0} step={k === 'monto' ? '0.01' : '1'}
        value={valor ?? ''} onChange={(e) => alCambiar(e.target.value)} />
    )
    return <input {...props} type="text" value={valor ?? ''} onChange={(e) => alCambiar(e.target.value)} />
  }

  function fila({ k, label, req, clave, valor }, alCambiar, recibo) {
    const texto = legible(k, valor, recibo)
    const falta = vacio(valor)
    const abierto = editando === clave || (req && falta)
    const listo = ok.has(clave) && !(req && falta)
    return (
      <li key={clave} className={cn('rounded-2xl border p-4 transition-colors duration-300', listo ? 'border-ok/30 bg-ok/[0.04]' : falta && req ? 'border-warn/40 bg-warn/[0.04]' : 'border-line bg-panel/60')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wider text-mute">{label}</p>
            <p className={cn('mt-1 break-words font-display text-lg font-semibold', falta && 'text-base font-medium text-mute')}>
              {texto ?? (req ? 'No lo pude leer. Escríbelo aquí:' : 'No aparece en el comprobante')}
            </p>
          </div>
          {listo && <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ok text-night" aria-label="Confirmado">✓</span>}
        </div>
        {abierto && <div className="mt-3">{entrada(clave, k, valor, alCambiar)}</div>}
        {!listo && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button className="flex-1" disabled={req && falta} onClick={() => confirmar(clave)}>
              {falta && !req ? 'Dejar vacío' : abierto ? 'Listo' : 'Está bien'}
            </Button>
            {!abierto && <Button variant="ghost" className="flex-1" onClick={() => setEditando(clave)}>{falta ? 'Escribir' : 'Corregir'}</Button>}
          </div>
        )}
        {listo && <button className="mt-2 min-h-11 text-sm text-mute underline-offset-4 hover:text-ink hover:underline" onClick={() => { sacarOk(clave); setEditando(clave) }}>Corregir</button>}
      </li>
    )
  }

  // ---------- Avisos ----------
  const area = mesa.area
  const avisos = []
  Object.entries(enBase).forEach(([i, p]) => avisos.push({ t: 'bad', m: `El comprobante ${Number(i) + 1} ya está registrado: ${nocheLegible(p.noche)}, mesa ${p.mesa}${p.cliente ? ` (${p.cliente})` : ''}, ${bs(p.monto)}. Quítalo para poder guardar.` }))
  if (repetidosAqui.size) avisos.push({ t: 'bad', m: `Subiste el mismo comprobante dos veces (${[...repetidosAqui].map((i) => i + 1).join(' y ')}). Quita uno.` })
  if (area && nMesa && nMesa > area.mesas) avisos.push({ t: 'warn', m: `${area.nombre} tiene mesas del 1 al ${area.mesas}. Revisa el número.` })
  if (evaluacion.clientePrevio) avisos.push({ t: 'warn', m: `Esa mesa ya está a nombre de ${evaluacion.clientePrevio}. ¿Es la misma reserva?` })
  if (previos.length && evaluacion.caso !== 'ya-cerrada') avisos.push({ t: 'info', m: `Esta mesa ya tenía ${previos.length} pago${previos.length > 1 ? 's' : ''} por ${bs(evaluacion.yaPagado)}. Le faltaban ${bs(evaluacion.falta)}.` })
  if (evaluacion.caso === 'ya-cerrada') avisos.push({ t: 'warn', m: `Esta mesa ya está pagada por completo (${bs(evaluacion.yaPagado)}). ¿Seguro que es otro pago para la misma mesa?` })
  if (evaluacion.caso === 'mayor') avisos.push({ t: 'warn', m: `Entró más de lo que falta: ${bs(total)} y faltaban ${bs(evaluacion.falta)}. Revisa los montos o el combo.` })
  if (evaluacion.caso === 'sin-precio' && !previos.length && !mesa.combo && total) avisos.push({ t: 'info', m: 'Sin combo no puedo calcular cuánto falta. Elige el combo si es una mesa nueva.' })
  const colorAviso = { bad: 'border-bad/40 bg-bad/10 text-bad', warn: 'border-warn/40 bg-warn/10 text-warn', info: 'border-line bg-panel/60 text-ink' }

  const textoBoton = paso === 'guardando' ? 'Guardando…'
    : puedeGuardar ? (recibos.length > 1 ? `Guardar ${recibos.length} pagos` : 'Guardar pago')
    : hayRepetido ? 'Hay un comprobante repetido'
    : necesitaTipo && !pendientes.length ? 'Elige qué pasó con la diferencia'
    : `Faltan ${pendientes.length} dato${pendientes.length === 1 ? '' : 's'} por confirmar`

  return (
    <div ref={raiz} className="fixed inset-0 z-50 overflow-y-auto bg-night/95 backdrop-blur-xl" data-lenis-prevent role="dialog" aria-modal="true" aria-label="Nuevo comprobante">
      <div className="mx-auto max-w-2xl px-4 pb-28 pt-5 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-mute">Noche del {nocheLegible(noche)}</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">Nuevo comprobante</h2>
          </div>
          <Button variant="ghost" className="px-3.5" onClick={alCerrar} disabled={paso === 'guardando'}>Cerrar</Button>
        </div>

        {error && <p className="mt-5 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}

        {paso === 'entrada' && (
          <div data-paso className="mt-6 space-y-5">
            <label className="block">
              <span className="text-sm text-mute">1. Pega el mensaje de WhatsApp</span>
              <textarea
                value={mensaje}
                onChange={(e) => setMensaje(e.target.value)}
                onPaste={(e) => { const fs = [...(e.clipboardData.files ?? [])]; if (fs.length) { e.preventDefault(); setArchivos((a) => [...a, ...fs]) } }}
                rows={4}
                placeholder={'pacha 2\nMikaela Rojas\ncumpleañero'}
                className="mt-2 w-full resize-y rounded-2xl border border-line bg-panel/70 p-4 text-[16px] leading-relaxed outline-none placeholder:text-mute/60 focus:border-gold"
              />
            </label>

            <div>
              <span className="text-sm text-mute">2. Sube los comprobantes de esta mesa (PDF o fotos, uno o varios)</span>
              {archivos.length > 0 && (
                <ul className="mt-2 space-y-2">
                  {archivos.map((a, i) => (
                    <li key={`${a.name}-${i}`} className="flex items-center gap-3 rounded-xl border border-line bg-panel/60 p-2 pr-3">
                      {vistas[i]
                        ? <img src={vistas[i]} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                        : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-white/5 text-xs font-semibold text-mute">PDF</span>}
                      <span className="min-w-0 flex-1 truncate text-sm">{a.name}</span>
                      <button className="min-h-11 shrink-0 px-2 text-sm text-mute hover:text-bad" onClick={() => setArchivos((l) => l.filter((_, j) => j !== i))}>Quitar</button>
                    </li>
                  ))}
                </ul>
              )}
              <label className="mt-2 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/15 bg-panel/50 p-4 text-center transition-colors hover:border-gold/60">
                <input type="file" multiple accept="application/pdf,image/*" className="sr-only"
                  onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; setArchivos((a) => [...a, ...fs]) }} />
                <span className="font-display font-semibold">{archivos.length ? '+ Agregar más comprobantes' : 'Elegir PDF o fotos'}</span>
                <span className="text-sm text-mute">Puedes elegir varios a la vez. Jarvis los suma.</span>
              </label>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="flex-1" onClick={() => leer()} disabled={!mensaje.trim() && !archivos.length}>
                {archivos.length > 1 ? `Leer los ${archivos.length} comprobantes` : 'Leer datos'}
              </Button>
              <Button variant="ghost" className="flex-1" onClick={() => leer({ aMano: true })}>Escribir a mano</Button>
            </div>
          </div>
        )}

        {paso === 'leyendo' && (
          <div data-paso className="mt-16 grid place-items-center gap-4 text-center">
            <span className="h-3 w-3 animate-pulse rounded-full bg-gold" />
            <p className="font-display text-lg font-semibold">{avance.texto || 'Leyendo…'}</p>
            {avance.p != null && (
              <div className="h-1 w-56 overflow-hidden rounded-full bg-white/5">
                <div className="h-full rounded-full bg-gold transition-[width] duration-300" style={{ width: `${Math.round(avance.p * 100)}%` }} />
              </div>
            )}
            <p className="max-w-xs text-sm text-mute">La primera foto tarda un poco más: se descarga el lector de texto una sola vez.</p>
          </div>
        )}

        {(paso === 'confirmar' || paso === 'guardando') && (
          <div data-paso className="mt-6 space-y-5">
            <SpotlightCard className="flex items-center justify-between gap-3 p-4">
              <p className="text-sm">
                <span className="font-semibold">Revisa cada dato.</span>{' '}
                <span className="text-mute">{todas.length - pendientes.length} de {todas.length} confirmados</span>
              </p>
              <Button variant="ghost" className="shrink-0 px-3.5 text-sm" onClick={confirmarTodo}>Todo bien</Button>
            </SpotlightCard>

            <section>
              <h3 className="mb-3 font-display text-lg font-semibold">La mesa</h3>
              <ul className="space-y-3">
                {CAMPOS_MESA.map((c) => fila({ ...c, clave: `m.${c.k}`, valor: mesa[c.k] }, (v) => cambiarMesa(c.k, v)))}
              </ul>
            </section>

            {recibos.map((r, i) => (
              <section key={r.url ?? `mano-${i}`} className="rounded-3xl border border-line bg-panel/30 p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-3 px-1">
                  <h3 className="font-display text-lg font-semibold">
                    Comprobante{recibos.length > 1 ? ` ${i + 1} de ${recibos.length}` : ''}
                    {!vacio(r.monto) && <span className="ml-2 text-gold">{bs(r.monto)}</span>}
                  </h3>
                  {recibos.length > 1 && <button className="min-h-11 px-2 text-sm text-mute hover:text-bad" onClick={() => quitarRecibo(i)}>Quitar</button>}
                </div>
                {r.archivo && (
                  <details className="mb-3 rounded-2xl border border-line bg-panel/50 p-4">
                    <summary className="min-h-6 cursor-pointer text-sm text-mute">Ver comprobante y texto leído</summary>
                    {r.archivo.type.startsWith('image/')
                      ? <img src={r.url} alt="Comprobante" className="mt-3 max-h-96 w-full rounded-lg object-contain" />
                      : <a href={r.url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-gold underline underline-offset-4">Abrir el PDF</a>}
                    {r.texto && <pre className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-night/60 p-3 font-mono text-xs text-mute">{r.texto}</pre>}
                  </details>
                )}
                <ul className="space-y-3">
                  {CAMPOS_RECIBO.map((c) => fila({ ...c, clave: `${i}.${c.k}`, valor: r[c.k] }, (v) => cambiarRecibo(i, c.k, v), r))}
                </ul>
              </section>
            ))}

            <label className={cn('flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-panel/40 p-3 text-center transition-colors hover:border-gold/60', leyendoMas && 'pointer-events-none opacity-60')}>
              <input type="file" multiple accept="application/pdf,image/*" className="sr-only"
                onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; agregarMas(fs) }} />
              <span className="font-display font-semibold">{leyendoMas ? (avance.texto || 'Leyendo…') : '+ Agregar otro comprobante a esta mesa'}</span>
            </label>

            {(recibos.length > 1 || evaluacion.falta > 0) && (
              <SpotlightCard className="p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm text-mute">{recibos.length > 1 ? `Total de los ${recibos.length} comprobantes` : 'Total'}</span>
                  <span className="tabular font-display text-2xl font-semibold">{bs(total)}</span>
                </div>
                {evaluacion.falta > 0 && (
                  <div className="mt-1 flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-mute">{previos.length ? 'Le faltaba a la mesa' : 'Precio del combo'}</span>
                    <span className="tabular">{bs(evaluacion.falta)}</span>
                  </div>
                )}
              </SpotlightCard>
            )}

            {avisos.length > 0 && (
              <ul className="space-y-2">
                {avisos.map((a) => <li key={a.m} className={cn('rounded-xl border p-3 text-sm', colorAviso[a.t])}>{a.m}</li>)}
              </ul>
            )}

            {evaluacion.caso === 'menor' && (
              <div className="rounded-2xl border border-warn/40 bg-warn/[0.06] p-4">
                <p className="font-semibold">
                  Entraron {bs(total)} y {previos.length ? 'faltaban' : 'el combo cuesta'} {bs(evaluacion.falta)}. ¿Qué pasó con los {bs(evaluacion.falta - total)}?
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {[['parcial', 'Pagará el resto después'], ['comision', 'Es comisión del relacionador']].map(([v, t]) => (
                    <Button key={v} variant={tipoMenor === v ? 'primary' : 'ghost'} onClick={() => setTipoMenor(v)}>{t}</Button>
                  ))}
                </div>
              </div>
            )}

            <div className="sticky bottom-0 -mx-4 bg-night/90 px-4 pb-4 pt-3 backdrop-blur-md sm:-mx-6 sm:px-6">
              <Button className="w-full" onClick={guardar} disabled={!puedeGuardar || paso === 'guardando'}>{textoBoton}</Button>
            </div>
          </div>
        )}

        {paso === 'listo' && (
          <div data-paso className="mt-16 grid place-items-center gap-4 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-ok text-2xl text-night">✓</span>
            <p className="font-display text-2xl font-semibold">{recibos.length > 1 ? `${recibos.length} pagos guardados` : 'Pago guardado'}</p>
            <p className="text-mute">{mesa.area?.nombre} {mesa.mesa} · {bs(total)}</p>
            <div className="mt-2 flex w-full max-w-sm flex-col gap-2">
              <Button onClick={otro}>Registrar otro</Button>
              <Button variant="ghost" onClick={alCerrar}>Volver al inicio</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
