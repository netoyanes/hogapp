import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { perlaSeo } from './perla-seo'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // perla.html: metas SEO/OG y JSON-LD desde la configuración de Perla.
    {
      name: 'perla-seo',
      transformIndexHtml: (html: string) => (html.includes('<!--perla-seo-->') ? html.replace('<!--perla-seo-->', perlaSeo()) : html),
    },
  ],
  build: {
    rollupOptions: {
      // cenote.html es la misma app con las metas de Cenote para el preview
      // del link compartido (ver el comentario en ese archivo). Igual ronqueo.html.
      // perla.html es otra app: el landing público de Perla Escondida.
      // navidad.html también: el menú navideño de Doña Concha.
      input: { main: 'index.html', cenote: 'cenote.html', ronqueo: 'ronqueo.html', perla: 'perla.html', navidad: 'navidad.html', donaconcha: 'donaconcha.html' },
    },
  },
})
