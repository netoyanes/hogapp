import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { sitio } from '@/config/sitio'

export const alt = sitio.seo.titulo
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Imagen para compartir en redes: fondo caqui, titular y personaje.
export default async function OpenGraph() {
  const personaje = await readFile(join(process.cwd(), 'public/marca/personaje.svg'), 'utf8')
  const src = `data:image/svg+xml;base64,${Buffer.from(personaje).toString('base64')}`

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#CCBA95', color: '#060707', padding: 72, alignItems: 'center', gap: 56 }}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 28 }}>
          <div style={{ display: 'flex', fontSize: 22, letterSpacing: 3, textTransform: 'uppercase', border: '2px solid #060707', borderRadius: 999, padding: '10px 20px', alignSelf: 'flex-start' }}>
            Hotel boutique · Mazatlán
          </div>
          <div style={{ fontSize: 112, lineHeight: 0.95, letterSpacing: -3 }}>Lo bueno está adentro</div>
          <div style={{ fontSize: 28 }}>{`${sitio.nombre} · Constitución 215, Centro Histórico`}</div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={300} height={315} alt="" />
      </div>
    ),
    size,
  )
}
