// Doña Concha · POS — pantalla de venta (Figma 191:161).
// Tablet horizontal 1366×1024. A la izquierda el menú del día; a la derecha la
// orden en curso. Funciona sin internet: todo se guarda en la tablet (store.ts).
import { useEffect, useState } from 'react'
import './concha.css'
import type { Descuento, Orden, Pago } from './types'
import {
  aplicado, comidasEnOrden, fechaLarga, fechaLocal, folioTxt, horaCorta, horario,
  esCargo, pesos, siguienteFolio, totales, turnoDelDia,
} from './logic'
import { cobrarOrden, ErrorCobro, salirCaja, setBorrador, usePOS } from './store'
import { Cobro } from './Cobro'
import { CorteCaja } from './CorteCaja'
import { subirPendientes, useSesion, useSincronizacion } from './sync'
import { Chip, HojaCodigo, HojaEspecial, Logo } from './comun'
import { Acceso } from './Acceso'
import { agregarComida, ajustarCargos, COMIDA_DIA, COMIDA_ESPECIAL, detalleRenglon, nuevaOrden, precioComidaDia, textoDescuento, useAhora, useEnLinea, usePrecache } from './util'
import { ConchaMovil } from './ConchaMovil'
import { useIsMobile } from '../hooks/useIsMobile'

// ── Componentes del archivo de Figma ──────────────────────────────────────

/** POS / Tarjeta de guiso (191:146), usada para los dos botones de comida */
function TarjetaComida({ etiqueta, nombre, precio, ayuda, boton, onClick }: {
  etiqueta: string; nombre: string; precio: string; ayuda: string; boton: string; onClick: () => void
}) {
  return (
    <div className="dc-card">
      <div className="dc-card-top">
        <span className="dc-tag">{etiqueta}</span>
        <p className="dc-card-name">{nombre}</p>
      </div>
      <div className="dc-card-bottom">
        <div>
          <div className="dc-price">{precio}</div>
          <div className="dc-quedan">{ayuda}</div>
        </div>
        <button type="button" className="dc-add" onClick={onClick}>{boton}</button>
      </div>
    </div>
  )
}

type Vista = 'venta' | 'semana' | 'colaboraciones' | 'extras' | 'corte'
type FormaUI = 'efectivo' | 'tarjeta' | 'dividir'

const PENDIENTES: Record<Exclude<Vista, 'venta' | 'corte'>, { t: string; d: string }> = {
  semana: { t: 'Semana', d: 'Menú por día, mover o copiar platillos y existencias. Se construye después del cobro y el corte.' },
  colaboraciones: { t: 'Colaboraciones', d: 'Chef, platillo, fechas, precio, costo y reparto. Va después de Descuentos.' },
  extras: { t: 'Bebidas y extras', d: 'Aguas, guarniciones y extras del día con su precio. Los precios de medio litro, litro, arroz extra y agua extra siguen pendientes.' },
}

// ── Pantalla ──────────────────────────────────────────────────────────────

/** Tablet: la pantalla de Figma. Celular: flujo guiado paso a paso (ConchaMovil). */
export function ConchaPOS() {
  const pos = usePOS()
  const movil = useIsMobile(760)
  if (!pos.sesionCaja) return <Acceso />       // primero: ¿quién cobra?
  return movil ? <ConchaMovil /> : <ConchaTablet />
}

function ConchaTablet() {
  const pos = usePOS()
  const { catalogo: cat, ordenes, dispositivo } = pos
  const ahora = useAhora()
  const enLinea = useEnLinea()
  usePrecache()
  const hoy = fechaLocal(ahora)
  const turno = turnoDelDia(cat, hoy)

  // Orden en curso: se guarda en la tablet; si cambió el día, se empieza otra
  const orden: Orden = pos.borrador && pos.borrador.fecha === hoy
    ? pos.borrador
    : nuevaOrden(hoy, turno?.id ?? null, dispositivo)
  // Cada cambio recalcula los cargos del servicio (desechables para llevar, envío a domicilio)
  const guardarOrden = (o: Orden) => setBorrador(ajustarCargos(o, cat.config))

  const [vista, setVista] = useState<Vista>('venta')
  const [forma, setForma] = useState<FormaUI>('efectivo')
  const [sel, setSel] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null)
  const [hojaCodigo, setHojaCodigo] = useState(false)
  const [hojaCobro, setHojaCobro] = useState(false)
  const [hojaEspecial, setHojaEspecial] = useState(false)
  const sesion = useSesion()
  const errorSync = useSincronizacion(sesion)

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 2800)
    return () => clearTimeout(id)
  }, [toast])

  const precioDia = precioComidaDia(cat, hoy)

  const descActivo: Descuento | undefined = cat.descuentos.find(d => d.id === orden.descuento?.id)
  const tot = totales(orden.renglones, orden.descuento, turno, descActivo)
  const descuentosHoy = cat.descuentos.filter(d => d.activo && (!d.desde || d.desde <= hoy) && (!d.hasta || hoy <= d.hasta))
  const convenios = descuentosHoy.filter(d => d.tipo === 'convenio')
  const sinCobro = descuentosHoy.filter(d => d.tipo === 'sin_cobro')
  const frecuente = descuentosHoy.find(d => d.tipo === 'cliente_frecuente')
  const sellosMax = cat.config.sellosParaGratis

  // Lo vendido hoy (barra superior)
  const deHoy = ordenes.filter(o => o.fecha === hoy && o.estado === 'cobrada')
  const vendidosHoy = deHoy.filter(o => !o.sinCobro).reduce((s, o) => s + comidasEnOrden(o.renglones), 0)
  const ventaHoy = deHoy.filter(o => !o.sinCobro).reduce((s, o) => s + o.total, 0)
  const sinCobroHoy = deHoy.filter(o => o.sinCobro).length
  const porSubir = ordenes.filter(o => !o.sincronizada).length + pos.gastos.filter(g => !g.sincronizado).length + pos.cortes.filter(c => !c.sincronizado).length
  const cajaCerrada = pos.cortes.some(c => c.fecha === hoy)

  const aviso = (msg: string, error = false) => setToast({ msg, error })

  // ── Acciones ──
  function agregar(platilloId: string, nombre: string, precio: number) {
    guardarOrden({ ...orden, renglones: agregarComida(orden.renglones, platilloId, nombre, precio) })
  }

  function cambiarCantidad(id: string, delta: number) {
    const r = orden.renglones.find(x => x.id === id)
    if (!r) return
    const cantidad = r.cantidad + delta
    const renglones = cantidad <= 0 ? orden.renglones.filter(x => x.id !== id) : orden.renglones.map(x => (x.id === id ? { ...x, cantidad } : x))
    if (cantidad <= 0) setSel(null)
    guardarOrden({ ...orden, renglones })
  }

  /** Un descuento por orden: elegir otro reemplaza al anterior; tocar el mismo lo quita */
  function elegirDescuento(d: Descuento | null, codigo: string | null = null) {
    const quitar = !d || orden.descuento?.id === d.id
    guardarOrden({
      ...orden,
      descuento: quitar ? null : aplicado(d),
      codigoCapturado: quitar ? null : codigo,
      selloNumero: !quitar && d.tipo === 'cliente_frecuente' ? sellosMax
        : orden.descuento?.tipo === 'cliente_frecuente' ? null : orden.selloNumero,
    })
  }

  function tocarSello(n: number) {
    if (n === sellosMax) {
      if (!frecuente) { aviso('Configura el descuento de cliente frecuente', true); return }
      elegirDescuento(frecuente)
      return
    }
    const quitarFrecuente = orden.descuento?.tipo === 'cliente_frecuente'
    guardarOrden({
      ...orden,
      selloNumero: orden.selloNumero === n ? null : n,
      descuento: quitarFrecuente ? null : orden.descuento,
      codigoCapturado: quitarFrecuente ? null : orden.codigoCapturado,
    })
  }

  /** Cierra la orden con sus pagos (vacío = sin cobro). Devuelve la orden o el error. */
  function registrar(pagos: Pago[]): Orden | string {
    try {
      const c = cobrarOrden({
        ...orden, turnoId: turno?.id ?? null, subtotal: tot.subtotal, descuentoMonto: tot.descuento,
        total: tot.total, sinCobro: tot.sinCobro, costoSinCobro: tot.costoSinCobro, sellos: tot.sellos, pagos,
        cajero: pos.sesionCaja?.userId ?? null, cajeroUsuario: pos.sesionCaja?.usuario ?? null,
      })
      setSel(null)
      subirPendientes().catch(() => {})
      return c
    } catch (e) {
      return e instanceof ErrorCobro ? e.message : 'No se pudo guardar la orden'
    }
  }

  function cobrar() {
    if (!orden.renglones.length) return
    if (tot.sinCobro || tot.total === 0) {
      const r = registrar([])
      if (typeof r === 'string') aviso(r, true)
      else aviso(tot.sinCobro ? `Orden ${folioTxt(r.folio!)} registrada sin cobro · ${orden.descuento?.nombre}` : `Orden ${folioTxt(r.folio!)} registrada`)
      return
    }
    setHojaCobro(true)
  }

  // ── Textos ──
  const folio = folioTxt(siguienteFolio(ordenes, hoy))
  const selloTxt = orden.selloNumero == null ? 'CLIENTE FRECUENTE · MARCA EL SELLO'
    : orden.selloNumero === sellosMax ? `CLIENTE FRECUENTE · SELLO ${sellosMax} DE ${sellosMax} · GRATIS`
    : `CLIENTE FRECUENTE · SELLO ${orden.selloNumero} DE ${sellosMax}`
  const descTxt = textoDescuento(orden, cat)
  const btnCobrar = tot.sinCobro ? 'REGISTRAR SIN COBRO' : `COBRAR ${pesos(tot.total)}`

  return (
    <div className="dc">
      {/* Barra superior */}
      <header className="dc-top">
        <div className="dc-brand">
          <Logo />
          <div>
            <h1 className="dc-title">PUNTO DE VENTA</h1>
            <p className="dc-sub">
              {fechaLarga(hoy)} · {turno ? `${turno.nombre} ${horario(turno.inicio, turno.fin)}` : 'Hoy no hay servicio'}
              {!enLinea && <> · <b>Sin internet</b></>}
              {cajaCerrada && <> · <b>Caja cerrada</b></>}
              {porSubir > 0 && <> · {porSubir} por subir</>}
{pos.sesionCaja && <> · Cobra <b>{pos.sesionCaja.nombre}</b> · <button type="button" className="dc-link" onClick={salirCaja}>Cambiar</button></>}
              {sesion === null && <> · <b>Sin conexión a HOG APP: sal y vuelve a entrar con internet</b></>}
              {sesion && errorSync && errorSync !== 'sin sesión' && <> · <b title={errorSync}>No se pudo subir</b></>}
            </p>
          </div>
        </div>
        <div className="dc-estado">
          <div className="dc-stat"><span className="dc-stat-k">VENDIDOS HOY</span><span className="dc-stat-v">{vendidosHoy}</span></div>
          <div className="dc-stat"><span className="dc-stat-k">VENTA DEL DÍA</span><span className="dc-stat-v">{pesos(ventaHoy)}</span></div>
          <div className="dc-stat"><span className="dc-stat-k">SIN COBRO</span><span className="dc-stat-v">{sinCobroHoy}</span></div>
          <button type="button" className="dc-btn-corte" onClick={() => setVista('corte')}>Corte de caja</button>
        </div>
      </header>

      {vista === 'corte' ? <CorteCaja hoy={hoy} cajero={pos.sesionCaja?.userId ?? null} usuario={pos.sesionCaja?.usuario ?? null} onVolver={() => setVista('venta')} /> : (
      <div className="dc-body">
        {/* Menú */}
        <main className="dc-menu">
          <nav className="dc-row">
            <Chip on={vista === 'venta'} onClick={() => setVista('venta')}>Menú de hoy</Chip>
            <Chip on={vista === 'semana'} onClick={() => setVista('semana')}>Semana</Chip>
            <Chip on={vista === 'colaboraciones'} onClick={() => setVista('colaboraciones')}>Colaboraciones</Chip>
            <Chip on={vista === 'extras'} onClick={() => setVista('extras')}>Bebidas y extras</Chip>
          </nav>

          {vista !== 'venta' ? (
            <div className="dc-pendiente">
              <h3>{PENDIENTES[vista].t}</h3>
              <p>{PENDIENTES[vista].d}</p>
            </div>
          ) : (
            <>
              <div className="dc-head">
                <h2>COMIDA DE HOY</h2>
                <span>Toca para agregar a la orden</span>
              </div>
              <div className="dc-guisos">
                <TarjetaComida etiqueta="PRECIO FIJO" nombre="Comida del día" precio={pesos(precioDia)} ayuda="La de todos los días"
                  boton="+ Agregar" onClick={() => agregar(COMIDA_DIA, 'Comida del día', precioDia)} />
                <TarjetaComida etiqueta="PRECIO VARIABLE" nombre="Comida especial" precio="$ ?" ayuda="Tú pones el precio"
                  boton="+ Agregar" onClick={() => setHojaEspecial(true)} />
              </div>
            </>
          )}
        </main>

        {/* Orden */}
        <aside className="dc-orden">
          <div className="dc-orden-head">
            <h2>ORDEN {folio}</h2>
            <span className="dc-hora">{horaCorta(ahora)}</span>
          </div>

          <div className="dc-row" style={{ gap: 8 }}>
            {cat.config.servicios.aqui && <Chip on={orden.servicio === 'aqui'} onClick={() => guardarOrden({ ...orden, servicio: 'aqui' })}>Aquí</Chip>}
            {cat.config.servicios.llevar && <Chip on={orden.servicio === 'llevar'} onClick={() => guardarOrden({ ...orden, servicio: 'llevar' })}>Para llevar +{pesos(cat.config.cargoLlevar)}</Chip>}
            {cat.config.servicios.domicilio && <Chip on={orden.servicio === 'domicilio'} onClick={() => guardarOrden({ ...orden, servicio: 'domicilio' })}>A domicilio +{pesos(cat.config.cargoDomicilio)}</Chip>}
          </div>
          {orden.servicio === 'domicilio' && (
            <input className="dc-input dc-input-chico" style={{ width: '100%', textAlign: 'left' }} placeholder="¿A dónde? Dirección o nombre (opcional)"
              maxLength={160} value={orden.direccion ?? ''} onChange={e => guardarOrden({ ...orden, direccion: e.target.value || null })} />
          )}

          <div className="dc-renglones">
            {orden.renglones.length === 0 && <p className="dc-vacia">Toca «+ Agregar» en un guiso para empezar la orden.</p>}
            {orden.renglones.map(r => (
              <div key={r.id}>
                <button type="button" className="dc-renglon" onClick={() => !esCargo(r) && setSel(sel === r.id ? null : r.id)}>
                  <span className="dc-cant">{r.cantidad}</span>
                  <span className="dc-det">
                    <b>{r.nombre}</b>
                    <small>{detalleRenglon(r)}</small>
                  </span>
                  <span className="dc-monto">{pesos(r.precioUnit * r.cantidad)}</span>
                </button>
                {sel === r.id && (
                  <div className="dc-ajuste" style={{ marginTop: 8 }}>
                    <button type="button" onClick={() => cambiarCantidad(r.id, -1)} aria-label="Uno menos">−</button>
                    <button type="button" onClick={() => cambiarCantidad(r.id, 1)} aria-label="Uno más">+</button>
                    <button type="button" className="dc-quitar" onClick={() => cambiarCantidad(r.id, -r.cantidad)}>Quitar</button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="dc-rule" />

          <p className="dc-label">CÓDIGO DE DESCUENTO · CONVENIO</p>
          <div className="dc-row" style={{ gap: 8 }}>
            {convenios.map(d => <Chip key={d.id} on={orden.descuento?.id === d.id} onClick={() => elegirDescuento(d)}>{d.etiqueta}</Chip>)}
            <Chip on={orden.descuento?.tipo === 'codigo'} onClick={() => (orden.descuento?.tipo === 'codigo' ? elegirDescuento(null) : setHojaCodigo(true))}>
              {orden.descuento?.tipo === 'codigo' ? `${orden.codigoCapturado} ${orden.descuento.porcentaje}%` : '+ Otro código'}
            </Chip>
          </div>

          <p className="dc-label">{selloTxt}</p>
          <div className="dc-sellos">
            {Array.from({ length: sellosMax }, (_, i) => i + 1).map(n => (
              <button
                key={n} type="button" aria-label={n === sellosMax ? `Sello ${n}: comida gratis` : `Sello ${n}`}
                className={'dc-sello' + (orden.selloNumero != null && n <= orden.selloNumero ? ' is-on' : '') + (n === sellosMax ? ' is-gratis' : '')}
                onClick={() => tocarSello(n)}
              />
            ))}
          </div>

          <p className="dc-label">SIN COBRO</p>
          <div className="dc-row" style={{ gap: 8 }}>
            {sinCobro.map(d => <Chip key={d.id} on={orden.descuento?.id === d.id} onClick={() => elegirDescuento(d)}>{d.etiqueta}</Chip>)}
          </div>

          <div className="dc-espacio" />
          <div className="dc-rule" />

          <div className="dc-total"><span>Subtotal</span><strong>{pesos(tot.subtotal)}</strong></div>
          {descTxt && <div className="dc-total"><span>{descTxt}</span><strong>{pesos(-tot.descuento)}</strong></div>}
          <div className="dc-total is-grande"><span>TOTAL</span><strong>{pesos(tot.total)}</strong></div>

          <div className="dc-pagos">
            {(['efectivo', 'tarjeta', 'dividir'] as const).map(f => (
              <button key={f} type="button" className={'dc-pago' + (forma === f && !tot.sinCobro ? ' is-on' : '')}
                onClick={() => setForma(f)} disabled={tot.sinCobro}>
                {f === 'efectivo' ? 'Efectivo' : f === 'tarjeta' ? 'Tarjeta' : 'Dividir'}
              </button>
            ))}
          </div>
          <button type="button" className="dc-cobrar" onClick={cobrar} disabled={!orden.renglones.length}>{btnCobrar}</button>
        </aside>
      </div>

      )}

      {hojaCobro && (
        <Cobro
          orden={orden} tot={tot} folio={siguienteFolio(ordenes, hoy)} descTxt={descTxt}
          modoInicial={forma} onCancelar={() => setHojaCobro(false)} onConfirmar={registrar}
          onNueva={() => { setHojaCobro(false); setForma('efectivo') }}
        />
      )}
      {hojaEspecial && (
        <HojaEspecial onCerrar={() => setHojaEspecial(false)}
          onAgregar={(nombre, precio) => { agregar(COMIDA_ESPECIAL, nombre, precio); setHojaEspecial(false) }} />
      )}
      {hojaCodigo && (
        <HojaCodigo
          descuentos={descuentosHoy.filter(d => d.tipo === 'codigo')}
          onCerrar={() => setHojaCodigo(false)}
          onAplicar={(d, codigo) => { elegirDescuento(d, codigo); setHojaCodigo(false) }}
        />
      )}
      {toast && <div className={'dc-toast' + (toast.error ? ' is-error' : '')} role="status">{toast.msg}</div>}
    </div>
  )
}
