# Perla Escondida · landing público

Vive en **https://hogapp-smoky.vercel.app/perla**, dentro del mismo deploy de HOG APP
pero como app aparte (`perla.html` → `src/perla/main.tsx`). No carga nada de HOG APP.
Las reservas se ven y se gestionan en **HOG APP → Perla Escondida**.

| Pieza | Dónde |
|---|---|
| Configuración ÚNICA (habitaciones, precios, textos, pendientes) | `supabase/functions/perla-reservas/sitio.ts` |
| Landing, calendario, diálogo de reserva | `src/perla/` |
| Fotos | `src/perla/fotos/` (ver `fotos/LEEME.md`) |
| SEO, Open Graph, JSON-LD Hotel | `perla-seo.ts` (se inyecta en `perla.html` al construir) |
| Servidor: disponibilidad, Stripe Checkout, webhook, correos | edge function `supabase/functions/perla-reservas/` |
| Tabla y reglas de la base | `supabase/perla_schema.sql` |
| Dashboard | `src/screens/PerlaAdmin.tsx` |

## Correr en local

```bash
npm install
npm run dev        # abre http://localhost:5173/perla.html
npm test           # incluye las pruebas de fechas
```

`.env.local` solo necesita `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (públicas).
Ninguna clave de Stripe ni de servicio llega al navegador.

## Cambiar precios, textos o pendientes

Edita `sitio.ts`. Un valor `pendiente('…')` se ve en el sitio con un marcador
amarillo "Pendiente"; cámbialo por texto normal cuando lo confirmes.

- Textos: merge a `main` y Vercel publica solo.
- **Precios o habitaciones**: además vuelve a desplegar la función (cobra con estos precios):

```bash
npx supabase functions deploy perla-reservas --no-verify-jwt
```

## Secrets de la edge function (Supabase → Edge Functions → Secrets)

| Secret | Para qué |
|---|---|
| `PERLA_STRIPE_SECRET_KEY` | `sk_test_…` para pruebas. Si falta, usa `STRIPE_SECRET_KEY` (la de Ronqueo). |
| `PERLA_STRIPE_MODO_LIVE` | Ponlo en `1` solo cuando quieras cobrar de verdad con una clave `sk_live_…`. Sin él, una clave live **no cobra** y el landing pide escribir por WhatsApp. |
| `PERLA_STRIPE_WEBHOOK_SECRET` | `whsec_…` del endpoint (abajo). |
| `PERLA_SITE_URL` | Opcional. Base del sitio (`https://hogapp-smoky.vercel.app`). |
| `RESEND_API_KEY` | Correos (ya existe en el proyecto). |
| `PERLA_FROM_EMAIL` | Remitente verificado en Resend, p. ej. `Perla Escondida <reservas@tu-dominio>`. Si falta, usa `FROM_EMAIL`. |
| `PERLA_HOTEL_EMAIL` | A quién avisar de cada reserva pagada. |

Para ver qué falta: `POST …/functions/v1/perla-reservas` con `{"action":"estado"}`.

## Webhook de Stripe

1. Stripe → Developers → Webhooks → **Add endpoint** (en modo test primero).
2. URL: `https://ksxgxdewrwoslpnvvqnm.supabase.co/functions/v1/perla-reservas`
3. Eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`.
4. Copia el *Signing secret* (`whsec_…`) a `PERLA_STRIPE_WEBHOOK_SECRET`.

La firma se verifica en cada evento. Los eventos de otros productos (sin
`metadata.app = 'perla'`) se ignoran. Al pasar a live, repite los pasos en modo live.

## Cómo se evita la doble reserva

1. Al pagar, la función llama `perla_apartar`: inserta una fila `apartada` por 35 min.
2. Una restricción `EXCLUDE` (habitación + rango de noches) impide dos filas vivas
   (`apartada`, `pagada`, `bloqueada`) encimadas. Si dos personas pagan a la vez,
   la segunda recibe "fechas ocupadas".
3. La sesión de Stripe expira a los 30 min; `checkout.session.expired` o el botón
   "cancelar" liberan el apartado. Los apartados vencidos también se liberan solos.
4. `checkout.session.completed` (o la página de éxito, lo que llegue primero) marca
   `pagada` y manda los correos una sola vez. Si alguien pagó tarde y las fechas ya
   se habían tomado, queda en `conflicto` y HOG APP lo muestra en rojo.

## Tabla `perla_reservas`

| Columna | Tipo | Nota |
|---|---|---|
| `id` | uuid | |
| `codigo` | text | `PE-XXXXXX`, lo ve el huésped |
| `habitacion` | text | `privada` \| `doble` |
| `entrada`, `salida` | date | la salida no se cobra |
| `periodo` | daterange | generado `[entrada, salida)` |
| `noches` | int | generado |
| `huespedes` | int | |
| `nombre`, `correo`, `telefono` | text | |
| `tarifa_centavos`, `total_centavos`, `moneda` | int, int, text | MXN en centavos |
| `estado` | text | `apartada`, `pagada`, `bloqueada`, `expirada`, `cancelada`, `reembolsada`, `conflicto` |
| `origen` | text | `web`, `manual`, `whatsapp`, `otro` |
| `apartada_hasta` | timestamptz | vencimiento del apartado |
| `stripe_session_id`, `stripe_payment_intent` | text | |
| `correo_huesped_at`, `aviso_hotel_at`, `pagada_at` | timestamptz | |
| `notas` | text | |
| `created_at`, `updated_at` | timestamptz | |

RLS: solo staff de HOG APP (MASTER, C_LEVEL, DEV o quien tenga la app `perla`)
lee y gestiona; el público no toca la tabla, todo pasa por la edge function.

## Probar un pago (con clave de prueba)

Tarjeta `4242 4242 4242 4242`, cualquier fecha futura y CVC. Debe aparecer como
`pagada` en HOG APP → Perla Escondida.
