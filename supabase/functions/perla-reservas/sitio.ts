// ─────────────────────────────────────────────────────────────────────────────
// Perla Escondida · archivo ÚNICO de configuración
//
// Aquí viven habitaciones, precios, textos y datos de contacto. Lo usan el
// landing (/perla en HOG APP) y la edge function perla-reservas, que cobra
// con estas tarifas. Edita este archivo y:
//   · el landing se actualiza solo al hacer merge a main (Vercel);
//   · si cambiaste PRECIOS o habitaciones, vuelve a desplegar la función:
//       npx supabase functions deploy perla-reservas --no-verify-jwt
//
// PENDIENTES: todo valor envuelto en `pendiente('…')` se muestra en el sitio
// con un marcador visible "Pendiente". Cuando tengas el dato real, cámbialo
// por un texto normal:   pendiente('15:00')  →  '15:00'
//
// El precio que se cobra en BanxPay se calcula en el servidor con
// `tarifaMXN` de este archivo. Lo que mande el navegador no cuenta.
// ─────────────────────────────────────────────────────────────────────────────

/** Un texto que todavía no está confirmado. Se pinta con marcador visible. */
export type Pendiente = { pendiente: string }
/** Texto confirmado o pendiente. */
export type Dato = string | Pendiente

export const pendiente = (valor: string): Pendiente => ({ pendiente: valor })
export const esPendiente = (d: Dato): d is Pendiente => typeof d !== 'string'
/** Texto plano de un dato (para correos, BanxPay, metadatos, SEO). */
export const texto = (d: Dato): string => (typeof d === 'string' ? d : d.pendiente)

export type Foto = {
  /** Nombre del archivo (sin extensión) en src/perla/fotos/ — .jpg, .jpeg,
   *  .png o .webp. Si todavía no existe, se ve el contenedor yute. */
  src?: string
  /** Texto alternativo (obligatorio cuando haya foto). */
  alt: string
  /** Etiqueta que se ve mientras no hay foto. */
  etiqueta: string
}

export type HabitacionId = 'privada' | 'doble'

export type Habitacion = {
  id: HabitacionId
  numero: string
  nombre: Dato
  /** Línea de detalles corta: camas · baño · capacidad. */
  detalles: string[]
  /** Segunda línea: extras. */
  extras: Dato
  /** Tarifa por noche en pesos mexicanos (MXN). La cobra el servidor. */
  tarifaMXN: number
  maxHuespedes: number
  foto: Foto
}

export const sitio = {
  nombre: 'Perla Escondida',
  lema: 'Bed, breakfast y mucho más',
  /** Dirección pública del landing (SEO y enlaces). */
  url: 'https://hogapp-smoky.vercel.app/perla',
  idioma: 'es-MX',
  moneda: 'MXN',
  zonaHoraria: 'America/Mazatlan',

  seo: {
    titulo: 'Perla Escondida · Hotel boutique en el Centro Histórico de Mazatlán',
    descripcion:
      'Dos cuartos privados en una casa color arena en Constitución 215, Centro Histórico de Mazatlán. Todo en planta baja, con cocina sinaloense y la barra wellness Don Cacao bajo el mismo techo. Reserva directo y paga en línea.',
  },

  direccion: {
    calle: 'Constitución 215',
    colonia: 'Centro Histórico',
    ciudad: 'Mazatlán',
    estado: 'Sinaloa',
    cp: pendiente('82000') as Dato,
    pais: 'MX',
    /** Coordenadas aproximadas para datos estructurados. Ajusta si hace falta. */
    geo: { lat: 23.1999, lng: -106.4224 },
    /** Búsqueda para el mapa y el botón "Abrir en Maps". */
    consultaMaps: 'Constitución 215, Centro Histórico, Mazatlán, Sinaloa',
    /** Referencias de distancia (sección Cómo llegar). */
    referencias: [
      pendiente('A 5 min caminando de la Plazuela Machado'),
      pendiente('A 10 min caminando del malecón'),
      pendiente('A 30 min en auto del aeropuerto'),
    ] as Dato[],
  },

  contacto: {
    /** Solo dígitos con lada de país, para el enlace wa.me */
    whatsapp: pendiente('526690000000') as Dato,
    whatsappVisible: pendiente('+52 669 000 0000') as Dato,
    correo: pendiente('hola@perlaescondida.mx') as Dato,
    instagram: pendiente('perlaescondida') as Dato,
  },

  estancia: {
    checkIn: '15:00' as Dato,
    checkOut: '12:00' as Dato,
    incluye: [
      'Wifi',
      'Aire acondicionado',
      'Toallas y blancos',
      'Agua y café',
    ] as Dato[],
    cancelacion: pendiente(
      'Reembolso completo si cancelas 7 días o más antes de tu llegada. Después de eso no hay reembolso.',
    ) as Dato,
    impuestos: pendiente('Precios en MXN con impuestos incluidos (IVA e ISH).') as Dato,
    /** Reglas del calendario. */
    nochesMinimas: 1,
    nochesMaximas: 30,
    mesesAdelante: 12,
    /** Minutos que se apartan las fechas mientras la persona paga en BanxPay. */
    minutosApartado: 30,
  },

  habitaciones: [
    {
      id: 'privada',
      numero: 'Habitación 01',
      nombre: pendiente('Cuarto Perla'),
      detalles: ['Una cama matrimonial', 'Baño privado', 'Hasta 2 personas'],
      extras: 'Aire acondicionado · Wifi',
      tarifaMXN: 1600,
      maxHuespedes: 2,
      foto: {
        src: 'habitacion-privada',
        alt: 'Recámara con cama matrimonial, cabecera de lino, lámparas de palma y escritorio',
        etiqueta: 'Foto · habitación con baño privado',
      },
    },
    {
      id: 'doble',
      numero: 'Habitación 02',
      nombre: pendiente('Cuarto Concha'),
      detalles: ['Dos camas matrimoniales', 'Baño externo compartido con las áreas comunes', 'Hasta 4 personas'],
      extras: 'Aire acondicionado · Wifi',
      tarifaMXN: 1400,
      maxHuespedes: 4,
      foto: { src: 'habitacion-doble', alt: 'Habitación doble con dos camas matrimoniales', etiqueta: 'Foto · habitación doble' },
    },
  ] satisfies Habitacion[] as Habitacion[],

  textos: {
    nav: {
      enlaces: [
        { href: '#habitaciones', texto: 'Habitaciones' },
        { href: '#comer-y-beber', texto: 'Comer y beber' },
        { href: '#como-llegar', texto: 'Cómo llegar' },
      ],
      boton: 'Reservar',
    },
    hero: {
      sello: 'Hotel boutique · Centro Histórico de Mazatlán',
      selloMovil: 'Hotel boutique · Mazatlán',
      titulo: 'Lo bueno está adentro',
      texto: 'Dos cuartos privados en una casa color arena. Bajo el mismo techo, cocina sinaloense y la barra wellness Don Cacao.',
      botonPrimario: 'Reservar',
      botonSecundario: 'Ver habitaciones',
      foto: {
        src: 'casa',
        alt: 'Toallas enrolladas junto al patio y la sala con lámpara de palma de Perla Escondida',
        etiqueta: 'Foto · fachada o cuarto principal',
      } as Foto,
    },
    datos: [
      { numero: '02', etiqueta: 'Habitaciones privadas' },
      { numero: '01', etiqueta: 'Cocina sinaloense' },
      { numero: '01', etiqueta: 'Barra wellness Don Cacao' },
      { numero: '215', etiqueta: 'Constitución, Centro Histórico' },
    ],
    habitaciones: {
      etiqueta: 'Habitaciones',
      titulo: 'Dos cuartos. Una casa.',
      texto: 'Cada cuarto es privado y tiene su propio carácter. Reservas directo con nosotros, sin intermediarios.',
      incluyeTitulo: 'Tu estancia incluye',
    },
    adentro: {
      etiqueta: 'Adentro de la casa',
      titulo: 'Sal a desayunar. O por un licuado.',
      texto: 'Todo está en planta baja: tu cuarto y, a unos pasos, dos negocios abiertos a huéspedes y vecinos.',
      proximamente: 'Segunda planta en verano de 2027. Barra de ostiones y más camas, bajo el mismo techo.',
    },
    negocios: {
      concha: {
        etiqueta: 'Cocina',
        nombre: 'Doña Concha',
        subtitulo: 'Cocina económica tradicional sinaloense',
        texto: 'Desayunos y comidas del día, como en casa. El menú cambia diario.',
        horario: pendiente('Lunes a sábado · 8:00 a 17:00') as Dato,
        foto: { src: 'comedor', alt: 'Mesa larga con sillas tejidas frente a la barra', etiqueta: 'Foto · plato del día' } as Foto,
      },
      wellness: {
        etiqueta: 'Barra wellness',
        nombre: 'Don Cacao',
        subtitulo: 'Licuados y superfoods',
        texto: 'Licuados, jugos y bowls para empezar el día o bajar el calor.',
        horario: pendiente('Todos los días · 8:00 a 14:00') as Dato,
        foto: { src: 'wellness', alt: 'Huéspedes y vecinos en la barra de Don Cacao, con la mesa larga y café servido', etiqueta: 'Foto · Don Cacao' } as Foto,
      },
    },
    ubicacion: { etiqueta: 'Cómo llegar', boton: 'Abrir en Maps' },
    reservar: {
      etiqueta: 'Reservar',
      titulo: 'Reserva directo con nosotros',
      pasos: [
        'Elige tu cuarto y tus fechas.',
        'Paga en línea con tarjeta, seguro con BanxPay.',
        'Llegas. Ya hay café.',
      ],
      boton: 'Elegir fechas',
    },
  },
} as const

export const habitacionPorId = (id: string): Habitacion | undefined =>
  sitio.habitaciones.find((h) => h.id === id)

export const enlaceWhatsApp = (mensaje?: string) => {
  const num = texto(sitio.contacto.whatsapp).replace(/\D/g, '')
  return `https://wa.me/${num}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`
}

export const enlaceMaps = () =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sitio.direccion.consultaMaps)}`

export const formatoMXN = (pesos: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(pesos)
