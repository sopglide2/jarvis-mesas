import { cn } from '@/lib/cn'

/** Texto con un brillo que lo recorre (estilo React Bits "Shiny Text"). */
export default function ShinyText({ children, className }) {
  return (
    <span
      className={cn(
        'animate-shine bg-[length:200%_auto] bg-clip-text text-transparent',
        'bg-[linear-gradient(110deg,var(--color-mute)_35%,var(--color-gold-soft)_50%,var(--color-mute)_65%)]',
        className,
      )}
    >
      {children}
    </span>
  )
}
