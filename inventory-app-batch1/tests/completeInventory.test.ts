// Runs the real database files (db/schema.sql, migrations and seed.sql) in an
// in-memory Postgres (PGlite) and checks what happens when a count is finished:
// complete_inventory_session() locks the count and drafts the supplier orders.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cutoffMinutes, minItemsCheck, nextDeliveryDay, totalOrderQty } from '@/lib/orderRules';

const sqlFile = (path: string) => readFileSync(fileURLToPath(new URL(`../db/${path}`, import.meta.url)), 'utf8');

// Same order as README section 1.2.
const SETUP_FILES = [
  'schema.sql',
  'migrations/001_additions.sql',
  'migrations/002_grants.sql',
  'seed.sql',
  'migrations/003_admin_delete_inventory.sql',
  'migrations/004_par_levels.sql',
  'migrations/005_omar_count.sql',
  'migrations/006_item_notes.sql',
];

type OrderRow = { id: string; supplier_name: string; status: string; delivery_day: number | null; lines: number; qtys: string[] };

let db: PGlite;
let sessionId: string;
let snapshot: Blob | File;

// Builds the database once, then every test starts from a copy of it.
beforeAll(async () => {
  const pg = await PGlite.create({ extensions: { pgcrypto } });
  // Roles that Supabase provides and the SQL files refer to.
  await pg.exec('create role anon; create role authenticated; create role service_role;');
  for (const file of SETUP_FILES) await pg.exec(sqlFile(file));
  await pg.exec("insert into employees (name) values ('Maria');");
  snapshot = await pg.dumpDataDir('none');
  await pg.close();
});

afterEach(async () => {
  await db?.close();
});

async function startCount(kind?: 'weekly' | 'omar'): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    kind
      ? "select start_inventory_session((select id from employees where name = 'Maria'), $1) as id"
      : "select start_inventory_session((select id from employees where name = 'Maria')) as id",
    kind ? [kind] : [],
  );
  return rows[0].id;
}

// The Omar tests work on an Omar count instead of the weekly one.
async function useOmarCount() {
  sessionId = await startCount('omar');
}

async function listSuppliers(id: string): Promise<string[]> {
  const { rows } = await db.query<{ name: string }>(
    'select distinct list_supplier_name as name from inventory_session_items where session_id = $1 order by 1',
    [id],
  );
  return rows.map((r) => r.name);
}

// Sets the Order quantity of the first `count` items of one supplier, the way
// the count screen saves it.
async function orderFrom(supplier: string, count: number, qty: number | null = 2) {
  await db.query(
    `update inventory_session_items set in_stock = 1, order_qty = $3
      where id in (select id from inventory_session_items
                    where session_id = $1 and order_supplier_name = $2
                    order by position limit $4)`,
    [sessionId, supplier, qty, count],
  );
}

async function finish() {
  await db.query('select complete_inventory_session($1)', [sessionId]);
}

async function orders(): Promise<OrderRow[]> {
  const { rows } = await db.query<OrderRow>(
    `select o.id, o.supplier_name, o.status::text as status, o.delivery_day,
            (select count(*)::int from supplier_order_items i where i.order_id = o.id) as lines,
            (select coalesce(array_agg(i.order_qty::text), '{}') from supplier_order_items i where i.order_id = o.id) as qtys
       from supplier_orders o
      where o.session_id = $1
      order by o.supplier_name`,
    [sessionId],
  );
  return rows;
}

async function supplierRules(name: string) {
  const { rows } = await db.query<{ delivery_days: number[] | null; cutoff_time: string | null; min_items: number | null }>(
    'select delivery_days, cutoff_time::text as cutoff_time, min_items from suppliers where name = $1',
    [name],
  );
  return rows[0];
}

beforeEach(async () => {
  db = await PGlite.create({ extensions: { pgcrypto }, loadDataDir: snapshot });
  sessionId = await startCount();
});

it('has every column the count screen reads and saves', async () => {
  // The same columns as getItems() in src/lib/inventoryData.ts.
  await db.query("update inventory_session_items set note = 'party on Friday' where session_id = $1 and position = 1", [sessionId]);
  const { rows } = await db.query<{ note: string | null }>(
    `select id, position, list_supplier_name, category_name, product_name, unit, in_stock, order_qty,
            order_supplier_name, note
       from inventory_session_items where session_id = $1 order by position limit 2`,
    [sessionId],
  );
  expect(rows.map((r) => r.note)).toEqual(['party on Friday', null]);
});

it('can run 006_item_notes.sql again without losing notes', async () => {
  await db.query("update inventory_session_items set note = 'keep me' where session_id = $1 and position = 1", [sessionId]);
  await db.exec(sqlFile('migrations/006_item_notes.sql'));
  const { rows } = await db.query('select note from inventory_session_items where note is not null');
  expect(rows).toEqual([{ note: 'keep me' }]);
});

describe('finishing a count drafts the supplier orders', () => {
  it('creates one draft order per supplier that has something to order, and none for the others', async () => {
    await orderFrom('Restaurant Depot', 3);
    await orderFrom('Sysco', 25);
    await orderFrom('Costco', 1);
    await finish();

    const result = await orders();
    expect(result.map((o) => [o.supplier_name, o.status, o.lines])).toEqual([
      ['Costco', 'draft', 1],
      ['Restaurant Depot', 'draft', 3],
      ['Sysco', 'draft', 25],
    ]);
  });

  it('leaves out lines with an order quantity of 0 or empty', async () => {
    await orderFrom('Restaurant Depot', 2, 4);
    await db.query(
      `update inventory_session_items set in_stock = 5, order_qty = 0
        where session_id = $1 and order_supplier_name = 'Costco'`,
      [sessionId],
    );
    await finish();

    expect((await orders()).map((o) => o.supplier_name)).toEqual(['Restaurant Depot']);
  });

  it('creates no orders at all when nothing is ordered', async () => {
    await finish();
    expect(await orders()).toEqual([]);
  });

  it('copies product, unit, stock and quantity into the order lines', async () => {
    await useOmarCount();
    await db.query(
      `update inventory_session_items set in_stock = 1.5, order_qty = 3
        where session_id = $1 and product_name = 'Avocado' and order_supplier_name = 'Omar'`,
      [sessionId],
    );
    await finish();

    const { rows } = await db.query<{ product_name: string; category_name: string; current_stock: string; order_qty: string }>(
      `select i.product_name, i.category_name, i.current_stock::text, i.order_qty::text
         from supplier_order_items i join supplier_orders o on o.id = i.order_id
        where o.session_id = $1`,
      [sessionId],
    );
    expect(rows).toEqual([{ product_name: 'Avocado', category_name: 'Vegetables', current_stock: '1.50', order_qty: '3.00' }]);
  });

  it('puts an item on the order of the supplier it is ordered FROM, not the list section it sits in', async () => {
    // "Mocha Syrup" is on the Online page of the paper list but is bought at Restaurant Depot.
    await db.query(
      `update inventory_session_items set in_stock = 0, order_qty = 1
        where session_id = $1 and product_name = 'Mocha Syrup'`,
      [sessionId],
    );
    await finish();

    expect((await orders()).map((o) => [o.supplier_name, o.lines])).toEqual([['Restaurant Depot', 1]]);
  });

  it('locks the count: status completed, no more edits, and it cannot be finished twice', async () => {
    await orderFrom('Costco', 1);
    await finish();

    const { rows } = await db.query<{ status: string; completed_at: string | null }>(
      'select status::text, completed_at from inventory_sessions where id = $1',
      [sessionId],
    );
    expect(rows[0].status).toBe('completed');
    expect(rows[0].completed_at).not.toBeNull();

    await expect(
      db.query('update inventory_session_items set order_qty = 9 where session_id = $1', [sessionId]),
    ).rejects.toThrow(/completed inventory session cannot be changed/);
    await expect(finish()).rejects.toThrow(/already completed/);
    expect(await orders()).toHaveLength(1); // no duplicate orders
  });
});

describe("Sysco's 20-item minimum (a reminder, counted by quantity)", () => {
  it('still drafts a Sysco order under 20 items; the reminder shows how many are missing', async () => {
    await orderFrom('Sysco', 6, 2); // 6 products x 2 = 12 items
    await finish();

    const [sysco] = await orders();
    expect(sysco).toMatchObject({ supplier_name: 'Sysco', status: 'draft', lines: 6 });

    const rules = await supplierRules('Sysco');
    expect(rules.min_items).toBe(20);
    expect(totalOrderQty(sysco.qtys)).toBe(12);
    expect(minItemsCheck(totalOrderQty(sysco.qtys), rules.min_items)).toEqual({ ok: false, missing: 8 });
  });

  it('reaches the minimum with 20 items on only a few lines (quantities count, not lines)', async () => {
    await orderFrom('Sysco', 4, 5); // 4 products x 5 = 20 items
    await finish();

    const [sysco] = await orders();
    expect(sysco.lines).toBe(4);
    expect(minItemsCheck(totalOrderQty(sysco.qtys), (await supplierRules('Sysco')).min_items)).toEqual({
      ok: true,
      missing: 0,
    });
  });

  it('can be marked Ready below the minimum (nothing in the database blocks it)', async () => {
    await orderFrom('Sysco', 1, 1);
    await finish();
    const [sysco] = await orders();

    await db.query("update supplier_orders set status = 'ready', ready_at = now() where id = $1", [sysco.id]);
    expect((await orders())[0].status).toBe('ready');
  });

  it('does not apply a minimum to other suppliers', async () => {
    await orderFrom('Costco', 1);
    await finish();

    const [costco] = await orders();
    expect(minItemsCheck(totalOrderQty(costco.qtys), (await supplierRules('Costco')).min_items)).toEqual({
      ok: true,
      missing: 0,
    });
  });
});

describe("Omar's delivery days", () => {
  beforeEach(useOmarCount);

  it('drafts Omar without a delivery day; the team picks Tue, Thu or Sun on the order', async () => {
    await orderFrom('Omar', 4);
    await finish();

    const [omar] = await orders();
    expect(omar.delivery_day).toBeNull();

    const rules = await supplierRules('Omar');
    expect(rules.delivery_days).toEqual([2, 4, 7]);
    expect(rules.cutoff_time).toBe('12:00:00');
    // Finished on a Wednesday morning: the order page suggests Thursday.
    const cutoff = cutoffMinutes(rules.cutoff_time);
    expect(nextDeliveryDay(rules.delivery_days!, { weekday: 3, minutes: 9 * 60 }, cutoff)).toEqual({ day: 4, today: false });
  });

  it('allows one Omar order per delivery day: a second order for another day is fine, a duplicate day is refused', async () => {
    await orderFrom('Omar', 2);
    await finish();
    const [omar] = await orders();

    // setDeliveryDay: Tuesday
    await db.query('update supplier_orders set delivery_day = 2 where id = $1', [omar.id]);
    // addAnotherDay: Thursday works
    await db.query(
      `insert into supplier_orders (session_id, supplier_id, supplier_name, delivery_day)
       select session_id, supplier_id, supplier_name, 4 from supplier_orders where id = $1`,
      [omar.id],
    );
    // addAnotherDay: Tuesday again is a unique violation (the app shows "There is already an order for that day.")
    await expect(
      db.query(
        `insert into supplier_orders (session_id, supplier_id, supplier_name, delivery_day)
         select session_id, supplier_id, supplier_name, 2 from supplier_orders where id = $1`,
        [omar.id],
      ),
    ).rejects.toMatchObject({ code: '23505' });

    expect((await orders()).map((o) => o.delivery_day).sort()).toEqual([2, 4]);
  });

  it('refuses a delivery day outside Monday-Sunday', async () => {
    await orderFrom('Omar', 1);
    await finish();
    const [omar] = await orders();

    await expect(db.query('update supplier_orders set delivery_day = 8 where id = $1', [omar.id])).rejects.toThrow(
      /delivery_day/,
    );
  });

  it('locks the Omar order once it is marked Ready', async () => {
    await orderFrom('Omar', 1);
    await finish();
    const [omar] = await orders();

    await db.query("update supplier_orders set delivery_day = 7, status = 'ready', ready_at = now() where id = $1", [omar.id]);
    await expect(db.query('update supplier_orders set delivery_day = 2 where id = $1', [omar.id])).rejects.toThrow(
      /ready order cannot be changed/,
    );
  });
});

describe('Omar has its own count (3 times a week), apart from the weekly inventory', () => {
  it('the weekly inventory has every supplier except Omar', async () => {
    const suppliers = await listSuppliers(sessionId);
    expect(suppliers).not.toContain('Omar');
    expect(suppliers).toEqual(expect.arrayContaining(['Restaurant Depot', 'Sysco', 'Costco', 'Company', 'Online']));
  });

  it('the Omar count has only the Omar products and drafts only an Omar order', async () => {
    await useOmarCount();
    expect(await listSuppliers(sessionId)).toEqual(['Omar']);
    const { rows } = await db.query<{ n: number }>(
      'select count(*)::int as n from inventory_session_items where session_id = $1',
      [sessionId],
    );
    expect(rows[0].n).toBe(32);

    await orderFrom('Omar', 3);
    await finish();
    expect((await orders()).map((o) => [o.supplier_name, o.lines])).toEqual([['Omar', 3]]);
  });

  it('a weekly inventory and an Omar count can be open at the same time, but not two of the same kind', async () => {
    const weekly = sessionId;
    const omar = await startCount('omar');
    expect(omar).not.toBe(weekly);

    await expect(startCount('omar')).rejects.toThrow(/Omar count is already in progress/);
    await expect(startCount('weekly')).rejects.toThrow(/inventory is already in progress/);
  });

  it('three Omar counts in one week, one after another, each with its own order', async () => {
    for (let i = 0; i < 3; i += 1) {
      await useOmarCount();
      await orderFrom('Omar', 1);
      await finish();
      expect(await orders()).toHaveLength(1);
    }
    const { rows } = await db.query<{ kind: string; n: number }>(
      "select kind, count(*)::int as n from inventory_sessions where status = 'completed' group by kind",
    );
    expect(rows).toEqual([{ kind: 'omar', n: 3 }]);
  });

  it('refuses an unknown kind', async () => {
    await expect(
      db.query("select start_inventory_session((select id from employees where name = 'Maria'), 'daily')"),
    ).rejects.toThrow(/Unknown inventory kind/);
  });
});
