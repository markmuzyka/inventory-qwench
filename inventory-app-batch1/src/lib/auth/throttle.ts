import 'server-only';
import { headers } from 'next/headers';
import { createHash } from 'node:crypto';
import { db } from '@/lib/supabase';

// Blocks guessing of the access codes.
const WINDOW_MINUTES = 15;
const MAX_FAILURES_PER_DEVICE = 5;
const MAX_FAILURES_OVERALL = 40;

export type AttemptKind = 'employee' | 'admin';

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
  let query = db()
    .from('auth_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('kind', kind)
    .eq('success', false)
    .gte('created_at', since);
  if (ipHash) query = query.eq('ip_hash', ipHash);
  const { count, error } = await query;
  if (error) throw new Error(error.message);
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
  const { error } = await db().from('auth_attempts').insert({ kind, ip_hash: ipHash, success });
  if (error) throw new Error(error.message);
}
