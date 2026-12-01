import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // El landing vive dentro del repo de HOG APP: su raíz es esta carpeta.
  turbopack: { root: __dirname },
  images: { formats: ['image/avif', 'image/webp'] },
  poweredByHeader: false,
}

export default nextConfig
