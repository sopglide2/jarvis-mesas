import { useRef } from 'react'
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/gsap'
import { cn } from '@/lib/cn'

/**
 * Titular que entra letra por letra (estilo React Bits "Split Text").
 * <SplitText as="h1" text="Cuadre de mesas" by="chars" />
 */
export default function SplitText({ text, as: Tag = 'h2', by = 'chars', delay = 0, stagger = 0.025, className }) {
  const ref = useRef(null)

  useGSAP(() => {
    if (prefersReducedMotion()) return
    gsap.from(ref.current.querySelectorAll('[data-piece]'), {
      yPercent: 110,
      rotate: 4,
      opacity: 0,
      duration: 0.9,
      ease: 'expo.out',
      stagger,
      delay,
    })
  }, { scope: ref })

  const words = text.split(' ')
  return (
    <Tag ref={ref} aria-label={text} className={cn('text-balance', className)}>
      {words.map((word, w) => (
        <span key={w} aria-hidden className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          {by === 'words' ? (
            <span data-piece className="inline-block">{word}</span>
          ) : (
            [...word].map((ch, c) => (
              <span key={c} data-piece className="inline-block">{ch}</span>
            ))
          )}
          {w < words.length - 1 && <span className="inline-block">&nbsp;</span>}
        </span>
      ))}
    </Tag>
  )
}
