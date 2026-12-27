import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_TEXTS, finishedText, isDoneForToday, isReminderTime, reminderText, unknownField, type ReminderSchedule } from '@/lib/reminderRules';
import { groupsFromUpdates, peopleFromUpdates } from '@/lib/telegramGroups';

const LA = 'America/Los_Angeles';
// 2026-12-25 is a Friday. California is UTC-8 in winter.
const friday = (time: string) => new Date(`2026-12-25T${time}-08:00`);
const schedule = (part: Partial<ReminderSchedule> = {}): ReminderSchedule => ({
  kind: 'weekly',
  enabled: true,
  days: [5],
  remind_at: '18:00:00',
  repeat_minutes: 120,
  until_time: '22:00:00',
  last_sent_at: null,
  ...part,
});

describe('when a reminder is due', () => {
  const due = (time: string, part?: Partial<ReminderSchedule>) => isReminderTime(schedule(part), friday(time), LA);

  it('only on its day, between the first reminder and the end', () => {
    expect(due('17:59:00')).toBe(false);
    expect(due('18:00:00')).toBe(true);
    expect(due('22:00:30')).toBe(true);
    expect(due('22:01:00')).toBe(false);
    expect(due('18:00:00', { days: [4, 6] })).toBe(false);
    expect(due('18:00:00', { enabled: false })).toBe(false);
  });

  it('repeats after the chosen time, also when the check runs a few seconds early', () => {
    const last_sent_at = friday('18:00:05').toISOString();
    expect(due('18:05:00', { last_sent_at })).toBe(false);
    expect(due('19:55:00', { last_sent_at })).toBe(false);
    expect(due('20:00:01', { last_sent_at })).toBe(true);
    expect(due('19:00:01', { last_sent_at, repeat_minutes: 60 })).toBe(true);
  });

  it('without repeat: once a day, and again the next week', () => {
    expect(due('21:00:00', { repeat_minutes: 0, last_sent_at: friday('18:00:05').toISOString() })).toBe(false);
    expect(due('18:00:00', { repeat_minutes: 0, last_sent_at: '2026-12-19T02:00:05Z' })).toBe(true);
  });

  it('keeps the local time in summer', () => {
    // Friday 2026-07-03, UTC-7
    expect(isReminderTime(schedule(), new Date('2026-07-04T00:59:00Z'), LA)).toBe(false);
    expect(isReminderTime(schedule(), new Date('2026-07-04T01:00:00Z'), LA)).toBe(true);
  });
});

describe('which finished inventory counts', () => {
  const done = (completedAt: Date | null, days = [5]) =>
    isDoneForToday(completedAt?.toISOString() ?? null, { days }, friday('18:00:00'), LA);

  it('today or the day before, not older', () => {
    expect(done(null)).toBe(false);
    expect(done(friday('09:00:00'))).toBe(true);
    expect(done(new Date('2026-12-24T23:30:00-08:00'))).toBe(true);
    expect(done(new Date('2026-12-23T23:30:00-08:00'))).toBe(false);
  });

  it('not the day before when that day had its own inventory', () => {
    expect(done(new Date('2026-12-24T12:00:00-08:00'), [4, 5])).toBe(false);
  });
});

it('the message says who started and what is left', () => {
  const open = { employee: 'Alex', startedAt: friday('14:10:00').toISOString(), left: 23, total: 150 };
  const text = reminderText('weekly', open, friday('18:00:00'), LA);
  expect(text).toContain('Friday inventory (Main list) is not finished yet.');
  expect(text).toMatch(/Started: Alex, Fri, Dec 25.*2:10.PM/);
  expect(text).toContain('Left to count: 23 of 150 items');
  expect(reminderText('omar', null, friday('18:00:00'), LA)).toBe(
    '⚠️ Friday inventory (Omar) is not finished yet.\nNobody has started it.',
  );
});

it('uses the texts of the administrator', () => {
  const open = { employee: 'Al$& {left}', startedAt: friday('14:10:00').toISOString(), left: 23, total: 150 };
  const texts = { ...DEFAULT_TEXTS, notStarted: '{list}: пора начинать!', inProgress: '{name}, осталось {left} из {total}. {left}!' };
  expect(reminderText('omar', null, friday('18:00:00'), LA, texts)).toBe('Omar: пора начинать!');
  // A name with special characters is copied as it is.
  expect(reminderText('weekly', open, friday('18:00:00'), LA, texts)).toBe('Al$& {left}, осталось 23 из 150. 23!');
});

it('finds mistakes in the names in braces', () => {
  expect(unknownField('inProgress', 'Hi {nmae}')).toBe('{nmae}');
  expect(unknownField('notStarted', 'Started by {name}')).toBe('{name}');
  expect(unknownField('notStarted', DEFAULT_TEXTS.notStarted)).toBeNull();
  expect(unknownField('inProgress', DEFAULT_TEXTS.inProgress)).toBeNull();
});

it('tells the manager who finished and what to order', () => {
  const done = { employee: 'Alex', completedAt: friday('18:40:00').toISOString(), suppliers: ['Costco', 'Sysco'] };
  const text = finishedText('weekly', done, LA);
  expect(text).toMatch(/^✅ Friday inventory \(Main list\) is finished\.\nAlex, Fri, Dec 25.*6:40.PM\nTo order from: Costco, Sysco$/);
  expect(finishedText('omar', { ...done, suppliers: [] }, LA, '{list}: {orders}')).toBe('Omar: nothing');
  expect(unknownField('finished', DEFAULT_TEXTS.finished)).toBeNull();
});

it('finds the people who started the bot and did not block it', () => {
  const chat = (id: number, first_name: string, username?: string) => ({ id, type: 'private', first_name, username });
  expect(
    peopleFromUpdates([
      { message: { chat: chat(1, 'Maria', 'maria_m') } },
      { message: { chat: chat(2, 'Bob') } },
      { my_chat_member: { chat: chat(2, 'Bob'), new_chat_member: { status: 'kicked' } } },
      { message: { chat: { id: -5, type: 'group', title: 'Team' } } },
    ]),
  ).toEqual([{ id: '1', title: 'Maria (@maria_m)' }]);
});

it('finds the groups the bot is in now', () => {
  const chat = (id: number, type = 'group') => ({ id, type, title: `Group ${id}` });
  const member = (id: number, status: string) => ({ my_chat_member: { chat: chat(id), new_chat_member: { status } } });
  expect(
    groupsFromUpdates([
      { message: { chat: chat(7, 'private') } },
      member(-1, 'member'),
      member(-1, 'left'),
      member(-2, 'member'),
      { message: { chat: chat(-3), migrate_to_chat_id: -1003 } },
      {},
    ]),
  ).toEqual([
    { id: '-2', title: 'Group -2' },
    { id: '-1003', title: 'Group -3' },
  ]);
});

describe('the database file', () => {
  const dbDir = fileURLToPath(new URL('../db/', import.meta.url));
  const sqlFile = (path: string) => readFileSync(dbDir + path, 'utf8');
  let db: PGlite;

  beforeAll(async () => {
    db = await PGlite.create({ extensions: { pgcrypto } });
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    // Stand-ins for Supabase's pg_cron and pg_net: they only write down the calls.
    await db.exec(`
      create schema cron; create schema net;
      create table cron.job (jobname text primary key, schedule text, command text);
      create function cron.schedule(text, text, text) returns bigint language sql as
        $$ insert into cron.job values ($1, $2, $3)
           on conflict (jobname) do update set command = excluded.command returning 1::bigint $$;
      create table net.calls (url text, headers jsonb);
      create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint
        language sql as $$ insert into net.calls values (url, headers) returning 1::bigint $$;`);
    await db.exec(sqlFile('schema.sql'));
    for (const file of readdirSync(`${dbDir}migrations`).sort()) await db.exec(sqlFile(`migrations/${file}`));
  });

  afterAll(async () => {
    await db?.close();
  });

  it('starts switched off, and running it again keeps the settings', async () => {
    const read = async () => (await db.query('select * from reminder_schedules order by kind')).rows;
    expect(await read()).toMatchObject([
      { kind: 'omar', enabled: false, days: [2, 4, 7] },
      { kind: 'weekly', enabled: false, days: [5] },
    ]);
    await db.exec("update reminder_schedules set enabled = true, days = '{1}' where kind = 'weekly'");
    const before = [await read(), (await db.query('select * from reminder_settings')).rows];
    await db.exec(sqlFile('migrations/008_telegram_reminders.sql'));
    expect([await read(), (await db.query('select * from reminder_settings')).rows]).toEqual(before);
  });

  it('calls the app every 5 minutes with the secret, once the app has saved its address', async () => {
    const jobs = (await db.query<{ schedule: string; command: string }>('select * from cron.job')).rows;
    expect(jobs).toHaveLength(1);
    expect(jobs[0].schedule).toBe('*/5 * * * *');

    await db.exec(jobs[0].command);
    expect((await db.query('select * from net.calls')).rows).toEqual([]);

    await db.exec("update reminder_settings set site_url = 'https://example.vercel.app'");
    await db.exec(jobs[0].command);
    const [{ cron_secret }] = (await db.query<{ cron_secret: string }>('select cron_secret from reminder_settings')).rows;
    expect(cron_secret.length).toBe(72);
    expect((await db.query('select * from net.calls')).rows).toMatchObject([
      { url: 'https://example.vercel.app/api/cron/inventory-reminder', headers: { Authorization: `Bearer ${cron_secret}` } },
    ]);
  });

  it('a finished list is announced once, and its report can still be deleted', async () => {
    await db.exec(`
      insert into employees (name) values ('Alex');
      select start_inventory_session((select id from employees), 'weekly');
      select complete_inventory_session((select id from inventory_sessions));
      insert into finish_messages (session_id) select id from inventory_sessions;`);
    await expect(db.exec('insert into finish_messages (session_id) select id from inventory_sessions')).rejects.toThrow(/duplicate key/);
    await db.exec("select admin_delete_inventory_session((select id from inventory_sessions), 'a test')");
    expect((await db.query('select * from finish_messages')).rows).toEqual([]);
  });

  it('is private', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await expect(db.query('select * from reminder_settings')).rejects.toThrow(/permission denied/);
      await db.exec('reset role');
    }
  });
});
