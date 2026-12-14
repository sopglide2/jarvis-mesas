import { useRef } from 'react'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'

const fmt = (n, decimals) =>
  n.toLocaleString('es-BO', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

/** Número que cuenta hasta su valor al aparecer en pantalla (estilo React Bits "Count Up"). */
export default function CountUp({ value = 0, decimals = 0, prefix = '', duration = 1.4, className }) {
  const ref = useRef(null)

  useGSAP(() => {
    const el = ref.current
    if (prefersReducedMotion()) { el.textContent = prefix + fmt(value, decimals); return }
    const obj = { n: 0 }
    gsap.to(obj, {
      n: value,
      duration,
      ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      onUpdate: () => { el.textContent = prefix + fmt(obj.n, decimals) },
    })
  }, { dependencies: [value], scope: ref })

  return <span ref={ref} className={`tabular ${className ?? ''}`}>{prefix + fmt(0, decimals)}</span>
}
