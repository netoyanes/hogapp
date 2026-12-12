// Doña Concha · POS — versión celular, a prueba de errores.
// Un paso por pantalla, botones grandes y el botón principal siempre dice qué
// falta. Usa las mismas reglas (logic.ts) y los mismos datos (store.ts) que la
// tablet; funciona sin internet igual.
//
//   Menú (Comida del día o Comida especial con su precio) → Orden → Cobro → Listo
import { useEffect, useState } from 'react'
import './concha.css'
import type { Descuento, FormaPago, Orden, Pago, Renglon } from './types'
import {
  aplicado, armarPagos, billetesSugeridos, comidasEnOrden, fechaLarga, fechaLocal, folioTxt,
  esCargo, pesos, siguienteFolio, totales, turnoDelDia, type ModoCobro,
} from './logic'
import { cobrarOrden, ErrorCobro, salirCaja, setBorrador, usePOS } from './store'
import { subirPendientes, useSesion, useSincronizacion } from './sync'
import { CorteCaja } from './CorteCaja'
import { HojaCodigo, HojaEspecial, Logo } from './comun'
import { agregarComida, ajustarCargos, COMIDA_DIA, COMIDA_ESPECIAL, detalleRenglon, nuevaOrden, precioComidaDia, textoDescuento, useAhora, useEnLinea, usePrecache } from './util'

type Paso = 'menu' | 'orden' | 'descuento' | 'cobro' | 'listo' | 'corte'

export function ConchaMovil() {
  const pos = usePOS()
  const { catalogo: cat, ordenes, dispositivo } = pos
  const ahora = useAhora()
  const enLinea = useEnLinea()
  usePrecache()
  const sesion = useSesion()
  const errorSync = useSincronizacion(sesion)
  const hoy = fechaLocal(ahora)
  const turno = turnoDelDia(cat, hoy)

  const orden: Orden = pos.borrador && pos.borrador.fecha === hoy ? pos.borrador : nuevaOrden(hoy, turno?.id ?? null, dispositivo)
  // Cada cambio recalcula los cargos del servicio (desechables para llevar, envío a domicilio)
  const guardar = (o: Orden) => setBorrador(ajustarCargos(o, cat.config))

  const [paso, setPaso] = useState<Paso>('menu')
  const [hojaEspecial, setHojaEspecial] = useState(false)
  const [cobrada, setCobrada] = useState<Orden | null>(null)
  const [aviso, setAviso] = useState<{ msg: string; error?: boolean } | null>(null)
  const [hojaCodigo, setHojaCodigo] = useState(false)

  useEffect(() => {
    if (!aviso) return
    const id = setTimeout(() => setAviso(null), 1600)
    return () => clearTimeout(id)
  }, [aviso])
  // Al cambiar de pantalla, empieza arriba
  useEffect(() => { document.querySelector('.dm-scroll')?.scrollTo(0, 0) }, [paso])

  const precioDia = precioComidaDia(cat, hoy)
  const desc = cat.descuentos.find(d => d.id === orden.descuento?.id)
  const tot = totales(orden.renglones, orden.descuento, turno, desc)
  const platillos = orden.renglones.filter(r => !esCargo(r)).reduce((n, r) => n + r.cantidad, 0)
  const folio = siguienteFolio(ordenes, hoy)
  const cajaCerrada = pos.cortes.some(c => c.fecha === hoy)
  const porSubir = ordenes.filter(o => !o.sincronizada).length + pos.gastos.filter(g => !g.sincronizado).length + pos.cortes.filter(c => !c.sincronizado).length
  const ventaHoy = ordenes.filter(o => o.fecha === hoy && o.estado === 'cobrada' && !o.sinCobro)

  const avisar = (msg: string, error = false) => setAviso({ msg, error })

  function agregar(platilloId: string, nombre: string, precio: number) {
    guardar({ ...orden, renglones: agregarComida(orden.renglones, platilloId, nombre, precio) })
    avisar(`Agregado: ${nombre} · ${pesos(precio)}`)
  }

  function cambiarCantidad(r: Renglon, delta: number) {
    const cantidad = r.cantidad + delta
    const renglones = cantidad <= 0 ? orden.renglones.filter(x => x.id !== r.id) : orden.renglones.map(x => (x.id === r.id ? { ...x, cantidad } : x))
    guardar({ ...orden, renglones })
    if (!renglones.length) setPaso('menu')
  }

  function elegirDescuento(d: Descuento | null, codigo: string | null = null) {
    guardar({ ...orden, descuento: d ? aplicado(d) : null, codigoCapturado: d ? codigo : null, selloNumero: d?.tipo === 'cliente_frecuente' ? cat.config.sellosParaGratis : null })
    setPaso('orden')
  }

  function registrar(pagos: Pago[]): boolean {
    try {
      const c = cobrarOrden({
        ...orden, turnoId: turno?.id ?? null, subtotal: tot.subtotal, descuentoMonto: tot.descuento, total: tot.total,
        sinCobro: tot.sinCobro, costoSinCobro: tot.costoSinCobro, sellos: tot.sellos, pagos, cajero: pos.sesionCaja?.userId ?? null, cajeroUsuario: pos.sesionCaja?.usuario ?? null,
      })
      setCobrada(c); setPaso('listo')
      subirPendientes().catch(() => {})
      return true
    } catch (e) {
      avisar(e instanceof ErrorCobro ? e.message : 'No se pudo guardar la orden', true)
      return false
    }
  }

  // ── Pantallas ──────────────────────────────────────────────────────────
  let pantalla
  if (paso === 'corte') {
    pantalla = <div className="dm-scroll dm-vista-corte"><CorteCaja hoy={hoy} cajero={pos.sesionCaja?.userId ?? null} usuario={pos.sesionCaja?.usuario ?? null} onVolver={() => setPaso('menu')} /></div>
  } else if (paso === 'orden') {
    pantalla = (
      <>
        <div className="dm-scroll">
          <button type="button" className="dm-atras" onClick={() => setPaso('menu')}>← Agregar más</button>
          <h1 className="dm-h1">ORDEN {folioTxt(folio)}</h1>

          <p className="dm-paso">¿PARA DÓNDE ES?</p>
          <div className="dm-tres">
            <button type="button" className={'dm-opcion' + (orden.servicio === 'aqui' ? ' is-on' : '')} onClick={() => guardar({ ...orden, servicio: 'aqui' })}>Aquí</button>
            <button type="button" className={'dm-opcion' + (orden.servicio === 'llevar' ? ' is-on' : '')} onClick={() => guardar({ ...orden, servicio: 'llevar' })}>Para llevar<small>+{pesos(cat.config.cargoLlevar)} c/u</small></button>
            {cat.config.servicios.domicilio && (
              <button type="button" className={'dm-opcion' + (orden.servicio === 'domicilio' ? ' is-on' : '')} onClick={() => guardar({ ...orden, servicio: 'domicilio' })}>A domicilio<small>+{pesos(cat.config.cargoDomicilio)}</small></button>
            )}
          </div>
          {orden.servicio === 'domicilio' && (
            <input className="dc-input" style={{ textTransform: 'none', fontSize: 17 }} placeholder="¿A dónde? Dirección o nombre (opcional)"
              maxLength={160} value={orden.direccion ?? ''} onChange={e => guardar({ ...orden, direccion: e.target.value || null })} />
          )}

          <p className="dm-paso">LO QUE PIDIÓ</p>
          {orden.renglones.map(r => (
            <div key={r.id} className="dm-renglon">
              <div className="dm-renglon-det">
                <b>{r.nombre}</b>
                <small>{detalleRenglon(r)}</small>
                <strong>{pesos(r.precioUnit * r.cantidad)}</strong>
              </div>
              {!esCargo(r) && <div className="dm-cantidad">
                <button type="button" onClick={() => cambiarCantidad(r, -1)} aria-label={`Uno menos de ${r.nombre}`}>{r.cantidad === 1 ? '✕' : '−'}</button>
                <span>{r.cantidad}</span>
                <button type="button" onClick={() => cambiarCantidad(r, 1)} aria-label={`Uno más de ${r.nombre}`}>+</button>
              </div>}
            </div>
          ))}

          <p className="dm-paso">DESCUENTO</p>
          <button type="button" className="dm-fila" onClick={() => setPaso('descuento')}>
            <span>{orden.descuento ? textoDescuento(orden, cat) : 'Sin descuento'}</span>
            <span className="dm-cambiar">Cambiar</span>
          </button>

          <div className="dm-totales">
            <div><span>Subtotal</span><strong>{pesos(tot.subtotal)}</strong></div>
            {tot.descuento > 0 && <div><span>{textoDescuento(orden, cat)}</span><strong>{pesos(-tot.descuento)}</strong></div>}
            <div className="is-total"><span>TOTAL</span><strong>{pesos(tot.total)}</strong></div>
          </div>
        </div>
        <div className="dm-abajo">
          <button type="button" className="dm-principal" onClick={() => (tot.sinCobro || tot.total === 0 ? registrar([]) : setPaso('cobro'))}>
            {tot.sinCobro ? 'REGISTRAR SIN COBRO' : `COBRAR ${pesos(tot.total)}`}
          </button>
        </div>
      </>
    )
  } else if (paso === 'descuento') {
    const grupos: { t: string; ayuda: string; lista: Descuento[] }[] = [
      { t: 'CONVENIO', ayuda: 'Pide la credencial', lista: cat.descuentos.filter(d => d.activo && d.tipo === 'convenio') },
      { t: 'CLIENTE FRECUENTE', ayuda: 'Solo si trae la tarjeta con 9 sellos', lista: cat.descuentos.filter(d => d.activo && d.tipo === 'cliente_frecuente') },
      { t: 'SIN COBRO', ayuda: 'No se cobra; se registra el motivo', lista: cat.descuentos.filter(d => d.activo && d.tipo === 'sin_cobro') },
    ]
    pantalla = (
      <div className="dm-scroll">
        <button type="button" className="dm-atras" onClick={() => setPaso('orden')}>← Volver a la orden</button>
        <h1 className="dm-h1">DESCUENTO</h1>
        <p className="dm-ayuda">Solo uno por orden.</p>
        <button type="button" className={'dm-opcion dm-ancha' + (!orden.descuento ? ' is-on' : '')} onClick={() => elegirDescuento(null)}>Sin descuento</button>
        {grupos.map(g => g.lista.length > 0 && (
          <div key={g.t}>
            <p className="dm-paso">{g.t} <span>· {g.ayuda}</span></p>
            {g.lista.map(d => (
              <button key={d.id} type="button" className={'dm-opcion dm-ancha' + (orden.descuento?.id === d.id ? ' is-on' : '')} onClick={() => elegirDescuento(d)}>
                {d.tipo === 'cliente_frecuente' ? 'Comida gratis (décima)' : d.tipo === 'sin_cobro' ? d.nombre : d.etiqueta}
              </button>
            ))}
          </div>
        ))}
        <p className="dm-paso">OTRO CÓDIGO</p>
        <button type="button" className="dm-opcion dm-ancha" onClick={() => setHojaCodigo(true)}>Escribir un código</button>
      </div>
    )
  } else if (paso === 'cobro') {
    pantalla = <CobroSimple total={tot.total} onVolver={() => setPaso('orden')} onCobrar={registrar} />
  } else if (paso === 'listo' && cobrada) {
    const cambio = cobrada.pagos.filter(p => p.forma === 'efectivo').reduce((s, p) => s + (p.cambio ?? 0), 0)
    const efectivo = cobrada.pagos.some(p => p.forma === 'efectivo' && p.monto > 0)
    pantalla = (
      <div className="dm-listo">
        <p className="dm-paso">ORDEN {folioTxt(cobrada.folio!)} · {cobrada.sinCobro ? 'REGISTRADA' : 'COBRADA'}</p>
        {efectivo ? <><p className="dm-listo-k">Da de cambio</p><p className="dm-listo-v">{pesos(cambio)}</p></>
          : <p className="dm-listo-v">{cobrada.sinCobro ? 'Sin cobro' : '¡Listo!'}</p>}
        <button type="button" className="dm-principal" onClick={() => { setCobrada(null); setPaso('menu') }}>NUEVA ORDEN</button>
      </div>
    )
  } else {
    // Menú
    pantalla = (
      <>
        <div className="dm-scroll">
          <header className="dm-top">
            <Logo />
            <button type="button" className="dm-corte" onClick={() => setPaso('corte')}>Corte de caja</button>
          </header>
          <p className="dm-estado">
            {fechaLarga(hoy)} · Vendido hoy {pesos(ventaHoy.reduce((s, o) => s + o.total, 0))} ({ventaHoy.reduce((n, o) => n + comidasEnOrden(o.renglones), 0)} comidas)
            {!enLinea && <> · <b>Sin internet</b></>}
            {cajaCerrada && <> · <b>Caja cerrada</b></>}
            {porSubir > 0 && <> · {porSubir} por subir</>}
{pos.sesionCaja && <> · Cobra <b>{pos.sesionCaja.nombre}</b> · <button type="button" className="dc-link" onClick={salirCaja}>Cambiar</button></>}
            {sesion === null && <> · <b>Sin conexión a HOG APP: sal y vuelve a entrar con internet</b></>}
            {sesion && errorSync && errorSync !== 'sin sesión' && <> · <b>No se pudo subir</b></>}
          </p>

          <h1 className="dm-h1">¿QUÉ VA A COMER?</h1>
          <button type="button" className="dm-guiso" onClick={() => agregar(COMIDA_DIA, 'Comida del día', precioDia)}>
            <span className="dm-guiso-nombre">Comida del día</span>
            <span className="dm-guiso-info">Toca una vez por cada comida</span>
            <span className="dm-guiso-precio">{pesos(precioDia)}</span>
          </button>
          <button type="button" className="dm-guiso" onClick={() => setHojaEspecial(true)}>
            <span className="dm-guiso-nombre">Comida especial</span>
            <span className="dm-guiso-info">Tú pones el precio</span>
            <span className="dm-guiso-precio">$ ?</span>
          </button>
        </div>
        <div className="dm-abajo">
          {platillos > 0
            ? <button type="button" className="dm-principal" onClick={() => setPaso('orden')}>VER ORDEN · {platillos} · {pesos(tot.total)}</button>
            : <p className="dm-pista">La orden está vacía</p>}
        </div>
      </>
    )
  }

  return (
    <div className="dc dm">
      {pantalla}
      {hojaEspecial && (
        <HojaEspecial onCerrar={() => setHojaEspecial(false)}
          onAgregar={(nombre, precio) => { setHojaEspecial(false); agregar(COMIDA_ESPECIAL, nombre, precio) }} />
      )}
      {hojaCodigo && (
        <HojaCodigo descuentos={cat.descuentos.filter(d => d.activo && d.tipo === 'codigo')} onCerrar={() => setHojaCodigo(false)}
          onAplicar={(d, codigo) => { setHojaCodigo(false); elegirDescuento(d, codigo) }} />
      )}
      {/* «Agregado» solo en el menú; los errores en cualquier pantalla */}
      {aviso && (aviso.error || paso === 'menu') && <div className={'dc-toast dm-toast' + (aviso.error ? ' is-error' : '')} role="status">{aviso.msg}</div>}
    </div>
  )
}

/** Cobro: una pregunta a la vez. Propina opcional, aparte de la venta. */
function CobroSimple({ total, onVolver, onCobrar }: { total: number; onVolver: () => void; onCobrar: (pagos: Pago[]) => boolean }) {
  const [modo, setModo] = useState<ModoCobro | null>(null)
  const [recibido, setRecibido] = useState(0)
  const [enEfectivo, setEnEfectivo] = useState(0)
  const [propina, setPropina] = useState(0)
  const [propinaForma, setPropinaForma] = useState<FormaPago>('tarjeta')
  const [referencia, setReferencia] = useState('')
  const [teclado, setTeclado] = useState<null | 'recibido' | 'enEfectivo' | 'propina'>(null)
  const [conPropina, setConPropina] = useState(false)

  const forma: FormaPago = modo === 'efectivo' ? 'efectivo' : propinaForma
  const { pagos, error } = modo ? armarPagos(modo, total, { recibido, propina, propinaForma: forma, referencia, enEfectivo }) : { pagos: [], error: 'Elige cómo paga' }
  const cambio = pagos.filter(p => p.forma === 'efectivo').reduce((s, p) => s + (p.cambio ?? 0), 0)
  const enTerminal = pagos.filter(p => p.forma === 'tarjeta').reduce((s, p) => s + p.monto + p.propina, 0)

  if (!modo) {
    return (
      <div className="dm-scroll">
        <button type="button" className="dm-atras" onClick={onVolver}>← Volver a la orden</button>
        <p className="dm-paso">TOTAL A COBRAR</p>
        <p className="dm-total-grande">{pesos(total)}</p>
        <p className="dm-paso">¿CÓMO PAGA?</p>
        <button type="button" className="dm-opcion dm-ancha dm-alta" onClick={() => setModo('efectivo')}>Efectivo</button>
        <button type="button" className="dm-opcion dm-ancha dm-alta" onClick={() => setModo('tarjeta')}>Tarjeta</button>
        <button type="button" className="dm-opcion dm-ancha dm-alta" onClick={() => setModo('dividir')}>Una parte en efectivo y otra con tarjeta</button>
      </div>
    )
  }

  const valorTeclado = teclado === 'recibido' ? recibido : teclado === 'enEfectivo' ? enEfectivo : propina
  const setTecla = (v: number) => (teclado === 'recibido' ? setRecibido(v) : teclado === 'enEfectivo' ? setEnEfectivo(v) : setPropina(v))

  return (
    <>
      <div className="dm-scroll">
        <button type="button" className="dm-atras" onClick={() => { setModo(null); setRecibido(0); setEnEfectivo(0) }}>← Cambiar forma de pago</button>
        <p className="dm-paso">TOTAL {modo === 'efectivo' ? '· EFECTIVO' : modo === 'tarjeta' ? '· TARJETA' : '· DIVIDIDO'}</p>
        <p className="dm-total-grande">{pesos(total)}</p>

        {modo === 'dividir' && (
          <>
            <p className="dm-paso">¿CUÁNTO PAGA EN EFECTIVO?</p>
            <button type="button" className="dm-monto" onClick={() => setTeclado('enEfectivo')}>{enEfectivo ? pesos(enEfectivo) : 'Toca para escribir'}</button>
            {enEfectivo > 0 && enEfectivo < total && <p className="dm-ayuda">Con tarjeta: {pesos(total - enEfectivo)}</p>}
          </>
        )}

        {modo === 'efectivo' && (
          <>
            <p className="dm-paso">¿CON CUÁNTO PAGA?</p>
            <div className="dm-billetes">
              {billetesSugeridos(total + (conPropina ? propina : 0)).map(b => (
                <button key={b} type="button" className={'dm-opcion' + (recibido === b ? ' is-on' : '')} onClick={() => setRecibido(b)}>
                  {b === total + (conPropina ? propina : 0) ? 'Exacto' : pesos(b)}
                </button>
              ))}
              <button type="button" className="dm-opcion" onClick={() => setTeclado('recibido')}>Otra cantidad</button>
            </div>
          </>
        )}

        {modo !== 'efectivo' && enTerminal > 0 && (
          <div className="dm-terminal">
            <p className="dm-paso">COBRA EN LA TERMINAL</p>
            <p className="dm-total-grande">{pesos(enTerminal)}</p>
            <input className="dc-input" style={{ textTransform: 'none' }} inputMode="numeric" placeholder="Referencia (opcional)" value={referencia} onChange={e => setReferencia(e.target.value.replace(/\D/g, '').slice(0, 12))} />
          </div>
        )}

        {!conPropina ? (
          <button type="button" className="dc-link dm-link" onClick={() => { setConPropina(true); setPropinaForma(modo === 'efectivo' ? 'efectivo' : 'tarjeta') }}>+ Dejó propina</button>
        ) : (
          <>
            <p className="dm-paso">PROPINA <span>· no es venta</span></p>
            <button type="button" className="dm-monto" onClick={() => setTeclado('propina')}>{propina ? pesos(propina) : 'Toca para escribir'}</button>
            {modo !== 'efectivo' && (
              <div className="dm-dos">
                <button type="button" className={'dm-opcion' + (propinaForma === 'tarjeta' ? ' is-on' : '')} onClick={() => setPropinaForma('tarjeta')}>Con tarjeta</button>
                <button type="button" className={'dm-opcion' + (propinaForma === 'efectivo' ? ' is-on' : '')} onClick={() => setPropinaForma('efectivo')}>En efectivo</button>
              </div>
            )}
            <button type="button" className="dc-link dm-link" onClick={() => { setConPropina(false); setPropina(0) }}>Quitar propina</button>
          </>
        )}

        {pagos.some(p => p.forma === 'efectivo' && p.monto > 0) && !error && (
          <div className="dm-cambio"><span>CAMBIO</span><strong>{pesos(cambio)}</strong></div>
        )}
      </div>
      <div className="dm-abajo">
        <button type="button" className="dm-principal" disabled={!!error} onClick={() => onCobrar(pagos)}>
          {error
            ? (modo === 'efectivo' && !recibido ? 'Falta: ¿con cuánto paga?' : modo === 'dividir' && !enEfectivo ? 'Falta: parte en efectivo' : 'Revisa los montos')
            : modo === 'efectivo' ? `COBRAR · CAMBIO ${pesos(cambio)}` : 'YA PASÓ LA TARJETA'}
        </button>
      </div>
      {teclado && <Teclado valor={valorTeclado} titulo={teclado === 'recibido' ? '¿Con cuánto paga?' : teclado === 'enEfectivo' ? '¿Cuánto en efectivo?' : 'Propina'}
        onListo={v => { setTecla(v); setTeclado(null) }} onCerrar={() => setTeclado(null)} />}
    </>
  )
}

/** Teclado numérico grande, en pesos */
function Teclado({ valor, titulo, onListo, onCerrar }: { valor: number; titulo: string; onListo: (centavos: number) => void; onCerrar: () => void }) {
  const [txt, setTxt] = useState(valor ? String(valor / 100) : '')
  const tecla = (k: string) => setTxt(t => (k === '⌫' ? t.slice(0, -1) : k === 'C' ? '' : (t + k).replace(/^0+(?=\d)/, '').slice(0, 6)))
  return (
    <div className="dc-velo" onClick={onCerrar}>
      <div className="dm-teclado" onClick={e => e.stopPropagation()}>
        <p className="dm-paso">{titulo.toUpperCase()}</p>
        <p className="dm-total-grande">{pesos((parseInt(txt || '0', 10)) * 100)}</p>
        <div className="dc-teclado">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map(k => <button key={k} type="button" onClick={() => tecla(k)}>{k}</button>)}
        </div>
        <button type="button" className="dm-principal" onClick={() => onListo(parseInt(txt || '0', 10) * 100)}>LISTO</button>
      </div>
    </div>
  )
}
