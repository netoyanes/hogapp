
import { enlaceMaps, enlaceWhatsApp, sitio, texto, formatoMXN } from '../../supabase/functions/perla-reservas/sitio'
import { Reservador, type ReglasCliente } from './Reservador'
import { BotonEnlace, D, Encabezado, Foto, Sello } from './ui'
import { cx } from './estilos'

const t = sitio.textos

const reglasCliente: ReglasCliente = {
  nochesMinimas: sitio.estancia.nochesMinimas,
  nochesMaximas: sitio.estancia.nochesMaximas,
  mesesAdelante: sitio.estancia.mesesAdelante,
  checkIn: texto(sitio.estancia.checkIn),
  checkOut: texto(sitio.estancia.checkOut),
  cancelacion: texto(sitio.estancia.cancelacion),
  impuestos: texto(sitio.estancia.impuestos),
}

/* 1 · Navegación ──────────────────────────────────────────────────────────── */
export function Navegacion() {
  return (
    <header className="sticky top-0 z-40 bg-arena">
      <a href="#contenido" className="etiqueta sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-noche focus:px-4 focus:py-2 focus:text-arena">
        Saltar al contenido
      </a>
      <nav aria-label="Principal" className="contenedor flex items-center justify-between py-[14px] lg:py-[22px]">
        <a href="#inicio" className="shrink-0" aria-label={`${sitio.nombre}, inicio`}>
          <img src="/perla-marca/logo-horizontal.svg" alt="" width={210} height={23.53} className="h-[16.8px] w-[150px] lg:h-[23.53px] lg:w-[210px]" />
        </a>
        <ul className="etiqueta hidden gap-9 lg:flex">
          {t.nav.enlaces.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="underline-offset-4 hover:underline">
                {l.texto}
              </a>
            </li>
          ))}
        </ul>
        <BotonEnlace href="#habitaciones">{t.nav.boton}</BotonEnlace>
      </nav>
    </header>
  )
}

/* 2 · Hero ────────────────────────────────────────────────────────────────── */
export function Hero() {
  return (
    <section id="inicio" aria-labelledby="hero-titulo" className="bg-caqui">
      <div className="contenedor flex flex-col gap-7 py-10 lg:flex-row lg:items-center lg:gap-16 lg:py-[88px]">
        <div className="flex flex-1 flex-col items-start gap-5 lg:gap-8">
          <Sello>
            <span className="lg:hidden">{t.hero.selloMovil}</span>
            <span className="hidden lg:inline">{t.hero.sello}</span>
          </Sello>
          <h1 id="hero-titulo" className="titular-xl">
            {t.hero.titulo}
          </h1>
          <p className="mono-lead max-w-[520px]">{t.hero.texto}</p>
          <div className="flex flex-col items-start gap-3 lg:flex-row">
            <BotonEnlace href="#habitaciones">{t.hero.botonPrimario}</BotonEnlace>
            <BotonEnlace href="#habitaciones" variante="secundario">
              {t.hero.botonSecundario}
            </BotonEnlace>
          </div>
        </div>
        <Foto foto={t.hero.foto} prioridad className="h-[360px] w-full shrink-0 rounded-[4px] lg:h-[620px] lg:flex-1" />
      </div>
    </section>
  )
}

/* 3 · Datos ───────────────────────────────────────────────────────────────── */
export function Datos() {
  return (
    <section aria-label="Perla Escondida en números">
      <ul className="contenedor grid grid-cols-2 gap-x-4 gap-y-6 py-10 lg:grid-cols-4 lg:gap-6 lg:py-16">
        {t.datos.map((d) => (
          <li key={d.etiqueta} className="flex flex-col gap-1.5 border-t-[1.5px] border-noche pt-4">
            <span className="titular-l">{d.numero}</span>
            <span className="etiqueta">{d.etiqueta}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* 4 · Habitaciones ────────────────────────────────────────────────────────── */
export function Habitaciones() {
  return (
    <section id="habitaciones" aria-labelledby="habitaciones-titulo">
      <div className="contenedor flex flex-col gap-7 py-14 lg:gap-12 lg:py-28">
        <Encabezado id="habitaciones-titulo" etiqueta={t.habitaciones.etiqueta} titulo={t.habitaciones.titulo} texto={t.habitaciones.texto} />

        <div className="grid gap-5 lg:grid-cols-2 lg:gap-8">
          {sitio.habitaciones.map((h) => (
            <article key={h.id} aria-labelledby={`hab-${h.id}`} className="flex flex-col overflow-hidden rounded-[4px] border border-noche">
              <Foto foto={h.foto} className="h-[380px] w-full" />
              <div className="flex flex-1 flex-col gap-[14px] p-7">
                <p className="etiqueta">{h.numero}</p>
                <h3 id={`hab-${h.id}`} className="titular-m">
                  <D v={h.nombre} />
                </h3>
                <div className="mono-cuerpo">
                  <p>{h.detalles.join(' · ')}</p>
                  <p>
                    <D v={h.extras} />
                  </p>
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-[14px] pt-2.5">
                  <p className="titular-s whitespace-nowrap">
                    {formatoMXN(h.tarifaMXN)} <span className="font-mono text-[15px] font-normal">MXN</span> / noche
                  </p>
                  <Reservador
                    reglas={reglasCliente}
                    habitacion={{
                      id: h.id,
                      numero: h.numero,
                      nombre: texto(h.nombre),
                      detalles: h.detalles,
                      tarifaMXN: h.tarifaMXN,
                      maxHuespedes: h.maxHuespedes,
                    }}
                  />
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="rounded-[4px] bg-caqui p-6 lg:p-9">
          <h3 className="etiqueta mb-[18px]">{t.habitaciones.incluyeTitulo}</h3>
          <ul className="flex flex-wrap gap-2.5 lg:gap-x-[14px]">
            {sitio.estancia.incluye.map((i) => (
              <li key={texto(i)}>
                <Sello>
                  <D v={i} />
                </Sello>
              </li>
            ))}
            <li>
              <Sello>
                Check-in: <D v={sitio.estancia.checkIn} />
              </Sello>
            </li>
            <li>
              <Sello>
                Check-out: <D v={sitio.estancia.checkOut} />
              </Sello>
            </li>
          </ul>
          <div className="mono-nota mt-[18px] flex flex-col gap-1">
            <p>
              <D v={sitio.estancia.impuestos} />
            </p>
            <p>
              Cancelación: <D v={sitio.estancia.cancelacion} />
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

/* 5 · Adentro de la casa ─────────────────────────────────────────────────── */
export function Adentro() {
  const { concha, wellness } = t.negocios
  const tarjeta = 'flex flex-col gap-[18px] rounded-[4px] p-9 text-arena'
  return (
    <section id="comer-y-beber" aria-labelledby="adentro-titulo" className="bg-caqui">
      <div className="contenedor flex flex-col gap-7 py-14 lg:gap-12 lg:py-28">
        <Encabezado id="adentro-titulo" etiqueta={t.adentro.etiqueta} titulo={t.adentro.titulo} texto={t.adentro.texto} />

        <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-8">
          <article aria-labelledby="concha-nombre" className="flex flex-col gap-3 lg:gap-4">
            <Foto foto={concha.foto} className="h-[240px] w-full rounded-[4px] lg:h-[360px]" />
            <div className={cx(tarjeta, 'bg-madera')}>
              <p className="etiqueta">{concha.etiqueta}</p>
              <h3 id="concha-nombre" className="script-l">
                {concha.nombre}
              </h3>
              <p className="titular-s">{concha.subtitulo}</p>
              <p className="mono-cuerpo">{concha.texto}</p>
              <p className="etiqueta">
                <D v={concha.horario} />
              </p>
            </div>
          </article>

          <article aria-labelledby="wellness-nombre" className="flex flex-col gap-3 lg:gap-4">
            <Foto foto={wellness.foto} className="h-[240px] w-full rounded-[4px] lg:h-[360px]" />
            <div className={cx(tarjeta, 'bg-cactus')}>
              <p className="etiqueta">{wellness.etiqueta}</p>
              <h3 id="wellness-nombre" className="titular-l">
                {wellness.nombre}
              </h3>
              <p className="titular-s">{wellness.subtitulo}</p>
              <p className="mono-cuerpo">{wellness.texto}</p>
              <p className="etiqueta">
                <D v={wellness.horario} />
              </p>
            </div>
          </article>
        </div>

        <aside aria-label="Próximamente" className="flex flex-col gap-4 rounded-[4px] bg-cielo p-5 lg:flex-row lg:items-center lg:p-7">
          <p className="etiqueta whitespace-nowrap">Próximamente</p>
          <p className="titular-s flex-1">{t.adentro.proximamente}</p>
        </aside>
      </div>
    </section>
  )
}

/* 6 · Cómo llegar ────────────────────────────────────────────────────────── */
export function Ubicacion() {
  const d = sitio.direccion
  const mapa = `https://www.google.com/maps?q=${encodeURIComponent(d.consultaMaps)}&z=17&output=embed&hl=es`
  return (
    <section id="como-llegar" aria-labelledby="ubicacion-titulo" className="bg-cielo">
      <div className="contenedor flex flex-col gap-7 py-14 lg:flex-row lg:items-center lg:gap-16 lg:py-28">
        <div className="flex flex-1 flex-col items-start gap-4 lg:gap-6">
          <p className="etiqueta">{t.ubicacion.etiqueta}</p>
          <h2 id="ubicacion-titulo" className="titular-l">
            {d.calle}, {d.colonia}
          </h2>
          <address className="mono-cuerpo not-italic">
            <p>
              {d.calle}, {d.colonia}, {d.ciudad}, {d.estado}, C.P. <D v={d.cp} />
            </p>
            {d.referencias.map((r) => (
              <p key={texto(r)}>
                <D v={r} />
              </p>
            ))}
          </address>
          <BotonEnlace href={enlaceMaps()} target="_blank" rel="noopener noreferrer" variante="secundario">
            {t.ubicacion.boton}
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </BotonEnlace>
        </div>
        <div className="h-[260px] w-full shrink-0 overflow-hidden rounded-[4px] bg-arena lg:h-[420px] lg:flex-1">
          <iframe
            title={`Mapa de ${d.calle}, ${d.colonia}, ${d.ciudad}`}
            src={mapa}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="size-full border-0"
          />
        </div>
      </div>
    </section>
  )
}

/* 7 · Reservar ───────────────────────────────────────────────────────────── */
export function Reservar() {
  return (
    <section id="reservar" aria-labelledby="reservar-titulo" className="bg-noche text-arena">
      <div className="contenedor flex flex-col gap-7 py-14 lg:gap-12 lg:py-28">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:gap-16">
          <img src="/perla-marca/personaje.svg" alt="" width={220} height={231} className="h-[126px] w-[120px] lg:h-[231px] lg:w-[220px]" />
          <div className="flex flex-col gap-4 lg:gap-6">
            <p className="etiqueta">{t.reservar.etiqueta}</p>
            <h2 id="reservar-titulo" className="titular-l">
              {t.reservar.titulo}
            </h2>
          </div>
        </div>
        <ol className="grid gap-4 lg:grid-cols-3 lg:gap-8">
          {t.reservar.pasos.map((p, i) => (
            <li key={p} className="flex flex-col gap-2 border-t-[1.5px] border-arena pt-4">
              <span className="etiqueta">{String(i + 1).padStart(2, '0')}</span>
              <span className="titular-s">{p}</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-col items-start gap-3 lg:flex-row lg:items-center">
          <BotonEnlace href="#habitaciones" variante="claro">
            {t.reservar.boton}
          </BotonEnlace>
          <a
            href={enlaceWhatsApp('Hola, tengo una pregunta sobre Perla Escondida.')}
            target="_blank"
            rel="noopener noreferrer"
            className="etiqueta min-h-11 px-2 py-3 underline underline-offset-4"
          >
            ¿Dudas? WhatsApp <D v={sitio.contacto.whatsappVisible} />
          </a>
        </div>
      </div>
    </section>
  )
}

/* 8 · Pie ─────────────────────────────────────────────────────────────────── */
export function Pie() {
  const d = sitio.direccion
  const c = sitio.contacto
  return (
    <footer className="contenedor flex flex-col items-center gap-6 py-10 text-center lg:py-16">
      <img src="/perla-marca/logo-centrado.svg" alt={sitio.nombre} width={190} height={73.56} className="h-[58px] w-[150px] lg:h-[73.56px] lg:w-[190px]" />
      <p className="etiqueta">{sitio.lema}</p>
      <div className="mono-nota">
        <p>
          {d.calle}, {d.colonia}, {d.ciudad}, {d.estado}
        </p>
        <p className="mt-1 flex flex-wrap justify-center gap-x-2">
          <a href={`https://instagram.com/${texto(c.instagram)}`} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
            @<D v={c.instagram} />
          </a>
          <span aria-hidden="true">·</span>
          <a href={enlaceWhatsApp()} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
            WhatsApp <D v={c.whatsappVisible} />
          </a>
          <span aria-hidden="true">·</span>
          <a href={`mailto:${texto(c.correo)}`} className="underline-offset-4 hover:underline">
            <D v={c.correo} />
          </a>
        </p>
      </div>
    </footer>
  )
}
