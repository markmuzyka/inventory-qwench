'use server';

import { z } from 'zod';
import { assertAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import { ALL_KEYS, MAX_COUNT, calculate, type Counts } from '@/lib/money';

export type SaveReportResult = { ok: true; totalCents: number } | { ok: false; error: string };

const schema = z.object({
  employeeId: z.string().uuid(),
  counts: z.record(z.string(), z.number().int().min(0).max(MAX_COUNT)),
  enabled: z.object({ notes: z.boolean(), coins: z.boolean(), rolls: z.boolean() }),
  note: z.string().max(500).optional(),
});

export async function saveRegisterReport(input: {
  employeeId: string;
  counts: Record<string, number>;
  enabled: { notes: boolean; coins: boolean; rolls: boolean };
  note?: string;
}): Promise<SaveReportResult> {
  try {
    await assertAccess('employee');
  } catch {
    return { ok: false, error: 'Please sign in again.' };
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Some numbers are not valid. Please check them.' };

  // Only known lines, only whole numbers, only the parts that were switched on.
  const counts: Counts = {};
  for (const key of ALL_KEYS) {
    const n = parsed.data.counts[key] ?? 0;
    if (n > 0) counts[key] = n;
  }
  const totals = calculate(counts, parsed.data.enabled);
  if (totals.total <= 0) return { ok: false, error: 'Nothing to save yet. Enter at least one count.' };

  try {
    const client = db();
    const emp = await client.from('employees').select('name').eq('id', parsed.data.employeeId).eq('is_active', true).maybeSingle();
    if (emp.error || !emp.data) return { ok: false, error: 'Please choose a name from the list.' };

    // Lines of a switched-off part are not saved.
    const kept: Counts = {};
    for (const [key, n] of Object.entries(counts)) {
      const part = key.startsWith('n') ? 'notes' : key.startsWith('c') ? 'coins' : 'rolls';
      if (parsed.data.enabled[part]) kept[key] = n;
    }
    const note = (parsed.data.note ?? '').trim();
    const { error } = await client.from('register_reports').insert({
      employee_name: emp.data.name,
      counts: kept,
      enabled: parsed.data.enabled,
      notes_cents: totals.notes,
      coins_cents: totals.coins,
      rolls_cents: totals.rolls,
      total_cents: totals.total,
      note: note === '' ? null : note,
    });
    if (error) {
      console.error('saveRegisterReport failed:', error.code, error.message);
      return { ok: false, error: 'Could not save. If this keeps happening, tell the administrator.' };
    }
    return { ok: true, totalCents: totals.total };
  } catch (error) {
    console.error('saveRegisterReport failed:', error);
    return { ok: false, error: 'Could not save. Please try again.' };
  }
}
