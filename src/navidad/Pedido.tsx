// 2 · Tu pedido (móvil 242:352). En escritorio: formulario a la izquierda y
// resumen fijo a la derecha, con el mismo estilo.
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { llamar } from './api'
import {
  LOCAL, cuantos, cx, fechaCorta, horaCorta, horasPedido, pesos, primeraEntrega, reloj, revisarEntrega, totalLineas,
  type Linea, type MenuDatos,
} from './datos'
import { Encabezado } from './partes'

type Errores = { lineas: Record<string, string>; entrega?: string; nombre?: string; whatsapp?: string; general?: string }

/** Campo con selector nativo (fecha u hora) y el texto con el formato del diseño. */
function CampoNativo({ tipo, etiqueta, valor, texto, vacio, min, max, onChange }: {
  tipo: 'date' | 'time'; etiqueta: string; valor: string; texto: string; vacio: string; min?: string; max?: string; onChange: (v: string) => void
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-[6px]">
      <span className="etq">{etiqueta}</span>
      <span className="campo">
        <span className={cx('whitespace-nowrap', !valor && 'font-normal text-cafe opacity-70')}>{valor ? texto : vacio}</span>
        <input
          type={tipo} value={valor} min={min} max={max} step={tipo === 'time' ? 900 : undefined}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* el navegador abre su propio selector */ } }}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </span>
    </label>
  )
}

function Campo({ etiqueta, error, children }: { etiqueta: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex w-full flex-col gap-[6px]">
      <span className="etq">{etiqueta}</span>
      {children}
      {error && <span role="alert" className="error">{error}</span>}
    </label>
  )
}

export function Pedido({ menu, lineas, cambiar, vaciar, irMenu, irRecibido }: {
  menu: MenuDatos; lineas: Linea[]; cambiar: (ls: Linea[]) => void; vaciar: () => void; irMenu: (ancla?: string) => void; irRecibido: (token: string) => void
}) {
  const [fecha, setFecha] = useState('')
  const [hora, setHora] = useState('')
  const [nombre, setNombre] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [notas, setNotas] = useState('')
  const [forma, setForma] = useState<'tarjeta' | 'transferencia' | 'efectivo'>(menu.tarjeta ? 'tarjeta' : menu.ajustes.spei_clabe ? 'transferencia' : 'efectivo')
  const [err, setErr] = useState<Errores>({ lineas: {} })
  const [enviando, setEnviando] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  // Reloj de Mazatlán: la hora del servidor más lo que lleva abierta la página.
  const [t0] = useState(() => Date.now())

  const paquete = (id: string) => menu.paquetes.find((p) => p.id === id)
  const vivas = lineas.filter((l) => paquete(l.paquete))
  const horas = horasPedido(vivas, menu.paquetes)
  const total = totalLineas(vivas, menu.paquetes)
  const anticipo = Math.round((total * menu.ajustes.anticipo_pct) / 100)
  const [primera] = useState(() => primeraEntrega(menu.ahora, horas))

  const editar = (uid: string, f: (l: Linea) => Linea | null) =>
    cambiar(lineas.flatMap((l) => (l.uid === uid ? (f(l) ? [f(l)!] : []) : [l])))
  const alternar = (l: Linea, g: string, max: number) => {
    const ya = l.guarniciones.includes(g)
    if (!ya && l.guarniciones.length >= max) return
    editar(l.uid, (x) => ({ ...x, guarniciones: ya ? x.guarniciones.filter((y) => y !== g) : [...x.guarniciones, g] }))
    setErr((e) => ({ ...e, lineas: { ...e.lineas, [l.uid]: '' } }))
  }

  async function enviar(ev: FormEvent) {
    ev.preventDefault()
    const e: Errores = { lineas: {} }
    for (const l of vivas) {
      const p = paquete(l.paquete)!
      if (p.agotado) e.lineas[l.uid] = 'Se nos agotó, mijo. Quítalo de tu pedido.'
      else if (l.guarniciones.length !== p.guarniciones_n) e.lineas[l.uid] = `Te ${p.guarniciones_n - l.guarniciones.length === 1 ? 'falta 1 guarnición' : `faltan ${p.guarniciones_n - l.guarniciones.length} guarniciones`}, mijo.`
    }
    e.entrega = revisarEntrega(fecha, hora, menu, reloj(menu.ahora, t0), horas) ?? undefined
    if (nombre.trim().length < 2) e.nombre = '¿A nombre de quién va el pedido?'
    if (whatsapp.replace(/\D/g, '').length !== 10) e.whatsapp = 'Escribe tu WhatsApp a 10 dígitos.'
    setErr(e)
    if (Object.values(e.lineas).some(Boolean) || e.entrega || e.nombre || e.whatsapp) {
      requestAnimationFrame(() => form.current?.querySelector('[role="alert"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return
    }
    setEnviando(true)
    try {
      const { ok, datos } = await llamar<{ token?: string; url?: string | null }>('pedir', {
        items: vivas.map((l) => ({ paquete: l.paquete, cantidad: l.cantidad, guarniciones: l.guarniciones })),
        fecha, hora, nombre, whatsapp, notas, forma_anticipo: forma,
      })
      if (!ok || !datos.token) { setErr({ lineas: {}, general: datos.mensaje ?? 'Algo salió mal, mijo. Intenta de nuevo.' }); return }
      vaciar()
      if (datos.url) window.location.assign(datos.url)
      else irRecibido(datos.token)
    } catch {
      setErr({ lineas: {}, general: 'No hay conexión, mijo. Revisa tu internet e intenta de nuevo.' })
    } finally {
      setEnviando(false)
    }
  }

  const cabecera = (
    <Encabezado alInicio={() => irMenu()}>
      <button type="button" onClick={() => irMenu()} className="chip">← Menú</button>
    </Encabezado>
  )

  if (!vivas.length) {
    return (
      <>
        {cabecera}
        <main className="contenedor flex flex-col items-start gap-[18px] pt-[8px] pb-[28px]">
          <h1 className="m-0 font-titulo text-[30px] font-normal text-rojo">TU PEDIDO</h1>
          <p className="m-0 w-full rounded-[18px] bg-card p-[16px] text-[15px] font-semibold text-cafe">Todavía no llevas nada, mijo. Escoge tu paquete y aquí lo armamos.</p>
          <button type="button" onClick={() => irMenu('paquetes')} className="boton bg-azul px-[28px] py-[16px] text-[16px]">Ver los paquetes</button>
        </main>
      </>
    )
  }

  return (
    <>
      {cabecera}
      <main className="contenedor pt-[8px] pb-[28px]">
        <form ref={form} onSubmit={enviar} noValidate className="mx-auto flex max-w-[1100px] flex-col gap-[18px] lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-x-[56px]">
          <div className="flex flex-col items-start gap-[18px]">
            <h1 className="m-0 font-titulo text-[30px] font-normal text-rojo lg:text-[44px]">TU PEDIDO</h1>

            {vivas.map((l) => {
              const p = paquete(l.paquete)!
              return (
                <section key={l.uid} aria-label={p.nombre} className="flex w-full flex-col gap-[10px] rounded-[18px] bg-card p-[16px]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-[2px]">
                      <h2 className="m-0 font-titulo text-[18px] font-normal text-rojo uppercase">{p.nombre}</h2>
                      <p className="m-0 text-[13px] text-cafe">Paquete para 10 personas · <strong className={p.horas_anticipacion > 24 ? 'text-rojo' : 'text-azul'}>pídelo {p.horas_anticipacion} h antes</strong></p>
                    </div>
                    <p className="m-0 font-titulo text-[20px] whitespace-nowrap text-azul">{pesos(p.precio_centavos * l.cantidad)}</p>
                  </div>
                  <div className="flex items-center gap-[10px]">
                    <button type="button" className="chip" aria-label={l.cantidad === 1 ? `Quitar ${p.nombre}` : 'Un paquete menos'} onClick={() => editar(l.uid, (x) => (x.cantidad > 1 ? { ...x, cantidad: x.cantidad - 1 } : null))}>−</button>
                    <p className="m-0 font-titulo text-[18px] text-rojo" aria-live="polite">{l.cantidad}</p>
                    <button type="button" className="chip" aria-label="Un paquete más" onClick={() => editar(l.uid, (x) => ({ ...x, cantidad: Math.min(50, x.cantidad + 1) }))}>+</button>
                    <p className="m-0 text-[13px] font-semibold text-cafe">{l.cantidad === 1 ? 'paquete' : 'paquetes'}</p>
                  </div>
                  {p.guarniciones_n > 0 ? (
                    <>
                      <p className="etq m-0">Guarniciones · elige {p.guarniciones_n === 2 ? 'dos' : p.guarniciones_n}</p>
                      <div className="flex flex-wrap gap-[8px]">
                        {menu.guarniciones.map((g) => {
                          const on = l.guarniciones.includes(g.id)
                          return (
                            <button key={g.id} type="button" aria-pressed={on} onClick={() => alternar(l, g.id, p.guarniciones_n)}
                              className={cx('chip', on && 'chip-on', !on && l.guarniciones.length >= p.guarniciones_n && 'chip-apagado')}>
                              {g.nombre}
                            </button>
                          )
                        })}
                      </div>
                    </>
                  ) : (
                    <p className="m-0 text-[13px] text-cafe">Ya incluye ensalada fresca y pan.</p>
                  )}
                  {err.lineas[l.uid] && <p role="alert" className="error">{err.lineas[l.uid]}</p>}
                </section>
              )
            })}

            <button type="button" onClick={() => irMenu('paquetes')} className="chip">+ Agregar otro paquete</button>

            <h2 className="seccion">ENTREGA</h2>
            <div className="flex w-full gap-[12px]">
              <CampoNativo tipo="date" etiqueta="Fecha" valor={fecha} texto={fecha ? fechaCorta(fecha) : ''} vacio="¿Qué día?" min={primera.slice(0, 10)} max={menu.ajustes.fecha_ultima ?? undefined}
                onChange={(v) => { setFecha(v); setErr((e) => ({ ...e, entrega: undefined })) }} />
              <CampoNativo tipo="time" etiqueta="Hora" valor={hora} texto={hora ? horaCorta(hora) : ''} vacio="¿A qué hora?" min={menu.ajustes.hora_desde?.slice(0, 5)} max={menu.ajustes.hora_hasta?.slice(0, 5)}
                onChange={(v) => { setHora(v); setErr((e) => ({ ...e, entrega: undefined })) }} />
            </div>
            {err.entrega && <p role="alert" className="error">{err.entrega}</p>}
            <div className="flex w-full flex-wrap gap-[8px]">
              <span className="chip chip-on">Paso a recogerlo</span>
              <span className="chip chip-apagado" aria-disabled="true">A domicilio · próximamente</span>
            </div>
            <p className="m-0 text-[13px] text-cafe">
              Recoges en {LOCAL.replace(', Mazatlán', '')}. {horas > 24 ? `Este pedido se hace con ${horas} horas de anticipación.` : `Se pide con ${horas} horas de anticipación.`}
            </p>

            <h2 className="seccion">TUS DATOS</h2>
            <Campo etiqueta="Nombre" error={err.nombre}>
              <input className="campo" value={nombre} onChange={(e) => { setNombre(e.target.value); setErr((x) => ({ ...x, nombre: undefined })) }} placeholder="¿A nombre de quién?" autoComplete="name" maxLength={120} />
            </Campo>
            <Campo etiqueta="WhatsApp" error={err.whatsapp}>
              <input className="campo" value={whatsapp} onChange={(e) => { setWhatsapp(e.target.value); setErr((x) => ({ ...x, whatsapp: undefined })) }} placeholder="669 000 0000" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} />
            </Campo>
            <Campo etiqueta="Notas para la tía">
              <textarea className="campo min-h-[52px] resize-y" rows={1} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Alergias, cambios o indicaciones" maxLength={500} />
            </Campo>

            <h2 className="seccion">ANTICIPO</h2>
            <p className="m-0 text-[13px] text-cafe">
              Para apartar tu fecha necesitamos el {menu.ajustes.anticipo_pct}%: <b className="text-rojo">{pesos(anticipo)}</b>. Sin anticipo la fecha no queda apartada. El resto lo pagas al recoger.
            </p>
            <div className="flex w-full flex-wrap gap-[8px]" role="group" aria-label="Cómo pagas el anticipo">
              {menu.tarjeta && (
                <button type="button" aria-pressed={forma === 'tarjeta'} onClick={() => setForma('tarjeta')} className={cx('chip', forma === 'tarjeta' && 'chip-on')}>
                  Con tarjeta
                </button>
              )}
              {menu.ajustes.spei_clabe && (
                <button type="button" aria-pressed={forma === 'transferencia'} onClick={() => setForma('transferencia')} className={cx('chip', forma === 'transferencia' && 'chip-on')}>
                  Por transferencia
                </button>
              )}
              <button type="button" aria-pressed={forma === 'efectivo'} onClick={() => setForma('efectivo')} className={cx('chip', forma === 'efectivo' && 'chip-on')}>
                En efectivo en sucursal
              </button>
            </div>
            <p className="m-0 text-[13px] text-cafe">
              {forma === 'tarjeta' ? 'Al enviar te llevamos a pagar el anticipo.'
                : forma === 'transferencia' ? 'Al enviar te damos la CLABE; transfieres y mandas tu comprobante por WhatsApp.'
                : `Al enviar, pasa a dejar el anticipo a ${LOCAL.replace(', Mazatlán', '')}.`}
            </p>
          </div>

          <div className="flex flex-col gap-[18px] lg:sticky lg:top-[24px] lg:pt-[72px]">
            <section aria-label="Resumen" className="flex w-full flex-col gap-[10px] rounded-[18px] bg-card p-[16px]">
              {vivas.map((l) => {
                const p = paquete(l.paquete)!
                return (
                  <div key={l.uid} className="flex items-center justify-between gap-3">
                    <p className="m-0 text-[14px] font-semibold text-cafe">{l.cantidad} {l.cantidad === 1 ? 'paquete' : 'paquetes'} · {p.nombre}</p>
                    <p className="m-0 font-titulo text-[16px] text-azul">{pesos(p.precio_centavos * l.cantidad)}</p>
                  </div>
                )
              })}
              <div className="flex items-center justify-between font-titulo">
                <p className="m-0 text-[18px] text-rojo">TOTAL</p>
                <p className="m-0 text-[28px] text-azul">{pesos(total)}</p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="m-0 text-[14px] font-semibold text-cafe">Anticipo {forma === 'tarjeta' ? 'hoy, con tarjeta' : forma === 'transferencia' ? 'por transferencia' : 'en efectivo en sucursal'}</p>
                <p className="m-0 font-titulo text-[16px] text-azul">{pesos(anticipo)}</p>
              </div>
            </section>
            {err.general && <p role="alert" className="error text-center">{err.general}</p>}
            <button type="submit" disabled={enviando} className="boton w-full bg-rojo px-[28px] py-[18px] text-[18px]">
              {enviando ? 'Enviando…' : forma === 'tarjeta' ? 'Enviar y pagar anticipo' : 'Enviar pedido'}
            </button>
            <p className="m-0 text-center text-[13px] text-cafe">
              Al enviarlo, la tía te escribe por WhatsApp para confirmar tu pedido. Llevas {cuantos(vivas)} {cuantos(vivas) === 1 ? 'paquete' : 'paquetes'}.
            </p>
          </div>
        </form>
      </main>
    </>
  )
}
