'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { fechaCorta, MENSAJES_ERROR, noches as contarNoches, sumarMeses, validarRango, type ISO } from '@/lib/fechas'
import { claseBoton, cx } from '@/lib/estilos'
import { Calendario } from './Calendario'

export type HabitacionCliente = {
  id: string
  numero: string
  nombre: string
  detalles: string[]
  tarifaMXN: number
  maxHuespedes: number
}

export type ReglasCliente = {
  nochesMinimas: number
  nochesMaximas: number
  mesesAdelante: number
  checkIn: string
  checkOut: string
  cancelacion: string
  impuestos: string
}

type Disponibilidad = { hoy: ISO; ocupadas: Record<string, ISO[]>; error?: string }

// Una sola petición compartida por ambas tarjetas; se refresca al abrir.
let pendiente: Promise<Disponibilidad> | null = null
function cargarDisponibilidad(forzar = false): Promise<Disponibilidad> {
  if (!pendiente || forzar) {
    pendiente = fetch('/api/disponibilidad', { cache: 'no-store' })
      .then((r) => r.json() as Promise<Disponibilidad>)
      .catch(() => {
        pendiente = null
        return { hoy: '', ocupadas: {}, error: 'sin_conexion' }
      })
  }
  return pendiente
}

const mxn = (n: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n)

export function Reservador({
  habitacion,
  reglas,
  etiquetaBoton = 'Reservar',
  className,
}: {
  habitacion: HabitacionCliente
  reglas: ReglasCliente
  etiquetaBoton?: string
  className?: string
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [disp, setDisp] = useState<Disponibilidad | null>(null)
  const [entrada, setEntrada] = useState<ISO | null>(null)
  const [salida, setSalida] = useState<ISO | null>(null)
  const [huespedes, setHuespedes] = useState(Math.min(2, habitacion.maxHuespedes))
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const abrir = () => {
    setError(null)
    dialogo.current?.showModal()
    cargarDisponibilidad(true).then(setDisp)
  }
  const cerrar = () => dialogo.current?.close()

  // Si regresan con el botón "atrás" desde Stripe, el diálogo no debe quedar bloqueado.
  useEffect(() => {
    const f = () => setEnviando(false)
    window.addEventListener('pageshow', f)
    return () => window.removeEventListener('pageshow', f)
  }, [])

  const ocupadas = new Set(disp?.ocupadas[habitacion.id] ?? [])
  const hoy = disp?.hoy || null
  const n = entrada && salida ? contarNoches(entrada, salida) : 0
  const total = n * habitacion.tarifaMXN

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    if (!hoy) return setError('Todavía estamos cargando la disponibilidad.')
    const motivo = validarRango(entrada, salida, { ...reglas, hoy, ocupadas })
    if (motivo) return setError(MENSAJES_ERROR[motivo])

    const f = new FormData(e.currentTarget)
    setEnviando(true)
    try {
      const r = await fetch('/api/reservar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          habitacion: habitacion.id,
          entrada,
          salida,
          huespedes,
          nombre: f.get('nombre'),
          correo: f.get('correo'),
          telefono: f.get('telefono'),
        }),
      })
      const datos = (await r.json().catch(() => ({}))) as { url?: string; mensaje?: string; error?: string }
      if (r.ok && datos.url) {
        window.location.assign(datos.url)
        return
      }
      if (datos.error === 'fechas_ocupadas') {
        setSalida(null)
        cargarDisponibilidad(true).then(setDisp)
      }
      setError(datos.mensaje ?? 'Algo salió mal. Intenta de nuevo.')
    } catch {
      setError('No hay conexión. Revisa tu internet e intenta de nuevo.')
    }
    setEnviando(false)
  }

  return (
    <>
      <button type="button" className={claseBoton('primario', className)} onClick={abrir} aria-haspopup="dialog">
        {etiquetaBoton}
        <span className="sr-only"> {habitacion.nombre}</span>
      </button>

      <dialog
        ref={dialogo}
        aria-labelledby={`${id}-titulo`}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-arena p-0 text-noche backdrop:bg-noche/70 md:m-auto md:h-auto md:max-h-[92dvh] md:max-w-[760px] md:rounded-[4px]"
        onClick={(e) => e.target === dialogo.current && cerrar()}
      >
        <form onSubmit={enviar} className="flex min-h-full flex-col">
          <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-noche bg-arena px-5 py-4 md:px-8">
            <div>
              <p className="etiqueta">{habitacion.numero} · {mxn(habitacion.tarifaMXN)} / noche</p>
              <h2 id={`${id}-titulo`} className="titular-s mt-1">
                {habitacion.nombre}
              </h2>
            </div>
            <button
              type="button"
              onClick={cerrar}
              className="etiqueta min-h-11 shrink-0 rounded-full border border-noche px-4"
              aria-label="Cerrar"
            >
              Cerrar
            </button>
          </div>

          <div className="flex flex-col gap-8 px-5 py-6 md:px-8">
            <fieldset>
              <legend className="etiqueta mb-3">1 · Fechas</legend>
              {!disp ? (
                <p className="mono-cuerpo" role="status">
                  Cargando disponibilidad…
                </p>
              ) : disp.error || !hoy ? (
                <p className="mono-cuerpo" role="alert">
                  No pudimos cargar el calendario. Recarga la página o escríbenos por WhatsApp.
                </p>
              ) : (
                <Calendario
                  hoy={hoy}
                  limite={sumarMeses(hoy, reglas.mesesAdelante)}
                  nochesMaximas={reglas.nochesMaximas}
                  ocupadas={ocupadas}
                  entrada={entrada}
                  salida={salida}
                  onCambiar={(a, b) => {
                    setEntrada(a)
                    setSalida(b)
                    setError(null)
                  }}
                />
              )}
              <dl className="mt-4 grid grid-cols-2 gap-4 border-t-[1.5px] border-noche pt-4">
                <div>
                  <dt className="etiqueta">Entrada</dt>
                  <dd className="mono-cuerpo">{entrada ? fechaCorta(entrada) : '—'}</dd>
                  <dd className="mono-nota">desde las {reglas.checkIn}</dd>
                </div>
                <div>
                  <dt className="etiqueta">Salida</dt>
                  <dd className="mono-cuerpo">{salida ? fechaCorta(salida) : '—'}</dd>
                  <dd className="mono-nota">antes de las {reglas.checkOut}</dd>
                </div>
              </dl>
            </fieldset>

            <fieldset>
              <legend className="etiqueta mb-3">2 · Huéspedes</legend>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Número de huéspedes">
                {Array.from({ length: habitacion.maxHuespedes }, (_, i) => i + 1).map((k) => (
                  <label
                    key={k}
                    className={cx(
                      'etiqueta flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-noche px-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2',
                      huespedes === k && 'bg-noche text-arena',
                    )}
                  >
                    <input
                      type="radio"
                      name="huespedes"
                      value={k}
                      checked={huespedes === k}
                      onChange={() => setHuespedes(k)}
                      className="sr-only"
                    />
                    {k} {k === 1 ? 'persona' : 'personas'}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="grid gap-4 md:grid-cols-2">
              <legend className="etiqueta mb-3">3 · Tus datos</legend>
              <Campo label="Nombre completo" name="nombre" autoComplete="name" className="md:col-span-2" />
              <Campo label="Correo" name="correo" type="email" autoComplete="email" />
              <Campo label="Teléfono (WhatsApp)" name="telefono" type="tel" autoComplete="tel" inputMode="tel" />
            </fieldset>

            <section aria-labelledby={`${id}-resumen`} className="rounded-[4px] bg-caqui p-5">
              <h3 id={`${id}-resumen`} className="etiqueta mb-3">
                Resumen
              </h3>
              {n > 0 ? (
                <>
                  <p className="mono-cuerpo">
                    {mxn(habitacion.tarifaMXN)} × {n} {n === 1 ? 'noche' : 'noches'}
                  </p>
                  <p className="titular-s mt-1" aria-live="polite">
                    Total {mxn(total)} MXN
                  </p>
                </>
              ) : (
                <p className="mono-cuerpo">Elige entrada y salida para ver el total.</p>
              )}
              <p className="mono-nota mt-3">{reglas.impuestos}</p>
              <p className="mono-nota mt-1">{reglas.cancelacion}</p>
            </section>

            {error && (
              <p role="alert" className="mono-cuerpo rounded-[4px] border-[1.5px] border-madera px-4 py-3 text-madera">
                {error}
              </p>
            )}
          </div>

          <div className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t border-noche bg-arena px-5 py-4 md:flex-row md:items-center md:justify-between md:px-8">
            <p className="mono-nota">Pagas en la página segura de Stripe. Las fechas se apartan mientras pagas.</p>
            <button type="submit" className={claseBoton('primario')} disabled={enviando || n === 0}>
              {enviando ? 'Abriendo pago…' : n > 0 ? `Pagar ${mxn(total)}` : 'Pagar'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}

function Campo({
  label,
  className,
  ...p
}: { label: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cx('flex flex-col gap-1.5', className)}>
      <span className="etiqueta">{label}</span>
      <input
        required
        className="mono-cuerpo min-h-12 rounded-[4px] border-[1.5px] border-noche bg-arena px-3 py-2 placeholder:text-noche/50"
        {...p}
      />
    </label>
  )
}
