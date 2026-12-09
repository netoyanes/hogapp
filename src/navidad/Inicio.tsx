// Landing general de Doña Concha (/donaconcha): qué es, dónde está, el menú
// navideño destacado y, al final, el compendio de menús (menus.ts).
import { useEffect, useState } from 'react'
import logoConcha from '../concha/assets/logo-concha.svg'
import logoLettering from '../concha/assets/logo-lettering.svg'
import { llamar } from './api'
import { LOCAL, TEL_HREF, TELEFONO, WHATSAPP, fotoDe, pesos, type MenuDatos, type Paquete } from './datos'
import { MENUS, type MenuFicha } from './menus'
import { Pie } from './partes'

const HORARIO = 'Lunes a sábado · 8:00 a 17:00'
const MAPS = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Constitución 215, Centro Histórico, Mazatlán, Sinaloa')}`
const MAPA = `https://www.google.com/maps?q=${encodeURIComponent('Constitución 215, Centro, Mazatlán, Sinaloa')}&output=embed`
const WA = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hola tía, ¿qué hay de comer hoy?')}`

/** Logo / Doña Concha — Principal (11:2), a escala. No se modifica. */
function Logo({ alto }: { alto: number }) {
  return (
    <span role="img" aria-label="Doña Concha" className="relative block shrink-0" style={{ height: alto, width: alto * (85.872 / 44) }}>
      <span className="absolute inset-[0.09%_25.51%_0_22.65%]"><img alt="" src={logoConcha} className="absolute inset-0 block size-full max-w-none" /></span>
      <span className="absolute inset-[9.07%_-0.01%_8.4%_0]"><img alt="" src={logoLettering} className="absolute inset-0 block size-full max-w-none" /></span>
    </span>
  )
}

function Ficha({ m }: { m: MenuFicha }) {
  return (
    <article className="flex flex-col overflow-clip rounded-[22px] border-2 border-rojo bg-card">
      {m.foto && <img src={m.foto} alt="" loading="lazy" className="block h-[150px] w-full object-cover" />}
      <div className="flex flex-1 flex-col gap-[8px] px-[18px] py-[16px]">
        <p className="etq m-0">{m.cuando}</p>
        <h3 className="m-0 font-titulo text-[20px] font-normal text-rojo uppercase">{m.nombre}</h3>
        <p className="m-0 text-[14px] text-cafe">{m.texto}</p>
        {m.platillos && (
          <ul className="m-0 flex list-none flex-wrap gap-[6px] p-0">
            {m.platillos.map((x) => <li key={x} className="chip px-[10px] py-[5px] text-[12px]">{x}</li>)}
          </ul>
        )}
        {m.enlace && (
          <a href={m.enlace.href} className="boton mt-auto self-start bg-azul px-[20px] py-[11px] text-[14px]">{m.enlace.texto}</a>
        )}
      </div>
    </article>
  )
}

export function Inicio() {
  const [paquetes, setPaquetes] = useState<Paquete[]>([])
  useEffect(() => {
    llamar<MenuDatos>('menu').then(({ ok, datos }) => { if (ok && datos.paquetes) setPaquetes(datos.paquetes) }).catch(() => {})
  }, [])
  const vigentes = MENUS.filter((m) => m.vigente)
  const anteriores = MENUS.filter((m) => !m.vigente)

  return (
    <>
      <header className="contenedor flex items-center justify-between py-[14px]">
        <Logo alto={44} />
        <nav className="flex items-center gap-[18px]">
          <a href="#donde" className="hidden text-[14px] font-bold text-rojo no-underline lg:block">Dónde estamos</a>
          <a href="#menus" className="hidden text-[14px] font-bold text-rojo no-underline lg:block">Menús</a>
          <a href="/navidad" className="boton bg-azul px-[16px] py-[9px] text-[13px]">Menú navideño</a>
        </nav>
      </header>

      <main>
        {/* Portada */}
        <section className="contenedor flex flex-col items-center gap-[14px] pt-[20px] pb-[36px] text-center lg:pt-[40px] lg:pb-[56px]">
          <Logo alto={120} />
          <p className="m-0 font-tia text-[40px] leading-none text-rojo lg:text-[64px]">Como en casa de la tía</p>
          <h1 className="m-0 font-titulo text-[30px] leading-[1.05] font-normal text-rojo uppercase lg:text-[56px]">Cocina económica sinaloense</h1>
          <p className="m-0 max-w-[560px] text-[16px] font-semibold text-cafe lg:text-[18px]">
            Desayunos y comidas del día en el Centro Histórico de Mazatlán. El menú cambia diario.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-[10px]">
            <a href="#donde" className="boton bg-azul px-[24px] py-[14px] text-[15px]">Cómo llegar</a>
            <a href={WA} target="_blank" rel="noopener noreferrer" className="chip px-[20px] py-[13px] text-[15px]">¿Qué hay hoy?</a>
          </div>
        </section>

        {/* Menú navideño destacado */}
        <section aria-labelledby="t-navidad" className="bg-rojo">
          <div className="contenedor flex flex-col gap-[18px] py-[32px] lg:py-[48px]">
            <div className="flex flex-col gap-[6px] lg:flex-row lg:items-end lg:justify-between">
              <div className="flex flex-col gap-[4px]">
                <p className="m-0 font-tia text-[34px] leading-none text-canvas lg:text-[44px]">La cena la pone la tía</p>
                <h2 id="t-navidad" className="m-0 font-titulo text-[28px] font-normal text-card uppercase lg:text-[40px]">Menú navideño</h2>
                <p className="m-0 text-[15px] font-semibold text-card">Paquetes para 10 personas. Pide en línea y recoge en el local.</p>
              </div>
              <a href="/navidad" className="boton mt-[8px] self-start bg-azul px-[26px] py-[15px] text-[16px] lg:mt-0 lg:self-auto">Hacer mi pedido</a>
            </div>
            {paquetes.length > 0 && (
              <ul className="m-0 grid list-none grid-cols-2 gap-[12px] p-0 lg:grid-cols-4 lg:gap-[18px]">
                {paquetes.map((p) => {
                  const foto = fotoDe(p)
                  return (
                    <li key={p.id}>
                      <a href="/navidad" className="flex h-full flex-col overflow-clip rounded-[18px] bg-card no-underline">
                        {foto && <img src={foto} alt="" loading="lazy" className="block h-[110px] w-full object-cover lg:h-[150px]" />}
                        <span className="flex flex-1 flex-col gap-[2px] px-[12px] py-[10px]">
                          <span className="font-titulo text-[14px] text-rojo uppercase lg:text-[17px]">{p.nombre}</span>
                          <span className="font-titulo text-[18px] text-azul lg:text-[22px]">{pesos(p.precio_centavos)}</span>
                          <span className="text-[11px] font-black tracking-[0.6px] text-cafe uppercase">{p.agotado ? 'Agotado' : `Pídelo ${p.horas_anticipacion} h antes`}</span>
                        </span>
                      </a>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Qué es */}
        <section aria-labelledby="t-que" className="contenedor flex flex-col gap-[18px] py-[36px] lg:flex-row lg:items-center lg:gap-[56px] lg:py-[64px]">
          <img src="/navidad/pollo-coreano.jpg" alt="" loading="lazy" className="block h-[220px] w-full rounded-[28px] border-[3px] border-rojo object-cover lg:h-[380px] lg:w-[520px]" />
          <div className="flex flex-col gap-[12px]">
            <h2 id="t-que" className="seccion">QUÉ ES DOÑA CONCHA</h2>
            <p className="m-0 font-titulo text-[24px] leading-[1.1] text-rojo uppercase lg:text-[34px]">La cocina económica del Centro</p>
            <p className="m-0 max-w-[520px] text-[16px] text-cafe">
              Somos una cocina económica tradicional sinaloense: desayunos y comidas del día, hechos como en casa.
              Aquí la tía cocina distinto cada día, así que el menú cambia diario.
            </p>
            <p className="m-0 max-w-[520px] text-[16px] text-cafe">
              Estamos en la casa de Perla Escondida, en Constitución 215. Pasa a comer, mijo, o llévatelo.
            </p>
          </div>
        </section>

        {/* Dónde estamos */}
        <section id="donde" aria-labelledby="t-donde" className="bg-card">
          <div className="contenedor flex flex-col gap-[20px] py-[36px] lg:flex-row lg:gap-[56px] lg:py-[56px]">
            <div className="flex flex-col gap-[14px] lg:w-[420px] lg:shrink-0">
              <h2 id="t-donde" className="seccion">DÓNDE ESTAMOS</h2>
              <p className="m-0 font-titulo text-[24px] leading-[1.1] text-rojo uppercase lg:text-[30px]">Constitución 215, Centro Histórico</p>
              <dl className="m-0 flex flex-col gap-[10px] text-[15px]">
                <div><dt className="etq">Dirección</dt><dd className="m-0 font-semibold text-cafe">{LOCAL}, Sinaloa</dd></div>
                <div><dt className="etq">Horario</dt><dd className="m-0 font-semibold text-cafe">{HORARIO}</dd></div>
                <div><dt className="etq">Teléfono y WhatsApp</dt><dd className="m-0"><a href={TEL_HREF} className="font-titulo text-[22px] text-azul no-underline">{TELEFONO}</a></dd></div>
              </dl>
              <div className="flex flex-wrap gap-[10px]">
                <a href={MAPS} target="_blank" rel="noopener noreferrer" className="boton bg-azul px-[22px] py-[13px] text-[15px]">Abrir en Maps</a>
                <a href={WA} target="_blank" rel="noopener noreferrer" className="chip px-[18px] py-[12px] text-[15px]">Escribir por WhatsApp</a>
              </div>
            </div>
            <iframe title="Mapa: Doña Concha, Constitución 215, Centro, Mazatlán" src={MAPA} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
              className="block h-[280px] w-full rounded-[22px] border-2 border-rojo lg:h-[360px]" />
          </div>
        </section>

        {/* Compendio de menús */}
        <section id="menus" aria-labelledby="t-menus" className="contenedor flex flex-col gap-[16px] py-[36px] lg:py-[56px]">
          <div className="flex flex-col gap-[2px]">
            <h2 id="t-menus" className="seccion">NUESTROS MENÚS</h2>
            <p className="m-0 text-[13px] font-semibold text-cafe">Lo que estamos sirviendo y lo que hemos servido.</p>
          </div>
          <div className="grid gap-[16px] lg:grid-cols-3 lg:gap-[20px]">
            {vigentes.map((m) => <Ficha key={m.id} m={m} />)}
          </div>
          {anteriores.length > 0 && (
            <>
              <h3 className="seccion mt-[12px]">MENÚS ANTERIORES</h3>
              <div className="grid gap-[16px] lg:grid-cols-3 lg:gap-[20px]">
                {anteriores.map((m) => <Ficha key={m.id} m={m} />)}
              </div>
            </>
          )}
        </section>
      </main>
      <Pie />
    </>
  )
}
