// Consultas y guardado de pagos (comprobantes) en Supabase.
import { supabase } from '@/lib/supabase'

/** Igual que la columna operacion_norm de la base: sin espacios, guiones ni mayúsculas. */
export const normalizarOperacion = (op) => String(op ?? '').replace(/[^A-Za-z0-9]/g, '').toLowerCase()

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

/** Sube el archivo del comprobante y guarda el pago. Si el guardado falla, borra el archivo. */
export async function guardarPago(fila, archivo) {
  let foto_path = null
  if (archivo) {
    foto_path = `${fila.noche}/${crypto.randomUUID()}.${extension(archivo)}`
    const { error } = await supabase.storage.from('comprobantes').upload(foto_path, archivo, { contentType: archivo.type || undefined })
    if (error) throw new Error(`No se pudo subir el comprobante: ${error.message}`)
  }
  const { data, error } = await supabase.from('pagos').insert({ ...fila, foto_path }).select().single()
  if (error) {
    if (foto_path) await supabase.storage.from('comprobantes').remove([foto_path])
    if (error.code === '23505') throw new Error('Ese número de transacción ya está registrado.')
    throw new Error(error.message)
  }
  return data
}
