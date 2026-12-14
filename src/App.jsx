import { useAuth } from '@/providers/AuthProvider.jsx'
import Acceso from '@/screens/Acceso.jsx'
import SinAcceso from '@/screens/SinAcceso.jsx'
import Inicio from '@/screens/Inicio.jsx'
import NuevaClave from '@/screens/NuevaClave.jsx'

function Cargando() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <span className="h-2 w-2 animate-pulse rounded-full bg-gold" aria-label="Cargando" />
    </div>
  )
}

export default function App() {
  const { session, miembro, recuperando } = useAuth()
  if (session === undefined) return <Cargando />
  if (!session) return <Acceso />
  if (recuperando) return <NuevaClave />
  if (miembro === undefined) return <Cargando />
  if (!miembro) return <SinAcceso />
  return <Inicio />
}
