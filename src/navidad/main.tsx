// Entrada pública /navidad (navidad.html): menú navideño de Doña Concha.
// No carga nada de HOG APP (ni sesión ni service worker).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './navidad.css'
import { NavidadApp } from './NavidadApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <NavidadApp />
  </StrictMode>,
)
