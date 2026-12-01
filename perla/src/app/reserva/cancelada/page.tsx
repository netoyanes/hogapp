import type { Metadata } from 'next'
import { claseBoton } from '@/lib/estilos'
import { cancelarSesion } from '@/lib/servidor/reservas'
import { Marco } from '../Marco'

export const metadata: Metadata = { title: 'Pago cancelado', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function Cancelada({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams
  // Expira la sesión en Stripe y libera las fechas de inmediato.
  if (session_id?.startsWith('cs_')) await cancelarSesion(session_id)

  return (
    <Marco fondo="bg-arena">
      <p className="etiqueta">Pago cancelado</p>
      <h1 className="titular-l">No se hizo ningún cargo</h1>
      <p className="mono-lead max-w-[640px]">Liberamos las fechas que habías elegido. Puedes intentar de nuevo cuando quieras.</p>
      <a className={claseBoton('primario')} href="/#habitaciones">
        Volver a las habitaciones
      </a>
    </Marco>
  )
}
