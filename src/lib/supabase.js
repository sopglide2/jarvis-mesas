import { createClient } from '@supabase/supabase-js'

// URL y clave PÚBLICA del proyecto jarvis-mesas. Esta clave está hecha para
// ir en el navegador: la seguridad la ponen las políticas RLS de
// supabase/migrations (solo los miembros del equipo ven o escriben datos).
// Se pueden reemplazar con VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
// Nunca pongas aquí la clave service_role ni la de la IA.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://uyzkbalryhbgrzkgpczq.supabase.co'
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_egtcv3kijPOuVpgX0W7N9Q_ebmBSezB'

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
