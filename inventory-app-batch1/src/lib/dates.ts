// Shows a timestamp in the business time zone, e.g. "Tue, Dec 2, 3:10 PM".
export function formatWhen(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString('en-US');
  }
}

export const DEFAULT_TIMEZONE = 'America/Los_Angeles';

// Shows a plain date such as "2026-12-03" as "Thu, Dec 3, 2026".
// (A plain date has no time zone, so it is shown exactly as saved.)
export function formatDateOnly(date: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(`${date}T12:00:00Z`));
  } catch {
    return date;
  }
}

// The same without weekday and year, e.g. "Dec 3", for small spaces.
export function formatShortDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(
    new Date(`${date}T12:00:00Z`),
  );
}
