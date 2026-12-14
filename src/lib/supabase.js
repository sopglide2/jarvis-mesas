import { createClient } from '@supabase/supabase-js'

// La URL y la clave pública (publishable/anon) se leen de variables de entorno.
// La clave pública puede estar en el navegador: la seguridad la ponen las
// políticas RLS de supabase/migrations (solo miembros del equipo ven datos).
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseConfigurado = Boolean(url && key)

export const supabase = supabaseConfigurado
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null
