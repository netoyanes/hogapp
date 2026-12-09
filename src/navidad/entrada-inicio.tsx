// Entrada pública /donaconcha (donaconcha.html): landing general de Doña Concha.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './navidad.css'
import { Inicio } from './Inicio'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Inicio />
  </StrictMode>,
)
