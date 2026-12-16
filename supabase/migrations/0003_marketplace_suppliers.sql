-- =============================================================
-- NexVenta Marketplace — Proveedores y plantillas de vale
-- Migración 0003: proveedores privados, vales y asignación a publicaciones
-- Proyecto Supabase: lxiomidrlsyrsybwbjaq
--
-- Aditiva: no modifica tablas, triggers ni funciones existentes y no
-- toca Storage. Toda la información es privada del dueño.
-- No aplicar sin autorización explícita del dueño.
-- =============================================================

-- -------------------------------------------------------------
-- 1. Proveedores
--
-- El teléfono, email y notas son privados: el feed nunca los lee
-- ni los publica.
-- -------------------------------------------------------------
create table if not exists public.marketplace_suppliers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  contact_name text not null default '' check (char_length(contact_name) <= 120),
  phone text not null default '' check (char_length(phone) <= 40),
  email text not null default '' check (
    char_length(email) <= 160
    and (
      email = ''
      or email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
  ),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists marketplace_suppliers_user_name_unique
  on public.marketplace_suppliers (user_id, lower(name));

-- Necesario para las FKs compuestas: un proveedor solo puede usarse
-- dentro del mismo user_id.
create unique index if not exists marketplace_suppliers_id_user_unique
  on public.marketplace_suppliers (id, user_id);

-- -------------------------------------------------------------
-- 2. Plantillas de vale de un proveedor
-- -------------------------------------------------------------
create table if not exists public.marketplace_supplier_vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  supplier_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  body text not null check (
    char_length(btrim(body)) >= 1
    and char_length(body) <= 1250
  ),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_supplier_vouchers_supplier_fk
    foreign key (supplier_id, user_id)
    references public.marketplace_suppliers (id, user_id) on delete cascade
);

create unique index if not exists marketplace_supplier_vouchers_supplier_name_unique
  on public.marketplace_supplier_vouchers (supplier_id, lower(name));

create index if not exists marketplace_supplier_vouchers_user_supplier_sort_idx
  on public.marketplace_supplier_vouchers (user_id, supplier_id, sort_order);

-- -------------------------------------------------------------
-- 3. Asignación de proveedor a una publicación
--
-- Sin triggers ni columnas nuevas en marketplace_listings: la
-- relación vive solo en esta tabla privada.
-- -------------------------------------------------------------
create table if not exists public.marketplace_listing_suppliers (
  listing_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  supplier_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_listing_suppliers_listing_fk
    foreign key (listing_id, user_id)
    references public.marketplace_listings (id, user_id) on delete cascade,
  constraint marketplace_listing_suppliers_supplier_fk
    foreign key (supplier_id, user_id)
    references public.marketplace_suppliers (id, user_id) on delete cascade
);

create index if not exists marketplace_listing_suppliers_user_supplier_idx
  on public.marketplace_listing_suppliers (user_id, supplier_id);

-- -------------------------------------------------------------
-- 4. updated_at automático
-- -------------------------------------------------------------
drop trigger if exists marketplace_suppliers_touch_updated_at
  on public.marketplace_suppliers;
create trigger marketplace_suppliers_touch_updated_at
  before update on public.marketplace_suppliers
  for each row execute function public.touch_updated_at();

drop trigger if exists marketplace_supplier_vouchers_touch_updated_at
  on public.marketplace_supplier_vouchers;
create trigger marketplace_supplier_vouchers_touch_updated_at
  before update on public.marketplace_supplier_vouchers
  for each row execute function public.touch_updated_at();

drop trigger if exists marketplace_listing_suppliers_touch_updated_at
  on public.marketplace_listing_suppliers;
create trigger marketplace_listing_suppliers_touch_updated_at
  before update on public.marketplace_listing_suppliers
  for each row execute function public.touch_updated_at();

-- -------------------------------------------------------------
-- 5. RPC de guardado
-- -------------------------------------------------------------

-- Crea o guarda un proveedor completo (metadatos + vales) en una
-- sola transacción. `p_supplier_id` nulo crea; un id actualiza.
-- Todo se valida antes de mutar cualquier fila.
create or replace function public.save_marketplace_supplier(
  p_supplier_id uuid,
  p_name text,
  p_contact_name text,
  p_phone text,
  p_email text,
  p_notes text,
  p_vouchers jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid := p_supplier_id;
  v_name text := btrim(coalesce(p_name, ''));
  v_contact text := btrim(coalesce(p_contact_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_email text := btrim(coalesce(p_email, ''));
  v_notes text := coalesce(p_notes, '');
  v_vouchers jsonb := p_vouchers;
  v_voucher_names text[] := '{}'::text[];
  v_item record;
  v_voucher_name text;
  v_voucher_body text;
begin
  if v_user is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  if v_vouchers is null or jsonb_typeof(v_vouchers) <> 'array' then
    raise exception 'Los vales no son válidos' using errcode = '22023';
  end if;

  if char_length(v_name) not between 1 and 80 then
    raise exception 'El nombre del proveedor debe tener entre 1 y 80 caracteres'
      using errcode = '22023';
  end if;

  if char_length(v_contact) > 120 then
    raise exception 'La persona de contacto admite hasta 120 caracteres'
      using errcode = '22023';
  end if;

  if char_length(v_phone) > 40 then
    raise exception 'El teléfono admite hasta 40 caracteres'
      using errcode = '22023';
  end if;

  if char_length(v_email) > 160
    or (
      v_email <> ''
      and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    ) then
    raise exception 'El email no es válido' using errcode = '22023';
  end if;

  if char_length(v_notes) > 2000 then
    raise exception 'Las notas admiten hasta 2000 caracteres'
      using errcode = '22023';
  end if;

  if jsonb_array_length(v_vouchers) > 20 then
    raise exception 'Un proveedor admite hasta 20 vales'
      using errcode = '22023';
  end if;

  for v_item in
    select e.value
    from jsonb_array_elements(v_vouchers) with ordinality as e(value, ord)
    order by e.ord
  loop
    if jsonb_typeof(v_item.value) <> 'object' then
      raise exception 'Los vales no son válidos' using errcode = '22023';
    end if;

    if jsonb_typeof(v_item.value -> 'name') is distinct from 'string'
      or jsonb_typeof(v_item.value -> 'body') is distinct from 'string' then
      raise exception 'Los vales no son válidos' using errcode = '22023';
    end if;

    v_voucher_name := btrim(v_item.value ->> 'name');
    v_voucher_body := v_item.value ->> 'body';

    if char_length(v_voucher_name) not between 1 and 60 then
      raise exception 'El nombre del vale debe tener entre 1 y 60 caracteres'
        using errcode = '22023';
    end if;

    if char_length(btrim(v_voucher_body)) < 1
      or char_length(v_voucher_body) > 1250 then
      raise exception 'El texto del vale debe tener entre 1 y 1250 caracteres'
        using errcode = '22023';
    end if;

    if lower(v_voucher_name) = any (v_voucher_names) then
      raise exception 'Ya existe un vale con ese nombre en este proveedor.'
        using errcode = '23505';
    end if;

    v_voucher_names := array_append(v_voucher_names, lower(v_voucher_name));
  end loop;

  if p_supplier_id is not null then
    if not exists (
      select 1
      from public.marketplace_suppliers s
      where s.id = p_supplier_id
        and s.user_id = v_user
    ) then
      raise exception 'Proveedor no válido' using errcode = '42501';
    end if;
  end if;

  if exists (
    select 1
    from public.marketplace_suppliers s
    where s.user_id = v_user
      and lower(s.name) = lower(v_name)
      and (p_supplier_id is null or s.id <> p_supplier_id)
  ) then
    raise exception 'Ya existe un proveedor con ese nombre.'
      using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.marketplace_suppliers (
      user_id,
      name,
      contact_name,
      phone,
      email,
      notes
    )
    values (
      v_user,
      v_name,
      v_contact,
      v_phone,
      v_email,
      v_notes
    )
    returning id into v_id;
  else
    update public.marketplace_suppliers
    set name = v_name,
        contact_name = v_contact,
        phone = v_phone,
        email = v_email,
        notes = v_notes
    where id = v_id
      and user_id = v_user;
  end if;

  delete from public.marketplace_supplier_vouchers
  where supplier_id = v_id
    and user_id = v_user;

  if jsonb_array_length(v_vouchers) > 0 then
    insert into public.marketplace_supplier_vouchers (
      user_id,
      supplier_id,
      name,
      body,
      sort_order
    )
    select
      v_user,
      v_id,
      btrim(e.value ->> 'name'),
      e.value ->> 'body',
      (e.ord - 1)::integer
    from jsonb_array_elements(v_vouchers) with ordinality as e(value, ord);
  end if;

  return v_id;
end;
$$;

revoke all on function public.save_marketplace_supplier(uuid, text, text, text, text, text, jsonb)
  from public;
revoke all on function public.save_marketplace_supplier(uuid, text, text, text, text, text, jsonb)
  from anon;
revoke all on function public.save_marketplace_supplier(uuid, text, text, text, text, text, jsonb)
  from service_role;
grant execute on function public.save_marketplace_supplier(uuid, text, text, text, text, text, jsonb)
  to authenticated;

-- -------------------------------------------------------------
-- 6. RLS
-- -------------------------------------------------------------
alter table public.marketplace_suppliers enable row level security;
alter table public.marketplace_supplier_vouchers enable row level security;
alter table public.marketplace_listing_suppliers enable row level security;

drop policy if exists marketplace_suppliers_own on public.marketplace_suppliers;
create policy marketplace_suppliers_own on public.marketplace_suppliers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists marketplace_supplier_vouchers_own
  on public.marketplace_supplier_vouchers;
create policy marketplace_supplier_vouchers_own
  on public.marketplace_supplier_vouchers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists marketplace_listing_suppliers_own
  on public.marketplace_listing_suppliers;
create policy marketplace_listing_suppliers_own
  on public.marketplace_listing_suppliers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- -------------------------------------------------------------
-- 7. Privilegios
-- -------------------------------------------------------------
revoke all on public.marketplace_suppliers from public;
revoke all on public.marketplace_suppliers from anon;
revoke all on public.marketplace_suppliers from authenticated;
revoke all on public.marketplace_suppliers from service_role;

revoke all on public.marketplace_supplier_vouchers from public;
revoke all on public.marketplace_supplier_vouchers from anon;
revoke all on public.marketplace_supplier_vouchers from authenticated;
revoke all on public.marketplace_supplier_vouchers from service_role;

revoke all on public.marketplace_listing_suppliers from public;
revoke all on public.marketplace_listing_suppliers from anon;
revoke all on public.marketplace_listing_suppliers from authenticated;
revoke all on public.marketplace_listing_suppliers from service_role;

-- El feed no necesita estas tablas: solo el backoffice autenticado
-- puede leerlas y editarlas.
grant select, insert, update, delete on public.marketplace_suppliers
  to authenticated;
grant select, insert, update, delete on public.marketplace_supplier_vouchers
  to authenticated;
grant select, insert, update, delete on public.marketplace_listing_suppliers
  to authenticated;
