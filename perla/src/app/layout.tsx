import type { Metadata, Viewport } from 'next'
import { Afacad, DM_Mono, Mr_Dafoe } from 'next/font/google'
import { enlaceMaps, sitio, texto } from '@/config/sitio'
import './globals.css'

const afacad = Afacad({ subsets: ['latin', 'latin-ext'], weight: ['400', '500'], display: 'swap', variable: '--fuente-afacad' })
const dmMono = DM_Mono({ subsets: ['latin', 'latin-ext'], weight: ['300', '400', '500'], display: 'swap', variable: '--fuente-dm-mono' })
const mrDafoe = Mr_Dafoe({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--fuente-mr-dafoe' })

export const metadata: Metadata = {
  metadataBase: new URL(sitio.url),
  title: { default: sitio.seo.titulo, template: `%s · ${sitio.nombre}` },
  description: sitio.seo.descripcion,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'es_MX',
    siteName: sitio.nombre,
    title: sitio.seo.titulo,
    description: sitio.seo.descripcion,
    url: '/',
  },
  twitter: { card: 'summary_large_image', title: sitio.seo.titulo, description: sitio.seo.descripcion },
  icons: { icon: '/marca/personaje.svg' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = { themeColor: '#CCBA95', width: 'device-width', initialScale: 1 }

function datosEstructurados() {
  const d = sitio.direccion
  const ig = texto(sitio.contacto.instagram)
  const tarifas = sitio.habitaciones.map((h) => h.tarifaMXN)
  return {
    '@context': 'https://schema.org',
    '@type': 'Hotel',
    name: sitio.nombre,
    description: sitio.seo.descripcion,
    url: sitio.url,
    image: `${sitio.url}/opengraph-image`,
    logo: `${sitio.url}/marca/logo-centrado.svg`,
    telephone: texto(sitio.contacto.whatsappVisible),
    email: texto(sitio.contacto.correo),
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
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className={`${afacad.variable} ${dmMono.variable} ${mrDafoe.variable}`}>
      <body>
        {children}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(datosEstructurados()).replace(/</g, '\\u003c') }}
        />
      </body>
    </html>
  )
}
