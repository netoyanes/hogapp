// Piezas compartidas de las tres pantallas.
import type { ReactNode } from 'react'
import logoConcha from '../concha/assets/logo-concha.svg'
import logoLettering from '../concha/assets/logo-lettering.svg'
import { LOCAL, TEL_HREF, TELEFONO } from './datos'

/** Logo / Doña Concha — Principal (11:2). No se modifica. */
export function Logo({ onClick }: { onClick: () => void }) {
  return (
    <a href="/navidad" onClick={(e) => { e.preventDefault(); onClick() }} aria-label="Doña Concha, menú navideño" className="relative block h-[44px] w-[85.872px] shrink-0">
      <span className="absolute inset-[0.09%_25.51%_0_22.65%]"><img alt="" src={logoConcha} className="absolute inset-0 block size-full max-w-none" /></span>
      <span className="absolute inset-[9.07%_-0.01%_8.4%_0]"><img alt="" src={logoLettering} className="absolute inset-0 block size-full max-w-none" /></span>
    </a>
  )
}

export function Encabezado({ alInicio, children }: { alInicio: () => void; children: ReactNode }) {
  return (
    <header className="contenedor flex items-center justify-between py-[14px]">
      <Logo onClick={alInicio} />
      {children}
    </header>
  )
}

export function Pie() {
  return (
    <footer className="bg-rojo">
      <div className="contenedor flex flex-col items-center gap-[6px] py-[28px] text-center">
        <p className="m-0 text-[11px] font-black tracking-[0.88px] text-canvas">PEDIDOS POR TELÉFONO O WHATSAPP</p>
        <a href={TEL_HREF} className="font-titulo text-[26px] text-card no-underline">{TELEFONO}</a>
        <p className="m-0 text-[13px] font-semibold text-card">{LOCAL}</p>
      </div>
    </footer>
  )
}
