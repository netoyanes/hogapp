// 1 · Menú navideño (móvil 242:157, escritorio 242:651).
import { LOCAL, TEL_HREF, TELEFONO, cx, fotoDe, pesos, type MenuDatos, type Paquete } from './datos'
import { Encabezado, Pie } from './partes'

function Tarjeta({ p, agregar }: { p: Paquete; agregar: () => void }) {
  const foto = fotoDe(p)
  return (
    <article className={cx('flex flex-col overflow-clip rounded-[22px] border-2 border-rojo bg-card', p.agotado && 'opacity-60')}>
      {/* Foto del platillo: la de casa o la que se ponga en HOG APP (foto_url). */}
      <div className="relative">
        {foto ? (
          <img src={foto} alt={p.nombre} loading="lazy" className="block h-[170px] w-full object-cover" />
        ) : (
          <div className="flex h-[170px] w-full items-center justify-center bg-[rgba(125,102,61,0.22)]">
            <p className="m-0 text-[11px] font-black tracking-[0.88px] text-cafe uppercase">Foto: {p.nombre}</p>
          </div>
        )}
        {/* Anticipación a la vista: azul lo normal, rojo lo que pide más tiempo. */}
        <p className={cx('absolute top-[12px] left-[12px] m-0 rounded-full px-[12px] py-[6px] text-[11px] font-black tracking-[0.6px] text-white uppercase shadow-[0_2px_6px_rgba(0,0,0,0.25)]', p.horas_anticipacion > 24 ? 'bg-rojo' : 'bg-azul')}>
          Pídelo {p.horas_anticipacion} h antes
        </p>
      </div>
      <div className="flex flex-1 flex-col gap-[6px] px-[18px] py-[16px]">
        <h3 className="m-0 font-titulo text-[20px] font-normal text-rojo uppercase">{p.nombre}</h3>
        <p className="m-0 text-[14px] text-cafe">
          {p.descripcion}
        </p>
        <div className="mt-auto flex items-center justify-between pt-[6px]">
          <div className="flex flex-col">
            <p className="m-0 font-titulo text-[26px] text-azul">{pesos(p.precio_centavos)}</p>
            <p className="m-0 text-[10px] font-black tracking-[0.8px] text-rojo">10 PERSONAS</p>
          </div>
          <button type="button" onClick={agregar} disabled={p.agotado} className="boton bg-azul px-[20px] py-[11px] text-[14px]">
            {p.agotado ? 'Agotado' : 'Agregar'}
          </button>
        </div>
      </div>
    </article>
  )
}

const PASOS = [
  ['Elige tu paquete', 'Cada uno rinde para 10 personas.'],
  ['Escoge guarniciones y fecha', 'Dos guarniciones por paquete y el día que lo necesitas.'],
  ['Te confirmamos por WhatsApp', 'La tía te escribe para cerrar el pedido.'],
]

export function Menu({ menu, error, n, agregar, irPedido, alInicio }: {
  menu: MenuDatos | null; error: boolean; n: number; agregar: (p: Paquete) => void; irPedido: () => void; alInicio: () => void
}) {
  const hacerPedido = () => (n ? irPedido() : document.getElementById('paquetes')?.scrollIntoView({ behavior: 'smooth' }))
  const cerrado = menu && !menu.ajustes.pedidos_abiertos
  return (
    <>
      <Encabezado alInicio={alInicio}>
        <nav aria-label="Principal" className="flex items-center gap-[28px]">
          {[['#paquetes', 'Paquetes'], ['#guarniciones', 'Guarniciones'], ['#como-funciona', 'Cómo funciona']].map(([h, t]) => (
            <a key={h} href={h} className="hidden text-[15px] font-bold text-rojo no-underline hover:underline lg:block">{t}</a>
          ))}
          <button type="button" onClick={hacerPedido} className="chip chip-on">Mi pedido{n ? ` · ${n}` : ''}</button>
        </nav>
      </Encabezado>

      <main>
        <section className="contenedor flex items-center gap-[56px] py-[22px] lg:py-[40px]">
          <div className="flex min-w-0 flex-1 flex-col items-center gap-[6px] lg:items-start lg:gap-[10px]">
            <p className="m-0 font-tia text-[40px] whitespace-nowrap text-rojo lg:text-[64px]">La cena la pone la tía</p>
            <h1 className="m-0 w-full text-center font-titulo text-[40px] font-normal text-rojo lg:text-left lg:text-[84px]">MENÚ NAVIDEÑO</h1>
            <p className="m-0 w-full text-center text-[15px] font-semibold text-cafe lg:text-left lg:text-[20px]">
              Paquetes para 10 personas, para tu posada, cena o evento.
              <span className="hidden lg:inline"> Pide en línea y la tía te confirma por WhatsApp.</span>
            </p>
            <div className="flex w-full items-center gap-[14px] lg:w-auto lg:pt-[14px]">
              <button type="button" onClick={hacerPedido} className="boton w-full bg-azul px-[28px] py-[16px] text-[16px] lg:w-auto lg:px-[34px] lg:py-[18px] lg:text-[18px]">
                Hacer mi pedido
              </button>
              <a href={TEL_HREF} className="hidden text-[16px] font-bold whitespace-nowrap text-azul no-underline hover:underline lg:block">o llama al {TELEFONO}</a>
            </div>
          </div>
          {/* Foto principal: cambia public/navidad/portada.jpg por la de la mesa navideña. */}
          <img src="/navidad/portada.jpg" alt="" className="hidden h-[400px] w-[560px] shrink rounded-[32px] border-[3px] border-rojo object-cover lg:block" />
        </section>

        <section id="paquetes" aria-labelledby="t-paquetes" className="contenedor flex scroll-mt-4 flex-col gap-[16px] py-[10px] lg:gap-[20px] lg:py-[30px]">
          <div className="flex flex-col gap-[2px]">
            <h2 id="t-paquetes" className="seccion">PAQUETES</h2>
            <p className="m-0 text-[13px] font-semibold text-cafe">Precio por paquete para 10 personas</p>
          </div>
          {(cerrado || menu?.ajustes.aviso) && (
            <p role="status" className="m-0 rounded-[18px] bg-card p-[16px] text-[14px] font-bold text-rojo">
              {cerrado ? `Por ahora no estamos tomando pedidos en línea, mijo. Llámanos al ${TELEFONO}.` : menu?.ajustes.aviso}
            </p>
          )}
          {!menu ? (
            <p role="status" className="m-0 rounded-[18px] bg-card p-[16px] text-[14px] font-semibold text-cafe">
              {error ? `No pudimos cargar el menú, mijo. Recarga la página o llámanos al ${TELEFONO}.` : 'La tía está sacando el menú…'}
            </p>
          ) : (
            <div className="grid gap-[16px] sm:grid-cols-2 lg:grid-cols-4 lg:gap-[20px]">
              {menu.paquetes.map((p) => <Tarjeta key={p.id} p={cerrado ? { ...p, agotado: true } : p} agregar={() => agregar(p)} />)}
            </div>
          )}
        </section>

        <section id="guarniciones" aria-labelledby="t-guarniciones" className="contenedor flex scroll-mt-4 flex-col gap-[12px] py-[22px] lg:flex-row lg:items-center lg:gap-[16px]">
          <div className="flex flex-col gap-[2px] lg:flex-row lg:items-center lg:gap-[16px]">
            <h2 id="t-guarniciones" className="seccion">GUARNICIONES</h2>
            <p className="m-0 text-[13px] font-semibold text-cafe lg:text-[14px]">Elige dos por paquete<span className="hidden lg:inline">:</span></p>
          </div>
          <ul className="m-0 flex list-none flex-wrap gap-[8px] p-0 lg:gap-[16px]">
            {(menu?.guarniciones ?? []).map((g) => <li key={g.id} className="chip">{g.nombre}</li>)}
          </ul>
        </section>

        <section id="como-funciona" aria-labelledby="t-como" className="scroll-mt-4 bg-card">
          <div className="contenedor flex flex-col gap-[16px] py-[22px] lg:gap-[20px] lg:py-[36px]">
            <h2 id="t-como" className="seccion">CÓMO FUNCIONA</h2>
            <ol className="m-0 flex list-none flex-col gap-[16px] p-0 lg:flex-row lg:gap-[32px]">
              {PASOS.map(([t, d], i) => (
                <li key={t} className="flex flex-1 items-start gap-[12px]">
                  <span className="flex size-[36px] shrink-0 items-center justify-center rounded-full bg-azul font-titulo text-[16px] text-card">{i + 1}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="text-[16px] font-bold text-rojo">{t}</span>
                    <span className="text-[13px] text-cafe">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="m-0 text-[13px] text-cafe">Recoges en {LOCAL}.</p>
          </div>
        </section>
      </main>
      <Pie />
    </>
  )
}
