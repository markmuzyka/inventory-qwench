import 'server-only';
import { db } from '@/lib/supabase';
import { DEFAULT_TIMEZONE } from '@/lib/dates';
import type { SessionItem } from '@/lib/grouping';
import type { InventoryKind } from '@/lib/inventoryKind';
import { pickLastCounts, type FinishedCount, type LastCount } from '@/lib/lastCounts';

export type SessionRow = {
  id: string;
  employee_name: string;
  status: 'in_progress' | 'completed';
  session_date: string;
  started_at: string;
  completed_at: string | null;
  kind: InventoryKind;
};

const SESSION_COLUMNS = 'id, employee_name, status, session_date, started_at, completed_at, kind';

export async function getSession(id: string): Promise<SessionRow | null> {
  const { data, error } = await db()
    .from('inventory_sessions')
    .select(SESSION_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Reading the inventory failed: ${error.message || error.code || 'unknown'}`);
  return (data as SessionRow | null) ?? null;
}

// The unfinished inventory of one kind (one weekly and one Omar count can be open together).
export async function getOpenSession(kind: InventoryKind): Promise<SessionRow | null> {
  const { data, error } = await db()
    .from('inventory_sessions')
    .select(SESSION_COLUMNS)
    .eq('status', 'in_progress')
    .eq('kind', kind)
    .order('started_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(`Reading the open inventory failed: ${error.message || error.code || 'unknown'}`);
  return ((data ?? [])[0] as SessionRow | undefined) ?? null;
}

export async function getItems(sessionId: string): Promise<SessionItem[]> {
  const { data, error } = await db()
    .from('inventory_session_items')
    .select(
      'id, product_id, position, list_supplier_name, category_name, product_name, unit, in_stock, order_qty, order_supplier_name, note',
    )
    .eq('session_id', sessionId)
    .order('position', { ascending: true })
    .limit(2000);
  if (error) throw new Error(`Reading the inventory items failed: ${error.message || error.code || 'unknown'}`);
  return (data ?? []) as SessionItem[];
}

// How many finished reports to look back for the last count of a product.
const LOOK_BACK = 5;

// The last count of every product, from the finished reports of this kind.
// An Omar count looks at all reports, because the weekly reports from before
// Omar had its own count hold Omar items too.
export async function getLastCounts(kind: InventoryKind): Promise<Map<string, LastCount>> {
  const client = db();
  let query = client.from('inventory_sessions').select('id, session_date').eq('status', 'completed');
  if (kind === 'weekly') query = query.eq('kind', kind);
  const { data: sessions, error } = await query
    .order('session_date', { ascending: false })
    .order('completed_at', { ascending: false })
    .limit(LOOK_BACK);
  if (error) throw new Error(`Reading the last reports failed: ${error.message || error.code || 'unknown'}`);

  // One request per report: together they could pass Supabase's 1000-row limit.
  const reports = await Promise.all(
    ((sessions ?? []) as { id: string; session_date: string }[]).map(async (session): Promise<FinishedCount> => {
      const items = await client
        .from('inventory_session_items')
        .select('product_id, in_stock')
        .eq('session_id', session.id)
        .not('in_stock', 'is', null)
        .limit(1000);
      if (items.error) {
        throw new Error(`Reading the last counts failed: ${items.error.message || items.error.code || 'unknown'}`);
      }
      return { session_date: session.session_date, items: (items.data ?? []) as FinishedCount['items'] };
    }),
  );
  return pickLastCounts(reports);
}

export async function getActiveEmployees(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await db()
    .from('employees')
    .select('id, name')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (error) throw new Error(`Reading the employees failed: ${error.message || error.code || 'unknown'}`);
  return (data ?? []) as { id: string; name: string }[];
}

export async function getTimeZone(): Promise<string> {
  const { data } = await db().from('app_settings').select('value').eq('key', 'business_timezone').maybeSingle();
  return (data?.value as string | undefined) ?? DEFAULT_TIMEZONE;
}
