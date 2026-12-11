// concha-navidad — pedidos del menú navideño de Doña Concha (/navidad).
//
// POST con { action }:
//   · menu         paquetes, guarniciones y ajustes públicos + hora de Mazatlán
//   · pedir        valida y guarda el pedido. Precios y total se calculan AQUÍ
//                  con la tabla navidad_paquetes; el navegador no manda montos.
//                  Si el anticipo va con tarjeta, crea el cobro en BanxPay.
//   · pedido       el cliente ve su pedido por token; de paso confirma cobros.
//   · pagar        crea (o reutiliza) el cobro del anticipo o de la liquidación
//   · sincronizar  revisa en BanxPay los cobros abiertos (lo llama HOG APP)
//   · estado       diagnóstico
//   · aviso de BanxPay (cabecera BanxPay-Signature), si se configura aparte.
//
// Secrets: CONCHA_BANXPAY_SECRET_KEY y CONCHA_BANXPAY_WEBHOOK_SECRET (propios; sin
//   ellos no hay tarjeta y el anticipo va por transferencia o efectivo),
//   CONCHA_PAGOS_MODO_LIVE = '1' para cobrar con llave live,
//   CONCHA_PEDIDOS_EMAIL (a quién avisar), RESEND_API_KEY, CONCHA_FROM_EMAIL / FROM_EMAIL.
// Verify JWT: desactivado (sitio público). Deploy: --no-verify-jwt
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { alertarWhatsApp, enSegundoPlano } from '../_shared/alertas-wa.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const falla = (mensaje: string, error: string, status = 400) => json({ error, mensaje }, status)
const env = (k: string) => Deno.env.get(k) ?? ''
// Doña Concha tiene su propia cuenta de BanxPay: solo usa sus llaves.
const llave = () => env('CONCHA_BANXPAY_SECRET_KEY')
const secretoAvisos = () => env('CONCHA_BANXPAY_WEBHOOK_SECRET')
const live = () => llave().startsWith('sk_live')
const modoLive = () => env('CONCHA_PAGOS_MODO_LIVE') === '1'
const llaveLista = () => !!llave() && (!live() || modoLive())
// La tarjeta se puede apagar a mano en HOG APP (navidad_ajustes.tarjeta_activa = false).
async function hayTarjeta(db: SupabaseClient): Promise<boolean> {
  if (!llaveLista()) return false
  const { data } = await db.from('navidad_ajustes').select('tarjeta_activa').eq('id', 1).maybeSingle()
  return data?.tarjeta_activa !== false
}

const MINIMO_COBRO = 1000 // centavos, mínimo de BanxPay

/* ── Fechas: todo en hora de Mazatlán (UTC−7, sin horario de verano) ─────── */
const DESFASE = 7 * 3_600_000
const ahoraMzt = () => Date.now() - DESFASE // ms "ingenuos" de Mazatlán
const isoMzt = (ms: number) => new Date(ms).toISOString().slice(0, 16)
const esFecha = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'))
const esHora = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
function fechaCorta(f: string) { const d = new Date(f + 'T00:00:00Z'); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}` }
function horaCorta(h: string) { const [H, M] = h.split(':').map(Number); return `${H % 12 || 12}:${String(M).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}` }
const pesos = (c: number) => '$' + (c / 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })

/* ── BanxPay ─────────────────────────────────────────────────────────────── */
const BANX = 'https://banx-app-backend.vercel.app/v1'
type Checkout = { id: string; amount: number; status: 'open' | 'paid' | 'expired'; url: string; metadata?: Record<string, string>; payment?: string | null }
async function banx<T>(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown, idem?: string): Promise<T> {
  for (let i = 0; ; i++) {
    const r = await fetch(BANX + ruta, {
      method: metodo,
      headers: { Authorization: `Bearer ${llave()}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(idem ? { 'Idempotency-Key': idem } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok) return d as T
    if ((r.status === 429 || r.status >= 500) && i < 2) { await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i)); continue }
    throw new Error(`BanxPay ${r.status}: ${d?.error?.message ?? ''}`)
  }
}
const esCobro = (id: string) => /^bxcs_[A-Za-z0-9_]+$/.test(id)
const leerCobro = (id: string) => banx<Checkout>('GET', `/checkouts/${id}`)

type Item = { paquete: string; nombre: string; cantidad: number; precio_centavos: number; guarniciones: string[]; guarniciones_corto: string[] }
type Pedido = {
  id: string; folio: string; token: string; items: Item[]; paquetes_n: number; fecha: string; hora: string; nombre: string; whatsapp: string
  notas: string | null; total_centavos: number; anticipo_centavos: number; pagado_centavos: number; forma_anticipo: string; estado: string
}
type Pago = { id: string; pedido_id: string; concepto: string; centavos: number; estado: string; checkout_id: string | null; created_at: string }

function baseSitio(req: Request): string {
  const conf = (env('CONCHA_SITE_URL') || 'https://donaconcha.hog-group.com').replace(/\/+$/, '')
  const o = req.headers.get('origin') ?? ''
  return o === conf || /^https:\/\/hogapp-[a-z0-9-]+\.vercel\.app$/.test(o) || /^http:\/\/localhost:\d+$/.test(o) ? o : conf
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'método no permitido' }, 405)
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
  try {
    const firma = req.headers.get('banxpay-signature')
    if (firma) return await aviso(db, await req.text(), firma)
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>
    switch (b.action) {
      case 'menu': return await menu(db)
      case 'pedir': return await pedir(db, b, req)
      case 'pedido': return await verPedido(db, String(b.token ?? ''))
      case 'pagar': return await pagar(db, String(b.token ?? ''), String(b.concepto ?? ''), req)
      case 'sincronizar': return json({ confirmados: await sincronizar(db) })
      case 'estado': {
        const { data: aj } = await db.from('navidad_ajustes').select('correo_pedidos, spei_clabe').eq('id', 1).maybeSingle()
        return json({ banxpay: live() ? 'live' : llave() ? 'test' : null, tarjeta: await hayTarjeta(db), llave_lista: llaveLista(), avisos: !!secretoAvisos(), correo: !!env('RESEND_API_KEY'), aviso_negocio: !!(env('CONCHA_PEDIDOS_EMAIL') || aj?.correo_pedidos), transferencia: !!aj?.spei_clabe })
      }
      default: return falla('Acción desconocida', 'accion_invalida')
    }
  } catch (e) {
    console.error('[concha-navidad]', e)
    return falla('Algo salió mal, mijo. Intenta de nuevo.', 'error_interno', 500)
  }
})

/* ── Menú ────────────────────────────────────────────────────────────────── */
async function cargar(db: SupabaseClient) {
  const [p, g, a] = await Promise.all([
    db.from('navidad_paquetes').select('*').eq('activo', true).order('orden'),
    db.from('navidad_guarniciones').select('*').eq('activo', true).order('orden'),
    db.from('navidad_ajustes').select('*').eq('id', 1).single(),
  ])
  if (p.error) throw p.error
  if (g.error) throw g.error
  if (a.error) throw a.error
  return { paquetes: p.data, guarniciones: g.data, ajustes: a.data }
}

// Paquetes ya pedidos por día (para el tope diario).
async function paquetesPorDia(db: SupabaseClient, desde: string): Promise<Record<string, number>> {
  const { data, error } = await db.from('navidad_pedidos').select('fecha, paquetes_n').gte('fecha', desde).neq('estado', 'cancelado')
  if (error) throw error
  const m: Record<string, number> = {}
  for (const r of data ?? []) m[r.fecha] = (m[r.fecha] ?? 0) + r.paquetes_n
  return m
}

async function menu(db: SupabaseClient) {
  const { paquetes, guarniciones, ajustes } = await cargar(db)
  const ahora = isoMzt(ahoraMzt())
  let llenos: string[] = []
  if (ajustes.tope_paquetes_dia) {
    const dia = await paquetesPorDia(db, ahora.slice(0, 10))
    llenos = Object.keys(dia).filter((f) => dia[f] >= ajustes.tope_paquetes_dia)
  }
  const { id: _id, tope_paquetes_dia: _t, correo_pedidos: _c, tarjeta_activa: _ta, ...publicos } = ajustes
  return json({ paquetes, guarniciones, ajustes: publicos, llenos, ahora, tarjeta: await hayTarjeta(db) })
}

/* ── Pedir ───────────────────────────────────────────────────────────────── */
const limpio = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

async function pedir(db: SupabaseClient, b: Record<string, unknown>, req: Request) {
  const { paquetes, guarniciones, ajustes } = await cargar(db)
  if (!ajustes.pedidos_abiertos) return falla('Por ahora no estamos tomando pedidos en línea, mijo. Llámanos al 669 240 4546.', 'cerrado', 409)

  const crudos = Array.isArray(b.items) ? (b.items as Record<string, unknown>[]) : []
  if (!crudos.length || crudos.length > 20) return falla('Agrega al menos un paquete.', 'sin_paquetes')
  const items: Item[] = []
  let horas = 0
  for (const c of crudos) {
    const p = paquetes.find((x) => x.id === c.paquete)
    if (!p) return falla('Uno de los paquetes ya no está disponible. Revisa tu pedido.', 'paquete_invalido')
    if (p.agotado) return falla(`Se nos agotó ${p.nombre}, mijo. Quítalo de tu pedido.`, 'agotado', 409)
    const cantidad = Number(c.cantidad)
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 50) return falla('Revisa la cantidad de paquetes.', 'cantidad_invalida')
    const ids = Array.isArray(c.guarniciones) ? [...new Set(c.guarniciones as string[])] : []
    const elegidas = ids.map((id) => guarniciones.find((g) => g.id === id))
    if (elegidas.some((g) => !g) || elegidas.length !== p.guarniciones_n)
      return falla(p.guarniciones_n ? `Elige ${p.guarniciones_n} guarniciones para ${p.nombre}.` : `${p.nombre} no lleva guarniciones a elegir.`, 'guarniciones_invalidas')
    horas = Math.max(horas, p.horas_anticipacion)
    items.push({ paquete: p.id, nombre: p.nombre, cantidad, precio_centavos: p.precio_centavos, guarniciones: elegidas.map((g) => g!.nombre), guarniciones_corto: elegidas.map((g) => g!.corto || g!.nombre) })
  }

  if (!esFecha(b.fecha) || !esHora(b.hora)) return falla('Elige fecha y hora de entrega.', 'fecha_invalida')
  const fecha = b.fecha, hora = b.hora
  const entrega = Date.parse(`${fecha}T${hora}:00Z`)
  if (entrega - ahoraMzt() < horas * 3_600_000)
    return falla(`Ese pedido necesita ${horas} horas de anticipación, mijo. Elige una fecha más adelante.`, 'muy_pronto')
  if (ajustes.fecha_primera && fecha < ajustes.fecha_primera) return falla('Todavía no entregamos en esa fecha.', 'fecha_fuera')
  if (ajustes.fecha_ultima && fecha > ajustes.fecha_ultima) return falla('Ya no entregamos en esa fecha. Elige una anterior.', 'fecha_fuera')
  if ((ajustes.fechas_cerradas ?? []).includes(fecha)) return falla('Ese día no entregamos, mijo. Elige otro.', 'fecha_cerrada')
  const h = hora + ':00'
  if ((ajustes.hora_desde && h < ajustes.hora_desde) || (ajustes.hora_hasta && h > ajustes.hora_hasta))
    return falla(`Entregamos de ${horaCorta((ajustes.hora_desde ?? '00:00').slice(0, 5))} a ${horaCorta((ajustes.hora_hasta ?? '23:59').slice(0, 5))}.`, 'hora_fuera')

  const paquetes_n = items.reduce((s, i) => s + i.cantidad, 0)
  if (ajustes.tope_paquetes_dia) {
    const ya = (await paquetesPorDia(db, fecha))[fecha] ?? 0
    if (ya + paquetes_n > ajustes.tope_paquetes_dia) return falla('Ese día ya estamos llenos, mijo. Elige otro día o llámanos.', 'dia_lleno', 409)
  }

  const nombre = limpio(b.nombre, 120)
  const whatsapp = limpio(b.whatsapp, 30).replace(/\D/g, '')
  if (nombre.length < 2) return falla('¿A nombre de quién va el pedido?', 'nombre_invalido')
  if (whatsapp.length !== 10) return falla('Escribe tu WhatsApp a 10 dígitos.', 'whatsapp_invalido')

  const total = items.reduce((s, i) => s + i.cantidad * i.precio_centavos, 0)
  const anticipo = Math.round((total * ajustes.anticipo_pct) / 100)
  const conTarjeta = b.forma_anticipo === 'tarjeta' && (await hayTarjeta(db)) && anticipo >= MINIMO_COBRO

  const { data, error } = await db.from('navidad_pedidos').insert({
    items, paquetes_n, fecha, hora, nombre, whatsapp, notas: limpio(b.notas, 500) || null,
    total_centavos: total, anticipo_centavos: anticipo, forma_anticipo: conTarjeta ? 'tarjeta' : b.forma_anticipo === 'transferencia' && ajustes.spei_clabe ? 'transferencia' : 'efectivo',
  }).select('*').single()
  if (error) throw error
  const p = data as Pedido

  await avisarNegocio(db, p, 'Nuevo pedido')
  const forma = p.forma_anticipo === 'tarjeta' ? 'con tarjeta (esperando pago)' : p.forma_anticipo === 'transferencia' ? 'por transferencia (pide comprobante)' : 'en efectivo en el local'
  enSegundoPlano(alertaPedido(db, p, 'concha.pedido', p.folio, 'Pedido nuevo', `Anticipo ${pesos(p.anticipo_centavos)} ${forma}`))
  let url: string | null = null
  if (conTarjeta) url = await crearCobro(db, p, 'anticipo', anticipo, req).catch((e) => { console.error('[pedir] cobro', e); return null })
  return json({ token: p.token, folio: p.folio, url })
}

/* ── Cobros ──────────────────────────────────────────────────────────────── */
async function crearCobro(db: SupabaseClient, p: Pedido, concepto: 'anticipo' | 'liquidacion', centavos: number, req: Request): Promise<string> {
  // Reutiliza un cobro abierto igual, para no dejar dos ligas vivas del mismo pago.
  const { data: abiertos } = await db.from('navidad_pagos').select('*').eq('pedido_id', p.id).eq('estado', 'abierto')
  for (const a of (abiertos ?? []) as Pago[]) {
    const c = a.checkout_id ? await leerCobro(a.checkout_id).catch(() => null) : null
    if (c?.status === 'paid') { await confirmar(db, c); throw new Error('ya_pagado') }
    if (c?.status === 'open' && a.concepto === concepto && a.centavos === centavos) return c.url
    if (c?.status === 'open') throw new Error('cobro_abierto')
    await db.from('navidad_pagos').update({ estado: 'cancelado' }).eq('id', a.id).eq('estado', 'abierto')
  }
  const vuelta = `${baseSitio(req)}/navidad/p/${p.token}`
  const { data: fila, error } = await db.from('navidad_pagos').insert({ pedido_id: p.id, concepto, metodo: 'tarjeta', centavos, estado: 'abierto', registrado_por: null }).select('id').single()
  if (error) throw error
  try {
    const c = await banx<Checkout>('POST', '/checkouts', {
      amount: centavos, currency: 'mxn',
      description: `Doña Concha · ${concepto === 'anticipo' ? 'Anticipo' : 'Liquidación'} pedido ${p.folio}`.slice(0, 120),
      reference: p.folio, success_url: vuelta, cancel_url: vuelta,
      metadata: { app: 'navidad', pedido_id: p.id, folio: p.folio, concepto, pago_id: fila.id },
    }, `navidad-${fila.id}`)
    await db.from('navidad_pagos').update({ checkout_id: c.id }).eq('id', fila.id)
    return c.url
  } catch (e) {
    await db.from('navidad_pagos').update({ estado: 'cancelado' }).eq('id', fila.id)
    throw e
  }
}

// Idempotente: solo pasa de 'abierto' a 'pagado' una vez.
async function confirmar(db: SupabaseClient, c: Checkout): Promise<boolean> {
  if (c.status !== 'paid' || c.metadata?.app !== 'navidad') return false
  const { data } = await db.from('navidad_pagos').update({ estado: 'pagado', pagado_at: new Date().toISOString(), pago_id: c.payment ?? null })
    .eq('checkout_id', c.id).eq('estado', 'abierto').select('pedido_id, concepto, centavos')
  if (!data?.length) return false
  const { data: p } = await db.from('navidad_pedidos').select('*').eq('id', data[0].pedido_id).single()
  if (p) {
    const que = data[0].concepto === 'anticipo' ? 'Anticipo pagado' : 'Liquidación pagada'
    await avisarNegocio(db, p as Pedido, `${que} con tarjeta (${pesos(data[0].centavos)})`)
    const pp = p as Pedido
    await alertaPedido(db, pp, `concha.${data[0].concepto}`, c.id, que,
      `Pagó ${pesos(data[0].centavos)} con tarjeta (BanxPay). Lleva ${pesos(pp.pagado_centavos)} de ${pesos(pp.total_centavos)}`)
  }
  return true
}

async function sincronizar(db: SupabaseClient, pedidoId?: string): Promise<number> {
  if (!llave()) return 0
  let q = db.from('navidad_pagos').select('*').eq('estado', 'abierto').not('checkout_id', 'is', null).order('created_at', { ascending: false }).limit(40)
  if (pedidoId) q = q.eq('pedido_id', pedidoId)
  const { data } = await q
  let n = 0
  for (const a of (data ?? []) as Pago[]) {
    const c = await leerCobro(a.checkout_id!).catch(() => null)
    if (c?.status === 'paid' && (await confirmar(db, c))) n++
    else if (c?.status === 'expired') await db.from('navidad_pagos').update({ estado: 'cancelado' }).eq('id', a.id).eq('estado', 'abierto')
  }
  return n
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
async function porToken(db: SupabaseClient, token: string): Promise<Pedido | null> {
  if (!UUID.test(token)) return null
  const { data } = await db.from('navidad_pedidos').select('*').eq('token', token).maybeSingle()
  return (data as Pedido) ?? null
}

async function verPedido(db: SupabaseClient, token: string) {
  let p = await porToken(db, token)
  if (!p) return falla('No encontramos ese pedido.', 'no_encontrado', 404)
  if (await sincronizar(db, p.id)) p = (await porToken(db, token))!
  const { data: aj } = await db.from('navidad_ajustes').select('spei_banco, spei_titular, spei_clabe').eq('id', 1).maybeSingle()
  return json({
    pedido: {
      folio: p.folio, estado: p.estado, items: p.items, fecha: p.fecha, hora: p.hora.slice(0, 5), nombre: p.nombre.split(' ')[0],
      total_centavos: p.total_centavos, anticipo_centavos: p.anticipo_centavos, pagado_centavos: p.pagado_centavos, forma_anticipo: p.forma_anticipo,
    },
    tarjeta: await hayTarjeta(db),
    spei: aj?.spei_clabe ? { banco: aj.spei_banco, titular: aj.spei_titular, clabe: aj.spei_clabe } : null,
  })
}

async function pagar(db: SupabaseClient, token: string, concepto: string, req: Request) {
  if (!(await hayTarjeta(db))) return falla('El pago con tarjeta todavía no está disponible. Puedes pagar en efectivo en el local.', 'sin_tarjeta', 503)
  const p = await porToken(db, token)
  if (!p || p.estado === 'cancelado') return falla('No encontramos ese pedido.', 'no_encontrado', 404)
  await sincronizar(db, p.id)
  const fresco = (await porToken(db, token))!
  const falta = concepto === 'anticipo' ? fresco.anticipo_centavos - fresco.pagado_centavos : fresco.total_centavos - fresco.pagado_centavos
  if (concepto !== 'anticipo' && concepto !== 'liquidacion') return falla('Pago desconocido.', 'concepto_invalido')
  if (falta <= 0) return json({ pagado: true })
  if (falta < MINIMO_COBRO) return falla('Ese saldo es muy chico para tarjeta. Págalo en efectivo al recoger.', 'monto_minimo')
  try {
    return json({ url: await crearCobro(db, fresco, concepto, falta, req) })
  } catch (e) {
    const m = (e as Error).message
    if (m === 'ya_pagado') return json({ pagado: true })
    if (m === 'cobro_abierto') return falla('Ya tienes un pago en proceso, mijo. Termínalo o espera unos minutos.', 'cobro_abierto', 409)
    console.error('[pagar]', e)
    return falla('No pudimos abrir el pago. Intenta de nuevo en un momento.', 'error_pago', 502)
  }
}

/* ── Aviso de BanxPay ────────────────────────────────────────────────────── */
async function firmaValida(cuerpo: string, cabecera: string, secreto: string): Promise<boolean> {
  const partes = Object.fromEntries(cabecera.split(',').map((x) => x.trim().split('=')))
  const t = Number(partes.t)
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300 || !partes.v1) return false
  const enc = new TextEncoder()
  const k = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const firma = await crypto.subtle.sign('HMAC', k, enc.encode(`${t}.${cuerpo}`))
  const esperada = [...new Uint8Array(firma)].map((x) => x.toString(16).padStart(2, '0')).join('')
  const recibida = String(partes.v1).toLowerCase()
  if (esperada.length !== recibida.length) return false
  let dif = 0
  for (let i = 0; i < esperada.length; i++) dif |= esperada.charCodeAt(i) ^ recibida.charCodeAt(i)
  return dif === 0
}

async function aviso(db: SupabaseClient, cuerpo: string, firma: string) {
  const secreto = secretoAvisos()
  if (!secreto) return new Response('Falta el secreto de avisos', { status: 500 })
  if (!(await firmaValida(cuerpo, firma, secreto))) return new Response('Firma inválida', { status: 400 })
  const ev = JSON.parse(cuerpo) as { type: string; data?: { object?: { id?: string } } }
  const id = ev.data?.object?.id ?? ''
  if (ev.type === 'checkout.pagado' && esCobro(id)) await confirmar(db, await leerCobro(id))
  return json({ recibido: true })
}

/* ── WhatsApp al equipo ──────────────────────────────────────────────────── */
function alertaPedido(db: SupabaseClient, p: Pedido, evento: string, referencia: string, que: string, pago: string) {
  const platos = p.items.map((i) => `${i.cantidad} × ${i.nombre}`).join(', ')
  return alertarWhatsApp(db, {
    negocio: 'concha', evento, referencia, que, folio: p.folio,
    cliente: `${p.nombre} · ${p.whatsapp}`,
    fecha: `${fechaCorta(p.fecha)}, ${horaCorta(p.hora.slice(0, 5))}`,
    total: pesos(p.total_centavos),
    detalle: `${platos}. ${pago}${p.notas ? `. Notas: ${p.notas}` : ''}`,
  })
}

/* ── Correo al negocio ───────────────────────────────────────────────────── */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

async function avisarNegocio(db: SupabaseClient, p: Pedido, titulo: string) {
  const { data: aj } = await db.from('navidad_ajustes').select('correo_pedidos').eq('id', 1).maybeSingle()
  // El correo se cambia en HOG APP (Fechas y ajustes); el secreto, si existe, manda.
  const para = env('CONCHA_PEDIDOS_EMAIL') || (aj?.correo_pedidos ?? ''), key = env('RESEND_API_KEY')
  if (!para || !key) return
  const filas = [
    ...p.items.map((i) => [`${i.cantidad} × ${i.nombre}`, i.guarniciones.join(' y ') || 'Sin guarniciones a elegir']),
    ['Entrega', `${fechaCorta(p.fecha)}, ${horaCorta(p.hora.slice(0, 5))} · recoge en el local`],
    ['Cliente', `${p.nombre} · WhatsApp ${p.whatsapp}`],
    ...(p.notas ? [['Notas', p.notas]] : []),
    ['Total', pesos(p.total_centavos)],
    ['Anticipo', `${pesos(p.anticipo_centavos)} · ${p.forma_anticipo === 'tarjeta' ? 'con tarjeta' : p.forma_anticipo === 'transferencia' ? 'por transferencia (pide comprobante)' : 'en efectivo en el local'}`],
  ]
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#FFF6D1;color:#7C673D">
<h1 style="color:#EF3334;font-size:22px;margin:0 0 4px">${esc(titulo)} · ${esc(p.folio)}</h1>
<table style="width:100%;border-collapse:collapse;margin-top:12px">${filas.map(([k, v]) => `<tr><td style="padding:6px 0;font-weight:bold;vertical-align:top;width:150px">${esc(k)}</td><td style="padding:6px 0;color:#EF3334;font-weight:bold">${esc(v)}</td></tr>`).join('')}</table>
<p style="margin:16px 0 0"><a href="https://wa.me/52${esc(p.whatsapp)}" style="color:#2F4AA6;font-weight:bold">Escribirle por WhatsApp</a> · También está en HOG APP → Doña Concha · Navidad.</p></div>`
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('CONCHA_FROM_EMAIL') || env('FROM_EMAIL') || 'Doña Concha <onboarding@resend.dev>', to: para.split(/[,;\s]+/).filter(Boolean), subject: `${titulo} · ${p.folio} · ${fechaCorta(p.fecha)}`, html }),
  }).catch(() => null)
  if (r?.ok) await db.from('navidad_pedidos').update({ aviso_negocio_at: new Date().toISOString() }).eq('id', p.id)
  else console.error('[correo]', r?.status)
}
