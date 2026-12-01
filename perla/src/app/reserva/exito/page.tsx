import type { Metadata } from 'next'
import { enlaceWhatsApp, habitacionPorId, sitio, texto, formatoMXN } from '@/config/sitio'
import { fechaLarga } from '@/lib/fechas'
import { claseBoton } from '@/lib/estilos'
import { confirmarSesion } from '@/lib/servidor/reservas'
import { stripe } from '@/lib/servidor/stripe'
import type { Reserva } from '@/lib/servidor/supabase'
import { Marco } from '../Marco'

export const metadata: Metadata = { title: 'Reserva confirmada', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function Exito({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams
  let reserva: Reserva | null = null
  let pagado = false

  if (session_id?.startsWith('cs_')) {
    try {
      const sesion = await stripe().checkout.sessions.retrieve(session_id)
      pagado = sesion.payment_status === 'paid'
      // Si el webhook todavía no llega, se confirma aquí (es idempotente).
      if (pagado) reserva = await confirmarSesion(sesion)
    } catch (e) {
      console.error('[exito]', e)
    }
  }

  if (!pagado || !reserva) {
    return (
      <Marco>
        <p className="etiqueta">Reserva</p>
        <h1 className="titular-l">Estamos confirmando tu pago</h1>
        <p className="mono-lead max-w-[640px]">
          Si ya pagaste, en unos minutos te llega un correo con tu código. Si no llega, escríbenos por WhatsApp y lo revisamos.
        </p>
        <a className={claseBoton('primario')} href={enlaceWhatsApp('Hola, acabo de pagar una reserva en Perla Escondida.')}>
          Escribir por WhatsApp
        </a>
      </Marco>
    )
  }

  const hab = habitacionPorId(reserva.habitacion)
  const conflicto = reserva.estado === 'conflicto'

  return (
    <Marco>
      <p className="etiqueta">Reserva {reserva.codigo}</p>
      <h1 className="titular-xl">{conflicto ? 'Recibimos tu pago' : 'Lo bueno te espera adentro'}</h1>
      <p className="mono-lead max-w-[640px]">
        {conflicto
          ? 'Mientras pagabas, alguien más tomó esas fechas. No te preocupes: ya avisamos al hotel y te contactamos hoy para reubicarte o reembolsarte completo.'
          : `Gracias, ${(reserva.nombre ?? '').split(' ')[0]}. Tu reserva está pagada y confirmada. Te mandamos los detalles a ${reserva.correo}.`}
      </p>
      <dl className="mono-cuerpo grid w-full max-w-[640px] grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t-[1.5px] border-noche pt-4">
        <dt className="etiqueta pt-1">Habitación</dt>
        <dd>{hab ? texto(hab.nombre) : reserva.habitacion}</dd>
        <dt className="etiqueta pt-1">Entrada</dt>
        <dd>{fechaLarga(reserva.entrada)} · desde las {texto(sitio.estancia.checkIn)}</dd>
        <dt className="etiqueta pt-1">Salida</dt>
        <dd>{fechaLarga(reserva.salida)} · antes de las {texto(sitio.estancia.checkOut)}</dd>
        <dt className="etiqueta pt-1">Huéspedes</dt>
        <dd>{reserva.huespedes}</dd>
        <dt className="etiqueta pt-1">Total</dt>
        <dd>
          {formatoMXN(reserva.total_centavos / 100)} MXN · {reserva.noches} {reserva.noches === 1 ? 'noche' : 'noches'}
        </dd>
      </dl>
      <div className="flex flex-col gap-3 lg:flex-row">
        <a className={claseBoton('primario')} href="/#como-llegar">
          Cómo llegar
        </a>
        <a className={claseBoton('secundario')} href={enlaceWhatsApp(`Hola, tengo la reserva ${reserva.codigo}.`)}>
          Escribir por WhatsApp
        </a>
      </div>
    </Marco>
  )
}
