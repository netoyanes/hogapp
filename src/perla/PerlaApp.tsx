import { Landing } from './Landing'
import { Cancelada, Exito } from './Regreso'

/** /perla, /perla/reserva/exito y /perla/reserva/cancelada (vercel.json). */
export function PerlaApp() {
  const ruta = window.location.pathname.replace(/\/+$/, '')
  if (ruta.endsWith('/reserva/exito')) return <Exito />
  if (ruta.endsWith('/reserva/cancelada')) return <Cancelada />
  return <Landing />
}
