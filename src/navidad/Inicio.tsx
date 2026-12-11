// Landing general de Doña Concha (/donaconcha): qué es, dónde está, el menú
// navideño destacado y, al final, el compendio de menús (menus.ts).
import { useEffect, useState } from 'react'
import logoConcha from '../concha/assets/logo-concha.svg'
import logoLettering from '../concha/assets/logo-lettering.svg'
import { llamar } from './api'
import { LOCAL, TEL_HREF, TELEFONO, WHATSAPP, fotoDe, pesos, type MenuDatos, type Paquete } from './datos'
import { HOY, MENUS, type MenuFicha } from './menus'
import { Pie } from './partes'

const HORARIO = 'Lunes a sábado · 8:00 a 17:00'
const MAPS = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Constitución 215, Centro Histórico, Mazatlán, Sinaloa')}`
const MAPA = `https://www.google.com/maps?q=${encodeURIComponent('Constitución 215, Centro, Mazatlán, Sinaloa')}&output=embed`
const WA = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hola tía, ¿qué hay de comer hoy?')}`
const WA_PEDIR = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hola tía, quiero pedir comida. Vi que hoy hay ' + HOY.guisos.join(', ').toLowerCase() + '.')}`

function IconoWA() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
      <path d="M19.05 4.91A9.82 9.82 0 0 0 12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.45 9.9-9.91 0-2.65-1.03-5.14-2.9-7.01Zm-7.01 15.24h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.25-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.82c0 4.54-3.7 8.23-8.23 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.11-.22-.17-.47-.29Z" />
    </svg>
  )
}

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
          <a href="#hoy" className="hidden text-[14px] font-bold text-rojo no-underline lg:block">Menú de hoy</a>
          <a href="#menus" className="hidden text-[14px] font-bold text-rojo no-underline lg:block">Menús</a>
          <a href="/navidad" className="boton bg-azul px-[16px] py-[9px] text-[13px]">Menú navideño</a>
        </nav>
      </header>

      <main>
        {/* Portada */}
        <section className="relative overflow-clip">
          <div className="contenedor flex flex-col items-center gap-[16px] pt-[18px] pb-[30px] text-center lg:flex-row lg:items-center lg:gap-[40px] lg:pt-[36px] lg:pb-[56px] lg:text-left">
            <div className="flex flex-col items-center gap-[14px] lg:flex-1 lg:items-start">
              <p className="m-0 -rotate-2 rounded-full bg-azul px-[14px] py-[6px] text-[11px] font-black tracking-[1px] text-card uppercase">Centro Histórico · Mazatlán</p>
              <p className="m-0 font-tia text-[44px] leading-[0.9] text-rojo lg:text-[84px]">Como en casa de la tía</p>
              <h1 className="m-0 font-titulo text-[46px] leading-[0.92] font-normal text-rojo uppercase lg:text-[104px]">
                Comida <span className="text-azul">de verdad</span>
              </h1>
              <p className="m-0 max-w-[520px] text-[16px] font-semibold text-cafe lg:text-[19px]">
                Cocina económica sinaloense. Guisos del día con sus guarniciones y su agua, recién hechos.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-[10px] lg:justify-start">
                <a href={WA_PEDIR} target="_blank" rel="noopener noreferrer" className="boton gap-[8px] bg-[#1FAF54] px-[24px] py-[15px] text-[16px]"><IconoWA /> Pedir por WhatsApp</a>
                <a href="#hoy" className="chip px-[20px] py-[14px] text-[15px]">Ver el menú de hoy</a>
              </div>
            </div>
            <div className="relative mt-[8px] flex size-[270px] shrink-0 items-center justify-center lg:mt-0 lg:size-[450px]">
              <span aria-hidden="true" className="absolute inset-0 rounded-full bg-card" />
              <span className="relative rotate-[-4deg]"><span className="lg:hidden"><Logo alto={118} /></span><span className="hidden lg:block"><Logo alto={200} /></span></span>
              <p className="absolute -top-[4px] -right-[6px] m-0 rotate-[8deg] rounded-[14px] bg-rojo px-[12px] py-[8px] text-center font-titulo text-[12px] leading-[1.1] text-card uppercase shadow-[0_4px_0_rgba(0,0,0,0.12)] lg:top-[14px] lg:right-[0px] lg:px-[16px] lg:py-[10px] lg:text-[16px]">
                El menú<br />cambia diario
              </p>
            </div>
          </div>
          {/* Cintillo con los guisos de hoy */}
          <div className="cintillo bg-azul py-[10px]" aria-hidden="true">
            <div className="cintillo-pista">
              {[0, 1].map((n) => (
                <span key={n} className="flex shrink-0 items-center">
                  {[...HOY.guisos, ...HOY.guisos].map((g, i) => (
                    <span key={i} className="flex items-center font-titulo text-[15px] whitespace-nowrap text-card uppercase lg:text-[18px]">
                      {g}<span className="px-[16px] text-canvas">✦</span>
                    </span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Menú de hoy */}
        <section id="hoy" aria-labelledby="t-hoy" className="contenedor flex flex-col gap-[18px] py-[36px] lg:py-[60px]">
          <div className="flex flex-col gap-[4px]">
            <h2 id="t-hoy" className="seccion">MENÚ ACTUAL</h2>
            <p className="m-0 font-titulo text-[30px] leading-[1] text-rojo uppercase lg:text-[48px]">Hoy la tía hizo</p>
            <p className="m-0 text-[15px] font-bold text-azul uppercase tracking-[.04em]">{HOY.dia} · {HOY.horario}</p>
          </div>
          <ol className="m-0 grid list-none gap-[12px] p-0 lg:grid-cols-3 lg:gap-[20px]">
            {HOY.guisos.map((g, i) => (
              <li key={g} className="flex items-center gap-[14px] rounded-[22px] border-2 border-rojo bg-card px-[18px] py-[18px] lg:flex-col lg:items-start lg:gap-[10px] lg:px-[24px] lg:py-[26px]">
                <span className="flex size-[42px] shrink-0 items-center justify-center rounded-full bg-azul font-titulo text-[18px] text-card">{i + 1}</span>
                <span className="font-titulo text-[22px] leading-[1.05] text-rojo uppercase lg:text-[30px]">{g}</span>
              </li>
            ))}
          </ol>
          <div className="grid gap-[12px] lg:grid-cols-[1fr_auto] lg:gap-[20px]">
            <div className="flex flex-col gap-[8px] rounded-[22px] bg-card px-[18px] py-[18px] lg:justify-center lg:px-[24px]">
              <p className="etq m-0">Guarniciones</p>
              <ul className="m-0 flex list-none flex-wrap gap-[8px] p-0">
                {HOY.guarniciones.map((x) => <li key={x} className="chip">{x}</li>)}
              </ul>
            </div>
            <div className="flex flex-col items-center gap-[6px] rounded-[22px] bg-azul px-[24px] py-[18px] text-center text-card lg:min-w-[320px]">
              <p className="m-0 text-[12px] font-bold uppercase tracking-[.08em] text-canvas">{HOY.incluye}</p>
              <p className="m-0 font-titulo text-[44px] leading-none">{HOY.precio}</p>
              <p className="m-0 font-tia text-[26px] leading-none">{HOY.nota}</p>
            </div>
          </div>
          <a href={WA_PEDIR} target="_blank" rel="noopener noreferrer" className="boton gap-[8px] self-start bg-[#1FAF54] px-[22px] py-[14px] text-[15px]"><IconoWA /> Pedir por WhatsApp</a>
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
      <a href={WA_PEDIR} target="_blank" rel="noopener noreferrer" aria-label="Pedir por WhatsApp" className="fixed right-[16px] bottom-[16px] z-10 flex size-[58px] items-center justify-center rounded-full bg-[#1FAF54] text-card shadow-[0_6px_18px_rgba(0,0,0,0.28)] lg:right-[28px] lg:bottom-[28px]">
        <span className="scale-[1.5]"><IconoWA /></span>
      </a>
    </>
  )
}
