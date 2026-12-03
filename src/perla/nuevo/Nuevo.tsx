// Propuesta de diseño "editorial" para Perla Escondida (/perla/nuevo).
// Inspiración de lenguaje (no de marca): portada a sangre con el logo al
// centro, textos centrados de revista, tarjetas verticales de cuarto, mitades
// foto/color a todo el ancho y acentos en script. Usa la misma configuración,
// paleta y tipografías de Perla, y el mismo diálogo de reserva.
import { useEffect, useState, type ComponentProps } from 'react'
import { enlaceMaps, enlaceWhatsApp, sitio, texto, formatoMXN, type Foto as FotoT } from '../../../supabase/functions/perla-reservas/sitio'
import { Reservador, type ReglasCliente } from '../Reservador'
import { D, Foto } from '../ui'
import { claseBoton, cx } from '../estilos'

const t = sitio.textos
const reglas: ReglasCliente = {
  nochesMinimas: sitio.estancia.nochesMinimas,
  nochesMaximas: sitio.estancia.nochesMaximas,
  mesesAdelante: sitio.estancia.mesesAdelante,
  checkIn: texto(sitio.estancia.checkIn),
  checkOut: texto(sitio.estancia.checkOut),
  cancelacion: texto(sitio.estancia.cancelacion),
  impuestos: texto(sitio.estancia.impuestos),
}

/** Enlace en mayúsculas subrayado (estilo editorial). */
function Liga({ href, children, claro, ...p }: ComponentProps<'a'> & { claro?: boolean }) {
  return (
    <a
      href={href}
      className={cx(
        'etiqueta inline-flex min-h-11 items-center border-b-[1.5px] pb-0.5 transition-opacity hover:opacity-60',
        claro ? 'border-arena' : 'border-noche',
      )}
      {...p}
    >
      {children}
    </a>
  )
}

/* ── Barra de aviso + encabezado ─────────────────────────────────────────── */
function Encabezado() {
  const [solido, setSolido] = useState(false)
  useEffect(() => {
    const f = () => setSolido(window.scrollY > window.innerHeight * 0.75)
    f()
    window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])
  return (
    <>
      <p className="etiqueta bg-noche px-4 py-2.5 text-center text-arena">
        Reserva directo con nosotros · Paga en línea · Sin intermediarios
      </p>
      <header
        className={cx(
          'sticky top-0 z-40 transition-colors duration-300',
          solido ? 'bg-arena text-noche shadow-[0_1px_0_#060707]' : 'bg-transparent text-arena',
        )}
      >
        <a href="#contenido" className="etiqueta sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-noche focus:px-4 focus:py-2 focus:text-arena">
          Saltar al contenido
        </a>
        <nav aria-label="Principal" className="contenedor grid h-16 grid-cols-[1fr_auto_1fr] items-center lg:h-[72px]">
          <ul className="etiqueta hidden gap-8 lg:flex">
            {t.nav.enlaces.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="hover:opacity-60">{l.texto}</a>
              </li>
            ))}
          </ul>
          <span className="lg:hidden" />
          <a href="#inicio" aria-label={`${sitio.nombre}, inicio`} className={cx('transition-opacity', solido ? 'opacity-100' : 'pointer-events-none opacity-0')}>
            <img src="/perla-marca/logo-horizontal.svg" alt="" width={210} height={23.53} className="h-[16.8px] w-[150px] lg:h-[20px] lg:w-[180px]" />
          </a>
          <div className="flex justify-end">
            <a href="#habitaciones" className={cx(claseBoton(solido ? 'primario' : 'claro'), 'min-h-10 px-5 py-3')}>
              {t.nav.boton}
            </a>
          </div>
        </nav>
      </header>
    </>
  )
}

/* ── Portada a sangre con el logo al centro ──────────────────────────────── */
function Portada() {
  return (
    <section id="inicio" aria-labelledby="portada-titulo" className="relative -mt-[64px] h-[100svh] min-h-[560px] overflow-hidden bg-yute text-arena lg:-mt-[72px]">
      <div className="absolute inset-0">
        <Foto foto={t.hero.foto} prioridad className="size-full" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-noche/50 via-noche/15 to-noche/60" aria-hidden="true" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-5 text-center">
        <h1 id="portada-titulo" className="sr-only">{sitio.nombre} · {t.hero.sello}</h1>
        {/* logo-centrado en arena: el SVG es noche, se aclara con filtro */}
        <img src="/perla-marca/logo-centrado.svg" alt="" width={190} height={73.56} className="h-[93px] w-[240px] brightness-0 invert-[.93] sepia-[.15] lg:h-[155px] lg:w-[400px]" />
        <p className="script-l text-[56px] leading-none lg:text-[88px]">{t.hero.titulo}</p>
      </div>
      <div className="absolute inset-x-0 bottom-16 flex flex-col items-center gap-3 text-center">
        <p className="etiqueta">{t.hero.sello}</p>
        <a href="#bienvenida" aria-label="Bajar al contenido" className="flex size-11 items-center justify-center rounded-full border border-arena/70 hover:bg-arena hover:text-noche">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 1v11M2 7l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        </a>
      </div>
    </section>
  )
}

/* ── Introducción centrada ───────────────────────────────────────────────── */
function Intro() {
  const d = sitio.direccion
  return (
    <section id="bienvenida" aria-label="Bienvenida" className="contenedor flex flex-col items-center gap-7 py-20 text-center lg:py-32">
      <p className="etiqueta">{d.colonia} · {d.ciudad}</p>
      <p className="titular-m max-w-[980px] lg:text-[56px] lg:leading-[1.08]">
        Una casa color arena en {d.calle}. Dos cuartos privados y, a unos pasos, cocina sinaloense y la barra wellness Don Cacao. Todo en planta baja.
      </p>
      <Liga href="#habitaciones">Ver habitaciones</Liga>
    </section>
  )
}

/* ── Habitaciones: tarjetas verticales ───────────────────────────────────── */
function Habitaciones() {
  return (
    <section id="habitaciones" aria-labelledby="hab-titulo" className="bg-caqui">
      <div className="contenedor flex flex-col items-center gap-10 py-20 lg:gap-16 lg:py-28">
        <header className="flex flex-col items-center gap-2 text-center">
          <p className="script-l text-[56px] lg:text-[72px]">Habitaciones</p>
          <h2 id="hab-titulo" className="titular-l">{t.habitaciones.titulo}</h2>
          <p className="mono-cuerpo mt-2 max-w-[560px]">{t.habitaciones.texto}</p>
        </header>

        <div className="grid w-full max-w-[1100px] gap-12 md:grid-cols-2 md:gap-8 lg:gap-14">
          {sitio.habitaciones.map((h) => (
            <article key={h.id} aria-labelledby={`n-${h.id}`} className="flex flex-col items-center gap-5 text-center">
              <Foto foto={h.foto} className="aspect-[3/4] w-full" />
              <p className="etiqueta">{h.numero}</p>
              <h3 id={`n-${h.id}`} className="titular-m"><D v={h.nombre} /></h3>
              <p className="mono-cuerpo max-w-[420px]">{h.detalles.join(' · ')}</p>
              <p className="titular-s">
                {formatoMXN(h.tarifaMXN)} <span className="font-mono text-[14px] font-normal">MXN / noche</span>
              </p>
              <Reservador
                reglas={reglas}
                etiquetaBoton="Reservar este cuarto"
                habitacion={{ id: h.id, numero: h.numero, nombre: texto(h.nombre), detalles: h.detalles, tarifaMXN: h.tarifaMXN, maxHuespedes: h.maxHuespedes }}
              />
            </article>
          ))}
        </div>

        <div className="flex w-full max-w-[1100px] flex-col items-center gap-4 border-t-[1.5px] border-noche pt-8 text-center">
          <p className="etiqueta">{t.habitaciones.incluyeTitulo}</p>
          <p className="mono-cuerpo flex flex-wrap justify-center gap-x-3 gap-y-1">
            {sitio.estancia.incluye.map((i, k) => (
              <span key={texto(i)}>
                {k > 0 && <span aria-hidden="true" className="mr-3">·</span>}
                <D v={i} />
              </span>
            ))}
          </p>
          <p className="mono-nota">
            Check-in <D v={sitio.estancia.checkIn} /> · Check-out <D v={sitio.estancia.checkOut} />
          </p>
          <p className="mono-nota max-w-[720px]"><D v={sitio.estancia.cancelacion} /></p>
        </div>
      </div>
    </section>
  )
}

/* ── Mitades foto / color a todo el ancho ────────────────────────────────── */
function Mitad({
  foto, fondo, invertir, etiqueta, nombre, script, subtitulo, cuerpo, horario, id,
}: {
  foto: FotoT; fondo: string; invertir?: boolean; etiqueta: string; nombre: string; script?: boolean
  subtitulo: string; cuerpo: string; horario: Parameters<typeof D>[0]['v']; id: string
}) {
  return (
    <article aria-labelledby={id} className={cx('grid text-arena lg:min-h-[720px] lg:grid-cols-2', fondo)}>
      <Foto foto={foto} className={cx('aspect-[4/5] w-full lg:aspect-auto lg:h-full', invertir && 'lg:order-2')} />
      <div className="flex flex-col items-center justify-center gap-5 px-6 py-16 text-center lg:px-16">
        <p className="etiqueta">{etiqueta}</p>
        <h3 id={id} className={script ? 'script-l text-[72px] lg:text-[104px]' : 'titular-l'}>{nombre}</h3>
        <p className="titular-s max-w-[440px]">{subtitulo}</p>
        <p className="mono-cuerpo max-w-[440px]">{cuerpo}</p>
        <p className="etiqueta"><D v={horario} /></p>
      </div>
    </article>
  )
}

function Adentro() {
  const { concha, wellness } = t.negocios
  return (
    <section id="comer-y-beber" aria-labelledby="adentro-titulo">
      <header className="contenedor flex flex-col items-center gap-3 py-20 text-center lg:py-28">
        <p className="etiqueta">{t.adentro.etiqueta}</p>
        <h2 id="adentro-titulo" className="titular-l max-w-[860px]">{t.adentro.titulo}</h2>
        <p className="mono-cuerpo max-w-[560px]">{t.adentro.texto}</p>
      </header>
      <Mitad id="concha" foto={concha.foto} fondo="bg-madera" etiqueta={concha.etiqueta} nombre={concha.nombre} script subtitulo={concha.subtitulo} cuerpo={concha.texto} horario={concha.horario} />
      <Mitad id="wellness" foto={wellness.foto} fondo="bg-cactus" invertir etiqueta={wellness.etiqueta} nombre={wellness.nombre} subtitulo={wellness.subtitulo} cuerpo={wellness.texto} horario={wellness.horario} />
    </section>
  )
}

/* ── La casa: tira de fotos ──────────────────────────────────────────────── */
const CASA: FotoT[] = [
  { src: 'patio', alt: 'Patio con plantas en macetas de barro, banco rojo y silla de madera', etiqueta: 'Foto · patio' },
  { src: 'casa', alt: 'Sala con lámpara de palma y toallas enrolladas', etiqueta: 'Foto · sala' },
  { src: 'comedor', alt: 'Mesa larga con sillas tejidas frente a la barra', etiqueta: 'Foto · comedor' },
]
function LaCasa() {
  return (
    <section aria-labelledby="casa-titulo" className="bg-arena">
      <div className="contenedor flex flex-col items-center gap-10 py-20 lg:py-28">
        <h2 id="casa-titulo" className="script-l text-center text-[56px] lg:text-[72px]">La casa</h2>
        <ul className="grid w-full grid-cols-1 gap-4 sm:grid-cols-3 lg:gap-6">
          {CASA.map((f, i) => (
            <li key={f.etiqueta} className={cx(i === 1 && 'sm:translate-y-10')}>
              <Foto foto={f} className="aspect-[3/4] w-full" />
            </li>
          ))}
        </ul>
      </div>
      {/* Próximamente: cinta que corre */}
      <div className="cinta overflow-hidden border-y-[1.5px] border-noche bg-cielo py-4 lg:mt-10" aria-label={`Próximamente: ${t.adentro.proximamente}`}>
        <div className="cinta-pista flex w-max gap-10 whitespace-nowrap" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="titular-s flex items-center gap-10">
              <span className="etiqueta">Próximamente</span> {t.adentro.proximamente} <span>✦</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── Cómo llegar ─────────────────────────────────────────────────────────── */
function Llegar() {
  const d = sitio.direccion
  const mapa = `https://www.google.com/maps?q=${encodeURIComponent(d.consultaMaps)}&z=17&output=embed&hl=es`
  return (
    <section id="como-llegar" aria-labelledby="llegar-titulo" className="bg-arena">
      <div className="contenedor flex flex-col items-center gap-5 py-20 text-center lg:py-28">
        <p className="etiqueta">{t.ubicacion.etiqueta}</p>
        <h2 id="llegar-titulo" className="titular-l">{d.calle}</h2>
        <address className="mono-cuerpo not-italic">
          <p>{d.colonia}, {d.ciudad}, {d.estado} · C.P. <D v={d.cp} /></p>
          {d.referencias.map((r) => <p key={texto(r)}><D v={r} /></p>)}
        </address>
        <Liga href={enlaceMaps()} target="_blank" rel="noopener noreferrer">
          {t.ubicacion.boton}<span className="sr-only"> (se abre en otra pestaña)</span>
        </Liga>
      </div>
      <div className="h-[360px] w-full bg-caqui lg:h-[520px]">
        <iframe title={`Mapa de ${d.calle}, ${d.colonia}, ${d.ciudad}`} src={mapa} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="size-full border-0 grayscale-[.35]" />
      </div>
    </section>
  )
}

/* ── Reservar + pie ──────────────────────────────────────────────────────── */
function Cierre() {
  const d = sitio.direccion
  const c = sitio.contacto
  return (
    <>
      <section id="reservar" aria-labelledby="reservar-titulo" className="bg-noche text-arena">
        <div className="contenedor flex flex-col items-center gap-8 py-20 text-center lg:py-28">
          <img src="/perla-marca/personaje.svg" alt="" width={220} height={231} className="h-[147px] w-[140px] lg:h-[210px] lg:w-[200px]" />
          <h2 id="reservar-titulo" className="titular-l max-w-[760px]">{t.reservar.titulo}</h2>
          <ol className="mono-cuerpo flex flex-col gap-2 lg:flex-row lg:gap-8">
            {t.reservar.pasos.map((p, i) => (
              <li key={p}><span className="etiqueta mr-2">{String(i + 1).padStart(2, '0')}</span>{p}</li>
            ))}
          </ol>
          <a href="#habitaciones" className={claseBoton('claro')}>{t.reservar.boton}</a>
          <Liga claro href={enlaceWhatsApp('Hola, tengo una pregunta sobre Perla Escondida.')} target="_blank" rel="noopener noreferrer">
            ¿Dudas? WhatsApp <D v={c.whatsappVisible} />
          </Liga>
        </div>
      </section>
      <footer className="bg-caqui">
        <div className="contenedor flex flex-col items-center gap-5 py-14 text-center">
          <img src="/perla-marca/logo-centrado.svg" alt={sitio.nombre} width={190} height={73.56} className="h-[58px] w-[150px]" />
          <p className="script-l text-[40px]">{sitio.lema}</p>
          <p className="mono-nota">{d.calle}, {d.colonia}, {d.ciudad}, {d.estado}</p>
          <p className="mono-nota flex flex-wrap justify-center gap-x-2">
            <a className="underline-offset-4 hover:underline" href={`https://instagram.com/${texto(c.instagram)}`} target="_blank" rel="noopener noreferrer">@<D v={c.instagram} /></a>
            <span aria-hidden="true">·</span>
            <a className="underline-offset-4 hover:underline" href={`mailto:${texto(c.correo)}`}><D v={c.correo} /></a>
          </p>
        </div>
      </footer>
    </>
  )
}

export function Nuevo() {
  useEffect(() => {
    // Propuesta: que no la indexen mientras no sea la versión oficial.
    const m = document.createElement('meta')
    m.name = 'robots'
    m.content = 'noindex'
    document.head.appendChild(m)
    return () => m.remove()
  }, [])
  return (
    <>
      <Encabezado />
      <main id="contenido">
        <Portada />
        <Intro />
        <Habitaciones />
        <Adentro />
        <LaCasa />
        <Llegar />
      </main>
      <Cierre />
    </>
  )
}
