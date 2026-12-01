# Perla Escondida · landing de reservas

Hotel boutique en Constitución 215, Centro Histórico, Mazatlán. Next.js (App
Router) + TypeScript + Tailwind, pagos con Stripe Checkout y disponibilidad en
Supabase (el mismo proyecto de HOG APP). Las reservas se ven en HOG APP →
**Perla Escondida**.

```
perla/
├─ src/config/sitio.ts        ← TODO lo editable: habitaciones, precios, textos, pendientes
├─ src/app/page.tsx           ← la landing (8 secciones del Figma)
├─ src/app/api/disponibilidad ← noches ocupadas (sin datos personales)
├─ src/app/api/reservar       ← aparta fechas + crea la sesión de Stripe (total calculado aquí)
├─ src/app/api/stripe/webhook ← checkout.session.completed / expired, con firma verificada
├─ src/app/reserva/exito      ← confirmación (también confirma si el webhook se retrasa)
├─ src/app/reserva/cancelada  ← expira la sesión y libera las fechas
├─ public/marca/              ← logotipos y personaje exportados de Figma (SVG)
└─ public/fotos/              ← fotos (ver public/fotos/LEEME.md)
../supabase/perla_schema.sql  ← esquema de la tabla de reservas
../src/screens/PerlaAdmin.tsx ← dashboard en HOG APP
```

## Editar contenido

Todo vive en `src/config/sitio.ts`. Los datos sin confirmar están envueltos en
`pendiente('…')` y se ven en el sitio con un marcador amarillo **Pendiente**.
Cuando tengas el dato real, quita el envoltorio:

```ts
checkIn: pendiente('15:00')   →   checkIn: '15:00'
```

Los precios (`tarifaMXN`) son los que cobra el servidor. El navegador nunca
manda montos.

## Correr en local

```bash
cd perla
```
```bash
npm install
```
```bash
cp .env.example .env.local
```

Llena `.env.local` (ver tabla abajo) y arranca:

```bash
npm run dev
```

Abre http://localhost:3000. En otra terminal, reenvía los webhooks de Stripe a
tu máquina con el [Stripe CLI](https://docs.stripe.com/stripe-cli):

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded
```

Copia el `whsec_…` que imprime a `STRIPE_WEBHOOK_SECRET` y reinicia `npm run dev`.
Paga con la tarjeta de prueba `4242 4242 4242 4242`, cualquier fecha futura y CVC.

Pruebas y verificación de tipos:

```bash
npm test && npm run lint && npm run build
```

## Variables de entorno

| Variable | Dónde se usa | Ejemplo |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | URLs de éxito/cancelación, SEO, Open Graph | `https://perlaescondida.mx` |
| `STRIPE_SECRET_KEY` | Servidor. Empieza con `sk_test_…`; en producción `sk_live_…` | `sk_test_…` |
| `STRIPE_WEBHOOK_SECRET` | Servidor. Firma del webhook | `whsec_…` |
| `SUPABASE_URL` | Servidor | `https://ksxgxdewrwoslpnvvqnm.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Servidor. Supabase → Settings → API → `service_role`. **Nunca** con prefijo `NEXT_PUBLIC_` | |
| `RESEND_API_KEY` | Correos (opcional: sin ella el pago funciona y el dashboard marca "sin correo") | `re_…` |
| `PERLA_FROM_EMAIL` | Remitente verificado en Resend | `Perla Escondida <reservas@perlaescondida.mx>` |
| `PERLA_HOTEL_EMAIL` | A quién avisar de cada reserva | `hola@perlaescondida.mx` |

Ninguna clave secreta llega al navegador: los archivos de `src/lib/servidor/`
importan `server-only`, y el build falla si un componente de cliente los usa.

En HOG APP agrega `VITE_PERLA_URL` (la URL pública del landing) para que el
botón "Abrir landing" aparezca.

## Desplegar en Vercel

1. Vercel → **Add New Project** → este repo → **Root Directory: `perla`**
   (es un proyecto aparte del de HOG APP).
2. Agrega las variables de entorno de la tabla.
3. Despliega y conecta tu dominio.

## Configurar el webhook de Stripe

1. Stripe Dashboard (modo de prueba primero) → **Developers → Webhooks →
   Add endpoint**.
2. URL: `https://TU-DOMINIO/api/stripe/webhook`
3. Eventos: `checkout.session.completed`, `checkout.session.expired`,
   `checkout.session.async_payment_succeeded`.
4. Copia el **Signing secret** (`whsec_…`) a `STRIPE_WEBHOOK_SECRET` en Vercel
   y vuelve a desplegar.
5. Prueba una reserva con `4242 4242 4242 4242`. En el endpoint del webhook
   debe salir un 200, y la reserva aparece como **Pagada** en HOG APP.
6. Para pasar a producción, repite el paso 1 en modo live y cambia
   `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` por las de live.

## Cómo funciona la reserva

1. El calendario pide `/api/disponibilidad` y deshabilita las noches ocupadas
   (pagadas, bloqueadas o apartadas por alguien que está pagando).
2. Al pagar, `/api/reservar` valida todo otra vez en el servidor (fechas,
   huéspedes, contacto) y llama a `perla_apartar()` en la base. Esa función
   inserta un **apartado** de 35 minutos.
3. **Sin doble reserva:** la tabla tiene una restricción `EXCLUDE` (habitación
   + rango de noches) sobre filas apartadas, pagadas y bloqueadas. Si dos
   personas pagan las mismas noches al mismo tiempo, la segunda inserción
   falla y ve "Alguna de esas noches ya está ocupada". Lo garantiza Postgres,
   no el código.
4. Se crea la sesión de Checkout en MXN con `noches × tarifa` calculado en el
   servidor, solo con tarjeta (OXXO y SPEI tardan días y el apartado dura
   minutos). La sesión vence en 30 minutos. En los metadatos van habitación,
   entrada, salida, huéspedes, nombre y teléfono.
5. El webhook `checkout.session.completed` llama a `perla_confirmar_pago()`
   (idempotente): la reserva queda **pagada**, las fechas se bloquean y salen
   los correos al huésped y al hotel, cada uno una sola vez.
6. Si la persona cancela o la sesión expira, el apartado se libera (desde la
   página de cancelación o con `checkout.session.expired`). Los apartados
   vencidos también se limpian solos antes de cada nuevo apartado.
7. Caso raro: si alguien paga justo después de vencer su apartado y otra
   persona ya tomó esas noches, la reserva queda en **conflicto**. HOG APP lo
   muestra en rojo para reembolsar o reubicar.

## Esquema de la tabla

Archivo completo: [`../supabase/perla_schema.sql`](../supabase/perla_schema.sql)
(idempotente; ya está aplicado en el proyecto `hogapp`).

| Columna | Tipo | Nota |
|---|---|---|
| `id` | uuid | PK |
| `codigo` | text único | `PE-XXXXXX`, se lo damos al huésped |
| `habitacion` | text | `privada` \| `doble` |
| `entrada`, `salida` | date | La salida no se cobra |
| `periodo` | daterange (generada) | `[entrada, salida)`, para la restricción |
| `noches` | int (generada) | `salida - entrada` |
| `huespedes` | int | |
| `nombre`, `correo`, `telefono` | text | |
| `tarifa_centavos`, `total_centavos`, `moneda` | int, int, text | Lo que se cobró |
| `estado` | text | `apartada`, `pagada`, `bloqueada`, `expirada`, `cancelada`, `reembolsada`, `conflicto` |
| `origen` | text | `web`, `manual`, `whatsapp`, `otro` |
| `apartada_hasta` | timestamptz | Vencimiento del apartado |
| `stripe_session_id`, `stripe_payment_intent` | text | |
| `correo_huesped_at`, `aviso_hotel_at`, `pagada_at` | timestamptz | |
| `notas` | text | |

Restricción clave:

```sql
exclude using gist (habitacion with =, periodo with &&)
  where (estado in ('apartada', 'pagada', 'bloqueada'))
```

Permisos (RLS): el landing escribe con `service_role`. En HOG APP solo pueden
leer y gestionar MASTER, C_LEVEL, DEV o quien tenga asignada la app `perla`.

## Pendientes que asumí

Todos están en `src/config/sitio.ts` con marcador visible:
nombres de habitaciones (Cuarto Perla / Cuarto Concha), lo que incluye la
estancia, check-in 15:00 y check-out 12:00, cancelación (reembolso completo
hasta 7 días antes), WhatsApp y correo, horarios de Doña Concha y de la
barra, Instagram, impuestos incluidos, código postal y distancias en "Cómo llegar".
