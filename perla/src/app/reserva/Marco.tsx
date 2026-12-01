import Image from 'next/image'
import type { ReactNode } from 'react'
import { sitio } from '@/config/sitio'

/** Marco sencillo para las páginas de regreso de Stripe. */
export function Marco({ fondo = 'bg-caqui', children }: { fondo?: string; children: ReactNode }) {
  return (
    <>
      <header className="contenedor py-[14px] lg:py-[22px]">
        <a href="/" aria-label={`${sitio.nombre}, inicio`}>
          <Image src="/marca/logo-horizontal.svg" alt="" width={210} height={23.53} className="h-[16.8px] w-[150px] lg:h-[23.53px] lg:w-[210px]" />
        </a>
      </header>
      <main className={fondo}>
        <div className="contenedor flex min-h-[70dvh] flex-col items-start justify-center gap-6 py-14 lg:py-28">{children}</div>
      </main>
    </>
  )
}
