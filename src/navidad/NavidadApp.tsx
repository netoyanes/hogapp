// Rutas: /navidad (menú), /navidad/pedido (tu pedido) y /navidad/p/<token>
// (pedido recibido; ahí regresa también BanxPay después del pago).
import { useCallback, useEffect, useState } from 'react'
import { llamar } from './api'
import { cuantos, type Linea, type MenuDatos, type Paquete } from './datos'
import { Menu } from './Menu'
import { Pedido } from './Pedido'
import { Recibido } from './Recibido'

const CLAVE = 'navidad-pedido-v1'
const leer = (): Linea[] => {
  try { const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
const ruta = () => window.location.pathname.replace(/\/+$/, '').replace(/\.html$/, '')

export function NavidadApp() {
  const [donde, setDonde] = useState(ruta)
  const [menu, setMenu] = useState<MenuDatos | null>(null)
  const [error, setError] = useState(false)
  const [lineas, setLineas] = useState<Linea[]>(leer)

  useEffect(() => {
    llamar<MenuDatos>('menu').then(({ ok, datos }) => (ok && datos.paquetes ? setMenu(datos) : setError(true))).catch(() => setError(true))
    const f = () => setDonde(ruta())
    window.addEventListener('popstate', f)
    return () => window.removeEventListener('popstate', f)
  }, [])

  const cambiar = useCallback((ls: Linea[]) => {
    setLineas(ls)
    try { localStorage.setItem(CLAVE, JSON.stringify(ls)) } catch { /* modo privado: el pedido vive solo en memoria */ }
  }, [])

  const ir = useCallback((a: string, ancla?: string) => {
    window.history.pushState(null, '', a)
    setDonde(a)
    requestAnimationFrame(() => (ancla ? document.getElementById(ancla)?.scrollIntoView() : window.scrollTo(0, 0)))
  }, [])

  const agregar = (p: Paquete) => {
    const ya = lineas.find((l) => l.paquete === p.id)
    cambiar(ya ? lineas.map((l) => (l === ya ? { ...l, cantidad: Math.min(50, l.cantidad + 1) } : l)) : [...lineas, { uid: crypto.randomUUID(), paquete: p.id, cantidad: 1, guarniciones: [] }])
    ir('/navidad/pedido')
  }

  const token = donde.match(/\/navidad\/p\/([0-9a-f-]{36})$/i)?.[1]
  if (token) return <Recibido key={token} token={token} irMenu={() => ir('/navidad')} />
  if (donde.endsWith('/navidad/pedido') && menu)
    return <Pedido menu={menu} lineas={lineas} cambiar={cambiar} vaciar={() => cambiar([])} irMenu={(a) => ir('/navidad', a)} irRecibido={(t) => ir(`/navidad/p/${t}`)} />
  return <Menu menu={menu} error={error} n={menu ? cuantos(lineas.filter((l) => menu.paquetes.some((p) => p.id === l.paquete))) : 0} agregar={agregar} irPedido={() => ir('/navidad/pedido')} alInicio={() => ir('/navidad')} />
}
