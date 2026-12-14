import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

const AuthContext = createContext(null)

/** { session, miembro, salir } — session/miembro: undefined = cargando, null = no hay */
export const useAuth = () => useContext(AuthContext)

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [miembro, setMiembro] = useState(undefined)
  const [revision, setRevision] = useState(0)
  const [recuperando, setRecuperando] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null))
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      setSession(s ?? null)
      if (evento === 'PASSWORD_RECOVERY') setRecuperando(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id
  useEffect(() => {
    if (session === undefined) return
    if (!userId) { setMiembro(null); return }
    let cancelado = false
    setMiembro(undefined)
    supabase
      .from('miembros')
      .select('nombre, rol')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => { if (!cancelado) setMiembro(error ? null : data) })
    return () => { cancelado = true }
  }, [session, userId, revision])

  const valor = {
    session,
    miembro,
    esAdmin: miembro?.rol === 'admin',
    salir: () => supabase.auth.signOut(),
    revisarDeNuevo: () => setRevision((r) => r + 1),
    recuperando, // llegó desde el enlace de "Olvidé mi contraseña"
    terminarRecuperacion: () => setRecuperando(false),
  }
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
