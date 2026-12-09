-- Doña Concha · menú navideño (/navidad). Ya aplicado en el proyecto de HOG APP.
-- Se guarda aquí como referencia del esquema; ver supabase/functions/concha-navidad.

-- migración: navidad_dona_concha
-- Doña Concha · menú navideño (/navidad). Pedidos de paquetes con anticipo.
-- El público no toca estas tablas: todo pasa por la edge function concha-navidad.

create sequence if not exists public.navidad_folio_seq;

create table if not exists public.navidad_paquetes (
  id text primary key,
  nombre text not null,
  descripcion text not null default '',
  precio_centavos int not null check (precio_centavos > 0),
  guarniciones_n int not null default 0 check (guarniciones_n between 0 and 5),
  horas_anticipacion int not null default 24 check (horas_anticipacion >= 0),
  agotado boolean not null default false,
  activo boolean not null default true,
  orden int not null default 0,
  foto_url text
);

create table if not exists public.navidad_guarniciones (
  id text primary key,
  nombre text not null,
  corto text not null default '',
  activo boolean not null default true,
  orden int not null default 0
);

create table if not exists public.navidad_ajustes (
  id int primary key default 1 check (id = 1),
  pedidos_abiertos boolean not null default true,
  anticipo_pct int not null default 50 check (anticipo_pct between 0 and 100),
  hora_desde time,
  hora_hasta time,
  fecha_primera date,
  fecha_ultima date,
  fechas_cerradas date[] not null default '{}',
  tope_paquetes_dia int check (tope_paquetes_dia is null or tope_paquetes_dia > 0),
  aviso text
);

create table if not exists public.navidad_pedidos (
  id uuid primary key default gen_random_uuid(),
  folio text not null unique default ('N-' || lpad(nextval('public.navidad_folio_seq')::text, 4, '0')),
  token uuid not null unique default gen_random_uuid(),
  items jsonb not null,
  paquetes_n int not null check (paquetes_n > 0),
  fecha date not null,
  hora time not null,
  nombre text not null,
  whatsapp text not null,
  notas text,
  total_centavos int not null check (total_centavos > 0),
  anticipo_centavos int not null check (anticipo_centavos >= 0),
  pagado_centavos int not null default 0,
  forma_anticipo text not null default 'efectivo' check (forma_anticipo in ('tarjeta', 'efectivo')),
  estado text not null default 'nuevo' check (estado in ('nuevo', 'confirmado', 'listo', 'entregado', 'cancelado')),
  aviso_negocio_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists navidad_pedidos_fecha_idx on public.navidad_pedidos (fecha, hora);

create table if not exists public.navidad_pagos (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.navidad_pedidos(id) on delete cascade,
  concepto text not null check (concepto in ('anticipo', 'liquidacion')),
  metodo text not null check (metodo in ('tarjeta', 'efectivo')),
  centavos int not null check (centavos > 0),
  estado text not null default 'pagado' check (estado in ('abierto', 'pagado', 'cancelado')),
  checkout_id text unique,
  pago_id text,
  registrado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  pagado_at timestamptz
);
create index if not exists navidad_pagos_pedido_idx on public.navidad_pagos (pedido_id);

-- pagado_centavos del pedido = suma de sus pagos en estado 'pagado'.
create or replace function public.navidad_recalcular_pagado() returns trigger
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce(new.pedido_id, old.pedido_id);
begin
  update navidad_pedidos p
     set pagado_centavos = coalesce((select sum(centavos) from navidad_pagos where pedido_id = v and estado = 'pagado'), 0),
         updated_at = now()
   where p.id = v;
  return null;
end $$;

drop trigger if exists navidad_pagos_recalcular on public.navidad_pagos;
create trigger navidad_pagos_recalcular after insert or update or delete on public.navidad_pagos
  for each row execute function public.navidad_recalcular_pagado();

create or replace function public.fn_navidad_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select hog_role() in ('MASTER', 'C_LEVEL', 'DEV')
      or exists (select 1 from user_apps where user_id = auth.uid() and app = 'navidad')
$$;
revoke execute on function public.fn_navidad_staff() from anon;
revoke execute on function public.navidad_recalcular_pagado() from anon, authenticated, public;

alter table public.navidad_paquetes enable row level security;
alter table public.navidad_guarniciones enable row level security;
alter table public.navidad_ajustes enable row level security;
alter table public.navidad_pedidos enable row level security;
alter table public.navidad_pagos enable row level security;

create policy navidad_paquetes_staff on public.navidad_paquetes for all to authenticated using (fn_navidad_staff()) with check (fn_navidad_staff());
create policy navidad_guarniciones_staff on public.navidad_guarniciones for all to authenticated using (fn_navidad_staff()) with check (fn_navidad_staff());
create policy navidad_ajustes_staff_sel on public.navidad_ajustes for select to authenticated using (fn_navidad_staff());
create policy navidad_ajustes_staff_upd on public.navidad_ajustes for update to authenticated using (fn_navidad_staff()) with check (fn_navidad_staff());
create policy navidad_pedidos_staff_sel on public.navidad_pedidos for select to authenticated using (fn_navidad_staff());
create policy navidad_pedidos_staff_upd on public.navidad_pedidos for update to authenticated using (fn_navidad_staff()) with check (fn_navidad_staff());
create policy navidad_pagos_staff_sel on public.navidad_pagos for select to authenticated using (fn_navidad_staff());
-- El staff solo registra efectivo; los cobros con tarjeta los escribe la función.
create policy navidad_pagos_staff_ins on public.navidad_pagos for insert to authenticated
  with check (fn_navidad_staff() and metodo = 'efectivo' and estado = 'pagado' and checkout_id is null);
create policy navidad_pagos_staff_upd on public.navidad_pagos for update to authenticated
  using (fn_navidad_staff() and metodo = 'efectivo') with check (fn_navidad_staff() and metodo = 'efectivo');

insert into public.navidad_ajustes (id) values (1) on conflict do nothing;

insert into public.navidad_paquetes (id, nombre, descripcion, precio_centavos, guarniciones_n, horas_anticipacion, orden) values
  ('lasana', 'Lasaña', 'De carne, bien gratinada. Con ensalada fresca y pan.', 235000, 0, 24, 1),
  ('pollo-coreano', 'Pollo coreano', 'Crujiente, con su salsa aparte. Con dos guarniciones a elegir.', 255000, 2, 24, 2),
  ('pechuga-rellena', 'Pechuga rellena', 'Rebanada y bañada en su salsa. Con dos guarniciones a elegir.', 260000, 2, 24, 3),
  ('short-rib', 'Short rib glaseado', 'Costilla de res a cocción lenta. Con dos guarniciones a elegir.', 360000, 2, 72, 4)
on conflict do nothing;

insert into public.navidad_guarniciones (id, nombre, corto, orden) values
  ('pure', 'Puré de papa', 'Puré', 1),
  ('macarrones', 'Macarrones con queso', 'Macarrones', 2),
  ('col', 'Ensalada de col', 'Ensalada de col', 3)
on conflict do nothing;

-- migración: navidad_transferencia_y_correo
alter table public.navidad_pedidos drop constraint if exists navidad_pedidos_forma_anticipo_check;
alter table public.navidad_pedidos add constraint navidad_pedidos_forma_anticipo_check check (forma_anticipo in ('tarjeta', 'efectivo', 'transferencia'));
alter table public.navidad_pagos drop constraint if exists navidad_pagos_metodo_check;
alter table public.navidad_pagos add constraint navidad_pagos_metodo_check check (metodo in ('tarjeta', 'efectivo', 'transferencia'));

alter table public.navidad_ajustes
  add column if not exists spei_banco text,
  add column if not exists spei_titular text,
  add column if not exists spei_clabe text check (spei_clabe is null or spei_clabe ~ '^\d{18}$'),
  add column if not exists correo_pedidos text,
  add column if not exists tarjeta_activa boolean not null default false;
-- Los datos del banco y el correo se llenan desde HOG APP → Fechas y ajustes.

drop policy if exists navidad_pagos_staff_ins on public.navidad_pagos;
create policy navidad_pagos_staff_ins on public.navidad_pagos for insert to authenticated
  with check (fn_navidad_staff() and metodo in ('efectivo', 'transferencia') and estado = 'pagado' and checkout_id is null);
drop policy if exists navidad_pagos_staff_upd on public.navidad_pagos;
create policy navidad_pagos_staff_upd on public.navidad_pagos for update to authenticated
  using (fn_navidad_staff() and metodo in ('efectivo', 'transferencia')) with check (fn_navidad_staff() and metodo in ('efectivo', 'transferencia'));
