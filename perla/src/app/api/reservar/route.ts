import { NextResponse } from 'next/server'
import { habitacionPorId, sitio, texto } from '@/config/sitio'
import { fechaCorta, hoyEn, MENSAJES_ERROR, noches, validarRango } from '@/lib/fechas'
import { entorno } from '@/lib/servidor/entorno'
import { stripe } from '@/lib/servidor/stripe'
import { db, type Reserva } from '@/lib/servidor/supabase'

export const dynamic = 'force-dynamic'

const error = (mensaje: string, codigo: string, status = 400) =>
  NextResponse.json({ error: codigo, mensaje }, { status })

const limpio = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/**
 * Aparta las fechas y crea la sesión de Stripe Checkout.
 * El monto sale de la tarifa del archivo de configuración × noches,
 * calculado aquí. El navegador solo manda habitación, fechas, huéspedes y contacto.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return error('Solicitud inválida.', 'solicitud_invalida')

  const hab = habitacionPorId(String(body.habitacion ?? ''))
  if (!hab) return error('Elige una habitación.', 'habitacion_invalida')

  const entrada = body.entrada
  const salida = body.salida
  const motivo = validarRango(entrada, salida, {
    hoy: hoyEn(sitio.zonaHoraria),
    nochesMinimas: sitio.estancia.nochesMinimas,
    nochesMaximas: sitio.estancia.nochesMaximas,
    mesesAdelante: sitio.estancia.mesesAdelante,
  })
  if (motivo) return error(MENSAJES_ERROR[motivo], motivo)
  const e = entrada as string
  const s = salida as string

  const huespedes = Number(body.huespedes)
  if (!Number.isInteger(huespedes) || huespedes < 1 || huespedes > hab.maxHuespedes)
    return error(`Esta habitación es para máximo ${hab.maxHuespedes} personas.`, 'huespedes_invalidos')

  const nombre = limpio(body.nombre, 120)
  const correo = limpio(body.correo, 200).toLowerCase()
  const telefono = limpio(body.telefono, 30)
  if (nombre.length < 2) return error('Escribe tu nombre.', 'nombre_invalido')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return error('Revisa tu correo.', 'correo_invalido')
  if (telefono.replace(/\D/g, '').length < 10) return error('Escribe un teléfono de 10 dígitos o más.', 'telefono_invalido')

  const n = noches(e, s)
  const tarifaCentavos = Math.round(hab.tarifaMXN * 100)
  // La sesión de Stripe dura al menos 30 min; el apartado dura 5 min más para
  // que nunca venza antes que la sesión.
  const minutosSesion = Math.max(30, sitio.estancia.minutosApartado)

  // 1) Apartar en la base. La restricción EXCLUDE evita la doble reserva.
  const { data, error: errApartar } = await db().rpc('perla_apartar', {
    p_habitacion: hab.id,
    p_entrada: e,
    p_salida: s,
    p_huespedes: huespedes,
    p_nombre: nombre,
    p_correo: correo,
    p_telefono: telefono,
    p_tarifa_centavos: tarifaCentavos,
    p_minutos: minutosSesion + 5,
  })
  if (errApartar) {
    if (errApartar.message.includes('fechas_ocupadas')) return error(MENSAJES_ERROR.fechas_ocupadas, 'fechas_ocupadas', 409)
    console.error('[reservar] apartar', errApartar)
    return error('No pudimos apartar tus fechas. Intenta de nuevo.', 'error_base', 500)
  }
  const reserva = data as Reserva

  // 2) Crear la sesión de Checkout con el total calculado aquí.
  const sitioUrl = entorno.sitioUrl()
  const nombreHab = texto(hab.nombre)
  try {
    const sesion = await stripe().checkout.sessions.create(
      {
        mode: 'payment',
        locale: 'es-419',
        currency: 'mxn',
        // Solo tarjeta: los pagos diferidos (OXXO, SPEI) tardan días y el
        // apartado de fechas dura minutos.
        allowed_payment_method_types: ['card'],
        customer_email: correo,
        client_reference_id: reserva.id,
        expires_at: Math.floor(Date.now() / 1000) + minutosSesion * 60,
        line_items: [
          {
            quantity: n,
            price_data: {
              currency: 'mxn',
              unit_amount: tarifaCentavos,
              product_data: {
                name: `${nombreHab} · ${sitio.nombre}`,
                description: `${fechaCorta(e)} → ${fechaCorta(s)} · ${n} ${n === 1 ? 'noche' : 'noches'} · ${huespedes} ${huespedes === 1 ? 'huésped' : 'huéspedes'}`,
              },
            },
          },
        ],
        metadata: {
          reserva_id: reserva.id,
          codigo: reserva.codigo,
          habitacion: hab.id,
          entrada: e,
          salida: s,
          huespedes: String(huespedes),
          nombre,
          telefono,
        },
        payment_intent_data: {
          description: `${sitio.nombre} · ${reserva.codigo} · ${nombreHab} · ${e} → ${s}`,
          metadata: { reserva_id: reserva.id, codigo: reserva.codigo, habitacion: hab.id, entrada: e, salida: s },
        },
        success_url: `${sitioUrl}/reserva/exito?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${sitioUrl}/reserva/cancelada?session_id={CHECKOUT_SESSION_ID}`,
      },
      { idempotencyKey: `perla-${reserva.id}` },
    )

    await db().from('perla_reservas').update({ stripe_session_id: sesion.id }).eq('id', reserva.id)
    return NextResponse.json({ url: sesion.url })
  } catch (err) {
    console.error('[reservar] stripe', err)
    await db().from('perla_reservas').update({ estado: 'expirada', apartada_hasta: null }).eq('id', reserva.id)
    return error('No pudimos abrir el pago. Intenta de nuevo en un momento.', 'error_stripe', 502)
  }
}
