// Utilidades de estilo que sirven en servidor y en navegador.

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* Botón píldora · Primario (noche), Secundario (borde), Claro (arena) */
export type Variante = 'primario' | 'secundario' | 'claro'

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-noche text-arena border-noche hover:bg-noche/85',
  secundario: 'bg-transparent text-noche border-noche border-[1.5px] hover:bg-noche hover:text-arena',
  claro: 'bg-arena text-noche border-arena hover:bg-caqui hover:border-caqui',
}

export const claseBoton = (v: Variante = 'primario', extra?: string) =>
  cx(
    'etiqueta inline-flex min-h-[48px] items-center justify-center rounded-full border px-7 py-4 text-center whitespace-nowrap transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTES[v],
    extra,
  )
