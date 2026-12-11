import { describe, expect, it } from 'vitest'
import { ajustarCargos, agregarComida, COMIDA_DIA, COMIDA_ESPECIAL, nuevaOrden } from './util'
import { aplicado, totales } from './logic'
import { catalogoDemo } from './seed'

const cat = catalogoDemo('2026-12-11')
const comida = cat.turnos[0]
const d = (id: string) => cat.descuentos.find(x => x.id === id)!

function orden(servicio: 'aqui' | 'llevar' | 'domicilio') {
  let o = nuevaOrden('2026-12-11', 'comida', 't')
  let r = agregarComida(o.renglones, COMIDA_DIA, 'Comida del día', 13000)
  r = agregarComida(r, COMIDA_DIA, 'Comida del día', 13000)
  r = agregarComida(r, COMIDA_ESPECIAL, 'Pozole', 17500)
  o = { ...o, renglones: r, servicio }
  return ajustarCargos(o, cat.config)
}

describe('cargos por servicio', () => {
  it('aquí: sin cargos', () => {
    const o = orden('aqui')
    expect(totales(o.renglones, null, comida).total).toBe(43500)
  })
  it('para llevar: $20 por cada comida (3 comidas = $60)', () => {
    const o = orden('llevar')
    const cargo = o.renglones.find(r => r.platilloId === 'cargo-llevar')!
    expect([cargo.cantidad, cargo.precioUnit]).toEqual([3, 2000])
    expect(totales(o.renglones, null, comida).total).toBe(43500 + 6000)
  })
  it('a domicilio: $70 por orden', () => {
    const o = orden('domicilio')
    expect(o.costoEnvio).toBe(7000)
    expect(totales(o.renglones, null, comida).total).toBe(43500 + 7000)
  })
  it('al cambiar de servicio se quitan los cargos anteriores', () => {
    const o = ajustarCargos({ ...orden('llevar'), servicio: 'aqui' }, cat.config)
    expect(o.renglones.some(r => r.platilloId.startsWith('cargo-'))).toBe(false)
  })
  it('el convenio no descuenta los desechables; los cargos no cuentan como comidas ni sellos', () => {
    const o = orden('llevar')
    const t = totales(o.renglones, aplicado(d('petroil')), comida, d('petroil'))
    expect(t.descuento).toBe(4350)            // 10 % de $435, no de $495
    expect(t.sellos).toBe(3)
  })
  it('sin cobro: todo en cero', () => {
    const o = orden('domicilio')
    expect(totales(o.renglones, aplicado(d('cortesia')), comida).total).toBe(0)
  })
})
