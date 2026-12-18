import 'server-only';
import { db } from '@/lib/supabase';
import { env } from '@/lib/env';

function fail(what: string, error: { message?: string; code?: string }): never {
  throw new Error(`${what} failed: ${error.message || error.code || 'unknown'}`);
}

export type Employee = { id: string; name: string; is_active: boolean };
export type Supplier = {
  id: string;
  name: string;
  sort_order: number;
  order_frequency: string | null;
  delivery_days: number[] | null;
  cutoff_time: string | null;
  min_items: number | null;
  due_before_weekday: number | null;
  preferred_prep_weekday: number | null;
  reminder_text: string | null;
};
export type Category = { id: string; supplier_id: string; name: string; sort_order: number };
export type Product = {
  id: string;
  category_id: string | null;
  list_supplier_id: string;
  order_supplier_id: string;
  name: string;
  unit: string | null;
  sort_order: number;
  is_active: boolean;
};

const SUPPLIER_COLUMNS =
  'id, name, sort_order, order_frequency, delivery_days, cutoff_time, min_items, due_before_weekday, preferred_prep_weekday, reminder_text';

export async function listAllEmployees(): Promise<Employee[]> {
  const { data, error } = await db().from('employees').select('id, name, is_active').order('name').limit(500);
  if (error) fail('Reading the employees', error);
  return (data ?? []) as Employee[];
}

export async function listAllSuppliers(): Promise<Supplier[]> {
  const { data, error } = await db().from('suppliers').select(SUPPLIER_COLUMNS).order('sort_order').limit(50);
  if (error) fail('Reading the suppliers', error);
  return (data ?? []) as Supplier[];
}

export async function getSupplierById(id: string): Promise<Supplier | null> {
  const { data, error } = await db().from('suppliers').select(SUPPLIER_COLUMNS).eq('id', id).maybeSingle();
  if (error) fail('Reading the supplier', error);
  return (data as Supplier | null) ?? null;
}

export async function listAllCategories(): Promise<Category[]> {
  const { data, error } = await db()
    .from('categories')
    .select('id, supplier_id, name, sort_order')
    .order('sort_order')
    .limit(500);
  if (error) fail('Reading the categories', error);
  return (data ?? []) as Category[];
}

export async function listAllProducts(): Promise<Product[]> {
  const { data, error } = await db()
    .from('products')
    .select('id, category_id, list_supplier_id, order_supplier_id, name, unit, sort_order, is_active')
    .order('sort_order')
    .limit(3000);
  if (error) fail('Reading the products', error);
  return (data ?? []) as Product[];
}

// Par level of one product. null = not set, or the column does not exist yet
// (migration 004 not run): the admin pages keep working either way.
export async function getProductParLevel(id: string): Promise<number | null> {
  const { data, error } = await db().from('products').select('par_level').eq('id', id).maybeSingle();
  if (error) {
    console.error('Reading the par level failed:', error.message || error.code);
    return null;
  }
  const value = (data as { par_level: number | string | null } | null)?.par_level;
  return value === null || value === undefined ? null : Number(value);
}

// Par levels of all products. On failure returns the reason, so the admin
// page can say exactly what is wrong (column missing vs. another error).
export type ParLevelsResult =
  | { ok: true; levels: Map<string, number> }
  | { ok: false; missingColumn: boolean; detail: string; project: string };

export async function listParLevels(): Promise<ParLevelsResult> {
  const { data, error } = await db().from('products').select('id, par_level').not('par_level', 'is', null).limit(5000);
  if (error) {
    console.error('Reading the par levels failed:', error.code, error.message);
    let project = '';
    try {
      project = new URL(env.supabaseUrl()).hostname.split('.')[0];
    } catch {
      project = '';
    }
    const missingColumn = error.code === '42703' || error.code === 'PGRST204' || /par_level/.test(error.message ?? '');
    return { ok: false, missingColumn, detail: [error.code, error.message].filter(Boolean).join(': '), project };
  }
  const levels = new Map(((data ?? []) as { id: string; par_level: number | string }[]).map((r) => [r.id, Number(r.par_level)]));
  return { ok: true, levels };
}

export async function getProductById(id: string): Promise<Product | null> {
  const { data, error } = await db()
    .from('products')
    .select('id, category_id, list_supplier_id, order_supplier_id, name, unit, sort_order, is_active')
    .eq('id', id)
    .maybeSingle();
  if (error) fail('Reading the product', error);
  return (data as Product | null) ?? null;
}

export type AuditRow = {
  id: number;
  actor: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
};

export const AUDIT_PAGE_SIZE = 40;

export async function listAudit(page: number, entity?: string): Promise<{ rows: AuditRow[]; total: number }> {
  let query = db()
    .from('audit_log')
    .select('id, actor, action, entity, entity_id, details, reason, created_at', { count: 'exact' })
    .order('created_at', { ascending: false });
  if (entity) query = query.eq('entity', entity);
  const start = (Math.max(1, page) - 1) * AUDIT_PAGE_SIZE;
  const { data, error, count } = await query.range(start, start + AUDIT_PAGE_SIZE - 1);
  if (error) fail('Reading the history', error);
  return { rows: (data ?? []) as AuditRow[], total: count ?? 0 };
}
