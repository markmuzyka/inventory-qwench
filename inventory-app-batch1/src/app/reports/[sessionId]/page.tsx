import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import DeleteReport from '@/components/DeleteReport';
import FoldCategory, { FoldAll, FoldSupplier } from '@/components/FoldCategory';
import PrintButton from '@/components/PrintButton';
import { requireEmployee } from '@/lib/auth/session';
import { formatDateOnly, formatWhen } from '@/lib/dates';
import { buildGroups, groupLabel, hasOrder, isCounted, progress, type Group } from '@/lib/grouping';
import { getItems, getSession, getTimeZone } from '@/lib/inventoryData';
import { weekdayName } from '@/lib/orderRules';
import { formatQuantity } from '@/lib/quantity';
import { cleanSearch, listSessionOrders } from '@/lib/reportsData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

type Search = { [key: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: { sessionId: string };
  searchParams: Search;
}) {
  const access = await requireEmployee();
  if (!isUuid(params.sessionId)) notFound();

  const [session, items, orders, timeZone] = await Promise.all([
    getSession(params.sessionId),
    getItems(params.sessionId),
    listSessionOrders(params.sessionId),
    getTimeZone(),
  ]);
  if (!session) notFound();
  if (session.status !== 'completed') redirect(`/inventory/${session.id}`);

  const supplierRaw = one(searchParams.supplier);
  const supplier = supplierRaw && SUPPLIER_ORDER.includes(supplierRaw) ? supplierRaw : undefined;
  const onlyOrdered = one(searchParams.ordered) === '1';
  const onlyUncounted = one(searchParams.uncounted) === '1';
  const q = cleanSearch(one(searchParams.q)).toLowerCase();

  const total = progress(items);
  const orderedLines = items.filter(hasOrder).length;

  const visible = items.filter((item) => {
    if (supplier && item.list_supplier_name !== supplier) return false;
    if (onlyOrdered && !hasOrder(item)) return false;
    if (onlyUncounted && isCounted(item)) return false;
    if (q && !item.product_name.toLowerCase().includes(q)) return false;
    return true;
  });
  const groups = buildGroups(visible);
  const sections: { supplier: string; groups: Group[] }[] = [];
  for (const group of groups) {
    const last = sections[sections.length - 1];
    if (last && last.supplier === group.supplier) last.groups.push(group);
    else sections.push({ supplier: group.supplier, groups: [group] });
  }

  const title = `${session.kind === 'omar' ? 'Omar count' : 'Inventory'} ${formatDateOnly(session.session_date)}`;
  const filtersOn = Boolean(supplier || onlyOrdered || onlyUncounted || q);

  return (
    <>
      <div className="print:hidden">
        <AppHeader title={session.kind === 'omar' ? 'Omar count report' : 'Report'} subtitle={`${formatDateOnly(session.session_date)} · ${session.employee_name}`} backHref="/reports" />
      </div>
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6 print:max-w-none print:space-y-3 print:px-0 print:py-0 [-webkit-print-color-adjust:exact] [print-color-adjust:exact]">
        <div className="hidden print:block">
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm">
            Counted by {session.employee_name}
            {session.completed_at ? ` · finished ${formatWhen(session.completed_at, timeZone)}` : ''}
          </p>
          {filtersOn ? <p className="text-sm">(filtered view)</p> : null}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:border-0 print:p-0 print:shadow-none">
          <p className="text-sm text-slate-600">
            Counted by <b>{session.employee_name}</b>
            {session.completed_at ? ` · finished ${formatWhen(session.completed_at, timeZone)}` : ''}
          </p>
          <p className="mt-2 text-base text-slate-900">
            Counted <b>{total.counted}</b> of <b>{total.total}</b> items · <b>{orderedLines}</b> to order
          </p>
          {orders.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2 print:hidden">
              {[...orders]
                .sort(
                  (a, b) =>
                    SUPPLIER_ORDER.indexOf(a.supplier_name) - SUPPLIER_ORDER.indexOf(b.supplier_name) ||
                    (a.delivery_day ?? 0) - (b.delivery_day ?? 0),
                )
                .map((order) => (
                  <Link
                    key={order.id}
                    href={`/orders/${order.id}`}
                    className="rounded-full border-2 px-4 py-1.5 text-sm font-bold"
                    style={{ borderColor: supplierPalette(order.supplier_name).h, color: supplierPalette(order.supplier_name).h }}
                  >
                    {order.supplier_name}
                    {order.delivery_day ? ` · ${weekdayName(order.delivery_day)}` : ''} ·{' '}
                    {order.status === 'ready' ? 'Ready' : 'Draft'}
                  </Link>
                ))}
            </div>
          ) : null}
        </div>

        <form method="get" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
          <h2 className="text-lg font-bold text-navy">Show</h2>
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
          <label className="block text-sm font-semibold text-slate-700">
            Product name
            <input type="search" name="q" defaultValue={q} placeholder="for example: milk" className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-3 text-base" />
          </label>
          <label className="flex items-center gap-3 text-base">
            <input type="checkbox" name="ordered" value="1" defaultChecked={onlyOrdered} className="h-6 w-6" />
            Only items that were ordered
          </label>
          <label className="flex items-center gap-3 text-base">
            <input type="checkbox" name="uncounted" value="1" defaultChecked={onlyUncounted} className="h-6 w-6" />
            Only items that were not counted
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Link
              href={`/reports/${session.id}`}
              className="flex min-h-[52px] items-center justify-center rounded-2xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-700"
            >
              Clear
            </Link>
            <button type="submit" className="min-h-[52px] rounded-2xl bg-navy px-4 text-base font-bold text-white">
              Show
            </button>
          </div>
        </form>

        <PrintButton />
        <p className="text-sm text-slate-600 print:hidden">
          In the print window choose “Save as PDF” (on a Mac: the PDF button at the bottom left) to get a PDF file.
          The filters above also apply to the print.
        </p>

        {sections.length === 0 ? (
          <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">No items match these filters.</p>
        ) : null}

        {sections.length > 0 ? <FoldAll /> : null}

        {sections.map((section) => {
          const palette = supplierPalette(section.supplier);
          return (
            <FoldSupplier
              key={section.supplier}
              title={section.supplier}
              count={section.groups.reduce((n, g) => n + g.items.length, 0)}
              background={palette.h}
            >
              {section.groups.map((group) => {
                const rowsEl = (
                  <>
                  {group.items.map((item, index) => (
                    <div
                      key={item.id}
                      className="px-4 py-2"
                      style={{ backgroundColor: index % 2 === 0 ? palette.a : palette.b, breakInside: 'avoid' }}
                    >
                     <div className="grid grid-cols-[1fr_72px_72px] items-center gap-2">
                      <div className="min-w-0">
                        <p className="text-base font-semibold leading-tight text-slate-900">{item.product_name}</p>
                        {item.unit || item.order_supplier_name !== item.list_supplier_name ? (
                          <p className="text-xs text-slate-600">
                            {item.unit ?? ''}
                            {item.order_supplier_name !== item.list_supplier_name
                              ? `${item.unit ? ' · ' : ''}order from ${item.order_supplier_name}`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                      <span className="text-center text-lg font-bold text-slate-900">
                        {item.in_stock === null ? <span className="text-sm font-semibold text-slate-500">—</span> : formatQuantity(item.in_stock)}
                      </span>
                      <span className="text-center text-lg font-bold text-slate-900">
                        {hasOrder(item) ? formatQuantity(item.order_qty) : <span className="text-sm font-semibold text-slate-500">—</span>}
                      </span>
                     </div>
                      {item.note ? (
                        <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-amber-100 px-3 py-1 text-sm text-amber-950">
                          <span className="font-bold">? Note: </span>
                          {item.note}
                        </p>
                      ) : null}
                    </div>
                  ))}
                  </>
                );
                return group.category ? (
                  <FoldCategory
                    key={group.index}
                    title={groupLabel(group)}
                    count={group.items.length}
                    background={palette.s}
                    color={palette.st}
                  >
                    {rowsEl}
                  </FoldCategory>
                ) : (
                  <div key={group.index}>{rowsEl}</div>
                );
              })}
            </FoldSupplier>
          );
        })}
        {access.admin ? (
          <div className="print:hidden">
            <DeleteReport sessionId={session.id} label={formatDateOnly(session.session_date)} redirectTo="/reports" />
          </div>
        ) : null}
        <p className="hidden text-xs print:block">
          “—” in In stock means the item was not counted. Printed from the Inventory app.
        </p>
      </main>
    </>
  );
}
