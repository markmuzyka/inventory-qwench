import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import DeleteReport from '@/components/DeleteReport';
import { requireEmployee } from '@/lib/auth/session';
import { formatDateOnly, formatWhen } from '@/lib/dates';
import { getTimeZone } from '@/lib/inventoryData';
import {
  PAGE_SIZE,
  cleanDate,
  cleanSearch,
  listEmployeeNames,
  listReportSessions,
  searchProductHistory,
  type HistoryRow,
} from '@/lib/reportsData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';
import { formatQuantity } from '@/lib/quantity';

export const dynamic = 'force-dynamic';

type Search = { [key: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ReportsPage({ searchParams }: { searchParams: Search }) {
  const access = await requireEmployee();

  const from = cleanDate(one(searchParams.from));
  const to = cleanDate(one(searchParams.to));
  const employee = one(searchParams.employee)?.slice(0, 80) || undefined;
  const supplierRaw = one(searchParams.supplier);
  const supplier = supplierRaw && SUPPLIER_ORDER.includes(supplierRaw) ? supplierRaw : undefined;
  const q = cleanSearch(one(searchParams.q));
  const page = Math.max(1, Number.parseInt(one(searchParams.page) ?? '1', 10) || 1);

  let problem: string | null = null;
  let list: Awaited<ReturnType<typeof listReportSessions>> = { rows: [], total: 0 };
  let employees: string[] = [];
  let history: { rows: HistoryRow[]; truncated: boolean } | null = null;
  let timeZone = 'America/Los_Angeles';
  try {
    [list, employees, timeZone] = await Promise.all([
      listReportSessions({ from, to, employee, supplier, page }),
      listEmployeeNames(),
      getTimeZone(),
    ]);
    if (q.length >= 2) history = await searchProductHistory(q);
  } catch (error) {
    console.error('Reports page failed:', error);
    problem = 'The reports could not be loaded. Please try again.';
  }

  const filtered = Boolean(from || to || employee || supplier);
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  function pageHref(target: number): string {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (employee) params.set('employee', employee);
    if (supplier) params.set('supplier', supplier);
    if (target > 1) params.set('page', String(target));
    const text = params.toString();
    return text ? `/reports?${text}` : '/reports';
  }

  return (
    <>
      <AppHeader title="Previous Reports" subtitle="Finished inventories" backHref="/" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {problem ? (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
            {problem}
          </p>
        ) : null}

        <form method="get" action="/reports" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Find a report</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold text-slate-700">
              From date
              <input type="date" name="from" defaultValue={from ?? ''} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-3 text-base" />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              To date
              <input type="date" name="to" defaultValue={to ?? ''} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-3 text-base" />
            </label>
          </div>
          <label className="block text-sm font-semibold text-slate-700">
            Who counted
            <select name="employee" defaultValue={employee ?? ''} className="mt-1 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
              <option value="">Everyone</option>
              {employees.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Had an order from
            <select name="supplier" defaultValue={supplier ?? ''} className="mt-1 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
              <option value="">Any supplier</option>
              {SUPPLIER_ORDER.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Search a product (history over time)
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="for example: milk"
              className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/reports" className="flex min-h-[52px] items-center justify-center rounded-2xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-700">
              Clear
            </Link>
            <button type="submit" className="min-h-[52px] rounded-2xl bg-navy px-4 text-base font-bold text-white">
              Search
            </button>
          </div>
        </form>

        {q.length === 1 ? (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">Type at least 2 letters to search a product.</p>
        ) : null}

        {history ? (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <h2 className="px-5 py-3 text-lg font-bold text-navy">History for “{q}”</h2>
            {history.rows.length === 0 ? (
              <p className="border-t border-slate-100 px-5 py-4 text-slate-600">No product with this name was found.</p>
            ) : (
              <ul>
                {history.rows.map((row, index) => (
                  <li key={`${row.session_id}-${index}`} className="border-t border-slate-100 px-5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{row.product_name}</p>
                        <p className="text-sm text-slate-600">
                          <span
                            className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
                            style={{ backgroundColor: supplierPalette(row.list_supplier_name).h }}
                          />
                          {row.list_supplier_name}
                          {row.category_name ? ` · ${row.category_name}` : ''}
                        </p>
                      </div>
                      <Link href={`/reports/${row.session_id}`} className="shrink-0 text-sm font-bold text-navy underline">
                        {formatDateOnly(row.session_date)}
                      </Link>
                    </div>
                    <p className="mt-1 text-base text-slate-800">
                      In stock: <b>{row.in_stock === null ? 'not counted' : formatQuantity(row.in_stock)}</b>
                      {' · '}Order: <b>{row.order_qty ? formatQuantity(row.order_qty) : '—'}</b>
                      {row.unit ? <span className="text-slate-500"> ({row.unit})</span> : null}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {history.truncated ? (
              <p className="border-t border-slate-100 px-5 py-3 text-sm text-slate-600">
                Only the newest 300 results are shown. Use a longer search word.
              </p>
            ) : null}
          </section>
        ) : null}

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-navy">
              {filtered ? 'Matching inventories' : 'All inventories'} ({list.total})
            </h2>
            {list.total >= 2 ? (
              <Link href="/reports/compare" className="text-base font-bold text-navy underline">
                Compare
              </Link>
            ) : null}
          </div>

          {list.rows.length === 0 && !problem ? (
            <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">
              {filtered ? 'No inventories match these filters.' : 'No finished inventories yet.'}
            </p>
          ) : null}

          {list.rows.map((row) => (
            <div key={row.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <Link href={`/reports/${row.id}`} className="block px-5 py-4 active:opacity-90">
                <p className="text-lg font-bold text-slate-900">
                  {formatDateOnly(row.session_date)}
                  {row.kind === 'omar' ? (
                    <span className="ml-2 rounded-full bg-[#C8E6C9] px-2 py-0.5 align-middle text-sm font-bold text-[#1B5E20]">
                      Omar count
                    </span>
                  ) : null}
                </p>
                <p className="text-sm text-slate-600">
                  {row.employee_name}
                  {row.completed_at ? ` · finished ${formatWhen(row.completed_at, timeZone)}` : ''}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-700">
                  {row.ordered_lines} {row.ordered_lines === 1 ? 'item' : 'items'} ordered
                </p>
              </Link>
              {access.admin ? (
                <div className="border-t border-slate-100 px-5 py-3">
                  <DeleteReport sessionId={row.id} label={formatDateOnly(row.session_date)} redirectTo="/reports" compact />
                </div>
              ) : null}
            </div>
          ))}

          {pages > 1 ? (
            <div className="flex items-center justify-between pt-2">
              {page > 1 ? (
                <Link href={pageHref(page - 1)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold text-navy">
                  ‹ Newer
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-slate-600">
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={pageHref(page + 1)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold text-navy">
                  Older ›
                </Link>
              ) : (
                <span />
              )}
            </div>
          ) : null}
        </section>
      </main>
    </>
  );
}
