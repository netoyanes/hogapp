-- Art Week MX · respaldo de registros de artweek.mx (api/signup.js).
-- Cada registro se guarda aquí además de en Brevo, para no perder ninguno si
-- Brevo aún no está listo o falla. La landing solo puede INSERTAR (anon);
-- nadie puede leer estos datos con la anon key. Se consultan desde el SQL
-- editor de Supabase o con la service role.
--
-- Exportar para importar en Brevo (Contacts → Import → CSV):
--   select email, phone, language, wa_optin, sms_optin, consent_version, consent_at
--   from artweek_signups where brevo_synced = false order by created_at;

create table if not exists public.artweek_signups (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  email           text not null check (char_length(email) between 3 and 254),
  phone           text check (phone is null or phone ~ '^\+[0-9]{8,15}$'),
  email_optin     boolean not null default false,
  wa_optin        boolean not null default false,
  sms_optin       boolean not null default false,
  language        text check (language in ('en', 'es')),
  source          text check (char_length(source) <= 60),
  consent_version text check (char_length(consent_version) <= 30),
  consent_at      timestamptz,
  brevo_synced    boolean not null default false,
  user_agent      text check (char_length(user_agent) <= 300)
);

create index if not exists artweek_signups_email_idx on public.artweek_signups (lower(email));

alter table public.artweek_signups enable row level security;

drop policy if exists "artweek_signups_insert_anon" on public.artweek_signups;
create policy "artweek_signups_insert_anon" on public.artweek_signups
  for insert to anon with check (email_optin = true);

-- Sin políticas de select/update/delete: la anon key no puede leer ni borrar.
revoke select, update, delete on public.artweek_signups from anon, authenticated;
grant insert on public.artweek_signups to anon;
