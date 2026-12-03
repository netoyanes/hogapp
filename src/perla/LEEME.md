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
| Servidor: disponibilidad, cobro con BanxPay, avisos, correos | edge function `supabase/functions/perla-reservas/` |
| Tabla y reglas de la base | `supabase/perla_schema.sql` |
| Dashboard | `src/screens/PerlaAdmin.tsx` |

## Correr en local

```bash
npm install
npm run dev        # abre http://localhost:5173/perla.html
npm test           # incluye las pruebas de fechas
```

`.env.local` solo necesita `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (públicas).
Ninguna llave de BanxPay ni de servicio llega al navegador.

## Cambiar precios, textos o pendientes

Edita `sitio.ts`. Un valor `pendiente('…')` se ve en el sitio con un marcador
amarillo "Pendiente"; cámbialo por texto normal cuando lo confirmes.

- Textos: merge a `main` y Vercel publica solo.
- **Precios o habitaciones**: además vuelve a desplegar la función (cobra con estos precios):

```bash
npx supabase functions deploy perla-reservas --no-verify-jwt
```

## Secrets de la edge function (Supabase → Edge Functions → Secrets)

Los pagos van con **BanxPay** (tarjeta, MXN). Documentación: https://empresas-sandbox.banxnotbanks.com/docs

| Secret | Para qué |
|---|---|
| `PERLA_BANXPAY_SECRET_KEY` | Llave secreta de BanxPay (Empresas → Desarrolladores). `sk_test_bx_…` para pruebas, `sk_live_bx_…` en producción. Sin ella el landing pide escribir por WhatsApp. |
| `PERLA_BANXPAY_WEBHOOK_SECRET` | `whsec_bx_…` que BanxPay muestra una sola vez al guardar la dirección de avisos (abajo). |
| `PERLA_PAGOS_MODO_LIVE` | Ponlo en `1` solo cuando quieras cobrar de verdad con una llave `sk_live_bx_…`. Sin él, una llave live **no cobra**. |
| `PERLA_SITE_URL` | Opcional. Base del sitio (`https://hogapp-smoky.vercel.app`). |
| `RESEND_API_KEY` | Correos (ya existe en el proyecto). |
| `PERLA_FROM_EMAIL` | Remitente verificado en Resend. Si falta, usa `FROM_EMAIL`. |
| `PERLA_HOTEL_EMAIL` | A quién avisar de cada reserva pagada. |

Para ver qué falta: `POST …/functions/v1/perla-reservas` con `{"action":"estado"}`.

## Avisos de BanxPay (webhook)

1. Empresas → Desarrolladores → **Avisos** (en modo Prueba primero).
2. Dirección: `https://ksxgxdewrwoslpnvvqnm.supabase.co/functions/v1/perla-reservas`
3. Al guardar, copia el secreto `whsec_bx_…` a `PERLA_BANXPAY_WEBHOOK_SECRET`.
4. Pulsa **Probar**: la función debe contestar 200.

Cada aviso se verifica con la cabecera `BanxPay-Signature` (HMAC-SHA256 del
cuerpo crudo, máximo 5 minutos de diferencia) y además se consulta el cobro en
BanxPay antes de marcar la reserva como pagada. Prueba y producción tienen
dirección y secreto separados: al pasar a live, repite los pasos en producción.

## Cómo se evita la doble reserva

1. Al pagar, la función llama `perla_apartar`: inserta una fila `apartada` por 35 min.
2. Una restricción `EXCLUDE` (habitación + rango de noches) impide dos filas vivas
   (`apartada`, `pagada`, `bloqueada`) encimadas. Si dos personas pagan a la vez,
   la segunda recibe "fechas ocupadas".
3. Si la persona vuelve con «Cancelar y volver», el apartado se libera al momento;
   si abandona, vence solo a los 35 min.
4. El aviso `checkout.pagado` (o la página de éxito, lo que llegue primero) marca
   `pagada` y manda los correos una sola vez.
5. Un cobro de BanxPay sigue abierto 24 h y no se puede cerrar antes. Si alguien
   lo paga cuando su apartado ya venció y otra persona tomó las fechas, la reserva
   queda en `conflicto`, HOG APP la muestra en rojo y el hotel recibe el aviso
   para reembolsar o reubicar.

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
| `stripe_session_id`, `stripe_payment_intent` | text | id del cobro (`bxcs_…`) y del pago de BanxPay; el nombre viene de la primera versión |
| `correo_huesped_at`, `aviso_hotel_at`, `pagada_at` | timestamptz | |
| `notas` | text | |
| `created_at`, `updated_at` | timestamptz | |

RLS: solo staff de HOG APP (MASTER, C_LEVEL, DEV o quien tenga la app `perla`)
lee y gestiona; el público no toca la tabla, todo pasa por la edge function.

## Probar un pago (con llave de prueba)

Tarjeta `4242 4242 4242 4242` (aprobada), `4000 0000 0000 0002` (rechazada),
cualquier vencimiento futuro y CVC. Debe aparecer como `pagada` en
HOG APP → Perla Escondida.
