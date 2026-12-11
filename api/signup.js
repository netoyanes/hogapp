// POST /api/signup — registros de la landing de Art Week MX (artweek.mx).
//
// Recibe el JSON del formulario (public/artweek/index.html), valida el
// consentimiento y crea/actualiza el contacto en Brevo (POST /v3/contacts).
// Sin dependencias: solo fetch de Node.
//
// Variables de entorno (Vercel → Settings → Environment Variables):
//   BREVO_API_KEY   API key v3 de Brevo. NUNCA en el HTML.
//   BREVO_LIST_ID   id numérico de la lista "Art Week MX 2027".
//
// Respaldo para no perder registros: además de Brevo, cada registro se guarda
// en la tabla `artweek_signups` de Supabase (supabase/seeds/artweek_signups.sql)
// con la anon key ya configurada en el proyecto (insert-only por RLS). Si Brevo
// aún no está configurado o falla pero el respaldo quedó guardado, el visitante
// ve el éxito (su registro no se perdió) y se importa a Brevo después. Si Brevo
// falla y no hay respaldo, responde 502.

const BREVO_URL = 'https://api.brevo.com/v3/contacts'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const yes = (v) => str(v, 10).toLowerCase() === 'yes'

// Teléfono a E.164. Es un evento en CDMX: 10 dígitos sin lada = México (+52).
// Para EE. UU./Canadá se espera +1 (o 1 + 10 dígitos). Otros países con "+" o
// "00" se aceptan tal cual si tienen 8–15 dígitos. Devuelve null si no es válido.
export function toE164(raw) {
  const s = str(raw, 40)
  if (!s) return null
  let intl = s.startsWith('+') || s.startsWith('00')
  let d = s.replace(/\D/g, '')
  if (s.startsWith('00')) d = d.slice(2)
  if (!intl) {
    if (d.length === 10) d = '52' + d                                   // MX local
    else if (d.length === 11 && d.startsWith('1')) intl = true          // US 1 + 10
    else if (d.length === 12 && d.startsWith('52')) intl = true         // 52 + 10
    else if (d.length === 13 && d.startsWith('521')) intl = true        // formato móvil viejo
    else return null
  }
  if (d.startsWith('521') && d.length === 13) d = '52' + d.slice(3)     // +52 1 … → +52 …
  if (d.startsWith('52')) return d.length === 12 ? '+' + d : null
  if (d.startsWith('1')) return d.length === 11 ? '+' + d : null
  return d.length >= 8 && d.length <= 15 ? '+' + d : null
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}')
  const chunks = []
  for await (const c of req) chunks.push(c)
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? JSON.parse(raw) : {}
}

async function brevoUpsert(apiKey, payload) {
  const r = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(payload),
  })
  const text = r.ok ? '' : await r.text().catch(() => '')
  return { ok: r.ok, status: r.status, text }
}

async function saveBackup(row) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return false
  try {
    const r = await fetch(`${url.replace(/\/$/, '')}/rest/v1/artweek_signups`, {
      method: 'POST',
      headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', prefer: 'return=minimal' },
      body: JSON.stringify(row),
    })
    if (!r.ok) console.error('[artweek signup] respaldo Supabase falló', r.status, await r.text().catch(() => ''))
    return r.ok
  } catch (e) {
    console.error('[artweek signup] respaldo Supabase falló', e)
    return false
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ ok: false, error: 'method_not_allowed' })
  }
  res.setHeader('Cache-Control', 'no-store')

  let b
  try {
    b = await readBody(req)
  } catch {
    return res.status(400).json({ ok: false, error: 'invalid_json' })
  }
  if (!b || typeof b !== 'object') return res.status(400).json({ ok: false, error: 'invalid_json' })

  // Trampa para bots: el campo oculto "company" nunca lo llena una persona.
  if (str(b.company)) return res.status(200).json({ ok: true })

  const email = str(b.email, 254).toLowerCase()
  const emailOptin = yes(b.email_optin)
  const waOptin = yes(b.wa_optin)
  const smsOptin = yes(b.sms_optin)
  const phoneRaw = str(b.phone, 40)
  const language = str(b.language, 5) === 'es' ? 'es' : 'en'
  const source = str(b.source, 60) || 'landing-v1'
  const consentVersion = str(b.consent_version, 30)

  if (!EMAIL_RE.test(email)) return res.status(400).json({ ok: false, error: 'invalid_email' })
  if (!emailOptin) return res.status(400).json({ ok: false, error: 'email_optin_required' })

  let phone = null
  if (phoneRaw) {
    if (!waOptin && !smsOptin) return res.status(400).json({ ok: false, error: 'phone_channel_required' })
    phone = toE164(phoneRaw)
    if (!phone) return res.status(400).json({ ok: false, error: 'invalid_phone' })
  }

  const consentAt = new Date().toISOString()
  const attributes = {
    LANGUAGE: language,
    SOURCE: source,
    CONSENT_VERSION: consentVersion,
    CONSENT_AT: consentAt,
    EMAIL_OPTIN: emailOptin,
    WA_OPTIN: waOptin && !!phone,
    SMS_OPTIN: smsOptin && !!phone,
  }
  if (phone && smsOptin) attributes.SMS = phone
  if (phone && waOptin) attributes.WHATSAPP = phone

  const apiKey = process.env.BREVO_API_KEY
  const listId = Number(process.env.BREVO_LIST_ID)
  let brevo = 'not_configured'

  if (apiKey && Number.isInteger(listId) && listId > 0) {
    const payload = { email, attributes, listIds: [listId], updateEnabled: true }
    let r = await brevoUpsert(apiKey, payload)
    // El SMS/WHATSAPP de Brevo es único por contacto: si ese número ya está en
    // otro correo, guardamos el contacto sin el número (queda en el respaldo).
    if (!r.ok && r.status === 400 && /duplicate/i.test(r.text) && (attributes.SMS || attributes.WHATSAPP)) {
      console.error('[artweek signup] Brevo: teléfono duplicado, se reintenta sin teléfono', r.text)
      const { SMS: _s, WHATSAPP: _w, ...rest } = attributes
      r = await brevoUpsert(apiKey, { ...payload, attributes: rest })
    }
    if (r.ok) brevo = 'ok'
    else {
      brevo = 'error'
      console.error('[artweek signup] Brevo respondió', r.status, r.text)
    }
  } else {
    console.error('[artweek signup] BREVO_API_KEY / BREVO_LIST_ID sin configurar')
  }

  const saved = await saveBackup({
    email,
    phone,
    email_optin: emailOptin,
    wa_optin: waOptin && !!phone,
    sms_optin: smsOptin && !!phone,
    language,
    source,
    consent_version: consentVersion,
    consent_at: consentAt,
    brevo_synced: brevo === 'ok',
    user_agent: str(req.headers['user-agent'], 300) || null,
  })

  if (brevo === 'ok' || saved) return res.status(200).json({ ok: true })
  if (brevo === 'error') return res.status(502).json({ ok: false, error: 'brevo_error' })
  return res.status(503).json({ ok: false, error: 'not_configured' })
}
