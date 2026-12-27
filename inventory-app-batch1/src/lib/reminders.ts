import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { DEFAULT_TIMEZONE } from '@/lib/dates';
import { supabaseProject } from '@/lib/env';
import { startHref, type InventoryKind } from '@/lib/inventoryKind';
import {
  DEFAULT_TEXTS,
  finishedText,
  isDoneForToday,
  isReminderTime,
  reminderText,
  type OpenCount,
  type ReminderSchedule,
  type ReminderTexts,
} from '@/lib/reminderRules';
import { mainDb } from '@/lib/supabase';
import { sendToGroup, sendToPerson } from '@/lib/telegram';

// Reminders always use the REAL data (mainDb): the automatic check has no
// signed-in person, and the test profile must never write to the real group.

export type ReminderSettings = {
  chat_id: string | null;
  chat_title: string | null;
  site_url: string | null;
  last_check_at: string | null;
  last_error: string | null;
  // null = the standard text
  text_not_started: string | null;
  text_in_progress: string | null;
  text_finished: string | null;
  // The manager gets a message when a list is finished; null = nobody connected.
  manager_chat_id: string | null;
  manager_name: string | null;
  manager_since: string | null;
  manager_error: string | null;
};

type DbError = { code?: string; message?: string };

export class RemindersNotReady extends Error {}

function fail(what: string, error: DbError): never {
  if (error.code === '42P01' || error.code === 'PGRST205') {
    // Name the project: the file may have been run in another one than the app uses.
    throw new RemindersNotReady(
      `The app cannot see the reminder tables in Supabase project "${supabaseProject()}" (the first part of SUPABASE_URL in Vercel). ` +
        'Open exactly this project in Supabase and run db/migrations/008_telegram_reminders.sql there. ' +
        `Details: ${[error.code, error.message].filter(Boolean).join(': ')}`,
    );
  }
  throw new Error(`${what} failed: ${error.message || error.code || 'unknown'}`);
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  const { data, error } = await mainDb()
    .from('reminder_settings')
    // Every column, so that reminders keep working before migrations 009 and 010 add the rest.
    .select('*')
    .eq('id', 1)
    .single();
  if (error) fail('Reading the reminder settings', error);
  const { cron_secret: _secret, ...settings } = data;
  return {
    text_not_started: null,
    text_in_progress: null,
    text_finished: null,
    manager_chat_id: null,
    manager_name: null,
    manager_since: null,
    manager_error: null,
    ...settings,
  } as ReminderSettings;
}

export function reminderTexts(settings: ReminderSettings): ReminderTexts {
  return {
    notStarted: settings.text_not_started ?? DEFAULT_TEXTS.notStarted,
    inProgress: settings.text_in_progress ?? DEFAULT_TEXTS.inProgress,
    finished: settings.text_finished ?? DEFAULT_TEXTS.finished,
  };
}

export async function updateReminderSettings(values: Partial<ReminderSettings>): Promise<void> {
  const { error } = await mainDb().from('reminder_settings').update(values).eq('id', 1);
  if (error?.code === 'PGRST204') {
    const file = /text_(not_started|in_progress)/.test(error.message ?? '') ? '009_reminder_text.sql' : '010_manager_message.sql';
    throw new RemindersNotReady(`Run db/migrations/${file} in Supabase first, then try again.`);
  }
  if (error) fail('Saving the reminder settings', error);
}

export async function getReminderSchedules(): Promise<ReminderSchedule[]> {
  const { data, error } = await mainDb()
    .from('reminder_schedules')
    .select('kind, enabled, days, remind_at, repeat_minutes, until_time, last_sent_at')
    .order('kind', { ascending: false }); // weekly, then omar
  if (error) fail('Reading the reminder times', error);
  return (data ?? []) as ReminderSchedule[];
}

// Does the call come from our database's timer?
export async function isCronCall(authorization: string | null): Promise<boolean> {
  if (!authorization) return false;
  const { data, error } = await mainDb().from('reminder_settings').select('cron_secret').eq('id', 1).single();
  if (error) fail('Reading the reminder settings', error);
  const expected = Buffer.from(`Bearer ${data.cron_secret as string}`);
  const given = Buffer.from(authorization);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function lastCompletedAt(kind: InventoryKind): Promise<string | null> {
  const { data, error } = await mainDb()
    .from('inventory_sessions')
    .select('completed_at')
    .eq('status', 'completed')
    .eq('kind', kind)
    .order('completed_at', { ascending: false })
    .limit(1);
  if (error) fail('Reading the last inventory', error);
  return (data?.[0]?.completed_at as string | undefined) ?? null;
}

async function openCount(kind: InventoryKind): Promise<(OpenCount & { id: string }) | null> {
  const client = mainDb();
  const { data, error } = await client
    .from('inventory_sessions')
    .select('id, employee_name, started_at')
    .eq('status', 'in_progress')
    .eq('kind', kind)
    .limit(1);
  if (error) fail('Reading the open inventory', error);
  const session = data?.[0] as { id: string; employee_name: string; started_at: string } | undefined;
  if (!session) return null;

  const items = () =>
    client.from('inventory_session_items').select('id', { count: 'exact', head: true }).eq('session_id', session.id);
  const [total, left] = await Promise.all([items(), items().is('in_stock', null)]);
  if (total.error) fail('Counting the items', total.error);
  if (left.error) fail('Counting the items', left.error);
  return {
    id: session.id,
    employee: session.employee_name,
    startedAt: session.started_at,
    total: total.count ?? 0,
    left: left.count ?? 0,
  };
}

// Marks the message as sent BEFORE sending it, and only if nobody else did in
// the meantime, so two checks at the same moment cannot send it twice.
async function setLastSent(kind: InventoryKind, from: string | null, to: string | null): Promise<boolean> {
  const query = mainDb().from('reminder_schedules').update({ last_sent_at: to }).eq('kind', kind);
  const { data, error } = await (from === null ? query.is('last_sent_at', null) : query.eq('last_sent_at', from)).select('kind');
  if (error) fail('Saving the reminder', error);
  return (data ?? []).length > 0;
}

async function mainTimeZone(): Promise<string> {
  const { data } = await mainDb().from('app_settings').select('value').eq('key', 'business_timezone').maybeSingle();
  return (data?.value as string | undefined) ?? DEFAULT_TIMEZONE;
}

const ANNOUNCE_MS = 24 * 60 * 60_000; // older news is not worth a message

// Tells the manager about every finished list that was not announced yet.
// Called right after Finish and by the automatic check. It never throws: a
// problem with Telegram must not get in the way of finishing an inventory.
export async function announceFinished(now: Date = new Date()): Promise<void> {
  try {
    const settings = await getReminderSettings();
    const { manager_chat_id: chatId, manager_since: since, site_url: site } = settings;
    if (!chatId || !since) return;
    const client = mainDb();
    const from = new Date(Math.max(new Date(since).getTime(), now.getTime() - ANNOUNCE_MS)).toISOString();
    const { data, error } = await client
      .from('inventory_sessions')
      .select('id, kind, employee_name, completed_at')
      .eq('status', 'completed')
      .gte('completed_at', from)
      .order('completed_at', { ascending: true });
    if (error) fail('Reading the finished inventories', error);

    const timeZone = data?.length ? await mainTimeZone() : DEFAULT_TIMEZONE;
    for (const session of (data ?? []) as { id: string; kind: InventoryKind; employee_name: string; completed_at: string }[]) {
      // The row is written BEFORE sending, so two calls at once cannot send twice.
      const claim = await client.from('finish_messages').insert({ session_id: session.id });
      if (claim.error?.code === '23505') continue; // already announced
      if (claim.error) fail('Saving the message to the manager', claim.error);
      try {
        const orders = await client.from('supplier_orders').select('supplier_name').eq('session_id', session.id).order('supplier_name');
        if (orders.error) fail('Reading the orders', orders.error);
        const text = finishedText(
          session.kind,
          {
            employee: session.employee_name,
            completedAt: session.completed_at,
            suppliers: Array.from(new Set((orders.data ?? []).map((o) => o.supplier_name as string))),
          },
          timeZone,
          reminderTexts(settings).finished,
        );
        await sendToPerson(chatId, text, site?.startsWith('https://') ? { text: 'Open Order Summary', url: `${site}/orders` } : undefined);
        if (settings.manager_error) await updateReminderSettings({ manager_error: null });
      } catch (problem) {
        // Not sent: the next automatic check tries again.
        await client.from('finish_messages').delete().eq('session_id', session.id);
        const reason = problem instanceof Error ? problem.message : 'Unknown error';
        console.error('Message to the manager failed:', reason);
        await updateReminderSettings({ manager_error: reason });
        return;
      }
    }
  } catch (error) {
    console.error('announceFinished failed:', error);
  }
}

// The automatic check. Returns the kinds a reminder was sent for.
export async function runReminders(now: Date = new Date()): Promise<InventoryKind[]> {
  // A message to the manager that failed when the list was finished is tried again.
  await announceFinished(now);
  const [settings, schedules, timeZone] = await Promise.all([getReminderSettings(), getReminderSchedules(), mainTimeZone()]);
  const checked: Partial<ReminderSettings> = { last_check_at: now.toISOString() };
  const sent: InventoryKind[] = [];

  let chatId = settings.chat_id;
  if (chatId && settings.site_url) {
    for (const schedule of schedules) {
      const { kind } = schedule;
      if (!isReminderTime(schedule, now, timeZone)) continue;
      if (isDoneForToday(await lastCompletedAt(kind), schedule, now, timeZone)) continue;

      const open = await openCount(kind);
      const stamp = now.toISOString();
      if (!(await setLastSent(kind, schedule.last_sent_at, stamp))) continue;
      try {
        chatId = await sendToGroup(chatId, reminderText(kind, open, now, timeZone, reminderTexts(settings)), {
          text: open ? 'Open inventory' : 'Start inventory',
          url: settings.site_url + (open ? `/inventory/${open.id}` : startHref(kind)),
        });
        checked.chat_id = chatId;
        checked.last_error = null;
        sent.push(kind);
      } catch (error) {
        checked.last_error = error instanceof Error ? error.message : 'Unknown error';
        console.error('Telegram reminder failed:', checked.last_error);
        // Not sent: the next check, in 5 minutes, tries again.
        await setLastSent(kind, stamp, schedule.last_sent_at);
      }
    }
  }
  // Leave the group alone unless its id really changed (an administrator may
  // have connected another one in the meantime).
  if (checked.chat_id === settings.chat_id) delete checked.chat_id;
  await updateReminderSettings(checked);
  return sent;
}
