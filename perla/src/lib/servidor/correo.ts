import 'server-only'
import { habitacionPorId, sitio, texto, formatoMXN } from '@/config/sitio'
import { fechaLarga } from '@/lib/fechas'
import { entorno } from './entorno'
import type { Reserva } from './supabase'

// Correos con Resend (https://resend.com). Sin RESEND_API_KEY el pago sigue
// funcionando: los correos quedan pendientes y se ven así en HOG APP.

async function enviar(para: string, asunto: string, html: string, responderA?: string): Promise<boolean> {
  const key = entorno.resendKey()
  if (!key || !para) return false
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: entorno.correoRemitente(),
      to: [para],
      subject: asunto,
      html,
      ...(responderA ? { reply_to: responderA } : {}),
    }),
  })
  if (!r.ok) console.error('[correo] Resend respondió', r.status, await r.text().catch(() => ''))
  return r.ok
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function filas(r: Reserva): [string, string][] {
  const hab = habitacionPorId(r.habitacion)
  return [
    ['Código', r.codigo],
    ['Habitación', hab ? `${texto(hab.nombre)} · ${hab.detalles.join(' · ')}` : r.habitacion],
    ['Entrada', `${fechaLarga(r.entrada)} · desde las ${texto(sitio.estancia.checkIn)}`],
    ['Salida', `${fechaLarga(r.salida)} · antes de las ${texto(sitio.estancia.checkOut)}`],
    ['Noches', String(r.noches)],
    ['Huéspedes', String(r.huespedes)],
    ['Total pagado', `${formatoMXN(r.total_centavos / 100)} MXN`],
  ]
}

function plantilla(titulo: string, intro: string, r: Reserva, pie: string): string {
  const tabla = filas(r)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 0;border-top:1px solid #060707;font:500 11px/1.4 'DM Mono',monospace;letter-spacing:1.5px;text-transform:uppercase;width:130px;vertical-align:top">${esc(k)}</td><td style="padding:8px 0;border-top:1px solid #060707;font:400 14px/1.5 'DM Mono',monospace">${esc(v)}</td></tr>`,
    )
    .join('')
  return `<!doctype html><html lang="es-MX"><body style="margin:0;background:#F0EAD8;color:#060707">
<div style="max-width:560px;margin:0 auto;padding:32px 20px;font-family:'DM Mono',ui-monospace,monospace">
<p style="font:500 11px/1.4 'DM Mono',monospace;letter-spacing:1.7px;text-transform:uppercase;margin:0 0 16px">${esc(sitio.nombre)} · ${esc(sitio.direccion.calle)}</p>
<h1 style="font:400 40px/1 Afacad,Helvetica,Arial,sans-serif;margin:0 0 16px">${esc(titulo)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 24px">${intro}</p>
<table style="width:100%;border-collapse:collapse">${tabla}</table>
<p style="font-size:13px;line-height:1.6;margin:24px 0 0">${pie}</p>
<p style="font-size:12px;line-height:1.5;margin:32px 0 0">${esc(sitio.direccion.calle)}, ${esc(sitio.direccion.colonia)}, ${esc(sitio.direccion.ciudad)}, ${esc(sitio.direccion.estado)}<br>WhatsApp ${esc(texto(sitio.contacto.whatsappVisible))} · ${esc(texto(sitio.contacto.correo))}</p>
</div></body></html>`
}

export async function correoHuesped(r: Reserva): Promise<boolean> {
  if (!r.correo) return false
  const nombre = (r.nombre ?? '').split(' ')[0] || 'hola'
  const html = plantilla(
    'Tu reserva está confirmada',
    `${esc(nombre)}, gracias por reservar directo con nosotros. Guarda este correo: tu código es <strong>${esc(r.codigo)}</strong>.`,
    r,
    `${esc(texto(sitio.estancia.cancelacion))}<br>${esc(texto(sitio.estancia.impuestos))}<br>¿Dudas o llegas tarde? Escríbenos por WhatsApp.`,
  )
  return enviar(r.correo, `Reserva confirmada · ${r.codigo} · ${sitio.nombre}`, html, texto(sitio.contacto.correo))
}

export async function avisoHotel(r: Reserva, nota?: string): Promise<boolean> {
  const para = entorno.correoHotel()
  if (!para) return false
  const html = plantilla(
    nota ? 'Revisar reserva' : 'Nueva reserva pagada',
    `${esc(r.nombre ?? '')} · ${esc(r.correo ?? '')} · ${esc(r.telefono ?? '')}${nota ? `<br><strong>${esc(nota)}</strong>` : ''}`,
    r,
    'También aparece en HOG APP → Perla Escondida.',
  )
  return enviar(para, `${nota ? '⚠️ ' : ''}Reserva ${r.codigo} · ${r.entrada} → ${r.salida}`, html, r.correo ?? undefined)
}
