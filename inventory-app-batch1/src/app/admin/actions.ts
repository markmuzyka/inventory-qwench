'use server';

import { z } from 'zod';
import { assertAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import { writeAudit } from '@/lib/audit';
import { moveInList } from '@/lib/ordering';
import { getProductParLevel } from '@/lib/adminData';
import type { AdminResult } from '@/app/admin/types';

const NOT_ALLOWED: AdminResult = { ok: false, error: 'Only an administrator can do this. Please sign in again.' };
const FAILED: AdminResult = { ok: false, error: 'Could not save. Please try again.' };

async function isAdmin(): Promise<boolean> {
  try {
    await assertAccess('admin');
    return true;
  } catch {
    return false;
  }
}

const uuid = z.string().uuid();
const nameSchema = z.string().trim().min(1, 'Please enter a name.').max(80, 'The name is too long.');
const unitSchema = z.string().trim().max(30, 'The unit is too long.');
// Par level: empty = not set. Same number rules as the counts (up to 2 decimals).
const parLevelSchema = z
  .string()
  .trim()
  .transform((text) => text.replace(',', '.'))
  .refine((text) => text === '' || /^\d{1,7}(\.\d{1,2})?$/.test(text), 'The par level must be a number, for example 3 or 2.5.')
  .transform((text) => (text === '' ? null : Number(text)));

const PAR_MIGRATION_MISSING: AdminResult = {
  ok: false,
  error: 'The par level could not be saved: run db/migrations/004_par_levels.sql in Supabase first.',
};

// Saves the par level on its own, so the rest of the product form keeps
// working even before migration 004 has been run.
async function saveParLevel(id: string, parLevel: number | null): Promise<AdminResult | null> {
  const { error } = await db().from('products').update({ par_level: parLevel }).eq('id', id);
  if (!error) return null;
  console.error('Saving the par level failed:', error.message || error.code);
  return error.code === 'PGRST204' || error.code === '42703' ? PAR_MIGRATION_MISSING : FAILED;
}

function firstError(result: { success: false; error: { issues: { message: string }[] } }): AdminResult {
  return { ok: false, error: result.error.issues[0]?.message ?? 'Invalid data.' };
}

function duplicate(code: string | undefined, what: string): AdminResult | null {
  return code === '23505' ? { ok: false, error: `${what} already exists.` } : null;
}

// ---------------------------------------------------------------- employees

export async function addEmployee(name: string): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return firstError(parsed);
  try {
    const { data, error } = await db().from('employees').insert({ name: parsed.data }).select('id').single();
    if (error) return duplicate(error.code, 'An employee with this name') ?? FAILED;
    await writeAudit({ action: 'employee.add', entity: 'employees', entityId: data?.id, details: { name: parsed.data } });
    return { ok: true };
  } catch (error) {
    console.error('addEmployee failed:', error);
    return FAILED;
  }
}

export async function renameEmployee(id: string, name: string): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsedId = uuid.safeParse(id);
  const parsed = nameSchema.safeParse(name);
  if (!parsedId.success) return { ok: false, error: 'Invalid data.' };
  if (!parsed.success) return firstError(parsed);
  try {
    const client = db();
    const { data: before } = await client.from('employees').select('name').eq('id', id).maybeSingle();
    if (!before) return { ok: false, error: 'This employee was not found.' };
    if (before.name === parsed.data) return { ok: true };
    const { error } = await client.from('employees').update({ name: parsed.data }).eq('id', id);
    if (error) return duplicate(error.code, 'An employee with this name') ?? FAILED;
    await writeAudit({
      action: 'employee.rename',
      entity: 'employees',
      entityId: id,
      details: { from: before.name, to: parsed.data },
    });
    return { ok: true };
  } catch (error) {
    console.error('renameEmployee failed:', error);
    return FAILED;
  }
}

export async function setEmployeeActive(id: string, active: boolean): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuid.safeParse(id).success) return { ok: false, error: 'Invalid data.' };
  try {
    const client = db();
    const { data: before } = await client.from('employees').select('name').eq('id', id).maybeSingle();
    if (!before) return { ok: false, error: 'This employee was not found.' };
    if (!active) {
      const { count } = await client.from('employees').select('id', { count: 'exact', head: true }).eq('is_active', true);
      if ((count ?? 0) <= 1) return { ok: false, error: 'At least one employee must stay active.' };
    }
    const { error } = await client.from('employees').update({ is_active: active }).eq('id', id);
    if (error) return FAILED;
    await writeAudit({
      action: active ? 'employee.activate' : 'employee.deactivate',
      entity: 'employees',
      entityId: id,
      details: { name: before.name },
    });
    return { ok: true };
  } catch (error) {
    console.error('setEmployeeActive failed:', error);
    return FAILED;
  }
}

// --------------------------------------------------------------- categories

export async function addCategory(supplierId: string, name: string): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = nameSchema.safeParse(name);
  if (!uuid.safeParse(supplierId).success) return { ok: false, error: 'Invalid data.' };
  if (!parsed.success) return firstError(parsed);
  try {
    const client = db();
    const { data: last } = await client
      .from('categories')
      .select('sort_order')
      .eq('supplier_id', supplierId)
      .order('sort_order', { ascending: false })
      .limit(1);
    const next = ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1;
    const { data, error } = await client
      .from('categories')
      .insert({ supplier_id: supplierId, name: parsed.data, sort_order: next })
      .select('id')
      .single();
    if (error) return duplicate(error.code, 'A category with this name') ?? FAILED;
    await writeAudit({
      action: 'category.add',
      entity: 'categories',
      entityId: data?.id,
      details: { name: parsed.data, supplier_id: supplierId },
    });
    return { ok: true };
  } catch (error) {
    console.error('addCategory failed:', error);
    return FAILED;
  }
}

export async function renameCategory(id: string, name: string): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = nameSchema.safeParse(name);
  if (!uuid.safeParse(id).success) return { ok: false, error: 'Invalid data.' };
  if (!parsed.success) return firstError(parsed);
  try {
    const client = db();
    const { data: before } = await client.from('categories').select('name').eq('id', id).maybeSingle();
    if (!before) return { ok: false, error: 'This category was not found.' };
    if (before.name === parsed.data) return { ok: true };
    const { error } = await client.from('categories').update({ name: parsed.data }).eq('id', id);
    if (error) return duplicate(error.code, 'A category with this name') ?? FAILED;
    await writeAudit({
      action: 'category.rename',
      entity: 'categories',
      entityId: id,
      details: { from: before.name, to: parsed.data },
    });
    return { ok: true };
  } catch (error) {
    console.error('renameCategory failed:', error);
    return FAILED;
  }
}

export async function moveCategory(id: string, direction: 'up' | 'down'): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuid.safeParse(id).success || (direction !== 'up' && direction !== 'down')) return { ok: false, error: 'Invalid data.' };
  try {
    const client = db();
    const { data: me } = await client.from('categories').select('supplier_id').eq('id', id).maybeSingle();
    if (!me) return { ok: false, error: 'This category was not found.' };
    const { data: siblings, error } = await client
      .from('categories')
      .select('id, name, sort_order')
      .eq('supplier_id', me.supplier_id);
    if (error) return FAILED;
    const updates = moveInList((siblings ?? []) as { id: string; name: string; sort_order: number }[], id, direction);
    for (const u of updates) {
      const result = await client.from('categories').update({ sort_order: u.sort_order }).eq('id', u.id);
      if (result.error) return FAILED;
    }
    return { ok: true };
  } catch (error) {
    console.error('moveCategory failed:', error);
    return FAILED;
  }
}

// ----------------------------------------------------------------- products

const productSchema = z.object({
  name: nameSchema,
  unit: unitSchema,
  categoryId: z.string().uuid().nullable(),
  orderSupplierId: z.string().uuid(),
  parLevel: parLevelSchema,
});

export async function addProduct(input: {
  listSupplierId: string;
  categoryId: string | null;
  orderSupplierId: string;
  name: string;
  unit: string;
  parLevel: string;
}): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = productSchema.safeParse(input);
  if (!uuid.safeParse(input.listSupplierId).success) return { ok: false, error: 'Invalid data.' };
  if (!parsed.success) return firstError(parsed);
  try {
    const client = db();
    const { count: categoryCount } = await client
      .from('categories')
      .select('id', { count: 'exact', head: true })
      .eq('supplier_id', input.listSupplierId);
    if ((categoryCount ?? 0) > 0 && !parsed.data.categoryId) {
      return { ok: false, error: 'Please choose a category.' };
    }
    let lastQuery = client
      .from('products')
      .select('sort_order')
      .eq('list_supplier_id', input.listSupplierId)
      .order('sort_order', { ascending: false })
      .limit(1);
    lastQuery = parsed.data.categoryId ? lastQuery.eq('category_id', parsed.data.categoryId) : lastQuery.is('category_id', null);
    const { data: last } = await lastQuery;
    const next = ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1;

    const { data, error } = await client
      .from('products')
      .insert({
        list_supplier_id: input.listSupplierId,
        category_id: parsed.data.categoryId,
        order_supplier_id: parsed.data.orderSupplierId,
        name: parsed.data.name,
        unit: parsed.data.unit === '' ? null : parsed.data.unit,
        sort_order: next,
      })
      .select('id')
      .single();
    if (error) {
      if (error.code === '23503') return { ok: false, error: 'This category does not belong to the chosen section.' };
      return duplicate(error.code, 'This product (same name, section and supplier)') ?? FAILED;
    }
    await writeAudit({
      action: 'product.add',
      entity: 'products',
      entityId: data?.id,
      details: { name: parsed.data.name, unit: parsed.data.unit || null, par_level: parsed.data.parLevel },
    });
    if (parsed.data.parLevel !== null && data?.id) {
      const parProblem = await saveParLevel(data.id, parsed.data.parLevel);
      if (parProblem && !parProblem.ok) return { ok: false, error: `The product was added. ${parProblem.error}` };
    }
    return { ok: true };
  } catch (error) {
    console.error('addProduct failed:', error);
    return FAILED;
  }
}

export async function updateProduct(
  id: string,
  input: { categoryId: string | null; orderSupplierId: string; name: string; unit: string; parLevel: string },
): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = productSchema.safeParse(input);
  if (!uuid.safeParse(id).success) return { ok: false, error: 'Invalid data.' };
  if (!parsed.success) return firstError(parsed);
  try {
    const client = db();
    const { data: before } = await client
      .from('products')
      .select('name, unit, category_id, order_supplier_id, list_supplier_id')
      .eq('id', id)
      .maybeSingle();
    if (!before) return { ok: false, error: 'This product was not found.' };

    const { count: categoryCount } = await client
      .from('categories')
      .select('id', { count: 'exact', head: true })
      .eq('supplier_id', before.list_supplier_id);
    if ((categoryCount ?? 0) > 0 && !parsed.data.categoryId) return { ok: false, error: 'Please choose a category.' };

    const { error } = await client
      .from('products')
      .update({
        name: parsed.data.name,
        unit: parsed.data.unit === '' ? null : parsed.data.unit,
        category_id: parsed.data.categoryId,
        order_supplier_id: parsed.data.orderSupplierId,
      })
      .eq('id', id);
    if (error) {
      if (error.code === '23503') return { ok: false, error: 'This category does not belong to the same section.' };
      return duplicate(error.code, 'A product with this name, section and supplier') ?? FAILED;
    }
    const parBefore = await getProductParLevel(id);
    const parChanged = parBefore !== parsed.data.parLevel;
    if (parChanged) {
      const parProblem = await saveParLevel(id, parsed.data.parLevel);
      if (parProblem) return parProblem;
    }
    await writeAudit({
      action: 'product.update',
      entity: 'products',
      entityId: id,
      details: {
        before: {
          name: before.name,
          unit: before.unit,
          category_id: before.category_id,
          order_supplier_id: before.order_supplier_id,
          par_level: parBefore,
        },
        after: {
          name: parsed.data.name,
          unit: parsed.data.unit || null,
          category_id: parsed.data.categoryId,
          order_supplier_id: parsed.data.orderSupplierId,
          par_level: parsed.data.parLevel,
        },
      },
    });
    return { ok: true };
  } catch (error) {
    console.error('updateProduct failed:', error);
    return FAILED;
  }
}

// Quick edit of just the unit (used on the product list).
export async function setProductUnit(id: string, unit: string): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = unitSchema.safeParse(unit);
  if (!uuid.safeParse(id).success) return { ok: false, error: 'Invalid data.' };
  if (!parsed.success) return firstError(parsed);
  try {
    const client = db();
    const { data: before } = await client.from('products').select('name, unit').eq('id', id).maybeSingle();
    if (!before) return { ok: false, error: 'This product was not found.' };
    const next = parsed.data === '' ? null : parsed.data;
    if ((before.unit ?? null) === next) return { ok: true };
    const { error } = await client.from('products').update({ unit: next }).eq('id', id);
    if (error) return FAILED;
    await writeAudit({
      action: 'product.unit',
      entity: 'products',
      entityId: id,
      details: { name: before.name, from: before.unit, to: next },
    });
    return { ok: true };
  } catch (error) {
    console.error('setProductUnit failed:', error);
    return FAILED;
  }
}

// Quick edit of just the par level (used on the Par levels page). Empty = no par level.
export async function setProductParLevel(id: string, value: string): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuid.safeParse(id).success) return { ok: false, error: 'Invalid data.' };
  const parsed = parLevelSchema.safeParse(value);
  if (!parsed.success) return firstError(parsed);
  try {
    const { data: before } = await db().from('products').select('name').eq('id', id).maybeSingle();
    if (!before) return { ok: false, error: 'This product was not found.' };
    const from = await getProductParLevel(id);
    if (from === parsed.data) return { ok: true };
    const problem = await saveParLevel(id, parsed.data);
    if (problem) return problem;
    await writeAudit({
      action: 'product.par_level',
      entity: 'products',
      entityId: id,
      details: { name: before.name, from, to: parsed.data },
    });
    return { ok: true };
  } catch (error) {
    console.error('setProductParLevel failed:', error);
    return FAILED;
  }
}

// Products are never deleted (old inventories refer to them). They are switched off.
export async function setProductActive(id: string, active: boolean): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuid.safeParse(id).success) return { ok: false, error: 'Invalid data.' };
  try {
    const client = db();
    const { data: before } = await client.from('products').select('name').eq('id', id).maybeSingle();
    if (!before) return { ok: false, error: 'This product was not found.' };
    const { error } = await client.from('products').update({ is_active: active }).eq('id', id);
    if (error) return FAILED;
    await writeAudit({
      action: active ? 'product.activate' : 'product.deactivate',
      entity: 'products',
      entityId: id,
      details: { name: before.name },
    });
    return { ok: true };
  } catch (error) {
    console.error('setProductActive failed:', error);
    return FAILED;
  }
}

export async function moveProduct(id: string, direction: 'up' | 'down'): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuid.safeParse(id).success || (direction !== 'up' && direction !== 'down')) return { ok: false, error: 'Invalid data.' };
  try {
    const client = db();
    const { data: me } = await client.from('products').select('list_supplier_id, category_id').eq('id', id).maybeSingle();
    if (!me) return { ok: false, error: 'This product was not found.' };
    let query = client.from('products').select('id, name, sort_order').eq('list_supplier_id', me.list_supplier_id);
    query = me.category_id ? query.eq('category_id', me.category_id) : query.is('category_id', null);
    const { data: siblings, error } = await query.limit(1000);
    if (error) return FAILED;
    const updates = moveInList((siblings ?? []) as { id: string; name: string; sort_order: number }[], id, direction);
    for (const u of updates) {
      const result = await client.from('products').update({ sort_order: u.sort_order }).eq('id', u.id);
      if (result.error) return FAILED;
    }
    return { ok: true };
  } catch (error) {
    console.error('moveProduct failed:', error);
    return FAILED;
  }
}

// -------------------------------------------------------------------- units

// Renames a unit on every product that uses it (for example "case" -> "cs").
export async function renameUnit(from: string, to: string): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsedFrom = unitSchema.min(1).safeParse(from);
  const parsedTo = unitSchema.min(1, 'Please enter the new unit.').safeParse(to);
  if (!parsedFrom.success) return { ok: false, error: 'Invalid data.' };
  if (!parsedTo.success) return firstError(parsedTo);
  if (parsedFrom.data === parsedTo.data) return { ok: true };
  try {
    const { data, error } = await db().from('products').update({ unit: parsedTo.data }).eq('unit', parsedFrom.data).select('id');
    if (error) return FAILED;
    await writeAudit({
      action: 'unit.rename',
      entity: 'products',
      details: { from: parsedFrom.data, to: parsedTo.data, products: data?.length ?? 0 },
    });
    return { ok: true };
  } catch (error) {
    console.error('renameUnit failed:', error);
    return FAILED;
  }
}

// ---------------------------------------------------------------- suppliers

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 12:00.');
const weekdaySchema = z.number().int().min(1).max(7);

export async function updateSupplierRules(
  id: string,
  input: {
    minItems: number | null;
    cutoffTime: string | null;
    deliveryDays: number[];
    dueBeforeWeekday: number | null;
    preferredPrepWeekday: number | null;
    reminderText: string;
  },
): Promise<AdminResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuid.safeParse(id).success) return { ok: false, error: 'Invalid data.' };

  const schema = z.object({
    minItems: z.number().int().min(1).max(500).nullable(),
    cutoffTime: timeSchema.nullable(),
    deliveryDays: z.array(weekdaySchema).max(7),
    dueBeforeWeekday: weekdaySchema.nullable(),
    preferredPrepWeekday: weekdaySchema.nullable(),
    reminderText: z.string().trim().max(400, 'The reminder is too long.'),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) return firstError(parsed);

  try {
    const client = db();
    const { data: before } = await client
      .from('suppliers')
      .select('name, order_frequency, delivery_days, cutoff_time, min_items, due_before_weekday, preferred_prep_weekday, reminder_text')
      .eq('id', id)
      .maybeSingle();
    if (!before) return { ok: false, error: 'This supplier was not found.' };

    const days = Array.from(new Set(parsed.data.deliveryDays as number[])).sort((a, b) => a - b);
    if (before.order_frequency === 'delivery_days' && days.length === 0) {
      return { ok: false, error: 'Choose at least one delivery day.' };
    }
    const next = {
      min_items: parsed.data.minItems,
      cutoff_time: parsed.data.cutoffTime,
      delivery_days: before.order_frequency === 'delivery_days' ? days : before.delivery_days,
      due_before_weekday: parsed.data.dueBeforeWeekday,
      preferred_prep_weekday: parsed.data.preferredPrepWeekday,
      reminder_text: parsed.data.reminderText === '' ? null : parsed.data.reminderText,
    };
    const { error } = await client.from('suppliers').update(next).eq('id', id);
    if (error) return FAILED;
    await writeAudit({
      action: 'supplier.rules',
      entity: 'suppliers',
      entityId: id,
      details: {
        supplier: before.name,
        before: {
          min_items: before.min_items,
          cutoff_time: before.cutoff_time,
          delivery_days: before.delivery_days,
          due_before_weekday: before.due_before_weekday,
          preferred_prep_weekday: before.preferred_prep_weekday,
          reminder_text: before.reminder_text,
        },
        after: next,
      },
    });
    return { ok: true };
  } catch (error) {
    console.error('updateSupplierRules failed:', error);
    return FAILED;
  }
}
