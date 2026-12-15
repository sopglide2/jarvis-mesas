import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'
import { supabase } from '@/lib/supabase'
import { bs } from '@/lib/formato'
import { cn } from '@/lib/cn'

// Corregir una mesa ya guardada: nombre, mesa, combo y cada pago (monto,
// comisión, cuenta) o borrar un pago. Los cambios llegan en vivo al cuadre.

const c = (v) => Math.round(Number(v || 0) * 100)
const campo = 'h-11 w-full min-w-0 rounded-xl border border-line bg-night/60 px-3 text-[16px] outline-none focus:border-gold'

function Foto({ ruta }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!ruta) return
    let vivo = true
    supabase.storage.from('comprobantes').createSignedUrl(ruta, 3600).then(({ data }) => vivo && setUrl(data?.signedUrl ?? null))
    return () => { vivo = false }
  }, [ruta])
  if (!ruta) return <span className="grid h-16 w-12 shrink-0 place-items-center rounded-lg border border-line text-[10px] text-mute">Sin foto</span>
  return (
    <a href={url ?? undefined} target="_blank" rel="noreferrer" className="block h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-line bg-white/5">
      {url && (ruta.endsWith('.pdf')
        ? <span className="grid h-full place-items-center text-[10px] font-semibold text-mute">PDF</span>
        : <img src={url} alt="Comprobante" className="h-full w-full object-cover" />)}
    </a>
  )
}

export default function EditarMesa({ area, numero, pagos, areas, combos, cuentas, alCerrar }) {
  const raiz = useRef(null)
  const primero = pagos[0] ?? {}
  const [mesa, setMesa] = useState({ area_id: area.id, mesa: numero, cliente: primero.cliente ?? '', combo_id: pagos.find((p) => p.combo_id != null)?.combo_id ?? '' })
  const [filas, setFilas] = useState(() => pagos.map((p) => ({ id: p.id, monto: p.monto, comision: p.comision ?? 0, cuenta_id: p.cuenta_id ?? '', foto_path: p.foto_path, borrar: false })))
  const [estado, setEstado] = useState(null) // guardando | error texto
  const [error, setError] = useState(null)

  useGSAP(() => {
    if (prefersReducedMotion()) return
    gsap.from('[data-panel]', { y: 24, opacity: 0, duration: 0.45, ease: 'expo.out' })
  }, { scope: raiz })

  useEffect(() => {
    const f = (e) => e.key === 'Escape' && alCerrar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [alCerrar])

  const combo = combos.find((x) => x.id === Number(mesa.combo_id)) ?? null
  const quedan = filas.filter((f) => !f.borrar)
  const pagado = quedan.reduce((s, f) => s + c(f.monto) + c(f.comision), 0)
  const completo = !combo || pagado >= c(combo.precio)
  const areaSel = areas.find((a) => a.id === Number(mesa.area_id)) ?? area
  const cambiarFila = (id, k, v) => setFilas((fs) => fs.map((f) => (f.id === id ? { ...f, [k]: v } : f)))

  async function guardar() {
    setError(null)
    setEstado('guardando')
    try {
      for (const f of filas.filter((x) => x.borrar)) {
        const { error: e } = await supabase.from('pagos').delete().eq('id', f.id)
        if (e) throw e
      }
      for (const f of quedan) {
        const { error: e } = await supabase.from('pagos').update({
          area_id: Number(mesa.area_id),
          mesa: Number(mesa.mesa),
          cliente: mesa.cliente.trim() || null,
          combo_id: combo?.id ?? null,
          precio_combo: combo ? Number(combo.precio) : null,
          monto: Number(f.monto) || 0,
          comision: Number(f.comision) || 0,
          cuenta_id: f.cuenta_id === '' ? null : Number(f.cuenta_id),
          cierre: completo ? 'completo' : 'parcial',
        }).eq('id', f.id)
        if (e) throw e
      }
      alCerrar()
    } catch (e) {
      setError(e.message)
      setEstado(null)
    }
  }

  return (
    <div ref={raiz} className="fixed inset-0 z-50 overflow-y-auto bg-night/95 backdrop-blur-xl" data-lenis-prevent role="dialog" aria-modal="true" aria-label="Editar mesa">
      <div data-panel className="mx-auto max-w-xl px-4 pb-10 pt-5 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Editar {area.nombre} {numero}</h2>
          <Button variant="ghost" className="px-3.5" onClick={alCerrar} disabled={estado === 'guardando'}>Cerrar</Button>
        </div>
        {error && <p className="mt-4 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}

        <div className="mt-5 space-y-3 rounded-2xl border border-line bg-panel/70 p-4">
          <label className="block text-sm text-mute">Cliente
            <input className={cn(campo, 'mt-1 text-ink')} value={mesa.cliente} onChange={(e) => setMesa({ ...mesa, cliente: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-mute">Área
              <select className={cn(campo, 'mt-1 text-ink')} value={mesa.area_id} onChange={(e) => setMesa({ ...mesa, area_id: e.target.value })}>
                {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
            </label>
            <label className="block text-sm text-mute">Mesa
              <input type="number" inputMode="numeric" min={1} max={areaSel.mesas} className={cn(campo, 'tabular mt-1 text-ink')} value={mesa.mesa} onChange={(e) => setMesa({ ...mesa, mesa: e.target.value })} />
            </label>
          </div>
          <label className="block text-sm text-mute">Combo
            <select className={cn(campo, 'mt-1 text-ink')} value={mesa.combo_id} onChange={(e) => setMesa({ ...mesa, combo_id: e.target.value })}>
              <option value="">Sin combo</option>
              {combos.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {bs(x.precio)}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-4 space-y-3">
          {filas.map((f, i) => (
            <div key={f.id} className={cn('rounded-2xl border border-line bg-panel/70 p-4', f.borrar && 'opacity-40')}>
              <div className="flex items-center gap-3">
                <Foto ruta={f.foto_path} />
                <span className="flex-1 font-display font-semibold">{filas.length > 1 ? `Pago ${i + 1}` : 'Pago'}</span>
                <button type="button" className={cn('min-h-11 px-2 text-sm', f.borrar ? 'text-ink' : 'text-mute hover:text-bad')}
                  onClick={() => cambiarFila(f.id, 'borrar', !f.borrar)}>{f.borrar ? 'Deshacer' : 'Borrar'}</button>
              </div>
              {!f.borrar && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="block text-sm text-mute">Monto
                    <input type="number" inputMode="decimal" min={0} className={cn(campo, 'tabular mt-1 text-ink')} value={f.monto} onChange={(e) => cambiarFila(f.id, 'monto', e.target.value)} />
                  </label>
                  <label className="block text-sm text-mute">Comisión
                    <input type="number" inputMode="decimal" min={0} className={cn(campo, 'tabular mt-1 text-ink')} value={f.comision} onChange={(e) => cambiarFila(f.id, 'comision', e.target.value)} />
                  </label>
                  <label className="col-span-2 block text-sm text-mute">Cuenta
                    <select className={cn(campo, 'mt-1 text-ink')} value={f.cuenta_id} onChange={(e) => cambiarFila(f.id, 'cuenta_id', e.target.value)}>
                      <option value="">Sin cuenta</option>
                      {cuentas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                    </select>
                  </label>
                </div>
              )}
            </div>
          ))}
        </div>

        <p className={cn('tabular mt-4 text-sm', completo ? 'text-ok' : 'text-warn')}>
          {bs(pagado / 100)}{combo ? ` de ${bs(combo.precio)}` : ''} · {completo ? 'Pagada' : `Falta ${bs((c(combo.precio) - pagado) / 100)}`}
        </p>
        <Button className="mt-3 h-14 w-full text-base" onClick={guardar} disabled={estado === 'guardando'}>
          {estado === 'guardando' ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>
    </div>
  )
}
