import 'server-only';
import { db } from '@/lib/supabase';
import { totalOrderQty } from '@/lib/orderRules';

export type OrderStatus = 'draft' | 'ready';

export type OrderRow = {
  id: string;
  session_id: string;
  supplier_id: string | null;
  supplier_name: string;
  delivery_day: number | null;
  status: OrderStatus;
  notes: string | null;
  created_at: string;
  ready_at: string | null;
};

export type OrderItemRow = {
  id: string;
  category_name: string | null;
  product_name: string;
  unit: string | null;
  current_stock: number | null;
  order_qty: number;
  note: string | null;
};

export type SupplierRules = {
  id: string;
  name: string;
  order_frequency: string | null;
  delivery_days: number[] | null;
  cutoff_time: string | null;
  min_items: number | null;
  due_before_weekday: number | null;
  preferred_prep_weekday: number | null;
  reminder_text: string | null;
};

export type OrderSession = {
  id: string;
  employee_name: string;
  session_date: string;
  completed_at: string | null;
  kind: 'weekly' | 'omar';
};

const ORDER_SESSION_COLUMNS = 'id, employee_name, session_date, completed_at, kind';

const ORDER_COLUMNS = 'id, session_id, supplier_id, supplier_name, delivery_day, status, notes, created_at, ready_at';

function fail(what: string, error: { message?: string; code?: string }): never {
  throw new Error(`${what} failed: ${error.message || error.code || 'unknown'}`);
}

export async function getOrder(id: string): Promise<OrderRow | null> {
  const { data, error } = await db().from('supplier_orders').select(ORDER_COLUMNS).eq('id', id).maybeSingle();
  if (error) fail('Reading the order', error);
  return (data as OrderRow | null) ?? null;
}

export async function getOrderItems(orderId: string): Promise<OrderItemRow[]> {
  const { data, error } = await db()
    .from('supplier_order_items')
    .select('id, category_name, product_name, unit, current_stock, order_qty, note, session_item_id, inventory_session_items(position)')
    .eq('order_id', orderId)
    .limit(1000);
  if (error) fail('Reading the order items', error);
  const rows = (data ?? []) as unknown as (OrderItemRow & {
    inventory_session_items: { position: number } | { position: number }[] | null;
  })[];
  const pos = (r: (typeof rows)[number]) => {
    const rel = r.inventory_session_items;
    const p = Array.isArray(rel) ? rel[0]?.position : rel?.position;
    return p ?? 1_000_000;
  };
  // Same order as the paper list.
  return rows.sort((a, b) => pos(a) - pos(b)).map(({ inventory_session_items: _ignored, ...rest }) => rest as OrderItemRow);
}

export async function getSupplierRules(supplierId: string | null, supplierName: string): Promise<SupplierRules | null> {
  const query = db()
    .from('suppliers')
    .select(
      'id, name, order_frequency, delivery_days, cutoff_time, min_items, due_before_weekday, preferred_prep_weekday, reminder_text',
    );
  const { data, error } = supplierId
    ? await query.eq('id', supplierId).maybeSingle()
    : await query.eq('name', supplierName).maybeSingle();
  if (error) fail('Reading the supplier', error);
  return (data as SupplierRules | null) ?? null;
}

export async function getOrderSession(sessionId: string): Promise<OrderSession | null> {
  const { data, error } = await db()
    .from('inventory_sessions')
    .select(ORDER_SESSION_COLUMNS)
    .eq('id', sessionId)
    .maybeSingle();
  if (error) fail('Reading the inventory', error);
  return (data as OrderSession | null) ?? null;
}

// Orders of the most recent finished inventories (newest first): the last
// weekly inventories and the last Omar counts. Omar is counted 3 times a week,
// so taking the newest few of any kind would push the weekly orders away.
export async function listRecentOrders(): Promise<{
  sessions: OrderSession[];
  orders: (OrderRow & { line_count: number; item_total: number })[];
}> {
  const client = db();
  const recent = (kind: OrderSession['kind'], limit: number) =>
    client
      .from('inventory_sessions')
      .select(ORDER_SESSION_COLUMNS)
      .eq('status', 'completed')
      .eq('kind', kind)
      .order('completed_at', { ascending: false })
      .limit(limit);
  const [weekly, omar] = await Promise.all([recent('weekly', 2), recent('omar', 3)]);
  if (weekly.error) fail('Reading the inventories', weekly.error);
  if (omar.error) fail('Reading the inventories', omar.error);
  const sessions = ([...(weekly.data ?? []), ...(omar.data ?? [])] as OrderSession[]).sort((a, b) =>
    (b.completed_at ?? '').localeCompare(a.completed_at ?? ''),
  );
  if (sessions.length === 0) return { sessions, orders: [] };

  const ordersResult = await client
    .from('supplier_orders')
    .select(`${ORDER_COLUMNS}, supplier_order_items(order_qty)`)
    .in(
      'session_id',
      sessions.map((s) => s.id),
    )
    .limit(200);
  if (ordersResult.error) fail('Reading the orders', ordersResult.error);

  const orders = ((ordersResult.data ?? []) as unknown as (OrderRow & {
    supplier_order_items: { order_qty: number | string | null }[] | null;
  })[]).map(({ supplier_order_items, ...rest }) => ({
    ...(rest as OrderRow),
    line_count: supplier_order_items?.length ?? 0,
    item_total: totalOrderQty((supplier_order_items ?? []).map((i) => i.order_qty)),
  }));
  return { sessions, orders };
}

export async function countDraftOrders(): Promise<{ total: number; omar: number }> {
  const { data, error } = await db().from('supplier_orders').select('supplier_name').eq('status', 'draft').limit(200);
  if (error) fail('Counting the orders', error);
  const rows = (data ?? []) as { supplier_name: string }[];
  return { total: rows.length, omar: rows.filter((r) => r.supplier_name === 'Omar').length };
}

export async function listSupplierRules(): Promise<SupplierRules[]> {
  const { data, error } = await db()
    .from('suppliers')
    .select(
      'id, name, order_frequency, delivery_days, cutoff_time, min_items, due_before_weekday, preferred_prep_weekday, reminder_text',
    )
    .limit(50);
  if (error) fail('Reading the suppliers', error);
  return (data ?? []) as SupplierRules[];
}

// Other orders of the same finished inventory for the same supplier (Omar: one per day).
export async function getSiblingOrders(sessionId: string, supplierName: string): Promise<OrderRow[]> {
  const { data, error } = await db()
    .from('supplier_orders')
    .select(ORDER_COLUMNS)
    .eq('session_id', sessionId)
    .eq('supplier_name', supplierName)
    .limit(20);
  if (error) fail('Reading the orders', error);
  return (data ?? []) as OrderRow[];
}

export type ParHint = {
  supplierName: string;
  productName: string;
  unit: string | null;
  inStock: number;
  parLevel: number;
};

// Items of this inventory (optionally: of one supplier) whose count is at or below the
// product's par level but that are not in any order of the inventory.
// Shown as a quiet "worth a check" hint. Never breaks the page: if the
// par_level column is missing (migration 004 not run yet) it returns [].
export async function getParHints(
  sessionId: string,
  supplier?: { id: string | null; name: string },
): Promise<ParHint[]> {
  try {
    const client = db();
    let itemsQuery = client
      .from('inventory_session_items')
      .select('id, product_name, unit, in_stock, position, order_supplier_name, products(par_level)')
      .eq('session_id', sessionId)
      .not('in_stock', 'is', null)
      .limit(1000);
    if (supplier) {
      itemsQuery = supplier.id
        ? itemsQuery.eq('order_supplier_id', supplier.id)
        : itemsQuery.eq('order_supplier_name', supplier.name);
    }

    const [itemsResult, ordersResult] = await Promise.all([
      itemsQuery,
      client.from('supplier_orders').select('supplier_order_items(session_item_id)').eq('session_id', sessionId).limit(200),
    ]);
    if (itemsResult.error) throw itemsResult.error;
    if (ordersResult.error) throw ordersResult.error;

    const ordered = new Set<string>();
    for (const order of (ordersResult.data ?? []) as unknown as { supplier_order_items: { session_item_id: string | null }[] | null }[]) {
      for (const line of order.supplier_order_items ?? []) if (line.session_item_id) ordered.add(line.session_item_id);
    }

    type Row = {
      id: string;
      product_name: string;
      unit: string | null;
      in_stock: number | string | null;
      position: number;
      order_supplier_name: string;
      products: { par_level: number | string | null } | { par_level: number | string | null }[] | null;
    };
    return ((itemsResult.data ?? []) as unknown as Row[])
      .map((row) => {
        const rel = Array.isArray(row.products) ? row.products[0] : row.products;
        const par = rel?.par_level === null || rel?.par_level === undefined ? null : Number(rel.par_level);
        return { row, par, stock: Number(row.in_stock) };
      })
      .filter(
        ({ row, par, stock }) =>
          par !== null && !Number.isNaN(par) && !Number.isNaN(stock) && stock <= par && !ordered.has(row.id),
      )
      .sort((a, b) => a.row.position - b.row.position)
      .map(({ row, par, stock }) => ({
        supplierName: row.order_supplier_name,
        productName: row.product_name,
        unit: row.unit,
        inStock: stock,
        parLevel: par as number,
      }));
  } catch (error) {
    console.error('Reading par level hints failed:', error);
    return [];
  }
}
