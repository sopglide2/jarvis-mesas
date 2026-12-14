import { Button, Magnet } from '@/components/ui'

export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-night/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="/" className="flex items-center gap-3">
          <img src="/img/logo.webp" alt="Pacha" className="h-9 w-9 rounded-lg object-contain" />
          <span className="whitespace-nowrap font-display text-lg font-semibold tracking-tight">
            Jarvis <span className="text-mute">· Mesas</span>
          </span>
        </a>
        <Magnet strength={0.25}>
          <Button disabled title="Disponible en la siguiente etapa">
            <span className="text-lg leading-none">+</span>
            <span className="whitespace-nowrap">Nuevo<span className="hidden sm:inline"> comprobante</span></span>
          </Button>
        </Magnet>
      </div>
    </header>
  )
}
