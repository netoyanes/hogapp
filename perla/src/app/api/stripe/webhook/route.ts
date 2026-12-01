import type Stripe from 'stripe'
import { entorno } from '@/lib/servidor/entorno'
import { confirmarSesion, liberarSesion } from '@/lib/servidor/reservas'
import { stripe } from '@/lib/servidor/stripe'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Webhook de Stripe. Eventos que escucha:
 *  · checkout.session.completed → reserva pagada, fechas bloqueadas, correos
 *  · checkout.session.expired   → libera el apartado
 * La firma se verifica con STRIPE_WEBHOOK_SECRET sobre el cuerpo crudo.
 */
export async function POST(req: Request) {
  const firma = req.headers.get('stripe-signature')
  if (!firma) return new Response('Falta la firma', { status: 400 })

  const cuerpo = await req.text()
  let evento: Stripe.Event
  try {
    evento = stripe().webhooks.constructEvent(cuerpo, firma, entorno.stripeWebhookSecret())
  } catch (e) {
    console.error('[webhook] firma inválida', e)
    return new Response('Firma inválida', { status: 400 })
  }

  try {
    switch (evento.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        await confirmarSesion(evento.data.object)
        break
      case 'checkout.session.expired':
        await liberarSesion(evento.data.object.id)
        break
    }
  } catch (e) {
    console.error('[webhook]', evento.type, e)
    // 500 para que Stripe reintente.
    return new Response('Error al procesar', { status: 500 })
  }

  return Response.json({ recibido: true })
}
