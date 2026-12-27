'use server';

import { headers } from 'next/headers';
import { z } from 'zod';
import type { AdminResult } from '@/app/admin/types';
import { writeAudit } from '@/lib/audit';
import { getAccess } from '@/lib/auth/session';
import { DEFAULT_TEXTS, REPEAT_OPTIONS, TEXT_MAX, unknownField, type ReminderTexts } from '@/lib/reminderRules';
import { RemindersNotReady, getReminderSchedules, getReminderSettings, reminderTexts, updateReminderSettings } from '@/lib/reminders';
import { mainDb } from '@/lib/supabase';
import { TelegramError, getChat, getUpdates, sendToGroup, sendToPerson } from '@/lib/telegram';
import { groupsFromUpdates, peopleFromUpdates, personName, type TelegramGroup } from '@/lib/telegramGroups';

type Failure = { ok: false; error: string };

// These actions change the REAL settings and group, so the test profile is refused.
async function refuse(): Promise<Failure | null> {
  const access = await getAccess();
  if (access.test) return { ok: false, error: 'Reminders are not available in the test profile.' };
  if (!access.admin) return { ok: false, error: 'Only an administrator can do this. Please sign in again.' };
  return null;
}

function failure(what: string, error: unknown): Failure {
  if (error instanceof TelegramError || error instanceof RemindersNotReady) return { ok: false, error: error.message };
  console.error(`${what} failed:`, error);
  return { ok: false, error: 'Could not save. Please try again.' };
}

// The address of the live site, for the timer and for the button in the message.
function siteUrl(): string {
  const host = headers().get('x-forwarded-host') ?? headers().get('host') ?? '';
  const live = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  // The address of one single deployment or preview is not the live site.
  const temporary =
    process.env.VERCEL_ENV !== 'production' || host === process.env.VERCEL_URL || host === process.env.VERCEL_BRANCH_URL;
  if (live && temporary) return `https://${live}`;
  return `${host.startsWith('localhost') ? 'http' : 'https'}://${host}`;
}

export async function findGroups(): Promise<{ ok: true; groups: TelegramGroup[] } | Failure> {
  const refused = await refuse();
  if (refused) return refused;
  try {
    return { ok: true, groups: groupsFromUpdates(await getUpdates()) };
  } catch (error) {
    return failure('findGroups', error);
  }
}

export async function connectGroup(chatId: string): Promise<AdminResult> {
  const refused = await refuse();
  if (refused) return refused;
  if (!/^-\d{1,20}$/.test(chatId)) return { ok: false, error: 'Invalid data.' };
  try {
    const before = await getReminderSettings();
    const chat = await getChat(chatId);
    if (chat.type !== 'group' && chat.type !== 'supergroup') return { ok: false, error: 'This is not a group.' };
    const title = chat.title ?? 'Group without a name';
    await updateReminderSettings({ chat_id: String(chat.id), chat_title: title, site_url: siteUrl(), last_error: null });
    await writeAudit({
      action: 'reminder.group',
      entity: 'reminder_settings',
      details: { from: before.chat_title, to: title },
    });
    return { ok: true };
  } catch (error) {
    return failure('connectGroup', error);
  }
}

export async function sendTestMessage(): Promise<AdminResult> {
  const refused = await refuse();
  if (refused) return refused;
  try {
    const { chat_id: chatId } = await getReminderSettings();
    if (!chatId) return { ok: false, error: 'Connect a group first.' };
    const url = siteUrl();
    const sentTo = await sendToGroup(
      chatId,
      '✅ Test message. Reminders about unfinished inventories will come to this group.',
      // Telegram refuses buttons that lead to a developer's own computer.
      url.startsWith('https://') ? { text: 'Open the app', url } : undefined,
    );
    await updateReminderSettings({ site_url: url, last_error: null, ...(sentTo !== chatId ? { chat_id: sentTo } : {}) });
    return { ok: true };
  } catch (error) {
    return failure('sendTestMessage', error);
  }
}

// ---------------------------------------------- the manager (finished lists)

export async function findPeople(): Promise<{ ok: true; groups: TelegramGroup[] } | Failure> {
  const refused = await refuse();
  if (refused) return refused;
  try {
    return { ok: true, groups: peopleFromUpdates(await getUpdates()) };
  } catch (error) {
    return failure('findPeople', error);
  }
}

export async function connectManager(chatId: string): Promise<AdminResult> {
  const refused = await refuse();
  if (refused) return refused;
  if (!/^\d{1,20}$/.test(chatId)) return { ok: false, error: 'Invalid data.' };
  try {
    const before = await getReminderSettings();
    const chat = await getChat(chatId);
    if (chat.type !== 'private') return { ok: false, error: 'This is not a person.' };
    const name = personName(chat);
    await updateReminderSettings({
      manager_chat_id: String(chat.id),
      manager_name: name,
      // Lists finished before this moment are not announced.
      manager_since: new Date().toISOString(),
      manager_error: null,
      site_url: siteUrl(),
    });
    await writeAudit({
      action: 'reminder.manager',
      entity: 'reminder_settings',
      details: { from: before.manager_name, to: name },
    });
    return { ok: true };
  } catch (error) {
    return failure('connectManager', error);
  }
}

export async function disconnectManager(): Promise<AdminResult> {
  const refused = await refuse();
  if (refused) return refused;
  try {
    const before = await getReminderSettings();
    await updateReminderSettings({ manager_chat_id: null, manager_name: null, manager_since: null, manager_error: null });
    await writeAudit({
      action: 'reminder.manager',
      entity: 'reminder_settings',
      details: { from: before.manager_name, to: null },
    });
    return { ok: true };
  } catch (error) {
    return failure('disconnectManager', error);
  }
}

export async function sendManagerTest(): Promise<AdminResult> {
  const refused = await refuse();
  if (refused) return refused;
  try {
    const { manager_chat_id: chatId } = await getReminderSettings();
    if (!chatId) return { ok: false, error: 'Connect the manager first.' };
    await sendToPerson(chatId, '✅ Test message. You will get a message here when an inventory list is finished.');
    await updateReminderSettings({ manager_error: null });
    return { ok: true };
  } catch (error) {
    return failure('sendManagerTest', error);
  }
}

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Please choose a time.');
const scheduleSchema = z
  .object({
    kind: z.enum(['weekly', 'omar']),
    enabled: z.boolean(),
    days: z.array(z.number().int().min(1).max(7)).max(7),
    remindAt: time,
    repeatMinutes: z.number().refine((n) => (REPEAT_OPTIONS as readonly number[]).includes(n), 'Invalid data.'),
    until: time,
  })
  .refine((s) => !s.enabled || s.days.length > 0, 'Choose at least one day.')
  .refine((s) => s.until >= s.remindAt, '"No messages after" must be later than the first reminder.');

export type ScheduleInput = z.infer<typeof scheduleSchema>;

export async function saveSchedule(input: ScheduleInput): Promise<AdminResult> {
  const refused = await refuse();
  if (refused) return refused;
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid data.' };
  const { kind, enabled, remindAt, repeatMinutes, until } = parsed.data;
  const days = Array.from(new Set(parsed.data.days)).sort((a, b) => a - b);
  try {
    const before = (await getReminderSchedules()).find((s) => s.kind === kind);
    if (!before) return { ok: false, error: 'Run db/migrations/008_telegram_reminders.sql in Supabase first.' };
    const after = { enabled, days, remind_at: remindAt, repeat_minutes: repeatMinutes, until_time: until };
    // A new day or time starts fresh: a message sent earlier today does not count.
    const fresh =
      (enabled && !before.enabled) ||
      before.remind_at.slice(0, 5) !== remindAt ||
      before.days.join() !== days.join();
    const { error } = await mainDb()
      .from('reminder_schedules')
      .update({ ...after, ...(fresh ? { last_sent_at: null } : {}) })
      .eq('kind', kind);
    if (error) throw new Error(error.message);
    await updateReminderSettings({ site_url: siteUrl() });
    const { kind: _kind, last_sent_at: _sent, ...old } = before;
    await writeAudit({
      action: 'reminder.schedule',
      entity: 'reminder_settings',
      entityId: kind,
      details: { before: old, after },
    });
    return { ok: true };
  } catch (error) {
    return failure('saveSchedule', error);
  }
}

const textSchema = z
  .string()
  .transform((text) => text.replace(/\r\n/g, '\n').trim())
  .pipe(z.string().min(1, 'The text cannot be empty.').max(TEXT_MAX, `The text is too long (${TEXT_MAX} characters at most).`));
const textsSchema = z.object({ notStarted: textSchema, inProgress: textSchema, finished: textSchema });

export async function saveTexts(input: ReminderTexts): Promise<AdminResult> {
  const refused = await refuse();
  if (refused) return refused;
  const parsed = textsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid data.' };
  const texts = parsed.data;
  for (const which of ['notStarted', 'inProgress', 'finished'] as const) {
    const wrong = unknownField(which, texts[which]);
    if (wrong) return { ok: false, error: `${wrong} cannot be used in this text. Choose from the list under the field.` };
  }
  try {
    const before = reminderTexts(await getReminderSettings());
    // The standard text is saved as "empty", so it follows later changes of the app.
    await updateReminderSettings({
      text_not_started: texts.notStarted === DEFAULT_TEXTS.notStarted ? null : texts.notStarted,
      text_in_progress: texts.inProgress === DEFAULT_TEXTS.inProgress ? null : texts.inProgress,
      // Only when changed, so the other two can be saved before migration 010.
      ...(texts.finished !== before.finished
        ? { text_finished: texts.finished === DEFAULT_TEXTS.finished ? null : texts.finished }
        : {}),
    });
    await writeAudit({ action: 'reminder.text', entity: 'reminder_settings', details: { before, after: texts } });
    return { ok: true };
  } catch (error) {
    return failure('saveTexts', error);
  }
}
