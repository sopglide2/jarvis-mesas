import { useRef } from 'react'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'

/** Hace aparecer a sus hijos directos en cascada al entrar en pantalla. */
export default function Reveal({ as: Tag = 'div', className, children, y = 24, stagger = 0.06 }) {
  const ref = useRef(null)

  useGSAP(() => {
    if (prefersReducedMotion()) return
    gsap.from(ref.current.children, {
      y,
      opacity: 0,
      duration: 0.9,
      ease: 'expo.out',
      stagger,
      scrollTrigger: { trigger: ref.current, start: 'top 85%', once: true },
    })
  }, { scope: ref })

  return <Tag ref={ref} className={className}>{children}</Tag>
}
