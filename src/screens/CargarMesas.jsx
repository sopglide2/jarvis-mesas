import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'
import { cn } from '@/lib/cn'
import { bs } from '@/lib/formato'
import { nocheLegible } from '@/lib/noche'
import { leerComprobante } from '@/lib/lectura/comprobante'
import { extraerTexto } from '@/lib/lectura/extraer'
import { buscarRepetido, guardarPagos } from '@/lib/pagos'
import { armarFilas, evaluarPago, sumarMontos } from '@/lib/registro'
import { claveMesa, combosDelMensaje, cuentaDelTexto, datosMesa, dividirMonto, mesasDelMensaje, repetidosEnLote, revisarMesa } from '@/lib/lote'

// Todas las mesas en una página: se pega texto y comprobantes en cada una,
// cada mesa muestra al instante combo y cuánto entró; "Calcular todo" revisa y guarda todo junto.


// Lo leído de cada comprobante (por archivo). Vive fuera del componente para no
// perderse al cerrar la pantalla.
const leidos = new WeakMap()

const esArchivo = (f) => f && (f.type?.startsWith('image/') || f.type === 'application/pdf')

// Safari a veces entrega la foto sin tipo: se le pone el que dice el portapapeles
function conTipo(f, tipo) {
  if (!f || f.type || !tipo) return f
  return new File([f], f.name || `foto.${tipo.split('/')[1] || 'png'}`, { type: tipo })
}

// Fotos que vienen dentro del HTML pegado (<img src="data:...">)
function fotosDelHtml(html) {
  const out = []
  for (const [, src] of html.matchAll(/<img[^>]+src="(data:image\/[^"]+)"/gi)) {
    const [cab, datos] = src.split(',')
    const tipo = cab.slice(5).split(';')[0]
    try {
      const bin = atob(datos)
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
      out.push(new File([bytes], `foto.${tipo.split('/')[1]}`, { type: tipo }))
    } catch { /* no es una foto válida */ }
  }
  return out
}

/** Archivos y texto que vienen en un pegado o al soltar algo arrastrado. */
function deTransferencia(dt) {
  const archivos = [...(dt?.items ?? [])].filter((i) => i.kind === 'file').map((i) => conTipo(i.getAsFile(), i.type)).filter(esArchivo)
  if (!archivos.length) archivos.push(...[...(dt?.files ?? [])].filter(esArchivo))
  if (!archivos.length) archivos.push(...fotosDelHtml(dt?.getData?.('text/html') ?? ''))
  return { archivos, texto: dt?.getData?.('text/plain') ?? '' }
}

/** Lee la foto del portapapeles con el botón (en el iPad sale "Pegar"). */
export async function fotosDelPortapapeles() {
  if (!navigator.clipboard?.read) return []
  const items = await navigator.clipboard.read()
  const out = []
  for (const it of items) {
    const tipo = it.types.find((t) => t.startsWith('image/') || t === 'application/pdf')
    if (!tipo) continue
    const blob = await it.getType(tipo)
    out.push(new File([blob], `foto.${tipo.split('/')[1]}`, { type: tipo }))
  }
  return out
}

async function leerArchivo(archivo, cuentas) {
  const { texto } = await extraerTexto(archivo)
  const c = leerComprobante(texto, { cuentas })
  return {
    monto: c?.monto ?? '', cuenta: c?.cuenta ?? null, cuenta_leida: c?.cuenta_leida ?? null,
    fecha: c?.fecha ?? null, operacion: c?.operacion ?? '', pagador: c?.pagador ?? '', banco_origen: c?.banco_origen ?? '',
  }
}

function Miniatura({ archivo, onQuitar }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!archivo.type.startsWith('image/')) return
    const u = URL.createObjectURL(archivo)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [archivo])
  return (
    <span className="relative block h-16 w-12 shrink-0">
      {url
        ? <img src={url} alt="" className="h-full w-full rounded-lg border border-line object-cover" />
        : <span className="grid h-full w-full place-items-center rounded-lg border border-line bg-white/5 text-[10px] font-semibold text-mute">PDF</span>}
      {onQuitar && (
        <button type="button" aria-label="Quitar" onClick={onQuitar}
          className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-night text-xs text-mute ring-1 ring-line hover:text-bad">✕</button>
      )}
    </span>
  )
}

/** Resumen de una mesa apenas se pega: combo, cuánto entró y si cuadra. */
function resumir({ mesa, rev, recibos = [], tipoMenor, leyendo, sinFoto }) {
  if (leyendo) return { tono: 'mute', texto: 'Leyendo…' }
  const combo = mesa.combo?.nombre ?? 'Sin combo'
  const entro = bs(rev.total)
  const cuenta = [...new Set(recibos.map((r) => r.cuenta?.nombre).filter(Boolean))].join(' + ')
  if (sinFoto) return { tono: 'warn', texto: 'Falta la foto' }
  if (rev.bloqueos.length) return { tono: 'bad', combo, entro, cuenta, texto: 'Repetido' }
  if (rev.faltan.some((f) => f.endsWith('.monto'))) return { tono: 'warn', combo, entro, cuenta, texto: 'No leí el monto' }
  if (rev.faltan.some((f) => f.endsWith('.cuenta'))) return { tono: 'warn', combo, entro, cuenta, texto: '¿A qué cuenta?', pideCuenta: true }
  const { caso, falta } = rev.evaluacion
  if (caso === 'menor') {
    const dif = bs(falta - rev.total)
    if (tipoMenor === 'comision') return { tono: 'ok', combo, entro, cuenta, texto: `Comisión ${dif}`, pregunta: true }
    if (tipoMenor === 'parcial') return { tono: 'ok', combo, entro, cuenta, texto: `Paga después ${dif}`, pregunta: true }
    return { tono: 'warn', combo, entro, cuenta, texto: `Faltan ${dif}`, pregunta: true }
  }
  if (caso === 'mayor') return { tono: 'warn', combo, entro, cuenta, texto: `Sobran ${bs(rev.total - falta)}` }
  if (caso === 'ya-cerrada') return { tono: 'warn', combo, entro, cuenta, texto: 'Ya estaba pagada' }
  if (rev.avisos.length) return { tono: 'warn', combo, entro, cuenta, texto: rev.avisos[0] }
  return { tono: 'ok', combo, entro, cuenta, texto: caso === 'exacto' ? 'Cuadra' : '' }
}

/** Una mesa de la lista: una sola caja donde se pega texto y foto. */
function FilaMesa({ area, m, valor, alCambiar, resumen, cuentas }) {
  const lleno = !!(valor?.texto?.trim() || valor?.archivos?.length)
  const agregar = ({ archivos = [], texto = '' }) =>
    alCambiar((v = { texto: '', archivos: [] }) => ({
      texto: texto ? `${v.texto}${v.texto && !v.texto.endsWith('\n') ? '\n' : ''}${texto}` : v.texto,
      archivos: [...v.archivos, ...archivos],
    }))
  const [aviso, setAviso] = useState('')
  const pegarFoto = async () => {
    setAviso('')
    try {
      const archivos = await fotosDelPortapapeles()
      if (archivos.length) agregar({ archivos })
      else setAviso('No hay foto copiada. En WhatsApp copia solo la foto.')
    } catch {
      setAviso('No se pudo pegar. Mantén presionada la caja y toca Pegar.')
    }
  }

  if (m.estado === 'vendido') {
    return (
      <li className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 opacity-50">
        <span className="tabular w-8 font-display font-semibold">{m.numero}</span>
        <span className="text-sm text-ok">Pagada</span>
        <span className="truncate text-sm text-mute">{m.cliente}</span>
      </li>
    )
  }

  const tono = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad', mute: 'text-mute' }

  // Mesa que se llena sola porque el mensaje de otra la nombra ("lounge 9 y 10")
  if (!lleno && resumen?.vinculo) {
    return (
      <li className={cn('flex min-h-11 items-center gap-3 rounded-2xl border bg-panel/70 px-3 py-2.5', resumen.tono === 'ok' ? 'border-ok/40' : 'border-gold/45')}>
        <span className="tabular w-8 shrink-0 font-display text-xl font-bold sm:w-[52px] sm:text-2xl">{m.numero}</span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="tabular font-semibold">{resumen.entro ?? ''}</span>
          <span className="text-mute"> {resumen.combo ? `· ${resumen.combo} ` : ''}· con {resumen.vinculo}</span>
        </span>
        {resumen.texto && <span className={cn('shrink-0 text-sm', tono[resumen.tono])}>{resumen.tono === 'ok' ? '✓' : resumen.texto}</span>}
      </li>
    )
  }

  return (
    <li
      className={cn('flex gap-3 rounded-2xl border bg-panel/70 p-2.5 transition-colors sm:p-3',
        !lleno ? 'border-line' : resumen?.tono === 'ok' ? 'border-ok/40' : resumen?.tono === 'bad' ? 'border-bad/40' : 'border-gold/45')}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); agregar(deTransferencia(e.dataTransfer)) }}
    >
      <div className="flex w-11 shrink-0 flex-col justify-center sm:w-16">
        <span className="tabular font-display text-xl font-bold leading-none sm:text-2xl">{m.numero}</span>
        {m.estado === 'parcial' && <span className="tabular mt-1 text-[11px] text-warn">Falta {bs(m.falta)}</span>}
      </div>
      <div className={cn('min-w-0 flex-1 rounded-xl border p-2', lleno ? 'border-line bg-night/50' : 'border-dashed border-white/15')}>
        <textarea
          value={valor?.texto ?? ''}
          rows={lleno ? Math.min(3, Math.max(1, (valor?.texto ?? '').split('\n').length)) : 1}
          aria-label={`${area.nombre} ${m.numero}`}
          placeholder="Pega aquí texto y foto"
          onChange={(e) => { const texto = e.target.value; alCambiar((v = { archivos: [] }) => ({ ...v, texto })) }}
          onPaste={(e) => {
            const r = deTransferencia(e.clipboardData)
            if (!r.archivos.length) return
            e.preventDefault()
            agregar(r)
          }}
          className="block w-full resize-none bg-transparent px-1 text-[16px] leading-snug outline-none placeholder:text-mute/60"
        />
        {lleno && (
          <>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {valor?.archivos?.map((a, i) => (
                <Miniatura key={`${a.name}-${a.size}-${i}`} archivo={a}
                  onQuitar={() => alCambiar((v) => ({ ...v, archivos: v.archivos.filter((_, j) => j !== i) }))} />
              ))}
              <button type="button" aria-label="Borrar" onClick={() => alCambiar(() => null)}
                className="ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-lg text-mute hover:text-bad">✕</button>
            </div>
            {resumen && (
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2 border-t border-line px-1 pt-2 text-sm">
                {resumen.mesas && <span className="basis-full text-xs font-semibold text-gold">{resumen.mesas}</span>}
                {resumen.combo && <span className="tabular font-display text-base font-semibold">{resumen.entro}</span>}
                {resumen.combo && <span className="text-mute">{resumen.combo}</span>}
                {resumen.texto && <span className={cn('ml-auto', tono[resumen.tono])}>{resumen.tono === 'ok' ? `✓ ${resumen.texto}` : resumen.texto}</span>}
                {resumen.cuenta && <span className="basis-full text-xs text-mute">→ {resumen.cuenta}</span>}
              </div>
            )}
            {!valor?.archivos?.length && (
              <Button variant="ghost" className="mt-2 w-full text-[14px]" onClick={pegarFoto}>Pegar foto</Button>
            )}
            {aviso && <p className="mt-1 px-1 text-xs text-warn">{aviso}</p>}
            {!valor?.archivos?.length && (
              <div className="mt-2">
                <p className="px-1 text-xs text-mute">Sin comprobante · pagó completo en</p>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {cuentas.map((c) => (
                    <Button key={c.id} variant={(valor?.cuentaManual !== undefined ? valor.cuentaManual : resumen?.cuentaId) === c.id ? 'primary' : 'ghost'} className="px-2 text-[13px]"
                      onClick={() => alCambiar((x) => ({ ...x, cuentaManual: (x.cuentaManual !== undefined ? x.cuentaManual : resumen?.cuentaId) === c.id ? null : c.id }))}>{c.nombre}</Button>
                  ))}
                </div>
              </div>
            )}
            {resumen?.pideMonto && (
              <input type="number" inputMode="decimal" min={0} placeholder="Bs. pagado" aria-label="Monto pagado"
                value={valor?.montoManual ?? ''} onChange={(e) => { const montoManual = e.target.value; alCambiar((x) => ({ ...x, montoManual })) }}
                className="tabular mt-2 h-11 w-full rounded-xl border border-line bg-night/60 px-3 text-[16px] outline-none focus:border-gold" />
            )}
            {valor?.archivos?.length > 0 && (resumen?.pideCuenta || valor?.cuentaFoto != null) && (
              <div className="mt-2 grid grid-cols-3 gap-2">
                {cuentas.map((c) => (
                  <Button key={c.id} variant={valor?.cuentaFoto === c.id ? 'primary' : 'ghost'} className="px-2 text-[13px]"
                    onClick={() => alCambiar((x) => ({ ...x, cuentaFoto: x.cuentaFoto === c.id ? null : c.id }))}>{c.nombre}</Button>
                ))}
              </div>
            )}
            {resumen?.pregunta && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[['parcial', 'Paga después'], ['comision', 'Comisión']].map(([v, t]) => (
                  <Button key={v} variant={valor?.tipoMenor === v ? 'primary' : 'ghost'}
                    onClick={() => alCambiar((x) => ({ ...x, tipoMenor: x.tipoMenor === v ? null : v }))}>{t}</Button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </li>
  )
}

export default function CargarMesas({ noche, areas, combos, cuentas, combosPorId, pagos, mapa, lote, setLote, alCerrar }) {
  const raiz = useRef(null)
  const [fase, setFase] = useState('pegar') // pegar | leyendo | resultado | guardando
  const [avance, setAvance] = useState('')
  const [resultados, setResultados] = useState([])
  const [guardado, setGuardado] = useState(null) // { mesas, monto }
  const [error, setError] = useState(null)
  const [, setVersion] = useState(0) // se sube cuando termina de leer un comprobante
  const ocupadoLeyendo = useRef(false)

  useGSAP(() => {
    raiz.current?.scrollTo?.({ top: 0 })
    if (prefersReducedMotion()) return
    gsap.from('[data-fase] > *', { y: 14, opacity: 0, duration: 0.5, ease: 'expo.out', stagger: 0.03 })
  }, { scope: raiz, dependencies: [fase] })

  useEffect(() => {
    const f = (e) => e.key === 'Escape' && fase !== 'leyendo' && fase !== 'guardando' && alCerrar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [fase, alCerrar])

  // Apenas se pega una foto, se lee (de a una, en orden).
  const pendientes = Object.values(lote).flatMap((v) => v?.archivos ?? []).filter((a) => !leidos.has(a))
  useEffect(() => {
    if (ocupadoLeyendo.current || !pendientes.length || fase !== 'pegar') return
    const archivo = pendientes[0]
    ocupadoLeyendo.current = true
    leerArchivo(archivo, cuentas)
      .catch(() => ({ monto: '', cuenta: null, operacion: '' }))
      .then((r) => { leidos.set(archivo, r); ocupadoLeyendo.current = false; setVersion((n) => n + 1) })
  })

  const llenas = Object.entries(lote).filter(([, v]) => v && (v.texto?.trim() || v.archivos?.length))
  const cambiar = (clave) => (fn) => setLote((l) => {
    const nuevo = fn(l[clave])
    const sig = { ...l }
    if (nuevo) sig[clave] = nuevo
    else delete sig[clave]
    return sig
  })

  const previosDe = (areaId, numero) => pagos.filter((p) => p.area_id === areaId && p.mesa === numero)
  const areaPorId = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas])

  /** Cuenta de una mesa sin foto: la que se tocó, o "pagado en parthium" del mensaje. */
  const cuentaSinFoto = (v) => {
    if (v.cuentaManual === null) return null
    if (v.cuentaManual != null) return cuentas.find((c) => c.id === v.cuentaManual) ?? null
    return cuentaDelTexto(v.texto, cuentas)
  }
  const comboPrevioDe = (areaId, numero) => {
    const id = previosDe(areaId, numero).find((p) => p.combo_id != null)?.combo_id
    return id != null ? combosPorId.get(id) ?? null : null
  }
  const sinComprobante = (monto, cuenta) => ({ monto: monto || '', cuenta, cuenta_leida: 'sin comprobante', operacion: '', archivo: null })

  /**
   * Mesas armadas con lo pegado y lo ya leído (recibos null si falta leer alguno).
   * Si el mensaje dice "lounge 9 y 10", devuelve las dos mesas con el monto repartido.
   */
  function armarMesa(clave, v) {
    const [areaId, numero] = clave.split('|').map(Number)
    const area = areaPorId.get(areaId)
    if (!area) return []
    const archivos = v.archivos ?? []
    // Si no se leyó la cuenta del comprobante (por ejemplo MAMA), vale la que se toque en la mesa
    const cuentaFoto = v.cuentaFoto != null ? cuentas.find((c) => c.id === v.cuentaFoto) ?? null : null
    const leido = archivos.every((a) => leidos.has(a))
      ? archivos.map((a) => { const r = leidos.get(a); return { ...r, archivo: a, cuenta: r.cuenta ?? cuentaFoto, cuenta_leida: r.cuenta ? r.cuenta_leida : cuentaFoto ? `${cuentaFoto.nombre} (elegida)` : r.cuenta_leida } })
      : null
    const cuenta = !archivos.length ? cuentaSinFoto(v) : null

    const varias = mesasDelMensaje(v.texto, areas)
    if (varias && varias.area.id === areaId && varias.numeros.includes(numero)) {
      const { mesa: base } = datosMesa({ area, numero, texto: v.texto, combos, areas })
      const cs = combosDelMensaje(v.texto, combos, areas)
      const mesas = varias.numeros.map((n, i) => ({ area, mesa: n, cliente: base.cliente, combo: comboPrevioDe(areaId, n) ?? cs[i] ?? cs[0] ?? null }))
      const previos = mesas.map((m) => previosDe(areaId, m.mesa))
      const faltas = mesas.map((m, i) => evaluarPago({ monto: 0, combo: m.combo, pagosPrevios: previos[i], combosPorId }).falta)
      const recibos = cuenta ? [sinComprobante(faltas.reduce((s, x) => s + x, 0), cuenta)] : leido
      return mesas.map((m, i) => ({
        clave: claveMesa(areaId, m.mesa), grupo: clave, mesa: m, otra: null, previos: previos[i], mensaje: v.texto, cuentaId: cuenta?.id,
        recibos: recibos && recibos.map((r) => ({ ...r, monto: r.monto === '' ? '' : dividirMonto(r.monto, faltas)[i], operacion: i === 0 ? r.operacion : '' })),
      }))
    }

    const previos = previosDe(areaId, numero)
    const { mesa, otra } = datosMesa({
      area, numero, texto: v.texto, combos, areas, monto: leido ? sumarMontos(leido) : 0, comboPrevio: comboPrevioDe(areaId, numero),
    })
    // Sin comprobante: "pagó completo" en esa cuenta, por lo que falta del combo
    if (cuenta) {
      const { falta } = evaluarPago({ monto: 0, combo: mesa.combo, pagosPrevios: previos, combosPorId })
      // Combo que no está en la lista: vale el monto escrito en la mesa
      const monto = mesa.combo ? falta : Number(v.montoManual) || 0
      return [{ clave, mesa, otra, previos, mensaje: v.texto, cuentaId: cuenta.id, pideMonto: !mesa.combo, recibos: [sinComprobante(monto, cuenta)] }]
    }
    return [{ clave, mesa, otra, recibos: leido, previos, mensaje: v.texto }]
  }

  // Resumen de cada mesa pegada, al instante
  const armadas = llenas.flatMap(([k, v]) => armarMesa(k, v))
  const repLote = repetidosEnLote(armadas.filter((a) => a.recibos).map((a) => ({ clave: a.clave, recibos: a.recibos })))
  const resumenDe = (a) => {
    if (!a.recibos) return { ...resumir({ leyendo: true }), cuentaId: a.cuentaId }
    const rev = revisarMesa({ clave: a.clave, mesa: a.mesa, recibos: a.recibos, pagosPrevios: a.previos, combosPorId, repetidos: repLote, otra: a.otra })
    const r = resumir({ mesa: a.mesa, rev, recibos: a.recibos, tipoMenor: lote[a.grupo ?? a.clave]?.tipoMenor, sinFoto: !a.recibos.length })
    if (a.recibos.length && !a.recibos[0].archivo) {
      r.cuenta = `${r.cuenta} · sin comprobante`
      if (!a.mesa.combo && !(a.recibos[0].monto > 0)) Object.assign(r, { tono: 'warn', texto: '¿Cuánto pagó?' })
    }
    return { ...r, cuentaId: a.cuentaId, pideMonto: a.pideMonto, rev }
  }
  const resumenes = {}
  for (const a of armadas.filter((x) => !x.grupo)) resumenes[a.clave] = resumenDe(a)
  // Varias mesas con un comprobante: la mesa donde se pegó muestra el total; las otras, su parte
  const grupos = new Map()
  for (const a of armadas.filter((x) => x.grupo)) grupos.set(a.grupo, [...(grupos.get(a.grupo) ?? []), a])
  for (const [grupo, miembros] of grupos) {
    const rs = miembros.map(resumenDe)
    const etiqueta = `${miembros[0].mesa.area.nombre} ${miembros.map((m) => m.mesa.mesa).join(' y ')}`
    miembros.forEach((m, i) => { if (m.clave !== grupo && !lote[m.clave]) resumenes[m.clave] = { ...rs[i], vinculo: etiqueta } })
    if (rs.some((r) => r.texto === 'Leyendo…')) { resumenes[grupo] = { ...rs[0], vinculo: null }; continue }
    const nombres = miembros.map((m) => m.mesa.combo?.nombre ?? 'Sin combo')
    const combo = new Set(nombres).size === 1 ? `${nombres[0]} ×${nombres.length}` : nombres.join(' + ')
    const total = rs.reduce((s, r) => s + r.rev.total, 0)
    const malo = rs.find((r) => r.tono !== 'ok' && !r.pregunta)
    const faltan = rs.filter((r) => r.pregunta).reduce((s, r) => s + (r.rev.evaluacion.falta - r.rev.total), 0)
    const tipo = lote[grupo]?.tipoMenor
    let estado
    if (malo) estado = { tono: malo.tono, texto: malo.texto }
    else if (faltan > 0) estado = { tono: tipo ? 'ok' : 'warn', texto: `${tipo === 'comision' ? 'Comisión' : tipo === 'parcial' ? 'Paga después' : 'Faltan'} ${bs(faltan)}`, pregunta: true }
    else estado = { tono: 'ok', texto: `Cuadra · ${miembros.length} mesas` }
    resumenes[grupo] = { ...rs[0], ...estado, pregunta: !!estado.pregunta, combo, entro: bs(total), mesas: etiqueta }
  }

  async function calcular() {
    setError(null)
    setGuardado(null)
    setFase('leyendo')
    try {
      const faltan = llenas.flatMap(([, v]) => v.archivos ?? []).filter((a) => !leidos.has(a))
      for (let i = 0; i < faltan.length; i++) {
        setAvance(`Leyendo ${i + 1}/${faltan.length}`)
        leidos.set(faltan[i], await leerArchivo(faltan[i], cuentas))
      }
      const res = llenas.flatMap(([k, v]) => armarMesa(k, v))
        .map((a) => ({ ...a, enBase: {}, tipoMenor: lote[a.grupo ?? a.clave]?.tipoMenor ?? null, acepta: false }))
      setAvance('Revisando…')
      await Promise.all(res.map(async (r) => {
        await Promise.all(r.recibos.map(async (rc, i) => {
          if (!rc.operacion) return
          try { const p = await buscarRepetido(rc.operacion); if (p) r.enBase[i] = p } catch { /* se avisa al guardar */ }
        }))
      }))
      setResultados(res)
      setFase('resultado')
    } catch (e) {
      setError(`No pude leerlo: ${e.message}`)
      setFase('pegar')
    }
  }

  const repetidos = useMemo(() => repetidosEnLote(resultados), [resultados])
  const revisadas = resultados.map((r) => ({
    ...r,
    rev: revisarMesa({ clave: r.clave, mesa: r.mesa, recibos: r.recibos, pagosPrevios: r.previos, combosPorId, enBase: r.enBase, repetidos, otra: r.otra }),
  }))
  const listas = revisadas.filter((r) => r.rev.lista(r.tipoMenor, r.acepta))
  const totalListas = listas.reduce((s, r) => s + r.rev.total, 0)

  const editar = (clave, fn) => setResultados((rs) => rs.map((r) => (r.clave === clave ? fn(r) : r)))
  const editarRecibo = (clave, i, k, v) => editar(clave, (r) => ({ ...r, recibos: r.recibos.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }))
  const quitarRecibo = (clave, i) => editar(clave, (r) => {
    const enBase = Object.fromEntries(Object.entries(r.enBase).filter(([k]) => Number(k) !== i).map(([k, p]) => [Number(k) > i ? Number(k) - 1 : Number(k), p]))
    return { ...r, enBase, recibos: r.recibos.filter((_, j) => j !== i) }
  })

  async function guardarTodo() {
    setError(null)
    setFase('guardando')
    const hechas = []
    const fallos = []
    for (const r of listas) {
      try {
        await guardarPagos(
          armarFilas({ noche, mesa: r.mesa, recibos: r.recibos, evaluacion: r.rev.evaluacion, tipoMenor: r.tipoMenor, mensaje: r.mensaje }),
          r.recibos.map((x) => x.archivo),
        )
        hechas.push(r)
      } catch (e) {
        fallos.push(`${r.mesa.area.nombre} ${r.mesa.mesa}: ${e.message}`)
      }
    }
    const claves = new Set(hechas.map((r) => r.clave))
    setLote((l) => Object.fromEntries(Object.entries(l).filter(([k]) => !claves.has(k))))
    setResultados((rs) => rs.filter((r) => !claves.has(r.clave)))
    setGuardado({ mesas: hechas.length, monto: hechas.reduce((s, r) => s + r.rev.total, 0) })
    if (fallos.length) setError(fallos.join(' · '))
    setFase(resultados.length > hechas.length ? 'resultado' : 'pegar')
  }

  const ocupado = fase === 'leyendo' || fase === 'guardando'

  return (
    <div ref={raiz} className="fixed inset-0 z-50 overflow-y-auto bg-night/95 backdrop-blur-xl" data-lenis-prevent role="dialog" aria-modal="true" aria-label="Cargar mesas">
      <div className="mx-auto max-w-2xl px-3 pt-5 sm:px-6">
        <div className="flex items-center justify-between gap-3 px-1">
          <div>
            <p className="text-sm text-mute">{nocheLegible(noche)}</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">{fase === 'resultado' ? 'Resultado' : 'Cargar mesas'}</h2>
          </div>
          <Button variant="ghost" className="px-3.5" onClick={alCerrar} disabled={ocupado}>Cerrar</Button>
        </div>

        {error && <p className="mt-4 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
        {guardado?.mesas > 0 && (
          <p className="mt-4 flex items-center gap-3 rounded-xl border border-ok/30 bg-ok/[0.06] p-3 text-sm">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ok text-night">✓</span>
            <span className="tabular">Guardadas <b>{guardado.mesas}</b> {guardado.mesas === 1 ? 'mesa' : 'mesas'} · {bs(guardado.monto)}</span>
          </p>
        )}

        {fase === 'pegar' && (
          <div data-fase className="mt-4 space-y-6">
            {mapa.map(({ area, mesas }) => (
              <section key={area.id}>
                <h3 className="mb-2 px-1 font-display text-sm font-semibold uppercase tracking-[0.08em] text-mute">{area.nombre}</h3>
                <ul className="space-y-2">
                  {mesas.map((m) => {
                    const k = claveMesa(area.id, m.numero)
                    return <FilaMesa key={k} area={area} m={m} valor={lote[k]} alCambiar={cambiar(k)} resumen={resumenes[k]} cuentas={cuentas} />
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}

        {ocupado && (
          <div data-fase className="mt-20 grid place-items-center gap-3 text-center">
            <span className="h-3 w-3 animate-pulse rounded-full bg-gold" />
            <p className="tabular font-display text-lg font-semibold">{fase === 'guardando' ? 'Guardando…' : avance || 'Leyendo…'}</p>
          </div>
        )}

        {fase === 'resultado' && (
          <div data-fase className="mt-4 space-y-3">
            <p className="tabular px-1 font-display text-2xl font-bold tracking-tight">
              {listas.length} {listas.length === 1 ? 'mesa' : 'mesas'} · {bs(totalListas)}
            </p>
            {revisadas.map((r) => {
              const ok = r.rev.lista(r.tipoMenor, r.acepta)
              const malo = r.rev.bloqueos.length || r.rev.faltan.length
              return (
                <div key={r.clave} className={cn('rounded-2xl border bg-panel/60 p-3', ok ? 'border-line' : malo ? 'border-bad/40' : 'border-warn/40')}>
                  <div className="flex min-h-11 items-center gap-3">
                    <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-extrabold text-night', ok ? 'bg-ok' : malo ? 'bg-bad' : 'bg-warn')}>{ok ? '✓' : '!'}</span>
                    <span className="shrink-0 font-display font-semibold">{r.mesa.area.nombre} {r.mesa.mesa}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-mute">
                      {r.mesa.cliente || 'Sin nombre'}{r.recibos.length > 1 && ` · ${r.recibos.length} comprobantes`}
                    </span>
                    <span className={cn('tabular shrink-0', !ok && 'text-warn')}>{bs(r.rev.total)}</span>
                  </div>

                  {!ok && (
                    <div className="mt-2 space-y-2 border-t border-line pt-3 text-sm">
                      {[...r.rev.bloqueos, ...r.rev.avisos].map((t) => <p key={t} className={r.rev.bloqueos.includes(t) ? 'text-bad' : 'text-warn'}>{t}</p>)}
                      {r.rev.faltan.includes('comprobante') && <p className="text-bad">Falta el comprobante.</p>}
                      {r.recibos.map((x, i) => {
                        const faltaMonto = r.rev.faltan.includes(`${i}.monto`)
                        const faltaCuenta = r.rev.faltan.includes(`${i}.cuenta`)
                        const repetido = r.enBase[i] || repetidos.has(`${r.clave}|${i}`)
                        if (!faltaMonto && !faltaCuenta && !repetido) return null
                        return (
                          <div key={i} className="flex flex-wrap items-center gap-2">
                            {x.archivo && <Miniatura archivo={x.archivo} />}
                            {faltaMonto && (
                              <input type="number" inputMode="decimal" min={0} step="0.01" placeholder="Monto" aria-label="Monto"
                                value={x.monto ?? ''} onChange={(e) => editarRecibo(r.clave, i, 'monto', e.target.value)}
                                className="h-11 w-28 rounded-xl border border-line bg-night/60 px-3 text-[16px] outline-none focus:border-gold" />
                            )}
                            {faltaCuenta && (
                              <select aria-label="Cuenta" value={x.cuenta?.id ?? ''}
                                onChange={(e) => editarRecibo(r.clave, i, 'cuenta', cuentas.find((c) => c.id === Number(e.target.value)) ?? null)}
                                className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-night/60 px-3 text-[16px] outline-none focus:border-gold">
                                <option value="">Cuenta…</option>
                                {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                              </select>
                            )}
                            <button type="button" onClick={() => quitarRecibo(r.clave, i)} className="min-h-11 px-2 text-mute hover:text-bad">Quitar</button>
                          </div>
                        )
                      })}
                      {r.rev.pregunta && (
                        <div>
                          <p className="font-semibold">Faltan {bs(r.rev.evaluacion.falta - r.rev.total)}</p>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            {[['parcial', 'Paga después'], ['comision', 'Comisión']].map(([v, t]) => (
                              <Button key={v} variant={r.tipoMenor === v ? 'primary' : 'ghost'} onClick={() => editar(r.clave, (x) => ({ ...x, tipoMenor: v }))}>{t}</Button>
                            ))}
                          </div>
                        </div>
                      )}
                      {r.rev.avisos.length > 0 && !r.rev.bloqueos.length && (
                        <Button variant={r.acepta ? 'primary' : 'ghost'} className="w-full" onClick={() => editar(r.clave, (x) => ({ ...x, acepta: !x.acepta }))}>
                          Guardar igual
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {(fase === 'pegar' || fase === 'resultado') && (
          <div className="sticky bottom-0 -mx-3 mt-6 bg-gradient-to-t from-night via-night/95 to-transparent px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6 sm:-mx-6 sm:px-6">
            <div className="flex items-center gap-3">
              {fase === 'pegar' ? (
                <>
                  <span className="tabular w-24 shrink-0 text-sm text-mute">{llenas.length} {llenas.length === 1 ? 'mesa' : 'mesas'}</span>
                  <Button className="h-14 flex-1 text-base" disabled={!llenas.length} onClick={calcular}>Calcular todo</Button>
                </>
              ) : (
                <>
                  <Button variant="ghost" className="h-14" onClick={() => { setResultados([]); setFase('pegar') }}>Volver</Button>
                  <Button className="h-14 flex-1 text-base" disabled={!listas.length} onClick={guardarTodo}>
                    {listas.length < revisadas.length ? `Guardar ${listas.length} de ${revisadas.length}` : 'Guardar todo'}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
