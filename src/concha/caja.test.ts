import { describe, expect, it } from 'vitest'
import { juntar, puedeCerrarCaja } from './caja'
import { calcularCorte } from './logic'
import type { Orden } from './types'

const orden = (id: string, cajero: string, total: number, forma: 'efectivo' | 'tarjeta'): Orden => ({
  id, dispositivo: cajero, fecha: '2026-12-12', folio: 1, creadaEn: '', cobradaEn: '', turnoId: 'comida', servicio: 'aqui',
  canal: 'mostrador', nombreCliente: null, telefono: null, direccion: null, costoEnvio: 0, estado: 'cobrada',
  renglones: [{ id: id + 'r', tipo: 'comida', platilloId: 'comida-dia', nombre: 'Comida del día', guarniciones: [], agua: null, cantidad: total / 13000, precioUnit: 13000, costoUnit: null, colaboracionId: null }],
  descuento: null, codigoCapturado: null, subtotal: total, descuentoMonto: 0, total, sinCobro: false, costoSinCobro: 0,
  sellos: 0, selloNumero: null, pagos: [{ id: id + 'p', forma, monto: total, recibido: null, cambio: null, propina: 0, referencia: null }],
  cajero: null, cajeroUsuario: cajero, sincronizada: true,
})

describe('una sola caja', () => {
  it('junta lo del servidor con lo que falta subir de este celular, sin duplicar', () => {
    const servidor = [orden('a', 'susana', 26000, 'efectivo'), orden('b', 'linda', 13000, 'tarjeta')]
    const locales = [orden('b', 'linda', 13000, 'tarjeta'), orden('c', 'linda', 39000, 'efectivo')]
    expect(juntar(servidor, locales).map(o => o.id)).toEqual(['a', 'b', 'c'])
  })
  it('el corte del día suma a todas y desglosa por persona', () => {
    const c = calcularCorte({
      fecha: '2026-12-12', fondo: 50000, efectivoContado: 115000, gastos: [], colaboraciones: [], meta: 40,
      ordenes: [orden('a', 'susana', 26000, 'efectivo'), orden('b', 'linda', 13000, 'tarjeta'), orden('c', 'linda', 39000, 'efectivo')],
    })
    expect(c).toMatchObject({ ventaTotal: 78000, efectivo: 65000, tarjeta: 13000, efectivoAEntregar: 115000, diferencia: 0, comidas: 6 })
    expect(c.desglose.porCajero).toEqual([
      { clave: 'linda', nombre: 'Linda', cantidad: 2, monto: 52000, extra: 39000 },
      { clave: 'susana', nombre: 'Susana', cantidad: 1, monto: 26000, extra: 26000 },
    ])
  })
  it('solo Susana (y Neto de respaldo) cierran', () => {
    expect(puedeCerrarCaja('susana', ['susana', 'neto'])).toBe(true)
    expect(puedeCerrarCaja('linda', ['susana', 'neto'])).toBe(false)
    expect(puedeCerrarCaja(null, ['susana'])).toBe(false)
  })
})
