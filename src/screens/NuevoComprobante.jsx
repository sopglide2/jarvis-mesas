import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, SpotlightCard } from '@/components/ui'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'
import { cn } from '@/lib/cn'
import { leerMensaje } from '@/lib/lectura/mensaje'
import { leerComprobante } from '@/lib/lectura/comprobante'
import { extraerTexto } from '@/lib/lectura/extraer'
import { buscarRepetido, guardarPago, pagosDeMesa } from '@/lib/pagos'
import { armarFila, evaluarPago } from '@/lib/registro'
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

const CAMPOS = [
  { k: 'area', label: 'Área', req: true },
  { k: 'mesa', label: 'Mesa', req: true },
  { k: 'cliente', label: 'Cliente' },
  { k: 'combo', label: 'Combo' },
  { k: 'monto', label: 'Monto', req: true },
  { k: 'cuenta', label: 'Cuenta donde entró', req: true },
  { k: 'fecha', label: 'Fecha del comprobante' },
  { k: 'operacion', label: 'N° de transacción' },
  { k: 'pagador', label: 'Quién pagó' },
  { k: 'banco_origen', label: 'Banco' },
]

const vacio = (v) => v == null || v === ''

export default function NuevoComprobante({ noche, areas, combos, cuentas, combosPorId, alCerrar }) {
  const raiz = useRef(null)
  const [paso, setPaso] = useState('entrada') // entrada | leyendo | confirmar | guardando | listo
  const [mensaje, setMensaje] = useState('')
  const [archivo, setArchivo] = useState(null)
  const [avance, setAvance] = useState({ texto: '', p: null })
  const [lectura, setLectura] = useState({ texto: '', metodo: null })
  const [datos, setDatos] = useState({})
  const [ok, setOk] = useState(new Set())
  const [editando, setEditando] = useState(null)
  const [previos, setPrevios] = useState([])
  const [repetido, setRepetido] = useState(null)
  const [tipoMenor, setTipoMenor] = useState(null)
  const [error, setError] = useState(null)

  const urlArchivo = useMemo(() => (archivo ? URL.createObjectURL(archivo) : null), [archivo])
  useEffect(() => () => urlArchivo && URL.revokeObjectURL(urlArchivo), [urlArchivo])

  // Entrada suave de cada paso
  useGSAP(() => {
    if (prefersReducedMotion()) return
    gsap.from('[data-paso] > *', { y: 16, opacity: 0, duration: 0.6, ease: 'expo.out', stagger: 0.04 })
  }, { scope: raiz, dependencies: [paso] })

  // Cerrar con Escape
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && paso !== 'guardando' && alCerrar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [paso, alCerrar])

  // Pagos que ya tiene la mesa (para saber cuánto falta)
  const areaId = datos.area?.id
  const mesa = Number(datos.mesa) || null
  useEffect(() => {
    if (paso !== 'confirmar' || !areaId || !mesa) { setPrevios([]); return }
    let cancelado = false
    pagosDeMesa(noche, areaId, mesa).then((p) => !cancelado && setPrevios(p)).catch(() => !cancelado && setPrevios([]))
    return () => { cancelado = true }
  }, [paso, noche, areaId, mesa])

  // ¿Comprobante repetido?
  useEffect(() => {
    if (paso !== 'confirmar' || !datos.operacion) { setRepetido(null); return }
    let cancelado = false
    const t = setTimeout(() => {
      buscarRepetido(datos.operacion).then((r) => !cancelado && setRepetido(r)).catch(() => {})
    }, 300)
    return () => { cancelado = true; clearTimeout(t) }
  }, [paso, datos.operacion])

  const evaluacion = useMemo(
    () => evaluarPago({ monto: Number(datos.monto) || 0, combo: datos.combo, pagosPrevios: previos, combosPorId, cliente: datos.cliente }),
    [datos.monto, datos.combo, datos.cliente, previos, combosPorId],
  )
  useEffect(() => { if (evaluacion.caso !== 'menor') setTipoMenor(null) }, [evaluacion.caso])

  async function leer() {
    setError(null)
    setPaso('leyendo')
    try {
      const m = leerMensaje(mensaje, { areas, combos })
      let comp = { faltan: [] }
      let lect = { texto: '', metodo: null }
      if (archivo) {
        lect = await extraerTexto(archivo, (texto, p = null) => setAvance({ texto, p }))
        comp = leerComprobante(lect.texto, { cuentas })
      }
      setLectura(lect)
      setDatos({
        area: m.area, mesa: m.mesa ?? '', cliente: m.cliente, combo: m.combo,
        monto: comp.monto ?? '', cuenta: comp.cuenta ?? null, cuenta_leida: comp.cuenta_leida,
        fecha: comp.fecha, operacion: comp.operacion ?? '', pagador: comp.pagador ?? '', banco_origen: comp.banco_origen ?? '',
      })
      setOk(new Set())
      setEditando(null)
      setPaso('confirmar')
    } catch (e) {
      setError(`No pude leer el comprobante (${e.message}). Prueba con otra foto o escribe los datos a mano.`)
      setPaso('entrada')
    }
  }

  function escribirAMano() {
    const m = leerMensaje(mensaje, { areas, combos })
    setDatos({ area: m.area, mesa: m.mesa ?? '', cliente: m.cliente, combo: m.combo, monto: '', cuenta: null, fecha: null, operacion: '', pagador: '', banco_origen: '' })
    setLectura({ texto: '', metodo: null })
    setOk(new Set())
    setPaso('confirmar')
  }

  const cambiar = (k, v) => {
    setDatos((d) => ({ ...d, [k]: v }))
    setOk((s) => { const n = new Set(s); n.delete(k); return n })
  }
  const confirmar = (k) => { setOk((s) => new Set(s).add(k)); setEditando(null) }
  const confirmarTodo = () => setOk(new Set(CAMPOS.filter((c) => !(c.req && vacio(datos[c.k]))).map((c) => c.k)))

  const pendientes = CAMPOS.filter((c) => !ok.has(c.k) || (c.req && vacio(datos[c.k])))
  const necesitaTipo = evaluacion.caso === 'menor' && !tipoMenor
  const puedeGuardar = !pendientes.length && !repetido && !necesitaTipo

  async function guardar() {
    setError(null)
    setPaso('guardando')
    try {
      const nuevo = armarFila({ noche, datos, evaluacion, tipoMenor, mensaje })
      await guardarPago(nuevo, archivo)
      setPaso('listo')
    } catch (e) {
      setError(e.message)
      setPaso('confirmar')
    }
  }

  function otro() {
    setMensaje(''); setArchivo(null); setDatos({}); setOk(new Set()); setPrevios([]); setRepetido(null)
    setTipoMenor(null); setError(null); setLectura({ texto: '', metodo: null }); setPaso('entrada')
  }

  // ---------- Vista de cada dato ----------
  function valorLegible(k) {
    const v = datos[k]
    if (vacio(v)) return null
    if (k === 'area') return v.nombre
    if (k === 'combo') return `${v.nombre} · ${bs(v.precio)}`
    if (k === 'monto') return bs(v)
    if (k === 'cuenta') return datos.cuenta_leida && datos.cuenta_leida !== v.nombre ? `${v.nombre} (${datos.cuenta_leida})` : v.nombre
    if (k === 'fecha') return fechaLegible(v)
    return String(v)
  }

  function entrada(k) {
    const base = 'h-11 w-full rounded-xl border border-line bg-night/60 px-3 text-[16px] text-ink outline-none focus:border-gold'
    const props = { autoFocus: editando === k, className: base }
    if (k === 'area') return (
      <select {...props} value={datos.area?.id ?? ''} onChange={(e) => cambiar('area', areas.find((a) => a.id === Number(e.target.value)) ?? null)}>
        <option value="">Elige el área…</option>
        {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
      </select>
    )
    if (k === 'combo') return (
      <select {...props} value={datos.combo?.id ?? ''} onChange={(e) => cambiar('combo', combos.find((c) => c.id === Number(e.target.value)) ?? null)}>
        <option value="">Sin combo (pago de una mesa ya registrada)</option>
        {combos.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {bs(c.precio)}</option>)}
      </select>
    )
    if (k === 'cuenta') return (
      <select {...props} value={datos.cuenta?.id ?? ''} onChange={(e) => cambiar('cuenta', cuentas.find((c) => c.id === Number(e.target.value)) ?? null)}>
        <option value="">Elige la cuenta…</option>
        {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.terminacion ? ` (…${c.terminacion})` : ''}</option>)}
      </select>
    )
    if (k === 'fecha') return <input {...props} type="datetime-local" value={aInput(datos.fecha)} onChange={(e) => cambiar('fecha', deInput(e.target.value))} />
    if (k === 'mesa' || k === 'monto') return (
      <input {...props} type="number" inputMode={k === 'monto' ? 'decimal' : 'numeric'} min={k === 'mesa' ? 1 : 0} step={k === 'monto' ? '0.01' : '1'}
        value={datos[k] ?? ''} onChange={(e) => cambiar(k, e.target.value)} />
    )
    return <input {...props} type="text" value={datos[k] ?? ''} onChange={(e) => cambiar(k, e.target.value)} />
  }

  function fila({ k, label, req }) {
    const valor = valorLegible(k)
    const falta = vacio(datos[k])
    const abierto = editando === k || (req && falta)
    const listo = ok.has(k) && !(req && falta)
    return (
      <li key={k} className={cn('rounded-2xl border p-4 transition-colors duration-300', listo ? 'border-ok/30 bg-ok/[0.04]' : falta && req ? 'border-warn/40 bg-warn/[0.04]' : 'border-line bg-panel/60')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wider text-mute">{label}</p>
            <p className={cn('mt-1 break-words font-display text-lg font-semibold', falta && 'text-mute')}>
              {valor ?? (req ? 'Falta — escríbelo abajo' : 'No lo encontré')}
            </p>
          </div>
          {listo && <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ok text-night" aria-label="Confirmado">✓</span>}
        </div>
        {abierto && <div className="mt-3">{entrada(k)}</div>}
        {!listo && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button className="flex-1" disabled={req && falta} onClick={() => confirmar(k)}>
              {falta && !req ? 'Dejar vacío' : abierto ? 'Listo' : 'Está bien'}
            </Button>
            {!abierto && <Button variant="ghost" className="flex-1" onClick={() => setEditando(k)}>{falta ? 'Escribir' : 'Corregir'}</Button>}
          </div>
        )}
        {listo && <button className="mt-2 min-h-11 text-sm text-mute underline-offset-4 hover:text-ink hover:underline" onClick={() => { setOk((s) => { const n = new Set(s); n.delete(k); return n }); setEditando(k) }}>Corregir</button>}
      </li>
    )
  }

  // ---------- Avisos ----------
  const area = datos.area
  const avisos = []
  if (repetido) avisos.push({ t: 'bad', m: `Este comprobante ya está registrado: ${nocheLegible(repetido.noche)}, mesa ${repetido.mesa}${repetido.cliente ? ` (${repetido.cliente})` : ''}, ${bs(repetido.monto)}. No se puede guardar dos veces.` })
  if (area && mesa && mesa > area.mesas) avisos.push({ t: 'warn', m: `${area.nombre} tiene mesas del 1 al ${area.mesas}. Revisa el número.` })
  if (evaluacion.clientePrevio) avisos.push({ t: 'warn', m: `Esa mesa ya está a nombre de ${evaluacion.clientePrevio}. ¿Es la misma reserva?` })
  if (previos.length && evaluacion.caso !== 'ya-cerrada') avisos.push({ t: 'info', m: `Esta mesa ya tiene ${previos.length} pago${previos.length > 1 ? 's' : ''} por ${bs(evaluacion.yaPagado)}. Le falta ${bs(evaluacion.falta)}.` })
  if (evaluacion.caso === 'ya-cerrada') avisos.push({ t: 'warn', m: `Esta mesa ya está pagada por completo (${bs(evaluacion.yaPagado)}). ¿Seguro que es otro pago para la misma mesa?` })
  if (evaluacion.caso === 'mayor') avisos.push({ t: 'warn', m: `Entró más de lo que falta: ${bs(datos.monto)} y faltaban ${bs(evaluacion.falta)}. Revisa el monto o el combo.` })
  if (evaluacion.caso === 'sin-precio' && !previos.length && !datos.combo && datos.monto) avisos.push({ t: 'info', m: 'Sin combo no puedo calcular cuánto falta. Elige el combo si es una mesa nueva.' })

  const colorAviso = { bad: 'border-bad/40 bg-bad/10 text-bad', warn: 'border-warn/40 bg-warn/10 text-warn', info: 'border-line bg-panel/60 text-ink' }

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
                onPaste={(e) => { const f = e.clipboardData.files?.[0]; if (f) { e.preventDefault(); setArchivo(f) } }}
                rows={4}
                placeholder={'pacha 2\nMikaela Rojas\ncumpleañero'}
                className="mt-2 w-full resize-y rounded-2xl border border-line bg-panel/70 p-4 text-[16px] leading-relaxed outline-none placeholder:text-mute/60 focus:border-gold"
              />
            </label>

            <div>
              <span className="text-sm text-mute">2. Sube el comprobante (PDF o foto)</span>
              <label className="mt-2 flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-panel/50 p-4 text-center transition-colors hover:border-gold/60">
                <input type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
                {archivo ? (
                  <>
                    {archivo.type.startsWith('image/') && <img src={urlArchivo} alt="" className="max-h-40 rounded-lg object-contain" />}
                    <span className="break-all font-medium">{archivo.name}</span>
                    <span className="text-sm text-gold">Cambiar archivo</span>
                  </>
                ) : (
                  <>
                    <span className="font-display font-semibold">Elegir PDF o foto</span>
                    <span className="text-sm text-mute">También puedes pegar la imagen en el mensaje</span>
                  </>
                )}
              </label>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="flex-1" onClick={leer} disabled={!mensaje.trim() && !archivo}>Leer datos</Button>
              <Button variant="ghost" className="flex-1" onClick={escribirAMano}>Escribir a mano</Button>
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
                <span className="text-mute">{ok.size} de {CAMPOS.length} confirmados</span>
              </p>
              <Button variant="ghost" className="shrink-0 px-3.5 text-sm" onClick={confirmarTodo}>Todo bien</Button>
            </SpotlightCard>

            {archivo && (
              <details className="rounded-2xl border border-line bg-panel/50 p-4">
                <summary className="min-h-6 cursor-pointer text-sm text-mute">Ver comprobante{lectura.metodo ? ' y texto leído' : ''}</summary>
                {archivo.type.startsWith('image/')
                  ? <img src={urlArchivo} alt="Comprobante" className="mt-3 max-h-96 w-full rounded-lg object-contain" />
                  : <a href={urlArchivo} target="_blank" rel="noreferrer" className="mt-3 inline-block text-gold underline underline-offset-4">Abrir el PDF</a>}
                {lectura.texto && <pre className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-night/60 p-3 font-mono text-xs text-mute">{lectura.texto}</pre>}
              </details>
            )}

            <ul className="space-y-3">
              {CAMPOS.map(fila)}
            </ul>

            {avisos.length > 0 && (
              <ul className="space-y-2">
                {avisos.map((a) => <li key={a.m} className={cn('rounded-xl border p-3 text-sm', colorAviso[a.t])}>{a.m}</li>)}
              </ul>
            )}

            {evaluacion.caso === 'menor' && (
              <div className="rounded-2xl border border-warn/40 bg-warn/[0.06] p-4">
                <p className="font-semibold">
                  Entraron {bs(datos.monto)} y {previos.length ? 'faltaban' : 'el combo cuesta'} {bs(evaluacion.falta)}. ¿Qué pasó con los {bs(evaluacion.falta - Number(datos.monto))}?
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {[['parcial', 'Pagará el resto después'], ['comision', 'Es comisión del relacionador']].map(([v, t]) => (
                    <Button key={v} variant={tipoMenor === v ? 'primary' : 'ghost'} onClick={() => setTipoMenor(v)}>{t}</Button>
                  ))}
                </div>
              </div>
            )}

            <div className="sticky bottom-0 -mx-4 bg-night/90 px-4 pb-4 pt-3 backdrop-blur-md sm:-mx-6 sm:px-6">
              <Button className="w-full" onClick={guardar} disabled={!puedeGuardar || paso === 'guardando'}>
                {paso === 'guardando' ? 'Guardando…' : puedeGuardar ? 'Guardar pago' : repetido ? 'Comprobante repetido' : necesitaTipo && !pendientes.length ? 'Elige qué pasó con la diferencia' : `Faltan ${pendientes.length} dato${pendientes.length === 1 ? '' : 's'} por confirmar`}
              </Button>
            </div>
          </div>
        )}

        {paso === 'listo' && (
          <div data-paso className="mt-16 grid place-items-center gap-4 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-ok text-2xl text-night">✓</span>
            <p className="font-display text-2xl font-semibold">Pago guardado</p>
            <p className="text-mute">{datos.area?.nombre} {datos.mesa} · {bs(datos.monto)}</p>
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
