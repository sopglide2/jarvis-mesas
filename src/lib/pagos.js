// Consultas y guardado de pagos (comprobantes) en Supabase.
import { supabase } from '@/lib/supabase'

import { normalizarOperacion } from '@/lib/operacion'

/** ¿Ya existe un pago con ese número de transacción? Devuelve el pago o null. */
export async function buscarRepetido(operacion) {
  const norm = normalizarOperacion(operacion)
  if (!norm) return null
  const { data, error } = await supabase
    .from('pagos')
    .select('id, noche, area_id, mesa, cliente, monto, created_at')
    .eq('operacion_norm', norm)
    .limit(1)
  if (error) throw error
  return data[0] ?? null
}

/** Pagos que ya tiene esa mesa esa noche. */
export async function pagosDeMesa(noche, areaId, mesa) {
  const { data, error } = await supabase
    .from('pagos')
    .select('*')
    .eq('noche', noche)
    .eq('area_id', areaId)
    .eq('mesa', mesa)
    .order('created_at')
  if (error) throw error
  return data
}

const extension = (archivo) =>
  archivo.type === 'application/pdf' ? 'pdf' : archivo.type === 'image/png' ? 'png' : archivo.type === 'image/webp' ? 'webp' : 'jpg'

async function subir(noche, archivo) {
  const ruta = `${noche}/${crypto.randomUUID()}.${extension(archivo)}`
  const { error } = await supabase.storage.from('comprobantes').upload(ruta, archivo, { contentType: archivo.type || undefined })
  if (error) throw new Error(`No se pudo subir el comprobante: ${error.message}`)
  return ruta
}

/**
 * Sube los archivos y guarda todos los pagos juntos (o todos o ninguno).
 * filas[i] corresponde a archivos[i].
 */
export async function guardarPagos(filas, archivos) {
  const rutas = []
  try {
    for (let i = 0; i < filas.length; i++) rutas.push(archivos[i] ? await subir(filas[i].noche, archivos[i]) : null)
  } catch (e) {
    if (rutas.filter(Boolean).length) await supabase.storage.from('comprobantes').remove(rutas.filter(Boolean))
    throw e
  }
  const { data, error } = await supabase.from('pagos').insert(filas.map((f, i) => ({ ...f, foto_path: rutas[i] }))).select()
  if (error) {
    if (rutas.filter(Boolean).length) await supabase.storage.from('comprobantes').remove(rutas.filter(Boolean))
    if (error.code === '23505') throw new Error('Uno de los números de transacción ya está registrado.')
    throw new Error(error.message)
  }
  return data
}
