// Compendio de menús de Doña Concha que sale al final del landing (/donaconcha).
// Para agregar uno, copia un bloque. `enlace` es opcional: sin él la tarjeta
// solo informa. `vigente: false` lo manda a «Menús anteriores».
export type MenuFicha = {
  id: string
  nombre: string
  cuando: string
  texto: string
  platillos?: string[]
  foto?: string
  enlace?: { href: string; texto: string }
  vigente: boolean
}

/** Menú actual de la cocina: sale arriba en el landing. Cámbialo aquí cuando cambie. */
export const HOY = {
  dia: 'Viernes 11 de diciembre',
  horario: 'Comida · 12:00 a 4:30 PM',
  guisos: ['Marlín ranchero', 'Chuleta en salsa verde', 'Bistec ranchero'],
  guarniciones: ['Verduras al vapor', 'Arroz', 'Frijoles'],
  precio: '$130',
  incluye: 'Comida completa · incluye agua de sabor',
  nota: 'Aquí y para llevar',
}

export const MENUS: MenuFicha[] = [
  {
    id: 'navidad-2026',
    nombre: 'Menú navideño',
    cuando: 'Navidad 2026 · sobre pedido',
    texto: 'Paquetes para 10 personas, para tu posada, cena o evento. Los pides en línea y pasas por ellos.',
    platillos: ['Lasaña', 'Pollo coreano', 'Pechuga rellena', 'Short rib glaseado'],
    foto: '/navidad/short-rib.jpg',
    enlace: { href: '/navidad', texto: 'Ver y pedir' },
    vigente: true,
  },
  {
    id: 'comida-del-dia',
    nombre: 'Comida del día',
    cuando: 'Menú actual',
    texto: 'Guisos del día con dos guarniciones a elegir y agua. El menú cambia diario.',
    platillos: HOY.guisos,
    enlace: { href: '#hoy', texto: 'Ver el de hoy' },
    vigente: true,
  },
]
