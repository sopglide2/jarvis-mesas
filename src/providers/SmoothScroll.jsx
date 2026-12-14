import { createContext, useContext, useEffect, useState } from 'react'
import Lenis from 'lenis'
import { gsap, ScrollTrigger, prefersReducedMotion } from '@/lib/gsap'

const LenisContext = createContext(null)

/** Acceso a la instancia de Lenis: const lenis = useLenis(); lenis?.scrollTo('#cuadre') */
export const useLenis = () => useContext(LenisContext)

/**
 * Scroll suave con Lenis, sincronizado con el reloj de GSAP para que
 * ScrollTrigger y Lenis avancen en el mismo frame.
 */
export default function SmoothScroll({ children }) {
  const [lenis, setLenis] = useState(null)

  useEffect(() => {
    if (prefersReducedMotion()) return

    const instance = new Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true })
    instance.on('scroll', ScrollTrigger.update)

    const tick = (time) => instance.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    setLenis(instance)

    return () => {
      gsap.ticker.remove(tick)
      instance.destroy()
      setLenis(null)
    }
  }, [])

  return <LenisContext.Provider value={lenis}>{children}</LenisContext.Provider>
}
