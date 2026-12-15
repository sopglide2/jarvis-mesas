import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'

/**
 * Configuración (áreas, combos, cuentas) + pagos de una noche, en vivo.
 * Cuando alguien del equipo registra un pago, aparece al instante en todos.
 */
export default function useDatosNoche(noche) {
  const [config, setConfig] = useState({ areas: [], combos: [], cuentas: [] })
  const [pagos, setPagos] = useState([])
  const [estado, setEstado] = useState('cargando') // cargando | listo | error
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelado = false
    Promise.all([
      supabase.from('areas').select('*').eq('activa', true).order('orden'),
      supabase.from('combos').select('*').eq('activo', true).order('precio', { ascending: false }),
      supabase.from('cuentas').select('id, nombre, banco, terminacion, es_principal, es_mama, titular').eq('activa', true),
    ]).then(([a, c, k]) => {
      if (cancelado) return
      const fallo = a.error || c.error || k.error
      if (fallo) { setError(fallo.message); setEstado('error'); return }
      setConfig({ areas: a.data, combos: c.data, cuentas: k.data })
    })
    return () => { cancelado = true }
  }, [])

  useEffect(() => {
    let cancelado = false
    setEstado('cargando')
    const cargar = () =>
      supabase.from('pagos').select('*').eq('noche', noche).order('created_at').then(({ data, error: e }) => {
        if (cancelado) return
        if (e) { setError(e.message); setEstado('error'); return }
        setPagos(data)
        setEstado('listo')
      })
    cargar()

    const canal = supabase
      .channel(`pagos-${noche}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pagos', filter: `noche=eq.${noche}` }, cargar)
      .subscribe()
    return () => { cancelado = true; supabase.removeChannel(canal) }
  }, [noche])

  const combosPorId = useMemo(() => new Map(config.combos.map((x) => [x.id, x])), [config.combos])
  return { ...config, combosPorId, pagos, estado, error }
}
