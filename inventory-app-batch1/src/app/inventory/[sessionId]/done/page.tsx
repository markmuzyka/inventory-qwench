import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import { requireEmployee } from '@/lib/auth/session';
import { getSession } from '@/lib/inventoryData';
import { listSessionOrders } from '@/lib/reportsData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';
import { kindTitle } from '@/lib/inventoryKind';

export const dynamic = 'force-dynamic';

// Shown right after "Yes, finish": says clearly what happened and who does what next.
export default async function DonePage({ params }: { params: { sessionId: string } }) {
  await requireEmployee();
  if (!isUuid(params.sessionId)) notFound();
  const session = await getSession(params.sessionId);
  if (!session) notFound();
  if (session.status !== 'completed') redirect(`/inventory/${session.id}`);

  const orders = (await listSessionOrders(session.id).catch(() => [])).sort(
    (a, b) => SUPPLIER_ORDER.indexOf(a.supplier_name) - SUPPLIER_ORDER.indexOf(b.supplier_name),
  );

  return (
    <>
      <AppHeader title={`${kindTitle(session.kind)} finished`} subtitle={session.employee_name} />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        <div className="rounded-2xl bg-green-50 p-6 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-600 text-4xl font-bold text-white">
            ✓
          </div>
          <h2 className="mt-3 text-2xl font-bold text-green-900">Done. Your part is finished.</h2>
          <p className="mt-1 text-green-900">The count is saved and locked. The orders are ready for the Manager to check.</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-navy">What happens next</h2>
          <ol className="mt-3 space-y-3">
            <li className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-600 font-bold text-white">1</span>
              <span className="text-slate-900">
                <b>Employee (you):</b> counted the stock and wrote the order quantities. Nothing more to do.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy font-bold text-white">2</span>
              <span className="text-slate-900">
                <b>Manager:</b> opens <b>Order Summary</b>, checks each supplier&apos;s list, chooses the delivery day if it asks for one,
                and taps <b>Mark as ready</b>.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy font-bold text-white">3</span>
              <span className="text-slate-900">
                <b>Manager:</b> taps <b>Copy list</b> (or Print) and sends it to the supplier.
              </span>
            </li>
          </ol>
          <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            Tell the Manager that the inventory is finished. The app does not send a message by itself.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h2 className="px-5 py-3 text-lg font-bold text-navy">Orders prepared for the Manager</h2>
          {orders.length === 0 ? (
            <p className="border-t border-slate-100 px-5 py-4 text-slate-600">
              Nothing was ordered in this inventory, so there are no orders to check.
            </p>
          ) : (
            <ul>
              {orders.map((o) => (
                <li key={o.id} className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
                  <span>
                    <span
                      className="mr-2 inline-block h-3 w-3 rounded-full align-middle"
                      style={{ backgroundColor: supplierPalette(o.supplier_name).h }}
                    />
                    <span className="font-semibold text-slate-900">{o.supplier_name}</span>
                  </span>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-900">Waiting for the Manager</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Link href="/orders" className="block rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white shadow-sm">
          Open Order Summary
        </Link>
        <Link href="/" className="block text-center font-semibold text-navy underline">
          Back to home
        </Link>
      </main>
    </>
  );
}
