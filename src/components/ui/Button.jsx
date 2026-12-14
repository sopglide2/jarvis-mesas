import { cn } from '@/lib/cn'

const variants = {
  primary:
    'bg-gold text-night shadow-[0_0_0_1px_rgb(255_255_255/0.15)_inset,0_10px_30px_-10px_rgb(201_168_76/0.7)] hover:bg-gold-soft',
  ghost:
    'bg-white/[0.04] text-ink border border-line hover:bg-white/[0.08] hover:border-white/15',
  danger: 'bg-bad/15 text-bad border border-bad/30 hover:bg-bad/25',
}

/**
 * Botón base (estilo 21st.dev): alto táctil de 44px, brillo que cruza al pasar el cursor.
 * <Button variant="primary" onClick={...}>Nuevo comprobante</Button>
 */
export default function Button({ variant = 'primary', className, children, ...props }) {
  return (
    <button
      className={cn(
        'group relative inline-flex min-h-11 items-center justify-center gap-2 overflow-hidden rounded-xl px-5',
        'font-display text-[15px] font-semibold tracking-tight transition-[background,transform,border] duration-300',
        'active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45',
        variants[variant],
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-white/25 opacity-0 transition-all duration-700 ease-out-expo group-hover:left-[120%] group-hover:opacity-100"
      />
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </button>
  )
}
