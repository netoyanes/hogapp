// perla-reservas — reservas del hotel Perla Escondida con Stripe Checkout.
//
// Una función, varias entradas (POST con { action }):
//   · disponibilidad  noches ocupadas por habitación (sin datos personales)
//   · reservar        valida, aparta las fechas en la base (perla_apartar) y
//                     crea la sesión de Checkout. El total = noches × tarifa de
//                     sitio.ts, calculado AQUÍ; el navegador no manda montos.
//   · sesion          la página de éxito lee la reserva. Si el webhook aún no
//                     llega y Stripe ya marca el pago, confirma aquí mismo
//                     (misma lógica idempotente que el webhook).
//   · cancelar        regreso por cancel_url: expira la sesión y libera fechas
//   · estado          diagnóstico: modo de Stripe (test/live) y qué falta
//   · webhook Stripe  se reconoce por el header `stripe-signature`; firma
//                     verificada con PERLA_STRIPE_WEBHOOK_SECRET.
//                     checkout.session.completed → pagada + correos
//                     checkout.session.expired   → libera el apartado
//
// Secrets (Dashboard → Edge Functions → Secrets):
//   PERLA_STRIPE_SECRET_KEY      opcional; si no, usa STRIPE_SECRET_KEY
//   PERLA_STRIPE_WEBHOOK_SECRET  whsec_… del endpoint de este webhook
//   PERLA_SITE_URL               base del landing, p. ej. https://hogapp-smoky.vercel.app
//                                (si no, PUBLIC_SITE_URL)
//   RESEND_API_KEY               correos (sin ella el pago funciona)
//   PERLA_FROM_EMAIL             remitente verificado (si no, FROM_EMAIL)
//   PERLA_HOTEL_EMAIL            a quién avisar de cada reserva
//   PERLA_STRIPE_MODO_LIVE       '1' para cobrar con una clave live. Sin él,
//                                una clave live NO cobra (arranque en prueba).
//
// Verify JWT: DESACTIVADO — Stripe no manda Authorization y el landing es
// público. Cada entrada se protege sola (firma, ids de sesión no adivinables,
// y las públicas solo exponen lo mínimo).
//
// Despliegue:  npx supabase functions deploy perla-reservas --no-verify-jwt
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17.7.0'
import { habitacionPorId, sitio, texto, formatoMXN } from './sitio.ts'
import { fechaCorta, fechaLarga, hoyEn, MENSAJES_ERROR, noches, sumarDias, sumarMeses, validarRango } from './fechas.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const falla = (mensaje: string, error: string, status = 400) => json({ error, mensaje }, status)

const env = (k: string) => Deno.env.get(k) ?? ''
const stripeKey = () => env('PERLA_STRIPE_SECRET_KEY') || env('STRIPE_SECRET_KEY')
const esLive = () => /^(sk|rk)_live/.test(stripeKey())
// Arranca en modo de prueba: con una clave live NO se cobra hasta que se
// active a propósito el secret PERLA_STRIPE_MODO_LIVE=1.
const cobroBloqueado = () => esLive() && env('PERLA_STRIPE_MODO_LIVE') !== '1'

let _stripe: Stripe | null = null
function stripe(): Stripe {
  const key = stripeKey()
  if (!key) throw new Error('Falta STRIPE_SECRET_KEY')
  return (_stripe ??= new Stripe(key, { httpClient: Stripe.createFetchHttpClient() }))
}
const cryptoProvider = Stripe.createSubtleCryptoProvider()

type Reserva = {
  id: string; codigo: string; habitacion: string; entrada: string; salida: string; noches: number; huespedes: number
  nombre: string | null; correo: string | null; telefono: string | null; tarifa_centavos: number; total_centavos: number
  estado: string; stripe_session_id: string | null; correo_huesped_at: string | null; aviso_hotel_at: string | null
}

// Orígenes válidos para success/cancel: el sitio configurado, previews de
// Vercel del mismo proyecto y local. Si no, el sitio configurado.
function baseSitio(req: Request): string {
  const conf = (env('PERLA_SITE_URL') || env('PUBLIC_SITE_URL') || 'https://hogapp-smoky.vercel.app').replace(/\/+$/, '')
  const origen = req.headers.get('origin') ?? ''
  if (origen === conf || /^https:\/\/hogapp-[a-z0-9-]+\.vercel\.app$/.test(origen) || /^http:\/\/localhost:\d+$/.test(origen)) return origen
  return conf
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'método no permitido' }, 405)

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

  try {
    const firma = req.headers.get('stripe-signature')
    if (firma) return await webhook(db, await req.text(), firma)

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    switch (body.action) {
      case 'disponibilidad': return await disponibilidad(db)
      case 'reservar': return await reservar(db, body, req)
      case 'sesion': return await sesion(db, String(body.session_id ?? ''))
      case 'cancelar': return await cancelar(db, String(body.session_id ?? ''))
      case 'estado': return json({
        stripe: esLive() ? 'live' : stripeKey() ? 'test' : null,
        cobro_bloqueado: cobroBloqueado(),
        webhook: !!env('PERLA_STRIPE_WEBHOOK_SECRET'),
        correo: !!env('RESEND_API_KEY'),
        aviso_hotel: !!env('PERLA_HOTEL_EMAIL'),
      })
      default: return falla('Acción desconocida', 'accion_invalida')
    }
  } catch (e) {
    console.error('[perla-reservas]', e)
    return falla('Algo salió mal. Intenta de nuevo.', 'error_interno', 500)
  }
})

/* ── Disponibilidad ─────────────────────────────────────────────────────── */
async function disponibilidad(db: SupabaseClient) {
  const hoy = hoyEn(sitio.zonaHoraria)
  const hasta = sumarDias(sumarMeses(hoy, sitio.estancia.mesesAdelante), sitio.estancia.nochesMaximas + 1)
  const ocupadas: Record<string, string[]> = Object.fromEntries(sitio.habitaciones.map((h) => [h.id, []]))
  const { data, error } = await db.rpc('perla_noches_ocupadas', { p_desde: hoy, p_hasta: hasta })
  if (error) throw error
  for (const f of (data ?? []) as { habitacion: string; noche: string }[]) ocupadas[f.habitacion]?.push(f.noche)
  return json({ hoy, ocupadas })
}

/* ── Reservar: apartar + crear sesión de Checkout ───────────────────────── */
const limpio = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

async function reservar(db: SupabaseClient, body: Record<string, unknown>, req: Request) {
  if (cobroBloqueado()) return falla('Las reservas en línea abren muy pronto. Escríbenos por WhatsApp para reservar.', 'pagos_no_activos', 503)
  const hab = habitacionPorId(String(body.habitacion ?? ''))
  if (!hab) return falla('Elige una habitación.', 'habitacion_invalida')

  const motivo = validarRango(body.entrada, body.salida, {
    hoy: hoyEn(sitio.zonaHoraria),
    nochesMinimas: sitio.estancia.nochesMinimas,
    nochesMaximas: sitio.estancia.nochesMaximas,
    mesesAdelante: sitio.estancia.mesesAdelante,
  })
  if (motivo) return falla(MENSAJES_ERROR[motivo], motivo)
  const e = body.entrada as string
  const s = body.salida as string

  const huespedes = Number(body.huespedes)
  if (!Number.isInteger(huespedes) || huespedes < 1 || huespedes > hab.maxHuespedes)
    return falla(`Esta habitación es para máximo ${hab.maxHuespedes} personas.`, 'huespedes_invalidos')

  const nombre = limpio(body.nombre, 120)
  const correo = limpio(body.correo, 200).toLowerCase()
  const telefono = limpio(body.telefono, 30)
  if (nombre.length < 2) return falla('Escribe tu nombre.', 'nombre_invalido')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return falla('Revisa tu correo.', 'correo_invalido')
  if (telefono.replace(/\D/g, '').length < 10) return falla('Escribe un teléfono de 10 dígitos o más.', 'telefono_invalido')

  const n = noches(e, s)
  const tarifa = Math.round(hab.tarifaMXN * 100)
  const minutosSesion = Math.max(30, sitio.estancia.minutosApartado)

  // 1) Apartar. La restricción EXCLUDE de la tabla evita la doble reserva.
  const { data, error } = await db.rpc('perla_apartar', {
    p_habitacion: hab.id, p_entrada: e, p_salida: s, p_huespedes: huespedes,
    p_nombre: nombre, p_correo: correo, p_telefono: telefono,
    p_tarifa_centavos: tarifa, p_minutos: minutosSesion + 5,
  })
  if (error) {
    if (error.message.includes('fechas_ocupadas')) return falla(MENSAJES_ERROR.fechas_ocupadas, 'fechas_ocupadas', 409)
    throw error
  }
  const r = data as Reserva

  // 2) Sesión de Checkout con el total calculado aquí.
  const base = baseSitio(req)
  const nombreHab = texto(hab.nombre)
  try {
    const sesion = await stripe().checkout.sessions.create({
      mode: 'payment',
      locale: 'es-419',
      currency: 'mxn',
      // Solo tarjeta: OXXO y SPEI tardan días y el apartado dura minutos.
      payment_method_types: ['card'],
      customer_email: correo,
      client_reference_id: r.id,
      expires_at: Math.floor(Date.now() / 1000) + minutosSesion * 60,
      line_items: [{
        quantity: n,
        price_data: {
          currency: 'mxn',
          unit_amount: tarifa,
          product_data: {
            name: `${nombreHab} · ${sitio.nombre}`,
            description: `${fechaCorta(e)} → ${fechaCorta(s)} · ${n} ${n === 1 ? 'noche' : 'noches'} · ${huespedes} ${huespedes === 1 ? 'huésped' : 'huéspedes'}`,
          },
        },
      }],
      metadata: {
        app: 'perla', reserva_id: r.id, codigo: r.codigo, habitacion: hab.id,
        entrada: e, salida: s, huespedes: String(huespedes), nombre, telefono,
      },
      payment_intent_data: {
        description: `${sitio.nombre} · ${r.codigo} · ${nombreHab} · ${e} → ${s}`,
        metadata: { app: 'perla', reserva_id: r.id, codigo: r.codigo, habitacion: hab.id, entrada: e, salida: s },
      },
      success_url: `${base}/perla/reserva/exito?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/perla/reserva/cancelada?session_id={CHECKOUT_SESSION_ID}`,
    }, { idempotencyKey: `perla-${r.id}` })

    await db.from('perla_reservas').update({ stripe_session_id: sesion.id }).eq('id', r.id)
    return json({ url: sesion.url })
  } catch (err) {
    console.error('[reservar] stripe', err)
    await db.from('perla_reservas').update({ estado: 'expirada', apartada_hasta: null }).eq('id', r.id)
    return falla('No pudimos abrir el pago. Intenta de nuevo en un momento.', 'error_stripe', 502)
  }
}

/* ── Confirmación (webhook y página de éxito; idempotente) ──────────────── */
async function confirmar(db: SupabaseClient, s: Stripe.Checkout.Session): Promise<Reserva | null> {
  if (s.payment_status !== 'paid') return null
  const pi = typeof s.payment_intent === 'string' ? s.payment_intent : (s.payment_intent?.id ?? null)
  const { data, error } = await db.rpc('perla_confirmar_pago', { p_session_id: s.id, p_payment_intent: pi })
  if (error) throw error
  const r = data as Reserva | null
  if (!r?.id) return null
  await notificar(db, r)
  return r
}

async function notificar(db: SupabaseClient, r: Reserva) {
  const conflicto = r.estado === 'conflicto'
  // Cada correo sale una sola vez: se reclama la marca con un UPDATE condicional.
  if (!conflicto) {
    const { data } = await db.from('perla_reservas').update({ correo_huesped_at: new Date().toISOString() })
      .eq('id', r.id).is('correo_huesped_at', null).select('id')
    if (data?.length && !(await correoHuesped(r)))
      await db.from('perla_reservas').update({ correo_huesped_at: null }).eq('id', r.id)
  }
  const { data: d2 } = await db.from('perla_reservas').update({ aviso_hotel_at: new Date().toISOString() })
    .eq('id', r.id).is('aviso_hotel_at', null).select('id')
  if (d2?.length && !(await avisoHotel(r, conflicto ? 'Pago recibido pero las fechas ya estaban tomadas: reembolsar o reubicar.' : undefined)))
    await db.from('perla_reservas').update({ aviso_hotel_at: null }).eq('id', r.id)
}

async function sesion(db: SupabaseClient, id: string) {
  if (!id.startsWith('cs_')) return falla('Sesión inválida', 'sesion_invalida')
  const s = await stripe().checkout.sessions.retrieve(id)
  if (s.metadata?.app !== 'perla') return falla('Sesión inválida', 'sesion_invalida')
  const pagado = s.payment_status === 'paid'
  const r = pagado ? await confirmar(db, s) : null
  if (!r) return json({ pagado })
  const hab = habitacionPorId(r.habitacion)
  return json({
    pagado,
    reserva: {
      codigo: r.codigo, estado: r.estado, nombre: (r.nombre ?? '').split(' ')[0], correo: r.correo,
      habitacion: hab ? texto(hab.nombre) : r.habitacion, entrada: r.entrada, salida: r.salida,
      noches: r.noches, huespedes: r.huespedes, total_centavos: r.total_centavos,
    },
  })
}

async function liberar(db: SupabaseClient, id: string) {
  await db.from('perla_reservas').update({ estado: 'expirada', apartada_hasta: null })
    .eq('stripe_session_id', id).eq('estado', 'apartada')
}

async function cancelar(db: SupabaseClient, id: string) {
  if (!id.startsWith('cs_')) return json({ ok: false })
  const s = await stripe().checkout.sessions.retrieve(id)
  if (s.metadata?.app !== 'perla' || s.status === 'complete') return json({ ok: false })
  if (s.status === 'open') await stripe().checkout.sessions.expire(id)
  await liberar(db, id)
  return json({ ok: true })
}

/* ── Webhook ─────────────────────────────────────────────────────────────── */
async function webhook(db: SupabaseClient, cuerpo: string, firma: string) {
  const secreto = env('PERLA_STRIPE_WEBHOOK_SECRET')
  if (!secreto) return new Response('Falta PERLA_STRIPE_WEBHOOK_SECRET', { status: 500 })
  let evento: Stripe.Event
  try {
    evento = await stripe().webhooks.constructEventAsync(cuerpo, firma, secreto, undefined, cryptoProvider)
  } catch (e) {
    console.error('[webhook] firma inválida', e)
    return new Response('Firma inválida', { status: 400 })
  }
  const s = evento.data.object as Stripe.Checkout.Session
  // El mismo Stripe puede tener otros productos (Ronqueo, Wellness): solo los nuestros.
  if (s?.metadata?.app !== 'perla') return json({ recibido: true, ignorado: true })
  switch (evento.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await confirmar(db, s)
      break
    case 'checkout.session.expired':
      await liberar(db, s.id)
      break
  }
  return json({ recibido: true })
}

/* ── Correos (Resend) ───────────────────────────────────────────────────── */
async function enviar(para: string, asunto: string, html: string, responderA?: string): Promise<boolean> {
  const key = env('RESEND_API_KEY')
  if (!key || !para) return false
  const de = env('PERLA_FROM_EMAIL') || env('FROM_EMAIL') || 'Perla Escondida <onboarding@resend.dev>'
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: de, to: [para], subject: asunto, html, ...(responderA ? { reply_to: responderA } : {}) }),
  })
  if (!r.ok) console.error('[correo] Resend', r.status, await r.text().catch(() => ''))
  return r.ok
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function plantilla(titulo: string, intro: string, r: Reserva, pie: string): string {
  const hab = habitacionPorId(r.habitacion)
  const filas: [string, string][] = [
    ['Código', r.codigo],
    ['Habitación', hab ? `${texto(hab.nombre)} · ${hab.detalles.join(' · ')}` : r.habitacion],
    ['Entrada', `${fechaLarga(r.entrada)} · desde las ${texto(sitio.estancia.checkIn)}`],
    ['Salida', `${fechaLarga(r.salida)} · antes de las ${texto(sitio.estancia.checkOut)}`],
    ['Noches', String(r.noches)],
    ['Huéspedes', String(r.huespedes)],
    ['Total pagado', `${formatoMXN(r.total_centavos / 100)} MXN`],
  ]
  const td = "padding:8px 0;border-top:1px solid #060707;"
  const tabla = filas.map(([k, v]) =>
    `<tr><td style="${td}font:500 11px/1.4 monospace;letter-spacing:1.5px;text-transform:uppercase;width:130px;vertical-align:top">${esc(k)}</td><td style="${td}font:400 14px/1.5 monospace">${esc(v)}</td></tr>`).join('')
  const d = sitio.direccion
  return `<!doctype html><html lang="es-MX"><body style="margin:0;background:#F0EAD8;color:#060707">
<div style="max-width:560px;margin:0 auto;padding:32px 20px;font-family:ui-monospace,Menlo,monospace">
<p style="font:500 11px/1.4 monospace;letter-spacing:1.7px;text-transform:uppercase;margin:0 0 16px">${esc(sitio.nombre)} · ${esc(d.calle)}</p>
<h1 style="font:400 40px/1 Helvetica,Arial,sans-serif;margin:0 0 16px">${esc(titulo)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 24px">${intro}</p>
<table style="width:100%;border-collapse:collapse">${tabla}</table>
<p style="font-size:13px;line-height:1.6;margin:24px 0 0">${pie}</p>
<p style="font-size:12px;line-height:1.5;margin:32px 0 0">${esc(d.calle)}, ${esc(d.colonia)}, ${esc(d.ciudad)}, ${esc(d.estado)}<br>WhatsApp ${esc(texto(sitio.contacto.whatsappVisible))} · ${esc(texto(sitio.contacto.correo))}</p>
</div></body></html>`
}

function correoHuesped(r: Reserva) {
  if (!r.correo) return Promise.resolve(false)
  const nombre = (r.nombre ?? '').split(' ')[0] || 'Hola'
  return enviar(r.correo, `Reserva confirmada · ${r.codigo} · ${sitio.nombre}`, plantilla(
    'Tu reserva está confirmada',
    `${esc(nombre)}, gracias por reservar directo con nosotros. Tu código es <strong>${esc(r.codigo)}</strong>.`,
    r,
    `${esc(texto(sitio.estancia.cancelacion))}<br>${esc(texto(sitio.estancia.impuestos))}<br>¿Dudas o llegas tarde? Escríbenos por WhatsApp.`,
  ), texto(sitio.contacto.correo))
}

function avisoHotel(r: Reserva, nota?: string) {
  const para = env('PERLA_HOTEL_EMAIL')
  if (!para) return Promise.resolve(false)
  return enviar(para, `${nota ? '⚠️ ' : ''}Reserva ${r.codigo} · ${r.entrada} → ${r.salida}`, plantilla(
    nota ? 'Revisar reserva' : 'Nueva reserva pagada',
    `${esc(r.nombre ?? '')} · ${esc(r.correo ?? '')} · ${esc(r.telefono ?? '')}${nota ? `<br><strong>${esc(nota)}</strong>` : ''}`,
    r,
    'También aparece en HOG APP → Perla Escondida.',
  ), r.correo ?? undefined)
}
