import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import PrintButton from '@/components/PrintButton';
import { requireEmployee } from '@/lib/auth/session';
import { formatDateOnly } from '@/lib/dates';
import { compareInventories, isChanged, type CmpRow } from '@/lib/compare';
import { formatQuantity } from '@/lib/quantity';
import { getCompareItems, listAllCompleted } from '@/lib/reportsData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

type Search = { [key: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function show(value: number | null, inInventory: boolean): string {
  if (!inInventory) return 'n/a';
  return value === null ? '—' : formatQuantity(value);
}

export default async function ComparePage({ searchParams }: { searchParams: Search }) {
  await requireEmployee();

  let sessions: Awaited<ReturnType<typeof listAllCompleted>> = [];
  let problem: string | null = null;
  try {
    sessions = await listAllCompleted();
  } catch (error) {
    console.error('Compare page failed:', error);
    problem = 'The reports could not be loaded. Please try again.';
  }

  const aParam = one(searchParams.a);
  const bParam = one(searchParams.b);
  const known = new Set(sessions.map((s) => s.id));
  // Default: the two newest inventories (A = older, B = newer).
  let aId = aParam && isUuid(aParam) && known.has(aParam) ? aParam : sessions[1]?.id;
  let bId = bParam && isUuid(bParam) && known.has(bParam) ? bParam : sessions[0]?.id;
  const a = sessions.find((s) => s.id === aId);
  const b = sessions.find((s) => s.id === bId);
  // Always show the older one on the left.
  let left = a;
  let right = b;
  if (a && b && a.session_date > b.session_date) {
    left = b;
    right = a;
    [aId, bId] = [bId, aId];
  }

  const supplierRaw = one(searchParams.supplier);
  const supplier = supplierRaw && SUPPLIER_ORDER.includes(supplierRaw) ? supplierRaw : undefined;
  const onlyChanged = one(searchParams.changed) !== '0';

  let rows: CmpRow[] = [];
  if (!problem && left && right && left.id !== right.id) {
    try {
      const [itemsA, itemsB] = await Promise.all([getCompareItems(left.id), getCompareItems(right.id)]);
      rows = compareInventories(itemsA, itemsB);
    } catch (error) {
      console.error('Compare failed:', error);
      problem = 'The comparison could not be loaded. Please try again.';
    }
  }

  const shown = rows.filter((row) => {
    if (supplier && row.supplier !== supplier) return false;
    if (!row.inA && !row.inB) return false;
    if (onlyChanged && !isChanged(row)) return false;
    return true;
  });

  const sections: { supplier: string; category: string | null; rows: CmpRow[] }[] = [];
  for (const row of shown) {
    const last = sections[sections.length - 1];
    if (last && last.supplier === row.supplier && last.category === row.category) last.rows.push(row);
    else sections.push({ supplier: row.supplier, category: row.category, rows: [row] });
  }

  const label = (s: { session_date: string; employee_name: string; kind: string }) =>
    `${formatDateOnly(s.session_date)}${s.kind === 'omar' ? ' · Omar count' : ''} · ${s.employee_name}`;

  return (
    <>
      <div className="print:hidden">
        <AppHeader title="Compare inventories" subtitle="Two weeks side by side" backHref="/reports" />
      </div>
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6 print:max-w-none print:px-0 print:py-0 [-webkit-print-color-adjust:exact] [print-color-adjust:exact]">
        {problem ? (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
            {problem}
          </p>
        ) : null}

        {!problem && sessions.length < 2 ? (
          <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">
            You need at least two finished inventories to compare.
          </p>
        ) : null}

        {sessions.length >= 2 ? (
          <form method="get" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
            <label className="block text-sm font-semibold text-slate-700">
              First inventory
              <select name="a" defaultValue={aId} className="mt-1 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Second inventory
              <select name="b" defaultValue={bId} className="mt-1 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Supplier
              <select name="supplier" defaultValue={supplier ?? ''} className="mt-1 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
                <option value="">All suppliers</option>
                {SUPPLIER_ORDER.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-3 text-base">
              <input type="checkbox" name="changed" value="1" defaultChecked={onlyChanged} className="h-6 w-6" />
              <input type="hidden" name="changed" value="0" />
              Only items that changed
            </label>
            <button type="submit" className="min-h-[52px] w-full rounded-2xl bg-navy px-4 text-base font-bold text-white">
              Compare
            </button>
          </form>
        ) : null}

        {left && right && left.id === right.id ? (
          <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
            Please choose two different inventories.
          </p>
        ) : null}

        {left && right && left.id !== right.id && !problem ? (
          <>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:border-0 print:shadow-none">
              <p className="text-sm text-slate-700">
                <b>{formatDateOnly(left.session_date)}</b> ({left.employee_name}) →{' '}
                <b>{formatDateOnly(right.session_date)}</b> ({right.employee_name})
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {shown.length} {shown.length === 1 ? 'item' : 'items'} shown. “Change” is stock now minus stock before.
                “n/a” means the product was not in that inventory, “—” means not counted or not ordered.
              </p>
            </div>
            <PrintButton />

            {sections.length === 0 ? (
              <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">
                {onlyChanged ? 'Nothing changed between these two inventories.' : 'No items to show.'}
              </p>
            ) : null}

            {sections.map((section, sectionIndex) => {
              const palette = supplierPalette(section.supplier);
              const showSupplier = sectionIndex === 0 || sections[sectionIndex - 1].supplier !== section.supplier;
              return (
                <section key={`${section.supplier}-${section.category}-${sectionIndex}`} className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm print:shadow-none">
                  {showSupplier ? (
                    <div className="grid grid-cols-[1fr_46px_46px_52px_46px_46px] items-center gap-1 px-3 py-2 text-white" style={{ backgroundColor: palette.h }}>
                      <h2 className="text-base font-bold">{section.supplier}</h2>
                      <span className="text-center text-[10px] font-bold uppercase leading-tight">Stock before</span>
                      <span className="text-center text-[10px] font-bold uppercase leading-tight">Stock now</span>
                      <span className="text-center text-[10px] font-bold uppercase leading-tight">Change</span>
                      <span className="text-center text-[10px] font-bold uppercase leading-tight">Order before</span>
                      <span className="text-center text-[10px] font-bold uppercase leading-tight">Order now</span>
                    </div>
                  ) : null}
                  {section.category ? (
                    <div className="px-3 py-2 text-center text-sm font-bold" style={{ backgroundColor: palette.s, color: palette.st }}>
                      {section.category}
                    </div>
                  ) : null}
                  {section.rows.map((row, index) => {
                    const delta = row.stockDelta;
                    return (
                      <div
                        key={row.key}
                        className="grid grid-cols-[1fr_46px_46px_52px_46px_46px] items-center gap-1 px-3 py-2"
                        style={{ backgroundColor: index % 2 === 0 ? palette.a : palette.b, breakInside: 'avoid' }}
                      >
                        <p className="min-w-0 text-sm font-semibold leading-tight text-slate-900">{row.name}</p>
                        <span className="text-center text-base text-slate-900">{show(row.stockA, row.inA)}</span>
                        <span className="text-center text-base font-bold text-slate-900">{show(row.stockB, row.inB)}</span>
                        <span
                          className={`text-center text-base font-bold ${
                            delta === null ? 'text-slate-500' : delta > 0 ? 'text-green-700' : delta < 0 ? 'text-red-700' : 'text-slate-700'
                          }`}
                        >
                          {delta === null ? '—' : delta > 0 ? `+${delta}` : String(delta)}
                        </span>
                        <span className="text-center text-base text-slate-900">
                          {row.inA ? (row.orderA ? formatQuantity(row.orderA) : '—') : 'n/a'}
                        </span>
                        <span className="text-center text-base font-bold text-slate-900">
                          {row.inB ? (row.orderB ? formatQuantity(row.orderB) : '—') : 'n/a'}
                        </span>
                      </div>
                    );
                  })}
                </section>
              );
            })}
          </>
        ) : null}

        <div className="print:hidden">
          <Link href="/reports" className="font-bold text-navy underline">
            Back to reports
          </Link>
        </div>
      </main>
    </>
  );
}
