-- ─────────────────────────────────────────────────────────────────────────────
-- Perla Escondida · reservas de habitaciones
--
-- Una sola tabla, `perla_reservas`, guarda apartados temporales (mientras la
-- persona paga en Stripe), reservas pagadas y bloqueos manuales del hotel.
--
-- La doble reserva es imposible a nivel base de datos: una restricción
-- EXCLUDE impide que dos filas "vivas" (apartada, pagada, bloqueada) de la
-- misma habitación se encimen en noches. Si dos personas pagan al mismo
-- tiempo, la segunda inserción falla y el servidor responde "fechas ocupadas".
--
-- Los apartados vencidos se marcan como 'expirada' de forma perezosa (antes
-- de cada nuevo apartado) y también con el webhook checkout.session.expired.
--
-- Escritura: solo el servidor del landing (service role). Lectura y gestión:
-- staff de HOG APP (MASTER, C_LEVEL, DEV o quien tenga la app 'perla').
-- Idempotente: se puede volver a correr.
-- ─────────────────────────────────────────────────────────────────────────────

create extension if not exists btree_gist;

create table if not exists public.perla_reservas (
  id                      uuid primary key default gen_random_uuid(),
  codigo                  text not null unique default ('PE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  habitacion              text not null check (habitacion in ('privada', 'doble')),
  entrada                 date not null,
  salida                  date not null,
  periodo                 daterange generated always as (daterange(entrada, salida, '[)')) stored,
  noches                  int  generated always as (salida - entrada) stored,
  huespedes               int  not null default 1 check (huespedes between 1 and 10),
  nombre                  text,
  correo                  text,
  telefono                text,
  tarifa_centavos         int  not null default 0 check (tarifa_centavos >= 0),
  total_centavos          int  not null default 0 check (total_centavos >= 0),
  moneda                  text not null default 'mxn',
  estado                  text not null default 'apartada'
                            check (estado in ('apartada', 'pagada', 'bloqueada', 'expirada', 'cancelada', 'reembolsada', 'conflicto')),
  origen                  text not null default 'web' check (origen in ('web', 'manual', 'whatsapp', 'otro')),
  apartada_hasta          timestamptz,
  stripe_session_id       text unique,
  stripe_payment_intent   text,
  correo_huesped_at       timestamptz,
  aviso_hotel_at          timestamptz,
  notas                   text,
  pagada_at               timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint perla_salida_despues check (salida > entrada),
  -- Sin doble reserva: filas vivas de la misma habitación no se enciman.
  constraint perla_sin_traslape exclude using gist (habitacion with =, periodo with &&)
    where (estado in ('apartada', 'pagada', 'bloqueada'))
);

create index if not exists perla_reservas_entrada_idx on public.perla_reservas (entrada);
create index if not exists perla_reservas_estado_idx  on public.perla_reservas (estado);

create or replace function public.perla_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists perla_reservas_touch on public.perla_reservas;
create trigger perla_reservas_touch before update on public.perla_reservas
  for each row execute function public.perla_touch();

-- ── Permisos ────────────────────────────────────────────────────────────────
create or replace function public.fn_perla_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select hog_role() in ('MASTER', 'C_LEVEL', 'DEV')
      or exists (select 1 from user_apps where user_id = auth.uid() and app = 'perla')
$$;

alter table public.perla_reservas enable row level security;

drop policy if exists perla_reservas_staff_sel on public.perla_reservas;
create policy perla_reservas_staff_sel on public.perla_reservas
  for select to authenticated using (fn_perla_staff());

-- El staff puede bloquear fechas, cancelar o anotar desde HOG APP.
drop policy if exists perla_reservas_staff_ins on public.perla_reservas;
create policy perla_reservas_staff_ins on public.perla_reservas
  for insert to authenticated with check (fn_perla_staff() and origen <> 'web');

drop policy if exists perla_reservas_staff_upd on public.perla_reservas;
create policy perla_reservas_staff_upd on public.perla_reservas
  for update to authenticated using (fn_perla_staff()) with check (fn_perla_staff());

-- ── Apartar fechas (lo llama el servidor antes de crear la sesión de Stripe)
-- Devuelve la fila creada o lanza 'fechas_ocupadas'.
create or replace function public.perla_apartar(
  p_habitacion text, p_entrada date, p_salida date, p_huespedes int,
  p_nombre text, p_correo text, p_telefono text,
  p_tarifa_centavos int, p_minutos int default 30
) returns public.perla_reservas
language plpgsql security definer set search_path = public as $$
declare r public.perla_reservas;
begin
  -- Libera apartados vencidos que se enciman con lo que se pide.
  update perla_reservas
     set estado = 'expirada'
   where habitacion = p_habitacion
     and estado = 'apartada'
     and apartada_hasta < now()
     and periodo && daterange(p_entrada, p_salida, '[)');

  insert into perla_reservas (habitacion, entrada, salida, huespedes, nombre, correo, telefono,
                              tarifa_centavos, total_centavos, estado, origen, apartada_hasta)
  values (p_habitacion, p_entrada, p_salida, p_huespedes, p_nombre, p_correo, p_telefono,
          p_tarifa_centavos, p_tarifa_centavos * (p_salida - p_entrada), 'apartada', 'web',
          now() + make_interval(mins => p_minutos))
  returning * into r;
  return r;
exception when exclusion_violation then
  raise exception 'fechas_ocupadas' using errcode = 'P0001';
end $$;

-- ── Confirmar pago (webhook o página de éxito; idempotente)
-- Si el apartado ya había vencido y otra persona tomó las fechas, la fila
-- queda en 'conflicto' para que el hotel reembolse o reubique.
create or replace function public.perla_confirmar_pago(p_session_id text, p_payment_intent text)
returns public.perla_reservas
language plpgsql security definer set search_path = public as $$
declare r public.perla_reservas;
begin
  select * into r from perla_reservas where stripe_session_id = p_session_id for update;
  if not found then return null; end if;
  if r.estado = 'pagada' then return r; end if;

  begin
    update perla_reservas
       set estado = 'pagada', pagada_at = now(), apartada_hasta = null,
           stripe_payment_intent = coalesce(p_payment_intent, stripe_payment_intent)
     where id = r.id
    returning * into r;
  exception when exclusion_violation then
    update perla_reservas
       set estado = 'conflicto', stripe_payment_intent = coalesce(p_payment_intent, stripe_payment_intent),
           notas = coalesce(notas || E'\n', '') || 'Pagada después de vencer el apartado; las fechas ya estaban tomadas. Reembolsar o reubicar.'
     where id = r.id
    returning * into r;
  end;
  return r;
end $$;

-- ── Noches ocupadas por habitación (para el calendario público; sin datos personales)
create or replace function public.perla_noches_ocupadas(p_desde date, p_hasta date)
returns table (habitacion text, noche date)
language sql stable security definer set search_path = public as $$
  select r.habitacion, d::date as noche
    from perla_reservas r,
         generate_series(greatest(r.entrada, p_desde), least(r.salida, p_hasta) - 1, interval '1 day') d
   where r.periodo && daterange(p_desde, p_hasta, '[)')
     and (r.estado in ('pagada', 'bloqueada')
          or (r.estado = 'apartada' and r.apartada_hasta > now()))
$$;

-- Solo el servidor (service role) llama estas funciones.
-- Nota: btree_gist queda en el esquema public (el asesor de Supabase lo avisa;
-- es inofensivo). Si lo quieres mover: create schema extensions; alter extension btree_gist set schema extensions;
revoke all on function public.perla_apartar(text, date, date, int, text, text, text, int, int) from public, anon, authenticated;
revoke all on function public.perla_confirmar_pago(text, text) from public, anon, authenticated;
revoke all on function public.perla_noches_ocupadas(date, date) from public, anon, authenticated;
revoke execute on function public.fn_perla_staff() from anon;
