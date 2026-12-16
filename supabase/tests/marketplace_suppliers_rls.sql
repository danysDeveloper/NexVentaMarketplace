-- =============================================================
-- Prueba de aceptación — Proveedores privados NexVenta
-- Ejecutar COMPLETO después de aplicar 0003_marketplace_suppliers.sql.
-- Termina con ROLLBACK: no deja usuarios ni datos de prueba.
--
-- No consume la secuencia de códigos de referencia: las
-- publicaciones de prueba quedan en estado draft.
-- Ejecutar solo con autorización explícita.
-- =============================================================

begin;

-- Preflight: si la migración no está aplicada, estas consultas fallan
-- primero con "relation public.marketplace_suppliers does not exist".
select count(*) from public.marketplace_suppliers;
select count(*) from public.marketplace_supplier_vouchers;
select count(*) from public.marketplace_listing_suppliers;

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
    'authenticated', 'authenticated', 'suppliers-a@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  ),
  (
    '00000000-0000-4000-8000-00000000000b',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'suppliers-b@example.test', '',
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}', '{}'
  );

-- -------------------------------------------------------------
-- 2. Caso 1: anon sin privilegios en tablas ni en la RPC
-- -------------------------------------------------------------
set local role anon;

do $$
declare
  v_sql text;
  v_state text;
  v_msg text;
begin
  foreach v_sql in array array[
    $sql$select 1 from public.marketplace_suppliers limit 1$sql$,
    $sql$insert into public.marketplace_suppliers (user_id, name) values ('00000000-0000-4000-8000-00000000000a', 'Anon')$sql$,
    $sql$update public.marketplace_suppliers set name = 'Anon' where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$delete from public.marketplace_suppliers where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$select 1 from public.marketplace_supplier_vouchers limit 1$sql$,
    $sql$insert into public.marketplace_supplier_vouchers (user_id, supplier_id, name, body, sort_order) values ('00000000-0000-4000-8000-00000000000a', '99999999-9999-4999-8999-999999999999', 'Anon', 'Anon', 0)$sql$,
    $sql$update public.marketplace_supplier_vouchers set body = 'Anon' where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$delete from public.marketplace_supplier_vouchers where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$select 1 from public.marketplace_listing_suppliers limit 1$sql$,
    $sql$insert into public.marketplace_listing_suppliers (listing_id, user_id, supplier_id) values ('99999999-9999-4999-8999-999999999999', '00000000-0000-4000-8000-00000000000a', '99999999-9999-4999-8999-999999999999')$sql$,
    $sql$update public.marketplace_listing_suppliers set updated_at = now() where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$delete from public.marketplace_listing_suppliers where user_id = '00000000-0000-4000-8000-00000000000a'$sql$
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

  v_state := null;
  v_msg := null;
  begin
    perform public.save_marketplace_supplier(
      null, 'Anon', '', '', '', '', '[]'::jsonb
    );
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;

  if v_state is distinct from '42501'
    or v_msg not like 'permission denied for function%' then
    raise exception 'FALLO: anon ejecutó save_marketplace_supplier (SQLSTATE %, mensaje %)',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  raise notice 'OK: anon sin acceso a tablas ni RPC de proveedores';
end;
$$;

reset role;

-- -------------------------------------------------------------
-- 3. Caso 2: service_role sin privilegios; authenticated con CRUD;
--    sin concesiones a anon ni service_role
-- -------------------------------------------------------------
set local role service_role;

do $$
declare
  v_sql text;
  v_state text;
  v_msg text;
begin
  foreach v_sql in array array[
    $sql$select 1 from public.marketplace_suppliers limit 1$sql$,
    $sql$insert into public.marketplace_suppliers (user_id, name) values ('00000000-0000-4000-8000-00000000000a', 'Service')$sql$,
    $sql$update public.marketplace_suppliers set name = 'Service' where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$delete from public.marketplace_suppliers where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$select 1 from public.marketplace_supplier_vouchers limit 1$sql$,
    $sql$insert into public.marketplace_supplier_vouchers (user_id, supplier_id, name, body, sort_order) values ('00000000-0000-4000-8000-00000000000a', '99999999-9999-4999-8999-999999999999', 'Service', 'Service', 0)$sql$,
    $sql$update public.marketplace_supplier_vouchers set body = 'Service' where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$delete from public.marketplace_supplier_vouchers where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$select 1 from public.marketplace_listing_suppliers limit 1$sql$,
    $sql$insert into public.marketplace_listing_suppliers (listing_id, user_id, supplier_id) values ('99999999-9999-4999-8999-999999999999', '00000000-0000-4000-8000-00000000000a', '99999999-9999-4999-8999-999999999999')$sql$,
    $sql$update public.marketplace_listing_suppliers set updated_at = now() where user_id = '00000000-0000-4000-8000-00000000000a'$sql$,
    $sql$delete from public.marketplace_listing_suppliers where user_id = '00000000-0000-4000-8000-00000000000a'$sql$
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

  v_state := null;
  v_msg := null;
  begin
    perform public.save_marketplace_supplier(
      null, 'Service', '', '', '', '', '[]'::jsonb
    );
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;

  if v_state is distinct from '42501'
    or v_msg not like 'permission denied for function%' then
    raise exception 'FALLO: service_role ejecutó save_marketplace_supplier (SQLSTATE %, mensaje %)',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  raise notice 'OK: service_role sin acceso a tablas ni RPC de proveedores';
end;
$$;

reset role;

do $$
declare
  v_count integer;
  v_missing text;
begin
  select count(*)
    into v_count
  from information_schema.role_table_grants g
  where g.table_schema = 'public'
    and g.table_name in (
      'marketplace_suppliers',
      'marketplace_supplier_vouchers',
      'marketplace_listing_suppliers'
    )
    and g.grantee in ('anon', 'service_role');

  if v_count <> 0 then
    raise exception 'FALLO: hay % concesiones de tablas para anon o service_role', v_count;
  end if;

  select string_agg(e.table_name || ':' || e.privilege, ', ' order by e.table_name, e.privilege)
    into v_missing
  from (values
    ('marketplace_suppliers', 'SELECT'),
    ('marketplace_suppliers', 'INSERT'),
    ('marketplace_suppliers', 'UPDATE'),
    ('marketplace_suppliers', 'DELETE'),
    ('marketplace_supplier_vouchers', 'SELECT'),
    ('marketplace_supplier_vouchers', 'INSERT'),
    ('marketplace_supplier_vouchers', 'UPDATE'),
    ('marketplace_supplier_vouchers', 'DELETE'),
    ('marketplace_listing_suppliers', 'SELECT'),
    ('marketplace_listing_suppliers', 'INSERT'),
    ('marketplace_listing_suppliers', 'UPDATE'),
    ('marketplace_listing_suppliers', 'DELETE')
  ) as e(table_name, privilege)
  where not exists (
    select 1
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = e.table_name
      and g.grantee = 'authenticated'
      and g.privilege_type = e.privilege
  );

  if v_missing is not null then
    raise exception 'FALLO: authenticated sin privilegios en proveedores: %', v_missing;
  end if;

  if has_function_privilege(
    'anon',
    'public.save_marketplace_supplier(uuid,text,text,text,text,text,jsonb)',
    'execute'
  ) then
    raise exception 'FALLO: anon tiene execute sobre save_marketplace_supplier';
  end if;

  if has_function_privilege(
    'service_role',
    'public.save_marketplace_supplier(uuid,text,text,text,text,text,jsonb)',
    'execute'
  ) then
    raise exception 'FALLO: service_role tiene execute sobre save_marketplace_supplier';
  end if;

  raise notice 'OK: sin concesiones para anon/service_role y CRUD completo para authenticated';
end;
$$;

-- -------------------------------------------------------------
-- 4. Caso 3: A crea categoría, producto draft y proveedor con
--    dos vales vía RPC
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

insert into public.marketplace_listings (
  id, user_id, category_id, title, slug, description, price_usd,
  status, updated_at
)
values
  (
    '20000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-00000000000a',
    '10000000-0000-4000-8000-0000000000a1',
    'Producto A',
    'producto-a',
    'Producto de prueba de A.',
    120,
    'draft',
    '2020-01-01T00:00:00Z'
  ),
  (
    '20000000-0000-4000-8000-0000000000a2',
    '00000000-0000-4000-8000-00000000000a',
    '10000000-0000-4000-8000-0000000000a1',
    'Producto A 2',
    'producto-a-2',
    'Segundo producto de prueba de A.',
    130,
    'draft',
    '2020-01-01T00:00:00Z'
  );

do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_supplier uuid;
  v_notes text := E'  Notas privadas\nsegunda línea  ';
  v_body text := E'  Hola ' || chr(128075) || E'\nLínea 2\n  con espacios  ';
  v_row public.marketplace_suppliers%rowtype;
  v_count integer;
  v_distinct_ids integer;
  v_orders integer[];
  v_names text[];
  v_ids uuid[];
  v_body_zero text;
  v_body_one text;
begin
  v_supplier := public.save_marketplace_supplier(
    null,
    '  Proveedor A  ',
    '  Contacto A  ',
    '  +53 5555 0101  ',
    '  a@example.test  ',
    v_notes,
    jsonb_build_array(
      jsonb_build_object('name', '  Vale Principal  ', 'body', v_body),
      jsonb_build_object('name', 'Vale Secundario', 'body', 'Cuerpo secundario')
    )
  );

  if v_supplier is null then
    raise exception 'FALLO: save_marketplace_supplier no devolvió id';
  end if;

  perform set_config('test.a_supplier_id', v_supplier::text, true);

  select * into v_row
  from public.marketplace_suppliers
  where id = v_supplier;
  if not found then
    raise exception 'FALLO: el proveedor creado por la RPC no se encontró';
  end if;

  if v_row.user_id is distinct from v_a then
    raise exception 'FALLO: user_id inesperado en el proveedor: %', v_row.user_id;
  end if;
  if v_row.name is distinct from 'Proveedor A' then
    raise exception 'FALLO: nombre del proveedor no recortado: "%"', v_row.name;
  end if;
  if v_row.contact_name is distinct from 'Contacto A' then
    raise exception 'FALLO: contacto no recortado: "%"', v_row.contact_name;
  end if;
  if v_row.phone is distinct from '+53 5555 0101' then
    raise exception 'FALLO: teléfono no recortado: "%"', v_row.phone;
  end if;
  if v_row.email is distinct from 'a@example.test' then
    raise exception 'FALLO: email no recortado: "%"', v_row.email;
  end if;
  if v_row.notes is distinct from v_notes then
    raise exception 'FALLO: notas alteradas: "%"', v_row.notes;
  end if;

  select
    count(*),
    count(distinct v.id),
    coalesce(array_agg(v.sort_order order by v.sort_order), '{}'::integer[]),
    coalesce(array_agg(v.name order by v.sort_order), '{}'::text[]),
    coalesce(array_agg(v.id order by v.sort_order), '{}'::uuid[])
  into v_count, v_distinct_ids, v_orders, v_names, v_ids
  from public.marketplace_supplier_vouchers v
  where v.supplier_id = v_supplier
    and v.user_id = v_a;

  if v_count <> 2 then
    raise exception 'FALLO: se esperaban 2 vales, hay %', v_count;
  end if;
  if v_distinct_ids <> 2 or v_ids[1] is null or v_ids[2] is null then
    raise exception 'FALLO: los vales no tienen ids nuevos distintos';
  end if;
  if v_orders is distinct from array[0, 1] then
    raise exception 'FALLO: sort_order inesperado en vales: %', v_orders;
  end if;
  if v_names is distinct from array['Vale Principal', 'Vale Secundario'] then
    raise exception 'FALLO: nombres de vales inesperados: %', v_names;
  end if;

  select v.body into v_body_zero
  from public.marketplace_supplier_vouchers v
  where v.supplier_id = v_supplier and v.sort_order = 0;
  if v_body_zero is distinct from v_body then
    raise exception 'FALLO: body del vale 0 alterado: "%"', v_body_zero;
  end if;

  select v.body into v_body_one
  from public.marketplace_supplier_vouchers v
  where v.supplier_id = v_supplier and v.sort_order = 1;
  if v_body_one is distinct from 'Cuerpo secundario' then
    raise exception 'FALLO: body del vale 1 inesperado: "%"', v_body_one;
  end if;

  raise notice 'OK: proveedor recortado, notas/body intactos y vales ordenados 0..1';
end;
$$;

-- -------------------------------------------------------------
-- 5. Caso 4: duplicados de proveedor y de vale
-- -------------------------------------------------------------
do $$
declare
  v_supplier uuid := current_setting('test.a_supplier_id')::uuid;
  v_state text;
  v_msg text;
begin
  v_state := null;
  v_msg := null;
  begin
    perform public.save_marketplace_supplier(
      null,
      '  pRoVeEdOr A  ',
      '',
      '',
      '',
      '',
      '[]'::jsonb
    );
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;

  if v_state is distinct from '23505' then
    raise exception 'FALLO: proveedor duplicado devolvió SQLSTATE % (esperaba 23505): %',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;
  if v_msg is distinct from 'Ya existe un proveedor con ese nombre.' then
    raise exception 'FALLO: mensaje inesperado en proveedor duplicado: %', v_msg;
  end if;
  raise notice 'OK: rechaza proveedor duplicado por mayúsculas/espacios';

  v_state := null;
  v_msg := null;
  begin
    perform public.save_marketplace_supplier(
      v_supplier,
      'Proveedor A',
      'Contacto A',
      '+53 5555 0101',
      'a@example.test',
      E'  Notas privadas\nsegunda línea  ',
      jsonb_build_array(
        jsonb_build_object('name', 'Vale Duplicado', 'body', 'Uno'),
        jsonb_build_object('name', '  vale duplicado  ', 'body', 'Dos')
      )
    );
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;

  if v_state is distinct from '23505' then
    raise exception 'FALLO: vale duplicado devolvió SQLSTATE % (esperaba 23505): %',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;
  if v_msg is distinct from 'Ya existe un vale con ese nombre en este proveedor.' then
    raise exception 'FALLO: mensaje inesperado en vale duplicado: %', v_msg;
  end if;
  raise notice 'OK: rechaza vales duplicados en el payload';
end;
$$;

-- -------------------------------------------------------------
-- 6. Caso 5: validaciones rechazadas sin persistir cambios
-- -------------------------------------------------------------
do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_vouchers_21 jsonb;
  v_case record;
  v_state text;
  v_msg text;
  n integer;
begin
  select jsonb_agg(
           jsonb_build_object('name', 'Vale ' || i, 'body', 'Texto ' || i)
           order by i
         )
    into v_vouchers_21
  from generate_series(1, 21) as g(i);

  for v_case in
    select *
    from (values
      (
        'nombre de proveedor vacío',
        null::uuid,
        '   '::text,
        ''::text,
        ''::text,
        ''::text,
        ''::text,
        '[]'::jsonb,
        'El nombre del proveedor debe tener entre 1 y 80 caracteres'
      ),
      (
        'email inválido',
        null::uuid,
        'Proveedor Email Inválido'::text,
        'Contacto'::text,
        ''::text,
        'correo-invalido'::text,
        ''::text,
        '[]'::jsonb,
        'El email no es válido'
      ),
      (
        'vale con nombre vacío',
        null::uuid,
        'Proveedor Vale Nombre Vacío'::text,
        ''::text,
        ''::text,
        ''::text,
        ''::text,
        jsonb_build_array(jsonb_build_object('name', '   ', 'body', 'Texto')),
        'El nombre del vale debe tener entre 1 y 60 caracteres'
      ),
      (
        'vale con body solo espacios',
        null::uuid,
        'Proveedor Vale Body Espacios'::text,
        ''::text,
        ''::text,
        ''::text,
        ''::text,
        jsonb_build_array(jsonb_build_object('name', 'Vale', 'body', '     ')),
        'El texto del vale debe tener entre 1 y 1250 caracteres'
      ),
      (
        'vale de 1251 caracteres',
        null::uuid,
        'Proveedor Vale Largo'::text,
        ''::text,
        ''::text,
        ''::text,
        ''::text,
        jsonb_build_array(jsonb_build_object('name', 'Vale', 'body', repeat('a', 1251))),
        'El texto del vale debe tener entre 1 y 1250 caracteres'
      ),
      (
        'p_vouchers objeto (no array)',
        null::uuid,
        'Proveedor Vales Objeto'::text,
        ''::text,
        ''::text,
        ''::text,
        ''::text,
        '{"name":"Vale","body":"Texto"}'::jsonb,
        'Los vales no son válidos'
      ),
      (
        'p_vouchers null',
        null::uuid,
        'Proveedor Vales Nulos'::text,
        ''::text,
        ''::text,
        ''::text,
        ''::text,
        null::jsonb,
        'Los vales no son válidos'
      ),
      (
        '21 vales',
        null::uuid,
        'Proveedor Veintiún Vales'::text,
        ''::text,
        ''::text,
        ''::text,
        ''::text,
        v_vouchers_21,
        'Un proveedor admite hasta 20 vales'
      )
    ) as t(
      label, supplier_id, name, contact_name, phone, email, notes,
      vouchers, expected_message
    )
  loop
    v_state := null;
    v_msg := null;
    begin
      perform public.save_marketplace_supplier(
        v_case.supplier_id,
        v_case.name,
        v_case.contact_name,
        v_case.phone,
        v_case.email,
        v_case.notes,
        v_case.vouchers
      );
    exception
      when others then
        get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
    end;

    if v_state is distinct from '22023' then
      raise exception 'FALLO: % devolvió SQLSTATE % (esperaba 22023): %',
        v_case.label, coalesce(v_state, 'sin error'), coalesce(v_msg, '');
    end if;
    if v_msg is distinct from v_case.expected_message then
      raise exception 'FALLO: % devolvió mensaje "%" (esperaba "%")',
        v_case.label, v_msg, v_case.expected_message;
    end if;
  end loop;

  select count(*) into n
  from public.marketplace_suppliers
  where user_id = v_a;
  if n <> 1 then
    raise exception 'FALLO: las validaciones dejaron % proveedores de A', n;
  end if;

  select count(*) into n
  from public.marketplace_supplier_vouchers
  where user_id = v_a;
  if n <> 2 then
    raise exception 'FALLO: las validaciones dejaron % vales de A', n;
  end if;

  raise notice 'OK: validaciones rechazadas sin persistir cambios';
end;
$$;

-- -------------------------------------------------------------
-- 7. Caso 6: atomicidad de la actualización y limpieza de vales
-- -------------------------------------------------------------
do $$
declare
  v_supplier uuid := current_setting('test.a_supplier_id')::uuid;
  v_notes text := E'  Notas privadas\nsegunda línea  ';
  v_before_supplier jsonb;
  v_after_supplier jsonb;
  v_before_vouchers jsonb;
  v_after_vouchers jsonb;
  v_orders integer[];
  v_names text[];
  v_state text;
  v_msg text;
  n integer;
begin
  select to_jsonb(s)
    into v_before_supplier
  from public.marketplace_suppliers s
  where s.id = v_supplier;
  if v_before_supplier is null then
    raise exception 'FALLO: proveedor A ausente antes de la prueba de atomicidad';
  end if;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', v.id,
               'name', v.name,
               'body', v.body,
               'sort_order', v.sort_order
             )
             order by v.sort_order
           ),
           '[]'::jsonb
         )
    into v_before_vouchers
  from public.marketplace_supplier_vouchers v
  where v.supplier_id = v_supplier;

  v_state := null;
  v_msg := null;
  begin
    perform public.save_marketplace_supplier(
      v_supplier,
      'Proveedor A Cambiado',
      'Contacto Cambiado',
      '+53 5555 9999',
      'cambiado@example.test',
      'Notas cambiadas',
      jsonb_build_array(
        jsonb_build_object('name', 'Vale Válido', 'body', 'Cuerpo válido'),
        jsonb_build_object('name', 'Vale Demasiado Largo', 'body', repeat('x', 1251))
      )
    );
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;

  if v_state is distinct from '22023' then
    raise exception 'FALLO: actualización atómica devolvió SQLSTATE % (esperaba 22023): %',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;
  if v_msg is distinct from 'El texto del vale debe tener entre 1 y 1250 caracteres' then
    raise exception 'FALLO: mensaje inesperado en actualización atómica: %', v_msg;
  end if;

  select to_jsonb(s)
    into v_after_supplier
  from public.marketplace_suppliers s
  where s.id = v_supplier;

  if v_after_supplier is distinct from v_before_supplier then
    raise exception 'FALLO: la RPC fallida modificó el proveedor (antes %, después %)',
      v_before_supplier, v_after_supplier;
  end if;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', v.id,
               'name', v.name,
               'body', v.body,
               'sort_order', v.sort_order
             )
             order by v.sort_order
           ),
           '[]'::jsonb
         )
    into v_after_vouchers
  from public.marketplace_supplier_vouchers v
  where v.supplier_id = v_supplier;

  if v_after_vouchers is distinct from v_before_vouchers then
    raise exception 'FALLO: la RPC fallida modificó los vales (antes %, después %)',
      v_before_vouchers, v_after_vouchers;
  end if;

  -- Guardar con lista vacía elimina todos los vales y conserva el proveedor.
  perform public.save_marketplace_supplier(
    v_supplier,
    'Proveedor A',
    'Contacto A',
    '+53 5555 0101',
    'a@example.test',
    v_notes,
    '[]'::jsonb
  );

  select count(*) into n
  from public.marketplace_supplier_vouchers
  where supplier_id = v_supplier;
  if n <> 0 then
    raise exception 'FALLO: guardar con p_vouchers=[] dejó % vales', n;
  end if;

  select count(*) into n
  from public.marketplace_suppliers
  where id = v_supplier;
  if n <> 1 then
    raise exception 'FALLO: guardar con p_vouchers=[] perdió el proveedor';
  end if;

  -- Re-crear dos vales para las pruebas siguientes.
  perform public.save_marketplace_supplier(
    v_supplier,
    'Proveedor A',
    'Contacto A',
    '+53 5555 0101',
    'a@example.test',
    v_notes,
    jsonb_build_array(
      jsonb_build_object('name', 'Vale Nuevo 1', 'body', 'Cuerpo nuevo 1'),
      jsonb_build_object('name', 'Vale Nuevo 2', 'body', 'Cuerpo nuevo 2')
    )
  );

  select
    count(*),
    coalesce(array_agg(v.sort_order order by v.sort_order), '{}'::integer[]),
    coalesce(array_agg(v.name order by v.sort_order), '{}'::text[])
  into n, v_orders, v_names
  from public.marketplace_supplier_vouchers v
  where v.supplier_id = v_supplier;

  if n <> 2 then
    raise exception 'FALLO: se esperaban 2 vales recreados, hay %', n;
  end if;
  if v_orders is distinct from array[0, 1] then
    raise exception 'FALLO: sort_order inesperado tras recrear vales: %', v_orders;
  end if;
  if v_names is distinct from array['Vale Nuevo 1', 'Vale Nuevo 2'] then
    raise exception 'FALLO: nombres inesperados tras recrear vales: %', v_names;
  end if;

  raise notice 'OK: actualización atómica, limpieza con [] y vales recreados';
end;
$$;

-- -------------------------------------------------------------
-- 8. Caso 7: RLS entre usuarios (B no ve ni toca datos de A)
-- -------------------------------------------------------------
-- Asignación inicial de A para que B intente verla y modificarla.
insert into public.marketplace_listing_suppliers (listing_id, user_id, supplier_id)
values (
  '20000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-00000000000a',
  current_setting('test.a_supplier_id')::uuid
);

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
  v_a_supplier uuid := current_setting('test.a_supplier_id')::uuid;
  v_a_listing uuid := '20000000-0000-4000-8000-0000000000a1';
  v_a_listing2 uuid := '20000000-0000-4000-8000-0000000000a2';
  v_b_supplier uuid;
  n integer;
  v_state text;
  v_msg text;
begin
  select count(*) into n from public.marketplace_suppliers;
  if n <> 0 then
    raise exception 'FALLO: B ve % proveedores de A', n;
  end if;

  select count(*) into n from public.marketplace_supplier_vouchers;
  if n <> 0 then
    raise exception 'FALLO: B ve % vales de A', n;
  end if;

  select count(*) into n from public.marketplace_listing_suppliers;
  if n <> 0 then
    raise exception 'FALLO: B ve % asignaciones de A', n;
  end if;

  update public.marketplace_suppliers
    set name = 'Hack'
  where id = v_a_supplier;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B modificó un proveedor de A';
  end if;

  delete from public.marketplace_suppliers
  where id = v_a_supplier;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B borró un proveedor de A';
  end if;

  update public.marketplace_supplier_vouchers
    set body = 'Hack'
  where supplier_id = v_a_supplier;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B modificó vales de A';
  end if;

  delete from public.marketplace_supplier_vouchers
  where supplier_id = v_a_supplier;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B borró vales de A';
  end if;

  update public.marketplace_listing_suppliers
    set supplier_id = v_a_supplier
  where listing_id = v_a_listing;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B modificó una asignación de A';
  end if;

  delete from public.marketplace_listing_suppliers
  where listing_id = v_a_listing;
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FALLO: B borró una asignación de A';
  end if;

  -- Insertar con el user_id de A falla por RLS en las tres tablas.
  v_state := null;
  v_msg := null;
  begin
    insert into public.marketplace_suppliers (user_id, name)
    values (v_a, 'Intruso B');
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '42501' or v_msg not ilike '%row-level security%' then
    raise exception 'FALLO: B insertó proveedor con user_id de A (SQLSTATE %, mensaje %)',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  v_state := null;
  v_msg := null;
  begin
    insert into public.marketplace_supplier_vouchers (
      user_id, supplier_id, name, body, sort_order
    )
    values (v_a, v_a_supplier, 'Intruso B', 'Texto', 0);
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '42501' or v_msg not ilike '%row-level security%' then
    raise exception 'FALLO: B insertó vale con user_id de A (SQLSTATE %, mensaje %)',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  v_state := null;
  v_msg := null;
  begin
    insert into public.marketplace_listing_suppliers (
      listing_id, user_id, supplier_id
    )
    values (v_a_listing2, v_a, v_a_supplier);
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '42501' or v_msg not ilike '%row-level security%' then
    raise exception 'FALLO: B insertó asignación con user_id de A (SQLSTATE %, mensaje %)',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;

  -- B no puede actualizar el proveedor de A vía RPC.
  v_state := null;
  v_msg := null;
  begin
    perform public.save_marketplace_supplier(
      v_a_supplier, 'Hack', '', '', '', '', '[]'::jsonb
    );
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '42501' then
    raise exception 'FALLO: B actualizó el proveedor de A vía RPC (SQLSTATE %, mensaje %)',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;
  if v_msg is distinct from 'Proveedor no válido' then
    raise exception 'FALLO: mensaje inesperado al actualizar proveedor ajeno: %', v_msg;
  end if;

  raise notice 'OK: B no ve ni modifica datos de A y la RPC rechaza proveedor ajeno';

  -- B crea su propia categoría, producto draft y proveedor.
  insert into public.marketplace_categories (id, user_id, name, slug)
  values (
    '10000000-0000-4000-8000-0000000000b1',
    v_b,
    'Categoría B',
    'categoria-b'
  );

  insert into public.marketplace_listings (
    id, user_id, category_id, title, slug, description, price_usd, status
  )
  values (
    '20000000-0000-4000-8000-0000000000b1',
    v_b,
    '10000000-0000-4000-8000-0000000000b1',
    'Producto B',
    'producto-b',
    'Producto de prueba de B.',
    200,
    'draft'
  );

  v_b_supplier := public.save_marketplace_supplier(
    null,
    'Proveedor B',
    '',
    '',
    '',
    '',
    jsonb_build_array(
      jsonb_build_object('name', 'Vale B', 'body', 'Cuerpo B')
    )
  );
  if v_b_supplier is null then
    raise exception 'FALLO: B no pudo crear su proveedor';
  end if;
  perform set_config('test.b_supplier_id', v_b_supplier::text, true);

  select count(*) into n
  from public.marketplace_suppliers
  where user_id = v_b;
  if n <> 1 then
    raise exception 'FALLO: B esperaba 1 proveedor propio, hay %', n;
  end if;

  select count(*) into n
  from public.marketplace_supplier_vouchers
  where supplier_id = v_b_supplier;
  if n <> 1 then
    raise exception 'FALLO: B esperaba 1 vale propio, hay %', n;
  end if;

  raise notice 'OK: B crea su propia categoría, producto y proveedor';
end;
$$;

-- -------------------------------------------------------------
-- 9. Caso 8: FKs compuestas impiden mezclar datos de A y B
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
  v_a_supplier uuid := current_setting('test.a_supplier_id')::uuid;
  v_b_supplier uuid := current_setting('test.b_supplier_id')::uuid;
  v_a_listing uuid := '20000000-0000-4000-8000-0000000000a1';
  v_a_listing2 uuid := '20000000-0000-4000-8000-0000000000a2';
  v_b_listing uuid := '20000000-0000-4000-8000-0000000000b1';
  n integer;
  v_state text;
  v_msg text;
begin
  -- Los intentos de B no alteraron los datos de A.
  select count(*) into n
  from public.marketplace_suppliers
  where id = v_a_supplier and user_id = v_a and name = 'Proveedor A';
  if n <> 1 then
    raise exception 'FALLO: el proveedor de A cambió tras los intentos de B';
  end if;

  select count(*) into n
  from public.marketplace_supplier_vouchers
  where supplier_id = v_a_supplier and user_id = v_a;
  if n <> 2 then
    raise exception 'FALLO: A esperaba 2 vales intactos, hay %', n;
  end if;

  select count(*) into n
  from public.marketplace_listing_suppliers
  where listing_id = v_a_listing
    and user_id = v_a
    and supplier_id = v_a_supplier;
  if n <> 1 then
    raise exception 'FALLO: la asignación inicial de A no está intacta';
  end if;

  -- A con su producto y el proveedor de B.
  v_state := null;
  v_msg := null;
  begin
    insert into public.marketplace_listing_suppliers (
      listing_id, user_id, supplier_id
    )
    values (v_a_listing2, v_a, v_b_supplier);
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '23503' then
    raise exception 'FALLO: FK compuesta proveedor ajeno devolvió SQLSTATE % (esperaba 23503): %',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;
  if v_msg not ilike '%marketplace_listing_suppliers_supplier_fk%' then
    raise exception 'FALLO: mensaje inesperado en FK compuesta de proveedor: %', v_msg;
  end if;

  -- A con su proveedor y el producto de B.
  v_state := null;
  v_msg := null;
  begin
    insert into public.marketplace_listing_suppliers (
      listing_id, user_id, supplier_id
    )
    values (v_b_listing, v_a, v_a_supplier);
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '23503' then
    raise exception 'FALLO: FK compuesta producto ajeno devolvió SQLSTATE % (esperaba 23503): %',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;
  if v_msg not ilike '%marketplace_listing_suppliers_listing_fk%' then
    raise exception 'FALLO: mensaje inesperado en FK compuesta de producto: %', v_msg;
  end if;

  -- Vale de A apuntando al proveedor de B.
  v_state := null;
  v_msg := null;
  begin
    insert into public.marketplace_supplier_vouchers (
      user_id, supplier_id, name, body, sort_order
    )
    values (v_a, v_b_supplier, 'Vale Intruso', 'Texto', 0);
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;
  if v_state is distinct from '23503' then
    raise exception 'FALLO: FK compuesta en vale devolvió SQLSTATE % (esperaba 23503): %',
      coalesce(v_state, 'sin error'), coalesce(v_msg, '');
  end if;
  if v_msg not ilike '%marketplace_supplier_vouchers_supplier_fk%' then
    raise exception 'FALLO: mensaje inesperado en FK compuesta de vale: %', v_msg;
  end if;

  raise notice 'OK: FKs compuestas rechazan cruces entre usuarios';
end;
$$;

-- -------------------------------------------------------------
-- 10. Caso 9: asignar/actualizar/borrar proveedor de un producto
--     no toca la ficha del producto
-- -------------------------------------------------------------
do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_a_supplier uuid := current_setting('test.a_supplier_id')::uuid;
  v_a_listing uuid := '20000000-0000-4000-8000-0000000000a1';
  v_old timestamptz := '2020-01-01T00:00:00Z';
  v_updated timestamptz;
  n integer;
begin
  -- Quitar la asignación inicial creada en el caso 7.
  delete from public.marketplace_listing_suppliers
  where listing_id = v_a_listing;
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FALLO: se esperaba 1 asignación inicial, se borraron %', n;
  end if;

  select updated_at into v_updated
  from public.marketplace_listings
  where id = v_a_listing;
  if v_updated is distinct from v_old then
    raise exception 'FALLO: borrar asignación tocó updated_at del producto (%)', v_updated;
  end if;

  -- Insertar asignación.
  insert into public.marketplace_listing_suppliers (
    listing_id, user_id, supplier_id
  )
  values (v_a_listing, v_a, v_a_supplier);

  select count(*) into n
  from public.marketplace_listing_suppliers
  where listing_id = v_a_listing
    and user_id = v_a
    and supplier_id = v_a_supplier;
  if n <> 1 then
    raise exception 'FALLO: la asignación insertada no existe';
  end if;

  select updated_at into v_updated
  from public.marketplace_listings
  where id = v_a_listing;
  if v_updated is distinct from v_old then
    raise exception 'FALLO: insertar asignación tocó updated_at del producto (%)', v_updated;
  end if;

  -- Upsert (actualizar la asignación existente).
  insert into public.marketplace_listing_suppliers (
    listing_id, user_id, supplier_id
  )
  values (v_a_listing, v_a, v_a_supplier)
  on conflict (listing_id) do update
    set supplier_id = excluded.supplier_id;

  select count(*) into n
  from public.marketplace_listing_suppliers
  where listing_id = v_a_listing;
  if n <> 1 then
    raise exception 'FALLO: el upsert dejó % asignaciones', n;
  end if;

  select updated_at into v_updated
  from public.marketplace_listings
  where id = v_a_listing;
  if v_updated is distinct from v_old then
    raise exception 'FALLO: actualizar asignación tocó updated_at del producto (%)', v_updated;
  end if;

  -- Borrar asignación.
  delete from public.marketplace_listing_suppliers
  where listing_id = v_a_listing;
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FALLO: el borrado de asignación afectó % filas', n;
  end if;

  select count(*) into n
  from public.marketplace_listing_suppliers
  where listing_id = v_a_listing;
  if n <> 0 then
    raise exception 'FALLO: quedaron % asignaciones tras borrar', n;
  end if;

  select updated_at into v_updated
  from public.marketplace_listings
  where id = v_a_listing;
  if v_updated is distinct from v_old then
    raise exception 'FALLO: borrar asignación tocó updated_at del producto (%)', v_updated;
  end if;

  raise notice 'OK: insertar, actualizar y borrar asignación no toca updated_at del producto';
end;
$$;

-- -------------------------------------------------------------
-- 11. Caso 10: cascadas al borrar proveedor y al borrar producto
-- -------------------------------------------------------------
do $$
declare
  v_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_a_supplier uuid := current_setting('test.a_supplier_id')::uuid;
  v_a_listing uuid := '20000000-0000-4000-8000-0000000000a1';
  v_old timestamptz := '2020-01-01T00:00:00Z';
  v_updated timestamptz;
  v_supplier2 uuid;
  n integer;
begin
  -- Asignación activa antes de borrar el proveedor.
  insert into public.marketplace_listing_suppliers (
    listing_id, user_id, supplier_id
  )
  values (v_a_listing, v_a, v_a_supplier);

  select count(*) into n
  from public.marketplace_supplier_vouchers
  where supplier_id = v_a_supplier;
  if n <> 2 then
    raise exception 'FALLO: se esperaban 2 vales antes de borrar el proveedor, hay %', n;
  end if;

  delete from public.marketplace_suppliers
  where id = v_a_supplier;
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FALLO: borrar proveedor afectó % filas (esperaba 1)', n;
  end if;

  select count(*) into n
  from public.marketplace_suppliers
  where id = v_a_supplier;
  if n <> 0 then
    raise exception 'FALLO: el proveedor borrado sigue existiendo';
  end if;

  select count(*) into n
  from public.marketplace_supplier_vouchers
  where supplier_id = v_a_supplier;
  if n <> 0 then
    raise exception 'FALLO: quedaron % vales tras borrar el proveedor', n;
  end if;

  select count(*) into n
  from public.marketplace_listing_suppliers
  where supplier_id = v_a_supplier;
  if n <> 0 then
    raise exception 'FALLO: quedaron % asignaciones tras borrar el proveedor', n;
  end if;

  select count(*), max(updated_at)
    into n, v_updated
  from public.marketplace_listings
  where id = v_a_listing;
  if n <> 1 then
    raise exception 'FALLO: borrar el proveedor eliminó el producto';
  end if;
  if v_updated is distinct from v_old then
    raise exception 'FALLO: borrar el proveedor tocó updated_at del producto (%)', v_updated;
  end if;

  raise notice 'OK: borrar proveedor elimina vales y asignaciones sin tocar el producto';

  -- Segundo proveedor de A para probar la cascada al borrar el producto.
  v_supplier2 := public.save_marketplace_supplier(
    null,
    'Proveedor A Secundario',
    '',
    '',
    '',
    '',
    jsonb_build_array(
      jsonb_build_object('name', 'Vale Secundario', 'body', 'Cuerpo secundario')
    )
  );
  if v_supplier2 is null then
    raise exception 'FALLO: no se creó el segundo proveedor de A';
  end if;
  perform set_config('test.a_supplier2_id', v_supplier2::text, true);

  insert into public.marketplace_listing_suppliers (
    listing_id, user_id, supplier_id
  )
  values (v_a_listing, v_a, v_supplier2);

  select count(*) into n
  from public.marketplace_listing_suppliers
  where listing_id = v_a_listing
    and supplier_id = v_supplier2;
  if n <> 1 then
    raise exception 'FALLO: no se creó la asignación con el segundo proveedor';
  end if;
end;
$$;

reset role;

delete from public.marketplace_listings
where id = '20000000-0000-4000-8000-0000000000a1';

do $$
declare
  v_a_listing uuid := '20000000-0000-4000-8000-0000000000a1';
  v_supplier2 uuid := current_setting('test.a_supplier2_id')::uuid;
  n integer;
begin
  select count(*) into n
  from public.marketplace_listings
  where id = v_a_listing;
  if n <> 0 then
    raise exception 'FALLO: el producto no se borró';
  end if;

  select count(*) into n
  from public.marketplace_listing_suppliers
  where listing_id = v_a_listing;
  if n <> 0 then
    raise exception 'FALLO: quedaron % asignaciones tras borrar el producto', n;
  end if;

  select count(*) into n
  from public.marketplace_suppliers
  where id = v_supplier2;
  if n <> 1 then
    raise exception 'FALLO: borrar el producto eliminó el proveedor';
  end if;

  select count(*) into n
  from public.marketplace_supplier_vouchers
  where supplier_id = v_supplier2;
  if n <> 1 then
    raise exception 'FALLO: borrar el producto eliminó los vales del proveedor';
  end if;

  raise notice 'OK: borrar producto elimina su asignación sin tocar el proveedor';
end;
$$;

rollback;

select 'marketplace suppliers RLS OK' as result;
