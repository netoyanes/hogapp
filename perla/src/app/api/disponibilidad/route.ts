import { NextResponse } from 'next/server'
import { sitio } from '@/config/sitio'
import { hoyEn, sumarDias, sumarMeses } from '@/lib/fechas'
import { db } from '@/lib/servidor/supabase'

export const dynamic = 'force-dynamic'

/** Noches ocupadas por habitación (sin datos personales). */
export async function GET() {
  const hoy = hoyEn(sitio.zonaHoraria)
  const hasta = sumarDias(sumarMeses(hoy, sitio.estancia.mesesAdelante), sitio.estancia.nochesMaximas + 1)
  const ocupadas: Record<string, string[]> = Object.fromEntries(sitio.habitaciones.map((h) => [h.id, []]))

  try {
    const { data, error } = await db().rpc('perla_noches_ocupadas', { p_desde: hoy, p_hasta: hasta })
    if (error) throw error
    for (const fila of (data ?? []) as { habitacion: string; noche: string }[]) {
      ocupadas[fila.habitacion]?.push(fila.noche)
    }
  } catch (e) {
    console.error('[disponibilidad]', e)
    return NextResponse.json({ hoy, ocupadas, error: 'sin_conexion' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }

  return NextResponse.json({ hoy, ocupadas }, { headers: { 'Cache-Control': 'no-store' } })
}
