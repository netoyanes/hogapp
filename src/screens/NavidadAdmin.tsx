import { useCallback, useEffect, useMemo, useState } from 'react'
import { Gift, ExternalLink, RefreshCw, Plus, Banknote, Landmark, MessageCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import AlertasWhatsApp from '../components/AlertasWhatsApp'
import { KPITile, SegmentedControl, StatusBadgeV2, EmptyStateV2, showToast, type StatusTone } from '../components/v2'

// ─────────────────────────────────────────────────────────────────────────────
// DOÑA CONCHA · NAVIDAD — el lado interno del menú navideño (/navidad)
//
// Los pedidos los escribe el sitio público por la edge function concha-navidad.
// Aquí se ven por fecha de entrega, se marcan confirmado / listo / entregado, se
// registran el efectivo y las transferencias, y se cambian paquetes, precios, guarniciones y fechas
// sin tocar código. Los cobros con tarjeta (BanxPay) los registra la función.
//
// Acceso: MASTER, C_LEVEL, DEV o la app 'navidad' asignada; la policy
// (fn_navidad_staff) lo vuelve a verificar en la base.
// ─────────────────────────────────────────────────────────────────────────────

type Estado = 'nuevo' | 'confirmado' | 'listo' | 'entregado' | 'cancelado'
interface Item { nombre: string; cantidad: number; precio_centavos: number; guarniciones: string[] }
interface Pedido {
  id: string; folio: string; token: string; items: Item[]; paquetes_n: number; fecha: string; hora: string; nombre: string; whatsapp: string
  notas: string | null; total_centavos: number; anticipo_centavos: number; pagado_centavos: number; forma_anticipo: string; estado: Estado; created_at: string
}
interface Pago { id: string; pedido_id: string; concepto: string; metodo: string; centavos: number; estado: string; pagado_at: string | null; created_at: string }
interface Paquete {
  id: string; nombre: string; descripcion: string; precio_centavos: number; guarniciones_n: number; horas_anticipacion: number
  agotado: boolean; activo: boolean; orden: number; foto_url: string | null
}
interface Guarnicion { id: string; nombre: string; corto: string; activo: boolean; orden: number }
interface Ajustes {
  pedidos_abiertos: boolean; anticipo_pct: number; hora_desde: string | null; hora_hasta: string | null
  fecha_primera: string | null; fecha_ultima: string | null; fechas_cerradas: string[]; tope_paquetes_dia: number | null; aviso: string | null
  spei_banco: string | null; spei_titular: string | null; spei_clabe: string | null; correo_pedidos: string | null; tarjeta_activa?: boolean
}

const SITIO = 'https://donaconcha.hog-group.com/navidad'
const FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/concha-navidad`
const CLAVE = import.meta.env.VITE_SUPABASE_ANON_KEY as string
const pesos = (c: number) => '$' + (c / 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })
const hoyMzt = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mazatlan' }).format(new Date())
const larga = (f: string) => new Date(f + 'T12:00:00Z').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const hora12 = (h: string) => { const [H, M] = h.split(':').map(Number); return `${H % 12 || 12}:${String(M).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}` }
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

const ESTADO_UI: Record<Estado, { tone: StatusTone; label: string }> = {
  nuevo: { tone: 'attention', label: 'Nuevo' },
  confirmado: { tone: 'accent', label: 'Confirmado' },
  listo: { tone: 'healthy', label: 'Listo' },
  entregado: { tone: 'neutral', label: 'Entregado' },
  cancelado: { tone: 'risk', label: 'Cancelado' },
}
const SIGUIENTE: Partial<Record<Estado, { a: Estado; label: string }>> = {
  nuevo: { a: 'confirmado', label: 'Confirmar' },
  confirmado: { a: 'listo', label: 'Marcar listo' },
  listo: { a: 'entregado', label: 'Entregado' },
}

type Tab = 'pedidos' | 'menu' | 'ajustes'
type Filtro = 'proximos' | 'entregados' | 'todos'

export function NavidadAdmin() {
  const [tab, setTab] = useState<Tab>('pedidos')
  const [filtro, setFiltro] = useState<Filtro>('proximos')
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null)
  const [pagos, setPagos] = useState<Pago[]>([])
  const [paquetes, setPaquetes] = useState<Paquete[]>([])
  const [guarniciones, setGuarniciones] = useState<Guarnicion[]>([])
  const [ajustes, setAjustes] = useState<Ajustes | null>(null)
  const [cargando, setCargando] = useState(false)
  const [hoy, setHoy] = useState('')

  const cargar = useCallback(async (sincronizar = false) => {
    // Los pagos con tarjeta se confirman al consultar BanxPay.
    if (sincronizar) await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CLAVE, Authorization: `Bearer ${CLAVE}` }, body: '{"action":"sincronizar"}' }).catch(() => null)
    const [pe, pa, pq, gu, aj] = await Promise.all([
      supabase.from('navidad_pedidos').select('*').order('fecha').order('hora'),
      supabase.from('navidad_pagos').select('*').order('created_at'),
      supabase.from('navidad_paquetes').select('*').order('orden'),
      supabase.from('navidad_guarniciones').select('*').order('orden'),
      supabase.from('navidad_ajustes').select('*').eq('id', 1).maybeSingle(),
    ])
    if (pe.error) showToast('No se pudieron cargar los pedidos', 'error')
    setPedidos((pe.data ?? []) as Pedido[])
    setPagos((pa.data ?? []) as Pago[])
    setPaquetes((pq.data ?? []) as Paquete[])
    setGuarniciones((gu.data ?? []) as Guarnicion[])
    setAjustes((aj.data as Ajustes) ?? null)
    setHoy(hoyMzt())
    setCargando(false)
  }, [])

  useEffect(() => {
    const t0 = setTimeout(() => cargar(true), 0)
    const t = setInterval(() => cargar(false), 30_000)
    return () => { clearTimeout(t0); clearInterval(t) }
  }, [cargar])

  const todos = useMemo(() => pedidos ?? [], [pedidos])
  const vivos = todos.filter(p => p.estado !== 'cancelado')
  const proximos = todos.filter(p => p.estado !== 'entregado' && p.estado !== 'cancelado')
  const lista = filtro === 'proximos' ? proximos : filtro === 'entregados' ? todos.filter(p => p.estado === 'entregado') : todos
  const porFecha = useMemo(() => {
    const m = new Map<string, Pedido[]>()
    for (const p of lista) m.set(p.fecha, [...(m.get(p.fecha) ?? []), p])
    return [...m.entries()]
  }, [lista])
  const deHoy = proximos.filter(p => p.fecha === hoy)
  const porCobrar = proximos.reduce((s, p) => s + Math.max(0, p.total_centavos - p.pagado_centavos), 0)
  const sinAnticipo = proximos.filter(p => p.pagado_centavos < p.anticipo_centavos).length

  async function ok<T>(q: PromiseLike<{ error: { message: string } | null; data?: T }>, bien = 'Listo') {
    const { error } = await q
    if (error) showToast(`No se pudo: ${error.message}`, 'error')
    else showToast(bien, 'success')
    cargar()
    return !error
  }

  const cambiarEstado = (p: Pedido, estado: Estado) => {
    if (estado === 'cancelado' && !window.confirm(`¿Cancelar el pedido ${p.folio} de ${p.nombre}?`)) return
    ok(supabase.from('navidad_pedidos').update({ estado }).eq('id', p.id))
  }

  function registrarPago(p: Pedido, metodo: 'efectivo' | 'transferencia') {
    const faltaAnticipo = Math.max(0, p.anticipo_centavos - p.pagado_centavos)
    const resto = p.total_centavos - p.pagado_centavos
    const sugerido = faltaAnticipo || resto
    const v = window.prompt(`${metodo === 'efectivo' ? 'Efectivo recibido' : 'Transferencia recibida'} de ${p.nombre} (${p.folio}).\nAnticipo pendiente: ${pesos(faltaAnticipo)} · Resta en total: ${pesos(resto)}\n\nMonto en pesos:`, String(sugerido / 100))
    if (v === null) return
    const centavos = Math.round(Number(v.replace(/[$,\s]/g, '')) * 100)
    if (!Number.isFinite(centavos) || centavos <= 0) return showToast('Monto inválido', 'error')
    if (centavos > resto) return showToast(`Es más de lo que resta (${pesos(resto)})`, 'error')
    ok(supabase.from('navidad_pagos').insert({ pedido_id: p.id, concepto: faltaAnticipo > 0 ? 'anticipo' : 'liquidacion', metodo, centavos, estado: 'pagado', pagado_at: new Date().toISOString() }), 'Pago registrado')
  }

  const mensajeCliente = (p: Pedido) => {
    const falta = Math.max(0, p.anticipo_centavos - p.pagado_centavos)
    const t = `Hola ${p.nombre.split(' ')[0]}, soy la tía de Doña Concha. Te confirmo tu pedido ${p.folio}: ${p.items.map(i => `${i.cantidad} × ${i.nombre}`).join(', ')} para el ${larga(p.fecha)} a las ${hora12(p.hora)}. Total ${pesos(p.total_centavos)}.${falta ? ` Para apartarlo falta el anticipo de ${pesos(falta)}: ${SITIO}/p/${p.token}` : ''}`
    return `https://wa.me/52${p.whatsapp}?text=${encodeURIComponent(t)}`
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ flexShrink: 0, padding: '14px 20px 12px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Gift size={17} style={{ color: 'var(--accent)' }} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1 style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 17, margin: 0 }}>Doña Concha · Navidad</h1>
          <p style={{ color: 'var(--text-tertiary)', fontSize: 12, margin: '2px 0 0' }}>Pedidos del menú navideño. Se recogen en Constitución 215.</p>
        </div>
        <a href={SITIO} target="_blank" rel="noreferrer" style={btn}><ExternalLink size={14} /> Abrir sitio</a>
        <button onClick={() => { setCargando(true); cargar(true) }} style={btn} aria-label="Actualizar"><RefreshCw size={14} className={cargando ? 'spin' : undefined} /></button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px 32px' }}>
        <div style={{ marginBottom: 16 }}>
          <SegmentedControl options={[{ id: 'pedidos', label: `Pedidos (${proximos.length})` }, { id: 'menu', label: 'Menú y precios' }, { id: 'ajustes', label: 'Fechas y ajustes' }]} value={tab} onChange={v => setTab(v as Tab)} />
        </div>

        {tab === 'pedidos' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
              <KPITile label="Se entregan hoy" value={String(deHoy.length)} hint={deHoy.map(p => `${hora12(p.hora)} ${p.nombre.split(' ')[0]}`).join(', ') || 'Nada para hoy'} />
              <KPITile label="Por confirmar" value={String(proximos.filter(p => p.estado === 'nuevo').length)} hint="Pedidos nuevos sin confirmar por WhatsApp" />
              <KPITile label="Sin anticipo" value={String(sinAnticipo)} color={sinAnticipo ? 'var(--status-risk)' : undefined} hint="Pedidos próximos con anticipo pendiente" />
              <KPITile label="Por cobrar" value={pesos(porCobrar)} hint="Saldo de los pedidos próximos" />
              <KPITile label="Vendido" value={pesos(vivos.reduce((s, p) => s + p.total_centavos, 0))} hint={`${vivos.reduce((s, p) => s + p.paquetes_n, 0)} paquetes en ${vivos.length} pedidos`} />
            </div>
            <div style={{ marginBottom: 12 }}>
              <SegmentedControl options={[{ id: 'proximos', label: 'Por entregar' }, { id: 'entregados', label: 'Entregados' }, { id: 'todos', label: 'Todos' }]} value={filtro} onChange={v => setFiltro(v as Filtro)} />
            </div>
            {pedidos === null ? null : porFecha.length === 0 ? (
              <EmptyStateV2 icon={<Gift size={22} />} title={filtro === 'proximos' ? 'Sin pedidos por entregar' : 'Nada por aquí'} />
            ) : porFecha.map(([fecha, ps]) => (
              <section key={fecha} style={{ marginBottom: 20 }}>
                <h2 style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 8px', textTransform: 'capitalize' }}>
                  {larga(fecha)}{fecha === hoy ? ' · hoy' : ''} <span style={{ color: 'var(--text-tertiary)', fontWeight: 500, textTransform: 'none' }}>· {ps.filter(p => p.estado !== 'cancelado').reduce((s, p) => s + p.paquetes_n, 0)} paquetes</span>
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
                  {ps.map(p => {
                    const sig = SIGUIENTE[p.estado]
                    const resto = p.total_centavos - p.pagado_centavos
                    const faltaAnticipo = Math.max(0, p.anticipo_centavos - p.pagado_centavos)
                    const suyos = pagos.filter(x => x.pedido_id === p.id && x.estado === 'pagado')
                    return (
                      <article key={p.id} style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', padding: 14, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--text-primary)', opacity: p.estado === 'cancelado' ? 0.55 : 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <strong style={{ fontFamily: 'var(--font-mono)' }}>{p.folio}</strong>
                          <span style={{ fontWeight: 700 }}>{hora12(p.hora)}</span>
                          <span style={{ flex: 1 }} />
                          <StatusBadgeV2 tone={ESTADO_UI[p.estado].tone} label={ESTADO_UI[p.estado].label} />
                        </div>
                        <div style={{ fontWeight: 600 }}>
                          {p.nombre} · <a href={`https://wa.me/52${p.whatsapp}`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{p.whatsapp}</a>
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {p.items.map((i, n) => <li key={n}>{i.cantidad} × {i.nombre}{i.guarniciones.length ? ` — ${i.guarniciones.join(' y ')}` : ''}</li>)}
                        </ul>
                        {p.notas && <div style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>“{p.notas}”</div>}
                        <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                          Total <strong style={{ color: 'var(--text-primary)' }}>{pesos(p.total_centavos)}</strong> · Pagado {pesos(p.pagado_centavos)}
                          {suyos.length > 0 && ` (${suyos.map(x => `${pesos(x.centavos)} ${x.metodo}`).join(' + ')})`}
                          {' · '}
                          <strong style={{ color: resto > 0 ? (faltaAnticipo ? 'var(--status-risk)' : 'var(--text-primary)') : 'var(--status-healthy)' }}>
                            {resto <= 0 ? 'Liquidado' : faltaAnticipo ? `Falta anticipo ${pesos(faltaAnticipo)} (dijo: ${p.forma_anticipo})` : `Resta ${pesos(resto)}`}
                          </strong>
                        </div>
                        {p.estado !== 'cancelado' && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                            {sig && <button style={{ ...btn, background: 'var(--accent)', color: 'var(--text-inverse, #fff)', borderColor: 'var(--accent)' }} onClick={() => cambiarEstado(p, sig.a)}>{sig.label}</button>}
                            {resto > 0 && <button style={btn} onClick={() => registrarPago(p, 'transferencia')}><Landmark size={13} /> Transferencia</button>}
                            {resto > 0 && <button style={btn} onClick={() => registrarPago(p, 'efectivo')}><Banknote size={13} /> Efectivo</button>}
                            <a style={btn} href={mensajeCliente(p)} target="_blank" rel="noreferrer"><MessageCircle size={13} /> WhatsApp</a>
                            {p.estado !== 'entregado' && <button style={btn} onClick={() => cambiarEstado(p, 'cancelado')}>Cancelar</button>}
                          </div>
                        )}
                      </article>
                    )
                  })}
                </div>
              </section>
            ))}
          </>
        )}

        {tab === 'menu' && (
          <MenuEditor paquetes={paquetes} guarniciones={guarniciones} guardar={ok} />
        )}

        {tab === 'ajustes' && ajustes && (
          <div style={{ display: 'grid', gap: 28 }}>
            <AjustesEditor key={JSON.stringify(ajustes)} ajustes={ajustes} guardar={a => ok(supabase.from('navidad_ajustes').update(a).eq('id', 1), 'Ajustes guardados')} />
            <AlertasWhatsApp negocio="concha" />
          </div>
        )}
      </div>
    </div>
  )
}

type Guardar = (q: PromiseLike<{ error: { message: string } | null }>, bien?: string) => Promise<boolean>

/** Celda editable: guarda al salir del campo si cambió. */
function Celda({ valor, alGuardar, tipo = 'text', ancho }: { valor: string; alGuardar: (v: string) => void; tipo?: string; ancho?: number }) {
  return <input key={valor} type={tipo} defaultValue={valor} style={{ ...inp, width: ancho ?? '100%' }} onBlur={e => { if (e.target.value !== valor) alGuardar(e.target.value) }} />
}

function MenuEditor({ paquetes, guarniciones, guardar }: { paquetes: Paquete[]; guarniciones: Guarnicion[]; guardar: Guardar }) {
  return (
    <>
      <MenuEditorCuerpo paquetes={paquetes} guardar={guardar} />
      <GuarnicionesEditor guarniciones={guarniciones} guardar={guardar} />
    </>
  )
}

function MenuEditorCuerpo({ paquetes, guardar }: { paquetes: Paquete[]; guardar: Guardar }) {
  const pq = (id: string, cambio: Partial<Paquete>) => guardar(supabase.from('navidad_paquetes').update(cambio).eq('id', id), 'Guardado')
  const nuevo = () => {
    const nombre = window.prompt('Nombre del paquete nuevo:')?.trim()
    if (!nombre) return
    const precio = Number(window.prompt('Precio en pesos:', '2500'))
    if (!Number.isFinite(precio) || precio <= 0) return showToast('Precio inválido', 'error')
    guardar(supabase.from('navidad_paquetes').insert({ id: slug(nombre) || crypto.randomUUID(), nombre, descripcion: '', precio_centavos: Math.round(precio * 100), guarniciones_n: 2, horas_anticipacion: 24, orden: (paquetes.at(-1)?.orden ?? 0) + 1 }), 'Paquete agregado')
  }
  return (
    <section>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <h2 style={h2}>Paquetes</h2>
        <button style={btn} onClick={nuevo}><Plus size={13} /> Paquete</button>
      </div>
      <p style={nota}>Los cambios se guardan al salir de cada campo y se ven en el sitio al recargar. «Agotado» lo deja visible sin poder pedirse; «Visible» lo quita o lo pone en el menú.</p>
      <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: 'var(--text-primary)', minWidth: 900 }}>
          <thead><tr style={{ background: 'var(--bg-surface)', textAlign: 'left' }}>
            {['Orden', 'Nombre', 'Descripción', 'Precio $', 'Guarniciones', 'Horas antes', 'Foto (URL)', 'Agotado', 'Visible'].map(h => <th key={h} style={th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {paquetes.map(p => (
              <tr key={p.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                <td style={td}><Celda tipo="number" ancho={56} valor={String(p.orden)} alGuardar={v => pq(p.id, { orden: Math.round(Number(v)) || 0 })} /></td>
                <td style={td}><Celda valor={p.nombre} alGuardar={v => v.trim() && pq(p.id, { nombre: v.trim() })} /></td>
                <td style={{ ...td, minWidth: 260 }}><Celda valor={p.descripcion} alGuardar={v => pq(p.id, { descripcion: v.trim() })} /></td>
                <td style={td}><Celda tipo="number" ancho={90} valor={String(p.precio_centavos / 100)} alGuardar={v => Number(v) > 0 ? pq(p.id, { precio_centavos: Math.round(Number(v) * 100) }) : showToast('Precio inválido', 'error')} /></td>
                <td style={td}><Celda tipo="number" ancho={56} valor={String(p.guarniciones_n)} alGuardar={v => pq(p.id, { guarniciones_n: Math.max(0, Math.min(5, Math.round(Number(v)) || 0)) })} /></td>
                <td style={td}><Celda tipo="number" ancho={64} valor={String(p.horas_anticipacion)} alGuardar={v => pq(p.id, { horas_anticipacion: Math.max(0, Math.round(Number(v)) || 0) })} /></td>
                <td style={td}><Celda valor={p.foto_url ?? ''} alGuardar={v => pq(p.id, { foto_url: v.trim() || null })} /></td>
                <td style={{ ...td, textAlign: 'center' }}><input type="checkbox" checked={p.agotado} onChange={e => pq(p.id, { agotado: e.target.checked })} aria-label={`${p.nombre} agotado`} /></td>
                <td style={{ ...td, textAlign: 'center' }}><input type="checkbox" checked={p.activo} onChange={e => pq(p.id, { activo: e.target.checked })} aria-label={`${p.nombre} visible`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function GuarnicionesEditor({ guarniciones, guardar }: { guarniciones: Guarnicion[]; guardar: Guardar }) {
  const gu = (id: string, cambio: Partial<Guarnicion>) => guardar(supabase.from('navidad_guarniciones').update(cambio).eq('id', id), 'Guardado')
  const nueva = () => {
    const nombre = window.prompt('Nombre de la guarnición nueva:')?.trim()
    if (!nombre) return
    guardar(supabase.from('navidad_guarniciones').insert({ id: slug(nombre) || crypto.randomUUID(), nombre, corto: nombre, orden: (guarniciones.at(-1)?.orden ?? 0) + 1 }), 'Guarnición agregada')
  }
  return (
    <section style={{ marginTop: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <h2 style={h2}>Guarniciones</h2>
        <button style={btn} onClick={nueva}><Plus size={13} /> Guarnición</button>
      </div>
      <div style={{ display: 'grid', gap: 8, maxWidth: 620 }}>
        {guarniciones.map(g => (
          <div key={g.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: 'var(--text-primary)' }}>
            <Celda valor={g.nombre} alGuardar={v => v.trim() && gu(g.id, { nombre: v.trim() })} />
            <Celda ancho={150} valor={g.corto} alGuardar={v => gu(g.id, { corto: v.trim() })} />
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', whiteSpace: 'nowrap' }}><input type="checkbox" checked={g.activo} onChange={e => gu(g.id, { activo: e.target.checked })} /> Disponible</label>
          </div>
        ))}
      </div>
      <p style={nota}>El segundo campo es el nombre corto que sale en el resumen del cliente («Puré y macarrones»).</p>
    </section>
  )
}

function AjustesEditor({ ajustes, guardar }: { ajustes: Ajustes; guardar: (a: Partial<Ajustes>) => void }) {
  const [a, setA] = useState(ajustes)
  const [cerradas, setCerradas] = useState(ajustes.fechas_cerradas.join(', '))
  const campo = (etiqueta: string, ayuda: string, hijo: React.ReactNode) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
      {etiqueta}{hijo}<span style={{ ...nota, margin: 0, fontWeight: 400 }}>{ayuda}</span>
    </label>
  )
  const enviar = () => {
    const fechas = cerradas.split(/[\s,]+/).filter(Boolean)
    if (fechas.some(f => !/^\d{4}-\d{2}-\d{2}$/.test(f))) return showToast('Días cerrados: usa el formato AAAA-MM-DD', 'error')
    if (a.spei_clabe && a.spei_clabe.length !== 18) return showToast('La CLABE lleva 18 dígitos', 'error')
    guardar({ ...a, fechas_cerradas: fechas })
  }
  return (
    <section style={{ maxWidth: 620, display: 'grid', gap: 16 }}>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
        <input type="checkbox" checked={a.pedidos_abiertos} onChange={e => setA({ ...a, pedidos_abiertos: e.target.checked })} /> Recibir pedidos en línea
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {campo('Primer día de entrega', 'Vacío: desde que se cumpla la anticipación.', <input type="date" style={inp} value={a.fecha_primera ?? ''} onChange={e => setA({ ...a, fecha_primera: e.target.value || null })} />)}
        {campo('Último día de entrega', 'Vacío: sin límite.', <input type="date" style={inp} value={a.fecha_ultima ?? ''} onChange={e => setA({ ...a, fecha_ultima: e.target.value || null })} />)}
        {campo('Se recoge desde', 'Vacío: cualquier hora.', <input type="time" style={inp} value={a.hora_desde?.slice(0, 5) ?? ''} onChange={e => setA({ ...a, hora_desde: e.target.value || null })} />)}
        {campo('Se recoge hasta', 'Vacío: cualquier hora.', <input type="time" style={inp} value={a.hora_hasta?.slice(0, 5) ?? ''} onChange={e => setA({ ...a, hora_hasta: e.target.value || null })} />)}
        {campo('Paquetes máximos por día', 'Vacío: sin tope.', <input type="number" min={1} style={inp} value={a.tope_paquetes_dia ?? ''} onChange={e => setA({ ...a, tope_paquetes_dia: e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : null })} />)}
        {campo('Anticipo %', 'Porcentaje del total para apartar.', <input type="number" min={0} max={100} style={inp} value={a.anticipo_pct} onChange={e => setA({ ...a, anticipo_pct: Math.max(0, Math.min(100, Math.round(Number(e.target.value)) || 0)) })} />)}
      </div>
      {campo('Días que no se entrega', 'Fechas AAAA-MM-DD separadas por coma. Ej. 2026-12-25, 2027-01-01', <input style={inp} value={cerradas} onChange={e => setCerradas(e.target.value)} />)}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
        <input type="checkbox" checked={a.tarjeta_activa !== false} onChange={e => setA({ ...a, tarjeta_activa: e.target.checked })} /> Ofrecer pago con tarjeta con BanxPay
      </label>
      <h2 style={h2}>Anticipo por transferencia</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {campo('Banco', 'Como sale en tu estado de cuenta.', <input style={inp} value={a.spei_banco ?? ''} onChange={e => setA({ ...a, spei_banco: e.target.value || null })} />)}
        {campo('Titular', 'A nombre de quién está la cuenta.', <input style={inp} value={a.spei_titular ?? ''} onChange={e => setA({ ...a, spei_titular: e.target.value || null })} />)}
      </div>
      {campo('CLABE interbancaria', '18 dígitos. Vacía: el sitio solo ofrece efectivo en sucursal.', <input style={inp} inputMode="numeric" value={a.spei_clabe ?? ''} onChange={e => setA({ ...a, spei_clabe: e.target.value.replace(/\D/g, '').slice(0, 18) || null })} />)}
      <h2 style={h2}>Avisos</h2>
      {campo('Correo que recibe cada pedido', 'Puedes poner varios separados por coma.', <input style={inp} type="text" value={a.correo_pedidos ?? ''} onChange={e => setA({ ...a, correo_pedidos: e.target.value.trim() || null })} />)}
      {campo('Aviso en el sitio', 'Texto opcional arriba de los paquetes.', <input style={inp} value={a.aviso ?? ''} onChange={e => setA({ ...a, aviso: e.target.value || null })} maxLength={200} />)}
      <p style={nota}>La anticipación (24 o 72 horas) se cambia por paquete en «Menú y precios».</p>
      <div><button style={{ ...btn, background: 'var(--accent)', color: 'var(--text-inverse, #fff)', borderColor: 'var(--accent)', padding: '9px 16px' }} onClick={enviar}>Guardar ajustes</button></div>
    </section>
  )
}

const btn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 12, fontWeight: 600,
  color: 'var(--text-primary)', background: 'var(--bg-elevated)', border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-sm)', cursor: 'pointer', textDecoration: 'none',
}
const inp: React.CSSProperties = {
  padding: '7px 9px', fontSize: 13, color: 'var(--text-primary)', background: 'var(--bg-elevated)',
  border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)', fontFamily: 'inherit', boxSizing: 'border-box',
}
const td: React.CSSProperties = { padding: '8px 10px', verticalAlign: 'middle' }
const th: React.CSSProperties = { padding: '10px', fontWeight: 600, fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em', color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }
const h2: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }
const nota: React.CSSProperties = { fontSize: 12, color: 'var(--text-tertiary)', margin: '0 0 10px' }
