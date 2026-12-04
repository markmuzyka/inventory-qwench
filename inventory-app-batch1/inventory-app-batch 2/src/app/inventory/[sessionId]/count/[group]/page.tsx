import Link from 'next/link';
import { notFound } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import CountList, { type CountRow } from '@/components/CountList';
import { requireEmployee } from '@/lib/auth/session';
import { buildGroups, groupLabel } from '@/lib/grouping';
import { getItems, getSession } from '@/lib/inventoryData';
import { formatQuantity } from '@/lib/quantity';
import { supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function CountPage({ params }: { params: { sessionId: string; group: string } }) {
  await requireEmployee();
  if (!isUuid(params.sessionId) || !/^\d{1,4}$/.test(params.group)) notFound();

  const [session, items] = await Promise.all([getSession(params.sessionId), getItems(params.sessionId)]);
  if (!session) notFound();

  const groups = buildGroups(items);
  const index = Number(params.group);
  const group = groups[index];
  if (!group) notFound();

  const palette = supplierPalette(group.supplier);
  const finished = session.status === 'completed';
  const previous = groups[index - 1];
  const next = groups[index + 1];
  const base = `/inventory/${session.id}`;

  const rows: CountRow[] = group.items.map((item) => ({
    id: item.id,
    name: item.product_name,
    unit: item.unit,
    inStock: formatQuantity(item.in_stock),
    order: formatQuantity(item.order_qty),
    orderFrom: item.order_supplier_name !== item.list_supplier_name ? item.order_supplier_name : null,
  }));

  return (
    <>
      <AppHeader
        title={groupLabel(group)}
        subtitle={`${group.supplier} · ${index + 1} of ${groups.length}`}
        backHref={base}
        color={palette.h}
      />
      <main className="mx-auto max-w-3xl pb-8">
        <CountList sessionId={session.id} rows={rows} palette={palette} readOnly={finished} />

        <nav className="mt-6 grid grid-cols-2 gap-3 px-5">
          {previous ? (
            <Link
              href={`${base}/count/${previous.index}`}
              className="rounded-2xl border border-slate-300 bg-white px-4 py-4 text-center text-base font-semibold text-slate-800"
            >
              ‹ {groupLabel(previous)}
            </Link>
          ) : (
            <Link
              href={base}
              className="rounded-2xl border border-slate-300 bg-white px-4 py-4 text-center text-base font-semibold text-slate-800"
            >
              ‹ Overview
            </Link>
          )}
          {next ? (
            <Link
              href={`${base}/count/${next.index}`}
              className="rounded-2xl px-4 py-4 text-center text-base font-bold text-white"
              style={{ backgroundColor: supplierPalette(next.supplier).h }}
            >
              {groupLabel(next)} ›
            </Link>
          ) : (
            <Link
              href={finished ? base : `${base}/review`}
              className="rounded-2xl bg-navy px-4 py-4 text-center text-base font-bold text-white"
            >
              {finished ? 'Overview ›' : 'Review ›'}
            </Link>
          )}
        </nav>
      </main>
    </>
  );
}
