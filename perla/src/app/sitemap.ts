import type { MetadataRoute } from 'next'
import { sitio } from '@/config/sitio'

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: sitio.url, changeFrequency: 'weekly', priority: 1 }]
}
