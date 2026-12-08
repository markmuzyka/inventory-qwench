'use server';

import { z } from 'zod';
import { assertAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import type { AdminResult } from '@/app/admin/types';

// Administrator only. Deletes a whole inventory (report) with its orders.
// The database writes a permanent line to the history of changes.
export async function deleteReport(sessionId: string, reason: string): Promise<AdminResult> {
  try {
    await assertAccess('admin');
  } catch {
    return { ok: false, error: 'Only an administrator can delete a report. Please sign in as an administrator.' };
  }

  if (!z.string().uuid().safeParse(sessionId).success) return { ok: false, error: 'Invalid data.' };
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) return { ok: false, error: 'Please write a reason (at least 3 letters).' };
  if (cleanReason.length > 200) return { ok: false, error: 'The reason is too long.' };

  try {
    const { error } = await db().rpc('admin_delete_inventory_session', {
      p_session_id: sessionId,
      p_reason: cleanReason,
    });
    if (error) {
      const text = `${error.code ?? ''} ${error.message ?? ''}`;
      if (/PGRST202|could not find the function/i.test(text)) {
        return {
          ok: false,
          error: 'The database is not ready for deleting yet. Please run migration 003 in Supabase (see the instructions).',
        };
      }
      if (/not found/i.test(text)) return { ok: false, error: 'This report was already deleted.' };
      console.error('admin_delete_inventory_session failed:', error.code, error.message);
      return { ok: false, error: 'The report could not be deleted. Please try again.' };
    }
    return { ok: true };
  } catch (error) {
    console.error('deleteReport failed:', error);
    return { ok: false, error: 'The report could not be deleted. Please try again.' };
  }
}
