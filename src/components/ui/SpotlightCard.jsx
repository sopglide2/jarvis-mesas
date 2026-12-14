import { useRef } from 'react'
import { cn } from '@/lib/cn'

/**
 * Tarjeta con un foco de luz que sigue al cursor (estilo React Bits "Spotlight Card").
 * En pantallas táctiles queda como una tarjeta sobria con borde fino.
 */
export default function SpotlightCard({ as: Tag = 'div', className, color = 'rgb(201 168 76 / 0.14)', children, ...props }) {
  const ref = useRef(null)

  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect()
    ref.current.style.setProperty('--x', `${e.clientX - r.left}px`)
    ref.current.style.setProperty('--y', `${e.clientY - r.top}px`)
  }

  return (
    <Tag
      ref={ref}
      onPointerMove={onMove}
      style={{ '--spot': color }}
      className={cn(
        'group relative isolate overflow-hidden rounded-2xl border border-line bg-panel/80 p-5',
        'shadow-[0_1px_0_rgb(255_255_255/0.04)_inset,0_20px_50px_-20px_rgb(0_0_0/0.8)]',
        'before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:opacity-0 before:transition-opacity before:duration-500',
        'before:bg-[radial-gradient(22rem_circle_at_var(--x)_var(--y),var(--spot),transparent_70%)] hover:before:opacity-100',
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  )
}
