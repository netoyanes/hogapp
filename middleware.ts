// Routing Middleware de Vercel. Solo corre en la raíz ("/"): ahí Vercel sirve
// index.html (HOG APP) antes de mirar las reescrituras de vercel.json, así que
// los dominios propios de cada sitio se resuelven aquí. Las demás rutas
// (/navidad, /reserva/…) siguen en vercel.json.
import { rewrite } from '@vercel/functions'

export const config = { matcher: '/' }

const INICIO: Record<string, string> = {
  'perlaescondida.hog-group.com': '/perla.html',
  'donaconcha.hog-group.com': '/donaconcha.html',
  // Art Week MX: landing estática (public/artweek). www → apex lo hace el dominio en Vercel.
  'artweek.mx': '/artweek/index.html',
}

export default function middleware(request: Request) {
  const host = (request.headers.get('host') ?? new URL(request.url).hostname).split(':')[0].toLowerCase()
  const destino = INICIO[host]
  if (destino) return rewrite(new URL(destino, request.url))
}
