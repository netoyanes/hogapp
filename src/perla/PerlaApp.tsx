import { Adentro, Datos, Habitaciones, Hero, Navegacion, Pie, Reservar, Ubicacion } from './Secciones'
import { Cancelada, Exito } from './Regreso'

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
  return <Landing />
}
