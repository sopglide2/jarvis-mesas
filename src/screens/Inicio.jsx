import { asset } from '@/lib/asset'
import { useMemo, useState } from 'react'
import Header from '@/components/layout/Header.jsx'
import NuevoComprobante from '@/screens/NuevoComprobante.jsx'
import { CountUp, Reveal, ShinyText, SplitText, SpotlightCard } from '@/components/ui'
import useDatosNoche from '@/hooks/useDatosNoche'
import { totalesNoche } from '@/lib/calculos'
import { nocheLegible, proximoSabado, isoLocal } from '@/lib/noche'
import { cn } from '@/lib/cn'

// Imágenes de mesa por área (las que no tienen foto propia usan la de Cholet)
const IMG = { Pacha: 'pacha', Lounge: 'lounge', Parrales: 'parrales' }
const imgDe = (nombre) => asset(`img/${IMG[nombre] ?? 'cholet'}.webp`)

const moverSemana = (iso, dias) => {
  const [y, m, d] = iso.split('-').map(Number)
  return isoLocal(new Date(y, m - 1, d + dias))
}

export default function Inicio() {
  const [noche, setNoche] = useState(proximoSabado)
  const [nuevo, setNuevo] = useState(false)
  const { areas, combos, cuentas, combosPorId, pagos, estado, error } = useDatosNoche(noche)
  const t = useMemo(() => totalesNoche(pagos, combosPorId), [pagos, combosPorId])
  const totalMesas = areas.reduce((s, a) => s + a.mesas, 0)

  const vendidasPorArea = useMemo(() => {
    const r = new Map()
    for (const m of t.mesas.values()) r.set(m.area_id, (r.get(m.area_id) ?? 0) + 1)
    return r
  }, [t])

  const stats = [
    { label: 'Total de la noche', value: t.total, prefix: 'Bs. ' },
    { label: 'Comprobantes', value: t.comprobantes },
    { label: 'Mesas vendidas', value: t.mesasVendidas, suffix: ` / ${totalMesas}` },
    { label: 'Por cobrar', value: t.porCobrar, prefix: 'Bs. ' },
  ]

  return (
    <>
      <Header onNuevo={estado === 'error' ? undefined : () => setNuevo(true)} />
      {nuevo && (
        <NuevoComprobante
          noche={noche}
          areas={areas}
          combos={combos}
          cuentas={cuentas}
          combosPorId={combosPorId}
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
          <h2 className="font-display text-2xl font-semibold tracking-tight">Áreas</h2>
          <Reveal className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {areas.map((a) => {
              const vendidas = vendidasPorArea.get(a.id) ?? 0
              return (
                <SpotlightCard key={a.id} className="p-0">
                  <img src={imgDe(a.nombre)} alt="" className="aspect-[4/3] w-full object-cover opacity-80 transition-transform duration-700 ease-out-expo group-hover:scale-105" />
                  <div className="p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display font-semibold">{a.nombre}</span>
                      <span className="tabular text-sm text-mute">{vendidas}/{a.mesas}</span>
                    </div>
                    <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/5">
                      <div className="h-full rounded-full bg-gold transition-[width] duration-700 ease-out-expo" style={{ width: `${(vendidas / a.mesas) * 100}%` }} />
                    </div>
                  </div>
                </SpotlightCard>
              )
            })}
          </Reveal>
        </section>
      </main>
    </>
  )
}
