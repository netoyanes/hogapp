// perla-reservas — reservas del hotel Perla Escondida con BanxPay (tarjeta, MXN).
//
// Una función, varias entradas (POST con { action }):
//   · disponibilidad  noches ocupadas por habitación (sin datos personales)
//   · reservar        valida, aparta las fechas en la base (perla_apartar) y
//                     crea el cobro en BanxPay. El total = noches × tarifa de
//                     sitio.ts, calculado AQUÍ; el navegador no manda montos.
//   · sesion          la página de éxito lee la reserva. Consulta el cobro en
//                     BanxPay (status "paid") y, si el aviso aún no llega,
//                     confirma aquí mismo (misma lógica idempotente).
//   · cancelar        regreso por cancel_url: libera las fechas si no se pagó
//   · estado          diagnóstico: modo de BanxPay (test/live) y qué falta
//   · aviso BanxPay   se reconoce por la cabecera `BanxPay-Signature`; firma
//                     HMAC-SHA256 verificada con el secreto whsec_bx_….
//                     checkout.pagado → pagada + correos
//
// BanxPay no deja vencer ni cancelar un cobro antes de sus 24 h, y nuestro
// apartado dura minutos. Si alguien paga un cobro viejo cuando las fechas ya
// se tomaron, perla_confirmar_pago deja la reserva en 'conflicto' y el hotel
// recibe el aviso para reembolsar o reubicar.
//
// Secrets (Dashboard → Edge Functions → Secrets):
//   PERLA_BANXPAY_SECRET_KEY      sk_test_bx_… / sk_live_bx_… (o BANXPAY_SECRET_KEY)
//   PERLA_BANXPAY_WEBHOOK_SECRET  whsec_bx_… de Desarrolladores → Avisos
//                                 (o BANXPAY_WEBHOOK_SECRET)
//   PERLA_PAGOS_MODO_LIVE         '1' para cobrar con una llave live. Sin él,
//                                 una llave live NO cobra (arranque en prueba).
//   PERLA_SITE_URL                base del landing (si no, PUBLIC_SITE_URL)
//   RESEND_API_KEY                correos (sin ella el pago funciona)
//   PERLA_FROM_EMAIL              remitente verificado (si no, FROM_EMAIL)
//   PERLA_HOTEL_EMAIL             a quién avisar de cada reserva
//
// Las columnas stripe_session_id / stripe_payment_intent de perla_reservas
// guardan ahora el id del cobro (bxcs_…) y el del pago (pay_…) de BanxPay.
//
// Verify JWT: DESACTIVADO — BanxPay no manda Authorization de Supabase y el
// landing es público. Cada entrada se protege sola.
//
// Despliegue:  npx supabase functions deploy perla-reservas --no-verify-jwt
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { alertarWhatsApp } from '../_shared/alertas-wa.ts'
import { habitacionPorId, hayWhatsApp, sitio, texto, formatoMXN } from './sitio.ts'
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
const llave = () => env('PERLA_BANXPAY_SECRET_KEY') || env('BANXPAY_SECRET_KEY')
const secretoAvisos = () => env('PERLA_BANXPAY_WEBHOOK_SECRET') || env('BANXPAY_WEBHOOK_SECRET')
const esLive = () => llave().startsWith('sk_live')
// Arranca en modo de prueba: con una llave live NO se cobra hasta que se
// active a propósito el secret PERLA_PAGOS_MODO_LIVE=1.
const cobroBloqueado = () => !llave() || (esLive() && env('PERLA_PAGOS_MODO_LIVE') !== '1')

/* ── Cliente mínimo de BanxPay ───────────────────────────────────────────── */
const BANX = 'https://banx-app-backend.vercel.app/v1'

type Checkout = {
  id: string; livemode: boolean; amount: number; status: 'open' | 'paid' | 'expired'; url: string
  reference: string | null; metadata?: Record<string, string>; payment?: string | null
}

class ErrorBanx extends Error {
  constructor(public status: number, public code: string, mensaje: string) { super(mensaje) }
}

// Reintenta solo 429 y 5xx, con espera creciente y la misma Idempotency-Key.
async function banx<T>(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown, idem?: string): Promise<T> {
  for (let intento = 0; ; intento++) {
    const r = await fetch(BANX + ruta, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${llave()}`,
        ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
        ...(idem ? { 'Idempotency-Key': idem } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    })
    const datos = await r.json().catch(() => ({}))
    if (r.ok) return datos as T
    if ((r.status === 429 || r.status >= 500) && intento < 2) {
      await new Promise((ok) => setTimeout(ok, 1000 * 2 ** intento))
      continue
    }
    throw new ErrorBanx(r.status, datos?.error?.code ?? 'ERROR', datos?.error?.message ?? `BanxPay ${r.status}`)
  }
}

const esCobro = (id: string) => /^bxcs_[A-Za-z0-9_]+$/.test(id)
const leerCobro = (id: string) => banx<Checkout>('GET', `/checkouts/${id}`)

type Reserva = {
  id: string; codigo: string; habitacion: string; entrada: string; salida: string; noches: number; huespedes: number
  nombre: string | null; correo: string | null; telefono: string | null; tarifa_centavos: number; total_centavos: number
  estado: string; stripe_session_id: string | null; correo_huesped_at: string | null; aviso_hotel_at: string | null
}

// Orígenes válidos para success_url/cancel_url: el sitio configurado, previews de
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
    const firma = req.headers.get('banxpay-signature')
    if (firma) return await aviso(db, await req.text(), firma)

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    switch (body.action) {
      case 'disponibilidad': return await disponibilidad(db)
      case 'reservar': return await reservar(db, body, req)
      case 'sesion': return await sesion(db, String(body.checkout_id ?? ''))
      case 'cancelar': return await cancelar(db, String(body.reserva ?? ''))
      case 'estado': return json({
        banxpay: esLive() ? 'live' : llave() ? 'test' : null,
        cobro_bloqueado: cobroBloqueado(),
        avisos: !!secretoAvisos(),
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

/* ── Reservar: apartar + crear el cobro en BanxPay ───────────────────────── */
const limpio = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

async function reservar(db: SupabaseClient, body: Record<string, unknown>, req: Request) {
  if (cobroBloqueado()) return falla(`Las reservas en línea abren muy pronto.${hayWhatsApp() ? ' Escríbenos por WhatsApp para reservar.' : ''}`, 'pagos_no_activos', 503)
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

  // 2) Cobro en BanxPay con el total calculado aquí.
  const base = baseSitio(req)
  const nombreHab = texto(hab.nombre)
  try {
    const cobro = await banx<Checkout>('POST', '/checkouts', {
      amount: tarifa * n,
      currency: 'mxn',
      description: `${nombreHab} · ${fechaCorta(e)} → ${fechaCorta(s)} · ${n} ${n === 1 ? 'noche' : 'noches'}`.slice(0, 120),
      reference: r.codigo,
      customer_email: correo,
      // BanxPay agrega ?checkout_id=bxcs_… a success_url.
      success_url: `${base}/perla/reserva/exito`,
      cancel_url: `${base}/perla/reserva/cancelada?reserva=${r.id}`,
      metadata: {
        app: 'perla', reserva_id: r.id, codigo: r.codigo, habitacion: hab.id,
        entrada: e, salida: s, huespedes: String(huespedes), nombre, telefono,
      },
    }, `perla-${r.id}`)

    await db.from('perla_reservas').update({ stripe_session_id: cobro.id }).eq('id', r.id)
    return json({ url: cobro.url })
  } catch (err) {
    console.error('[reservar] banxpay', err)
    await db.from('perla_reservas').update({ estado: 'expirada', apartada_hasta: null }).eq('id', r.id)
    return falla('No pudimos abrir el pago. Intenta de nuevo en un momento.', 'error_pago', 502)
  }
}

/* ── Confirmación (aviso y página de éxito; idempotente) ────────────────── */
// Siempre con el cobro recién consultado en BanxPay: es la fuente de verdad.
async function confirmar(db: SupabaseClient, c: Checkout): Promise<Reserva | null> {
  if (c.status !== 'paid' || c.metadata?.app !== 'perla') return null
  const { data, error } = await db.rpc('perla_confirmar_pago', { p_session_id: c.id, p_payment_intent: c.payment ?? null })
  if (error) throw error
  const r = data as Reserva | null
  if (!r?.id) return null
  if (c.amount !== r.total_centavos) console.error('[confirmar] monto distinto', c.id, c.amount, r.total_centavos)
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
  const hab = habitacionPorId(r.habitacion)
  await alertarWhatsApp(db, {
    negocio: 'perla', evento: conflicto ? 'perla.conflicto' : 'perla.reserva', referencia: r.codigo,
    que: conflicto ? 'Pago con fechas ya ocupadas' : 'Reserva pagada', folio: r.codigo,
    cliente: [r.nombre, r.telefono, r.correo].filter(Boolean).join(' · ') || 'Sin datos',
    fecha: `${fechaCorta(r.entrada)} al ${fechaCorta(r.salida)} (${r.noches} ${r.noches === 1 ? 'noche' : 'noches'})`,
    total: formatoMXN(r.total_centavos / 100),
    detalle: `${hab ? texto(hab.nombre) : r.habitacion} · ${r.huespedes} ${r.huespedes === 1 ? 'huésped' : 'huéspedes'}. ${conflicto ? 'Reembolsar o reubicar.' : 'Pagado con tarjeta (BanxPay).'}`,
  })
  const { data: d2 } = await db.from('perla_reservas').update({ aviso_hotel_at: new Date().toISOString() })
    .eq('id', r.id).is('aviso_hotel_at', null).select('id')
  if (d2?.length && !(await avisoHotel(r, conflicto ? 'Pago recibido pero las fechas ya estaban tomadas: reembolsar o reubicar.' : undefined)))
    await db.from('perla_reservas').update({ aviso_hotel_at: null }).eq('id', r.id)
}

async function sesion(db: SupabaseClient, id: string) {
  if (!esCobro(id)) return falla('Sesión inválida', 'sesion_invalida')
  let c: Checkout
  try { c = await leerCobro(id) } catch (e) {
    if (e instanceof ErrorBanx && e.status === 404) return falla('Sesión inválida', 'sesion_invalida')
    throw e
  }
  if (c.metadata?.app !== 'perla') return falla('Sesión inválida', 'sesion_invalida')
  const pagado = c.status === 'paid'
  const r = pagado ? await confirmar(db, c) : null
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

// Regreso por «Cancelar y volver». El id de la reserva (uuid) no se adivina.
async function cancelar(db: SupabaseClient, reservaId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(reservaId)) return json({ ok: false })
  const { data } = await db.from('perla_reservas').select('id, estado, stripe_session_id').eq('id', reservaId).maybeSingle()
  if (!data || data.estado !== 'apartada') return json({ ok: false })
  // Si justo pagó, no se libera: se confirma.
  if (data.stripe_session_id) {
    const c = await leerCobro(data.stripe_session_id).catch(() => null)
    if (c?.status === 'paid') { await confirmar(db, c); return json({ ok: false, pagado: true }) }
  }
  await db.from('perla_reservas').update({ estado: 'expirada', apartada_hasta: null }).eq('id', reservaId).eq('estado', 'apartada')
  return json({ ok: true })
}

/* ── Aviso de BanxPay (webhook) ──────────────────────────────────────────── */
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

// BanxPay-Signature: t=<segundos>,v1=<hex>; v1 = HMAC-SHA256(secreto, `${t}.${cuerpo crudo}`).
async function firmaValida(cuerpo: string, cabecera: string, secreto: string): Promise<boolean> {
  const partes = Object.fromEntries(cabecera.split(',').map((x) => x.trim().split('=')))
  const t = Number(partes.t)
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300 || !partes.v1) return false
  const enc = new TextEncoder()
  const k = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const esperada = hex(await crypto.subtle.sign('HMAC', k, enc.encode(`${t}.${cuerpo}`)))
  const recibida = String(partes.v1).toLowerCase()
  // Comparación en tiempo constante.
  if (esperada.length !== recibida.length) return false
  let dif = 0
  for (let i = 0; i < esperada.length; i++) dif |= esperada.charCodeAt(i) ^ recibida.charCodeAt(i)
  return dif === 0
}

async function aviso(db: SupabaseClient, cuerpo: string, firma: string) {
  const secreto = secretoAvisos()
  if (!secreto) return new Response('Falta PERLA_BANXPAY_WEBHOOK_SECRET', { status: 500 })
  if (!(await firmaValida(cuerpo, firma, secreto))) {
    console.error('[aviso] firma inválida')
    return new Response('Firma inválida', { status: 400 })
  }
  const evento = JSON.parse(cuerpo) as { id: string; type: string; data?: { object?: { id?: string; payment?: string } } }
  // Solo interesa el pago. Un pago rechazado deja el cobro abierto (puede
  // reintentar) y el apartado vence solo. `prueba` solo se contesta 2xx.
  if (evento.type === 'checkout.pagado') {
    const id = evento.data?.object?.id ?? ''
    // Se consulta el cobro: confirma que es de esta cuenta y trae metadata.
    // confirmar() es idempotente, así que un aviso repetido no hace daño.
    if (esCobro(id)) await confirmar(db, { ...(await leerCobro(id)), payment: evento.data?.object?.payment ?? null })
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

// Solo los datos de contacto que ya existen en sitio.ts.
function contactoPie(): string {
  const partes = [hayWhatsApp() ? `WhatsApp ${texto(sitio.contacto.whatsappVisible)}` : '', texto(sitio.contacto.correo)].filter(Boolean)
  return partes.length ? `<br>${esc(partes.join(' · '))}` : ''
}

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
<p style="font-size:12px;line-height:1.5;margin:32px 0 0">${esc(d.calle)}, ${esc(d.colonia)}, ${esc(d.ciudad)}, ${esc(d.estado)}${contactoPie()}</p>
</div></body></html>`
}

function correoHuesped(r: Reserva) {
  if (!r.correo) return Promise.resolve(false)
  const nombre = (r.nombre ?? '').split(' ')[0] || 'Hola'
  return enviar(r.correo, `Reserva confirmada · ${r.codigo} · ${sitio.nombre}`, plantilla(
    'Tu reserva está confirmada',
    `${esc(nombre)}, gracias por reservar directo con nosotros. Tu código es <strong>${esc(r.codigo)}</strong>.`,
    r,
    `${esc(texto(sitio.estancia.cancelacion))}<br>${esc(texto(sitio.estancia.impuestos))}<br>${hayWhatsApp() ? '¿Dudas o llegas tarde? Escríbenos por WhatsApp.' : ''}`,
  ), texto(sitio.contacto.correo) || env('PERLA_HOTEL_EMAIL') || undefined)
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
