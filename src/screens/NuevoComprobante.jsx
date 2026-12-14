import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'
import { cn } from '@/lib/cn'
import { bs } from '@/lib/formato'
import { leerMensaje } from '@/lib/lectura/mensaje'
import { leerComprobante } from '@/lib/lectura/comprobante'
import { extraerTexto } from '@/lib/lectura/extraer'
import { buscarRepetido, guardarPagos, pagosDeMesa } from '@/lib/pagos'
import { armarFilas, evaluarPago, repetidosEntreSi, sumarMontos } from '@/lib/registro'
import { nocheLegible } from '@/lib/noche'

// Pegar el mensaje + subir comprobantes + "Guardar". Si todo se leyó bien y
// cuadra, se guarda solo. Solo se detiene cuando falta un dato o algo no cuadra.

const aInput = (iso) => (iso ? iso.slice(0, 16) : '')
const deInput = (v) => (v ? `${v}:00-04:00` : null)
const fechaCorta = (iso) => {
  if (!iso) return ''
  const [f, h] = iso.slice(0, 16).split('T')
  const [, m, d] = f.split('-')
  return `${d}/${m} ${h}`
}
const vacio = (v) => v == null || v === ''

const CAMPOS_MESA = [
  { k: 'area', label: 'Área', req: true },
  { k: 'mesa', label: 'Mesa', req: true },
  { k: 'cliente', label: 'Cliente' },
  { k: 'combo', label: 'Combo' },
]
const CAMPOS_RECIBO = [
  { k: 'monto', label: 'Monto', req: true },
  { k: 'cuenta', label: 'Cuenta', req: true },
  { k: 'fecha', label: 'Fecha' },
  { k: 'operacion', label: 'N° transacción' },
  { k: 'pagador', label: 'Pagó' },
  { k: 'banco_origen', label: 'Banco' },
]

const reciboDe = (archivo, texto, c) => ({
  archivo, url: archivo ? URL.createObjectURL(archivo) : null, texto,
  monto: c?.monto ?? '', cuenta: c?.cuenta ?? null, cuenta_leida: c?.cuenta_leida ?? null, fecha: c?.fecha ?? null,
  operacion: c?.operacion ?? '', pagador: c?.pagador ?? '', banco_origen: c?.banco_origen ?? '',
})

/** Todo lo que impide guardar solo, o que hay que avisar. */
function revisar({ mesa, recibos, evaluacion, enBase }) {
  const faltan = [
    ...CAMPOS_MESA.filter((c) => c.req && vacio(mesa[c.k])).map((c) => `m.${c.k}`),
    ...recibos.flatMap((r, i) => CAMPOS_RECIBO.filter((c) => c.req && vacio(r[c.k])).map((c) => `${i}.${c.k}`)),
  ]
  const bloqueos = []
  const avisos = []
  Object.entries(enBase).forEach(([i, p]) => bloqueos.push(`${recibos.length > 1 ? `Comprobante ${Number(i) + 1}` : 'Este comprobante'} ya está registrado (mesa ${p.mesa}, ${bs(p.monto)}).`))
  const dup = repetidosEntreSi(recibos)
  if (dup.size) bloqueos.push('Subiste el mismo comprobante dos veces.')
  const n = Number(mesa.mesa)
  if (mesa.area && n && n > mesa.area.mesas) avisos.push(`${mesa.area.nombre} tiene hasta la mesa ${mesa.area.mesas}.`)
  if (evaluacion.clientePrevio) avisos.push(`La mesa ya está a nombre de ${evaluacion.clientePrevio}.`)
  if (evaluacion.caso === 'ya-cerrada') avisos.push('Esa mesa ya estaba pagada.')
  if (evaluacion.caso === 'mayor') avisos.push(`Entró ${bs(sumarMontos(recibos))}, faltaban ${bs(evaluacion.falta)}.`)
  return { faltan, bloqueos, avisos, pregunta: evaluacion.caso === 'menor' }
}

export default function NuevoComprobante({ noche, areas, combos, cuentas, combosPorId, alCerrar }) {
  const raiz = useRef(null)
  const [fase, setFase] = useState('entrada') // entrada | leyendo | revisar | guardando
  const [mensaje, setMensaje] = useState('')
  const [archivos, setArchivos] = useState([])
  const [avance, setAvance] = useState('')
  const [mesa, setMesa] = useState({})
  const [recibos, setRecibos] = useState([])
  const [previos, setPrevios] = useState([])
  const [enBase, setEnBase] = useState({})
  const [tipoMenor, setTipoMenor] = useState(null)
  const [abierto, setAbierto] = useState(null) // dato que se está corrigiendo
  const [guardados, setGuardados] = useState([]) // lo guardado en esta sesión, último primero
  const [error, setError] = useState(null)

  const vistas = useMemo(() => archivos.map((a) => (a.type.startsWith('image/') ? URL.createObjectURL(a) : null)), [archivos])
  useEffect(() => () => vistas.forEach((u) => u && URL.revokeObjectURL(u)), [vistas])

  useGSAP(() => {
    if (prefersReducedMotion()) return
    gsap.from('[data-fase] > *', { y: 14, opacity: 0, duration: 0.5, ease: 'expo.out', stagger: 0.04 })
  }, { scope: raiz, dependencies: [fase] })

  useEffect(() => {
    const f = (e) => e.key === 'Escape' && fase !== 'guardando' && alCerrar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [fase, alCerrar])

  // Al corregir algo en "revisar", se vuelven a consultar la mesa y los repetidos
  const areaId = mesa.area?.id
  const nMesa = Number(mesa.mesa) || null
  useEffect(() => {
    if (fase !== 'revisar' || !areaId || !nMesa) { if (fase === 'revisar') setPrevios([]); return }
    let cancelado = false
    pagosDeMesa(noche, areaId, nMesa).then((p) => !cancelado && setPrevios(p)).catch(() => {})
    return () => { cancelado = true }
  }, [fase, noche, areaId, nMesa])
  const operaciones = recibos.map((r) => r.operacion ?? '').join('|')
  useEffect(() => {
    if (fase !== 'revisar') return
    let cancelado = false
    const t = setTimeout(() => consultarRepetidos(recibos).then((r) => !cancelado && setEnBase(r)), 400)
    return () => { cancelado = true; clearTimeout(t) }
  }, [fase, operaciones]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = sumarMontos(recibos)
  const evaluacion = useMemo(
    () => evaluarPago({ monto: total, combo: mesa.combo, pagosPrevios: previos, combosPorId, cliente: mesa.cliente }),
    [total, mesa.combo, mesa.cliente, previos, combosPorId],
  )
  const estado = revisar({ mesa, recibos, evaluacion, enBase })
  const puedeGuardar = recibos.length > 0 && !estado.faltan.length && !estado.bloqueos.length && (!estado.pregunta || tipoMenor)

  async function consultarRepetidos(lista) {
    const res = {}
    await Promise.all(lista.map(async (r, i) => {
      if (!r.operacion) return
      try { const p = await buscarRepetido(r.operacion); if (p) res[i] = p } catch { /* se avisa al guardar */ }
    }))
    return res
  }

  async function guardarYa(m, rs, ev, tipo) {
    setFase('guardando')
    setError(null)
    try {
      await guardarPagos(armarFilas({ noche, mesa: m, recibos: rs, evaluacion: ev, tipoMenor: tipo, mensaje }), rs.map((r) => r.archivo))
      const falta = ev.caso === 'menor' && tipo === 'parcial' ? ev.falta - sumarMontos(rs) : 0
      setGuardados((g) => [{ id: Date.now(), texto: `${m.area.nombre} ${m.mesa}`, monto: sumarMontos(rs), falta }, ...g])
      rs.forEach((r) => r.url && URL.revokeObjectURL(r.url))
      setMensaje(''); setArchivos([]); setMesa({}); setRecibos([]); setPrevios([]); setEnBase({}); setTipoMenor(null); setAbierto(null)
      setFase('entrada')
    } catch (e) {
      setError(e.message)
      setFase('revisar')
    }
  }

  async function procesar() {
    setError(null)
    setFase('leyendo')
    try {
      const msj = leerMensaje(mensaje, { areas, combos })
      const m = { area: msj.area, mesa: msj.mesa ?? '', cliente: msj.cliente, combo: msj.combo }
      const rs = []
      for (let i = 0; i < archivos.length; i++) {
        const sufijo = archivos.length > 1 ? ` ${i + 1}/${archivos.length}` : ''
        setAvance(`Leyendo${sufijo}…`)
        const { texto } = await extraerTexto(archivos[i])
        rs.push(reciboDe(archivos[i], texto, leerComprobante(texto, { cuentas })))
      }
      if (!rs.length) rs.push(reciboDe(null, '', null))
      setAvance('Revisando…')
      const prev = m.area && Number(m.mesa) ? await pagosDeMesa(noche, m.area.id, Number(m.mesa)).catch(() => []) : []
      const base = await consultarRepetidos(rs)
      const ev = evaluarPago({ monto: sumarMontos(rs), combo: m.combo, pagosPrevios: prev, combosPorId, cliente: m.cliente })
      const est = revisar({ mesa: m, recibos: rs, evaluacion: ev, enBase: base })
      setMesa(m); setRecibos(rs); setPrevios(prev); setEnBase(base); setTipoMenor(null); setAbierto(null)
      // Todo bien: se guarda solo
      if (!est.faltan.length && !est.bloqueos.length && !est.avisos.length && !est.pregunta) return guardarYa(m, rs, ev, null)
      setFase('revisar')
    } catch (e) {
      setError(`No pude leerlo: ${e.message}`)
      setFase('entrada')
    }
  }

  // ---------- Corregir un dato ----------
  const cambiarMesa = (k, v) => setMesa((d) => ({ ...d, [k]: v }))
  const cambiarRecibo = (i, k, v) => setRecibos((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  const quitarRecibo = (i) => { setRecibos((rs) => rs.filter((_, j) => j !== i)); setAbierto(null) }

  function valorCorto(k, v) {
    if (vacio(v)) return null
    if (k === 'area') return v.nombre
    if (k === 'combo') return `${v.nombre} ${bs(v.precio)}`
    if (k === 'monto') return bs(v)
    if (k === 'cuenta') return v.nombre
    if (k === 'fecha') return fechaCorta(v)
    return String(v)
  }

  function control(clave, k, valor, alCambiar) {
    const props = { autoFocus: abierto === clave, className: 'h-11 w-full rounded-xl border border-line bg-night/60 px-3 text-[16px] text-ink outline-none focus:border-gold' }
    const lista = (ops, nada, txt) => (
      <select {...props} value={valor?.id ?? ''} onChange={(e) => alCambiar(ops.find((o) => o.id === Number(e.target.value)) ?? null)}>
        <option value="">{nada}</option>
        {ops.map((o) => <option key={o.id} value={o.id}>{txt(o)}</option>)}
      </select>
    )
    if (k === 'area') return lista(areas, 'Área…', (a) => a.nombre)
    if (k === 'combo') return lista(combos, 'Sin combo', (c) => `${c.nombre} ${bs(c.precio)}`)
    if (k === 'cuenta') return lista(cuentas, 'Cuenta…', (c) => c.nombre)
    if (k === 'fecha') return <input {...props} type="datetime-local" value={aInput(valor)} onChange={(e) => alCambiar(deInput(e.target.value))} />
    if (k === 'mesa' || k === 'monto') return (
      <input {...props} type="number" inputMode={k === 'monto' ? 'decimal' : 'numeric'} min={k === 'mesa' ? 1 : 0} step={k === 'monto' ? '0.01' : '1'}
        placeholder={k === 'mesa' ? 'N° de mesa' : 'Bs.'} value={valor ?? ''} onChange={(e) => alCambiar(e.target.value)} />
    )
    return <input {...props} type="text" value={valor ?? ''} onChange={(e) => alCambiar(e.target.value)} />
  }

  /** Una línea "Dato · valor". Tocándola se corrige; si falta y es obligatoria, ya viene abierta. */
  function linea({ k, label, req }, clave, valor, alCambiar) {
    const falta = vacio(valor)
    const abrir = abierto === clave || (req && falta)
    return (
      <li key={clave} className={cn('border-b border-line last:border-0', req && falta && 'rounded-xl bg-warn/[0.06] px-3 -mx-3')}>
        <button type="button" onClick={() => setAbierto(abierto === clave ? null : clave)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
          <span className={cn('text-sm', req && falta ? 'text-warn' : 'text-mute')}>{label}</span>
          <span className={cn('truncate font-medium', falta && 'text-mute')}>{valorCorto(k, valor) ?? (req ? 'Falta' : '—')}</span>
        </button>
        {abrir && <div className="pb-3">{control(clave, k, valor, alCambiar)}</div>}
      </li>
    )
  }

  const textoBoton = archivos.length > 1 ? `Guardar ${archivos.length} comprobantes` : 'Guardar'

  return (
    <div ref={raiz} className="fixed inset-0 z-50 overflow-y-auto bg-night/95 backdrop-blur-xl" data-lenis-prevent role="dialog" aria-modal="true" aria-label="Nuevo comprobante">
      <div className="mx-auto max-w-xl px-4 pb-28 pt-5 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-mute">{nocheLegible(noche)}</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">Nuevo comprobante</h2>
          </div>
          <Button variant="ghost" className="px-3.5" onClick={alCerrar} disabled={fase === 'guardando'}>Cerrar</Button>
        </div>

        {error && <p className="mt-4 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}

        {fase === 'entrada' && (
          <div data-fase className="mt-5 space-y-4">
            {guardados[0] && (
              <p key={guardados[0].id} className="flex items-center gap-3 rounded-xl border border-ok/30 bg-ok/[0.06] p-3 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ok text-night">✓</span>
                <span>
                  <b>{guardados[0].texto}</b> · {bs(guardados[0].monto)}
                  {guardados[0].falta > 0 && <span className="text-mute"> · falta {bs(guardados[0].falta)}</span>}
                </span>
              </p>
            )}
            <textarea
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              onPaste={(e) => { const fs = [...(e.clipboardData.files ?? [])]; if (fs.length) { e.preventDefault(); setArchivos((a) => [...a, ...fs]) } }}
              rows={3}
              placeholder={'pacha 2\nMikaela Rojas\ncumpleañero'}
              aria-label="Mensaje de WhatsApp"
              className="w-full resize-y rounded-2xl border border-line bg-panel/70 p-4 text-[16px] leading-relaxed outline-none placeholder:text-mute/50 focus:border-gold"
            />

            {archivos.length > 0 && (
              <ul className="grid grid-cols-4 gap-2">
                {archivos.map((a, i) => (
                  <li key={`${a.name}-${i}`} className="relative">
                    {vistas[i]
                      ? <img src={vistas[i]} alt="" className="aspect-square w-full rounded-xl border border-line object-cover" />
                      : <span className="grid aspect-square w-full place-items-center rounded-xl border border-line bg-white/5 text-xs font-semibold text-mute">PDF</span>}
                    <button aria-label="Quitar" onClick={() => setArchivos((l) => l.filter((_, j) => j !== i))}
                      className="absolute -right-1.5 -top-1.5 grid h-7 w-7 place-items-center rounded-full bg-night text-sm text-mute ring-1 ring-line hover:text-bad">✕</button>
                  </li>
                ))}
              </ul>
            )}
            <label className="flex min-h-16 cursor-pointer items-center justify-center rounded-2xl border border-dashed border-white/15 bg-panel/50 p-3 font-display font-semibold transition-colors hover:border-gold/60">
              <input type="file" multiple accept="application/pdf,image/*" className="sr-only"
                onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; setArchivos((a) => [...a, ...fs]) }} />
              {archivos.length ? '+ Comprobante' : 'Subir comprobante'}
            </label>

            <Button className="w-full" onClick={procesar} disabled={!mensaje.trim() || !archivos.length}>{textoBoton}</Button>
          </div>
        )}

        {(fase === 'leyendo' || fase === 'guardando') && (
          <div data-fase className="mt-20 grid place-items-center gap-3 text-center">
            <span className="h-3 w-3 animate-pulse rounded-full bg-gold" />
            <p className="font-display text-lg font-semibold">{fase === 'guardando' ? 'Guardando…' : avance || 'Leyendo…'}</p>
          </div>
        )}

        {fase === 'revisar' && (
          <div data-fase className="mt-5 space-y-4">
            {[...estado.bloqueos.map((t) => ['bad', t]), ...estado.avisos.map((t) => ['warn', t])].map(([tipo, t]) => (
              <p key={t} className={cn('rounded-xl border p-3 text-sm', tipo === 'bad' ? 'border-bad/40 bg-bad/10 text-bad' : 'border-warn/40 bg-warn/10 text-warn')}>{t}</p>
            ))}

            <ul className="rounded-2xl border border-line bg-panel/60 px-4">
              {CAMPOS_MESA.map((c) => linea(c, `m.${c.k}`, mesa[c.k], (v) => cambiarMesa(c.k, v)))}
            </ul>

            {recibos.map((r, i) => (
              <div key={r.url ?? `r${i}`} className="rounded-2xl border border-line bg-panel/60 px-4 pt-2">
                <div className="flex items-center gap-3 py-1">
                  {r.archivo?.type.startsWith('image/') && (
                    <a href={r.url} target="_blank" rel="noreferrer"><img src={r.url} alt="Ver comprobante" className="h-10 w-10 rounded-lg object-cover" /></a>
                  )}
                  <span className="flex-1 font-display font-semibold">{recibos.length > 1 ? `Comprobante ${i + 1}` : 'Comprobante'}</span>
                  {recibos.length > 1 && <button className="min-h-11 px-1 text-sm text-mute hover:text-bad" onClick={() => quitarRecibo(i)}>Quitar</button>}
                </div>
                <ul>{CAMPOS_RECIBO.map((c) => linea(c, `${i}.${c.k}`, r[c.k], (v) => cambiarRecibo(i, c.k, v)))}</ul>
              </div>
            ))}

            {estado.pregunta && (
              <div className="rounded-2xl border border-warn/40 bg-warn/[0.06] p-4">
                <p className="font-semibold">Faltan {bs(evaluacion.falta - total)}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {[['parcial', 'Paga después'], ['comision', 'Comisión']].map(([v, t]) => (
                    <Button key={v} variant={tipoMenor === v ? 'primary' : 'ghost'} onClick={() => setTipoMenor(v)}>{t}</Button>
                  ))}
                </div>
              </div>
            )}

            <div className="sticky bottom-0 -mx-4 flex gap-2 bg-night/90 px-4 pb-4 pt-3 backdrop-blur-md sm:-mx-6 sm:px-6">
              <Button variant="ghost" onClick={() => setFase('entrada')}>Volver</Button>
              <Button className="flex-1" disabled={!puedeGuardar} onClick={() => guardarYa(mesa, recibos, evaluacion, tipoMenor)}>
                {estado.avisos.length && puedeGuardar ? 'Guardar igual' : 'Guardar'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
