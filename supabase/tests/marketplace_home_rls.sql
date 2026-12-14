-- =============================================================
-- Prueba de aceptación — Portada editorial NexVenta
-- Ejecutar COMPLETO después de aplicar 0002_marketplace_home.sql.
-- Termina con ROLLBACK: no deja usuarios ni datos de prueba.
--
-- No consume la secuencia de códigos de referencia: las
-- publicaciones de prueba quedan en estado draft.
-- Ejecutar solo con autorización explícita.
-- =============================================================

begin;

-- Preflight: si la migración no está aplicada, esta consulta falla
-- primero con "relation public.marketplace_home_blocks does not exist".
select count(*) from public.marketplace_home_blocks;
select count(*) from public.marketplace_home_block_listings;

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
    'authenticated', 'authenticated', 'home-a@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  ),
  (
    '00000000-0000-4000-8000-00000000000b',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'home-b@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  );

-- -------------------------------------------------------------
-- 2. Caso 1: anon no puede leer ninguna de las dos tablas
-- -------------------------------------------------------------
set local role anon;

do $$
begin
  begin
    perform 1 from public.marketplace_home_blocks limit 1;
    raise exception 'FALLO: anon pudo leer marketplace_home_blocks';
  exception
    when insufficient_privilege then
      raise notice 'OK: anon sin acceso a marketplace_home_blocks';
  end;

  begin
    perform 1 from public.marketplace_home_block_listings limit 1;
    raise exception 'FALLO: anon pudo leer marketplace_home_block_listings';
  exception
    when insufficient_privilege then
      raise notice 'OK: anon sin acceso a marketplace_home_block_listings';
  end;
end;
$$;

reset role;

-- -------------------------------------------------------------
-- 3. Caso 2: A prepara categoría, productos y su portada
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
  'categoria-a'
);

-- Nueve productos de A: uno más del máximo que admite una sección.
insert into public.marketplace_listings (id, user_id, category_id, title, slug)
values
  ('20000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 1', 'producto-a-1'),
  ('20000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 2', 'producto-a-2'),
  ('20000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 3', 'producto-a-3'),
  ('20000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 4', 'producto-a-4'),
  ('20000000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 5', 'producto-a-5'),
  ('20000000-0000-4000-8000-0000000000a6', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 6', 'producto-a-6'),
  ('20000000-0000-4000-8000-0000000000a7', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 7', 'producto-a-7'),
  ('20000000-0000-4000-8000-0000000000a8', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 8', 'producto-a-8'),
  ('20000000-0000-4000-8000-0000000000a9', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 'Producto A 9', 'producto-a-9');

-- A inserta una sección directamente por RLS.
insert into public.marketplace_home_blocks (id, user_id, kind, sort_order, title)
values (
  '40000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  'section',
  0,
  'Sección de A'
);

-- A inserta un banner válido para la prueba del trigger de sección.
insert into public.marketplace_home_blocks (
  id, user_id, kind, sort_order, brand, headline,
  affiliate_url, image_path, image_alt
)
values (
  '40000000-0000-4000-8000-0000000000a2',
  '00000000-0000-4000-8000-00000000000a',
  'banner',
  1,
  'Marca A',
  'Banner de A',
  'https://example.test/oferta',
  '00000000-0000-4000-8000-00000000000a/home-banners/hero.png',
  'Banner de prueba'
);

-- Camino feliz: la RPC crea una sección con dos productos en orden.
do $$
declare
  v_block uuid;
  v_ids uuid[];
begin
  v_block := public.save_marketplace_home_section(
    null,
    'Ofertas de la semana',
    'Selección de A',
    true,
    array[
      '20000000-0000-4000-8000-0000000000a2',
      '20000000-0000-4000-8000-0000000000a1'
    ]::uuid[]
  );

  select coalesce(array_agg(l.listing_id order by l.sort_order), '{}'::uuid[])
    into v_ids
  from public.marketplace_home_block_listings l
  where l.block_id = v_block;

  if v_ids <> array[
    '20000000-0000-4000-8000-0000000000a2',
    '20000000-0000-4000-8000-0000000000a1'
  ]::uuid[] then
    raise exception 'FALLO: la sección guardada no tiene los productos esperados';
  end if;

  raise notice 'OK: save_marketplace_home_section crea la sección con productos';
end;
$$;

-- -------------------------------------------------------------
-- 4. Caso 3: B no ve ni modifica la portada de A
-- -------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}',
  true
);

do $$
declare
  n integer;
begin
  select count(*) into n from public.marketplace_home_blocks;
  if n <> 0 then
    raise exception 'FALLO: B ve % bloques de A', n;
  end if;

  select count(*) into n from public.marketplace_home_block_listings;
  if n <> 0 then
    raise exception 'FALLO: B ve % productos de sección de A', n;
  end if;

  update public.marketplace_home_blocks
  set title = 'Hack'
  where id = '40000000-0000-4000-8000-0000000000a1';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B modificó un bloque de A';
  end if;

  raise notice 'OK: B no ve ni modifica la portada de A';
end;
$$;

-- B crea su propia categoría, producto y sección: datos ajenos para A.
insert into public.marketplace_categories (id, user_id, name, slug)
values (
  '10000000-0000-4000-8000-0000000000b1',
  '00000000-0000-4000-8000-00000000000b',
  'Categoría B',
  'categoria-b'
);

insert into public.marketplace_listings (id, user_id, category_id, title, slug)
values (
  '20000000-0000-4000-8000-0000000000b1',
  '00000000-0000-4000-8000-00000000000b',
  '10000000-0000-4000-8000-0000000000b1',
  'Producto B 1',
  'producto-b-1'
);

insert into public.marketplace_home_blocks (id, user_id, kind, sort_order, title)
values (
  '40000000-0000-4000-8000-0000000000b1',
  '00000000-0000-4000-8000-00000000000b',
  'section',
  0,
  'Sección de B'
);

-- -------------------------------------------------------------
-- 5. Caso 4: A no puede añadir un producto de B a una sección
-- -------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

do $$
begin
  begin
    perform public.save_marketplace_home_section(
      null,
      'Intruso',
      '',
      true,
      array['20000000-0000-4000-8000-0000000000b1']::uuid[]
    );
    raise exception 'FALLO: A añadió un producto de B a una sección';
  exception
    when insufficient_privilege then
      raise notice 'OK: A no puede añadir un producto de B';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 6. Caso 5: la RPC rechaza 9 productos, duplicados y un
--    bloque de otro dueño
-- -------------------------------------------------------------
do $$
begin
  begin
    perform public.save_marketplace_home_section(
      null,
      'Nueve productos',
      '',
      true,
      array[
        '20000000-0000-4000-8000-0000000000a1',
        '20000000-0000-4000-8000-0000000000a2',
        '20000000-0000-4000-8000-0000000000a3',
        '20000000-0000-4000-8000-0000000000a4',
        '20000000-0000-4000-8000-0000000000a5',
        '20000000-0000-4000-8000-0000000000a6',
        '20000000-0000-4000-8000-0000000000a7',
        '20000000-0000-4000-8000-0000000000a8',
        '20000000-0000-4000-8000-0000000000a9'
      ]::uuid[]
    );
    raise exception 'FALLO: aceptó 9 productos en una sección';
  exception
    when invalid_parameter_value then
      raise notice 'OK: rechaza 9 productos en una sección';
  end;

  begin
    perform public.save_marketplace_home_section(
      null,
      'Duplicados',
      '',
      true,
      array[
        '20000000-0000-4000-8000-0000000000a1',
        '20000000-0000-4000-8000-0000000000a1',
        '20000000-0000-4000-8000-0000000000a2'
      ]::uuid[]
    );
    raise exception 'FALLO: aceptó productos duplicados';
  exception
    when invalid_parameter_value then
      raise notice 'OK: rechaza productos duplicados';
  end;

  begin
    perform public.save_marketplace_home_section(
      '40000000-0000-4000-8000-0000000000b1',
      'Sección ajena',
      '',
      true,
      '{}'::uuid[]
    );
    raise exception 'FALLO: aceptó un bloque de otro dueño';
  exception
    when insufficient_privilege then
      raise notice 'OK: rechaza un bloque de otro dueño';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 7. Caso 6: el trigger impide añadir productos a un banner
-- -------------------------------------------------------------
do $$
begin
  begin
    insert into public.marketplace_home_block_listings (
      block_id, user_id, listing_id, sort_order
    )
    values (
      '40000000-0000-4000-8000-0000000000a2',
      '00000000-0000-4000-8000-00000000000a',
      '20000000-0000-4000-8000-0000000000a1',
      0
    );
    raise exception 'FALLO: se añadió un producto a un banner';
  exception
    when insufficient_privilege then
      raise notice 'OK: el banner no admite productos';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 8. Caso 7: shape exige imagen y URL https en el banner
-- -------------------------------------------------------------
do $$
begin
  begin
    insert into public.marketplace_home_blocks (
      user_id, kind, sort_order, brand, headline, affiliate_url, image_path
    )
    values (
      '00000000-0000-4000-8000-00000000000a',
      'banner',
      100,
      'Marca A',
      'Banner sin imagen',
      'https://example.test/oferta',
      null
    );
    raise exception 'FALLO: se aceptó un banner sin imagen';
  exception
    when check_violation then
      raise notice 'OK: shape exige imagen de banner';
  end;

  begin
    insert into public.marketplace_home_blocks (
      user_id, kind, sort_order, brand, headline, affiliate_url, image_path
    )
    values (
      '00000000-0000-4000-8000-00000000000a',
      'banner',
      101,
      'Marca A',
      'Banner con URL insegura',
      'http://example.test/oferta',
      '00000000-0000-4000-8000-00000000000a/home-banners/inseguro.png'
    );
    raise exception 'FALLO: se aceptó un banner con URL no https';
  exception
    when check_violation then
      raise notice 'OK: shape exige URL https';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 9. Caso 8: reordenar bloques acepta el orden completo
-- -------------------------------------------------------------
do $$
declare
  v_ids uuid[];
  v_expected uuid[];
  v_actual uuid[];
begin
  select coalesce(array_agg(id order by sort_order), '{}'::uuid[])
    into v_ids
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a';

  if cardinality(v_ids) <> 3 then
    raise exception 'FALLO: se esperaban 3 bloques de A, hay %', cardinality(v_ids);
  end if;

  v_expected := array[v_ids[3], v_ids[2], v_ids[1]];
  perform public.reorder_marketplace_home_blocks(v_expected);

  select coalesce(array_agg(id order by sort_order), '{}'::uuid[])
    into v_actual
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a';

  if v_actual <> v_expected then
    raise exception 'FALLO: el orden de los bloques no se aplicó';
  end if;

  raise notice 'OK: reordenar bloques acepta el orden completo';
end;
$$;

-- -------------------------------------------------------------
-- 10. Caso 9: la RPC rechaza un orden parcial y un id ajeno
-- -------------------------------------------------------------
do $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(id order by sort_order), '{}'::uuid[])
    into v_ids
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a';

  begin
    perform public.reorder_marketplace_home_blocks(v_ids[1:2]);
    raise exception 'FALLO: aceptó un orden parcial de bloques';
  exception
    when invalid_parameter_value then
      raise notice 'OK: rechaza un orden parcial';
  end;

  v_ids[1] := '40000000-0000-4000-8000-0000000000b1';
  begin
    perform public.reorder_marketplace_home_blocks(v_ids);
    raise exception 'FALLO: aceptó un bloque ajeno en el orden';
  exception
    when insufficient_privilege then
      raise notice 'OK: rechaza un bloque ajeno en el orden';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 11. Caso 10: límite de 40 bloques activos por usuario
-- -------------------------------------------------------------
do $$
declare
  v_active integer;
  v_total integer;
  v_sort integer;
  v_missing integer;
  v_inactive uuid;
  i integer;
begin
  select count(*)
    into v_active
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a'
    and is_active;

  select coalesce(max(sort_order), -1) + 1
    into v_sort
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a';

  v_missing := 40 - v_active;
  if v_missing < 1 then
    raise exception 'FALLO: A ya tiene % bloques activos antes del límite', v_active;
  end if;

  -- Se inserta fila por fila para que el trigger cuente cada inserción.
  for i in 1..v_missing loop
    insert into public.marketplace_home_blocks (
      user_id, kind, sort_order, title
    )
    values (
      '00000000-0000-4000-8000-00000000000a',
      'section',
      v_sort,
      'Sección de relleno ' || i
    );
    v_sort := v_sort + 1;
  end loop;

  select count(*)
    into v_active
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a'
    and is_active;

  if v_active <> 40 then
    raise exception 'FALLO: A tiene % bloques activos (esperaba 40)', v_active;
  end if;

  begin
    insert into public.marketplace_home_blocks (
      user_id, kind, sort_order, title
    )
    values (
      '00000000-0000-4000-8000-00000000000a',
      'section',
      v_sort,
      'Sección activa 41'
    );
    raise exception 'FALLO: se insertó un bloque activo 41';
  exception
    when invalid_parameter_value then
      raise notice 'OK: límite de 40 bloques activos por usuario';
  end;

  insert into public.marketplace_home_blocks (
    user_id, kind, sort_order, title, is_active
  )
  values (
    '00000000-0000-4000-8000-00000000000a',
    'section',
    v_sort,
    'Sección archivada',
    false
  )
  returning id into v_inactive;

  select count(*)
    into v_total
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a';

  if v_total <> 41 then
    raise exception 'FALLO: el bloque inactivo no se guardó (total %)', v_total;
  end if;

  begin
    update public.marketplace_home_blocks
      set is_active = true
    where id = v_inactive;
    raise exception 'FALLO: activó un bloque 41';
  exception
    when invalid_parameter_value then
      raise notice 'OK: rechaza activar un bloque 41';
  end;

  update public.marketplace_home_blocks
    set is_active = false
  where id = '40000000-0000-4000-8000-0000000000a1';

  update public.marketplace_home_blocks
    set is_active = true
  where id = v_inactive;

  select count(*)
    into v_active
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a'
    and is_active;

  select count(*)
    into v_total
  from public.marketplace_home_blocks
  where user_id = '00000000-0000-4000-8000-00000000000a';

  if v_active <> 40 or v_total <> 41 then
    raise exception 'FALLO: tras desactivar y activar hay % activos y % totales', v_active, v_total;
  end if;

  raise notice 'OK: desactivar libera cupo y el archivo no cuenta';
end;
$$;

rollback;

select 'marketplace home RLS OK' as result;
