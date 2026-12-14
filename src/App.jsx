import Header from '@/components/layout/Header.jsx'
import { CountUp, Reveal, ShinyText, SplitText, SpotlightCard } from '@/components/ui'
import { AREAS, TOTAL_MESAS } from '@/data/areas'

const STATS = [
  { label: 'Total del sábado', value: 0, prefix: 'Bs. ' },
  { label: 'Comprobantes', value: 0 },
  { label: 'Mesas vendidas', value: 0, suffix: ` / ${TOTAL_MESAS}` },
  { label: 'Por cobrar', value: 0, prefix: 'Bs. ' },
]

export default function App() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <section className="pt-14 sm:pt-20">
          <p className="mb-4 text-sm font-medium">
            <ShinyText>Preventa de mesas · Cuadre de depósitos</ShinyText>
          </p>
          <SplitText
            as="h1"
            text="Pega el mensaje y la foto. Jarvis hace el cuadre."
            className="max-w-3xl font-display text-[clamp(2.1rem,6vw,4rem)] font-bold leading-[1.04] tracking-[-0.03em]"
          />
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-mute">
            Lee el comprobante, te pregunta si cada dato está bien y suma por cuenta para cuadrar con el banco.
          </p>
        </section>

        <Reveal className="mt-12 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {STATS.map((s) => (
            <SpotlightCard key={s.label}>
              <p className="text-sm text-mute">{s.label}</p>
              <p className="mt-2 font-display text-[clamp(1.5rem,4vw,2rem)] font-semibold tracking-tight">
                <CountUp value={s.value} prefix={s.prefix} />
                {s.suffix && <span className="text-mute">{s.suffix}</span>}
              </p>
            </SpotlightCard>
          ))}
        </Reveal>
        <p className="mt-3 text-sm text-mute">Las cifras se llenarán con los comprobantes guardados en Supabase.</p>

        <section className="mt-16">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Áreas</h2>
          <Reveal className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {AREAS.map((a) => (
              <SpotlightCard key={a.nombre} className="p-0">
                <img src={a.img} alt="" className="aspect-[4/3] w-full object-cover opacity-80 transition-transform duration-700 ease-out-expo group-hover:scale-105" />
                <div className="flex items-baseline justify-between p-4">
                  <span className="font-display font-semibold">{a.nombre}</span>
                  <span className="tabular text-sm text-mute">{a.mesas} mesas</span>
                </div>
              </SpotlightCard>
            ))}
          </Reveal>
        </section>
      </main>
    </>
  )
}
