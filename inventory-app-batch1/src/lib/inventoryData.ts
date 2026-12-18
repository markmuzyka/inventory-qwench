import 'server-only';
import { db } from '@/lib/supabase';
import { DEFAULT_TIMEZONE } from '@/lib/dates';
import type { SessionItem } from '@/lib/grouping';
import type { InventoryKind } from '@/lib/inventoryKind';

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
      'id, position, list_supplier_name, category_name, product_name, unit, in_stock, order_qty, order_supplier_name, note',
    )
    .eq('session_id', sessionId)
    .order('position', { ascending: true })
    .limit(2000);
  if (error) throw new Error(`Reading the inventory items failed: ${error.message || error.code || 'unknown'}`);
  return (data ?? []) as SessionItem[];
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
