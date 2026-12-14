// Áreas del local y cantidad de mesas. Más adelante se podrán editar desde Ajustes (Supabase).
export const AREAS = [
  { nombre: 'Pacha', mesas: 10, img: '/img/pacha.webp' },
  { nombre: 'Lounge', mesas: 11, img: '/img/lounge.webp' },
  { nombre: 'Cholet', mesas: 12, img: '/img/cholet.webp' },
  { nombre: 'Parrales', mesas: 18, img: '/img/parrales.webp' },
  { nombre: 'VIP', mesas: 6, img: '/img/cholet.webp' },
  { nombre: 'Extra', mesas: 10, img: '/img/cholet.webp' },
  { nombre: 'Camel', mesas: 3, img: '/img/cholet.webp' },
]

export const TOTAL_MESAS = AREAS.reduce((s, a) => s + a.mesas, 0)
