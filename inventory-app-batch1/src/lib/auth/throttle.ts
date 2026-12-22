import 'server-only';
import { headers } from 'next/headers';
import { createHash } from 'node:crypto';
import { mainDb } from '@/lib/supabase';

// Blocks guessing of the access codes.
const WINDOW_MINUTES = 15;
const MAX_FAILURES_PER_DEVICE = 5;
const MAX_FAILURES_OVERALL = 40;

export type AttemptKind = 'employee' | 'admin';

type DbError = { message?: string; code?: string; details?: string; hint?: string } | null;

// Builds a readable error text so the real cause shows up in the logs.
function describe(step: string, status: number, error: DbError): string {
  return `${step} failed (HTTP ${status}) code=${error?.code ?? '-'} message=${
    error?.message || '(empty)'
  } details=${error?.details ?? '-'} hint=${error?.hint ?? '-'}`;
}

// We never store the real IP address, only an unreadable fingerprint of it.
export function clientIpHash(): string {
  const h = headers();
  const forwarded = h.get('x-forwarded-for');
  const ip = (forwarded ? forwarded.split(',')[0] : h.get('x-real-ip') ?? 'unknown').trim();
  return createHash('sha256')
    .update(`${ip}:${process.env.SESSION_SECRET ?? ''}`)
    .digest('hex');
}

async function failureCount(kind: AttemptKind, ipHash?: string): Promise<number> {
  const since = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString();
  let query = mainDb()
    .from('auth_attempts')
    .select('id', { count: 'exact' })
    .eq('kind', kind)
    .eq('success', false)
    .gte('created_at', since);
  if (ipHash) query = query.eq('ip_hash', ipHash);
  const { count, error, status } = await query.limit(1);
  if (error) throw new Error(describe('Reading auth_attempts', status, error));
  return count ?? 0;
}

export async function isBlocked(kind: AttemptKind, ipHash: string): Promise<boolean> {
  const [fromDevice, overall] = await Promise.all([
    failureCount(kind, ipHash),
    failureCount(kind),
  ]);
  return fromDevice >= MAX_FAILURES_PER_DEVICE || overall >= MAX_FAILURES_OVERALL;
}

export async function recordAttempt(kind: AttemptKind, ipHash: string, success: boolean): Promise<void> {
  const { error, status } = await mainDb().from('auth_attempts').insert({ kind, ip_hash: ipHash, success });
  if (error) throw new Error(describe('Writing auth_attempts', status, error));
}
