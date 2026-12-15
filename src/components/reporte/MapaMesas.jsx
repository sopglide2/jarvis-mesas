import { Fragment, useRef, useState } from 'react'
import { asset } from '@/lib/asset'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'
import { cn } from '@/lib/cn'
import { bs } from '@/lib/formato'
import { Button } from '@/components/ui'

const IMG = { Pacha: 'pacha', Lounge: 'lounge', Parrales: 'parrales' }
const imgDe = (nombre) => asset(`img/${IMG[nombre] ?? 'cholet'}.webp`)

function Mesa({ m, activa, onClick }) {
  const avance = m.estado === 'parcial' && m.pagado + m.falta > 0 ? m.pagado / (m.pagado + m.falta) : 0
  return (
    <button
      onClick={onClick}
      aria-pressed={activa}
      aria-label={`Mesa ${m.numero}: ${m.estado === 'libre' ? 'libre' : m.estado === 'vendido' ? 'vendida' : `falta ${bs(m.falta)}`}`}
      className={cn(
        'tabular relative grid aspect-square min-h-11 place-items-center overflow-hidden rounded-lg font-display text-[15px] font-semibold transition-[transform,box-shadow] duration-200 active:scale-95',
        m.estado === 'vendido' && 'bg-gold text-night shadow-[0_6px_18px_-8px_rgb(201_168_76/0.9)]',
        m.estado === 'parcial' && 'border border-gold/60 bg-panel-2 text-gold-soft',
        m.estado === 'libre' && 'border border-line bg-white/[0.02] text-mute/70',
        activa && 'ring-2 ring-ink ring-offset-2 ring-offset-night',
      )}
    >
      {m.estado === 'parcial' && (
        <span aria-hidden className="absolute inset-x-0 bottom-0 bg-gold/25" style={{ height: `${Math.round(avance * 100)}%` }} />
      )}
      <span className="relative">{m.numero}</span>
    </button>
  )
}

function Detalle({ area, m, onEditar }) {
  const ref = useRef(null)
  useGSAP(() => {
    if (prefersReducedMotion()) return
    gsap.from(ref.current, { y: -6, opacity: 0, duration: 0.35, ease: 'power2.out' })
  }, { dependencies: [area.id, m.numero], scope: ref })

  return (
    <div ref={ref} className="mt-3 rounded-xl border border-line bg-night/60 p-4 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-display font-semibold">{area.nombre} {m.numero}</span>
        <span className={cn('font-medium', m.estado === 'vendido' ? 'text-ok' : m.estado === 'parcial' ? 'text-warn' : 'text-mute')}>
          {m.estado === 'vendido' ? 'Pagada completa' : m.estado === 'parcial' ? `Falta ${bs(m.falta)}` : 'Libre'}
        </span>
      </div>
      {m.estado !== 'libre' && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
          <dt className="text-mute">Cliente</dt><dd className="truncate text-right">{m.cliente || 'Sin nombre'}</dd>
          <dt className="text-mute">Combo</dt><dd className="truncate text-right">{m.combo || 'Sin combo'}</dd>
          <dt className="text-mute">Pagado</dt>
          <dd className="tabular text-right">{bs(m.pagado)}{m.pagos > 1 && <span className="text-mute"> en {m.pagos} pagos</span>}</dd>
          {m.comision > 0 && (<><dt className="text-mute">Comisión</dt><dd className="tabular text-right">{bs(m.comision)}</dd></>)}
          {m.cuentas?.map((x) => (
            <Fragment key={x.nombre}><dt className="text-mute">Cuenta</dt><dd className="truncate text-right"><span className="font-medium text-gold">{x.nombre}</span>{m.cuentas.length > 1 && <span className="tabular text-mute"> · {bs(x.monto)}</span>}</dd></Fragment>
          ))}
        </dl>
      )}
      {m.estado !== 'libre' && onEditar && (
        <Button variant="ghost" className="mt-3 w-full" onClick={() => onEditar(area, m.numero)}>Editar</Button>
      )}
    </div>
  )
}

/** Mapa de mesas de la noche: cada área con sus mesas vendidas, a medio pagar y libres. */
export default function MapaMesas({ mapa, onEditar }) {
  const [sel, setSel] = useState(null) // { areaId, numero }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {mapa.map(({ area, mesas, vendidas, completas }) => {
        const elegida = sel?.areaId === area.id ? mesas.find((m) => m.numero === sel.numero) : null
        return (
          <section key={area.id} className="rounded-2xl border border-line bg-panel/70 p-4 shadow-[0_20px_50px_-24px_rgb(0_0_0/0.8)] sm:p-5">
            <header className="flex items-center gap-3">
              <img src={imgDe(area.nombre)} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover opacity-90" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-lg font-semibold leading-tight">{area.nombre}</h3>
                <p className="tabular text-sm text-mute">
                  {vendidas} de {mesas.length} vendidas
                  {vendidas > completas && <span className="text-warn"> · {vendidas - completas} por completar</span>}
                </p>
              </div>
              <span className="tabular font-display text-2xl font-semibold text-gold">{vendidas}</span>
            </header>
            <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-6">
              {mesas.map((m) => (
                <Mesa
                  key={m.numero}
                  m={m}
                  activa={elegida?.numero === m.numero}
                  onClick={() => setSel(elegida?.numero === m.numero ? null : { areaId: area.id, numero: m.numero })}
                />
              ))}
            </div>
            {elegida && <Detalle area={area} m={elegida} onEditar={onEditar} />}
          </section>
        )
      })}
    </div>
  )
}
