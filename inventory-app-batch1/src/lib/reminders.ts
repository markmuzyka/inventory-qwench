import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { DEFAULT_TIMEZONE } from '@/lib/dates';
import { supabaseProject } from '@/lib/env';
import { startHref, type InventoryKind } from '@/lib/inventoryKind';
import {
  DEFAULT_TEXTS,
  isDoneForToday,
  isReminderTime,
  reminderText,
  type OpenCount,
  type ReminderSchedule,
  type ReminderTexts,
} from '@/lib/reminderRules';
import { mainDb } from '@/lib/supabase';
import { sendToGroup } from '@/lib/telegram';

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
    // Every column, so that reminders keep working before migration 009 adds the texts.
    .select('*')
    .eq('id', 1)
    .single();
  if (error) fail('Reading the reminder settings', error);
  const { cron_secret: _secret, ...settings } = data;
  return { text_not_started: null, text_in_progress: null, ...settings } as ReminderSettings;
}

export function reminderTexts(settings: ReminderSettings): ReminderTexts {
  return {
    notStarted: settings.text_not_started ?? DEFAULT_TEXTS.notStarted,
    inProgress: settings.text_in_progress ?? DEFAULT_TEXTS.inProgress,
  };
}

export async function updateReminderSettings(values: Partial<ReminderSettings>): Promise<void> {
  const { error } = await mainDb().from('reminder_settings').update(values).eq('id', 1);
  if (error?.code === 'PGRST204') {
    throw new RemindersNotReady('Run db/migrations/009_reminder_text.sql in Supabase first, then save again.');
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

// The automatic check. Returns the kinds a reminder was sent for.
export async function runReminders(now: Date = new Date()): Promise<InventoryKind[]> {
  const [settings, schedules, zone] = await Promise.all([
    getReminderSettings(),
    getReminderSchedules(),
    mainDb().from('app_settings').select('value').eq('key', 'business_timezone').maybeSingle(),
  ]);
  const timeZone = (zone.data?.value as string | undefined) ?? DEFAULT_TIMEZONE;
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
