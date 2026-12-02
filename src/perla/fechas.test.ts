import { describe, expect, it } from 'vitest'
import { esISO, fechaCorta, hoyEn, noches, nochesEntre, sumarDias, validarRango } from '../../supabase/functions/perla-reservas/fechas'

const reglas = { hoy: '2026-12-01', nochesMinimas: 1, nochesMaximas: 30, mesesAdelante: 12 }

describe('fechas', () => {
  it('valida el formato AAAA-MM-DD', () => {
    expect(esISO('2026-12-31')).toBe(true)
    expect(esISO('2026-02-30')).toBe(false)
    expect(esISO('2026-1-01')).toBe(false)
    expect(esISO(20261201)).toBe(false)
  })

  it('cuenta noches y cruza meses y años', () => {
    expect(noches('2026-12-30', '2027-01-02')).toBe(3)
    expect(nochesEntre('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01'])
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('formatea en español', () => {
    expect(fechaCorta('2026-12-04')).toBe('vie 4 dic 2026')
  })

  it('calcula hoy en Mazatlán (UTC-7)', () => {
    // 2 dic 05:00 UTC = 1 dic 22:00 en Mazatlán
    expect(hoyEn('America/Mazatlan', new Date('2026-12-02T05:00:00Z'))).toBe('2026-12-01')
  })

  it('aplica las reglas del rango', () => {
    expect(validarRango('2026-12-05', '2026-12-07', reglas)).toBeNull()
    expect(validarRango('2026-12-07', '2026-12-05', reglas)).toBe('salida_antes_de_entrada')
    expect(validarRango('2026-11-30', '2026-12-02', reglas)).toBe('entrada_en_pasado')
    expect(validarRango('2028-01-01', '2028-01-02', reglas)).toBe('muy_adelante')
    expect(validarRango('2026-12-05', '2027-01-20', reglas)).toBe('demasiadas_noches')
    expect(validarRango('x', '2026-12-02', reglas)).toBe('fechas_invalidas')
  })

  it('la salida puede caer en un día ocupado; las noches no', () => {
    const ocupadas = new Set(['2026-12-07'])
    expect(validarRango('2026-12-05', '2026-12-07', { ...reglas, ocupadas })).toBeNull()
    expect(validarRango('2026-12-05', '2026-12-08', { ...reglas, ocupadas })).toBe('fechas_ocupadas')
  })
})
