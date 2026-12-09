
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { diaSemana, fechaLarga, nochesEntre, nombreMes, sumarDias, sumarMeses, type ISO } from '../../supabase/functions/perla-reservas/fechas'
import { cx } from './estilos'

type Props = {
  hoy: ISO
  /** Última fecha de entrada permitida. */
  limite: ISO
  nochesMaximas: number
  ocupadas: ReadonlySet<ISO>
  entrada: ISO | null
  salida: ISO | null
  onCambiar: (entrada: ISO | null, salida: ISO | null) => void
}

const SEMANA = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do']
const SEMANA_LARGA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const primeroDeMes = (s: ISO) => `${s.slice(0, 7)}-01`

/** Calendario de rango (entrada → salida). Semana de lunes a domingo. */
export function Calendario({ hoy, limite, nochesMaximas, ocupadas, entrada, salida, onCambiar }: Props) {
  const [mes, setMes] = useState<ISO>(primeroDeMes(entrada ?? hoy))
  const [foco, setFoco] = useState<ISO>(entrada ?? hoy)
  const [hover, setHover] = useState<ISO | null>(null)
  const moverFoco = useRef(false)
  const raiz = useRef<HTMLDivElement>(null)

  const eligiendoSalida = entrada !== null && salida === null
  const mesMin = primeroDeMes(hoy)
  const mesMax = primeroDeMes(sumarDias(limite, nochesMaximas))

  /** ¿Se puede elegir este día en el paso actual? */
  const disponible = (d: ISO): { ok: boolean; motivo?: string } => {
    if (d < hoy) return { ok: false, motivo: 'pasado' }
    if (eligiendoSalida && d > entrada!) {
      const n = nochesEntre(entrada!, d)
      if (n.length > nochesMaximas) return { ok: false, motivo: 'demasiadas noches' }
      if (n.some((x) => ocupadas.has(x))) return { ok: false, motivo: 'ocupado' }
      return { ok: true }
    }
    if (d > limite) return { ok: false, motivo: 'fuera de temporada' }
    if (ocupadas.has(d)) return { ok: false, motivo: 'ocupado' }
    return { ok: true }
  }

  const elegir = (d: ISO) => {
    if (!disponible(d).ok) return
    if (eligiendoSalida && d > entrada!) onCambiar(entrada, d)
    else onCambiar(d, null)
  }

  // Lleva el foco del teclado al día activo después de moverlo con flechas.
  useEffect(() => {
    if (!moverFoco.current) return
    moverFoco.current = false
    raiz.current?.querySelector<HTMLButtonElement>(`[data-fecha="${foco}"]`)?.focus()
  }, [foco, mes])

  const teclado = (e: KeyboardEvent<HTMLButtonElement>, d: ISO) => {
    const saltos: Record<string, () => ISO> = {
      ArrowLeft: () => sumarDias(d, -1),
      ArrowRight: () => sumarDias(d, 1),
      ArrowUp: () => sumarDias(d, -7),
      ArrowDown: () => sumarDias(d, 7),
      Home: () => sumarDias(d, -((diaSemana(d) + 6) % 7)),
      End: () => sumarDias(d, 6 - ((diaSemana(d) + 6) % 7)),
      PageUp: () => sumarMeses(d, -1),
      PageDown: () => sumarMeses(d, 1),
    }
    const f = saltos[e.key]
    if (!f) return
    e.preventDefault()
    let nuevo = f()
    if (nuevo < hoy) nuevo = hoy
    const m = primeroDeMes(nuevo)
    if (m > mesMax) return
    moverFoco.current = true
    setFoco(nuevo)
    // Se ven dos meses en pantallas grandes: solo cambia si sale de ambos.
    if (m < mes || m > sumarMeses(mes, 1) || (m > mes && window.matchMedia('(max-width: 767px)').matches)) setMes(m)
  }

  const finRango = salida ?? (eligiendoSalida && hover && hover > entrada! && disponible(hover).ok ? hover : null)

  const meses = [mes, sumarMeses(mes, 1)]

  return (
    <div ref={raiz} className="select-none">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          className="etiqueta min-h-11 min-w-11 rounded-full border border-noche px-3 disabled:opacity-30"
          onClick={() => setMes(sumarMeses(mes, -1))}
          disabled={mes <= mesMin}
          aria-label="Mes anterior"
        >
          ←
        </button>
        <p className="etiqueta" aria-live="polite">
          {eligiendoSalida ? 'Ahora elige tu salida' : 'Elige tu entrada'}
        </p>
        <button
          type="button"
          className="etiqueta min-h-11 min-w-11 rounded-full border border-noche px-3 disabled:opacity-30"
          onClick={() => setMes(sumarMeses(mes, 1))}
          disabled={sumarMeses(mes, 1) >= mesMax}
          aria-label="Mes siguiente"
        >
          →
        </button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {meses.map((m, i) => (
          <Mes
            key={m}
            mes={m}
            className={i === 1 ? 'hidden md:block' : undefined}
            render={(d) => {
              const { ok, motivo } = disponible(d)
              const esEntrada = d === entrada
              const esSalida = d === salida
              const enRango = entrada && finRango && d > entrada && d < finRango
              const ocupado = ocupadas.has(d) && d >= hoy
              return (
                <button
                  type="button"
                  data-fecha={d}
                  tabIndex={d === foco ? 0 : -1}
                  onClick={() => elegir(d)}
                  onKeyDown={(e) => teclado(e, d)}
                  onMouseEnter={() => setHover(d)}
                  onFocus={() => setFoco(d)}
                  aria-disabled={!ok}
                  aria-pressed={esEntrada || esSalida}
                  aria-label={`${fechaLarga(d)}${esEntrada ? ', entrada' : ''}${esSalida ? ', salida' : ''}${!ok && motivo ? `, no disponible (${motivo})` : ''}`}
                  className={cx(
                    'relative flex aspect-square w-full items-center justify-center rounded-[4px] font-mono text-[14px] transition-colors',
                    ok && !esEntrada && !esSalida && 'hover:bg-caqui',
                    !ok && 'cursor-not-allowed text-noche/35',
                    ocupado && !ok && 'line-through decoration-1',
                    enRango && 'bg-caqui',
                    (esEntrada || esSalida) && 'bg-noche text-arena',
                    d === hoy && !esEntrada && !esSalida && 'underline underline-offset-4',
                  )}
                >
                  {+d.slice(8, 10)}
                </button>
              )
            }}
          />
        ))}
      </div>

      <p className="mono-nota mt-3 flex flex-wrap gap-x-4 gap-y-1 text-noche/80">
        <span>
          <span className="line-through">12</span> ocupado
        </span>
        <span>
          <span className="inline-block size-3 rounded-[2px] bg-noche align-middle" /> entrada / salida
        </span>
        <span>
          <span className="inline-block size-3 rounded-[2px] bg-caqui align-middle" /> tus noches
        </span>
      </p>
    </div>
  )
}

function Mes({ mes, render, className }: { mes: ISO; render: (d: ISO) => React.ReactNode; className?: string }) {
  const dias = useMemo(() => {
    const vacios = (diaSemana(mes) + 6) % 7
    const lista: (ISO | null)[] = Array(vacios).fill(null)
    for (let d = mes; d.slice(0, 7) === mes.slice(0, 7); d = sumarDias(d, 1)) lista.push(d)
    return lista
  }, [mes])
  const titulo = `${nombreMes(+mes.slice(5, 7) - 1)} ${mes.slice(0, 4)}`

  return (
    <div className={className}>
      <p className="etiqueta mb-2 text-center" id={`mes-${mes}`}>
        {titulo}
      </p>
      <div role="group" aria-labelledby={`mes-${mes}`}>
        <div className="mb-1 grid grid-cols-7 gap-1" aria-hidden="true">
          {SEMANA.map((s) => (
            <span key={s} className="etiqueta text-center text-[10px]! text-noche/70">
              {s}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {dias.map((d, i) => (d ? <div key={d}>{render(d)}</div> : <span key={`v${i}`} aria-hidden="true" />))}
        </div>
      </div>
      <span className="sr-only">Semanas de {SEMANA_LARGA[0]} a {SEMANA_LARGA[6]}.</span>
    </div>
  )
}
