import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import DeleteRegisterReport from '@/components/admin/DeleteRegisterReport';
import { requireAdmin } from '@/lib/auth/session';
import { formatDateOnly, formatWhen } from '@/lib/dates';
import { getTimeZone } from '@/lib/inventoryData';
import { SECTIONS, formatCents } from '@/lib/money';
import { REGISTER_PAGE_SIZE, listRegisterReports } from '@/lib/registerData';

export const dynamic = 'force-dynamic';

export default async function RegisterReportsPage({ searchParams }: { searchParams: { page?: string } }) {
  await requireAdmin();
  const page = Math.max(1, Number.parseInt(searchParams.page ?? '1', 10) || 1);

  let problem: string | null = null;
  let result: Awaited<ReturnType<typeof listRegisterReports>> = { rows: [], total: 0 };
  let timeZone = 'America/Los_Angeles';
  try {
    [result, timeZone] = await Promise.all([listRegisterReports(page), getTimeZone()]);
  } catch (error) {
    console.error('Register reports failed:', error);
    problem = 'The reports could not be loaded. If you have not run migration 007 in Supabase yet, please run it.';
  }

  // Group by day, newest first.
  const days = new Map<string, typeof result.rows>();
  for (const r of result.rows) days.set(r.report_date, [...(days.get(r.report_date) ?? []), r]);
  const pages = Math.max(1, Math.ceil(result.total / REGISTER_PAGE_SIZE));

  return (
    <>
      <AppHeader title="Register reports" subtitle={`${result.total} saved`} backHref="/admin" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {problem ? (
          <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">{problem}</p>
        ) : null}
        {!problem && result.total === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <p className="text-lg font-semibold text-navy">No register reports yet.</p>
            <p className="mt-2 text-slate-600">Employees save them in More → Money Calculator → Save report.</p>
          </div>
        ) : null}

        {Array.from(days.entries()).map(([date, rows]) => {
          const dayTotal = rows.reduce((sum, r) => sum + r.total_cents, 0);
          return (
            <section key={date} className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="text-lg font-bold text-navy">{formatDateOnly(date)}</h2>
                {rows.length > 1 ? <span className="text-sm text-slate-600">All counts: {formatCents(dayTotal)}</span> : null}
              </div>
              {rows.map((r) => (
                <details key={r.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3">
                    <span>
                      <span className="block font-semibold text-slate-900">{r.employee_name}</span>
                      <span className="block text-sm text-slate-600">{formatWhen(r.created_at, timeZone)}</span>
                    </span>
                    <span className="text-2xl font-extrabold text-navy">{formatCents(r.total_cents)}</span>
                  </summary>
                  <div className="border-t border-slate-100 px-5 py-4">
                    {SECTIONS.filter((s) => r.enabled?.[s.key]).map((s) => {
                      const lines = s.denoms.filter((d) => (r.counts?.[d.key] ?? 0) > 0);
                      const cents = s.key === 'notes' ? r.notes_cents : s.key === 'coins' ? r.coins_cents : r.rolls_cents;
                      return (
                        <div key={s.key} className="mb-3">
                          <p className="flex justify-between font-bold text-slate-800">
                            <span>{s.title}</span>
                            <span>{formatCents(cents)}</span>
                          </p>
                          {lines.length === 0 ? (
                            <p className="text-sm text-slate-500">Nothing counted.</p>
                          ) : (
                            <ul className="mt-1 text-sm text-slate-700">
                              {lines.map((d) => (
                                <li key={d.key} className="flex justify-between border-t border-slate-100 py-1">
                                  <span>
                                    {d.label}
                                    {d.note ? <span className="text-slate-500"> ({d.note})</span> : null} × {r.counts[d.key]}
                                  </span>
                                  <span>{formatCents(r.counts[d.key] * d.cents)}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                    {r.note ? (
                      <p className="whitespace-pre-wrap rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950 [overflow-wrap:anywhere]">
                        <b>Note: </b>
                        {r.note}
                      </p>
                    ) : null}
                    <DeleteRegisterReport id={r.id} />
                  </div>
                </details>
              ))}
            </section>
          );
        })}

        {pages > 1 ? (
          <nav className="flex items-center justify-between pt-2">
            {page > 1 ? (
              <Link href={`/admin/register-reports?page=${page - 1}`} className="font-bold text-navy underline">‹ Newer</Link>
            ) : <span />}
            <span className="text-sm text-slate-600">Page {page} of {pages}</span>
            {page < pages ? (
              <Link href={`/admin/register-reports?page=${page + 1}`} className="font-bold text-navy underline">Older ›</Link>
            ) : <span />}
          </nav>
        ) : null}
      </main>
    </>
  );
}
