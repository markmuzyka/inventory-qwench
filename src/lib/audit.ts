import 'server-only';
import { db } from '@/lib/supabase';

// Writes one line to the permanent history (audit_log).
// A problem here is logged but never stops the change that was just made.
export async function writeAudit(entry: {
  action: string;
  entity: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  reason?: string | null;
}): Promise<void> {
  try {
    const { error } = await db().from('audit_log').insert({
      actor: 'admin',
      actor_role: 'admin',
      action: entry.action,
      entity: entry.entity,
      entity_id: entry.entityId ?? null,
      details: entry.details ?? null,
      reason: entry.reason ?? null,
    });
    if (error) console.error('audit_log insert failed:', error.code, error.message);
  } catch (error) {
    console.error('audit_log insert failed:', error);
  }
}
