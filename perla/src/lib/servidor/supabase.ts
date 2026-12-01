import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { entorno } from './entorno'

let cliente: SupabaseClient | null = null

/** Cliente con service role: solo en el servidor, salta RLS. */
export function db(): SupabaseClient {
  return (cliente ??= createClient(entorno.supabaseUrl(), entorno.supabaseServiceRole(), {
    auth: { persistSession: false, autoRefreshToken: false },
  }))
}

export type Reserva = {
  id: string
  codigo: string
  habitacion: 'privada' | 'doble'
  entrada: string
  salida: string
  noches: number
  huespedes: number
  nombre: string | null
  correo: string | null
  telefono: string | null
  tarifa_centavos: number
  total_centavos: number
  moneda: string
  estado: 'apartada' | 'pagada' | 'bloqueada' | 'expirada' | 'cancelada' | 'reembolsada' | 'conflicto'
  apartada_hasta: string | null
  stripe_session_id: string | null
  stripe_payment_intent: string | null
  correo_huesped_at: string | null
  aviso_hotel_at: string | null
}
