import { Button, SpotlightCard } from '@/components/ui'
import { useAuth } from '@/providers/AuthProvider.jsx'

export default function SinAcceso() {
  const { session, salir, revisarDeNuevo } = useAuth()
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-12">
      <SpotlightCard className="p-6">
        <h1 className="font-display text-2xl font-bold tracking-tight">Tu cuenta está esperando aprobación</h1>
        <p className="mt-3 text-mute">
          Entraste como <span className="text-ink">{session.user.email}</span>, pero todavía no eres parte del equipo.
          Pídele al admin que te agregue y luego toca “Revisar de nuevo”.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={revisarDeNuevo}>Revisar de nuevo</Button>
          <Button variant="ghost" onClick={salir}>Salir</Button>
        </div>
      </SpotlightCard>
    </main>
  )
}
