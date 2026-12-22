// Runs db/test_profile.sql on the real database files and checks that work in
// the test profile (schema inventory_test) never touches the real data.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { afterAll, beforeAll, expect, it } from 'vitest';

const dbDir = fileURLToPath(new URL('../db/', import.meta.url));
const sqlFile = (path: string) => readFileSync(dbDir + path, 'utf8');

let db: PGlite;

async function rows<T = Record<string, unknown>>(sql: string): Promise<T[]> {
  return (await db.query<T>(sql)).rows;
}

// Every row of every real table, as text.
async function realData(): Promise<Record<string, unknown>> {
  const tables = await rows<{ name: string }>("select tablename as name from pg_tables where schemaname = 'public' order by 1");
  const all: Record<string, unknown> = {};
  for (const { name } of tables) {
    all[name] = await rows(`select t::text as row from public."${name}" t order by 1`);
  }
  return all;
}

// A whole count, from start to a ready order, plus catalog changes.
async function workInTestProfile() {
  await db.exec(`
    select inventory_test.start_inventory_session(
      (select id from inventory_test.employees where name = 'Test Employee 1'), 'weekly');
    update inventory_test.inventory_session_items set in_stock = 1, order_qty = 2;
    select inventory_test.complete_inventory_session((select id from inventory_test.inventory_sessions));
    update inventory_test.supplier_orders set status = 'ready', ready_at = now();
    update inventory_test.products set name = name || ' (test)', par_level = 7;
    insert into inventory_test.audit_log (actor, actor_role, action, entity) values ('admin', 'admin', 'x', 'y');
  `);
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(sqlFile('schema.sql'));
  for (const file of readdirSync(`${dbDir}migrations`).sort()) await db.exec(sqlFile(`migrations/${file}`));
  await db.exec(sqlFile('seed.sql'));
  // Real data that must survive: a finished count and an open one.
  await db.exec(`
    insert into employees (name) values ('Maria');
    update products set par_level = 3 where name = 'Avocado';
    select start_inventory_session((select id from employees), 'weekly');
    update inventory_session_items set in_stock = 4, order_qty = 1;
    select complete_inventory_session((select id from inventory_sessions));
    select start_inventory_session((select id from employees), 'weekly');
  `);
});

afterAll(async () => {
  await db?.close();
});

it('copies the catalog with new ids, and no employees, counts or orders', async () => {
  const before = await realData();
  await db.exec(sqlFile('test_profile.sql'));
  expect(await realData()).toEqual(before);

  const catalog = (schema: string) =>
    rows(`select p.name, p.par_level, p.sort_order, c.name as category, l.name as list, o.name as supplier
            from ${schema}.products p
            left join ${schema}.categories c on c.id = p.category_id
            join ${schema}.suppliers l on l.id = p.list_supplier_id
            join ${schema}.suppliers o on o.id = p.order_supplier_id
           order by l.name, o.name, p.name`);
  expect(await catalog('inventory_test')).toEqual(await catalog('public'));
  expect(await rows('select id from public.products intersect select id from inventory_test.products')).toEqual([]);
  expect(await rows('select name from inventory_test.employees order by 1')).toEqual([
    { name: 'Test Employee 1' },
    { name: 'Test Employee 2' },
  ]);
  expect(await rows('select id from inventory_test.inventory_sessions')).toEqual([]);
});

it('nothing in the test schema points at a real table, function or sequence', async () => {
  const links = await rows(`
    select 'fk ' || conname as link from pg_constraint
     where connamespace = 'inventory_test'::regnamespace and contype = 'f'
       and confrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)
    union all
    select 'trigger ' || t.tgname from pg_trigger t
      join pg_class c on c.oid = t.tgrelid join pg_proc p on p.oid = t.tgfoid
     where c.relnamespace = 'inventory_test'::regnamespace and p.pronamespace = 'public'::regnamespace
    union all
    select 'default ' || c.relname from pg_depend d
      join pg_attrdef a on a.oid = d.objid and d.classid = 'pg_attrdef'::regclass
      join pg_class c on c.oid = a.adrelid
     where c.relnamespace = 'inventory_test'::regnamespace
       and ((d.refclassid = 'pg_proc'::regclass and d.refobjid in (select oid from pg_proc where pronamespace = 'public'::regnamespace))
         or (d.refclassid = 'pg_class'::regclass and d.refobjid in (select oid from pg_class where relnamespace = 'public'::regnamespace)))
    union all
    select 'function ' || proname from pg_proc
     where pronamespace = 'inventory_test'::regnamespace and proname <> 'test_id'
       and coalesce(array_to_string(proconfig, ','), '') <> 'search_path=inventory_test, pg_temp'`);
  expect(links).toEqual([]);

  const triggers = (schema: string) =>
    rows(`select c.relname, t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid
           where c.relnamespace = '${schema}'::regnamespace and not t.tgisinternal order by 1, 2`);
  expect(await triggers('inventory_test')).toEqual(await triggers('public'));
});

it('a full count, orders, catalog changes and a report delete leave the real data as it was', async () => {
  const before = await realData();
  await workInTestProfile();

  expect(await rows("select status::text from inventory_test.supplier_orders where status <> 'ready'")).toEqual([]);
  await expect(db.exec("update inventory_test.supplier_orders set notes = 'x'")).rejects.toThrow(/ready order/);
  await db.exec("select inventory_test.admin_delete_inventory_session((select id from inventory_test.inventory_sessions), 'test delete')");
  expect(await rows('select id from inventory_test.supplier_orders')).toEqual([]);

  expect(await realData()).toEqual(before);
});

it('running the file again resets the test profile and still leaves the real data alone', async () => {
  await workInTestProfile();
  const before = await realData();
  await db.exec(sqlFile('test_profile.sql'));

  expect(await rows('select id from inventory_test.inventory_sessions')).toEqual([]);
  expect(await rows("select id from inventory_test.products where name like '%(test)'")).toEqual([]);
  expect(await realData()).toEqual(before);
});

it('stays private: only the server role gets in', async () => {
  const [access] = await rows(`
    select has_schema_privilege('anon', 'inventory_test', 'usage') as anon,
           has_schema_privilege('authenticated', 'inventory_test', 'usage') as authenticated,
           has_schema_privilege('service_role', 'inventory_test', 'usage') as server`);
  expect(access).toEqual({ anon: false, authenticated: false, server: true });
});
