// La "noche" es el sábado al que pertenece la preventa. Fechas en hora local.

const pad = (n) => String(n).padStart(2, '0')

/** Fecha local como 'AAAA-MM-DD' (sin pasar por UTC). */
export const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Próximo sábado (hoy si hoy es sábado). */
export function proximoSabado(hoy = new Date()) {
  const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7))
  return isoLocal(d)
}

/** '2026-12-19' -> 'Sáb 19/12/2026' */
export function nocheLegible(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  const dia = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][new Date(y, m - 1, d).getDay()]
  return `${dia} ${pad(d)}/${pad(m)}/${y}`
}
