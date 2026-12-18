import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import ParHints from '@/components/ParHints';
import { requireEmployee } from '@/lib/auth/session';
import { formatDateOnly, formatWhen } from '@/lib/dates';
import { getTimeZone } from '@/lib/inventoryData';
import { cutoffMinutes, cutoffNote, formatDuration, localNow, minItemsCheck, weekdayName } from '@/lib/orderRules';
import { getParHints, listRecentOrders, listSupplierRules, type OrderRow, type ParHint } from '@/lib/ordersData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';

export const dynamic = 'force-dynamic';

export default async function OrdersPage() {
  await requireEmployee();

  let loaded: Awaited<ReturnType<typeof listRecentOrders>> | null = null;
  let rules: Awaited<ReturnType<typeof listSupplierRules>> = [];
  let timeZone = 'America/Los_Angeles';
  let problem: string | null = null;
  try {
    [loaded, rules, timeZone] = await Promise.all([listRecentOrders(), listSupplierRules(), getTimeZone()]);
  } catch (error) {
    console.error('Orders page failed:', error);
    problem = 'The orders could not be loaded. Please try again.';
  }

  const now = localNow(timeZone);
  const rulesByName = new Map(rules.map((r) => [r.name, r]));
  const sessions = loaded?.sessions ?? [];
  const orders = loaded?.orders ?? [];

  // Par level hints only for the newest inventory (the one being ordered now).
  const latest = sessions[0];
  const latestHints: ParHint[] = latest ? await getParHints(latest.id) : [];

  // Omar reminder: drafts that are still waiting
  const omarRules = rulesByName.get('Omar');
  const omarCutoff = cutoffMinutes(omarRules?.cutoff_time);
  const omarDrafts = orders.filter((o) => o.supplier_name === 'Omar' && o.status === 'draft');
  const omarToday = omarDrafts.find((o) => o.delivery_day === now.weekday);
  const omarNote = omarToday ? cutoffNote(omarToday.delivery_day, now, omarCutoff) : null;

  function sortOrders(list: (OrderRow & { line_count: number; item_total: number })[]) {
    return [...list].sort((a, b) => {
      const sa = SUPPLIER_ORDER.indexOf(a.supplier_name);
      const sb = SUPPLIER_ORDER.indexOf(b.supplier_name);
      if (sa !== sb) return (sa === -1 ? 99 : sa) - (sb === -1 ? 99 : sb);
      return (a.delivery_day ?? 0) - (b.delivery_day ?? 0);
    });
  }

  return (
    <>
      <AppHeader title="Order Summary" subtitle="What to order from each supplier" backHref="/" />
      <main className="mx-auto max-w-3xl space-y-6 px-5 py-6">
        {problem ? (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
            {problem}
          </p>
        ) : null}

        {omarNote && omarNote.kind === 'today-open' ? (
          <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 font-semibold text-amber-900">
            Omar delivery is today. Send the order list to the Manager before {omarNote.clock}.{' '}
            {formatDuration(omarNote.minutesLeft)} left.
          </p>
        ) : null}
        {omarNote && omarNote.kind === 'today-passed' ? (
          <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 font-semibold text-red-800">
            The {omarNote.clock} cut-off for today&apos;s Omar delivery has passed.
          </p>
        ) : null}

        <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" open>
          <summary className="cursor-pointer text-lg font-bold text-navy">How this page works</summary>
          <ol className="mt-3 space-y-2 text-slate-900">
            <li><b>1.</b> An employee finishes the inventory. One card per supplier appears here.</li>
            <li><b>2.</b> The Manager taps a card, checks the items and quantities, and chooses the delivery day if asked.</li>
            <li><b>3.</b> The Manager taps <b>Mark as ready</b>, then <b>Copy list</b> or Print and sends it to the supplier.</li>
          </ol>
          <p className="mt-3 text-sm text-slate-700">
            <b>Needs review</b> = waiting for the Manager. <b>✓ Ready</b> = checked and final.
          </p>
        </details>

        {!problem && sessions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <p className="text-lg font-semibold text-navy">No orders yet.</p>
            <p className="mt-2 text-slate-600">Orders appear here after an inventory is finished.</p>
            <Link href="/inventory/new" className="mt-4 inline-block font-bold text-navy underline">
              Start Weekly Inventory
            </Link>
          </div>
        ) : null}

        {sessions.map((session) => {
          const list = sortOrders(orders.filter((o) => o.session_id === session.id));
          return (
            <section key={session.id} className="space-y-3">
              <div>
                <h2 className="text-lg font-bold text-navy">
                  {session.kind === 'omar' ? 'Omar count' : 'Inventory'} of {formatDateOnly(session.session_date)}
                </h2>
                <p className="text-sm text-slate-600">
                  {session.employee_name}
                  {session.completed_at ? ` · finished ${formatWhen(session.completed_at, timeZone)}` : ''}
                </p>
              </div>

              {list.length === 0 ? (
                <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">Nothing was ordered in this inventory.</p>
              ) : (
                list.map((order) => {
                  const palette = supplierPalette(order.supplier_name);
                  const supplierRules = rulesByName.get(order.supplier_name);
                  const check = minItemsCheck(order.item_total, supplierRules?.min_items ?? null);
                  const needsDay = supplierRules?.order_frequency === 'delivery_days' && order.delivery_day === null;
                  const ready = order.status === 'ready';
                  return (
                    <Link
                      key={order.id}
                      href={`/orders/${order.id}`}
                      className="block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm active:opacity-90"
                    >
                      <div
                        className="flex items-center justify-between gap-3 px-5 py-3 text-white"
                        style={{ backgroundColor: palette.h }}
                      >
                        <span className="text-lg font-bold">
                          {order.supplier_name}
                          {order.delivery_day ? ` · ${weekdayName(order.delivery_day)}` : ''}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${
                            ready ? 'bg-white text-green-800' : 'bg-white/20 text-white'
                          }`}
                        >
                          {ready ? '✓ Ready' : 'Needs review'}
                        </span>
                      </div>
                      <div className="px-5 py-3">
                        <p className="text-base font-semibold text-slate-900">
                          {order.item_total} {order.item_total === 1 ? 'item' : 'items'}
                          {order.line_count !== order.item_total ? (
                            <span className="font-normal text-slate-600">
                              {' '}
                              ({order.line_count} {order.line_count === 1 ? 'product' : 'products'})
                            </span>
                          ) : null}
                        </p>
                        {!ready && !check.ok ? (
                          <p className="mt-1 text-sm font-semibold text-amber-800">
                            Reminder: minimum is {supplierRules?.min_items} items ({check.missing} more).
                          </p>
                        ) : null}
                        {!ready && !needsDay ? (
                          <p className="mt-1 text-sm font-semibold text-slate-600">Waiting for the Manager to check and mark as ready.</p>
                        ) : null}
                        {!ready && needsDay ? (
                          <p className="mt-1 text-sm font-semibold text-amber-800">Choose the delivery day.</p>
                        ) : null}
                      </div>
                    </Link>
                  );
                })
              )}
              {session.id === latest?.id ? <ParHints hints={latestHints} showSupplier /> : null}
            </section>
          );
        })}
      </main>
    </>
  );
}
