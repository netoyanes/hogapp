import { esPendiente, type Dato, type Foto as FotoT } from '../../supabase/functions/perla-reservas/sitio'

import { cx } from './estilos'

/* ── Dato con marcador visible de "Pendiente" ────────────────────────────── */
export function D({ v }: { v: Dato }) {
  if (!esPendiente(v)) return <>{v}</>
  return (
    <span
      className="rounded-[2px] outline-1 outline-offset-2 outline-current outline-dashed"
      title="Dato pendiente de confirmar: edítalo en supabase/functions/perla-reservas/sitio.ts"
    >
      {v.pendiente}
      <span className="etiqueta ml-1.5 inline-block rounded-[2px] bg-sol px-1 align-middle text-[9px]! leading-[1.5]! text-noche">
        Pendiente
      </span>
    </span>
  )
}

/* ── Foto: imagen de src/perla/fotos/ o contenedor yute con etiqueta ───── */
// Vite empaqueta las fotos que existan en src/perla/fotos/ (jpg, jpeg, png,
// webp). Si el archivo aún no está, se ve el contenedor yute: así puedes
// declarar la foto en sitio.ts antes de subirla.
const FOTOS = import.meta.glob<string>('./fotos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', {
  eager: true,
  query: '?url',
  import: 'default',
})
const urlFoto = (nombre?: string): string | undefined => {
  if (!nombre) return undefined
  const k = Object.keys(FOTOS).find((ruta) => ruta.replace(/^\.\/fotos\//, '').replace(/\.[^.]+$/, '') === nombre)
  return k ? FOTOS[k] : undefined
}

export function Foto({
  foto,
  className,
  prioridad = false,
  fondo = 'bg-yute',
}: {
  foto: FotoT
  className?: string
  prioridad?: boolean
  fondo?: string
}) {
  const url = urlFoto(foto.src)
  if (url) {
    return (
      <div className={cx('relative overflow-hidden', fondo, className)}>
        <img
          src={url}
          alt={foto.alt}
          loading={prioridad ? 'eager' : 'lazy'}
          fetchPriority={prioridad ? 'high' : 'auto'}
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      </div>
    )
  }
  return (
    <div
      role="img"
      aria-label={`${foto.alt} (foto pendiente)`}
      className={cx('flex flex-col justify-end overflow-hidden p-4', fondo, className)}
    >
      <p className="etiqueta" aria-hidden="true">
        {foto.etiqueta}
      </p>
    </div>
  )
}
