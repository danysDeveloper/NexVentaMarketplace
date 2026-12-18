-- =============================================================
-- Prueba de aceptación — Borrado de publicaciones NexVenta
-- Ejecutar COMPLETO después de aplicar 0004_marketplace_listing_delete.sql.
-- Termina con ROLLBACK: no deja usuarios ni datos de prueba.
--
-- No consume la secuencia de códigos de referencia: usa reference_code
-- y published_at explícitos en la publicación de prueba.
-- Ejecutar solo con autorización explícita.
-- =============================================================

begin;

-- Preflight: si falta la tabla de 0001, la primera consulta falla con
-- "relation public.marketplace_listings does not exist"; si falta el
-- trigger de 0004, el bloque siguiente falla con un mensaje explícito.
do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    where t.tgname = 'marketplace_listings_touch_settings_on_delete'
      and t.tgrelid = 'public.marketplace_listings'::regclass
      and not t.tgisinternal
  ) then
    raise exception 'FALLO: falta el trigger de 0004_marketplace_listing_delete.sql';
  end if;
end;
$$;

select count(*) from public.marketplace_listings;

-- -------------------------------------------------------------
-- 1. Dos usuarios de prueba
-- -------------------------------------------------------------
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data
)
values
  (
    '00000000-0000-4000-8000-00000000000a',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'delete-a@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  ),
  (
    '00000000-0000-4000-8000-00000000000b',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'delete-b@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  );

-- -------------------------------------------------------------
-- 2. Caso 1: anon y service_role no pueden borrar publicaciones
-- -------------------------------------------------------------
set local role anon;

do $$
declare
  v_sql text := $sql$delete from public.marketplace_listings
    where user_id = '00000000-0000-4000-8000-00000000000a'$sql$;
  v_state text;
  v_msg text;
begin
  begin
    execute v_sql;
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;

  if v_state is distinct from '42501'
    or v_msg not like 'permission denied for table%' then
    raise exception 'FALLO: anon ejecutó "%" (SQLSTATE %, mensaje %)',
      v_sql, coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  raise notice 'OK: anon no puede borrar publicaciones';
end;
$$;

reset role;

set local role service_role;

do $$
declare
  v_sql text := $sql$delete from public.marketplace_listings
    where user_id = '00000000-0000-4000-8000-00000000000a'$sql$;
  v_state text;
  v_msg text;
begin
  begin
    execute v_sql;
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;

  if v_state is distinct from '42501'
    or v_msg not like 'permission denied for table%' then
    raise exception 'FALLO: service_role ejecutó "%" (SQLSTATE %, mensaje %)',
      v_sql, coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  raise notice 'OK: service_role no puede borrar publicaciones';
end;
$$;

reset role;

-- -------------------------------------------------------------
-- 3. Caso 2: privilegios de tabla
--    authenticated tiene DELETE; anon sin concesiones;
--    service_role conserva SELECT (lo usa el feed de 0001) y no
--    tiene DELETE.
-- -------------------------------------------------------------
do $$
begin
  if exists (
    select 1
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = 'marketplace_listings'
      and g.grantee = 'anon'
  ) then
    raise exception 'FALLO: anon tiene concesiones sobre marketplace_listings';
  end if;

  if not exists (
    select 1
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = 'marketplace_listings'
      and g.grantee = 'authenticated'
      and g.privilege_type = 'DELETE'
  ) then
    raise exception 'FALLO: authenticated no tiene DELETE sobre marketplace_listings';
  end if;

  if not exists (
    select 1
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = 'marketplace_listings'
      and g.grantee = 'service_role'
      and g.privilege_type = 'SELECT'
  ) then
    raise exception 'FALLO: service_role perdió SELECT sobre marketplace_listings';
  end if;

  if exists (
    select 1
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = 'marketplace_listings'
      and g.grantee = 'service_role'
      and g.privilege_type = 'DELETE'
  ) then
    raise exception 'FALLO: service_role tiene DELETE sobre marketplace_listings';
  end if;

  raise notice 'OK: authenticated con DELETE; anon sin concesiones; service_role solo SELECT';
end;
$$;

-- -------------------------------------------------------------
-- 4. Caso 3: A crea categoría, ajustes, producto publicado con
--    imágenes, bloque de portada con vínculo, proveedor y
--    asignación; también un producto borrador
-- -------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

insert into public.marketplace_categories (id, user_id, name, slug)
values (
  '10000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  'Categoría A',
  'categoria-delete-a'
);

insert into public.marketplace_settings (user_id, whatsapp_number, updated_at)
values (
  '00000000-0000-4000-8000-00000000000a',
  '5355550101',
  '2020-01-01T00:00:00Z'
);

insert into public.marketplace_listings (
  id, user_id, category_id, title, slug, description, price_usd,
  status, reference_code, published_at, updated_at
)
values (
  '20000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  '10000000-0000-4000-8000-0000000000a1',
  'Producto A publicado',
  'producto-a-publicado',
  'Producto de prueba para eliminar.',
  120.00,
  'published',
  'NV-9001',
  '2026-01-02T03:04:05Z',
  '2020-01-01T00:00:00Z'
);

insert into public.marketplace_listings (
  id, user_id, category_id, title, slug, description, price_usd,
  status, updated_at
)
values (
  '20000000-0000-4000-8000-0000000000a2',
  '00000000-0000-4000-8000-00000000000a',
  '10000000-0000-4000-8000-0000000000a1',
  'Producto A borrador',
  'producto-a-borrador',
  'Segundo producto de prueba de A.',
  80.00,
  'draft',
  '2020-01-01T00:00:00Z'
);

insert into public.marketplace_images (
  id, user_id, listing_id, storage_path, alt_text, sort_order
)
values
  (
    '30000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a',
    '20000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a/20000000-0000-4000-8000-0000000000a1/a.jpg',
    'Frente',
    0
  ),
  (
    '30000000-0000-4000-8000-0000000000a2',
    '00000000-0000-4000-8000-00000000000a',
    '20000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a/20000000-0000-4000-8000-0000000000a1/b.jpg',
    '',
    1
  );

insert into public.marketplace_home_blocks (
  id, user_id, kind, sort_order, is_active, title, updated_at
)
values (
  '40000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  'section',
  0,
  true,
  'Sección A',
  '2020-01-01T00:00:00Z'
);

insert into public.marketplace_home_block_listings (block_id, user_id, listing_id, sort_order)
values (
  '40000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  '20000000-0000-4000-8000-0000000000a1',
  0
);

-- El enlace recién insertado dispara el trigger de 0002 y avanza el bloque.
do $$
declare
  v_updated timestamptz;
begin
  select updated_at
    into v_updated
  from public.marketplace_home_blocks
  where id = '40000000-0000-4000-8000-0000000000a1';

  if v_updated is null
    or v_updated <= '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'FALLO: el vínculo no tocó updated_at del bloque A (%)', v_updated;
  end if;

  raise notice 'OK: el trigger de 0002 tocó el bloque al insertar el vínculo';
end;
$$;

insert into public.marketplace_suppliers (id, user_id, name)
values (
  '50000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  'Proveedor A'
);

insert into public.marketplace_listing_suppliers (listing_id, user_id, supplier_id)
values (
  '20000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  '50000000-0000-4000-8000-0000000000a1'
);

-- -------------------------------------------------------------
-- 5. Caso 4: B crea categoría, ajustes y producto
-- -------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}',
  true
);

insert into public.marketplace_categories (id, user_id, name, slug)
values (
  '10000000-0000-4000-8000-0000000000b1',
  '00000000-0000-4000-8000-00000000000b',
  'Categoría B',
  'categoria-delete-b'
);

insert into public.marketplace_settings (user_id, whatsapp_number, updated_at)
values (
  '00000000-0000-4000-8000-00000000000b',
  '5355550199',
  '2020-01-01T00:00:00Z'
);

insert into public.marketplace_listings (
  id, user_id, category_id, title, slug, description, price_usd,
  status, updated_at
)
values (
  '20000000-0000-4000-8000-0000000000b1',
  '00000000-0000-4000-8000-00000000000b',
  '10000000-0000-4000-8000-0000000000b1',
  'Producto B',
  'producto-b',
  'Producto de prueba de B.',
  90.00,
  'draft',
  '2020-01-01T00:00:00Z'
);

-- -------------------------------------------------------------
-- 6. Caso 5: A intenta borrar el producto de B y no afecta filas;
--    B conserva producto y ajustes intactos
-- -------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

do $$
declare
  v_rows integer;
begin
  delete from public.marketplace_listings
  where id = '20000000-0000-4000-8000-0000000000b1';
  get diagnostics v_rows = row_count;

  if v_rows <> 0 then
    raise exception 'FALLO: A borró % publicación(es) de B', v_rows;
  end if;

  raise notice 'OK: A no puede borrar publicaciones de B';
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}',
  true
);

do $$
declare
  v_count integer;
  v_updated timestamptz;
begin
  select count(*)
    into v_count
  from public.marketplace_listings
  where id = '20000000-0000-4000-8000-0000000000b1';

  if v_count <> 1 then
    raise exception 'FALLO: el intento de borrado de A alteró la publicación de B';
  end if;

  select updated_at
    into v_updated
  from public.marketplace_settings
  where user_id = '00000000-0000-4000-8000-00000000000b';

  if v_updated is distinct from '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'FALLO: el intento de borrado de A tocó los ajustes de B (%)', v_updated;
  end if;

  raise notice 'OK: publicación y ajustes de B intactos';
end;
$$;

-- -------------------------------------------------------------
-- 7. Caso 6: A borra su producto publicado
-- -------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

do $$
declare
  v_rows integer;
begin
  delete from public.marketplace_listings
  where id = '20000000-0000-4000-8000-0000000000a1';
  get diagnostics v_rows = row_count;

  if v_rows <> 1 then
    raise exception 'FALLO: A debía borrar 1 publicación y borró %', v_rows;
  end if;

  raise notice 'OK: A borró su publicación publicada';
end;
$$;

-- -------------------------------------------------------------
-- 8. Caso 7: cascadas, bloque y proveedor intactos, updated_at
-- -------------------------------------------------------------
do $$
declare
  v_count integer;
  v_updated timestamptz;
begin
  select count(*)
    into v_count
  from public.marketplace_listings
  where id = '20000000-0000-4000-8000-0000000000a1';

  if v_count <> 0 then
    raise exception 'FALLO: la publicación eliminada sigue existiendo';
  end if;

  select count(*)
    into v_count
  from public.marketplace_listings
  where id = '20000000-0000-4000-8000-0000000000a2';

  if v_count <> 1 then
    raise exception 'FALLO: el borrado eliminó otra publicación de A';
  end if;

  select count(*)
    into v_count
  from public.marketplace_images
  where listing_id = '20000000-0000-4000-8000-0000000000a1';

  if v_count <> 0 then
    raise exception 'FALLO: quedaron % imágenes de la publicación eliminada', v_count;
  end if;

  select count(*)
    into v_count
  from public.marketplace_home_block_listings
  where listing_id = '20000000-0000-4000-8000-0000000000a1';

  if v_count <> 0 then
    raise exception 'FALLO: quedaron % vínculos de portada de la publicación eliminada', v_count;
  end if;

  select count(*)
    into v_count
  from public.marketplace_listing_suppliers
  where listing_id = '20000000-0000-4000-8000-0000000000a1';

  if v_count <> 0 then
    raise exception 'FALLO: quedó la asignación de proveedor de la publicación eliminada';
  end if;

  select count(*)
    into v_count
  from public.marketplace_home_blocks
  where id = '40000000-0000-4000-8000-0000000000a1';

  if v_count <> 1 then
    raise exception 'FALLO: el borrado eliminó el bloque de portada A';
  end if;

  select count(*)
    into v_count
  from public.marketplace_suppliers
  where id = '50000000-0000-4000-8000-0000000000a1';

  if v_count <> 1 then
    raise exception 'FALLO: el borrado eliminó el proveedor A';
  end if;

  select updated_at
    into v_updated
  from public.marketplace_settings
  where user_id = '00000000-0000-4000-8000-00000000000a';

  if v_updated is null
    or v_updated <= '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'FALLO: updated_at de los ajustes A no avanzó (%)', v_updated;
  end if;

  raise notice 'OK: cascadas completas, bloque y proveedor intactos, ajustes actualizados';
end;
$$;

reset role;

rollback;

select 'marketplace listing delete RLS OK' as result;
