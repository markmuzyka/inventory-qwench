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
