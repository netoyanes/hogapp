# Doña Concha · menú navideño (`/navidad`)

Sitio público para pedir los paquetes navideños. No es el punto de venta (`src/concha`, `/concha`).

- **Pantallas:** `Menu.tsx` (`/navidad`), `Pedido.tsx` (`/navidad/pedido`), `Recibido.tsx` (`/navidad/p/<token>`).
- **Datos:** todo sale de la edge function `supabase/functions/concha-navidad` (tablas `navidad_*`, esquema en `supabase/navidad_schema.sql`). Precios, total y anticipo se calculan en el servidor.
- **Panel privado:** HOG APP → «Doña Concha · Navidad» (`src/screens/NavidadAdmin.tsx`). Ahí se cambian paquetes, precios, guarniciones, agotados, fechas, horario, tope por día y anticipo, sin tocar código.
- **Fotos:** las de casa viven en `public/navidad/<id>.jpg` (y `portada.jpg` para el escritorio). Una URL en «Menú y precios → Foto (URL)» las reemplaza.
- **Teléfono y dirección:** constantes al inicio de `datos.ts`.

## Secretos de la función (Supabase → Edge Functions → Secrets)

| Secreto | Para qué |
| --- | --- |
| `CONCHA_PEDIDOS_EMAIL` | Correo que recibe cada pedido al momento. |
| `CONCHA_BANXPAY_SECRET_KEY` | Llave de BanxPay (si falta usa `PERLA_BANXPAY_SECRET_KEY`). |
| `CONCHA_PAGOS_MODO_LIVE` = `1` | Permite cobrar con llave real. Sin esto, con llave live, la tarjeta sale «próximamente». |

Ninguna llave vive en el código del cliente. Los pagos con tarjeta se confirman al volver el cliente a su página de pedido y al abrir el panel.

## Landing general (`/donaconcha`)

`Inicio.tsx` (entrada `donaconcha.html`): qué es Doña Concha, dónde está, el menú navideño destacado y el compendio de menús. Los menús del compendio se agregan en `menus.ts`.
