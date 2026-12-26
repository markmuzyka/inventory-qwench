import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import { requireAdmin } from '@/lib/auth/session';
import { AUDIT_PAGE_SIZE, listAudit } from '@/lib/adminData';
import { formatWhen } from '@/lib/dates';
import { getTimeZone } from '@/lib/inventoryData';

export const dynamic = 'force-dynamic';

type Search = { [key: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const ENTITIES = ['products', 'categories', 'employees', 'suppliers', 'inventory_sessions', 'register_reports', 'reminder_settings'];

function describe(details: Record<string, unknown> | null): string {
  if (!details) return '';
  try {
    const text = JSON.stringify(details);
    return text.length > 300 ? `${text.slice(0, 300)}…` : text;
  } catch {
    return '';
  }
}

export default async function AuditPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const entityRaw = one(searchParams.entity);
  const entity = entityRaw && ENTITIES.includes(entityRaw) ? entityRaw : undefined;
  const page = Math.max(1, Number.parseInt(one(searchParams.page) ?? '1', 10) || 1);

  let problem: string | null = null;
  let result: Awaited<ReturnType<typeof listAudit>> = { rows: [], total: 0 };
  let timeZone = 'America/Los_Angeles';
  try {
    [result, timeZone] = await Promise.all([listAudit(page, entity), getTimeZone()]);
  } catch (error) {
    console.error('Audit page failed:', error);
    problem = 'The history could not be loaded. If you have not run migration 001 in Supabase yet, please run it.';
  }

  const pages = Math.max(1, Math.ceil(result.total / AUDIT_PAGE_SIZE));
  const href = (p: number, e: string | undefined) => {
    const params = new URLSearchParams();
    if (e) params.set('entity', e);
    if (p > 1) params.set('page', String(p));
    const text = params.toString();
    return text ? `/admin/audit?${text}` : '/admin/audit';
  };

  return (
    <>
      <AppHeader title="History of changes" subtitle="Cannot be edited or deleted" backHref="/admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-5 py-6">
        {problem ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{problem}</p> : null}

        <div className="flex flex-wrap gap-2">
          <Link href="/admin/audit" className={`rounded-full border px-4 py-2 text-sm font-bold ${!entity ? 'border-navy bg-navy text-white' : 'border-slate-300 bg-white text-slate-800'}`}>
            All
          </Link>
          {ENTITIES.map((e) => (
            <Link key={e} href={href(1, e)} className={`rounded-full border px-4 py-2 text-sm font-bold ${entity === e ? 'border-navy bg-navy text-white' : 'border-slate-300 bg-white text-slate-800'}`}>
              {e.replace('_', ' ')}
            </Link>
          ))}
        </div>

        {!problem && result.rows.length === 0 ? <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">Nothing has been recorded yet.</p> : null}

        {result.rows.map((row) => (
          <div key={row.id} className="rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <p className="font-bold text-slate-900">{row.action}</p>
              <p className="shrink-0 text-sm text-slate-600">{formatWhen(row.created_at, timeZone)}</p>
            </div>
            <p className="text-sm text-slate-600">
              {row.actor} · {row.entity}
            </p>
            {row.reason ? <p className="mt-1 text-sm text-slate-800">Reason: {row.reason}</p> : null}
            {row.details ? <p className="mt-1 break-words font-mono text-xs text-slate-600">{describe(row.details)}</p> : null}
          </div>
        ))}

        {pages > 1 ? (
          <div className="flex items-center justify-between pt-2">
            {page > 1 ? <Link href={href(page - 1, entity)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold text-navy">‹ Newer</Link> : <span />}
            <span className="text-sm text-slate-600">Page {page} of {pages}</span>
            {page < pages ? <Link href={href(page + 1, entity)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold text-navy">Older ›</Link> : <span />}
          </div>
        ) : null}
      </main>
    </>
  );
}
