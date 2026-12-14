import { asset } from '@/lib/asset'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/providers/AuthProvider.jsx'
import { Button, SplitText, SpotlightCard } from '@/components/ui'
import { cn } from '@/lib/cn'

/** Se muestra al abrir el enlace de "Olvidé mi contraseña": pide la contraseña nueva. */
export default function NuevaClave() {
  const { terminarRecuperacion } = useAuth()
  const [clave, setClave] = useState('')
  const [repetir, setRepetir] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState(null)

  const guardar = async (e) => {
    e.preventDefault()
    if (clave !== repetir) return setAviso('Las dos contraseñas no son iguales.')
    setEnviando(true)
    setAviso(null)
    const { error } = await supabase.auth.updateUser({ password: clave })
    setEnviando(false)
    if (error) return setAviso(error.message?.includes('Password should') ? 'La contraseña debe tener al menos 6 caracteres.' : error.message)
    terminarRecuperacion()
  }

  const campo = 'mt-1.5 block min-h-12 w-full rounded-xl border border-line bg-night/60 px-4 text-base text-ink outline-none transition focus:border-gold/60'

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-12">
      <img src={asset('img/logo.webp')} alt="Pacha" className="mb-8 h-12 w-12 object-contain" />
      <SplitText as="h1" text="Contraseña nueva" className="font-display text-4xl font-bold tracking-[-0.03em]" />
      <p className="mt-3 text-mute">Escríbela dos veces. Después entras directo a Jarvis.</p>
      <SpotlightCard as="form" onSubmit={guardar} className="mt-8 space-y-4 p-6">
        <label className="block text-sm font-medium">
          Contraseña nueva
          <input type="password" required minLength={6} autoComplete="new-password" value={clave} onChange={(e) => setClave(e.target.value)} className={campo} />
        </label>
        <label className="block text-sm font-medium">
          Repítela
          <input type="password" required minLength={6} autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} className={campo} />
        </label>
        {aviso && <p role="status" className={cn('rounded-xl bg-bad/10 px-4 py-3 text-sm text-bad')}>{aviso}</p>}
        <Button type="submit" disabled={enviando} className="w-full">{enviando ? 'Guardando…' : 'Guardar y entrar'}</Button>
      </SpotlightCard>
    </main>
  )
}
