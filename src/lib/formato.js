/** Monto como 'Bs. 1.300' (formato de Bolivia). */
export const bs = (n) => `Bs. ${Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 })}`
/** Monto sin prefijo: '1.300' */
export const num = (n) => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 })
