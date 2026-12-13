'use server';

import { z } from 'zod';
import { assertAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import { parseQuantity } from '@/lib/quantity';
import type { ActionResult, SaveResult } from '@/app/inventory/types';

const saveSchema = z.object({
  sessionId: z.string().uuid(),
  itemId: z.string().uuid(),
  inStock: z.string().max(20),
  order: z.string().max(20),
  note: z.string().max(500).optional(),
});

// Saves one row of the count (In Stock and Order). Called automatically
// while employees type.
export async function saveCount(input: {
  sessionId: string;
  itemId: string;
  inStock: string;
  order: string;
  note?: string;
}): Promise<SaveResult> {
  try {
    await assertAccess('employee');
  } catch {
    return { ok: false, error: 'Please sign in again.' };
  }

  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid data.' };

  const inStock = parseQuantity(parsed.data.inStock);
  const order = parseQuantity(parsed.data.order);
  if (!inStock.ok || !order.ok) return { ok: false, error: 'Please use a number like 3 or 2.5.' };

  try {
    const { data, error } = await db()
      .from('inventory_session_items')
      .update({
        in_stock: inStock.value,
        order_qty: order.value,
        note: (parsed.data.note ?? '').trim() === '' ? null : (parsed.data.note ?? '').trim(),
        counted_at: inStock.value === null ? null : new Date().toISOString(),
      })
      .eq('id', parsed.data.itemId)
      .eq('session_id', parsed.data.sessionId)
      .select('id');

    if (error) {
      if (/completed/i.test(error.message ?? '')) {
        return { ok: false, error: 'This inventory is already finished.' };
      }
      console.error('saveCount failed:', error.code, error.message);
      return { ok: false, error: 'Could not save. Tap Retry.' };
    }
    if (!data || data.length === 0) return { ok: false, error: 'This item was not found.' };
    return { ok: true };
  } catch (error) {
    console.error('saveCount failed:', error);
    return { ok: false, error: 'Could not save. Tap Retry.' };
  }
}

// Finishes the inventory: locks it and prepares one draft order per supplier
// (from every line with an order quantity above 0).
export async function finishInventory(sessionId: string): Promise<ActionResult> {
  try {
    await assertAccess('employee');
  } catch {
    return { ok: false, error: 'Please sign in again.' };
  }
  if (!z.string().uuid().safeParse(sessionId).success) return { ok: false, error: 'Invalid inventory.' };

  try {
    const { error } = await db().rpc('complete_inventory_session', { p_session_id: sessionId });
    if (error) {
      if (/already completed/i.test(error.message ?? '')) return { ok: true };
      console.error('complete_inventory_session failed:', error.code, error.message);
      return { ok: false, error: 'The inventory could not be finished. Please try again.' };
    }
    return { ok: true };
  } catch (error) {
    console.error('finishInventory failed:', error);
    return { ok: false, error: 'The inventory could not be finished. Please try again.' };
  }
}

const cancelSchema = z.object({
  sessionId: z.string().uuid(),
  reason: z.string().trim().min(3, 'Please write a short reason.').max(300),
});

// Administrator only: throws away an UNFINISHED inventory (for example one
// started by mistake). Finished inventories can never be deleted.
export async function cancelInventory(sessionId: string, reason: string): Promise<ActionResult> {
  try {
    await assertAccess('admin');
  } catch {
    return { ok: false, error: 'Only an administrator can cancel an inventory.' };
  }

  const parsed = cancelSchema.safeParse({ sessionId, reason });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid data.' };

  try {
    const client = db();
    const { data: session, error: readError } = await client
      .from('inventory_sessions')
      .select('id, status, employee_name')
      .eq('id', parsed.data.sessionId)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!session) return { ok: false, error: 'This inventory was not found.' };
    if (session.status !== 'in_progress') {
      return { ok: false, error: 'A finished inventory cannot be cancelled.' };
    }

    // Record it in the audit log. (The log exists after migration 001.)
    const audit = await client.from('audit_log').insert({
      actor: 'admin',
      actor_role: 'admin',
      action: 'inventory.cancel',
      entity: 'inventory_sessions',
      entity_id: parsed.data.sessionId,
      details: { started_by: session.employee_name },
      reason: parsed.data.reason,
    });
    if (audit.error) console.error('audit_log insert failed:', audit.error.code, audit.error.message);

    const items = await client.from('inventory_session_items').delete().eq('session_id', parsed.data.sessionId);
    if (items.error) throw new Error(items.error.message);

    const removed = await client
      .from('inventory_sessions')
      .delete()
      .eq('id', parsed.data.sessionId)
      .eq('status', 'in_progress');
    if (removed.error) throw new Error(removed.error.message);

    return { ok: true };
  } catch (error) {
    console.error('cancelInventory failed:', error);
    return { ok: false, error: 'The inventory could not be cancelled.' };
  }
}
