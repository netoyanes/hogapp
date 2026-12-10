import { useCallback, useEffect, useState } from 'react'
import { MessageCircle, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { showToast } from './v2'

// Quién recibe por WhatsApp los avisos de un negocio (pedidos de Doña Concha,
// reservas de Perla). Los manda la edge function con la plantilla de Meta
// «alerta_negocio»; ver supabase/alertas_whatsapp.sql.

type Destino = { id: string; nombre: string | null; telefono: string; activo: boolean }
type Envio = { id: number; evento: string; referencia: string; telefono: string; estado: string; error: string | null; created_at: string }

const EVENTOS: Record<string, string> = {
  'concha.pedido': 'Pedido nuevo', 'concha.anticipo': 'Anticipo pagado', 'concha.liquidacion': 'Liquidación pagada',
  'perla.reserva': 'Reserva pagada', 'perla.conflicto': 'Pago con fechas ocupadas',
}
const visible = (t: string) => t.length === 12 && t.startsWith('52') ? `${t.slice(2, 5)} ${t.slice(5, 8)} ${t.slice(8)}` : `+${t}`

export default function AlertasWhatsApp({ negocio }: { negocio: 'concha' | 'perla' }) {
  const [destinos, setDestinos] = useState<Destino[] | null>(null)
  const [envios, setEnvios] = useState<Envio[]>([])
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [falta, setFalta] = useState(false)

  const cargar = useCallback(async () => {
    const [d, e] = await Promise.all([
      supabase.from('alertas_wa_destinos').select('id, nombre, telefono, activo').eq('negocio', negocio).order('created_at'),
      supabase.from('alertas_wa_envios').select('id, evento, referencia, telefono, estado, error, created_at').eq('negocio', negocio).order('created_at', { ascending: false }).limit(8),
    ])
    if (d.error) { setFalta(true); setDestinos([]); return }
    setDestinos(d.data as Destino[])
    setEnvios((e.data ?? []) as Envio[])
  }, [negocio])
  useEffect(() => { const t = setTimeout(() => void cargar(), 0); return () => clearTimeout(t) }, [cargar])

  async function agregar() {
    const d = telefono.replace(/\D/g, '')
    if (d.length !== 10 && !(d.length >= 11 && d.length <= 15)) return showToast('Escribe el WhatsApp a 10 dígitos', 'error')
    const { error } = await supabase.from('alertas_wa_destinos').insert({ negocio, nombre: nombre.trim() || null, telefono: d.length === 10 ? '52' + d : d })
    if (error) return showToast(error.code === '23505' ? 'Ese número ya recibe avisos' : `No se pudo: ${error.message}`, 'error')
    setNombre(''); setTelefono('')
    showToast('Número agregado', 'success')
    void cargar()
  }
  async function cambiar(d: Destino, activo: boolean) {
    const { error } = await supabase.from('alertas_wa_destinos').update({ activo }).eq('id', d.id)
    if (error) return showToast(`No se pudo: ${error.message}`, 'error')
    void cargar()
  }
  async function quitar(d: Destino) {
    if (!confirm(`¿Dejar de mandar avisos a ${d.nombre ?? visible(d.telefono)}?`)) return
    const { error } = await supabase.from('alertas_wa_destinos').delete().eq('id', d.id)
    if (error) return showToast(`No se pudo: ${error.message}`, 'error')
    void cargar()
  }

  return (
    <section style={{ maxWidth: 620, display: 'grid', gap: 10 }}>
      <h2 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
        <MessageCircle size={15} /> Avisos por WhatsApp
      </h2>
      <p style={nota}>
        {negocio === 'concha' ? 'Cada pedido nuevo y cada pago con tarjeta' : 'Cada reserva pagada'} llega por WhatsApp a estos números,
        desde el número de empresa de HOG.
      </p>
      {falta && <p style={{ ...nota, color: 'var(--status-risk)' }}>Falta crear las tablas de avisos (supabase/alertas_whatsapp.sql).</p>}
      {destinos?.map(d => (
        <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-primary)' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
            <input type="checkbox" checked={d.activo} onChange={e => cambiar(d, e.target.checked)} />
            <span style={{ fontWeight: 600 }}>{d.nombre ?? 'Sin nombre'}</span>
            <span style={{ color: 'var(--text-tertiary)' }}>{visible(d.telefono)}</span>
          </label>
          <button onClick={() => quitar(d)} style={btn} aria-label="Quitar número"><Trash2 size={13} /></button>
        </div>
      ))}
      {destinos && !destinos.length && !falta && <p style={nota}>Todavía nadie recibe avisos.</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input style={{ ...inp, flex: '1 1 140px' }} placeholder="Nombre (Neto, cocina…)" value={nombre} onChange={e => setNombre(e.target.value)} />
        <input style={{ ...inp, flex: '1 1 140px' }} placeholder="WhatsApp a 10 dígitos" inputMode="tel" value={telefono} onChange={e => setTelefono(e.target.value)} />
        <button style={btn} onClick={agregar}><Plus size={13} /> Agregar</button>
      </div>
      {!!envios.length && (
        <div style={{ display: 'grid', gap: 4, marginTop: 6 }}>
          <span style={{ ...nota, margin: 0, fontWeight: 600 }}>Últimos avisos</span>
          {envios.map(e => (
            <span key={e.id} style={{ fontSize: 12, color: e.estado === 'error' ? 'var(--status-risk)' : 'var(--text-secondary)' }}
              title={e.error ?? undefined}>
              {new Date(e.created_at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })} · {EVENTOS[e.evento] ?? e.evento} {e.referencia.startsWith('bxcs_') ? '' : e.referencia} → {visible(e.telefono)} · {e.estado === 'enviado' ? 'enviado' : e.estado === 'error' ? `no salió: ${e.error ?? ''}` : 'enviando'}
            </span>
          ))}
        </div>
      )}
    </section>
  )
}

const nota: React.CSSProperties = { fontSize: 12, color: 'var(--text-tertiary)', margin: 0 }
const inp: React.CSSProperties = {
  padding: '7px 9px', fontSize: 13, color: 'var(--text-primary)', background: 'var(--bg-elevated)',
  border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)', fontFamily: 'inherit', boxSizing: 'border-box',
}
const btn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 12, fontWeight: 600,
  color: 'var(--text-primary)', background: 'var(--bg-elevated)', border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-sm)', cursor: 'pointer',
}
