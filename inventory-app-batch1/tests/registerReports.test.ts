// Runs the real database files and saves a Money Calculator report the way
// src/app/more/money/actions.ts does.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { afterAll, beforeAll, expect, it } from 'vitest';

const dbDir = fileURLToPath(new URL('../db/', import.meta.url));
const sqlFile = (path: string) => readFileSync(dbDir + path, 'utf8');

let db: PGlite;

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(sqlFile('schema.sql'));
  for (const file of readdirSync(`${dbDir}migrations`).sort()) await db.exec(sqlFile(`migrations/${file}`));
});

afterAll(async () => {
  await db?.close();
});

it('the server can save, read and delete a report', async () => {
  await db.exec('set role service_role');
  await db.query(
    `insert into register_reports
       (employee_name, counts, enabled, notes_cents, coins_cents, rolls_cents, total_cents, note)
     values ('Maria', $1, $2, 4000, 75, 0, 4075, null)`,
    [{ n20: 2, c25: 3 }, { notes: true, coins: true, rolls: false }],
  );
  // The same columns as listRegisterReports() in src/lib/registerData.ts.
  const read = () =>
    db.query<Record<string, unknown>>(
      `select id, report_date = business_today() as today, employee_name, counts, enabled, notes_cents,
              coins_cents, rolls_cents, total_cents, note, created_at
         from register_reports order by report_date desc, created_at desc`,
    );
  expect((await read()).rows).toMatchObject([
    { today: true, employee_name: 'Maria', counts: { n20: 2, c25: 3 }, enabled: { rolls: false }, total_cents: 4075, note: null },
  ]);
  await db.exec('reset role');

  // Running the file again keeps the reports.
  await db.exec(sqlFile('migrations/007_register_reports.sql'));
  expect((await read()).rows).toHaveLength(1);

  await db.exec('set role service_role; delete from register_reports; reset role');
  expect((await read()).rows).toEqual([]);
});

it('the public keys cannot read the reports', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await expect(db.query('select * from register_reports')).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
  }
});
