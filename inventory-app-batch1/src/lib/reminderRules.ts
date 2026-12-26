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

export function reminderText(kind: InventoryKind, open: OpenCount | null, now: Date, timeZone: string): string {
  const day = WEEKDAY_NAMES[localNow(timeZone, now).weekday];
  const lines = [`⚠️ ${day} inventory (${kind === 'omar' ? 'Omar' : 'Main list'}) is not finished yet.`];
  if (!open) {
    lines.push('Nobody has started it.');
  } else {
    lines.push(`Started: ${open.employee}, ${formatWhen(open.startedAt, timeZone)}`);
    lines.push(
      open.left > 0
        ? `Left to count: ${open.left} of ${open.total} items`
        : 'Everything is counted. Only "Finish inventory" is left.',
    );
  }
  return lines.join('\n');
}
