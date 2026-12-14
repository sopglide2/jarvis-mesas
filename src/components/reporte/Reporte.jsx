import { useRef, useState } from 'react'
import { Button, CountUp } from '@/components/ui'
import { cn } from '@/lib/cn'
import { bs, num } from '@/lib/formato'
import { nocheLegible } from '@/lib/noche'

const terminacion = (cuenta) => (cuenta?.terminacion ? `termina en ${cuenta.terminacion}` : null)

function Bloque({ titulo, nota, children, className }) {
  return (
    <section className={cn('border-t border-line px-4 py-6 sm:px-7', className)}>
      <h3 className="font-display text-lg font-semibold tracking-tight">{titulo}</h3>
      {nota && <p className="mt-1 max-w-prose text-sm text-mute">{nota}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Fila de libro contable: nombre a la izquierda, monto a la derecha, puntos en medio. */
function Fila({ izquierda, detalle, monto, signo, fuerte, destacar }) {
  return (
    <li className="py-2">
      <div className="flex items-baseline gap-2">
        <span className={cn('shrink-0 whitespace-nowrap', fuerte && 'font-semibold')}>{izquierda}</span>
        <span aria-hidden className="mb-1 min-w-4 flex-1 border-b border-dotted border-white/15" />
        <span className={cn('tabular shrink-0 whitespace-nowrap font-semibold', fuerte && 'text-gold')}>{signo}{bs(monto)}</span>
      </div>
      {detalle && <p className={cn('tabular text-[13px]', destacar ? 'text-gold-soft' : 'text-mute')}>{detalle}</p>}
    </li>
  )
}

function Cuenta({ g }) {
  const nota = [g.cuenta.banco, terminacion(g.cuenta)].filter(Boolean).join(', ')
  return (
    <div className="rounded-xl border border-line bg-night/40 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <p className="font-display font-semibold">{g.cuenta.nombre}</p>
          <p className="tabular text-sm text-mute">
            {g.transacciones} {g.transacciones === 1 ? 'comprobante' : 'comprobantes'}{nota && `, ${nota}`}
          </p>
        </div>
        <p className="tabular font-display text-xl font-semibold">{bs(g.total)}</p>
      </div>
      {g.items.length > 0 ? (
        <ul className="mt-3 grid gap-x-8 border-t border-line pt-1 sm:grid-cols-2">
          {g.items.map((it) => (
            <Fila
              key={it.clave}
              izquierda={it.etiqueta}
              detalle={[it.combo, it.pagos > 1 ? `${it.pagos} pagos` : null].filter(Boolean).join(', ') || null}
              monto={it.monto}
              destacar={it.pachamama}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 border-t border-line pt-3 text-sm text-mute">Todavía no entró nada a esta cuenta.</p>
      )}
    </div>
  )
}

function Reparto({ titulo, lista, vacio, origen }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <p className="font-medium">{titulo}</p>
        <p className="tabular whitespace-nowrap font-display text-lg font-semibold">{bs(lista.total)}</p>
      </div>
      {lista.items.length ? (
        <ul className="mt-1">
          {lista.items.map((x) => (
            <Fila
              key={`${x.cuenta.id}|${x.etiqueta}`}
              izquierda={x.etiqueta}
              detalle={`${origen ? `Entró a ${x.cuenta.nombre}: ` : 'Cobrado '}${num(x.cobrado)}, la mitad`}
              monto={x.mitad}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-mute">{vacio}</p>
      )}
    </div>
  )
}

/** Descarga el reporte como imagen (o lo comparte en el celular, para mandarlo por WhatsApp). */
async function descargar(nodo, nombre) {
  const { domToBlob } = await import('modern-screenshot')
  const fondo = getComputedStyle(document.body).backgroundColor
  const blob = await domToBlob(nodo, { scale: 2, backgroundColor: fondo, type: 'image/png' })
  const archivo = new File([blob], nombre, { type: 'image/png' })
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], title: nombre }); return } catch (e) { if (e?.name === 'AbortError') return }
  }
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** Reporte de la noche: ingresos por cuenta, reparto del Pachamama y saldo final. */
export default function Reporte({ r, noche, porCobrar }) {
  const ref = useRef(null)
  const [bajando, setBajando] = useState(false)
  const [fallo, setFallo] = useState(null)
  const principal = r.saldo.cuenta?.nombre ?? 'PACHA SUNSET'
  const otras = r.saldos.filter((s) => !s.cuenta.es_principal)

  const onDescargar = async () => {
    setBajando(true); setFallo(null)
    try { await descargar(ref.current, `cuadre-${noche}.png`) }
    catch { setFallo('No se pudo crear la imagen. Prueba otra vez o toma una captura de pantalla.') }
    finally { setBajando(false) }
  }

  return (
    <div>
      <article ref={ref} className="overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]">
        <header className="flex flex-wrap items-end justify-between gap-4 px-4 py-6 sm:px-7">
          <div>
            <p className="text-sm text-mute">Cuadre de la preventa</p>
            <p className="tabular mt-1 font-display text-xl font-semibold">{nocheLegible(noche)}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-mute">Entró en total</p>
            <p className="tabular font-display text-[clamp(1.6rem,6vw,2.2rem)] font-bold leading-none tracking-tight">{bs(r.total)}</p>
          </div>
        </header>

        <Bloque titulo="Qué entró a cada cuenta" nota="Cada mesa con lo que pagó en esa cuenta. Si una mesa pagó en partes, se suman.">
          <div className="grid gap-3">
            {r.cuentas.map((g) => <Cuenta key={g.cuenta.id ?? 'sin'} g={g} />)}
          </div>
        </Bloque>

        <Bloque
          titulo="Combos Pachamama: la mitad es de MAMA"
          nota={`Lo que entra a ${principal}, se le manda la mitad a MAMA. Lo que entra a otra cuenta, la mitad vuelve a ${principal}.`}
        >
          <div className="grid gap-6 sm:grid-cols-2 sm:gap-8">
            <Reparto titulo={`${principal} le manda a MAMA`} lista={r.enviarAMama} vacio={`Ningún Pachamama entró a ${principal}.`} />
            <Reparto titulo={`Vuelve a ${principal}`} lista={r.vuelveAPrincipal} vacio="Ningún Pachamama entró a otra cuenta." origen />
          </div>
        </Bloque>

        <section className="relative border-t border-dashed border-gold/30 bg-[linear-gradient(180deg,rgb(201_168_76/0.08),transparent_70%)] px-4 py-7 sm:px-7">
          <h3 className="font-display text-lg font-semibold tracking-tight">Saldo final de {principal}</h3>
          <p className="mt-1 text-sm text-mute">Lo que queda en la cuenta después de las transferencias del 50%.</p>
          <ul className="mt-4 max-w-xl">
            <Fila izquierda="Entró por mesas" monto={r.saldo.ingresos} signo="+ " />
            <Fila izquierda="Se manda a MAMA" detalle={r.enviarAMama.items.length ? `Mitad de ${r.enviarAMama.items.length} ${r.enviarAMama.items.length === 1 ? 'combo' : 'combos'} Pachamama` : null} monto={r.saldo.enviarAMama} signo="− " />
            <Fila izquierda="Recibe de otras cuentas" monto={r.saldo.recibe} signo="+ " />
          </ul>
          <div className="mt-4 max-w-xl border-t border-gold/40 pt-4">
            <p className="text-sm text-mute">Queda en {principal}</p>
            <p className="tabular font-display text-[clamp(2.6rem,12vw,4rem)] font-bold leading-none tracking-[-0.03em] text-gold">
              <span className="mr-2 align-top text-[0.4em] font-semibold text-gold-soft">Bs.</span>
              <CountUp value={r.saldo.final} />
            </p>
          </div>

          {otras.length > 0 && (
            <div className="mt-7 max-w-xl">
              <p className="font-medium">Así quedan las otras cuentas</p>
              <ul className="mt-1">
                {otras.map((s) => (
                  <Fila
                    key={s.cuenta.id}
                    izquierda={s.cuenta.nombre}
                    detalle={s.final !== s.entro ? (s.entro ? `Entraron ${num(s.entro)}, cambia por el 50% del Pachamama` : `Solo lo que le manda ${principal}`) : null}
                    monto={s.final}
                  />
                ))}
              </ul>
            </div>
          )}
          {porCobrar > 0 && (
            <p className="mt-6 max-w-xl rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">
              Todavía faltan cobrar {bs(porCobrar)} de mesas a medio pagar. No están en este saldo.
            </p>
          )}
        </section>
      </article>

      <div className="mt-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
        <Button onClick={onDescargar} disabled={bajando} className="sm:w-auto">
          <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
          {bajando ? 'Creando imagen…' : 'Descargar como imagen'}
        </Button>
        {fallo && <p className="text-sm text-bad">{fallo}</p>}
      </div>
    </div>
  )
}
