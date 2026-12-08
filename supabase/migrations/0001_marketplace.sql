-- =============================================================
-- NexVenta Marketplace independiente
-- Migración base: esquema, triggers, RPCs, RLS y Storage
-- Proyecto Supabase: lxiomidrlsyrsybwbjaq
-- Idempotente: se puede volver a ejecutar sin duplicar objetos.
-- =============================================================

-- -------------------------------------------------------------
-- 1. Secuencia de códigos de referencia
-- -------------------------------------------------------------
create sequence if not exists public.marketplace_reference_seq start 1;

-- Solo se usa desde next_marketplace_reference_code(); nadie más
-- necesita consumir ni mover la secuencia directamente.
revoke all on sequence public.marketplace_reference_seq from public;
revoke all on sequence public.marketplace_reference_seq from anon;
revoke all on sequence public.marketplace_reference_seq from authenticated;

-- -------------------------------------------------------------
-- 2. Categorías del marketplace
-- -------------------------------------------------------------
create table if not exists public.marketplace_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists marketplace_categories_user_name_unique
  on public.marketplace_categories (user_id, lower(name));

create unique index if not exists marketplace_categories_user_slug_unique
  on public.marketplace_categories (user_id, slug);

-- Necesario para las FKs compuestas: una categoría solo puede usarse
-- dentro del mismo user_id.
create unique index if not exists marketplace_categories_id_user_unique
  on public.marketplace_categories (id, user_id);

-- -------------------------------------------------------------
-- 3. Publicaciones
-- -------------------------------------------------------------
create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  slug text check (slug is null or slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  reference_code text check (reference_code is null or reference_code ~ '^NV-[0-9]{4,}$'),
  description text not null default '' check (char_length(description) <= 2000),
  price_usd numeric(12, 2) check (price_usd is null or price_usd > 0),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'unpublished')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_listings_category_fk
    foreign key (category_id, user_id)
    references public.marketplace_categories (id, user_id) on delete restrict
);

create unique index if not exists marketplace_listings_user_slug_unique
  on public.marketplace_listings (user_id, slug);

create unique index if not exists marketplace_listings_user_reference_unique
  on public.marketplace_listings (user_id, reference_code);

-- Necesario para la FK compuesta de las imágenes.
create unique index if not exists marketplace_listings_id_user_unique
  on public.marketplace_listings (id, user_id);

create index if not exists marketplace_listings_user_status_updated_idx
  on public.marketplace_listings (user_id, status, updated_at desc);

-- -------------------------------------------------------------
-- 4. Imágenes de las publicaciones
-- -------------------------------------------------------------
create table if not exists public.marketplace_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null,
  storage_path text not null unique,
  alt_text text not null default '' check (char_length(alt_text) <= 200),
  sort_order integer not null check (sort_order between 0 and 4),
  created_at timestamptz not null default now(),
  constraint marketplace_images_listing_fk
    foreign key (listing_id, user_id)
    references public.marketplace_listings (id, user_id) on delete cascade,
  -- Deferrable: el RPC de reordenamiento intercambia posiciones en una
  -- sola sentencia sin violar la unicidad de forma transitoria.
  constraint marketplace_images_sort_unique
    unique (listing_id, sort_order) deferrable initially deferred
);

-- -------------------------------------------------------------
-- 5. Ajustes del negocio
-- -------------------------------------------------------------
create table if not exists public.marketplace_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  store_name text not null default 'NexVenta'
    check (char_length(btrim(store_name)) between 1 and 80),
  whatsapp_number text
    check (whatsapp_number is null or whatsapp_number ~ '^[0-9]{8,15}$'),
  hero_title text not null
    default 'Electrodomésticos y hogar, directo por WhatsApp.'
    check (char_length(btrim(hero_title)) between 1 and 120),
  hero_subtitle text not null
    default 'Un catálogo ordenado, con precios en USD y compra directa por WhatsApp.'
    check (char_length(btrim(hero_subtitle)) between 1 and 200),
  seo_title text not null
    default 'Electrodomésticos y hogar, directo por WhatsApp'
    check (char_length(btrim(seo_title)) between 1 and 80),
  seo_description text not null
    default 'Compra electrodomésticos y artículos para el hogar en NexVenta. Precios en USD y compra coordinada por WhatsApp.'
    check (char_length(btrim(seo_description)) between 1 and 200),
  last_rebuild_requested_at timestamptz,
  updated_at timestamptz not null default now()
);

-- -------------------------------------------------------------
-- 6. updated_at automático
-- -------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists marketplace_categories_touch_updated_at
  on public.marketplace_categories;
create trigger marketplace_categories_touch_updated_at
  before update on public.marketplace_categories
  for each row execute function public.touch_updated_at();

drop trigger if exists marketplace_listings_touch_updated_at
  on public.marketplace_listings;
create trigger marketplace_listings_touch_updated_at
  before update on public.marketplace_listings
  for each row execute function public.touch_updated_at();

drop trigger if exists marketplace_settings_touch_updated_at
  on public.marketplace_settings;
create trigger marketplace_settings_touch_updated_at
  before update on public.marketplace_settings
  for each row execute function public.touch_updated_at();

-- -------------------------------------------------------------
-- 7. Triggers de integridad
-- -------------------------------------------------------------

-- El slug de una categoría es estable: renombrar solo cambia name.
create or replace function public.marketplace_categories_freeze_slug()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.slug is distinct from old.slug then
    raise exception 'El slug de la categoría no se puede cambiar'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists marketplace_categories_freeze_slug
  on public.marketplace_categories;
create trigger marketplace_categories_freeze_slug
  before update on public.marketplace_categories
  for each row execute function public.marketplace_categories_freeze_slug();

-- El slug, el código y la fecha de publicación quedan congelados al
-- fijar published_at. Se comparan con is distinct from para que un
-- update que no los toca no falle.
create or replace function public.marketplace_listings_freeze_identity()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.published_at is not null then
    if new.slug is distinct from old.slug
      or new.reference_code is distinct from old.reference_code
      or new.published_at is distinct from old.published_at then
      raise exception 'No se puede cambiar el slug, el código ni la fecha de publicación de una publicación ya publicada'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists marketplace_listings_freeze_identity
  on public.marketplace_listings;
create trigger marketplace_listings_freeze_identity
  before update on public.marketplace_listings
  for each row execute function public.marketplace_listings_freeze_identity();

-- Al publicar: exige slug, precio y WhatsApp; asigna el código de
-- referencia y la fecha de publicación. Security definer para que la
-- comprobación de settings no dependa de RLS. Las validaciones corren
-- antes de consumir la secuencia para no quemar códigos si falla.
create or replace function public.marketplace_listings_validate_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_whatsapp text;
begin
  if new.status <> 'published' then
    return new;
  end if;

  if new.slug is null then
    raise exception 'La publicación necesita un slug antes de publicar'
      using errcode = '23514';
  end if;

  if new.price_usd is null or new.price_usd <= 0 then
    raise exception 'La publicación necesita un precio mayor que cero'
      using errcode = '23514';
  end if;

  select s.whatsapp_number
    into v_whatsapp
  from public.marketplace_settings s
  where s.user_id = new.user_id;

  if v_whatsapp is null then
    raise exception 'Configura el WhatsApp antes de publicar'
      using errcode = '23514';
  end if;

  if new.reference_code is null then
    new.reference_code := public.next_marketplace_reference_code();
  end if;

  new.published_at := coalesce(new.published_at, now());

  return new;
end;
$$;

drop trigger if exists marketplace_listings_validate_publish
  on public.marketplace_listings;
create trigger marketplace_listings_validate_publish
  before insert or update on public.marketplace_listings
  for each row execute function public.marketplace_listings_validate_publish();

-- Máximo 5 imágenes por publicación.
create or replace function public.marketplace_images_max_five()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  select count(*)
    into v_count
  from public.marketplace_images i
  where i.listing_id = new.listing_id;

  if v_count >= 5 then
    raise exception 'Una publicación admite como máximo 5 imágenes'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists marketplace_images_max_five
  on public.marketplace_images;
create trigger marketplace_images_max_five
  before insert on public.marketplace_images
  for each row execute function public.marketplace_images_max_five();

-- No se puede dejar el WhatsApp vacío ni borrar la fila de settings si
-- el usuario tiene publicaciones publicadas. Security definer y filtrado
-- por user_id para que RLS no pueda ocultar las publicaciones y saltarse
-- la comprobación.
create or replace function public.marketplace_settings_whatsapp_required()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if exists (
      select 1
      from public.marketplace_listings l
      where l.user_id = old.user_id
        and l.status = 'published'
    ) then
      raise exception 'No se puede borrar el WhatsApp mientras haya publicaciones publicadas'
        using errcode = '23514';
    end if;

    return old;
  end if;

  if new.whatsapp_number is null
    and exists (
      select 1
      from public.marketplace_listings l
      where l.user_id = new.user_id
        and l.status = 'published'
    ) then
    raise exception 'No se puede borrar el WhatsApp mientras haya publicaciones publicadas'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists marketplace_settings_whatsapp_required
  on public.marketplace_settings;
create trigger marketplace_settings_whatsapp_required
  before insert or update or delete on public.marketplace_settings
  for each row execute function public.marketplace_settings_whatsapp_required();

-- -------------------------------------------------------------
-- 8. Generador de códigos de referencia
-- -------------------------------------------------------------
create or replace function public.next_marketplace_reference_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_code text;
  v_n bigint;
begin
  if v_user is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  loop
    v_n := nextval('public.marketplace_reference_seq');
    v_code := 'NV-' || lpad(v_n::text, 4, '0');

    exit when not exists (
      select 1
      from public.marketplace_listings l
      where l.user_id = v_user
        and l.reference_code = v_code
    );
  end loop;

  return v_code;
end;
$$;

revoke all on function public.next_marketplace_reference_code() from public;
revoke all on function public.next_marketplace_reference_code() from anon;
grant execute on function public.next_marketplace_reference_code() to authenticated;

-- -------------------------------------------------------------
-- 9. RPCs de reordenamiento
-- -------------------------------------------------------------

-- Reordena todas las imágenes de una publicación. El array debe
-- contener exactamente los ids de sus imágenes (no parciales).
create or replace function public.reorder_marketplace_images(
  p_listing_id uuid,
  p_image_ids uuid[]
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

  if p_image_ids is null then
    raise exception 'Falta el orden de las imágenes' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.marketplace_listings l
    where l.id = p_listing_id
      and l.user_id = v_user
  ) then
    raise exception 'Publicación no válida' using errcode = '42501';
  end if;

  select count(*)
    into v_total
  from public.marketplace_images i
  where i.listing_id = p_listing_id
    and i.user_id = v_user;

  select count(distinct u.image_id)
    into v_distinct
  from unnest(p_image_ids) as u(image_id);

  if cardinality(p_image_ids) <> v_total or v_distinct <> v_total then
    raise exception 'El orden debe incluir todas las imágenes de la publicación'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_image_ids) as u(image_id)
    where not exists (
      select 1
      from public.marketplace_images i
      where i.id = u.image_id
        and i.listing_id = p_listing_id
        and i.user_id = v_user
    )
  ) then
    raise exception 'Imagen no válida' using errcode = '42501';
  end if;

  update public.marketplace_images i
  set sort_order = (u.ord - 1)::integer
  from unnest(p_image_ids) with ordinality as u(image_id, ord)
  where i.id = u.image_id
    and i.listing_id = p_listing_id
    and i.user_id = v_user;
end;
$$;

-- Reordena todas las categorías del usuario. El array debe contener
-- exactamente los ids de sus categorías (no parciales).
create or replace function public.reorder_marketplace_categories(
  p_category_ids uuid[]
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

  if p_category_ids is null then
    raise exception 'Falta el orden de las categorías' using errcode = '22023';
  end if;

  select count(*)
    into v_total
  from public.marketplace_categories c
  where c.user_id = v_user;

  select count(distinct u.category_id)
    into v_distinct
  from unnest(p_category_ids) as u(category_id);

  if cardinality(p_category_ids) <> v_total or v_distinct <> v_total then
    raise exception 'El orden debe incluir todas las categorías del usuario'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_category_ids) as u(category_id)
    where not exists (
      select 1
      from public.marketplace_categories c
      where c.id = u.category_id
        and c.user_id = v_user
    )
  ) then
    raise exception 'Categoría no válida' using errcode = '42501';
  end if;

  update public.marketplace_categories c
  set sort_order = (u.ord - 1)::integer
  from unnest(p_category_ids) with ordinality as u(category_id, ord)
  where c.id = u.category_id
    and c.user_id = v_user;
end;
$$;

revoke all on function public.reorder_marketplace_images(uuid, uuid[]) from public;
revoke all on function public.reorder_marketplace_images(uuid, uuid[]) from anon;
grant execute on function public.reorder_marketplace_images(uuid, uuid[]) to authenticated;

revoke all on function public.reorder_marketplace_categories(uuid[]) from public;
revoke all on function public.reorder_marketplace_categories(uuid[]) from anon;
grant execute on function public.reorder_marketplace_categories(uuid[]) to authenticated;

-- -------------------------------------------------------------
-- 10. RLS
-- -------------------------------------------------------------
alter table public.marketplace_categories enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.marketplace_images enable row level security;
alter table public.marketplace_settings enable row level security;

drop policy if exists marketplace_categories_own on public.marketplace_categories;
create policy marketplace_categories_own on public.marketplace_categories
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists marketplace_listings_own on public.marketplace_listings;
create policy marketplace_listings_own on public.marketplace_listings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists marketplace_images_own on public.marketplace_images;
create policy marketplace_images_own on public.marketplace_images
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists marketplace_settings_own on public.marketplace_settings;
create policy marketplace_settings_own on public.marketplace_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- -------------------------------------------------------------
-- 11. Privilegios
-- -------------------------------------------------------------

-- Revocar todo primero evita que los privilegios por defecto de
-- Supabase dejen DELETE concedido en categorías, publicaciones y ajustes.
revoke all on public.marketplace_categories from authenticated;
revoke all on public.marketplace_listings from authenticated;
revoke all on public.marketplace_images from authenticated;
revoke all on public.marketplace_settings from authenticated;

grant select, insert, update on public.marketplace_categories to authenticated;
grant select, insert, update on public.marketplace_listings to authenticated;
grant select, insert, update, delete on public.marketplace_images to authenticated;
grant select, insert, update on public.marketplace_settings to authenticated;

revoke all on public.marketplace_categories from anon;
revoke all on public.marketplace_listings from anon;
revoke all on public.marketplace_images from anon;
revoke all on public.marketplace_settings from anon;

-- service_role bypassa RLS, pero PostgREST igual exige privilegios de
-- tabla. El feed solo lee; el rebuild lee y hace upsert de
-- last_rebuild_requested_at. Los privilegios por defecto de este
-- proyecto solo conceden Dxtm, así que se otorgan explícitamente.
grant select on public.marketplace_categories to service_role;
grant select on public.marketplace_listings to service_role;
grant select on public.marketplace_images to service_role;
grant select, insert, update on public.marketplace_settings to service_role;

-- -------------------------------------------------------------
-- 12. Storage privado de imágenes del marketplace
-- -------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marketplace-images',
  'marketplace-images',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- La ruta es <user_id>/<listing_id>/<uuid>.<ext>. El primer segmento
-- debe coincidir con el usuario autenticado.
drop policy if exists marketplace_storage_images_own on storage.objects;
create policy marketplace_storage_images_own on storage.objects
  for all to authenticated
  using (
    bucket_id = 'marketplace-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'marketplace-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
