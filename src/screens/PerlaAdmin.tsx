import { useCallback, useEffect, useMemo, useState } from 'react'
import { BedDouble, ExternalLink, RefreshCw, Download, Lock, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import AlertasWhatsApp from '../components/AlertasWhatsApp'
import { KPITile, SegmentedControl, StatusBadgeV2, EmptyStateV2, showToast, type StatusTone } from '../components/v2'

// ─────────────────────────────────────────────────────────────────────────────
// PERLA ESCONDIDA · el lado interno de las reservas del hotel
//
// Las reservas las escribe el landing público (Next.js, carpeta perla/) con
// BanxPay (cobro con tarjeta) + aviso verificado. Aquí se ven ocupación, ingresos y huéspedes, se
// bloquean fechas a mano (reservas por WhatsApp, mantenimiento) y se cancelan
// bloqueos. Un reembolso se hace en BanxPay; aquí solo se marca.
//
// Acceso: MASTER, C_LEVEL, DEV o la app 'perla' asignada; la policy
// (fn_perla_staff) lo vuelve a verificar en la base.
// ─────────────────────────────────────────────────────────────────────────────

type Estado = 'apartada' | 'pagada' | 'bloqueada' | 'expirada' | 'cancelada' | 'reembolsada' | 'conflicto'
interface Reserva {
  id: string; codigo: string; habitacion: 'privada' | 'doble'; entrada: string; salida: string; noches: number
  huespedes: number; nombre: string | null; correo: string | null; telefono: string | null
  tarifa_centavos: number; total_centavos: number; estado: Estado; origen: string
  apartada_hasta: string | null; stripe_session_id: string | null; stripe_payment_intent: string | null
  correo_huesped_at: string | null; aviso_hotel_at: string | null; notas: string | null
  pagada_at: string | null; created_at: string
}

const HABITACIONES: { id: Reserva['habitacion']; nombre: string }[] = [
  { id: 'privada', nombre: 'Cuarto Perla' },
  { id: 'doble', nombre: 'Cuarto Concha' },
]
const nombreHab = (id: string) => HABITACIONES.find(h => h.id === id)?.nombre ?? id
const LANDING = (import.meta.env.VITE_PERLA_URL as string | undefined) || '/perla'

const pesos = (centavos: number) => '$' + Math.round(centavos / 100).toLocaleString('es-MX')
const hoyMzt = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mazatlan' }).format(new Date())
const sumar = (s: string, d: number) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10) }
const corta = (s: string) => new Date(s + 'T12:00:00Z').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

const VIVAS: Estado[] = ['pagada', 'bloqueada']
const vigente = (r: Reserva, ahora: number) => r.estado === 'apartada' && !!r.apartada_hasta && new Date(r.apartada_hasta).getTime() > ahora

const ESTADO_UI: Record<Estado, { tone: StatusTone; label: string }> = {
  pagada: { tone: 'healthy', label: 'Pagada' },
  apartada: { tone: 'attention', label: 'Pagando' },
  bloqueada: { tone: 'accent', label: 'Bloqueada' },
  expirada: { tone: 'neutral', label: 'Vencida' },
  cancelada: { tone: 'neutral', label: 'Cancelada' },
  reembolsada: { tone: 'risk', label: 'Reembolsada' },
  conflicto: { tone: 'risk', label: 'Conflicto · reembolsar' },
}

type Filtro = 'proximas' | 'pagando' | 'pasadas' | 'todas'

export function PerlaAdmin() {
  const [reservas, setReservas] = useState<Reserva[] | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('proximas')
  const [cargando, setCargando] = useState(false)
  const [ahora, setAhora] = useState(0)
  const [bloqueo, setBloqueo] = useState(false)

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from('perla_reservas').select('*').order('entrada', { ascending: true })
    if (error) showToast('No se pudieron cargar las reservas', 'error')
    setReservas((data ?? []) as Reserva[])
    setAhora(Date.now())
    setCargando(false)
  }, [])

  useEffect(() => {
    const t0 = setTimeout(cargar, 0)
    const t = setInterval(cargar, 30_000)
    return () => { clearTimeout(t0); clearInterval(t) }
  }, [cargar])

  const hoy = useMemo(() => (ahora ? hoyMzt() : ''), [ahora])
  const todas = useMemo(() => reservas ?? [], [reservas])
  const pagadas = todas.filter(r => r.estado === 'pagada')
  const ocupan = todas.filter(r => VIVAS.includes(r.estado) || vigente(r, ahora))
  const conflictos = todas.filter(r => r.estado === 'conflicto')

  // KPIs: ocupación de los próximos 30 días e ingresos del mes en curso
  const ventana = 30
  const nochesOcupadas = useMemo(() => {
    if (!hoy) return 0
    const fin = sumar(hoy, ventana)
    return ocupan.reduce((s, r) => {
      const a = r.entrada > hoy ? r.entrada : hoy
      const b = r.salida < fin ? r.salida : fin
      return s + Math.max(0, (Date.parse(b) - Date.parse(a)) / 86_400_000)
    }, 0)
  }, [ocupan, hoy])
  const ocupacion = Math.round((nochesOcupadas / (ventana * HABITACIONES.length)) * 100)
  const mes = hoy.slice(0, 7)
  const ingresoMes = pagadas.filter(r => (r.pagada_at ?? '').slice(0, 7) === mes).reduce((s, r) => s + r.total_centavos, 0)
  const ingresoTotal = pagadas.reduce((s, r) => s + r.total_centavos, 0)
  const proximas = todas.filter(r => (r.estado === 'pagada' || r.estado === 'bloqueada' || r.estado === 'conflicto') && r.salida >= hoy)
  const pagando = todas.filter(r => vigente(r, ahora))
  const sinCorreo = pagadas.filter(r => !r.correo_huesped_at && r.salida >= hoy).length
  const llegadasHoy = pagadas.filter(r => r.entrada === hoy)

  const lista = filtro === 'proximas' ? proximas
    : filtro === 'pagando' ? pagando
    : filtro === 'pasadas' ? todas.filter(r => r.salida < hoy && r.estado === 'pagada').reverse()
    : [...todas].reverse()

  async function cambiarEstado(r: Reserva, estado: Estado, confirmar: string) {
    if (!window.confirm(confirmar)) return
    const { error } = await supabase.from('perla_reservas').update({ estado, apartada_hasta: null }).eq('id', r.id)
    if (error) showToast(`No se pudo: ${error.message}`, 'error')
    else showToast('Listo', 'success')
    cargar()
  }

  function exportarCsv() {
    const filas = [['codigo', 'estado', 'habitacion', 'entrada', 'salida', 'noches', 'huespedes', 'nombre', 'correo', 'telefono', 'total_mxn', 'origen', 'pagada'],
      ...todas.filter(r => r.estado !== 'expirada').map(r => [r.codigo, r.estado, nombreHab(r.habitacion), r.entrada, r.salida, String(r.noches), String(r.huespedes),
        r.nombre ?? '', r.correo ?? '', r.telefono ?? '', String(r.total_centavos / 100), r.origen, r.pagada_at ?? ''])]
    const csv = filas.map(f => f.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `perla-reservas-${hoy}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ flexShrink: 0, padding: '14px 20px 12px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <BedDouble size={17} style={{ color: 'var(--accent)' }} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1 style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 17, margin: 0 }}>Perla Escondida</h1>
          <p style={{ color: 'var(--text-tertiary)', fontSize: 12, margin: '2px 0 0' }}>Constitución 215 · 2 habitaciones. Reservas pagadas con BanxPay desde el landing público.</p>
        </div>
        <button onClick={() => setBloqueo(true)} style={btn}><Lock size={14} /> Bloquear fechas</button>
        {LANDING && <a href={LANDING} target="_blank" rel="noreferrer" style={btn}><ExternalLink size={14} /> Abrir landing</a>}
        <button onClick={exportarCsv} style={btn} disabled={!todas.length}><Download size={14} /> CSV</button>
        <button onClick={() => { setCargando(true); cargar() }} style={btn} aria-label="Actualizar"><RefreshCw size={14} className={cargando ? 'spin' : undefined} /></button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px 32px' }}>
        {conflictos.length > 0 && (
          <div role="alert" style={{ border: '1px solid var(--status-risk)', color: 'var(--status-risk)', borderRadius: 'var(--radius-md)', padding: '10px 14px', marginBottom: 14, fontSize: 13 }}>
            {conflictos.length === 1 ? 'Hay 1 reserva' : `Hay ${conflictos.length} reservas`} pagada{conflictos.length === 1 ? '' : 's'} sobre fechas que ya estaban tomadas. Reembolsa en BanxPay o reubica, y márcala.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
          <KPITile label="Ocupación 30 días" value={`${ocupacion}%`} hint={`${nochesOcupadas} de ${ventana * HABITACIONES.length} noches`} />
          <KPITile label={`Ingreso ${new Date().toLocaleDateString('es-MX', { month: 'long' })}`} value={`${pesos(ingresoMes)} MXN`} />
          <KPITile label="Ingreso total" value={`${pesos(ingresoTotal)} MXN`} hint={`${pagadas.length} reservas pagadas`} />
          <KPITile label="Llegan hoy" value={String(llegadasHoy.length)} hint={llegadasHoy.map(r => r.nombre).join(', ') || 'Nadie'} />
          <KPITile label="Pagando ahora" value={String(pagando.length)} hint="Apartados de 35 min mientras pagan en BanxPay" />
          <KPITile label="Correos" value={sinCorreo ? `${sinCorreo} sin enviar` : 'Al día'} color={sinCorreo ? 'var(--status-risk)' : undefined} hint="Confirmaciones a huéspedes con estancia próxima" />
        </div>

        {hoy && <Ocupacion reservas={ocupan} hoy={hoy} ahora={ahora} />}

        <div style={{ margin: '18px 0 12px' }}>
          <SegmentedControl
            options={[
              { id: 'proximas', label: `Próximas (${proximas.length})` },
              { id: 'pagando', label: `Pagando (${pagando.length})` },
              { id: 'pasadas', label: 'Pasadas' },
              { id: 'todas', label: 'Todas' },
            ]}
            value={filtro} onChange={v => setFiltro(v as Filtro)}
          />
        </div>

        {reservas === null ? null : lista.length === 0 ? (
          <EmptyStateV2 icon={<BedDouble size={22} />} title={filtro === 'proximas' ? 'Sin reservas próximas' : 'Nada por aquí'} />
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: 'var(--text-primary)' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface)', textAlign: 'left' }}>
                  {['Código', 'Habitación', 'Entrada → salida', 'Noches', 'Huésp.', 'Nombre', 'Contacto', 'Total', 'Estado', ''].map(h => (
                    <th key={h} style={{ padding: '10px 12px', fontWeight: 600, fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em', color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.map(r => {
                  const ui = r.estado === 'apartada' && !vigente(r, ahora) ? ESTADO_UI.expirada : ESTADO_UI[r.estado]
                  const tel = (r.telefono ?? '').replace(/\D/g, '').replace(/^(\d{10})$/, '52$1')
                  return (
                    <tr key={r.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                      <td style={{ ...td, fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{r.codigo}</td>
                      <td style={td}>{nombreHab(r.habitacion)}</td>
                      <td style={{ ...td, whiteSpace: 'nowrap' }}>{corta(r.entrada)} → {corta(r.salida)}</td>
                      <td style={{ ...td, textAlign: 'center' }}>{r.noches}</td>
                      <td style={{ ...td, textAlign: 'center' }}>{r.estado === 'bloqueada' ? '—' : r.huespedes}</td>
                      <td style={td}>
                        {r.nombre ?? '—'}
                        {r.notas && <div style={{ color: 'var(--text-tertiary)', fontSize: 11, marginTop: 4, maxWidth: 240 }}>{r.notas}</div>}
                      </td>
                      <td style={{ ...td, fontSize: 12 }}>
                        {r.correo && <div><a href={`mailto:${r.correo}`} style={{ color: 'inherit' }}>{r.correo}</a></div>}
                        {tel && <div><a href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{r.telefono}</a></div>}
                      </td>
                      <td style={td}>{r.total_centavos ? pesos(r.total_centavos) : '—'}</td>
                      <td style={td}>
                        <StatusBadgeV2 tone={ui.tone} label={ui.label} />
                        {r.estado === 'pagada' && !r.correo_huesped_at && <div style={{ color: 'var(--status-risk)', fontSize: 11, marginTop: 4 }}>Sin correo de confirmación</div>}
                      </td>
                      <td style={{ ...td, whiteSpace: 'nowrap' }}>
                        {r.estado === 'bloqueada' && (
                          <button style={{ ...btn, padding: '6px 10px' }} onClick={() => cambiarEstado(r, 'cancelada', `¿Liberar ${corta(r.entrada)} → ${corta(r.salida)}?`)}><X size={13} /> Liberar</button>
                        )}
                        {(r.estado === 'pagada' || r.estado === 'conflicto') && (
                          <button style={{ ...btn, padding: '6px 10px' }} title="Haz primero el reembolso en BanxPay"
                            onClick={() => cambiarEstado(r, 'reembolsada', `¿Marcar ${r.codigo} como reembolsada y liberar las fechas? El reembolso se hace en tu cuenta de BanxPay.`)}>
                            Marcar reembolso
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ marginTop: 24 }}><AlertasWhatsApp negocio="perla" /></div>
      </div>

      {bloqueo && <DialogoBloqueo onCerrar={() => setBloqueo(false)} onListo={() => { setBloqueo(false); cargar() }} hoy={hoy || hoyMzt()} />}
    </div>
  )
}

/* Tira de ocupación de los próximos 45 días, una fila por habitación */
function Ocupacion({ reservas, hoy, ahora }: { reservas: Reserva[]; hoy: string; ahora: number }) {
  const dias = Array.from({ length: 45 }, (_, i) => sumar(hoy, i))
  const estadoDe = (hab: string, d: string) => reservas.find(r => r.habitacion === hab && r.entrada <= d && d < r.salida)
  const color = (r?: Reserva) => !r ? 'var(--bg-elevated)'
    : r.estado === 'pagada' ? 'var(--status-healthy)'
    : r.estado === 'bloqueada' ? 'var(--accent)'
    : vigente(r, ahora) ? 'var(--status-attention)' : 'var(--bg-elevated)'
  return (
    <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: 12, overflowX: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: `110px repeat(${dias.length}, minmax(16px, 1fr))`, gap: 2, minWidth: 110 + dias.length * 18, fontSize: 10, color: 'var(--text-tertiary)' }}>
        <span />
        {dias.map(d => <span key={d} style={{ textAlign: 'center', fontWeight: d.endsWith('-01') ? 700 : 400 }}>{+d.slice(8)}</span>)}
        {HABITACIONES.map(h => (
          <div key={h.id} style={{ display: 'contents' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: 12, alignSelf: 'center' }}>{h.nombre}</span>
            {dias.map(d => {
              const r = estadoDe(h.id, d)
              return <span key={d} title={r ? `${corta(d)} · ${r.nombre ?? r.notas ?? r.estado} (${r.codigo})` : `${corta(d)} · libre`}
                style={{ height: 22, borderRadius: 3, background: color(r) }} />
            })}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 11, color: 'var(--text-tertiary)' }}>
        <span><i style={{ ...punto, background: 'var(--status-healthy)' }} /> Pagada</span>
        <span><i style={{ ...punto, background: 'var(--accent)' }} /> Bloqueada</span>
        <span><i style={{ ...punto, background: 'var(--status-attention)' }} /> Pagando</span>
        <span><i style={{ ...punto, background: 'var(--bg-elevated)', border: '1px solid var(--border-default)' }} /> Libre</span>
      </div>
    </div>
  )
}

/* Bloqueo manual: reservas por WhatsApp, mantenimiento, uso propio */
function DialogoBloqueo({ onCerrar, onListo, hoy }: { onCerrar: () => void; onListo: () => void; hoy: string }) {
  const [habitacion, setHabitacion] = useState<Reserva['habitacion']>('privada')
  const [entrada, setEntrada] = useState(hoy)
  const [salida, setSalida] = useState(sumar(hoy, 1))
  const [nombre, setNombre] = useState('')
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    if (salida <= entrada) return showToast('La salida tiene que ser después de la entrada', 'error')
    setGuardando(true)
    const { error } = await supabase.from('perla_reservas').insert({
      habitacion, entrada, salida, estado: 'bloqueada', origen: 'manual',
      nombre: nombre.trim() || null, notas: notas.trim() || null,
    })
    setGuardando(false)
    if (error) {
      showToast(error.code === '23P01' ? 'Esas fechas ya están ocupadas en esa habitación' : `No se pudo: ${error.message}`, 'error')
      return
    }
    showToast('Fechas bloqueadas', 'success')
    onListo()
  }

  const campo: React.CSSProperties = { width: '100%', padding: '8px 10px', fontSize: 13, background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)' }
  const etiqueta: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '.04em' }

  return (
    <div role="dialog" aria-modal="true" aria-label="Bloquear fechas" onClick={e => e.target === e.currentTarget && onCerrar()}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', display: 'grid', placeItems: 'center', zIndex: 100, padding: 16 }}>
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)', padding: 20, width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>Bloquear fechas</h2>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-tertiary)' }}>Para reservas por WhatsApp, mantenimiento o uso propio. El landing deja de ofrecer esas noches.</p>
        <label style={etiqueta}>Habitación
          <select value={habitacion} onChange={e => setHabitacion(e.target.value as Reserva['habitacion'])} style={campo}>
            {HABITACIONES.map(h => <option key={h.id} value={h.id}>{h.nombre}</option>)}
          </select>
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label style={etiqueta}>Entrada<input type="date" value={entrada} onChange={e => setEntrada(e.target.value)} style={campo} /></label>
          <label style={etiqueta}>Salida<input type="date" value={salida} min={sumar(entrada, 1)} onChange={e => setSalida(e.target.value)} style={campo} /></label>
        </div>
        <label style={etiqueta}>Nombre (opcional)<input value={nombre} onChange={e => setNombre(e.target.value)} style={campo} placeholder="Huésped por WhatsApp" /></label>
        <label style={etiqueta}>Notas<input value={notas} onChange={e => setNotas(e.target.value)} style={campo} placeholder="Pagó por transferencia, mantenimiento…" /></label>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button onClick={onCerrar} style={btn}>Cancelar</button>
          <button onClick={guardar} disabled={guardando} style={{ ...btn, background: 'var(--accent)', color: 'var(--bg-base, #000)', borderColor: 'var(--accent)' }}><Lock size={14} /> {guardando ? 'Guardando…' : 'Bloquear'}</button>
        </div>
      </div>
    </div>
  )
}

const td: React.CSSProperties = { padding: '10px 12px', verticalAlign: 'top' }
const punto: React.CSSProperties = { display: 'inline-block', width: 10, height: 10, borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }
const btn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 12, fontWeight: 600,
  color: 'var(--text-primary)', background: 'var(--bg-elevated)', border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-sm)', cursor: 'pointer', textDecoration: 'none',
}
