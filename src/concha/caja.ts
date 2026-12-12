// Doña Concha · POS — una sola caja al día.
//
// Cada persona vende desde su celular; sus órdenes se suben a Supabase. El
// corte del día (lo hace una sola persona, la que cierra) junta lo que vendieron
// TODAS: lee del servidor y le suma lo de este celular que todavía no se sube.
import { supabase } from '../lib/supabase'
import type { Corte, Gasto, Orden, Renglon, Pago } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */
function aOrden(o: any): Orden {
  return {
    id: o.id, dispositivo: o.dispositivo, fecha: o.fecha, folio: o.folio, creadaEn: o.creada_en, cobradaEn: o.cobrada_en,
    turnoId: o.turno_id, servicio: o.servicio, canal: o.canal, nombreCliente: o.nombre_cliente, telefono: o.telefono,
    direccion: o.direccion, costoEnvio: o.costo_envio ?? 0, estado: o.estado,
    renglones: (o.concha_orden_renglones ?? []).map((r: any): Renglon => ({
      id: r.id, tipo: r.tipo, platilloId: r.platillo_id, nombre: r.nombre,
      guarniciones: [r.guarnicion1, r.guarnicion2].filter(Boolean).map((n: string, i: number) => ({ id: i === 0 ? r.guarnicion1_id : r.guarnicion2_id, nombre: n })),
      agua: r.agua_id ? { id: r.agua_id, nombre: r.agua } : null,
      cantidad: r.cantidad, precioUnit: r.precio_unit, costoUnit: r.costo_unit, colaboracionId: r.colaboracion_id,
    })),
    descuento: o.descuento_id ? { id: o.descuento_id, nombre: o.descuento_nombre, tipo: o.descuento_tipo, porcentaje: Number(o.descuento_pct), motivo: o.descuento_motivo } : null,
    codigoCapturado: o.codigo_capturado, subtotal: o.subtotal, descuentoMonto: o.descuento_monto, total: o.total,
    sinCobro: o.sin_cobro, costoSinCobro: o.costo_sin_cobro, sellos: o.sellos, selloNumero: o.sello_numero,
    pagos: (o.concha_pagos ?? []).map((p: any): Pago => ({ id: p.id, forma: p.forma, monto: p.monto, recibido: p.recibido, cambio: p.cambio, propina: p.propina, referencia: p.referencia })),
    cajero: o.cajero, cajeroUsuario: o.cajero_usuario, sincronizada: true,
  }
}

export function aCorte(c: any): Corte {
  const d = c.desglose ?? {}
  return {
    id: c.id, fecha: c.fecha, fondo: c.fondo, ventaTotal: c.venta_total, efectivo: c.efectivo, tarjeta: c.tarjeta,
    propinas: c.propinas, propinasEfectivo: d.propinasEfectivo ?? 0, propinasTarjeta: d.propinasTarjeta ?? 0,
    gastos: c.gastos, sinCobroCosto: c.sin_cobro_costo, efectivoAEntregar: c.efectivo_a_entregar,
    efectivoContado: c.efectivo_contado, diferencia: c.diferencia, ordenes: d.ordenes ?? 0, comidas: d.comidas ?? 0,
    ticketPromedio: d.ticketPromedio ?? 0, meta: d.meta ?? 40,
    desglose: { porGuiso: d.porGuiso ?? [], porDescuento: d.porDescuento ?? [], sinCobro: d.sinCobro ?? [], colaboraciones: d.colaboraciones ?? [], porCajero: d.porCajero ?? [] },
    notas: c.notas, cerradoPor: c.cerrado_por, cerradoEn: c.cerrado_en, sincronizado: true,
    cerradoPorUsuario: d.cerradoPorUsuario ?? null,
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface CajaDelDia {
  ordenes: Orden[]
  gastos: Gasto[]
  corte: Corte | null
  /** Última orden subida por persona (para saber si a alguien le falta subir) */
  ultimaSubida: Record<string, string>
}

/** Lo que hay en el servidor para la fecha (todas las personas y celulares) */
export async function cajaDelServidor(fecha: string): Promise<CajaDelDia> {
  const [o, g, c] = await Promise.all([
    supabase.from('concha_ordenes').select('*, concha_orden_renglones(*), concha_pagos(*)').eq('fecha', fecha).eq('estado', 'cobrada'),
    supabase.from('concha_gastos_caja').select('*').eq('fecha', fecha),
    supabase.from('concha_cortes').select('*').eq('fecha', fecha).maybeSingle(),
  ])
  if (o.error) throw o.error
  if (g.error) throw g.error
  const ordenes = (o.data ?? []).map(aOrden)
  const ultimaSubida: Record<string, string> = {}
  for (const x of o.data ?? []) {
    const u = x.cajero_usuario ?? '—'
    if (!ultimaSubida[u] || x.cobrada_en > ultimaSubida[u]) ultimaSubida[u] = x.cobrada_en
  }
  return {
    ordenes,
    gastos: (g.data ?? []).map(x => ({ id: x.id, fecha: x.fecha, concepto: x.concepto, monto: x.monto, registradoPor: x.registrado_por, creadoEn: x.creado_en, sincronizado: true })),
    corte: c.data ? aCorte(c.data) : null,
    ultimaSubida,
  }
}

/** Junta lo del servidor con lo de este celular que todavía no se sube (sin duplicar) */
export function juntar<T extends { id: string }>(servidor: T[], locales: T[]): T[] {
  const ids = new Set(servidor.map(x => x.id))
  return [...servidor, ...locales.filter(x => !ids.has(x.id))]
}

export const puedeCerrarCaja = (usuario: string | null | undefined, cierran: string[] | undefined) =>
  !!usuario && (cierran ?? []).includes(usuario)
