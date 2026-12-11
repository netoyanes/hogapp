// Doña Concha · POS — utilidades compartidas entre la tablet y el celular.
import { useEffect, useState } from 'react'
import type { Catalogo, Config, Orden, Renglon } from './types'
import { CARGO_DOMICILIO, CARGO_LLEVAR, esCargo, turnoDelDia } from './logic'

export function nuevaOrden(fecha: string, turnoId: string | null, dispositivo: string): Orden {
  return {
    id: crypto.randomUUID(), dispositivo, fecha, folio: null,
    creadaEn: new Date().toISOString(), cobradaEn: null, turnoId,
    servicio: 'aqui', canal: 'mostrador', nombreCliente: null, telefono: null,
    direccion: null, costoEnvio: 0, estado: 'abierta', renglones: [],
    descuento: null, codigoCapturado: null, subtotal: 0, descuentoMonto: 0, total: 0,
    sinCobro: false, costoSinCobro: 0, sellos: 0, selloNumero: null, pagos: [],
    cajero: null, cajeroUsuario: null, sincronizada: false,
  }
}

export function useAhora(ms = 15000) {
  const [t, setT] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setT(new Date()), ms); return () => clearInterval(id) }, [ms])
  return t
}

/** Guarda en caché lo que cargó el POS para abrir sin internet (ver public/sw.js) */
export function usePrecache() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.ready.then(reg => {
      const urls = ['/concha', ...performance.getEntriesByType('resource').map(e => e.name)]
      reg.active?.postMessage({ type: 'CONCHA_PRECACHE', urls })
    }).catch(() => {})
  }, [])
}

export function useEnLinea() {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => {
    const a = () => setOn(true), b = () => setOn(false)
    window.addEventListener('online', a); window.addEventListener('offline', b)
    return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b) }
  }, [])
  return on
}


/** Texto del descuento aplicado, para la línea de totales */
export function textoDescuento(orden: Orden, cat: Catalogo): string | null {
  const d = orden.descuento
  if (!d) return null
  if (d.tipo === 'sin_cobro') return `Sin cobro · ${d.nombre}`
  if (d.tipo === 'cliente_frecuente') return 'Cliente frecuente · comida gratis'
  if (d.tipo === 'codigo') return `Código ${orden.codigoCapturado ?? ''} ${d.porcentaje}%`
  return `Descuento ${cat.descuentos.find(x => x.id === d.id)?.etiqueta ?? d.nombre}`
}

// ── Venta simple: dos botones (la comida cambia todos los días) ─────────────

export const COMIDA_DIA = 'comida-dia'
export const COMIDA_ESPECIAL = 'comida-especial'

/** Precio de la comida del día: el del turno de hoy; si hoy no tiene (domingo, brunch sin precio), el de Comida */
export function precioComidaDia(cat: Catalogo, fecha: string): number {
  const hoy = turnoDelDia(cat, fecha)
  if (hoy && hoy.precioBase > 0) return hoy.precioBase
  return cat.turnos.find(t => t.id === 'comida')?.precioBase ?? 13000
}

/** Agrega una comida a la orden; si ya hay una igual (mismo tipo, nombre y precio) sube la cantidad */
export function agregarComida(renglones: Renglon[], platilloId: string, nombre: string, precio: number): Renglon[] {
  const igual = renglones.find(r => r.platilloId === platilloId && r.nombre === nombre && r.precioUnit === precio)
  if (igual) return renglones.map(r => (r === igual ? { ...r, cantidad: r.cantidad + 1 } : r))
  return [...renglones, {
    id: crypto.randomUUID(), tipo: 'comida', platilloId, nombre, guarniciones: [], agua: null,
    cantidad: 1, precioUnit: precio, costoUnit: null, colaboracionId: null,
  }]
}

/** Segunda línea del renglón en la orden */
export function detalleRenglon(r: Renglon): string {
  if (r.platilloId === CARGO_LLEVAR) return 'Se cobra por cada comida para llevar'
  if (r.platilloId === CARGO_DOMICILIO) return 'Una vez por orden'
  if (r.tipo === 'extra') return 'Extra'
  if (r.platilloId === COMIDA_DIA) return 'Precio fijo'
  if (r.platilloId === COMIDA_ESPECIAL) return 'Precio especial'
  return [r.colaboracionId ? 'Colaboración' : null, ...r.guarniciones.map(g => g.nombre), r.agua ? `Agua de ${r.agua.nombre.toLowerCase()}` : null]
    .filter(Boolean).join(' · ')
}

/**
 * Pone (o quita) los cargos del servicio: para llevar, $20 por comida por los
 * desechables; a domicilio, $70 por orden. Se recalcula cada vez que cambia la orden.
 */
export function ajustarCargos(o: Orden, c: Config): Orden {
  const base = o.renglones.filter(r => !esCargo(r))
  const previo = (id: string) => o.renglones.find(r => r.platilloId === id)?.id ?? crypto.randomUUID()
  const comidas = base.filter(r => r.tipo === 'comida').reduce((n, r) => n + r.cantidad, 0)
  const cargo = (platilloId: string, nombre: string, precio: number, cantidad: number): Renglon => ({
    id: previo(platilloId), tipo: 'extra', platilloId, nombre, guarniciones: [], agua: null,
    cantidad, precioUnit: precio, costoUnit: null, colaboracionId: null,
  })
  const cargos: Renglon[] = []
  if (o.servicio === 'llevar' && (c.cargoLlevar ?? 0) > 0 && comidas > 0) cargos.push(cargo(CARGO_LLEVAR, 'Desechables para llevar', c.cargoLlevar, comidas))
  if (o.servicio === 'domicilio' && (c.cargoDomicilio ?? 0) > 0 && base.length > 0) cargos.push(cargo(CARGO_DOMICILIO, 'Envío a domicilio', c.cargoDomicilio, 1))
  return { ...o, renglones: [...base, ...cargos], costoEnvio: o.servicio === 'domicilio' && base.length > 0 ? (c.cargoDomicilio ?? 0) : 0 }
}
