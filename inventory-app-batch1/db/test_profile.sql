-- Test profile: a separate copy of the database for trying things out.
--
-- Everything lives in its own schema, "inventory_test". The real data (schema
-- "public") is only READ here, never changed. People who sign in with the test
-- code work only in "inventory_test".
--
-- What it copies: the structure, the rules, the settings and the catalog
-- (suppliers, categories, products with units and par levels).
-- What it does NOT copy: inventories, orders, register reports, history and
-- employee names. It adds "Test Employee 1" and "Test Employee 2" instead.
--
-- Run it again to start from zero (this DELETES everything made in the test
-- profile), and after every new file in db/migrations, so that the test
-- profile gets the same change.
--
-- After the FIRST run: Supabase -> Project Settings -> Data API ->
-- Exposed schemas -> add "inventory_test" -> Save.

begin;

drop schema if exists inventory_test cascade;
create schema inventory_test;

do $$
declare
  r     record;
  e     record;
  v_def text;
begin
  -- With an empty search path Postgres writes every name in full
  -- ("public.products"), so "public." can be swapped for "inventory_test.".
  perform set_config('search_path', '', true);
  perform set_config('check_function_bodies', 'off', true);

  -- 1. Number sequences (not the ones that belong to an identity column)
  for r in
    select c.relname from pg_catalog.pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
       and not exists (select 1 from pg_catalog.pg_depend d where d.objid = c.oid and d.deptype in ('i', 'e'))
  loop
    execute format('create sequence inventory_test.%I', r.relname);
  end loop;

  -- 2. Functions. Each one is pinned to the test schema, so it cannot reach
  --    the real tables even by mistake. The enum types are shared.
  for r in
    select p.oid, p.oid::regprocedure::text as signature
      from pg_catalog.pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
       and p.prorettype <> 'pg_catalog.event_trigger'::regtype
       and not exists (select 1 from pg_catalog.pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    v_def := replace(pg_get_functiondef(r.oid), 'public.', 'inventory_test.');
    for e in
      select t.typname from pg_catalog.pg_type t
       where t.typnamespace = 'public'::regnamespace and t.typtype = 'e'
    loop
      v_def := regexp_replace(v_def, '(inventory_test\.)?\m' || e.typname || '\M', 'public.' || e.typname, 'g');
      r.signature := regexp_replace(r.signature, 'public\.' || e.typname || '\M', '@' || e.typname, 'g');
    end loop;
    execute v_def;
    execute format('alter function %s set search_path = inventory_test, pg_temp',
                   replace(replace(r.signature, 'public.', 'inventory_test.'), '@', 'public.'));
  end loop;

  -- 3. Tables with their checks, indexes and defaults
  for r in
    select c.oid, c.relname from pg_catalog.pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
       and not exists (select 1 from pg_catalog.pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('create table inventory_test.%I (like public.%I including all)', r.relname, r.relname);
    execute format('alter table inventory_test.%I enable row level security', r.relname);
  end loop;

  -- Defaults that call one of our own functions or sequences
  for r in
    select c.relname, a.attname, pg_get_expr(d.adbin, d.adrelid) as expr
      from pg_catalog.pg_attrdef d
      join pg_catalog.pg_class c on c.oid = d.adrelid
      join pg_catalog.pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
     where c.relnamespace = 'inventory_test'::regnamespace and a.attgenerated = ''
       and pg_get_expr(d.adbin, d.adrelid) ~ '(^|[^:])public\.[^ ]*\(|nextval\(''public\.'
  loop
    execute format('alter table inventory_test.%I alter column %I set default %s',
                   r.relname, r.attname, replace(r.expr, 'public.', 'inventory_test.'));
  end loop;

  -- 4. Links between tables
  for r in
    select c.relname, k.conname, pg_get_constraintdef(k.oid) as def
      from pg_catalog.pg_constraint k
      join pg_catalog.pg_class c on c.oid = k.conrelid
     where c.relnamespace = 'public'::regnamespace and k.contype = 'f'
  loop
    execute format('alter table inventory_test.%I add constraint %I %s',
                   r.relname, r.conname, replace(r.def, 'public.', 'inventory_test.'));
  end loop;

  -- 5. The locks (triggers)
  for r in
    select pg_get_triggerdef(t.oid) as def
      from pg_catalog.pg_trigger t
      join pg_catalog.pg_class c on c.oid = t.tgrelid
     where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
  loop
    execute replace(r.def, 'public.', 'inventory_test.');
  end loop;
end $$;

-- 6. Settings and catalog ------------------------------------------------
-- Test rows get their OWN ids. So a page left open in the wrong profile can
-- never hit a real product, and the other way round.
create function inventory_test.test_id(p_id uuid) returns uuid
language sql immutable as $$
  select overlay(overlay(md5('inventory_test:' || p_id::text) placing '4' from 13) placing '8' from 17)::uuid
$$;

insert into inventory_test.app_settings select * from public.app_settings;

insert into inventory_test.suppliers
select (jsonb_populate_record(null::inventory_test.suppliers,
         to_jsonb(s) || jsonb_build_object('id', inventory_test.test_id(s.id)))).*
  from public.suppliers s;

insert into inventory_test.categories
select (jsonb_populate_record(null::inventory_test.categories,
         to_jsonb(c) || jsonb_build_object(
           'id', inventory_test.test_id(c.id),
           'supplier_id', inventory_test.test_id(c.supplier_id)))).*
  from public.categories c;

insert into inventory_test.products
select (jsonb_populate_record(null::inventory_test.products,
         to_jsonb(p) || jsonb_build_object(
           'id', inventory_test.test_id(p.id),
           'category_id', inventory_test.test_id(p.category_id),
           'list_supplier_id', inventory_test.test_id(p.list_supplier_id),
           'order_supplier_id', inventory_test.test_id(p.order_supplier_id)))).*
  from public.products p;

insert into inventory_test.employees (name) values ('Test Employee 1'), ('Test Employee 2');

-- 7. Private, like the real data: only the app's server may use it --------
revoke all on schema inventory_test from public;
revoke all on all functions in schema inventory_test from public;
grant usage on schema inventory_test to service_role;
grant select, insert, update, delete on all tables in schema inventory_test to service_role;
grant usage, select on all sequences in schema inventory_test to service_role;
grant execute on all functions in schema inventory_test to service_role;

commit;

notify pgrst, 'reload schema';

-- Should show the same number of products twice, and 0 test inventories.
select (select count(*) from public.products)                   as real_products,
       (select count(*) from inventory_test.products)           as test_products,
       (select count(*) from inventory_test.inventory_sessions) as test_inventories;
