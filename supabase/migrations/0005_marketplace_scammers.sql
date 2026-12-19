-- =============================================================
-- NexVenta Marketplace — Estafadores privados
-- Migración 0005: registro privado de estafadores
-- Proyecto Supabase: lxiomidrlsyrsybwbjaq
--
-- Aditiva e idempotente: no modifica tablas, funciones ni
-- triggers existentes y no toca Storage. Toda la información es
-- privada del dueño: el feed, el storefront y el sitemap nunca
-- leen esta tabla.
-- No aplicar sin autorización explícita del dueño.
-- =============================================================

create table if not exists public.marketplace_scammers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 120),
  phone text not null check (char_length(btrim(phone)) between 1 and 40),
  phone_digits text generated always as (regexp_replace(phone, '[^0-9]', '', 'g')) stored,
  address text not null default '' check (char_length(address) <= 300),
  details text not null default '' check (char_length(details) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_scammers_phone_digits_check
    check (char_length(phone_digits) between 5 and 15)
);

create unique index if not exists marketplace_scammers_user_phone_unique
  on public.marketplace_scammers (user_id, phone_digits);

create index if not exists marketplace_scammers_user_updated_idx
  on public.marketplace_scammers (user_id, updated_at desc);

drop trigger if exists marketplace_scammers_touch_updated_at
  on public.marketplace_scammers;
create trigger marketplace_scammers_touch_updated_at
  before update on public.marketplace_scammers
  for each row execute function public.touch_updated_at();

alter table public.marketplace_scammers enable row level security;

drop policy if exists marketplace_scammers_own on public.marketplace_scammers;
create policy marketplace_scammers_own on public.marketplace_scammers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.marketplace_scammers from public;
revoke all on public.marketplace_scammers from anon;
revoke all on public.marketplace_scammers from authenticated;
revoke all on public.marketplace_scammers from service_role;

grant select, insert, update, delete on public.marketplace_scammers
  to authenticated;
