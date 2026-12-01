import { Adentro, Datos, Habitaciones, Hero, Navegacion, Pie, Reservar, Ubicacion } from '@/components/Secciones'

export default function Inicio() {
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
