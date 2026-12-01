// Fechas como texto 'AAAA-MM-DD' (sin hora ni zona) para que entrada/salida
// signifiquen lo mismo en el navegador, el servidor y la base de datos.
// Las noches de una estancia son [entrada, salida): la salida no se cobra.

export type ISO = string

const RE_ISO = /^\d{4}-\d{2}-\d{2}$/

export function esISO(s: unknown): s is ISO {
  if (typeof s !== 'string' || !RE_ISO.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const aUTC = (s: ISO) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
const deUTC = (ms: number): ISO => new Date(ms).toISOString().slice(0, 10)

export function sumarDias(s: ISO, dias: number): ISO {
  return deUTC(aUTC(s) + dias * 86_400_000)
}

export function sumarMeses(s: ISO, meses: number): ISO {
  const d = new Date(aUTC(s))
  d.setUTCMonth(d.getUTCMonth() + meses)
  return deUTC(d.getTime())
}

export function noches(entrada: ISO, salida: ISO): number {
  return Math.round((aUTC(salida) - aUTC(entrada)) / 86_400_000)
}

/** Cada noche cobrada entre entrada (incluida) y salida (excluida). */
export function nochesEntre(entrada: ISO, salida: ISO): ISO[] {
  const n = noches(entrada, salida)
  return Array.from({ length: Math.max(0, n) }, (_, i) => sumarDias(entrada, i))
}

/** Hoy en Mazatlán (u otra zona), como 'AAAA-MM-DD'. */
export function hoyEn(zona = 'America/Mazatlan', ahora = new Date()): ISO {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora)
}

/** Día de la semana 0=domingo … 6=sábado. */
export function diaSemana(s: ISO): number {
  return new Date(aUTC(s)).getUTCDay()
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

export const nombreMes = (m: number) => MESES[m]
export const nombreDia = (s: ISO) => DIAS[diaSemana(s)]

/** "vie 4 dic 2026" */
export function fechaCorta(s: ISO): string {
  return `${DIAS_CORTOS[diaSemana(s)]} ${+s.slice(8, 10)} ${MESES[+s.slice(5, 7) - 1].slice(0, 3)} ${s.slice(0, 4)}`
}

/** "viernes 4 de diciembre de 2026" */
export function fechaLarga(s: ISO): string {
  return `${nombreDia(s)} ${+s.slice(8, 10)} de ${MESES[+s.slice(5, 7) - 1]} de ${s.slice(0, 4)}`
}

export type ErrorRango =
  | 'fechas_invalidas'
  | 'salida_antes_de_entrada'
  | 'entrada_en_pasado'
  | 'muy_adelante'
  | 'muy_pocas_noches'
  | 'demasiadas_noches'
  | 'fechas_ocupadas'

export const MENSAJES_ERROR: Record<ErrorRango, string> = {
  fechas_invalidas: 'Elige una fecha de entrada y una de salida.',
  salida_antes_de_entrada: 'La salida tiene que ser después de la entrada.',
  entrada_en_pasado: 'La fecha de entrada ya pasó.',
  muy_adelante: 'Todavía no abrimos reservas para esas fechas.',
  muy_pocas_noches: 'La estancia es demasiado corta.',
  demasiadas_noches: 'Para estancias tan largas, escríbenos directo.',
  fechas_ocupadas: 'Alguna de esas noches ya está ocupada. Elige otras fechas.',
}

export type ReglasRango = {
  hoy: ISO
  nochesMinimas: number
  nochesMaximas: number
  mesesAdelante: number
  ocupadas?: ReadonlySet<ISO>
}

/** Valida un rango con las mismas reglas en navegador y servidor. */
export function validarRango(entrada: unknown, salida: unknown, r: ReglasRango): ErrorRango | null {
  if (!esISO(entrada) || !esISO(salida)) return 'fechas_invalidas'
  const n = noches(entrada, salida)
  if (n <= 0) return 'salida_antes_de_entrada'
  if (entrada < r.hoy) return 'entrada_en_pasado'
  if (entrada > sumarMeses(r.hoy, r.mesesAdelante)) return 'muy_adelante'
  if (n < r.nochesMinimas) return 'muy_pocas_noches'
  if (n > r.nochesMaximas) return 'demasiadas_noches'
  if (r.ocupadas && nochesEntre(entrada, salida).some((d) => r.ocupadas!.has(d))) return 'fechas_ocupadas'
  return null
}
