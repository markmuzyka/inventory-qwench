// When to remind, and what to say. Plain functions (no database, no Telegram),
// so they are easy to test. Weekdays are ISO numbers: 1 = Monday ... 7 = Sunday.
import { formatWhen } from '@/lib/dates';
import type { InventoryKind } from '@/lib/inventoryKind';
import { WEEKDAY_NAMES, cutoffMinutes, localNow } from '@/lib/orderRules';

export const REPEAT_OPTIONS = [0, 60, 90, 120] as const;

export type ReminderSchedule = {
  kind: InventoryKind;
  enabled: boolean;
  days: number[];
  remind_at: string; // HH:MM or HH:MM:SS, business time zone
  repeat_minutes: number; // 0 = only one message a day
  until_time: string;
  last_sent_at: string | null;
};

// The automatic check runs every 5 minutes, a few seconds early or late.
// Without this a two-hour repeat would sometimes slip to 2 h 5 min.
const SLACK_MS = 2 * 60_000;

// The calendar date in the business time zone, e.g. "2026-12-25".
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

function dayBefore(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Is it time for a message, if the inventory is not finished?
export function isReminderTime(schedule: ReminderSchedule, now: Date, timeZone: string): boolean {
  if (!schedule.enabled) return false;
  const { weekday, minutes } = localNow(timeZone, now);
  const from = cutoffMinutes(schedule.remind_at);
  const until = cutoffMinutes(schedule.until_time);
  if (from === null || until === null) return false;
  if (!schedule.days.includes(weekday) || minutes < from || minutes > until) return false;

  if (!schedule.last_sent_at) return true;
  const last = new Date(schedule.last_sent_at);
  if (localDate(last, timeZone) !== localDate(now, timeZone)) return true;
  if (schedule.repeat_minutes === 0) return false;
  return now.getTime() - last.getTime() >= schedule.repeat_minutes * 60_000 - SLACK_MS;
}

// Does the last finished inventory count for today? Yes if it was finished
// today, or the day before (an evening count for the next morning), unless the
// day before was a reminder day with an inventory of its own.
export function isDoneForToday(
  completedAt: string | null,
  schedule: Pick<ReminderSchedule, 'days'>,
  now: Date,
  timeZone: string,
): boolean {
  if (!completedAt) return false;
  const finished = localDate(new Date(completedAt), timeZone);
  const today = localDate(now, timeZone);
  if (finished >= today) return true;
  const { weekday } = localNow(timeZone, now);
  const yesterday = weekday === 1 ? 7 : weekday - 1;
  return finished === dayBefore(today) && !schedule.days.includes(yesterday);
}

export type OpenCount = { employee: string; startedAt: string; left: number; total: number };

// The texts, as the administrator can write them. A name in {braces} is replaced.
export const TEXT_MAX = 1000;
export type ReminderTexts = { notStarted: string; inProgress: string; finished: string };

export const DEFAULT_TEXTS: ReminderTexts = {
  notStarted: '⚠️ {day} inventory ({list}) is not finished yet.\nNobody has started it.',
  inProgress:
    '⚠️ {day} inventory ({list}) is not finished yet.\nStarted: {name}, {started}\nLeft to count: {left} of {total} items',
  finished: '✅ {day} inventory ({list}) is finished.\n{name}, {finished}\nTo order from: {orders}',
};

// Which names can be used in which text, and what each one means.
export const TEXT_FIELDS: Record<keyof ReminderTexts, Record<string, string>> = {
  notStarted: { day: 'day of the week', list: 'Main list or Omar' },
  inProgress: {
    day: 'day of the week',
    list: 'Main list or Omar',
    name: 'who started',
    started: 'when it was started',
    left: 'items left to count',
    total: 'all items',
  },
  finished: {
    day: 'day of the week',
    list: 'Main list or Omar',
    name: 'who finished',
    finished: 'when it was finished',
    orders: 'suppliers with an order',
  },
};

const FIELD = /\{([^{}\s]*)\}/g;

// The first name in braces that this text cannot use, e.g. "{nmae}".
export function unknownField(which: keyof ReminderTexts, text: string): string | null {
  for (const match of text.matchAll(FIELD)) {
    if (!Object.hasOwn(TEXT_FIELDS[which], match[1])) return match[0];
  }
  return null;
}

export function fillText(text: string, values: Record<string, string>): string {
  return text.replace(FIELD, (all: string, name: string) => (Object.hasOwn(values, name) ? values[name] : all));
}

function commonFields(kind: InventoryKind, at: Date, timeZone: string) {
  return {
    day: WEEKDAY_NAMES[localNow(timeZone, at).weekday],
    list: kind === 'omar' ? 'Omar' : 'Main list',
  };
}

export function reminderText(
  kind: InventoryKind,
  open: OpenCount | null,
  now: Date,
  timeZone: string,
  texts: ReminderTexts = DEFAULT_TEXTS,
): string {
  const common = commonFields(kind, now, timeZone);
  if (!open) return fillText(texts.notStarted, common);
  return fillText(texts.inProgress, {
    ...common,
    name: open.employee,
    started: formatWhen(open.startedAt, timeZone),
    left: String(open.left),
    total: String(open.total),
  });
}

// The message to the manager. suppliers = everyone an order was prepared for.
export function finishedText(
  kind: InventoryKind,
  done: { employee: string; completedAt: string; suppliers: string[] },
  timeZone: string,
  text: string = DEFAULT_TEXTS.finished,
): string {
  return fillText(text, {
    ...commonFields(kind, new Date(done.completedAt), timeZone),
    name: done.employee,
    finished: formatWhen(done.completedAt, timeZone),
    orders: done.suppliers.length > 0 ? done.suppliers.join(', ') : 'nothing',
  });
}
