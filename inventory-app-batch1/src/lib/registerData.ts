import 'server-only';
import { db } from '@/lib/supabase';

export type RegisterReport = {
  id: string;
  report_date: string;
  employee_name: string;
  counts: Record<string, number>;
  enabled: { notes: boolean; coins: boolean; rolls: boolean };
  notes_cents: number;
  coins_cents: number;
  rolls_cents: number;
  total_cents: number;
  note: string | null;
  created_at: string;
};

export const REGISTER_PAGE_SIZE = 30;

export async function listRegisterReports(page: number): Promise<{ rows: RegisterReport[]; total: number }> {
  const from = (page - 1) * REGISTER_PAGE_SIZE;
  const { data, error, count } = await db()
    .from('register_reports')
    .select('id, report_date, employee_name, counts, enabled, notes_cents, coins_cents, rolls_cents, total_cents, note, created_at', {
      count: 'exact',
    })
    .order('report_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + REGISTER_PAGE_SIZE - 1);
  if (error) throw new Error(`Reading the register reports failed: ${error.message || error.code || 'unknown'}`);
  return {
    rows: ((data ?? []) as RegisterReport[]).map((r) => ({
      ...r,
      notes_cents: Number(r.notes_cents),
      coins_cents: Number(r.coins_cents),
      rolls_cents: Number(r.rolls_cents),
      total_cents: Number(r.total_cents),
    })),
    total: count ?? 0,
  };
}
