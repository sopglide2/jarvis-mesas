import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Une clases de Tailwind sin conflictos: cn('px-2', cond && 'px-4') -> 'px-4' */
export const cn = (...inputs) => twMerge(clsx(inputs))
