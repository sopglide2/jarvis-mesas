import { useMemo, useState } from 'react'
import Header from '@/components/layout/Header.jsx'
import CargarMesas from '@/screens/CargarMesas.jsx'
import EditarMesa from '@/screens/EditarMesa.jsx'
import { CountUp, Reveal, ShinyText, SplitText, SpotlightCard } from '@/components/ui'
import useDatosNoche from '@/hooks/useDatosNoche'
import { reporteNoche, totalesNoche } from '@/lib/calculos'
import MapaMesas from '@/components/reporte/MapaMesas.jsx'
import Reporte from '@/components/reporte/Reporte.jsx'
import { nocheLegible, proximoSabado, isoLocal } from '@/lib/noche'
import { cn } from '@/lib/cn'

const moverSemana = (iso, dias) => {
  const [y, m, d] = iso.split('-').map(Number)
  return isoLocal(new Date(y, m - 1, d + dias))
}

export default function Inicio() {
  const [noche, setNoche] = useState(proximoSabado)
  const [nuevo, setNuevo] = useState(false)
  const [editando, setEditando] = useState(null) // { area, numero }
  const [lote, setLote] = useState({}) // lo pegado en cada mesa; se mantiene al cerrar
  const { areas, combos, cuentas, combosPorId, pagos, estado, error } = useDatosNoche(noche)
  const t = useMemo(() => totalesNoche(pagos, combosPorId), [pagos, combosPorId])
  const totalMesas = areas.reduce((s, a) => s + a.mesas, 0)

  const r = useMemo(() => reporteNoche(pagos, { areas, cuentas, combosPorId }), [pagos, areas, cuentas, combosPorId])

  const stats = [
    { label: 'Total de la noche', value: t.total, prefix: 'Bs. ' },
    { label: 'Comprobantes', value: t.comprobantes },
    { label: 'Mesas vendidas', value: t.mesasVendidas, suffix: ` / ${totalMesas}` },
    { label: 'Por cobrar', value: t.porCobrar, prefix: 'Bs. ' },
  ]

  return (
    <>
      <Header pendientes={Object.keys(lote).length} onNuevo={estado === 'error' ? undefined : () => setNuevo(true)} />
      {nuevo && (
        <CargarMesas
          noche={noche}
          areas={areas}
          combos={combos}
          cuentas={cuentas}
          combosPorId={combosPorId}
          pagos={pagos}
          mapa={r.mapa}
          lote={lote}
          setLote={setLote}
          alCerrar={() => setNuevo(false)}
        />
      )}
      <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <section className="pt-12 sm:pt-16">
          <p className="mb-4 text-sm font-medium">
            <ShinyText>Preventa de mesas · Cuadre de depósitos</ShinyText>
          </p>
          <SplitText
            as="h1"
            text="Pega el mensaje y la foto. Jarvis hace el cuadre."
            className="max-w-3xl font-display text-[clamp(2.1rem,6vw,4rem)] font-bold leading-[1.04] tracking-[-0.03em]"
          />
        </section>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-xl border border-line bg-panel/70">
            <button onClick={() => setNoche((n) => moverSemana(n, -7))} className="grid h-11 w-11 place-items-center text-mute hover:text-ink" aria-label="Sábado anterior">‹</button>
            <span className="tabular min-w-36 text-center font-display font-semibold">{nocheLegible(noche)}</span>
            <button onClick={() => setNoche((n) => moverSemana(n, 7))} className="grid h-11 w-11 place-items-center text-mute hover:text-ink" aria-label="Sábado siguiente">›</button>
          </div>
          <span className={cn('inline-flex items-center gap-2 text-sm', estado === 'error' ? 'text-bad' : 'text-mute')}>
            <span className={cn('h-2 w-2 rounded-full', estado === 'listo' && 'bg-ok shadow-[0_0_10px_var(--color-ok)]', estado === 'cargando' && 'animate-pulse bg-warn', estado === 'error' && 'bg-bad')} />
            {estado === 'listo' ? 'Conectado en vivo' : estado === 'cargando' ? 'Cargando…' : `Error: ${error}`}
          </span>
        </div>

        <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <SpotlightCard key={s.label}>
              <p className="text-sm text-mute">{s.label}</p>
              <p className="mt-2 font-display text-[clamp(1.4rem,4vw,2rem)] font-semibold tracking-tight">
                <CountUp value={s.value} prefix={s.prefix} />
                {s.suffix && <span className="text-mute">{s.suffix}</span>}
              </p>
            </SpotlightCard>
          ))}
        </Reveal>

        <section className="mt-14">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Mesas</h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-mute">
              <li className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-[4px] bg-gold" />Vendida</li>
              <li className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-[4px] border border-gold/60 bg-gold/25" />Falta pagar</li>
              <li className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-[4px] border border-line" />Libre</li>
            </ul>
          </div>
          <p className="mt-1 text-sm text-mute">Toca una mesa para ver quién la compró y cuánto pagó.</p>
          <div className="mt-5"><MapaMesas mapa={r.mapa} onEditar={(area, numero) => setEditando({ area, numero })} /></div>
        </section>

        <section className="mt-14">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Cuadre de la noche</h2>
          <p className="mt-1 text-sm text-mute">Cuánto entró a cada cuenta, qué se manda a MAMA y cuánto queda.</p>
          <div className="mt-5"><Reporte r={r} noche={noche} porCobrar={t.porCobrar} /></div>
        </section>
      </main>
      {editando && (
        <EditarMesa
          area={editando.area}
          numero={editando.numero}
          pagos={pagos.filter((p) => p.area_id === editando.area.id && p.mesa === editando.numero)}
          areas={areas}
          combos={combos}
          cuentas={cuentas}
          alCerrar={() => setEditando(null)}
        />
      )}
    </>
  )
}
