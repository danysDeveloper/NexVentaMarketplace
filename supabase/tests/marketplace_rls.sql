-- =============================================================
-- Prueba de aceptación — Marketplace NexVenta independiente
-- Ejecutar COMPLETO después de aplicar 0001_marketplace.sql.
-- Termina con ROLLBACK: no deja usuarios ni datos de prueba.
--
-- Las secuencias no se revierten con ROLLBACK; por eso se reinicia
-- marketplace_reference_seq al inicio. Ejecutar solo con autorización.
-- =============================================================

begin;

-- Preflight: si la migración no está aplicada, esta consulta falla
-- primero con "relation public.marketplace_categories does not exist".
select count(*) from public.marketplace_categories;

select setval('public.marketplace_reference_seq', 1, false);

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
    'authenticated', 'authenticated', 'marketplace-a@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  ),
  (
    '00000000-0000-4000-8000-00000000000b',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'marketplace-b@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  );

-- -------------------------------------------------------------
-- 2. Caso 1: anon no puede leer ninguna tabla
-- -------------------------------------------------------------
set local role anon;

do $$
begin
  begin
    perform 1 from public.marketplace_categories limit 1;
    raise exception 'FALLO: anon pudo leer marketplace_categories';
  exception
    when insufficient_privilege then
      raise notice 'OK: anon sin acceso a marketplace_categories';
  end;

  begin
    perform 1 from public.marketplace_listings limit 1;
    raise exception 'FALLO: anon pudo leer marketplace_listings';
  exception
    when insufficient_privilege then
      raise notice 'OK: anon sin acceso a marketplace_listings';
  end;

  begin
    perform 1 from public.marketplace_images limit 1;
    raise exception 'FALLO: anon pudo leer marketplace_images';
  exception
    when insufficient_privilege then
      raise notice 'OK: anon sin acceso a marketplace_images';
  end;

  begin
    perform 1 from public.marketplace_settings limit 1;
    raise exception 'FALLO: anon pudo leer marketplace_settings';
  exception
    when insufficient_privilege then
      raise notice 'OK: anon sin acceso a marketplace_settings';
  end;
end;
$$;

reset role;

-- -------------------------------------------------------------
-- 3. Caso 2: A crea sus datos
-- -------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

insert into public.marketplace_settings (user_id)
values ('00000000-0000-4000-8000-00000000000a');

insert into public.marketplace_categories (id, user_id, name, slug, sort_order)
values
  (
    '10000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a',
    'Electrodomésticos',
    'electrodomesticos',
    0
  ),
  (
    '10000000-0000-4000-8000-0000000000a2',
    '00000000-0000-4000-8000-00000000000a',
    'Hogar',
    'hogar',
    1
  ),
  (
    '10000000-0000-4000-8000-0000000000a3',
    '00000000-0000-4000-8000-00000000000a',
    'Otros',
    'otros',
    2
  );

insert into public.marketplace_listings (
  id, user_id, category_id, title, slug, description, status
)
values (
  '20000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  '10000000-0000-4000-8000-0000000000a1',
  'Nevera Mabe',
  'nevera-mabe',
  'Nevera de 9 pies.',
  'draft'
);

insert into public.marketplace_images (
  id, user_id, listing_id, storage_path, alt_text, sort_order
)
values
  (
    '30000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a',
    '20000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a/20000000-0000-4000-8000-0000000000a1/0.png',
    'Nevera 1',
    0
  ),
  (
    '30000000-0000-4000-8000-0000000000a2',
    '00000000-0000-4000-8000-00000000000a',
    '20000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a/20000000-0000-4000-8000-0000000000a1/1.png',
    'Nevera 2',
    1
  ),
  (
    '30000000-0000-4000-8000-0000000000a3',
    '00000000-0000-4000-8000-00000000000a',
    '20000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a/20000000-0000-4000-8000-0000000000a1/2.png',
    'Nevera 3',
    2
  ),
  (
    '30000000-0000-4000-8000-0000000000a4',
    '00000000-0000-4000-8000-00000000000a',
    '20000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a/20000000-0000-4000-8000-0000000000a1/3.png',
    'Nevera 4',
    3
  ),
  (
    '30000000-0000-4000-8000-0000000000a5',
    '00000000-0000-4000-8000-00000000000a',
    '20000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a/20000000-0000-4000-8000-0000000000a1/4.png',
    'Nevera 5',
    4
  );

-- B no ve ni modifica nada de A.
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
  select count(*) into n from public.marketplace_categories;
  if n <> 0 then
    raise exception 'FALLO: B ve % categorías de A', n;
  end if;

  select count(*) into n from public.marketplace_listings;
  if n <> 0 then
    raise exception 'FALLO: B ve % publicaciones de A', n;
  end if;

  select count(*) into n from public.marketplace_images;
  if n <> 0 then
    raise exception 'FALLO: B ve % imágenes de A', n;
  end if;

  select count(*) into n from public.marketplace_settings;
  if n <> 0 then
    raise exception 'FALLO: B ve % ajustes de A', n;
  end if;

  update public.marketplace_categories
  set name = 'Hack'
  where id = '10000000-0000-4000-8000-0000000000a1';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B modificó una categoría de A';
  end if;

  update public.marketplace_listings
  set title = 'Hack'
  where id = '20000000-0000-4000-8000-0000000000a1';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B modificó una publicación de A';
  end if;

  update public.marketplace_settings
  set store_name = 'Hack'
  where user_id = '00000000-0000-4000-8000-00000000000a';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B modificó los ajustes de A';
  end if;

  delete from public.marketplace_images
  where id = '30000000-0000-4000-8000-0000000000a1';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B borró una imagen de A';
  end if;

  raise notice 'OK: B no ve ni modifica datos de A';
end;
$$;

-- -------------------------------------------------------------
-- 4. Caso 3: A no puede insertar con el user_id de B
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
    insert into public.marketplace_categories (user_id, name, slug)
    values ('00000000-0000-4000-8000-00000000000b', 'Intruso A', 'intruso-a');
    raise exception 'FALLO: A insertó una categoría con user_id de B';
  exception
    when insufficient_privilege then
      raise notice 'OK: A no puede insertar con user_id de B';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 5. Caso 4: códigos de referencia en secuencia
-- -------------------------------------------------------------
do $$
declare
  v_code text;
begin
  v_code := public.next_marketplace_reference_code();
  if v_code <> 'NV-0001' then
    raise exception 'FALLO: primer código fue % (esperaba NV-0001)', v_code;
  end if;

  v_code := public.next_marketplace_reference_code();
  if v_code <> 'NV-0002' then
    raise exception 'FALLO: segundo código fue % (esperaba NV-0002)', v_code;
  end if;

  raise notice 'OK: secuencia NV-0001, NV-0002';
end;
$$;

-- -------------------------------------------------------------
-- 6. Caso 5: publicar sin precio falla
-- -------------------------------------------------------------
update public.marketplace_settings
set whatsapp_number = '5355555555'
where user_id = '00000000-0000-4000-8000-00000000000a';

do $$
begin
  begin
    insert into public.marketplace_listings (
      user_id, category_id, title, slug, status
    )
    values (
      '00000000-0000-4000-8000-00000000000a',
      '10000000-0000-4000-8000-0000000000a1',
      'Sin precio',
      'sin-precio',
      'published'
    );
    raise exception 'FALLO: se publicó sin precio';
  exception
    when check_violation then
      raise notice 'OK: publicar sin precio falla';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 7. Caso 6: publicar sin WhatsApp falla
-- -------------------------------------------------------------
update public.marketplace_settings
set whatsapp_number = null
where user_id = '00000000-0000-4000-8000-00000000000a';

do $$
begin
  begin
    insert into public.marketplace_listings (
      user_id, category_id, title, slug, price_usd, status
    )
    values (
      '00000000-0000-4000-8000-00000000000a',
      '10000000-0000-4000-8000-0000000000a1',
      'Sin WhatsApp',
      'sin-whatsapp',
      440,
      'published'
    );
    raise exception 'FALLO: se publicó sin WhatsApp';
  exception
    when check_violation then
      raise notice 'OK: publicar sin WhatsApp falla';
  end;
end;
$$;

update public.marketplace_settings
set whatsapp_number = '5355555555'
where user_id = '00000000-0000-4000-8000-00000000000a';

-- -------------------------------------------------------------
-- 8. Caso 7: publicar con precio y WhatsApp asigna código y fecha
-- -------------------------------------------------------------
update public.marketplace_listings
set price_usd = 440, status = 'published'
where id = '20000000-0000-4000-8000-0000000000a1';

do $$
declare
  r record;
begin
  select reference_code, published_at, status
    into r
  from public.marketplace_listings
  where id = '20000000-0000-4000-8000-0000000000a1';

  if r.status <> 'published' then
    raise exception 'FALLO: la publicación no quedó publicada';
  end if;

  if r.reference_code <> 'NV-0003' then
    raise exception 'FALLO: código inesperado % (esperaba NV-0003)', r.reference_code;
  end if;

  if r.published_at is null then
    raise exception 'FALLO: published_at no se asignó';
  end if;

  raise notice 'OK: publicar asigna NV-0003 y published_at';
end;
$$;

-- -------------------------------------------------------------
-- 9. Caso 8: identidad congelada tras publicar
-- -------------------------------------------------------------
do $$
begin
  begin
    update public.marketplace_listings
    set slug = 'otro-slug'
    where id = '20000000-0000-4000-8000-0000000000a1';
    raise exception 'FALLO: se cambió el slug publicado';
  exception
    when check_violation then
      raise notice 'OK: slug congelado';
  end;

  begin
    update public.marketplace_listings
    set reference_code = 'NV-9999'
    where id = '20000000-0000-4000-8000-0000000000a1';
    raise exception 'FALLO: se cambió el código publicado';
  exception
    when check_violation then
      raise notice 'OK: código congelado';
  end;

  begin
    update public.marketplace_listings
    set published_at = now() - interval '1 day'
    where id = '20000000-0000-4000-8000-0000000000a1';
    raise exception 'FALLO: se cambió la fecha publicada';
  exception
    when check_violation then
      raise notice 'OK: fecha congelada';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 10. Caso 9: la sexta imagen falla
-- -------------------------------------------------------------
do $$
begin
  begin
    insert into public.marketplace_images (
      user_id, listing_id, storage_path, sort_order
    )
    values (
      '00000000-0000-4000-8000-00000000000a',
      '20000000-0000-4000-8000-0000000000a1',
      '00000000-0000-4000-8000-00000000000a/20000000-0000-4000-8000-0000000000a1/5.png',
      0
    );
    raise exception 'FALLO: se insertó una sexta imagen';
  exception
    when check_violation then
      raise notice 'OK: máximo 5 imágenes';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 11. Caso 10: borrar categoría con publicaciones
-- -------------------------------------------------------------
do $$
begin
  begin
    delete from public.marketplace_categories
    where id = '10000000-0000-4000-8000-0000000000a1';
    raise exception 'FALLO: se borró una categoría con publicaciones';
  exception
    when insufficient_privilege then
      raise notice 'OK: delete de categoría denegado por privilegios';
  end;
end;
$$;

reset role;

do $$
begin
  begin
    delete from public.marketplace_categories
    where id = '10000000-0000-4000-8000-0000000000a1';
    raise exception 'FALLO: la FK no bloqueó el borrado de la categoría';
  exception
    when foreign_key_violation then
      raise notice 'OK: FK bloquea categoría con publicaciones';
  end;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

-- -------------------------------------------------------------
-- 12. Caso 11: WhatsApp obligatorio con publicaciones publicadas
-- -------------------------------------------------------------
do $$
begin
  begin
    update public.marketplace_settings
    set whatsapp_number = null
    where user_id = '00000000-0000-4000-8000-00000000000a';
    raise exception 'FALLO: se borró el WhatsApp con publicaciones publicadas';
  exception
    when check_violation then
      raise notice 'OK: WhatsApp obligatorio con publicaciones';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 13. Caso 12: reordenamiento de imágenes
-- -------------------------------------------------------------
do $$
declare
  v_ids uuid[];
  v_expected uuid[];
  v_actual uuid[];
begin
  select array_agg(id order by sort_order)
    into v_ids
  from public.marketplace_images
  where listing_id = '20000000-0000-4000-8000-0000000000a1';

  if cardinality(v_ids) <> 5 then
    raise exception 'FALLO: se esperaban 5 imágenes, hay %', cardinality(v_ids);
  end if;

  v_expected := array[v_ids[5], v_ids[4], v_ids[3], v_ids[2], v_ids[1]];
  perform public.reorder_marketplace_images(
    '20000000-0000-4000-8000-0000000000a1',
    v_expected
  );

  select array_agg(id order by sort_order)
    into v_actual
  from public.marketplace_images
  where listing_id = '20000000-0000-4000-8000-0000000000a1';

  if v_actual <> v_expected then
    raise exception 'FALLO: el orden de imágenes no se aplicó';
  end if;

  raise notice 'OK: reordenar imágenes acepta el orden completo';
end;
$$;

do $$
declare
  v_ids uuid[];
begin
  select array_agg(id order by sort_order)
    into v_ids
  from public.marketplace_images
  where listing_id = '20000000-0000-4000-8000-0000000000a1';

  begin
    perform public.reorder_marketplace_images(
      '20000000-0000-4000-8000-0000000000a1',
      v_ids[1:4]
    );
    raise exception 'FALLO: aceptó un orden parcial de imágenes';
  exception
    when invalid_parameter_value then
      raise notice 'OK: rechaza orden parcial de imágenes';
  end;

  v_ids[1] := '99999999-9999-4999-8999-999999999999';
  begin
    perform public.reorder_marketplace_images(
      '20000000-0000-4000-8000-0000000000a1',
      v_ids
    );
    raise exception 'FALLO: aceptó una imagen ajena';
  exception
    when insufficient_privilege then
      raise notice 'OK: rechaza imagen ajena';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 14. Caso 12 (cont.): reordenamiento de categorías
-- -------------------------------------------------------------
do $$
declare
  v_ids uuid[];
  v_expected uuid[];
  v_actual uuid[];
begin
  select array_agg(id order by sort_order)
    into v_ids
  from public.marketplace_categories
  where user_id = '00000000-0000-4000-8000-00000000000a';

  if cardinality(v_ids) <> 3 then
    raise exception 'FALLO: se esperaban 3 categorías, hay %', cardinality(v_ids);
  end if;

  v_expected := array[v_ids[3], v_ids[2], v_ids[1]];
  perform public.reorder_marketplace_categories(v_expected);

  select array_agg(id order by sort_order)
    into v_actual
  from public.marketplace_categories
  where user_id = '00000000-0000-4000-8000-00000000000a';

  if v_actual <> v_expected then
    raise exception 'FALLO: el orden de categorías no se aplicó';
  end if;

  raise notice 'OK: reordenar categorías acepta el orden completo';
end;
$$;

do $$
declare
  v_ids uuid[];
begin
  select array_agg(id order by sort_order)
    into v_ids
  from public.marketplace_categories
  where user_id = '00000000-0000-4000-8000-00000000000a';

  begin
    perform public.reorder_marketplace_categories(v_ids[1:2]);
    raise exception 'FALLO: aceptó un orden parcial de categorías';
  exception
    when invalid_parameter_value then
      raise notice 'OK: rechaza orden parcial de categorías';
  end;

  v_ids[1] := '99999999-9999-4999-8999-999999999999';
  begin
    perform public.reorder_marketplace_categories(v_ids);
    raise exception 'FALLO: aceptó una categoría ajena';
  exception
    when insufficient_privilege then
      raise notice 'OK: rechaza categoría ajena';
  end;
end;
$$;

-- -------------------------------------------------------------
-- 15. Caso 13: bucket privado con límite de 8 MB
-- -------------------------------------------------------------
reset role;

do $$
declare
  v_public boolean;
  v_limit bigint;
begin
  select b."public", b.file_size_limit
    into v_public, v_limit
  from storage.buckets b
  where b.id = 'marketplace-images';

  if v_public is null then
    raise exception 'FALLO: bucket marketplace-images ausente';
  end if;

  if v_public then
    raise exception 'FALLO: el bucket marketplace-images es público';
  end if;

  if v_limit <> 8388608 then
    raise exception 'FALLO: límite del bucket % (esperaba 8388608)', v_limit;
  end if;

  raise notice 'OK: bucket privado con límite de 8 MB';
end;
$$;

-- -------------------------------------------------------------
-- 16. Caso 14: política de Storage por primer segmento
-- -------------------------------------------------------------
do $$
declare
  v_qual text;
  v_check text;
begin
  select p.qual, p.with_check
    into v_qual, v_check
  from pg_policies p
  where p.schemaname = 'storage'
    and p.tablename = 'objects'
    and p.policyname = 'marketplace_storage_images_own';

  if v_qual is null then
    raise exception 'FALLO: política marketplace_storage_images_own ausente';
  end if;

  if v_qual not like '%foldername%' or v_qual not like '%auth.uid()%' then
    raise exception 'FALLO: la política de lectura no usa foldername/auth.uid()';
  end if;

  if v_check not like '%foldername%' or v_check not like '%auth.uid()%' then
    raise exception 'FALLO: la política de escritura no usa foldername/auth.uid()';
  end if;

  raise notice 'OK: política de Storage por primer segmento';
end;
$$;

-- -------------------------------------------------------------
-- 17. Caso 15: service_role puede leer para el feed y escribir el rate limit
-- -------------------------------------------------------------
do $$
declare
  v_missing text;
begin
  select string_agg(e.table_name || ':' || e.privilege, ', ')
    into v_missing
  from (values
    ('marketplace_categories', 'SELECT'),
    ('marketplace_listings', 'SELECT'),
    ('marketplace_images', 'SELECT'),
    ('marketplace_settings', 'SELECT'),
    ('marketplace_settings', 'INSERT'),
    ('marketplace_settings', 'UPDATE')
  ) as e(table_name, privilege)
  where not exists (
    select 1
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = e.table_name
      and g.grantee = 'service_role'
      and g.privilege_type = e.privilege
  );

  if v_missing is not null then
    raise exception 'FALLO: service_role sin privilegios: %', v_missing;
  end if;

  raise notice 'OK: service_role tiene los privilegios del feed y rebuild';
end;
$$;

rollback;

select 'marketplace RLS OK' as result;
