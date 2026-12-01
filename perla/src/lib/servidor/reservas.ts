import 'server-only'
import type Stripe from 'stripe'
import { avisoHotel, correoHuesped } from './correo'
import { stripe } from './stripe'
import { db, type Reserva } from './supabase'

/**
 * Marca como pagada la reserva de una sesión de Checkout y manda los correos.
 * Idempotente: el webhook y la página de éxito pueden llamarla los dos.
 */
export async function confirmarSesion(sesion: Stripe.Checkout.Session): Promise<Reserva | null> {
  if (sesion.payment_status !== 'paid') return null
  const pi = typeof sesion.payment_intent === 'string' ? sesion.payment_intent : (sesion.payment_intent?.id ?? null)

  const { data, error } = await db().rpc('perla_confirmar_pago', { p_session_id: sesion.id, p_payment_intent: pi })
  if (error) throw new Error(`perla_confirmar_pago: ${error.message}`)
  const r = data as Reserva | null
  if (!r?.id) return null

  await notificar(r)
  return r
}

/** Manda cada correo una sola vez (reclama la marca con un UPDATE condicional). */
async function notificar(r: Reserva) {
  const conflicto = r.estado === 'conflicto'

  if (!conflicto) {
    const { data } = await db()
      .from('perla_reservas')
      .update({ correo_huesped_at: new Date().toISOString() })
      .eq('id', r.id)
      .is('correo_huesped_at', null)
      .select('id')
    if (data?.length && !(await correoHuesped(r))) {
      // No salió: se suelta la marca para reintentar (o reenviar desde HOG APP).
      await db().from('perla_reservas').update({ correo_huesped_at: null }).eq('id', r.id)
    }
  }

  const { data: d2 } = await db()
    .from('perla_reservas')
    .update({ aviso_hotel_at: new Date().toISOString() })
    .eq('id', r.id)
    .is('aviso_hotel_at', null)
    .select('id')
  if (d2?.length) {
    const nota = conflicto ? 'Pago recibido pero las fechas ya estaban tomadas: reembolsar o reubicar.' : undefined
    if (!(await avisoHotel(r, nota))) {
      await db().from('perla_reservas').update({ aviso_hotel_at: null }).eq('id', r.id)
    }
  }
}

/** Libera el apartado de una sesión que no se pagó. */
export async function liberarSesion(sessionId: string): Promise<void> {
  await db()
    .from('perla_reservas')
    .update({ estado: 'expirada', apartada_hasta: null })
    .eq('stripe_session_id', sessionId)
    .eq('estado', 'apartada')
}

/** Expira en Stripe una sesión abierta (regreso por "cancelar") y libera las fechas. */
export async function cancelarSesion(sessionId: string): Promise<void> {
  try {
    const s = await stripe().checkout.sessions.retrieve(sessionId)
    if (s.status === 'open') await stripe().checkout.sessions.expire(sessionId)
    if (s.status === 'complete') return // ya pagó: no se libera nada
  } catch (e) {
    console.error('[cancelar] no se pudo expirar la sesión', e)
    return
  }
  await liberarSesion(sessionId)
}
