import { asset } from '@/lib/asset'
import { Button, Magnet } from '@/components/ui'
import { useAuth } from '@/providers/AuthProvider.jsx'

export default function Header({ onNuevo, pendientes = 0 }) {
  const { miembro, salir } = useAuth()
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-night/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <a href={import.meta.env.BASE_URL} className="flex min-w-0 items-center gap-3">
          <img src={asset('img/logo.webp')} alt="Pacha" className="h-9 w-9 shrink-0 rounded-lg object-contain" />
          <span className="whitespace-nowrap font-display text-lg font-semibold tracking-tight">
            Jarvis <span className="hidden text-mute sm:inline">· Mesas</span>
          </span>
        </a>
        <div className="flex items-center gap-2">
          <Magnet strength={0.25}>
            <Button onClick={onNuevo} disabled={!onNuevo}>
              <span className="text-lg leading-none">+</span>
              <span className="whitespace-nowrap">Cargar<span className="hidden sm:inline"> mesas</span></span>
              {pendientes > 0 && <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-night px-1 text-xs text-gold">{pendientes}</span>}
            </Button>
          </Magnet>
          <Button variant="ghost" onClick={salir} title={miembro ? `Salir (${miembro.nombre})` : 'Salir'} className="px-3.5">
            Salir
          </Button>
        </div>
      </div>
    </header>
  )
}
