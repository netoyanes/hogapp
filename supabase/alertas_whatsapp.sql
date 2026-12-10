-- ════════════════════════════════════════════════════════════════════════════
-- ALERTAS POR WHATSAPP · pedidos de Doña Concha y reservas de Perla Escondida
--
-- alertas_wa_destinos: quién recibe cada aviso, por negocio. Se edita en HOG APP
--   (Doña Concha · Navidad → Fechas y ajustes, y Perla Escondida).
-- alertas_wa_envios:   bitácora y llave anti-duplicados (evento, referencia,
--   teléfono). Solo la escriben las edge functions (service role).
--
-- Las funciones concha-navidad y perla-reservas mandan con la plantilla de
-- Meta «alerta_negocio» (supabase/functions/_shared/alertas-wa.ts).
--
-- ── Plantilla para dar de alta en WhatsApp Manager ──────────────────────────
--   Nombre:     alerta_negocio
--   Categoría:  Utilidad
--   Idioma:     Español (MEX) · es_MX
--   Cuerpo:
--     Aviso de HOG: {{1}} en {{2}}.
--
--     Folio: {{3}}
--     Cliente: {{4}}
--     Fecha: {{5}}
--     Total: {{6}}
--     Detalle: {{7}}
--
--     Revísalo en HOG APP.
--   Ejemplos: {{1}} Pedido nuevo · {{2}} Doña Concha · {{3}} N-0012
--             {{4}} Juan Pérez · 6691234567 · {{5}} mar 23 de dic, 2:00 PM
--             {{6}} $2,350 · {{7}} 2 × Short rib. Anticipo $1,175 con tarjeta
--   Botón:      Visitar sitio web · «Abrir HOG APP» · https://app.hog-group.com
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.alertas_wa_destinos (
  id uuid primary key default gen_random_uuid(),
  negocio text not null check (negocio in ('concha', 'perla')),
  nombre text,
  telefono text not null check (telefono ~ '^[0-9]{10,15}$'),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (negocio, telefono)
);

create table if not exists public.alertas_wa_envios (
  id bigint generated always as identity primary key,
  negocio text not null,
  evento text not null,
  referencia text not null,
  telefono text not null,
  estado text not null default 'enviando' check (estado in ('enviando', 'enviado', 'error')),
  wa_message_id text,
  error text,
  created_at timestamptz not null default now(),
  unique (evento, referencia, telefono)
);
create index if not exists alertas_wa_envios_negocio_idx on public.alertas_wa_envios (negocio, created_at desc);

-- Staff de cada negocio (mismos permisos que sus pantallas en HOG APP).
create or replace function public.fn_alertas_wa_staff(p_negocio text) returns boolean
language sql stable security definer set search_path = public as $$
  select case p_negocio
    when 'concha' then fn_navidad_staff()
    when 'perla' then fn_perla_staff()
    else false end
$$;
revoke execute on function public.fn_alertas_wa_staff(text) from anon;

alter table public.alertas_wa_destinos enable row level security;
alter table public.alertas_wa_envios enable row level security;

drop policy if exists alertas_wa_destinos_staff on public.alertas_wa_destinos;
create policy alertas_wa_destinos_staff on public.alertas_wa_destinos
  for all to authenticated using (fn_alertas_wa_staff(negocio)) with check (fn_alertas_wa_staff(negocio));

drop policy if exists alertas_wa_envios_staff_sel on public.alertas_wa_envios;
create policy alertas_wa_envios_staff_sel on public.alertas_wa_envios
  for select to authenticated using (fn_alertas_wa_staff(negocio));
