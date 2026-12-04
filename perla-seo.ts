// Metas SEO / Open Graph / JSON-LD (Hotel) de perla.html, generadas desde la
// configuración única (sitio.ts). Lo usa el plugin de vite.config.ts.
import { enlaceMaps, sitio, texto } from './supabase/functions/perla-reservas/sitio'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function perlaSeo(): string {
  const origen = new URL(sitio.url).origin
  const og = `${origen}/perla-og.jpg`
  const d = sitio.direccion
  const ig = texto(sitio.contacto.instagram)
  const tarifas = sitio.habitaciones.map((h) => h.tarifaMXN)
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Hotel',
    name: sitio.nombre,
    description: sitio.seo.descripcion,
    url: sitio.url,
    image: og,
    logo: `${origen}/perla-marca/logo-centrado.svg`,
    telephone: texto(sitio.contacto.whatsappVisible) || undefined,
    email: texto(sitio.contacto.correo) || undefined,
    priceRange: `$${Math.min(...tarifas)}–$${Math.max(...tarifas)} MXN por noche`,
    currenciesAccepted: 'MXN',
    paymentAccepted: 'Tarjeta de crédito, tarjeta de débito',
    checkinTime: texto(sitio.estancia.checkIn),
    checkoutTime: texto(sitio.estancia.checkOut),
    numberOfRooms: sitio.habitaciones.length,
    address: {
      '@type': 'PostalAddress',
      streetAddress: d.calle,
      addressLocality: d.ciudad,
      addressRegion: d.estado,
      postalCode: texto(d.cp),
      addressCountry: d.pais,
    },
    geo: { '@type': 'GeoCoordinates', latitude: d.geo.lat, longitude: d.geo.lng },
    hasMap: enlaceMaps(),
    sameAs: ig ? [`https://instagram.com/${ig}`] : undefined,
    amenityFeature: sitio.estancia.incluye.map((i) => ({ '@type': 'LocationFeatureSpecification', name: texto(i), value: true })),
    makesOffer: sitio.habitaciones.map((h) => ({
      '@type': 'Offer',
      name: texto(h.nombre),
      priceCurrency: 'MXN',
      price: h.tarifaMXN,
      priceSpecification: { '@type': 'UnitPriceSpecification', price: h.tarifaMXN, priceCurrency: 'MXN', unitText: 'noche' },
      itemOffered: {
        '@type': 'HotelRoom',
        name: texto(h.nombre),
        description: h.detalles.join(' · '),
        occupancy: { '@type': 'QuantitativeValue', maxValue: h.maxHuespedes },
      },
    })),
  }
  const t = esc(sitio.seo.titulo)
  const desc = esc(sitio.seo.descripcion)
  return [
    `<title>${t}</title>`,
    `<meta name="description" content="${desc}" />`,
    `<link rel="canonical" href="${esc(sitio.url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(sitio.nombre)}" />`,
    `<meta property="og:locale" content="es_MX" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:url" content="${esc(sitio.url)}" />`,
    `<meta property="og:image" content="${og}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(sitio.nombre)} · ${esc(d.calle)}, ${esc(d.colonia)}, ${esc(d.ciudad)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
    `<meta name="twitter:image" content="${og}" />`,
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ')
}
