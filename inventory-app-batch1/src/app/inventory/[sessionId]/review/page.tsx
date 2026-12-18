import { notFound, redirect } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import FinishPanel from '@/components/FinishPanel';
import { requireEmployee } from '@/lib/auth/session';
import { formatDateOnly } from '@/lib/dates';
import { buildGroups, groupLabel, hasOrder, isCounted, progress } from '@/lib/grouping';
import { getItems, getSession } from '@/lib/inventoryData';
import { minItemsCheck, totalOrderQty } from '@/lib/orderRules';
import { listSupplierRules } from '@/lib/ordersData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function ReviewPage({ params }: { params: { sessionId: string } }) {
  await requireEmployee();
  if (!isUuid(params.sessionId)) notFound();

  const [session, items, supplierRules] = await Promise.all([
    getSession(params.sessionId),
    getItems(params.sessionId),
    listSupplierRules().catch(() => []),
  ]);
  const minByName = new Map(supplierRules.map((r) => [r.name, r.min_items]));
  if (!session) notFound();
  if (session.status === 'completed') redirect(`/inventory/${session.id}`);

  const groups = buildGroups(items);
  const total = progress(items);
  const notCounted = total.total - total.counted;

  // Groups that still have items without a count.
  const missing = groups
    .map((group) => ({ group, count: group.items.filter((i) => !isCounted(i)).length }))
    .filter((entry) => entry.count > 0);

  // How many items (sum of the To order quantities) will be ordered from each supplier.
  const perSupplier = new Map<string, number>();
  for (const item of items.filter(hasOrder)) {
    perSupplier.set(
      item.order_supplier_name,
      totalOrderQty([perSupplier.get(item.order_supplier_name), item.order_qty]),
    );
  }
  const orderRows = Array.from(perSupplier.entries()).sort(
    (a, b) => SUPPLIER_ORDER.indexOf(a[0]) - SUPPLIER_ORDER.indexOf(b[0]),
  );

  return (
    <>
      <AppHeader
        title="Review"
        subtitle={`${formatDateOnly(session.session_date)} · ${session.employee_name}`}
        backHref={`/inventory/${session.id}`}
      />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Counted</h2>
          <p className="mt-1 text-3xl font-bold text-slate-900">
            {total.counted} <span className="text-lg font-semibold text-slate-600">of {total.total} items</span>
          </p>
        </div>

        {missing.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-sm">
            <h2 className="bg-amber-50 px-5 py-3 text-lg font-bold text-amber-900">Not counted yet</h2>
            <ul>
              {missing.map(({ group, count }) => (
                <li key={group.index} className="border-t border-slate-100">
                  <a
                    href={`/inventory/${session.id}?g=${group.index}`}
                    className="flex min-h-[56px] items-center justify-between gap-3 px-5 py-3"
                  >
                    <span>
                      <span
                        className="mr-2 inline-block h-3 w-3 rounded-full align-middle"
                        style={{ backgroundColor: supplierPalette(group.supplier).h }}
                      />
                      <span className="font-semibold text-slate-900">{group.supplier}</span>
                      <span className="text-slate-600"> · {groupLabel(group)}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-900">
                      {count} left
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h2 className="px-5 py-3 text-lg font-bold text-navy">To order</h2>
          {orderRows.length === 0 ? (
            <p className="border-t border-slate-100 px-5 py-4 text-slate-600">No order quantities were entered.</p>
          ) : (
            <ul>
              {orderRows.map(([supplier, count]) => (
                <li key={supplier} className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
                  <span>
                    <span
                      className="mr-2 inline-block h-3 w-3 rounded-full align-middle"
                      style={{ backgroundColor: supplierPalette(supplier).h }}
                    />
                    <span className="font-semibold text-slate-900">{supplier}</span>
                  </span>
                  <span className="text-right text-slate-700">
                    {count} {count === 1 ? 'item' : 'items'}
                    {!minItemsCheck(count, minByName.get(supplier) ?? null).ok ? (
                      <span className="block text-sm font-semibold text-amber-800">
                        Reminder: minimum is {minByName.get(supplier)} items
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <FinishPanel sessionId={session.id} notCounted={notCounted} />
      </main>
    </>
  );
}
