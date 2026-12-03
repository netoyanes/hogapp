import { useEffect, useState, type ReactNode } from 'react'
import { enlaceWhatsApp, sitio, texto, formatoMXN } from '../../supabase/functions/perla-reservas/sitio'
import { fechaLarga } from '../../supabase/functions/perla-reservas/fechas'
import { claseBoton } from './estilos'
import { llamar } from './api'

/** Marco sencillo para las páginas de regreso del pago (BanxPay). */
function Marco({ fondo = 'bg-caqui', children }: { fondo?: string; children: ReactNode }) {
  return (
    <>
      <header className="contenedor py-[14px] lg:py-[22px]">
        <a href="/perla" aria-label={`${sitio.nombre}, inicio`}>
          <img src="/perla-marca/logo-horizontal.svg" alt="" width={210} height={23.53} className="h-[16.8px] w-[150px] lg:h-[23.53px] lg:w-[210px]" />
        </a>
      </header>
      <main className={fondo}>
        <div className="contenedor flex min-h-[70dvh] flex-col items-start justify-center gap-6 py-14 lg:py-28">{children}</div>
      </main>
    </>
  )
}

const param = (k: string) => new URLSearchParams(window.location.search).get(k) ?? ''
// BanxPay regresa a success_url?checkout_id=bxcs_…
const cobroDeUrl = () => param('checkout_id')

type ReservaPublica = {
  codigo: string; estado: string; nombre: string; correo: string | null; habitacion: string
  entrada: string; salida: string; noches: number; huespedes: number; total_centavos: number
}

export function Exito() {
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'pendiente'>(() => (cobroDeUrl().startsWith('bxcs_') ? 'cargando' : 'pendiente'))
  const [reserva, setReserva] = useState<ReservaPublica | null>(null)

  useEffect(() => {
    document.title = `Reserva confirmada · ${sitio.nombre}`
    const id = cobroDeUrl()
    if (!id.startsWith('bxcs_')) return
    // Si el webhook todavía no llega, la función confirma aquí (es idempotente).
    llamar<{ pagado?: boolean; reserva?: ReservaPublica }>('sesion', { checkout_id: id })
      .then(({ datos }) => {
        if (datos.pagado && datos.reserva) {
          setReserva(datos.reserva)
          setEstado('listo')
        } else setEstado('pendiente')
      })
      .catch(() => setEstado('pendiente'))
  }, [])

  if (estado === 'cargando') {
    return (
      <Marco>
        <p className="etiqueta">Reserva</p>
        <h1 className="titular-l" role="status">Confirmando tu pago…</h1>
      </Marco>
    )
  }

  if (!reserva) {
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

  const conflicto = reserva.estado === 'conflicto'
  return (
    <Marco>
      <p className="etiqueta">Reserva {reserva.codigo}</p>
      <h1 className="titular-xl">{conflicto ? 'Recibimos tu pago' : 'Lo bueno te espera adentro'}</h1>
      <p className="mono-lead max-w-[640px]">
        {conflicto
          ? 'Mientras pagabas, alguien más tomó esas fechas. No te preocupes: ya avisamos al hotel y te contactamos hoy para reubicarte o reembolsarte completo.'
          : `Gracias, ${reserva.nombre}. Tu reserva está pagada y confirmada. Te mandamos los detalles a ${reserva.correo}.`}
      </p>
      <dl className="mono-cuerpo grid w-full max-w-[640px] grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t-[1.5px] border-noche pt-4">
        <dt className="etiqueta pt-1">Habitación</dt>
        <dd>{reserva.habitacion}</dd>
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
        <a className={claseBoton('primario')} href="/perla#como-llegar">
          Cómo llegar
        </a>
        <a className={claseBoton('secundario')} href={enlaceWhatsApp(`Hola, tengo la reserva ${reserva.codigo}.`)}>
          Escribir por WhatsApp
        </a>
      </div>
    </Marco>
  )
}

export function Cancelada() {
  useEffect(() => {
    document.title = `Pago cancelado · ${sitio.nombre}`
    // Libera las fechas de inmediato (cancel_url trae el id de la reserva).
    const id = param('reserva')
    if (id) llamar('cancelar', { reserva: id }).catch(() => {})
  }, [])

  return (
    <Marco fondo="bg-arena">
      <p className="etiqueta">Pago cancelado</p>
      <h1 className="titular-l">No se hizo ningún cargo</h1>
      <p className="mono-lead max-w-[640px]">Liberamos las fechas que habías elegido. Puedes intentar de nuevo cuando quieras.</p>
      <a className={claseBoton('primario')} href="/perla#habitaciones">
        Volver a las habitaciones
      </a>
    </Marco>
  )
}
