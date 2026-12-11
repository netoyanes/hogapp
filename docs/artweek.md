# Art Week MX 2027 · artweek.mx — estatus e infraestructura

_Última revisión: 11 de diciembre de 2026_

## Resumen

| Pieza | Estado |
|---|---|
| Landing (versión "tunnel") | ✅ Lista en la rama `claude/adoring-johnson-g7jfql`, probada en preview |
| Producción (`main`) | ⏳ **Pendiente: hacer merge a `main`** |
| Dominio en Vercel (`artweek.mx` + `www`) | ✅ Agregados al proyecto hogapp y verificados |
| DNS `www.artweek.mx` | ✅ Correcto (CNAME a Vercel, certificado emitido) |
| DNS `artweek.mx` | ⚠️ **Falta borrar el registro A viejo `204.69.207.1`** |
| Registro → Brevo | ⏳ Falta crear la cuenta/lista/atributos y poner las variables en Vercel |
| Respaldo de registros (Supabase) | ⏳ Falta correr `supabase/seeds/artweek_signups.sql` |
| Aviso de privacidad `/privacy` y `/privacidad` | ✅ Publicado · ⚠️ faltan **[RAZÓN SOCIAL]** y **[DOMICILIO]** |
| Derechos del video del túnel | ⏳ Megha confirma (o manda otro clip con el mismo nombre) |
| WhatsApp de Art Week MX | ⏳ Por definir (ver recomendación abajo) |
| SPF / DKIM / DMARC para Brevo | ⏳ Cuando se conecte Brevo |

> ⚠️ **No anunciar la página hasta tener al menos uno de los dos guardando registros (Brevo o el respaldo en Supabase).** Si ninguno está configurado, el formulario responde error.

---

## Arquitectura

```
Visitante ──► artweek.mx (GoDaddy DNS → Vercel)
                │
                ├─ /                → public/artweek/index.html   (middleware.ts, por host)
                ├─ /privacy         → public/artweek/privacy.html (vercel.json, solo host artweek.mx)
                ├─ /privacidad      → public/artweek/privacidad.html
                ├─ /assets/AW-*     → public/assets/ (video, stills, favicon, imagen OG)
                └─ POST /api/signup → api/signup.js (función serverless de Vercel)
                                        ├─► Brevo  POST /v3/contacts  (lista + atributos de consentimiento)
                                        └─► Supabase tabla artweek_signups (respaldo, solo insert)

www.artweek.mx ──308──► artweek.mx (redirect a nivel dominio en Vercel)
```

- **Hosting:** Vercel, proyecto **hogapp** (equipo *netoyanes' projects*). Es el mismo proyecto que app.hog-group.com, Perla y Doña Concha; Art Week vive aislado por host (`artweek.mx`), así que no afecta a los otros sitios ni a la ruta `/privacy` de HOG APP.
- **Deploy:** automático desde GitHub `netoyanes/hogapp`. Cada push a una rama crea un preview; el merge a `main` publica a producción.
- **Preview actual:** `hogapp-git-claude-adoring-johnson-g7jfql-netoyanes-projects.vercel.app/artweek` (protegido por login de Vercel).
- **Sitio estático sin build:** el HTML del handoff se sirve tal cual (no pasa por Vite). Fuentes desde Google Fonts.

### Archivos

| Archivo | Qué es |
|---|---|
| `public/artweek/index.html` | Landing (handoff del 7 dic). Cambios: `FORM_ENDPOINT = "/api/signup"`, `SEND_AS_JSON = true`, sin atributos de Netlify, y con reduced-motion + `fur` muestra `AW-fur-still.jpg` |
| `public/artweek/privacy.html` / `privacidad.html` | Aviso de privacidad integral (LFPDPPP), EN/ES, mismo estilo |
| `public/assets/AW-*` | Video túnel, video fur, stills, favicon, imagen para compartir 1200×630 |
| `api/signup.js` | Función que recibe el formulario y lo manda a Brevo + respaldo |
| `supabase/seeds/artweek_signups.sql` | Tabla de respaldo con RLS (anon solo puede insertar) |
| `middleware.ts` | `artweek.mx` + `/` → landing |
| `vercel.json` | Reescrituras por host, `/artweek` para preview, caché de `/assets` |

### Diseño (no cambiar)
Colores ink `#0E0D0C`, cream `#F2ECE2`, Sun Glare `#EDFF00` (cursor, flecha, hover). Sin gris, sin texto transparente. Fuentes Archivo Expanded 700 + DM Mono. El texto vive en el objeto `COPY`; los `|` son saltos de línea intencionales.

### Fondo
- Hoy: `BACKGROUND = "tunnel"`. Vista previa del otro fondo: `artweek.mx/?bg=fur`.
- Después del reveal: cambiar `BACKGROUND` a `"fur"` en `public/artweek/index.html`.
- Caché de los `AW-*`: 1 semana (si se reemplaza el video con el mismo nombre, los visitantes recurrentes pueden tardar hasta 1 semana en verlo; para cambio inmediato, renombrar el archivo).

---

## DNS (GoDaddy · nameservers `ns51/ns52.domaincontrol.com`)

| Tipo | Nombre | Valor | Estado |
|---|---|---|---|
| A | `@` | `216.198.79.1` | ✅ |
| A | `@` | `64.29.17.1` | ✅ |
| A | `@` | `204.69.207.1` | ❌ **Borrar** (si no aparece en la tabla, desactivar *Forwarding* o el sitio de GoDaddy conectado) |
| CNAME | `www` | `4b376672847c2e12.vercel-dns-017.com` | ✅ |
| MX / TXT de Google Workspace | — | — | 🔒 No tocar |

Cuando se conecte Brevo como remitente de `@artweek.mx`, Brevo pide **agregar** (no reemplazar) su código TXT de verificación, dos CNAME de DKIM y, si no existe, un `_dmarc`. Si ya hay un `_dmarc` para Google, se reutiliza; no se duplica.

---

## Registro de contactos

### Qué manda el formulario
`email` (obligatorio), `phone` (opcional), `email_optin` / `wa_optin` / `sms_optin` (`"yes"` si se marcó; ninguno viene pre-marcado), `language` (`en`/`es`), `source` (`landing-v1`), `consent_version` (`2026-12-07`), `company` (trampa para bots, oculto).

### Qué hace `api/signup.js`
1. Solo acepta `POST` (otro método → 405).
2. `company` lleno → 200 sin guardar (bot).
3. Valida email + `email_optin = yes`; si hay teléfono, exige WhatsApp o SMS → si no, 400.
4. Normaliza el teléfono a E.164: 10 dígitos sin lada = México (`+52`); `+1` o `1` + 10 dígitos = EE. UU./Canadá; acepta el formato viejo `+52 1`.
5. Brevo `POST /v3/contacts` con `updateEnabled: true`, `listIds: [BREVO_LIST_ID]` y atributos (abajo). `SMS` y `WHATSAPP` solo si se marcó ese canal.
6. Si Brevo rechaza el teléfono por estar ya en otro contacto, reintenta sin teléfono (el número queda en el respaldo).
7. Guarda copia en Supabase `artweek_signups` con `brevo_synced`.
8. Respuesta: 200 si quedó en Brevo **o** en el respaldo · 502 si Brevo falló y no hubo respaldo · 503 si no hay nada configurado. Los errores se ven en Vercel → hogapp → Logs (`[artweek signup]`).

### Variables de entorno en Vercel (hogapp → Settings → Environment Variables)

| Variable | Estado | Notas |
|---|---|---|
| `BREVO_API_KEY` | ⏳ Falta | API key v3 de Brevo. Nunca en el HTML |
| `BREVO_LIST_ID` | ⏳ Falta | ID numérico de la lista |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | ✅ Ya existen | Las usa el respaldo |

Después de agregar o cambiar variables hay que **redeployar**.

### Atributos a crear en Brevo (Contacts → Settings → Contact attributes)

| Atributo | Tipo |
|---|---|
| `LANGUAGE` | Texto |
| `SOURCE` | Texto |
| `CONSENT_VERSION` | Texto |
| `CONSENT_AT` | **Texto** (timestamp ISO; el tipo Fecha pierde la hora) |
| `EMAIL_OPTIN` | Booleano |
| `WA_OPTIN` | Booleano |
| `SMS_OPTIN` | Booleano |
| `SMS` | Ya existe por defecto |
| `WHATSAPP` | Suele existir; si no, crearlo (Texto) |

### Respaldo en Supabase
Pegar `supabase/seeds/artweek_signups.sql` en el SQL Editor del proyecto Supabase de hogapp. La anon key solo puede insertar; para leer o exportar se usa el SQL Editor:

```sql
select email, phone, language, wa_optin, sms_optin, consent_version, consent_at
from artweek_signups where brevo_synced = false order by created_at;
```
Ese CSV se importa en Brevo (Contacts → Import).

---

## Brevo y WhatsApp: recomendación

- **Brevo sí** para email + SMS: un solo contacto con su registro de consentimiento.
  - El plan gratis limita a **300 correos al día**; para el envío del programa hace falta plan de pago.
  - SMS a números de **EE. UU.** requiere registrar el remitente (10DLC / toll-free) antes de enviar.
- **WhatsApp:** un número **nuevo y dedicado** a Art Week (que nunca haya estado en la app de WhatsApp), conectado directo al canal de WhatsApp de Brevo (API oficial de Meta, con bandeja para que la gente también escriba).
  - Iniciar **ya** la verificación de negocio en Meta (puede tardar días).
  - Los envíos masivos usan plantillas aprobadas por Meta y Meta cobra por mensaje.
  - Para Instagram/LinkedIn: link `wa.me/52XXXXXXXXXX` a ese número.

---

## Pruebas realizadas

Sin login de Vercel CLI en el entorno, así que en lugar de `vercel dev` se probó con un servidor local con el mismo ruteo y la misma función, Brevo simulado:

- ✅ 4 registros desde el navegador: MX/EN, US/EN, MX/ES (`?lang=es`), US/ES. Éxito en pantalla y payload correcto hacia Brevo (`+525512345678`, `+14155550134`, `+523312345678`, `+12125550199`).
- ✅ Bot, email inválido, sin `email_optin`, teléfono sin canal, teléfono inválido, JSON roto → 200/400 según corresponde, sin llamar a Brevo.
- ✅ Brevo caído (con y sin respaldo), sin configuración, teléfono duplicado, `GET` → 405.
- ✅ Reduced-motion: `tunnel` → `AW-tunnel-still.webp`, `fur` → `AW-fur-still.jpg`.
- ✅ Preview en Vercel: la landing carga y `/api/signup` responde.
- ⏳ **Falta:** registro real contra Brevo con la API key, y revisar en Brevo que lleguen los 4 contactos.

---

## Checklist de lanzamiento

- [ ] Borrar el A `204.69.207.1` en GoDaddy
- [ ] Correr `artweek_signups.sql` en Supabase **y/o** configurar Brevo (atributos + lista + variables + redeploy)
- [ ] Merge de `claude/adoring-johnson-g7jfql` a `main`
- [ ] Abrir https://artweek.mx y https://www.artweek.mx (debe redirigir)
- [ ] 4 registros reales (MX/US × EN/ES) y confirmar que aparecen en Brevo / Supabase
- [ ] Pegar el link en WhatsApp y revisar la vista previa con la imagen de Art Week
- [ ] Llenar [RAZÓN SOCIAL] y [DOMICILIO] en `/privacy` y `/privacidad` (Adrián)
- [ ] Derechos del video confirmados (Megha)
- [ ] DKIM / DMARC de Brevo en GoDaddy
- [ ] Número de WhatsApp dedicado + verificación de Meta

## Contactos
- Contenido y diseño: Megha Kraft · megha@artweek.mx
- Entidad legal del aviso de privacidad: Adrián
- Derechos ARCO / privacidad: contact@artweek.mx
