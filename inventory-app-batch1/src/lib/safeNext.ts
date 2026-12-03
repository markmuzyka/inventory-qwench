// Only allow redirects to pages inside this app (prevents "open redirect").
export function safeNext(value: string | undefined | null, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  if (!value.startsWith('/')) return fallback;
  if (value.startsWith('//') || value.includes('\\') || value.includes('://')) return fallback;
  if (value.startsWith('/access') || value.startsWith('/admin/login')) return fallback;
  return value;
}
