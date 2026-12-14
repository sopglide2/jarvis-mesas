import { asset } from '@/lib/asset'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button, SplitText, SpotlightCard } from '@/components/ui'
import { cn } from '@/lib/cn'

const ERRORES = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'Todavía no confirmaste tu correo. Revisa tu bandeja de entrada.',
  'User already registered': 'Ese correo ya tiene cuenta. Usa "Entrar".',
}
const traducir = (m) => ERRORES[m] ?? (m?.includes('Password should') ? 'La contraseña debe tener al menos 6 caracteres.' : m)

export default function Acceso() {
  const [modo, setModo] = useState('entrar')
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState(null)

  const enviar = async (e) => {
    e.preventDefault()
    setEnviando(true)
    setAviso(null)
    const volverA = window.location.origin + import.meta.env.BASE_URL
    const { data, error } =
      modo === 'entrar'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password: clave })
        : modo === 'olvide'
          ? await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: volverA })
          : await supabase.auth.signUp({ email: email.trim(), password: clave, options: { emailRedirectTo: volverA } })
    setEnviando(false)
    if (error) return setAviso({ tipo: 'error', texto: traducir(error.message) })
    if (modo === 'olvide')
      return setAviso({ tipo: 'ok', texto: 'Si ese correo tiene cuenta, te llegó un enlace. Ábrelo en este mismo teléfono para poner una contraseña nueva.' })
    if (modo === 'crear' && !data.session)
      setAviso({ tipo: 'ok', texto: 'Te enviamos un correo. Ábrelo para confirmar tu cuenta y después entra.' })
  }

  const campo = 'mt-1.5 block min-h-12 w-full rounded-xl border border-line bg-night/60 px-4 text-base text-ink placeholder:text-mute/60 outline-none transition focus:border-gold/60'

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-12">
      <img src={asset('img/logo.webp')} alt="Pacha" className="mb-8 h-12 w-12 object-contain" />
      <SplitText as="h1" text={modo === 'entrar' ? 'Entrar a Jarvis' : modo === 'olvide' ? 'Recuperar contraseña' : 'Crear cuenta'} className="font-display text-4xl font-bold tracking-[-0.03em]" />
      <p className="mt-3 text-mute">Solo el equipo de mesas. Al crear tu cuenta, el admin tiene que aprobarte.</p>

      <SpotlightCard as="form" onSubmit={enviar} className="mt-8 space-y-4 p-6">
        <label className="block text-sm font-medium">
          Correo
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={campo} placeholder="tu@correo.com" />
        </label>
        {modo !== 'olvide' && <label className="block text-sm font-medium">
          Contraseña
          <input type="password" required minLength={6} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} value={clave} onChange={(e) => setClave(e.target.value)} className={campo} />
        </label>}
        {aviso && (
          <p role="status" className={cn('rounded-xl px-4 py-3 text-sm', aviso.tipo === 'error' ? 'bg-bad/10 text-bad' : 'bg-ok/10 text-ok')}>
            {aviso.texto}
          </p>
        )}
        <Button type="submit" disabled={enviando} className="w-full">
          {enviando ? 'Un momento…' : modo === 'entrar' ? 'Entrar' : modo === 'olvide' ? 'Enviarme el enlace' : 'Crear cuenta'}
        </Button>
      </SpotlightCard>

      {modo === 'entrar' && (
        <button
          type="button"
          onClick={() => { setModo('olvide'); setAviso(null) }}
          className="mt-4 min-h-11 text-sm text-gold underline-offset-4 hover:underline"
        >
          Olvidé mi contraseña
        </button>
      )}
      <button
        type="button"
        onClick={() => { setModo(modo === 'entrar' ? 'crear' : 'entrar'); setAviso(null) }}
        className="mt-6 min-h-11 text-sm text-mute underline-offset-4 hover:text-ink hover:underline"
      >
        {modo === 'entrar' ? '¿No tienes cuenta? Crear una' : '¿Ya tienes cuenta? Entrar'}
      </button>
    </main>
  )
}
