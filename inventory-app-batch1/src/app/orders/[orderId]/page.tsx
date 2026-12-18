import Link from 'next/link';
import { notFound } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import OrderEditor, { type EditorRow } from '@/components/OrderEditor';
import ParHints from '@/components/ParHints';
import { requireEmployee } from '@/lib/auth/session';
import { formatDateOnly, formatWhen } from '@/lib/dates';
import {
  cutoffMinutes,
  cutoffNote,
  daysUntilWeekday,
  formatDuration,
  localNow,
  nextDeliveryDay,
  weekdayName,
} from '@/lib/orderRules';
import { getOrder, getOrderItems, getOrderSession, getParHints, getSiblingOrders, getSupplierRules } from '@/lib/ordersData';
import { getTimeZone } from '@/lib/inventoryData';
import { supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function OrderPage({ params }: { params: { orderId: string } }) {
  await requireEmployee();
  if (!isUuid(params.orderId)) notFound();

  const order = await getOrder(params.orderId);
  if (!order) notFound();

  const [items, rules, session, siblings, timeZone, parHints] = await Promise.all([
    getOrderItems(order.id),
    getSupplierRules(order.supplier_id, order.supplier_name),
    getOrderSession(order.session_id),
    getSiblingOrders(order.session_id, order.supplier_name),
    getTimeZone(),
    getParHints(order.session_id, { id: order.supplier_id, name: order.supplier_name }),
  ]);

  const palette = supplierPalette(order.supplier_name);
  const ready = order.status === 'ready';
  const now = localNow(timeZone);
  const cutoff = cutoffMinutes(rules?.cutoff_time);
  const deliveryDays = rules?.order_frequency === 'delivery_days' ? (rules.delivery_days ?? []).map(Number) : null;

  const suggested = deliveryDays ? nextDeliveryDay(deliveryDays, now, cutoff) : null;
  const dayChoices = deliveryDays
    ? deliveryDays.map((day) => ({
        day,
        label: weekdayName(day),
        suggested: suggested?.day === day,
        usedBy: siblings.find((s) => s.id !== order.id && s.delivery_day === day)?.id ?? null,
      }))
    : null;

  const deliveryLabel = order.delivery_day ? weekdayName(order.delivery_day) : null;
  const note = !ready && deliveryDays ? cutoffNote(order.delivery_day, now, cutoff) : null;

  const rows: EditorRow[] = items.map((item) => ({
    id: item.id,
    category: item.category_name,
    name: item.product_name,
    unit: item.unit,
    stock: item.current_stock === null ? null : Number(item.current_stock),
    qty: Number(item.order_qty),
    note: item.note ?? null,
  }));

  const inventoryLabel = session
    ? `Inventory of ${formatDateOnly(session.session_date)} (${session.employee_name})`
    : 'Inventory';

  // Sysco-style "due before" reminders
  const dueDay = rules?.due_before_weekday ?? null;
  const prepDay = rules?.preferred_prep_weekday ?? null;
  const dueDays = dueDay ? daysUntilWeekday(now, dueDay) : null;

  const otherDays = siblings.filter((s) => s.id !== order.id).sort((a, b) => (a.delivery_day ?? 0) - (b.delivery_day ?? 0));

  return (
    <>
      <AppHeader
        title={`${order.supplier_name} order`}
        subtitle={deliveryLabel ? `Delivery ${deliveryLabel}` : session ? inventoryLabel : undefined}
        backHref="/orders"
        color={palette.h}
      />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${
              ready ? 'bg-green-600 text-white' : 'bg-amber-100 text-amber-900'
            }`}
          >
            {ready ? '✓ Ready' : 'Draft'}
          </span>
          <span className="text-sm text-slate-600">
            {ready && order.ready_at ? `Marked ready ${formatWhen(order.ready_at, timeZone)}. ` : ''}
            {inventoryLabel}
          </span>
        </div>

        {ready ? (
          <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-800">
            This order is ready and locked. It cannot be changed.
          </p>
        ) : null}

        {note ? (
          note.kind === 'today-open' ? (
            <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 font-semibold text-amber-900">
              Delivery is today. Send this list to the Manager before {note.clock}. {formatDuration(note.minutesLeft)} left.
            </p>
          ) : note.kind === 'today-passed' ? (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 font-semibold text-red-800">
              The {note.clock} cut-off for today has passed. Choose the next delivery day.
            </p>
          ) : (
            <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 font-semibold text-amber-900">
              Reminder: send this list to the Manager before {note.clock}.
            </p>
          )
        ) : null}

        {!ready && dueDay ? (
          <p role="status" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-800">
            This list must be ready before {weekdayName(dueDay)}
            {dueDays === 0 ? ' (that is today)' : dueDays === 1 ? ' (tomorrow)' : dueDays !== null ? ` (in ${dueDays} days)` : ''}.
            {prepDay && prepDay === now.weekday ? ' Today is the best day to prepare it.' : ''}
            {prepDay && prepDay !== now.weekday ? ` The best day to prepare it is ${weekdayName(prepDay)}.` : ''}
          </p>
        ) : null}

        {otherDays.length > 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm font-semibold text-slate-600">Other orders from this inventory</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {otherDays.map((s) => (
                <Link
                  key={s.id}
                  href={`/orders/${s.id}`}
                  className="rounded-full border border-slate-300 px-4 py-2 text-sm font-bold text-navy"
                >
                  {s.delivery_day ? weekdayName(s.delivery_day) : 'No day'} · {s.status === 'ready' ? 'Ready' : 'Draft'}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        <OrderEditor
          orderId={order.id}
          supplierName={order.supplier_name}
          ready={ready}
          rows={rows}
          palette={palette}
          dayChoices={dayChoices}
          deliveryDay={order.delivery_day}
          deliveryLabel={deliveryLabel}
          minItems={rules?.min_items ?? null}
          inventoryLabel={inventoryLabel}
        />

        <ParHints hints={parHints} />
      </main>
    </>
  );
}
