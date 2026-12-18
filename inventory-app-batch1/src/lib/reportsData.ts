import 'server-only';
import { db } from '@/lib/supabase';

function fail(what: string, error: { message?: string; code?: string }): never {
  throw new Error(`${what} failed: ${error.message || error.code || 'unknown'}`);
}

export type ReportSession = {
  id: string;
  employee_name: string;
  session_date: string;
  completed_at: string | null;
  kind: 'weekly' | 'omar';
};

export type ReportFilters = {
  from?: string; // YYYY-MM-DD
  to?: string;
  employee?: string;
  supplier?: string; // has an order from this supplier
  page: number;
};

export const PAGE_SIZE = 20;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function cleanDate(value: string | undefined): string | undefined {
  return value && DATE.test(value) ? value : undefined;
}

// Search words go into a LIKE pattern: remove the special characters.
export function cleanSearch(value: string | undefined): string {
  return (value ?? '').replace(/[%_\\,()*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

export async function listReportSessions(
  filters: ReportFilters,
): Promise<{ rows: (ReportSession & { ordered_lines: number })[]; total: number }> {
  const client = db();

  let sessionIds: string[] | null = null;
  if (filters.supplier) {
    const { data, error } = await client
      .from('supplier_orders')
      .select('session_id')
      .eq('supplier_name', filters.supplier)
      .limit(2000);
    if (error) fail('Reading the orders', error);
    sessionIds = Array.from(new Set((data ?? []).map((r: { session_id: string }) => r.session_id)));
    if (sessionIds.length === 0) return { rows: [], total: 0 };
  }

  let query = client
    .from('inventory_sessions')
    .select('id, employee_name, session_date, completed_at, kind', { count: 'exact' })
    .eq('status', 'completed')
    .order('session_date', { ascending: false })
    .order('completed_at', { ascending: false });
  if (filters.from) query = query.gte('session_date', filters.from);
  if (filters.to) query = query.lte('session_date', filters.to);
  if (filters.employee) query = query.eq('employee_name', filters.employee);
  if (sessionIds) query = query.in('id', sessionIds);

  const start = (Math.max(1, filters.page) - 1) * PAGE_SIZE;
  const { data, error, count } = await query.range(start, start + PAGE_SIZE - 1);
  if (error) fail('Reading the reports', error);
  const sessions = (data ?? []) as ReportSession[];

  // number of ordered lines per inventory (for a short summary)
  const lines = new Map<string, number>();
  if (sessions.length > 0) {
    const { data: orderRows, error: orderError } = await client
      .from('supplier_orders')
      .select('session_id, supplier_order_items(count)')
      .in(
        'session_id',
        sessions.map((s) => s.id),
      )
      .limit(500);
    if (orderError) fail('Reading the orders', orderError);
    for (const row of (orderRows ?? []) as unknown as {
      session_id: string;
      supplier_order_items: { count: number }[] | null;
    }[]) {
      lines.set(row.session_id, (lines.get(row.session_id) ?? 0) + (row.supplier_order_items?.[0]?.count ?? 0));
    }
  }

  return {
    rows: sessions.map((s) => ({ ...s, ordered_lines: lines.get(s.id) ?? 0 })),
    total: count ?? sessions.length,
  };
}

export async function listEmployeeNames(): Promise<string[]> {
  const { data, error } = await db()
    .from('inventory_sessions')
    .select('employee_name')
    .eq('status', 'completed')
    .limit(1000);
  if (error) fail('Reading the employees', error);
  return Array.from(new Set((data ?? []).map((r: { employee_name: string }) => r.employee_name) as string[])).sort();
}

// Every finished inventory, newest first (for the comparison pickers).
export async function listAllCompleted(): Promise<ReportSession[]> {
  const { data, error } = await db()
    .from('inventory_sessions')
    .select('id, employee_name, session_date, completed_at, kind')
    .eq('status', 'completed')
    .order('session_date', { ascending: false })
    .order('completed_at', { ascending: false })
    .limit(200);
  if (error) fail('Reading the reports', error);
  return (data ?? []) as ReportSession[];
}

export type HistoryRow = {
  session_id: string;
  session_date: string;
  employee_name: string;
  product_name: string;
  list_supplier_name: string;
  category_name: string | null;
  unit: string | null;
  in_stock: number | null;
  order_qty: number | null;
};

// Where did a product appear in finished inventories? (newest first)
export async function searchProductHistory(term: string): Promise<{ rows: HistoryRow[]; truncated: boolean }> {
  const LIMIT = 300;
  const { data, error } = await db()
    .from('inventory_session_items')
    .select(
      'session_id, product_name, list_supplier_name, category_name, unit, in_stock, order_qty, inventory_sessions!inner(session_date, employee_name, status)',
    )
    .ilike('product_name', `%${term}%`)
    .eq('inventory_sessions.status', 'completed')
    .limit(LIMIT + 1);
  if (error) fail('Searching', error);

  type Raw = Omit<HistoryRow, 'session_date' | 'employee_name'> & {
    inventory_sessions: { session_date: string; employee_name: string } | { session_date: string; employee_name: string }[];
  };
  const rows = ((data ?? []) as unknown as Raw[]).map((r) => {
    const s = Array.isArray(r.inventory_sessions) ? r.inventory_sessions[0] : r.inventory_sessions;
    const { inventory_sessions: _drop, ...rest } = r;
    return { ...rest, session_date: s?.session_date ?? '', employee_name: s?.employee_name ?? '' } as HistoryRow;
  });
  rows.sort(
    (a, b) =>
      b.session_date.localeCompare(a.session_date) ||
      a.product_name.localeCompare(b.product_name) ||
      a.list_supplier_name.localeCompare(b.list_supplier_name),
  );
  return { rows: rows.slice(0, LIMIT), truncated: rows.length > LIMIT };
}

export type CompareItem = {
  product_id: string | null;
  position: number;
  list_supplier_name: string;
  category_name: string | null;
  product_name: string;
  unit: string | null;
  in_stock: number | null;
  order_qty: number | null;
};

export async function getCompareItems(sessionId: string): Promise<CompareItem[]> {
  const { data, error } = await db()
    .from('inventory_session_items')
    .select('product_id, position, list_supplier_name, category_name, product_name, unit, in_stock, order_qty')
    .eq('session_id', sessionId)
    .order('position', { ascending: true })
    .limit(2000);
  if (error) fail('Reading the inventory', error);
  return ((data ?? []) as CompareItem[]).map((i) => ({
    ...i,
    in_stock: i.in_stock === null ? null : Number(i.in_stock),
    order_qty: i.order_qty === null ? null : Number(i.order_qty),
  }));
}

export type SessionOrderLink = {
  id: string;
  supplier_name: string;
  delivery_day: number | null;
  status: 'draft' | 'ready';
};

export async function listSessionOrders(sessionId: string): Promise<SessionOrderLink[]> {
  const { data, error } = await db()
    .from('supplier_orders')
    .select('id, supplier_name, delivery_day, status')
    .eq('session_id', sessionId)
    .limit(50);
  if (error) fail('Reading the orders', error);
  return (data ?? []) as SessionOrderLink[];
}
