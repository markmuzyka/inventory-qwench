'use server';

import { z } from 'zod';
import { assertAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import { writeAudit } from '@/lib/audit';
import type { AdminResult } from '@/app/admin/types';

export async function deleteRegisterReport(id: string): Promise<AdminResult> {
  try {
    await assertAccess('admin');
  } catch {
    return { ok: false, error: 'Only an administrator can do this. Please sign in again.' };
  }
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Invalid report.' };
  try {
    const client = db();
    const found = await client
      .from('register_reports')
      .select('report_date, employee_name, total_cents')
      .eq('id', id)
      .maybeSingle();
    if (found.error || !found.data) return { ok: false, error: 'This report was not found.' };
    const { error } = await client.from('register_reports').delete().eq('id', id);
    if (error) return { ok: false, error: 'Could not delete. Please try again.' };
    await writeAudit({ action: 'register_report.delete', entity: 'register_reports', entityId: id, details: found.data });
    return { ok: true };
  } catch (error) {
    console.error('deleteRegisterReport failed:', error);
    return { ok: false, error: 'Could not delete. Please try again.' };
  }
}
