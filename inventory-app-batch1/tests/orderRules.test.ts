import { describe, expect, it } from 'vitest';
import {
  cutoffMinutes,
  cutoffNote,
  daysUntilWeekday,
  formatClock,
  formatDuration,
  localNow,
  minItemsCheck,
  totalOrderQty,
  nextDeliveryDay,
  weekdayName,
  type LocalNow,
} from '@/lib/orderRules';

// The supplier rules as they are seeded in db/schema.sql.
const OMAR_DAYS = [2, 4, 7]; // Tuesday, Thursday, Sunday
const OMAR_CUTOFF = cutoffMinutes('12:00:00'); // 12:00 PM
const SYSCO_MIN_ITEMS = 20;
const SYSCO_DUE_BEFORE = 2; // before Tuesday

const MON = 1, TUE = 2, WED = 3, THU = 4, FRI = 5, SAT = 6, SUN = 7;
const at = (weekday: number, hh: number, mm = 0): LocalNow => ({ weekday, minutes: hh * 60 + mm });

describe('order item total (totalOrderQty)', () => {
  it('adds up the To order quantities instead of counting lines', () => {
    // 3 products: 10 + 6 + 4 = 20 items, which reaches the Sysco minimum
    expect(totalOrderQty([10, 6, 4])).toBe(20);
    expect(minItemsCheck(totalOrderQty([10, 6, 4]), SYSCO_MIN_ITEMS)).toEqual({ ok: true, missing: 0 });
  });

  it('reads database numbers given as text and ignores empty, zero or bad values', () => {
    expect(totalOrderQty(['2.50', '1.25', null, undefined, 0, -3, 'x'])).toBe(3.75);
    expect(totalOrderQty([])).toBe(0);
  });

  it('does not leave floating-point noise', () => {
    expect(totalOrderQty([0.1, 0.2])).toBe(0.3);
  });
});

describe("Sysco's 20-item minimum reminder (minItemsCheck)", () => {
  it('is ok with exactly 20 items', () => {
    expect(minItemsCheck(20, SYSCO_MIN_ITEMS)).toEqual({ ok: true, missing: 0 });
  });

  it('is ok with more than 20 items', () => {
    expect(minItemsCheck(31, SYSCO_MIN_ITEMS)).toEqual({ ok: true, missing: 0 });
  });

  it('reports one missing item at 19', () => {
    expect(minItemsCheck(19, SYSCO_MIN_ITEMS)).toEqual({ ok: false, missing: 1 });
  });

  it('reports all 20 missing for an empty order', () => {
    expect(minItemsCheck(0, SYSCO_MIN_ITEMS)).toEqual({ ok: false, missing: 20 });
  });

  it('reports a fractional shortfall from half quantities', () => {
    expect(minItemsCheck(19.5, SYSCO_MIN_ITEMS)).toEqual({ ok: false, missing: 0.5 });
  });

  it('never reminds a supplier without a minimum (null, 0 or negative)', () => {
    expect(minItemsCheck(1, null)).toEqual({ ok: true, missing: 0 });
    expect(minItemsCheck(0, 0)).toEqual({ ok: true, missing: 0 });
    expect(minItemsCheck(0, -5)).toEqual({ ok: true, missing: 0 });
  });
});

describe('Sysco "ready before Tuesday" countdown (daysUntilWeekday)', () => {
  it('counts the days left until Tuesday', () => {
    expect(daysUntilWeekday(at(FRI, 9), SYSCO_DUE_BEFORE)).toBe(4); // Fri -> Tue
    expect(daysUntilWeekday(at(SUN, 9), SYSCO_DUE_BEFORE)).toBe(2);
    expect(daysUntilWeekday(at(MON, 9), SYSCO_DUE_BEFORE)).toBe(1);
  });

  it('is 0 on Tuesday itself', () => {
    expect(daysUntilWeekday(at(TUE, 9), SYSCO_DUE_BEFORE)).toBe(0);
  });

  it('wraps to next week on Wednesday', () => {
    expect(daysUntilWeekday(at(WED, 9), SYSCO_DUE_BEFORE)).toBe(6);
  });
});

describe("Omar's delivery days (nextDeliveryDay)", () => {
  it('suggests Tuesday when counting on Monday', () => {
    expect(nextDeliveryDay(OMAR_DAYS, at(MON, 15), OMAR_CUTOFF)).toEqual({ day: TUE, today: false });
  });

  it('suggests today on a delivery day before the 12:00 PM cut-off', () => {
    expect(nextDeliveryDay(OMAR_DAYS, at(TUE, 11, 59), OMAR_CUTOFF)).toEqual({ day: TUE, today: true });
  });

  it('skips today once the cut-off is reached (12:00 sharp counts as passed)', () => {
    expect(nextDeliveryDay(OMAR_DAYS, at(TUE, 12, 0), OMAR_CUTOFF)).toEqual({ day: THU, today: false });
  });

  it('suggests Thursday from Wednesday and Sunday from Friday or Saturday', () => {
    expect(nextDeliveryDay(OMAR_DAYS, at(WED, 8), OMAR_CUTOFF)).toEqual({ day: THU, today: false });
    expect(nextDeliveryDay(OMAR_DAYS, at(FRI, 8), OMAR_CUTOFF)).toEqual({ day: SUN, today: false });
    expect(nextDeliveryDay(OMAR_DAYS, at(SAT, 23, 59), OMAR_CUTOFF)).toEqual({ day: SUN, today: false });
  });

  it('wraps from Sunday afternoon to next Tuesday', () => {
    expect(nextDeliveryDay(OMAR_DAYS, at(SUN, 14), OMAR_CUTOFF)).toEqual({ day: TUE, today: false });
  });

  it('lets today count all day when there is no cut-off', () => {
    expect(nextDeliveryDay(OMAR_DAYS, at(THU, 23), null)).toEqual({ day: THU, today: true });
  });

  it('works whatever order the days are stored in', () => {
    expect(nextDeliveryDay([7, 4, 2], at(MON, 9), OMAR_CUTOFF)).toEqual({ day: TUE, today: false });
  });

  it('falls back to the same weekday next week when it is the only day and the cut-off passed', () => {
    expect(nextDeliveryDay([TUE], at(TUE, 13), OMAR_CUTOFF)).toEqual({ day: TUE, today: false });
  });

  it('ignores days outside 1-7 and returns null when no valid day is left', () => {
    expect(nextDeliveryDay([0, 8, 4], at(MON, 9), OMAR_CUTOFF)).toEqual({ day: THU, today: false });
    expect(nextDeliveryDay([0, 8], at(MON, 9), OMAR_CUTOFF)).toBeNull();
    expect(nextDeliveryDay([], at(MON, 9), OMAR_CUTOFF)).toBeNull();
  });
});

describe("Omar's 12:00 PM cut-off reminder (cutoffNote)", () => {
  it('shows the time left on the delivery day before the cut-off', () => {
    expect(cutoffNote(TUE, at(TUE, 10, 30), OMAR_CUTOFF)).toEqual({
      kind: 'today-open',
      minutesLeft: 90,
      clock: '12:00 PM',
    });
  });

  it('says the cut-off passed on the delivery day at or after 12:00', () => {
    expect(cutoffNote(TUE, at(TUE, 12), OMAR_CUTOFF)).toEqual({ kind: 'today-passed', clock: '12:00 PM' });
  });

  it('gives a plain reminder for a later delivery day or no day chosen yet', () => {
    expect(cutoffNote(THU, at(TUE, 10), OMAR_CUTOFF)).toEqual({ kind: 'later', clock: '12:00 PM' });
    expect(cutoffNote(null, at(TUE, 10), OMAR_CUTOFF)).toEqual({ kind: 'later', clock: '12:00 PM' });
  });

  it('shows nothing for a supplier without a cut-off', () => {
    expect(cutoffNote(TUE, at(TUE, 10), null)).toBeNull();
  });
});

describe('cut-off and time helpers', () => {
  it('reads database times into minutes since midnight', () => {
    expect(cutoffMinutes('12:00:00')).toBe(720);
    expect(cutoffMinutes('12:00')).toBe(720);
    expect(cutoffMinutes('9:05')).toBe(545);
    expect(cutoffMinutes(null)).toBeNull();
    expect(cutoffMinutes('')).toBeNull();
    expect(cutoffMinutes('noon')).toBeNull();
  });

  it('formats a 12-hour clock', () => {
    expect(formatClock(0)).toBe('12:00 AM');
    expect(formatClock(720)).toBe('12:00 PM');
    expect(formatClock(545)).toBe('9:05 AM');
    expect(formatClock(23 * 60 + 59)).toBe('11:59 PM');
  });

  it('formats a duration', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1 h');
    expect(formatDuration(90)).toBe('1 h 30 min');
  });

  it('names weekdays and ignores bad values', () => {
    expect(OMAR_DAYS.map(weekdayName)).toEqual(['Tuesday', 'Thursday', 'Sunday']);
    expect(weekdayName(0)).toBe('');
    expect(weekdayName(8)).toBe('');
    expect(weekdayName(null)).toBe('');
  });
});

describe('business-time "now" (localNow)', () => {
  const TZ = 'America/Los_Angeles';

  it('uses the business time zone, not UTC (Tuesday 11:30 AM in winter)', () => {
    // 2026-12-15 19:30 UTC = Tuesday 11:30 AM PST (UTC-8)
    expect(localNow(TZ, new Date('2026-12-15T19:30:00Z'))).toEqual({ weekday: TUE, minutes: 11 * 60 + 30 });
  });

  it('follows daylight saving time (Tuesday 11:30 AM in summer)', () => {
    // 2026-07-14 18:30 UTC = Tuesday 11:30 AM PDT (UTC-7)
    expect(localNow(TZ, new Date('2026-07-14T18:30:00Z'))).toEqual({ weekday: TUE, minutes: 11 * 60 + 30 });
  });

  it('keeps the local weekday when UTC has already moved to the next day', () => {
    // 2026-12-16 03:00 UTC is Wednesday in UTC but still Tuesday 7:00 PM in California
    expect(localNow(TZ, new Date('2026-12-16T03:00:00Z'))).toEqual({ weekday: TUE, minutes: 19 * 60 });
  });

  it('reports midnight as 0 minutes', () => {
    // 2026-12-14 08:00 UTC = Monday 00:00 PST
    expect(localNow(TZ, new Date('2026-12-14T08:00:00Z'))).toEqual({ weekday: MON, minutes: 0 });
  });

  it('falls back to UTC when the time zone setting is invalid', () => {
    expect(localNow('Not/AZone', new Date('2026-12-13T10:15:00Z'))).toEqual({ weekday: SUN, minutes: 10 * 60 + 15 });
  });

  it('feeds the delivery-day rule end to end: Tuesday 12:30 PM local means Thursday', () => {
    const now = localNow(TZ, new Date('2026-12-15T20:30:00Z')); // Tue 12:30 PM PST
    expect(nextDeliveryDay(OMAR_DAYS, now, OMAR_CUTOFF)).toEqual({ day: THU, today: false });
  });
});
