// 3 · Pedido recibido (móvil 242:519). En escritorio va centrado, mismo estilo.
import { useEffect, useState, type ReactNode } from 'react'
import { llamar } from './api'
import { LOCAL, TELEFONO, WHATSAPP, fechaCorta, horaCorta, pesos, unir, type PedidoPublico, type Spei } from './datos'
import { Encabezado, Pie } from './partes'

function Dato({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-[13px] font-semibold whitespace-nowrap text-cafe">{k}</dt>
      <dd className="m-0 text-right text-[14px] font-bold text-rojo">{children}</dd>
    </div>
  )
}

function mensajeWhatsApp(p: PedidoPublico, comprobante = false): string {
  const lineas = [
    `Hola tía, hice el pedido ${p.folio} del menú navideño:`,
    ...p.items.map((i) => `• ${i.cantidad} × ${i.nombre}${i.guarniciones.length ? ` (${unir(i.guarniciones)})` : ''}`),
    `Entrega: ${fechaCorta(p.fecha)}, ${horaCorta(p.hora)}. Paso a recogerlo.`,
    `Total: ${pesos(p.total_centavos)} · Anticipo: ${pesos(p.anticipo_centavos)}${p.pagado_centavos >= p.anticipo_centavos ? ' (pagado)' : ''}`,
    `A nombre de ${p.nombre}.`,
    ...(comprobante ? ['Aquí va mi comprobante del anticipo:'] : []),
  ]
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(lineas.join('\n'))}`
}

export function Recibido({ token, irMenu }: { token: string; irMenu: () => void }) {
  const [p, setP] = useState<PedidoPublico | null>(null)
  const [tarjeta, setTarjeta] = useState(false)
  const [spei, setSpei] = useState<Spei | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando')
  const [pagando, setPagando] = useState(false)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    document.title = 'Pedido recibido · Doña Concha'
    llamar<{ pedido?: PedidoPublico; tarjeta?: boolean; spei?: Spei | null }>('pedido', { token })
      .then(({ datos }) => {
        if (!datos.pedido) return setEstado('error')
        setP(datos.pedido)
        setTarjeta(!!datos.tarjeta)
        setSpei(datos.spei ?? null)
        setEstado('listo')
      })
      .catch(() => setEstado('error'))
  }, [token])

  async function pagar(concepto: 'anticipo' | 'liquidacion') {
    setPagando(true)
    setAviso('')
    try {
      const { datos } = await llamar<{ url?: string; pagado?: boolean }>('pagar', { token, concepto })
      if (datos.url) return window.location.assign(datos.url)
      if (datos.pagado) return window.location.reload()
      setAviso(datos.mensaje ?? 'No pudimos abrir el pago. Intenta de nuevo.')
    } catch {
      setAviso('No hay conexión, mijo. Intenta de nuevo.')
    }
    setPagando(false)
  }

  const cabecera = (
    <Encabezado alInicio={irMenu}>
      <button type="button" onClick={irMenu} className="chip">Menú</button>
    </Encabezado>
  )

  if (estado !== 'listo' || !p) {
    return (
      <>
        {cabecera}
        <main className="contenedor flex min-h-[50dvh] flex-col items-center gap-[14px] pt-[36px] pb-[40px] text-center">
          <h1 className="m-0 font-titulo text-[26px] font-normal text-rojo" role="status">
            {estado === 'cargando' ? 'BUSCANDO TU PEDIDO…' : 'NO ENCONTRAMOS ESE PEDIDO'}
          </h1>
          {estado === 'error' && <p className="m-0 text-[15px] font-semibold text-cafe">Revisa la liga o llámanos al {TELEFONO}.</p>}
        </main>
        <Pie />
      </>
    )
  }

  const cancelado = p.estado === 'cancelado'
  const faltaAnticipo = Math.max(0, p.anticipo_centavos - p.pagado_centavos)
  const resto = Math.max(0, p.total_centavos - p.pagado_centavos)
  return (
    <>
      {cabecera}
      <main className="contenedor flex flex-col items-center gap-[14px] pt-[36px] pb-[40px]">
        <div className="flex w-full max-w-[520px] flex-col items-center gap-[14px]">
          <div className="flex size-[84px] items-center justify-center rounded-full bg-azul text-[40px] text-card" aria-hidden="true">✓</div>
          <p className="m-0 font-tia text-[52px] whitespace-nowrap text-rojo">¡Listo, mijo!</p>
          <h1 className="m-0 w-full text-center font-titulo text-[26px] font-normal text-rojo">{cancelado ? 'ESTE PEDIDO SE CANCELÓ' : 'RECIBIMOS TU PEDIDO'}</h1>
          <p className="m-0 w-full text-center text-[15px] font-semibold text-cafe">
            {cancelado ? `Si fue un error, llámanos al ${TELEFONO}.` : faltaAnticipo > 0 ? 'Tu fecha se aparta en cuanto recibamos el anticipo.' : 'Tu fecha ya está apartada. La tía te escribe por WhatsApp para confirmarlo.'}
          </p>

          <dl className="m-0 flex w-full flex-col gap-[10px] rounded-[18px] bg-card p-[18px]">
            <Dato k="Pedido">{p.folio}</Dato>
            {p.items.map((i, n) => (
              <div key={n} className="contents">
                <Dato k={p.items.length > 1 ? `Paquete ${n + 1}` : 'Paquete'}>{i.cantidad} × {i.nombre}</Dato>
                {i.guarniciones.length > 0 && <Dato k="Guarniciones">{unir(i.guarniciones_corto)}</Dato>}
              </div>
            ))}
            <Dato k="Entrega">{fechaCorta(p.fecha)}, {horaCorta(p.hora)}</Dato>
            <Dato k="Recoges en">{LOCAL.replace(', Col. Centro, Mazatlán', ', Centro')}</Dato>
            <Dato k="Total">{pesos(p.total_centavos)}</Dato>
            <Dato k="Anticipo">
              {pesos(p.anticipo_centavos)} · {faltaAnticipo === 0 ? 'pagado' : 'pendiente'}
            </Dato>
            <Dato k={resto === 0 ? 'Pagado' : 'Resta al recoger'}>{resto === 0 ? 'Todo liquidado' : pesos(resto - faltaAnticipo)}</Dato>
          </dl>

          {!cancelado && faltaAnticipo > 0 && (
            <section aria-label="Aparta tu fecha" className="flex w-full flex-col gap-[12px] rounded-[18px] border-2 border-rojo bg-card p-[18px]">
              <h2 className="m-0 font-titulo text-[18px] font-normal text-rojo uppercase">Aparta tu fecha</h2>
              <p className="m-0 text-[14px] text-cafe">
                Falta el anticipo de <b className="text-rojo">{pesos(faltaAnticipo)}</b>. Mientras no lo recibamos, la fecha no queda apartada.
              </p>
              {spei && (
                <div className="flex flex-col gap-[8px]">
                  <p className="etq m-0">1 · Transferencia (SPEI)</p>
                  <dl className="m-0 flex flex-col gap-[6px]">
                    {spei.banco && <Dato k="Banco">{spei.banco}</Dato>}
                    {spei.titular && <Dato k="Titular">{spei.titular}</Dato>}
                    <Dato k="CLABE"><span className="font-mono tracking-[0.5px]">{spei.clabe}</span></Dato>
                    <Dato k="Monto">{pesos(faltaAnticipo)}</Dato>
                    <Dato k="Concepto">{p.folio}</Dato>
                  </dl>
                  <button type="button" className="chip" onClick={() => navigator.clipboard?.writeText(spei.clabe).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2500) })}>
                    {copiado ? 'CLABE copiada ✓' : 'Copiar CLABE'}
                  </button>
                  <a href={mensajeWhatsApp(p, true)} target="_blank" rel="noopener noreferrer" className="boton w-full bg-rojo px-[20px] py-[14px] text-center text-[15px]">
                    Mandar mi comprobante por WhatsApp
                  </a>
                </div>
              )}
              <div className="flex flex-col gap-[4px]">
                <p className="etq m-0">{spei ? '2 · ' : ''}Efectivo en sucursal</p>
                <p className="m-0 text-[14px] text-cafe">Pasa a dejarlo a {LOCAL} y di tu pedido <b className="text-rojo">{p.folio}</b>.</p>
              </div>
            </section>
          )}
          {!cancelado && tarjeta && faltaAnticipo > 0 && (
            <button type="button" disabled={pagando} onClick={() => pagar('anticipo')} className="boton w-full bg-rojo px-[28px] py-[16px] text-[16px]">
              {pagando ? 'Abriendo el pago…' : `Pagar anticipo con tarjeta · ${pesos(faltaAnticipo)}`}
            </button>
          )}
          {!cancelado && tarjeta && faltaAnticipo === 0 && resto > 0 && (
            <button type="button" disabled={pagando} onClick={() => pagar('liquidacion')} className="chip">
              {pagando ? 'Abriendo el pago…' : `Pagar el resto con tarjeta · ${pesos(resto)}`}
            </button>
          )}
          {aviso && <p role="alert" className="error text-center">{aviso}</p>}
          {!cancelado && (
            <a href={mensajeWhatsApp(p)} target="_blank" rel="noopener noreferrer" className="chip w-full py-[14px] text-[15px]">
              Mandarle mi pedido a la tía por WhatsApp
            </a>
          )}
          <button type="button" onClick={irMenu} className="boton w-full bg-azul px-[28px] py-[16px] text-[16px]">Volver al menú</button>
        </div>
      </main>
      <Pie />
    </>
  )
}
