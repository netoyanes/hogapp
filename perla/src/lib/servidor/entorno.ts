import 'server-only'

// Variables de entorno del servidor. Nunca se importan desde componentes de
// cliente (`server-only` hace tronar el build si alguien lo intenta).
function requerida(nombre: string): string {
  const v = process.env[nombre]
  if (!v) throw new Error(`Falta la variable de entorno ${nombre}`)
  return v
}

export const entorno = {
  stripeSecret: () => requerida('STRIPE_SECRET_KEY'),
  stripeWebhookSecret: () => requerida('STRIPE_WEBHOOK_SECRET'),
  supabaseUrl: () => requerida('SUPABASE_URL'),
  supabaseServiceRole: () => requerida('SUPABASE_SERVICE_ROLE_KEY'),
  sitioUrl: () => (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, ''),
  resendKey: () => process.env.RESEND_API_KEY ?? '',
  correoRemitente: () => process.env.PERLA_FROM_EMAIL ?? 'Perla Escondida <onboarding@resend.dev>',
  correoHotel: () => process.env.PERLA_HOTEL_EMAIL ?? '',
}
