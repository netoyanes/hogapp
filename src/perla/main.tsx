// Entrada pública /perla (perla.html). Landing de Perla Escondida y las
// páginas de regreso de Stripe. No carga nada de HOG APP (ni sesión ni SW).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './perla.css'
import { PerlaApp } from './PerlaApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PerlaApp />
  </StrictMode>,
)
