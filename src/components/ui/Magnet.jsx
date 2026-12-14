import { useRef } from 'react'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'

/** Atrae suavemente su contenido hacia el cursor (estilo React Bits "Magnet"). */
export default function Magnet({ children, strength = 0.3, className }) {
  const ref = useRef(null)

  useGSAP(() => {
    const el = ref.current
    if (prefersReducedMotion() || !window.matchMedia('(hover: hover)').matches) return
    const x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' })
    const y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' })
    const move = (e) => {
      const r = el.getBoundingClientRect()
      x((e.clientX - (r.left + r.width / 2)) * strength)
      y((e.clientY - (r.top + r.height / 2)) * strength)
    }
    const leave = () => { x(0); y(0) }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, { scope: ref })

  return <div ref={ref} className={className} style={{ display: 'inline-block' }}>{children}</div>
}
