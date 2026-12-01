import type { MetadataRoute } from 'next'
import { sitio } from '@/config/sitio'

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/reserva/'] }, sitemap: `${sitio.url}/sitemap.xml` }
}
