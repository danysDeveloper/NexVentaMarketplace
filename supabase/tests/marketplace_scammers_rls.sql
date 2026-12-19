-- =============================================================
-- Prueba de aceptación — Estafadores privados NexVenta
-- Ejecutar COMPLETO después de aplicar 0005_marketplace_scammers.sql.
-- Termina con ROLLBACK: no deja usuarios ni datos de prueba.
--
-- No consume marketplace_reference_seq: las publicaciones de prueba
-- quedan en estado draft.
-- Ejecutar solo con autorización explícita.
-- =============================================================

begin;

-- Preflight: si la migración no está aplicada, esta consulta falla
-- primero con "relation public.marketplace_scammers does not exist".
select count(*) from public.marketplace_scammers;

do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    where t.tgname = 'marketplace_scammers_touch_updated_at'
      and t.tgrelid = 'public.marketplace_scammers'::regclass
      and not t.tgisinternal
  ) then
    raise exception 'FALLO: falta el trigger marketplace_scammers_touch_updated_at de 0005_marketplace_scammers.sql';
  end if;
end;
$$;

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
    'authenticated', 'authenticated', 'scammers-a@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  ),
  (
    '00000000-0000-4000-8000-00000000000b',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'scammers-b@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  );

-- -------------------------------------------------------------
-- 2. Caso 1: anon sin privilegios sobre la tabla
-- -------------------------------------------------------------
set local role anon;

do $$
declare
  v_sql text;
  v_state text;
  v_msg text;
begin
  foreach v_sql in array array[
    $sql$select 1 from public.marketplace_scammers limit 1$sql$,
    $sql$insert into public.marketplace_scammers (user_id, phone) values ('00000000-0000-4000-8000-00000000000a', '+53 5555 0101')$sql$,
    $sql$update public.marketplace_scammers set name = 'Anon' where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$delete from public.marketplace_scammers where user_id = '00000000-0000-4000-8000-00000000000a'$sql$
  ] loop
    v_state := null;
    v_msg := null;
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
  end loop;

  raise notice 'OK: anon sin acceso a marketplace_scammers';
end;
$$;

reset role;

-- -------------------------------------------------------------
-- 3. Caso 2: service_role sin privilegios sobre la tabla
-- -------------------------------------------------------------
set local role service_role;

do $$
declare
  v_sql text;
  v_state text;
  v_msg text;
begin
  foreach v_sql in array array[
    $sql$select 1 from public.marketplace_scammers limit 1$sql$,
    $sql$insert into public.marketplace_scammers (user_id, phone) values ('00000000-0000-4000-8000-00000000000a', '+53 5555 0101')$sql$,
    $sql$update public.marketplace_scammers set name = 'Service' where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$delete from public.marketplace_scammers where user_id = '00000000-0000-4000-8000-00000000000a'$sql$
  ] loop
    v_state := null;
    v_msg := null;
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
  end loop;

  raise notice 'OK: service_role sin acceso a marketplace_scammers';
end;
$$;

reset role;

-- -------------------------------------------------------------
-- 4. Caso 3: grants de tabla
-- -------------------------------------------------------------
do $$
declare
  v_count integer;
  v_missing text;
begin
  select count(*)
    into v_count
  from information_schema.role_table_grants g
  where g.table_schema = 'public'
    and g.table_name = 'marketplace_scammers'
    and g.grantee in ('anon', 'service_role');

  if v_count <> 0 then
    raise exception 'FALLO: hay % concesiones de marketplace_scammers para anon o service_role',
      v_count;
  end if;

  select string_agg(e.privilege, ', ' order by e.privilege)
    into v_missing
  from (values
    ('SELECT'),
    ('INSERT'),
    ('UPDATE'),
    ('DELETE')
  ) as e(privilege)
  where not exists (
    select 1
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = 'marketplace_scammers'
      and g.grantee = 'authenticated'
      and g.privilege_type = e.privilege
  );

  if v_missing is not null then
    raise exception 'FALLO: authenticated sin privilegios en marketplace_scammers: %',
      v_missing;
  end if;

  raise notice 'OK: sin concesiones para anon/service_role y CRUD completo para authenticated';
end;
$$;

-- -------------------------------------------------------------
-- 5. Caso 4: A crea, valida unicidad y edita registros
-- -------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_a1 uuid := '50000000-0000-4000-8000-0000000000a1';
  v_a2 uuid := '50000000-0000-4000-8000-0000000000a2';
  v_details text := E'Primera línea\nSegunda línea ' || chr(128176);
  v_row public.marketplace_scammers%rowtype;
  v_state text;
  v_msg text;
  v_count integer;
begin
  -- Alta con todos los campos: conserva textos, saltos de línea y emoji.
  insert into public.marketplace_scammers (
    id, user_id, name, phone, address, details
  )
  values (
    v_a1, v_a, 'Alias A', '+53 5555 0101', 'Calle Falsa 123', v_details
  );

  select * into v_row
  from public.marketplace_scammers
  where id = v_a1;
  if not found then
    raise exception 'FALLO: no se guardó el registro completo de A';
  end if;
  if v_row.user_id is distinct from v_a then
    raise exception 'FALLO: user_id inesperado en el registro: %', v_row.user_id;
  end if;
  if v_row.name is distinct from 'Alias A' then
    raise exception 'FALLO: nombre alterado: "%"', v_row.name;
  end if;
  if v_row.phone is distinct from '+53 5555 0101' then
    raise exception 'FALLO: teléfono alterado: "%"', v_row.phone;
  end if;
  if v_row.phone_digits is distinct from '5355550101'
    or v_row.phone_digits !~ '^[0-9]+$' then
    raise exception 'FALLO: phone_digits inesperado: "%"', v_row.phone_digits;
  end if;
  if v_row.address is distinct from 'Calle Falsa 123' then
    raise exception 'FALLO: dirección alterada: "%"', v_row.address;
  end if;
  if v_row.details is distinct from v_details then
    raise exception 'FALLO: detalles alterados: "%"', v_row.details;
  end if;

  -- Alta solo con teléfono: el resto queda vacío por defecto.
  insert into public.marketplace_scammers (id, user_id, phone)
  values (v_a2, v_a, '12 345');

  select * into v_row
  from public.marketplace_scammers
  where id = v_a2;
  if not found then
    raise exception 'FALLO: no se guardó el registro solo con teléfono';
  end if;
  if v_row.name is distinct from ''
    or v_row.address is distinct from ''
    or v_row.details is distinct from ''
    or v_row.phone_digits is distinct from '12345' then
    raise exception 'FALLO: campos por defecto inesperados en el registro solo con teléfono';
  end if;

  -- Duplicado de A con distinto formato → índice único.
  v_state := null;
  v_msg := null;
  begin
    insert into public.marketplace_scammers (user_id, phone)
    values (v_a, '(53) 5555-0101');
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '23505' then
    raise exception 'FALLO: duplicado de teléfono devolvió SQLSTATE % (esperaba 23505): %',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  -- Editar el primer registro conservando su teléfono → permitido.
  update public.marketplace_scammers
  set name = 'Alias A editado'
  where id = v_a1;
  get diagnostics v_count = row_count;
  if v_count <> 1 then
    raise exception 'FALLO: editar el registro conservando su teléfono afectó % filas', v_count;
  end if;

  -- Cambiar el teléfono del segundo registro al ya usado por el primero → 23505.
  v_state := null;
  v_msg := null;
  begin
    update public.marketplace_scammers
    set phone = '+53 5555 0101'
    where id = v_a2;
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '23505' then
    raise exception 'FALLO: edición con teléfono duplicado devolvió SQLSTATE % (esperaba 23505): %',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  select * into v_row
  from public.marketplace_scammers
  where id = v_a2;
  if v_row.phone is distinct from '12 345' then
    raise exception 'FALLO: la edición rechazada alteró el teléfono: "%"', v_row.phone;
  end if;

  raise notice 'OK: alta completa, alta solo con teléfono, duplicado y edición de A';
end;
$$;

-- -------------------------------------------------------------
-- 6. Caso 5: crear, editar y borrar un estafador no toca la
--    publicación ni marketplace_settings/marketplace_listings
-- -------------------------------------------------------------
do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_cat uuid := '60000000-0000-4000-8000-0000000000a1';
  v_listing uuid := '70000000-0000-4000-8000-0000000000a1';
  v_scammer uuid := '50000000-0000-4000-8000-0000000000a3';
  v_old timestamptz := '2020-01-01T00:00:00Z';
  v_settings_updated timestamptz;
  v_listing_updated timestamptz;
  v_count integer;
begin
  insert into public.marketplace_categories (id, user_id, name, slug)
  values (v_cat, v_a, 'Categoría Estafadores A', 'categoria-estafadores-a');

  insert into public.marketplace_settings (user_id, whatsapp_number, updated_at)
  values (v_a, '5355550101', v_old);

  insert into public.marketplace_listings (
    id, user_id, category_id, title, slug, description, price_usd,
    status, updated_at
  )
  values (
    v_listing,
    v_a,
    v_cat,
    'Producto Estafadores A',
    'producto-estafadores-a',
    'Producto de prueba de aislamiento.',
    50.00,
    'draft',
    v_old
  );

  insert into public.marketplace_scammers (id, user_id, name, phone)
  values (v_scammer, v_a, 'Aislamiento A', '+58 555 0102');

  update public.marketplace_scammers
  set name = 'Aislamiento A editado',
      phone = '+58 555 0199'
  where id = v_scammer;
  get diagnostics v_count = row_count;
  if v_count <> 1 then
    raise exception 'FALLO: editar el registro de aislamiento afectó % filas', v_count;
  end if;

  select updated_at into strict v_settings_updated
  from public.marketplace_settings
  where user_id = v_a;
  if v_settings_updated is distinct from v_old then
    raise exception 'FALLO: crear/editar un estafador tocó marketplace_settings.updated_at (%)',
      v_settings_updated;
  end if;

  select updated_at into strict v_listing_updated
  from public.marketplace_listings
  where id = v_listing;
  if v_listing_updated is distinct from v_old then
    raise exception 'FALLO: crear/editar un estafador tocó marketplace_listings.updated_at (%)',
      v_listing_updated;
  end if;

  delete from public.marketplace_scammers
  where id = v_scammer;
  get diagnostics v_count = row_count;
  if v_count <> 1 then
    raise exception 'FALLO: borrar el registro de aislamiento afectó % filas', v_count;
  end if;

  select count(*), min(updated_at)
    into v_count, v_settings_updated
  from public.marketplace_settings
  where user_id = v_a;
  if v_count <> 1 then
    raise exception 'FALLO: marketplace_settings de A desapareció';
  end if;
  if v_settings_updated is distinct from v_old then
    raise exception 'FALLO: borrar un estafador tocó marketplace_settings.updated_at (%)',
      v_settings_updated;
  end if;

  select count(*), min(updated_at)
    into v_count, v_listing_updated
  from public.marketplace_listings
  where id = v_listing;
  if v_count <> 1 then
    raise exception 'FALLO: el producto de prueba de A desapareció';
  end if;
  if v_listing_updated is distinct from v_old then
    raise exception 'FALLO: borrar un estafador tocó marketplace_listings.updated_at (%)',
      v_listing_updated;
  end if;

  raise notice 'OK: crear, editar y borrar estafadores no toca ajustes ni publicaciones';
end;
$$;

-- -------------------------------------------------------------
-- 7. Caso 6: trigger updated_at avanza al actualizar
-- -------------------------------------------------------------
do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_a4 uuid := '50000000-0000-4000-8000-0000000000a4';
  v_old timestamptz := '2020-01-01T00:00:00Z';
  v_updated timestamptz;
begin
  insert into public.marketplace_scammers (id, user_id, phone, updated_at)
  values (v_a4, v_a, '77777', v_old);

  select updated_at into strict v_updated
  from public.marketplace_scammers
  where id = v_a4;
  if v_updated is distinct from v_old then
    raise exception 'FALLO: el insert no conservó updated_at antiguo (%)', v_updated;
  end if;

  update public.marketplace_scammers
  set name = 'Trigger A'
  where id = v_a4;

  select updated_at into strict v_updated
  from public.marketplace_scammers
  where id = v_a4;
  if v_updated is not distinct from v_old then
    raise exception 'FALLO: el trigger no actualizó updated_at (%)', v_updated;
  end if;
  if v_updated <= v_old then
    raise exception 'FALLO: updated_at no avanzó (%)', v_updated;
  end if;

  raise notice 'OK: trigger marketplace_scammers_touch_updated_at avanza updated_at';
end;
$$;

-- -------------------------------------------------------------
-- 8. Caso 7: RLS entre A y B; unicidad por dueño
-- -------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}',
  true
);

do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_b uuid := '00000000-0000-4000-8000-00000000000b';
  v_a1 uuid := '50000000-0000-4000-8000-0000000000a1';
  v_a2 uuid := '50000000-0000-4000-8000-0000000000a2';
  v_a4 uuid := '50000000-0000-4000-8000-0000000000a4';
  v_b1 uuid := '50000000-0000-4000-8000-0000000000b1';
  v_b2 uuid := '50000000-0000-4000-8000-0000000000b2';
  v_row public.marketplace_scammers%rowtype;
  v_state text;
  v_msg text;
  n integer;
begin
  -- B puede crear con el mismo teléfono de A: la unicidad es por dueño.
  insert into public.marketplace_scammers (id, user_id, name, phone)
  values (v_b1, v_b, 'B mismo teléfono', '+53 5555 0101');

  insert into public.marketplace_scammers (id, user_id, name, phone)
  values (v_b2, v_b, 'B para borrar', '+1 555 010 9999');

  select count(*) into n
  from public.marketplace_scammers;
  if n <> 2 then
    raise exception 'FALLO: B ve % registros (esperaba solo sus 2)', n;
  end if;

  select count(*) into n
  from public.marketplace_scammers
  where user_id = v_a;
  if n <> 0 then
    raise exception 'FALLO: B ve % registros de A', n;
  end if;

  select count(*) into n
  from public.marketplace_scammers
  where id in (v_a1, v_a2, v_a4);
  if n <> 0 then
    raise exception 'FALLO: B ve % registros identificados de A', n;
  end if;

  select * into v_row
  from public.marketplace_scammers
  where id = v_b1;
  if not found or v_row.phone_digits is distinct from '5355550101' then
    raise exception 'FALLO: B no ve correctamente su registro con el mismo teléfono';
  end if;

  -- B no puede actualizar ni borrar filas de A.
  update public.marketplace_scammers
  set name = 'Hack'
  where id = v_a1;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B modificó un registro de A';
  end if;

  delete from public.marketplace_scammers
  where id = v_a1;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B borró un registro de A';
  end if;

  -- B no puede insertar con el user_id de A.
  v_state := null;
  v_msg := null;
  begin
    insert into public.marketplace_scammers (user_id, phone)
    values (v_a, '+1 555 000 0001');
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '42501'
    or v_msg not ilike '%row-level security%' then
    raise exception 'FALLO: B insertó con user_id de A (SQLSTATE %, mensaje %)',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  -- B sí puede editar y borrar sus propias filas.
  update public.marketplace_scammers
  set name = 'B editado'
  where id = v_b1;
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FALLO: B no pudo editar su propio registro (% filas)', n;
  end if;

  delete from public.marketplace_scammers
  where id = v_b2;
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FALLO: B no pudo borrar su propio registro (% filas)', n;
  end if;

  select * into v_row
  from public.marketplace_scammers
  where id = v_b1;
  if not found or v_row.name is distinct from 'B editado' then
    raise exception 'FALLO: la edición propia de B no se conservó';
  end if;

  select count(*) into n
  from public.marketplace_scammers
  where user_id = v_b;
  if n <> 1 then
    raise exception 'FALLO: B esperaba 1 registro propio, hay %', n;
  end if;

  raise notice 'OK: RLS aísla A y B; unicidad por dueño y CRUD propio';
end;
$$;

-- -------------------------------------------------------------
-- 9. Caso 8: validaciones de longitud y dígitos como A
-- -------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_case record;
  v_state text;
  v_msg text;
  n integer;
begin
  for v_case in
    select *
    from (values
      (
        'phone vacío',
        ''::text,
        ''::text,
        ''::text,
        ''::text
      ),
      (
        'phone solo espacios',
        '   '::text,
        ''::text,
        ''::text,
        ''::text
      ),
      (
        'phone con 4 dígitos',
        '1234'::text,
        ''::text,
        ''::text,
        ''::text
      ),
      (
        'phone con 16 dígitos',
        '1234567890123456'::text,
        ''::text,
        ''::text,
        ''::text
      ),
      (
        'phone de más de 40 caracteres',
        '1' || repeat(' ', 39) || '2345',
        ''::text,
        ''::text,
        ''::text
      ),
      (
        'name de más de 120 caracteres',
        '900001'::text,
        repeat('n', 121),
        ''::text,
        ''::text
      ),
      (
        'address de más de 300 caracteres',
        '900002'::text,
        ''::text,
        repeat('d', 301),
        ''::text
      ),
      (
        'details de más de 4000 caracteres',
        '900003'::text,
        ''::text,
        ''::text,
        repeat('x', 4001)
      )
    ) as t(label, phone, name, address, details)
  loop
    v_state := null;
    v_msg := null;
    begin
      insert into public.marketplace_scammers (
        user_id, phone, name, address, details
      )
      values (
        v_a,
        v_case.phone,
        v_case.name,
        v_case.address,
        v_case.details
      );
    exception
      when others then
        get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
    end;

    if v_state is distinct from '23514' then
      raise exception 'FALLO: % devolvió SQLSTATE % (esperaba 23514): %',
        v_case.label, coalesce(v_state, 'sin error'), coalesce(v_msg, '');
    end if;
  end loop;

  select count(*) into n
  from public.marketplace_scammers
  where user_id = v_a;
  if n <> 3 then
    raise exception 'FALLO: las validaciones dejaron % registros de A (esperaba 3)', n;
  end if;

  raise notice 'OK: validaciones de teléfono, longitud y dígitos rechazadas sin persistir';
end;
$$;

-- -------------------------------------------------------------
-- 10. Caso 9: A borra uno de sus registros y B sigue intacto
-- -------------------------------------------------------------
do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_a2 uuid := '50000000-0000-4000-8000-0000000000a2';
  n integer;
begin
  delete from public.marketplace_scammers
  where id = v_a2;
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FALLO: A no pudo borrar su registro (% filas)', n;
  end if;

  select count(*) into n
  from public.marketplace_scammers
  where id = v_a2;
  if n <> 0 then
    raise exception 'FALLO: el registro borrado de A sigue existiendo';
  end if;

  select count(*) into n
  from public.marketplace_scammers
  where user_id = v_a;
  if n <> 2 then
    raise exception 'FALLO: A esperaba 2 registros tras borrar, hay %', n;
  end if;

  raise notice 'OK: A borra su registro y conserva el resto';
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
  v_b uuid := '00000000-0000-4000-8000-00000000000b';
  v_b1 uuid := '50000000-0000-4000-8000-0000000000b1';
  v_row public.marketplace_scammers%rowtype;
  n integer;
begin
  select count(*) into n
  from public.marketplace_scammers
  where user_id = v_b;
  if n <> 1 then
    raise exception 'FALLO: B esperaba 1 registro intacto, hay %', n;
  end if;

  select * into v_row
  from public.marketplace_scammers
  where id = v_b1;
  if not found
    or v_row.name is distinct from 'B editado'
    or v_row.phone is distinct from '+53 5555 0101' then
    raise exception 'FALLO: el registro de B no quedó intacto tras el borrado de A';
  end if;

  raise notice 'OK: el borrado de A no afecta al registro de B';
end;
$$;

reset role;

rollback;

select 'marketplace scammers RLS OK' as result;
