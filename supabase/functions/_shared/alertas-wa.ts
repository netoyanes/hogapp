// Alertas por WhatsApp al equipo: pedidos de Doña Concha y reservas de Perla.
//
// Sale del número de empresa que ya usa HOG APP (WhatsApp Cloud API de Meta:
// WHATSAPP_TOKEN y WHATSAPP_PHONE_NUMBER_ID) hacia los números dados de alta en
// HOG APP (tabla alertas_wa_destinos, por negocio).
//
// Meta solo deja que una empresa escriba primero con una plantilla aprobada,
// así que todo va con la plantilla de utilidad ALERTAS_WA_PLANTILLA
// (por omisión «alerta_negocio», idioma es_MX) con 7 variables:
//   {{1}} qué pasó · {{2}} negocio · {{3}} folio o código · {{4}} cliente
//   {{5}} fecha · {{6}} total · {{7}} detalle
// El texto para darla de alta está en supabase/alertas_whatsapp.sql.
//
// Cada aviso sale una sola vez por (evento, referencia, teléfono): la fila en
// alertas_wa_envios se reclama antes de mandar. Un aviso que falla queda con
// estado 'error' y nunca detiene la venta o la reserva.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

export type Negocio = 'concha' | 'perla'
export type Alerta = {
  negocio: Negocio
  evento: string // p. ej. 'concha.pedido', 'concha.anticipo', 'perla.reserva'
  referencia: string // folio, código o id del cobro: junto con evento, la llave anti-duplicados
  que: string
  folio: string
  cliente: string
  fecha: string
  total: string
  detalle: string
}

const NOMBRE: Record<Negocio, string> = { concha: 'Doña Concha', perla: 'Perla Escondida' }
const META = 'https://graph.facebook.com/v20.0'
const env = (k: string) => Deno.env.get(k) ?? ''

// Meta rechaza variables vacías, con saltos de línea, tabuladores o más de 4 espacios seguidos.
const limpio = (s: string, max = 160) => {
  const t = String(s ?? '').replace(/[\r\n\t]+/g, ' · ').replace(/\s{2,}/g, ' ').trim()
  return (t.length > max ? t.slice(0, max - 1) + '…' : t) || '—'
}

// 10 dígitos = celular de México. Con lada de país se deja como viene.
export const telefonoWa = (t: string) => {
  const d = String(t ?? '').replace(/\D/g, '')
  return d.length === 10 ? '52' + d : d
}

async function mandar(para: string, a: Alerta): Promise<{ ok: boolean; id?: string; error?: string }> {
  const r = await fetch(`${META}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: para,
      type: 'template',
      template: {
        name: env('ALERTAS_WA_PLANTILLA') || 'alerta_negocio',
        language: { code: env('ALERTAS_WA_IDIOMA') || 'es_MX' },
        components: [{
          type: 'body',
          parameters: [a.que, NOMBRE[a.negocio], a.folio, a.cliente, a.fecha, a.total, a.detalle]
            .map((v, i) => ({ type: 'text', text: limpio(v, i === 6 ? 300 : 160) })),
        }],
      },
    }),
    signal: AbortSignal.timeout(8000),
  }).catch((e) => ({ ok: false, json: async () => ({ error: { message: String(e) } }) }) as unknown as Response)
  const datos = await r.json().catch(() => ({}))
  if (r.ok) return { ok: true, id: datos?.messages?.[0]?.id }
  return { ok: false, error: String(datos?.error?.message ?? `HTTP ${r.status}`).slice(0, 300) }
}

export async function alertarWhatsApp(db: SupabaseClient, a: Alerta): Promise<void> {
  try {
    if (!env('WHATSAPP_TOKEN') || !env('WHATSAPP_PHONE_NUMBER_ID')) return
    const { data: destinos, error } = await db.from('alertas_wa_destinos').select('telefono').eq('negocio', a.negocio).eq('activo', true)
    if (error) { console.error('[alertas-wa] destinos', error.message); return }
    await Promise.all((destinos ?? []).map(async ({ telefono }) => {
      const para = telefonoWa(telefono)
      // Se reclama el envío: si la fila ya existe (aviso repetido), no se manda otra vez.
      const { data: fila, error: e } = await db.from('alertas_wa_envios')
        .insert({ negocio: a.negocio, evento: a.evento, referencia: a.referencia, telefono: para })
        .select('id').single()
      if (e || !fila) { if (e?.code !== '23505') console.error('[alertas-wa] registro', e?.message); return }
      const r = await mandar(para, a)
      await db.from('alertas_wa_envios').update(r.ok
        ? { estado: 'enviado', wa_message_id: r.id ?? null }
        : { estado: 'error', error: r.error ?? 'error' }).eq('id', fila.id)
      if (!r.ok) console.error('[alertas-wa] Meta', para.slice(-4), r.error)
    }))
  } catch (e) {
    console.error('[alertas-wa]', e)
  }
}

// Para no hacer esperar al cliente: el aviso termina después de responder.
export function enSegundoPlano(p: Promise<unknown>) {
  // deno-lint-ignore no-explicit-any
  const er = (globalThis as any).EdgeRuntime
  if (er?.waitUntil) er.waitUntil(p)
  else p.catch(() => {})
}
