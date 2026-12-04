import { useEffect, useState, type ReactNode } from 'react'
import { enlaceMaps, enlaceWhatsApp, hayWhatsApp, sitio, texto, formatoMXN } from '../../supabase/functions/perla-reservas/sitio'
import { fechaCorta, nombreDia, nombreMes } from '../../supabase/functions/perla-reservas/fechas'
import { claseBoton, cx } from './estilos'
import { Foto } from './ui'
import { llamar } from './api'

const BOTON_BORDE = 'border-arena! text-arena! hover:bg-arena! hover:text-noche!'
const d = sitio.direccion

/** Marco de noche para las páginas de regreso del pago (BanxPay): logo al centro. */
function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-noche text-arena">
      <header className="contenedor flex justify-center pt-10 lg:pt-14">
        <a href="/perla" aria-label={`${sitio.nombre}, inicio`}>
          {/* logo-centrado en arena: el SVG es noche, se aclara con filtro */}
          <img
            src="/perla-marca/logo-centrado.svg"
            alt=""
            width={190}
            height={73.56}
            className="h-[70px] w-[180px] brightness-0 invert-[.93] sepia-[.15] lg:h-[101px] lg:w-[260px]"
          />
        </a>
      </header>
      <main className="contenedor flex flex-1 flex-col items-center gap-7 py-10 text-center lg:gap-9 lg:py-14">{children}</main>
      <footer className="contenedor flex flex-col items-center gap-4 pb-10 text-center lg:pb-14">
        <img src="/perla-marca/personaje.svg" alt="" width={220} height={231} className="h-[84px] w-[80px] lg:h-[116px] lg:w-[110px]" />
        <p className="etiqueta opacity-70">
          {d.calle} · {d.colonia} · {d.ciudad}
        </p>
      </footer>
    </div>
  )
}

const Sello = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cx('etiqueta inline-flex items-center gap-2 rounded-full border border-current px-[14px] py-2', className)}>{children}</p>
)

const param = (k: string) => new URLSearchParams(window.location.search).get(k) ?? ''
// BanxPay regresa a success_url?checkout_id=bxcs_…
const cobroDeUrl = () => param('checkout_id')

type ReservaPublica = {
  codigo: string; estado: string; nombre: string; correo: string | null; habitacion: string
  entrada: string; salida: string; noches: number; huespedes: number; total_centavos: number
}

// Solo en desarrollo: /perla/reserva/exito?demo=1 (o demo=conflicto) pinta el boleto sin pagar.
const demo = (): ReservaPublica | null =>
  import.meta.env.DEV && param('demo')
    ? {
        codigo: 'PE-4F2A9C', estado: param('demo') === 'conflicto' ? 'conflicto' : 'pagada', nombre: 'Mariana', correo: 'mariana@correo.mx',
        habitacion: texto(sitio.habitaciones[0].nombre), entrada: '2027-02-12', salida: '2027-02-15', noches: 3, huespedes: 2, total_centavos: 480000,
      }
    : null

/** Archivo .ics con la estancia, para «Agregar al calendario». */
function enlaceCalendario(r: ReservaPublica): string {
  const f = (s: string) => s.replaceAll('-', '')
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Perla Escondida//Reservas//ES', 'BEGIN:VEVENT',
    `UID:${r.codigo}@perlaescondida`, `DTSTAMP:${f(r.entrada)}T000000Z`,
    `DTSTART;VALUE=DATE:${f(r.entrada)}`, `DTEND;VALUE=DATE:${f(r.salida)}`,
    `SUMMARY:${sitio.nombre} · ${r.habitacion}`,
    `LOCATION:${d.calle}\\, ${d.colonia}\\, ${d.ciudad}\\, ${d.estado}`,
    `DESCRIPTION:Reserva ${r.codigo}. Entrada desde las ${texto(sitio.estancia.checkIn)}\\, salida antes de las ${texto(sitio.estancia.checkOut)}.`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`
}

/** Día grande del boleto: «VIERNES / 12 / febrero 2027 / desde las 15:00». */
function Dia({ titulo, fecha, hora }: { titulo: string; fecha: string; hora: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="etiqueta opacity-60">{titulo}</dt>
      <dd className="flex flex-col">
        <span className="etiqueta">{nombreDia(fecha)}</span>
        <span className="font-titular text-[64px] leading-[0.9] tracking-[-0.02em] lg:text-[84px]">{+fecha.slice(8, 10)}</span>
        <span className="mono-cuerpo">
          {nombreMes(+fecha.slice(5, 7) - 1)} {fecha.slice(0, 4)}
        </span>
        <span className="mono-nota opacity-70">{hora}</span>
        <span className="sr-only">{fechaCorta(fecha)}</span>
      </dd>
    </div>
  )
}

/** El boleto: foto, código, fechas y total, con talón perforado. */
function Boleto({ r }: { r: ReservaPublica }) {
  const [copiado, setCopiado] = useState(false)
  const hab = sitio.habitaciones.find((h) => texto(h.nombre) === r.habitacion)
  // Mientras el cuarto no tenga foto, se usa la de la casa.
  const foto = hab?.foto ?? sitio.textos.hero.foto
  const copiar = () =>
    navigator.clipboard?.writeText(r.codigo).then(() => {
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1800)
    })

  return (
    <article
      aria-label={`Reserva ${r.codigo}`}
      className="grid w-full max-w-[920px] overflow-hidden rounded-[10px] bg-arena text-left text-noche shadow-[0_30px_80px_-20px_rgba(0,0,0,.7)] lg:grid-cols-[340px_1fr]"
    >
      <Foto foto={foto} prioridad className="h-[190px] lg:h-full lg:min-h-[420px]" />
      <div className="flex flex-col">
        <div className="flex flex-col gap-6 p-6 lg:p-9">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="etiqueta opacity-60">{hab?.numero ?? 'Habitación'}</p>
              <h2 className="titular-s">{r.habitacion}</h2>
            </div>
            <Sello className="shrink-0 border-cactus bg-cactus text-arena">
              <span aria-hidden="true">✓</span> Pagada
            </Sello>
          </div>
          <dl className="grid grid-cols-[1fr_auto_1fr] items-start gap-3">
            <Dia titulo="Entrada" fecha={r.entrada} hora={`desde las ${texto(sitio.estancia.checkIn)}`} />
            <span aria-hidden="true" className="self-center font-titular text-[32px] opacity-40">→</span>
            <Dia titulo="Salida" fecha={r.salida} hora={`antes de las ${texto(sitio.estancia.checkOut)}`} />
          </dl>
          <dl className="mono-cuerpo grid grid-cols-3 gap-3 border-t-[1.5px] border-noche pt-4">
            <div>
              <dt className="etiqueta opacity-60">Noches</dt>
              <dd>{r.noches}</dd>
            </div>
            <div>
              <dt className="etiqueta opacity-60">Huéspedes</dt>
              <dd>{r.huespedes}</dd>
            </div>
            <div>
              <dt className="etiqueta opacity-60">Total</dt>
              <dd>{formatoMXN(r.total_centavos / 100)} MXN</dd>
            </div>
          </dl>
        </div>

        {/* Talón: línea punteada con las dos muescas del boleto */}
        <div className="relative mt-auto" aria-hidden="true">
          <div className="border-t-2 border-dashed border-noche/35" />
          <span className="absolute top-0 -left-3 size-6 -translate-y-1/2 rounded-full bg-noche" />
          <span className="absolute top-0 -right-3 size-6 -translate-y-1/2 rounded-full bg-noche" />
        </div>
        <div className="flex items-end justify-between gap-4 bg-caqui/45 p-6 lg:px-9">
          <div className="flex flex-col gap-1">
            <p className="etiqueta opacity-60">Tu código</p>
            <p className="font-titular text-[40px] leading-none tracking-[0.04em] lg:text-[52px]">{r.codigo}</p>
          </div>
          <button type="button" onClick={copiar} className="etiqueta min-h-[44px] rounded-full border-[1.5px] border-noche px-4 transition-colors hover:bg-noche hover:text-arena">
            <span role="status">{copiado ? 'Copiado' : 'Copiar'}</span>
          </button>
        </div>
      </div>
    </article>
  )
}

export function Exito() {
  const [reserva, setReserva] = useState<ReservaPublica | null>(demo)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'pendiente'>(() =>
    demo() ? 'listo' : cobroDeUrl().startsWith('bxcs_') ? 'cargando' : 'pendiente',
  )

  useEffect(() => {
    document.title = `Reserva confirmada · ${sitio.nombre}`
    const id = cobroDeUrl()
    if (demo() || !id.startsWith('bxcs_')) return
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
        <Sello>Reserva</Sello>
        <h1 className="titular-l" role="status">Confirmando tu pago…</h1>
        <span aria-hidden="true" className="size-8 animate-spin rounded-full border-2 border-arena/25 border-t-arena motion-reduce:animate-none" />
      </Marco>
    )
  }

  if (!reserva) {
    return (
      <Marco>
        <Sello>Reserva</Sello>
        <h1 className="titular-l max-w-[760px]">Estamos confirmando tu pago</h1>
        <p className="mono-lead max-w-[640px]">
          Si ya pagaste, en unos minutos te llega un correo con tu código.
          {hayWhatsApp() ? ' Si no llega, escríbenos por WhatsApp y lo revisamos.' : ' Revisa también tu carpeta de correo no deseado.'}
        </p>
        {hayWhatsApp() ? (
          <a className={claseBoton('claro')} href={enlaceWhatsApp('Hola, acabo de pagar una reserva en Perla Escondida.')}>
            Escribir por WhatsApp
          </a>
        ) : (
          <a className={claseBoton('claro')} href="/perla">
            Volver al inicio
          </a>
        )}
      </Marco>
    )
  }

  if (reserva.estado === 'conflicto') {
    return (
      <Marco>
        <Sello className="border-sol text-sol">Reserva {reserva.codigo}</Sello>
        <h1 className="titular-l max-w-[760px]">Recibimos tu pago</h1>
        <p className="mono-lead max-w-[640px]">
          Mientras pagabas, alguien más tomó esas fechas. No te preocupes: ya avisamos al hotel y te contactamos hoy para reubicarte o
          reembolsarte completo.
        </p>
        {hayWhatsApp() && (
          <a className={claseBoton('claro')} href={enlaceWhatsApp(`Hola, tengo la reserva ${reserva.codigo} y las fechas se ocuparon.`)}>
            Escribir por WhatsApp
          </a>
        )}
      </Marco>
    )
  }

  return (
    <Marco>
      <Sello className="border-sol text-sol">
        <span aria-hidden="true">✓</span> Reserva confirmada
      </Sello>
      <h1 className="flex flex-col items-center gap-1">
        <span className="script-l text-[52px] text-sol lg:text-[88px]">Gracias, {reserva.nombre}</span>
        <span className="titular-l max-w-[900px]">Lo bueno te espera adentro</span>
      </h1>
      <p className="mono-lead max-w-[640px]">
        Tu reserva está pagada y confirmada.{reserva.correo ? ` Te mandamos los detalles a ${reserva.correo}.` : ''}
      </p>
      <Boleto r={reserva} />
      <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
        <a className={claseBoton('claro')} href={enlaceMaps()} target="_blank" rel="noreferrer">
          Cómo llegar
        </a>
        <a className={claseBoton('secundario', BOTON_BORDE)} href={enlaceCalendario(reserva)} download={`perla-escondida-${reserva.codigo}.ics`}>
          Agregar al calendario
        </a>
        {hayWhatsApp() && (
          <a className={claseBoton('secundario', BOTON_BORDE)} href={enlaceWhatsApp(`Hola, tengo la reserva ${reserva.codigo}.`)}>
            Escribir por WhatsApp
          </a>
        )}
      </div>
      {hayWhatsApp() && (
        <p className="mono-nota max-w-[520px] opacity-70">¿Llegas tarde o necesitas algo? Escríbenos con tu código y lo resolvemos.</p>
      )}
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
    <Marco>
      <Sello>Pago cancelado</Sello>
      <h1 className="titular-l max-w-[760px]">No se hizo ningún cargo</h1>
      <p className="mono-lead max-w-[640px]">Liberamos las fechas que habías elegido. Puedes intentar de nuevo cuando quieras.</p>
      <a className={claseBoton('claro')} href="/perla#habitaciones">
        Volver a las habitaciones
      </a>
    </Marco>
  )
}
