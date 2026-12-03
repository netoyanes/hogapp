import { Adentro, Datos, Habitaciones, Hero, Navegacion, Pie, Reservar, Ubicacion } from './Secciones'
import { Cancelada, Exito } from './Regreso'
import { Nuevo } from './nuevo/Nuevo'

function Landing() {
  return (
    <>
      <Navegacion />
      <main id="contenido">
        <Hero />
        <Datos />
        <Habitaciones />
        <Adentro />
        <Ubicacion />
        <Reservar />
      </main>
      <Pie />
    </>
  )
}

/** /perla, /perla/reserva/exito y /perla/reserva/cancelada (vercel.json). */
export function PerlaApp() {
  const ruta = window.location.pathname.replace(/\/+$/, '')
  if (ruta.endsWith('/reserva/exito')) return <Exito />
  if (ruta.endsWith('/reserva/cancelada')) return <Cancelada />
  if (ruta.endsWith('/perla/nuevo') || new URLSearchParams(window.location.search).has('nuevo')) return <Nuevo />
  return <Landing />
}
