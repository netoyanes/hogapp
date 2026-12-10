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
  guisos: ['Marlín ranchero', 'Pollo oriental', 'Bistec con papas'],
  incluye: ['2 guarniciones a elegir', 'Verduras al vapor', 'Arrocito', 'Agua'],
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
