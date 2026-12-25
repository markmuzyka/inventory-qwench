import { notFound } from 'next/navigation';
import InventoryApp, { type GroupData } from '@/components/InventoryApp';
import { requireEmployee } from '@/lib/auth/session';
import { formatDateOnly, formatShortDate } from '@/lib/dates';
import { buildGroups, groupLabel } from '@/lib/grouping';
import { getActiveEmployees, getItems, getLastCounts, getSession } from '@/lib/inventoryData';
import type { LastCount } from '@/lib/lastCounts';
import { formatQuantity } from '@/lib/quantity';
import { supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

// The overview and all the category screens are one page: the numbers are
// loaded once and moving between categories happens in the browser.
export default async function InventoryPage({
  params,
  searchParams,
}: {
  params: { sessionId: string };
  searchParams: { g?: string | string[] };
}) {
  const access = await requireEmployee();
  if (!isUuid(params.sessionId)) notFound();

  const [session, items] = await Promise.all([getSession(params.sessionId), getItems(params.sessionId)]);
  if (!session) notFound();

  // The names for "Change employee" and the last counts for the swipe.
  // Without them the count itself still works.
  const [employees, lastCounts] =
    session.status === 'completed'
      ? [[], new Map<string, LastCount>()]
      : await Promise.all([
          getActiveEmployees().catch((error) => {
            console.error('Reading the employees failed:', error);
            return [];
          }),
          getLastCounts(session.kind).catch((error) => {
            console.error('Reading the last counts failed:', error);
            return new Map<string, LastCount>();
          }),
        ]);

  const groups: GroupData[] = buildGroups(items).map((group) => ({
    index: group.index,
    supplier: group.supplier,
    label: groupLabel(group),
    palette: supplierPalette(group.supplier),
    rows: group.items.map((item) => {
      const last = item.product_id ? lastCounts.get(item.product_id) : undefined;
      return {
        id: item.id,
        name: item.product_name,
        unit: item.unit,
        inStock: formatQuantity(item.in_stock),
        order: formatQuantity(item.order_qty),
        note: item.note ?? '',
        orderFrom: item.order_supplier_name !== item.list_supplier_name ? item.order_supplier_name : null,
        last: last ? { inStock: formatQuantity(last.inStock), date: formatShortDate(last.date) } : null,
      };
    }),
  }));

  const raw = Array.isArray(searchParams.g) ? searchParams.g[0] : searchParams.g;
  const parsed = raw !== undefined && /^\d{1,4}$/.test(raw) ? Number(raw) : null;

  return (
    <InventoryApp
      sessionId={session.id}
      finished={session.status === 'completed'}
      kind={session.kind}
      isAdmin={access.admin}
      dateLabel={formatDateOnly(session.session_date)}
      employeeName={session.employee_name}
      employees={employees}
      groups={groups}
      initialGroup={parsed !== null && parsed < groups.length ? parsed : null}
    />
  );
}
