-- =============================================================
-- NexVenta Marketplace — Portada editorial
-- Migración 0002: bloques de portada (secciones y banners)
-- Proyecto Supabase: lxiomidrlsyrsybwbjaq
--
-- Aditiva: no modifica tablas ni datos existentes, no toca Storage.
-- No aplicar sin autorización explícita del dueño.
-- =============================================================

-- -------------------------------------------------------------
-- 1. Bloques de portada
--
-- Una sola tabla para secciones y banners permite ordenarlos de
-- forma global y compartir el estado de activación. El tipo se
-- discrimina con `kind` y la restricción `shape` impide mezclar
-- campos de una sección con los de un banner.
-- -------------------------------------------------------------
create table if not exists public.marketplace_home_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('section', 'banner')),
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,

  -- Sección editorial
  title text,
  subtitle text not null default '',

  -- Banner de afiliado
  brand text,
  headline text,
  description text not null default '',
  affiliate_url text,
  image_path text,
  image_alt text not null default '',
  -- La comisión es privada: el feed nunca la selecciona ni la publica.
  commission_usd numeric(12, 2),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint marketplace_home_blocks_shape check (
    (
      kind = 'section'
      and title is not null
      and char_length(btrim(title)) between 1 and 80
      and char_length(subtitle) <= 200
      and brand is null
      and headline is null
      and description = ''
      and affiliate_url is null
      and image_path is null
      and image_alt = ''
      and commission_usd is null
    )
    or
    (
      kind = 'banner'
      and title is null
      and subtitle = ''
      and brand is not null
      and char_length(btrim(brand)) between 1 and 60
      and headline is not null
      and char_length(btrim(headline)) between 1 and 120
      and char_length(description) <= 240
      and affiliate_url is not null
      and char_length(affiliate_url) <= 2048
      and affiliate_url ~ '^https://[^[:space:]]+$'
      and image_path is not null
      and image_path like user_id::text || '/home-banners/%'
      and char_length(image_alt) <= 200
      and (commission_usd is null or commission_usd >= 0)
    )
  ),

  -- Deferrable: el RPC de orden renumera todos los bloques en una
  -- sola sentencia sin violar la unicidad de forma transitoria.
  constraint marketplace_home_blocks_user_sort_unique
    unique (user_id, sort_order) deferrable initially deferred
);

-- Necesario para la FK compuesta de los productos de sección.
create unique index if not exists marketplace_home_blocks_id_user_unique
  on public.marketplace_home_blocks (id, user_id);

create index if not exists marketplace_home_blocks_user_sort_idx
  on public.marketplace_home_blocks (user_id, sort_order);

-- -------------------------------------------------------------
-- 2. Productos de una sección editorial
-- -------------------------------------------------------------
create table if not exists public.marketplace_home_block_listings (
  block_id uuid not null,
  user_id uuid not null,
  listing_id uuid not null,
  sort_order integer not null check (sort_order between 0 and 7),
  created_at timestamptz not null default now(),

  constraint marketplace_home_block_listings_pkey
    primary key (block_id, listing_id),
  constraint marketplace_home_block_listings_block_fk
    foreign key (block_id, user_id)
    references public.marketplace_home_blocks (id, user_id) on delete cascade,
  constraint marketplace_home_block_listings_listing_fk
    foreign key (listing_id, user_id)
    references public.marketplace_listings (id, user_id) on delete cascade,
  constraint marketplace_home_block_listings_sort_unique
    unique (block_id, sort_order) deferrable initially deferred
);

create index if not exists marketplace_home_block_listings_listing_idx
  on public.marketplace_home_block_listings (listing_id, user_id);

-- -------------------------------------------------------------
-- 3. updated_at y coherencia
-- -------------------------------------------------------------
drop trigger if exists marketplace_home_blocks_touch_updated_at
  on public.marketplace_home_blocks;
create trigger marketplace_home_blocks_touch_updated_at
  before update on public.marketplace_home_blocks
  for each row execute function public.touch_updated_at();

-- La portada admite como máximo 40 bloques activos por usuario. Los
-- inactivos se conservan y no consumen cupo; desactivar libera espacio.
-- El límite vive también en la base para que un cliente no pueda romper
-- el feed. El trigger cubre el alta y la reactivación de un bloque.
create or replace function public.marketplace_home_blocks_max()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not new.is_active then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.is_active then
      return new;
    end if;
  end if;

  if (
    select count(*)
    from public.marketplace_home_blocks b
    where b.user_id = new.user_id
      and b.is_active
  ) >= 40 then
    raise exception 'La portada admite hasta 40 bloques activos' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists marketplace_home_blocks_max on public.marketplace_home_blocks;
create trigger marketplace_home_blocks_max
  before insert or update of is_active on public.marketplace_home_blocks
  for each row execute function public.marketplace_home_blocks_max();

-- Solo las secciones admiten productos. La FK ya garantiza que el
-- bloque existe y pertenece al usuario; este trigger garantiza el tipo.
create or replace function public.marketplace_home_block_listings_require_section()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.marketplace_home_blocks b
    where b.id = new.block_id
      and b.user_id = new.user_id
      and b.kind = 'section'
  ) then
    raise exception 'Solo las secciones admiten productos' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists marketplace_home_block_listings_require_section
  on public.marketplace_home_block_listings;
create trigger marketplace_home_block_listings_require_section
  before insert or update of block_id, user_id
  on public.marketplace_home_block_listings
  for each row execute function public.marketplace_home_block_listings_require_section();

-- Cualquier cambio en los productos de una sección toca el bloque
-- padre. Así el estado «pendiente de publicar» del backoffice también
-- reacciona a los cambios del contenido editorial.
create or replace function public.touch_marketplace_home_block_from_listing()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block_id uuid;
begin
  if tg_op = 'DELETE' then
    v_block_id := old.block_id;
  else
    v_block_id := new.block_id;
  end if;

  update public.marketplace_home_blocks
  set updated_at = now()
  where id = v_block_id;

  return null;
end;
$$;

drop trigger if exists marketplace_home_block_listings_touch_parent
  on public.marketplace_home_block_listings;
create trigger marketplace_home_block_listings_touch_parent
  after insert or update or delete
  on public.marketplace_home_block_listings
  for each row execute function public.touch_marketplace_home_block_from_listing();

-- -------------------------------------------------------------
-- 4. RPCs de edición
-- -------------------------------------------------------------

-- Crea o guarda una sección completa (metadatos + productos) en una
-- sola transacción. `p_block_id` nulo crea; un id actualiza.
create or replace function public.save_marketplace_home_section(
  p_block_id uuid,
  p_title text,
  p_subtitle text,
  p_is_active boolean,
  p_listing_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid := p_block_id;
  v_order integer;
  v_ids uuid[] := coalesce(p_listing_ids, '{}'::uuid[]);
  v_distinct integer;
begin
  if v_user is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then
    raise exception 'El título de la sección debe tener entre 1 y 80 caracteres'
      using errcode = '22023';
  end if;

  if char_length(coalesce(p_subtitle, '')) > 200 then
    raise exception 'El subtítulo admite hasta 200 caracteres' using errcode = '22023';
  end if;

  if cardinality(v_ids) > 8 then
    raise exception 'Una sección admite hasta 8 productos' using errcode = '22023';
  end if;

  select count(distinct u.listing_id)
    into v_distinct
  from unnest(v_ids) as u(listing_id);

  if v_distinct <> cardinality(v_ids) then
    raise exception 'La sección tiene productos duplicados' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(v_ids) as u(listing_id)
    where not exists (
      select 1
      from public.marketplace_listings l
      where l.id = u.listing_id
        and l.user_id = v_user
    )
  ) then
    raise exception 'Producto no válido para la sección' using errcode = '42501';
  end if;

  if v_id is null then
    select coalesce(max(b.sort_order) + 1, 0)
      into v_order
    from public.marketplace_home_blocks b
    where b.user_id = v_user;

    insert into public.marketplace_home_blocks (
      user_id,
      kind,
      sort_order,
      is_active,
      title,
      subtitle
    )
    values (
      v_user,
      'section',
      v_order,
      coalesce(p_is_active, true),
      btrim(p_title),
      coalesce(p_subtitle, '')
    )
    returning id into v_id;
  else
    if not exists (
      select 1
      from public.marketplace_home_blocks b
      where b.id = v_id
        and b.user_id = v_user
        and b.kind = 'section'
    ) then
      raise exception 'Sección no válida' using errcode = '42501';
    end if;

    update public.marketplace_home_blocks
    set title = btrim(p_title),
        subtitle = coalesce(p_subtitle, ''),
        is_active = coalesce(p_is_active, true)
    where id = v_id
      and user_id = v_user;
  end if;

  delete from public.marketplace_home_block_listings
  where block_id = v_id
    and user_id = v_user;

  if cardinality(v_ids) > 0 then
    insert into public.marketplace_home_block_listings (
      block_id,
      user_id,
      listing_id,
      sort_order
    )
    select v_id, v_user, u.listing_id, (u.ord - 1)::integer
    from unnest(v_ids) with ordinality as u(listing_id, ord);
  end if;

  return v_id;
end;
$$;

-- Reordena todos los bloques del usuario. El array debe contener
-- exactamente sus ids (no parciales).
create or replace function public.reorder_marketplace_home_blocks(
  p_block_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_total integer;
  v_distinct integer;
begin
  if v_user is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  if p_block_ids is null then
    raise exception 'Falta el orden de la portada' using errcode = '22023';
  end if;

  select count(*)
    into v_total
  from public.marketplace_home_blocks b
  where b.user_id = v_user;

  select count(distinct u.block_id)
    into v_distinct
  from unnest(p_block_ids) as u(block_id);

  if cardinality(p_block_ids) <> v_total or v_distinct <> v_total then
    raise exception 'El orden debe incluir todos los bloques del usuario'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_block_ids) as u(block_id)
    where not exists (
      select 1
      from public.marketplace_home_blocks b
      where b.id = u.block_id
        and b.user_id = v_user
    )
  ) then
    raise exception 'Bloque no válido' using errcode = '42501';
  end if;

  update public.marketplace_home_blocks b
  set sort_order = (u.ord - 1)::integer
  from unnest(p_block_ids) with ordinality as u(block_id, ord)
  where b.id = u.block_id
    and b.user_id = v_user;
end;
$$;

revoke all on function public.save_marketplace_home_section(uuid, text, text, boolean, uuid[])
  from public;
revoke all on function public.save_marketplace_home_section(uuid, text, text, boolean, uuid[])
  from anon;
grant execute on function public.save_marketplace_home_section(uuid, text, text, boolean, uuid[])
  to authenticated;

revoke all on function public.reorder_marketplace_home_blocks(uuid[]) from public;
revoke all on function public.reorder_marketplace_home_blocks(uuid[]) from anon;
grant execute on function public.reorder_marketplace_home_blocks(uuid[]) to authenticated;

-- -------------------------------------------------------------
-- 5. RLS
-- -------------------------------------------------------------
alter table public.marketplace_home_blocks enable row level security;
alter table public.marketplace_home_block_listings enable row level security;

drop policy if exists marketplace_home_blocks_own on public.marketplace_home_blocks;
create policy marketplace_home_blocks_own on public.marketplace_home_blocks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists marketplace_home_block_listings_own
  on public.marketplace_home_block_listings;
create policy marketplace_home_block_listings_own
  on public.marketplace_home_block_listings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- -------------------------------------------------------------
-- 6. Privilegios
-- -------------------------------------------------------------
revoke all on public.marketplace_home_blocks from authenticated;
revoke all on public.marketplace_home_block_listings from authenticated;

-- Sin DELETE en bloques: la portada se desactiva, no se borra desde
-- la interfaz. El contenido editorial nunca se destruye por accidente.
grant select, insert, update on public.marketplace_home_blocks to authenticated;
grant select, insert, update, delete on public.marketplace_home_block_listings
  to authenticated;

revoke all on public.marketplace_home_blocks from anon;
revoke all on public.marketplace_home_block_listings from anon;

-- El feed solo lee con service_role.
grant select on public.marketplace_home_blocks to service_role;
grant select on public.marketplace_home_block_listings to service_role;
