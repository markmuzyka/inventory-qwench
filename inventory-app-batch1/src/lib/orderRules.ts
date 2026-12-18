// Order rules in plain functions (no database), so they are easy to test.
// Weekdays are ISO numbers: 1 = Monday ... 7 = Sunday.

export const WEEKDAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WEEKDAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function weekdayName(day: number | null | undefined): string {
  return day && day >= 1 && day <= 7 ? WEEKDAY_NAMES[day] : '';
}

// What time is it right now in the business time zone?
export type LocalNow = { weekday: number; minutes: number }; // minutes since midnight

const WEEKDAY_FROM_EN: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function localNow(timeZone: string, at: Date = new Date()): LocalNow {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(at);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const weekday = WEEKDAY_FROM_EN[get('weekday')] ?? 1;
    const minutes = (Number(get('hour')) % 24) * 60 + Number(get('minute'));
    return { weekday, minutes };
  } catch {
    return { weekday: at.getUTCDay() === 0 ? 7 : at.getUTCDay(), minutes: at.getUTCHours() * 60 + at.getUTCMinutes() };
  }
}

// "12:00:00" -> 720. Returns null when there is no cut-off.
export function cutoffMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatClock(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

// The delivery day that can still be reached from now.
// Today counts only if the cut-off time has not passed yet.
export function nextDeliveryDay(
  days: number[],
  now: LocalNow,
  cutoff: number | null,
): { day: number; today: boolean } | null {
  const valid = days.filter((d) => d >= 1 && d <= 7);
  if (valid.length === 0) return null;
  for (let offset = 0; offset <= 7; offset++) {
    const day = ((now.weekday - 1 + offset) % 7) + 1;
    if (!valid.includes(day)) continue;
    if (offset === 0 && cutoff !== null && now.minutes >= cutoff) continue;
    return { day, today: offset === 0 };
  }
  return null;
}

// Reminder about the cut-off for an order with a chosen delivery day.
export type CutoffNote =
  | { kind: 'today-open'; minutesLeft: number; clock: string }
  | { kind: 'today-passed'; clock: string }
  | { kind: 'later'; clock: string };

export function cutoffNote(deliveryDay: number | null, now: LocalNow, cutoff: number | null): CutoffNote | null {
  if (cutoff === null) return null;
  const clock = formatClock(cutoff);
  if (deliveryDay === now.weekday) {
    return now.minutes < cutoff
      ? { kind: 'today-open', minutesLeft: cutoff - now.minutes, clock }
      : { kind: 'today-passed', clock };
  }
  return { kind: 'later', clock };
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

// Total number of items in an order: the sum of the "To order" quantities
// (3 cases of one product count as 3 items, not 1).
export function totalOrderQty(quantities: (number | string | null | undefined)[]): number {
  const total = quantities.reduce<number>((sum, q) => {
    const n = Number(q ?? 0);
    return Number.isFinite(n) && n > 0 ? sum + n : sum;
  }, 0);
  return Math.round(total * 100) / 100; // quantities have 2 decimals
}

// Sysco-style minimum number of items. Only a reminder: it never blocks an order.
// itemCount is the total quantity (see totalOrderQty), not the number of lines.
export function minItemsCheck(itemCount: number, minItems: number | null): { ok: boolean; missing: number } {
  if (!minItems || minItems <= 0) return { ok: true, missing: 0 };
  return itemCount >= minItems
    ? { ok: true, missing: 0 }
    : { ok: false, missing: Math.round((minItems - itemCount) * 100) / 100 };
}

// How many days until the "due before" weekday (Sysco: before Tuesday).
// 0 = it is that weekday today. Returns the number of days to wait.
export function daysUntilWeekday(now: LocalNow, target: number): number {
  return (((target - now.weekday) % 7) + 7) % 7;
}
