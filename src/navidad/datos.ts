// Tipos, formato y reglas de fecha del menú navideño. Las fechas y horas son
// texto "ingenuo" en hora de Mazatlán, igual que en el servidor.
export const TELEFONO = '669 240 4546'
export const TEL_HREF = 'tel:+526692404546'
export const WHATSAPP = '526692404546'
export const LOCAL = 'Constitución 215, Col. Centro, Mazatlán'

export type Paquete = {
  id: string; nombre: string; descripcion: string; precio_centavos: number; guarniciones_n: number
  horas_anticipacion: number; agotado: boolean; foto_url: string | null
}
export type Guarnicion = { id: string; nombre: string; corto: string }
export type Ajustes = {
  pedidos_abiertos: boolean; anticipo_pct: number; hora_desde: string | null; hora_hasta: string | null
  fecha_primera: string | null; fecha_ultima: string | null; fechas_cerradas: string[]; aviso: string | null
  spei_banco?: string | null; spei_titular?: string | null; spei_clabe?: string | null
}
export type MenuDatos = { paquetes: Paquete[]; guarniciones: Guarnicion[]; ajustes: Ajustes; llenos: string[]; ahora: string; tarjeta: boolean }
export type Linea = { uid: string; paquete: string; cantidad: number; guarniciones: string[] }
export type ItemPedido = { paquete: string; nombre: string; cantidad: number; precio_centavos: number; guarniciones: string[]; guarniciones_corto: string[] }
export type PedidoPublico = {
  folio: string; estado: string; items: ItemPedido[]; fecha: string; hora: string; nombre: string
  total_centavos: number; anticipo_centavos: number; pagado_centavos: number; forma_anticipo: 'tarjeta' | 'efectivo' | 'transferencia'
}

export const pesos = (centavos: number) => '$' + (centavos / 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** "2026-12-24" → "Jue 24 de dic" */
export function fechaCorta(f: string): string {
  const d = new Date(f + 'T00:00:00Z')
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`
}
/** "14:00" → "2:00 PM" */
export function horaCorta(h: string): string {
  const [H, M] = h.split(':').map(Number)
  return `${H % 12 || 12}:${String(M).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`
}
/** "Puré y macarrones" */
export const unir = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1].toLowerCase()}` : (xs[0] ?? ''))

const ms = (iso: string) => Date.parse(iso + ':00Z')
const iso = (t: number) => new Date(t).toISOString().slice(0, 16)

/** Horas de anticipación del pedido: manda el paquete que más pide. */
export const horasPedido = (lineas: Linea[], paquetes: Paquete[]) =>
  lineas.reduce((h, l) => Math.max(h, paquetes.find((p) => p.id === l.paquete)?.horas_anticipacion ?? 0), 0)

/** Primer momento en que se puede recoger: "AAAA-MM-DDTHH:mm" en Mazatlán. */
export const primeraEntrega = (ahora: string, horas: number) => iso(ms(ahora) + horas * 3_600_000)

/** Mensaje de error de fecha/hora, o null si se puede. Mismas reglas que el servidor. */
export function revisarEntrega(fecha: string, hora: string, m: MenuDatos, ahora: string, horas: number): string | null {
  if (!fecha) return 'Elige el día que lo necesitas.'
  const a = m.ajustes
  if (a.fecha_primera && fecha < a.fecha_primera) return `Empezamos a entregar el ${fechaCorta(a.fecha_primera).toLowerCase()}.`
  if (a.fecha_ultima && fecha > a.fecha_ultima) return `El último día de entrega es el ${fechaCorta(a.fecha_ultima).toLowerCase()}.`
  if (a.fechas_cerradas.includes(fecha)) return 'Ese día no entregamos, mijo. Elige otro.'
  if (m.llenos.includes(fecha)) return 'Ese día ya estamos llenos, mijo. Elige otro.'
  if (!hora) return 'Elige la hora en que pasas.'
  if ((a.hora_desde && hora < a.hora_desde.slice(0, 5)) || (a.hora_hasta && hora > a.hora_hasta.slice(0, 5)))
    return `Entregamos de ${horaCorta((a.hora_desde ?? '00:00').slice(0, 5))} a ${horaCorta((a.hora_hasta ?? '23:59').slice(0, 5))}.`
  const primera = primeraEntrega(ahora, horas)
  if (`${fecha}T${hora}` < primera)
    return `Este pedido se hace con ${horas} horas de anticipación. Lo más pronto: ${fechaCorta(primera.slice(0, 10)).toLowerCase()}, ${horaCorta(primera.slice(11))}.`
  return null
}

export const totalLineas = (lineas: Linea[], paquetes: Paquete[]) =>
  lineas.reduce((s, l) => s + l.cantidad * (paquetes.find((p) => p.id === l.paquete)?.precio_centavos ?? 0), 0)
export const cuantos = (lineas: Linea[]) => lineas.reduce((s, l) => s + l.cantidad, 0)

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Hora de Mazatlán ahora: la del servidor al cargar más lo que lleva abierta la página. */
export const reloj = (ahoraServidor: string, t0: number) => iso(ms(ahoraServidor) + Date.now() - t0)

/** Fotos de casa por paquete. Las pisa la URL que se ponga en HOG APP (foto_url). */
const FOTOS: Record<string, string> = {
  lasana: '/navidad/lasana.jpg',
  'pollo-coreano': '/navidad/pollo-coreano.jpg',
  'pechuga-rellena': '/navidad/pechuga-rellena.jpg',
  'short-rib': '/navidad/short-rib.jpg',
}
export const fotoDe = (p: Paquete): string | null => p.foto_url || FOTOS[p.id] || null

export type Spei = { banco: string | null; titular: string | null; clabe: string }
