'use server';

import { z } from 'zod';
import { assertAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import { parseQuantity } from '@/lib/quantity';
import { getOrder, getOrderItems, getSupplierRules } from '@/lib/ordersData';
import { minItemsCheck } from '@/lib/orderRules';
import type { NewOrderResult, OrderActionResult } from '@/app/orders/types';

const SIGN_IN: OrderActionResult = { ok: false, error: 'Please sign in again.' };
const SAVE_FAILED: OrderActionResult = { ok: false, error: 'Could not save. Please try again.' };

async function allowed(): Promise<boolean> {
  try {
    await assertAccess('employee');
    return true;
  } catch {
    return false;
  }
}

function isLockedError(message: string | undefined): boolean {
  return /ready order|cannot be changed/i.test(message ?? '');
}

const idSchema = z.string().uuid();

// Omar: choose the delivery day (Tue / Thu / Sun) for this order.
export async function setDeliveryDay(orderId: string, day: number): Promise<OrderActionResult> {
  if (!(await allowed())) return SIGN_IN;
  if (!idSchema.safeParse(orderId).success || !Number.isInteger(day)) return { ok: false, error: 'Invalid data.' };

  try {
    const order = await getOrder(orderId);
    if (!order) return { ok: false, error: 'This order was not found.' };
    if (order.status !== 'draft') return { ok: false, error: 'A ready order cannot be changed.' };

    const rules = await getSupplierRules(order.supplier_id, order.supplier_name);
    if (!rules || rules.order_frequency !== 'delivery_days' || !(rules.delivery_days ?? []).includes(day)) {
      return { ok: false, error: 'This is not a delivery day for this supplier.' };
    }

    const { error } = await db().from('supplier_orders').update({ delivery_day: day }).eq('id', orderId);
    if (error) {
      if (error.code === '23505') {
        return { ok: false, error: 'There is already an order for that day. Open it from the Order Summary.' };
      }
      if (isLockedError(error.message)) return { ok: false, error: 'A ready order cannot be changed.' };
      console.error('setDeliveryDay failed:', error.code, error.message);
      return SAVE_FAILED;
    }
    return { ok: true };
  } catch (error) {
    console.error('setDeliveryDay failed:', error);
    return SAVE_FAILED;
  }
}

// Changes the quantity of one line of a DRAFT order.
export async function saveOrderQty(orderId: string, itemId: string, qty: string): Promise<OrderActionResult> {
  if (!(await allowed())) return SIGN_IN;
  if (!idSchema.safeParse(orderId).success || !idSchema.safeParse(itemId).success || qty.length > 20) {
    return { ok: false, error: 'Invalid data.' };
  }
  const parsed = parseQuantity(qty);
  if (!parsed.ok) return { ok: false, error: 'Please use a number like 3 or 2.5.' };
  if (parsed.value === null || parsed.value <= 0) {
    return { ok: false, error: 'Enter a quantity above 0, or use Remove.' };
  }

  try {
    const { data, error } = await db()
      .from('supplier_order_items')
      .update({ order_qty: parsed.value })
      .eq('id', itemId)
      .eq('order_id', orderId)
      .select('id');
    if (error) {
      if (isLockedError(error.message)) return { ok: false, error: 'A ready order cannot be changed.' };
      console.error('saveOrderQty failed:', error.code, error.message);
      return SAVE_FAILED;
    }
    if (!data || data.length === 0) return { ok: false, error: 'This line was not found.' };
    return { ok: true };
  } catch (error) {
    console.error('saveOrderQty failed:', error);
    return SAVE_FAILED;
  }
}

// Takes one line out of a DRAFT order. (The inventory itself is not changed.)
export async function removeOrderItem(orderId: string, itemId: string): Promise<OrderActionResult> {
  if (!(await allowed())) return SIGN_IN;
  if (!idSchema.safeParse(orderId).success || !idSchema.safeParse(itemId).success) {
    return { ok: false, error: 'Invalid data.' };
  }
  try {
    const { error } = await db().from('supplier_order_items').delete().eq('id', itemId).eq('order_id', orderId);
    if (error) {
      if (isLockedError(error.message)) return { ok: false, error: 'A ready order cannot be changed.' };
      console.error('removeOrderItem failed:', error.code, error.message);
      return SAVE_FAILED;
    }
    return { ok: true };
  } catch (error) {
    console.error('removeOrderItem failed:', error);
    return SAVE_FAILED;
  }
}

// Omar: makes a second order for ANOTHER delivery day, with a copy of the
// lines. The quantities can then be changed in each order.
export async function addAnotherDay(orderId: string, day: number): Promise<NewOrderResult> {
  if (!(await allowed())) return { ok: false, error: 'Please sign in again.' };
  if (!idSchema.safeParse(orderId).success || !Number.isInteger(day)) return { ok: false, error: 'Invalid data.' };

  const client = db();
  try {
    const source = await getOrder(orderId);
    if (!source) return { ok: false, error: 'This order was not found.' };
    if (source.delivery_day === null) {
      return { ok: false, error: 'Please choose the delivery day of this order first.' };
    }
    const rules = await getSupplierRules(source.supplier_id, source.supplier_name);
    if (!rules || rules.order_frequency !== 'delivery_days' || !(rules.delivery_days ?? []).includes(day)) {
      return { ok: false, error: 'This is not a delivery day for this supplier.' };
    }

    const { data: created, error: createError } = await client
      .from('supplier_orders')
      .insert({
        session_id: source.session_id,
        supplier_id: source.supplier_id,
        supplier_name: source.supplier_name,
        delivery_day: day,
      })
      .select('id')
      .single();
    if (createError || !created) {
      if (createError?.code === '23505') return { ok: false, error: 'There is already an order for that day.' };
      console.error('addAnotherDay create failed:', createError?.code, createError?.message);
      return { ok: false, error: 'Could not create the order. Please try again.' };
    }
    const newId = created.id as string;

    const { data: lines, error: readError } = await client
      .from('supplier_order_items')
      .select('session_item_id, category_name, product_name, unit, current_stock, order_qty, note')
      .eq('order_id', orderId)
      .limit(1000);
    if (readError) {
      await client.from('supplier_orders').delete().eq('id', newId);
      console.error('addAnotherDay read failed:', readError.code, readError.message);
      return { ok: false, error: 'Could not copy the lines. Please try again.' };
    }

    if (lines && lines.length > 0) {
      const { error: copyError } = await client
        .from('supplier_order_items')
        .insert(lines.map((line: Record<string, unknown>) => ({ ...line, order_id: newId })));
      if (copyError) {
        await client.from('supplier_orders').delete().eq('id', newId); // still a draft, so this is allowed
        console.error('addAnotherDay copy failed:', copyError.code, copyError.message);
        return { ok: false, error: 'Could not copy the lines. Please try again.' };
      }
    }
    return { ok: true, orderId: newId };
  } catch (error) {
    console.error('addAnotherDay failed:', error);
    return { ok: false, error: 'Could not create the order. Please try again.' };
  }
}

// Marks a draft order as READY. A ready order is locked for good.
// Nothing is sent anywhere: the team sends the list to the supplier / Manager.
export async function markReady(orderId: string, acknowledgeLowCount: boolean): Promise<OrderActionResult> {
  if (!(await allowed())) return SIGN_IN;
  if (!idSchema.safeParse(orderId).success) return { ok: false, error: 'Invalid data.' };

  try {
    const order = await getOrder(orderId);
    if (!order) return { ok: false, error: 'This order was not found.' };
    if (order.status === 'ready') return { ok: true };

    const [rules, items] = await Promise.all([
      getSupplierRules(order.supplier_id, order.supplier_name),
      getOrderItems(orderId),
    ]);
    if (items.length === 0) return { ok: false, error: 'This order has no items.' };

    if (rules?.order_frequency === 'delivery_days' && order.delivery_day === null) {
      return { ok: false, error: 'Please choose the delivery day first.' };
    }
    const check = minItemsCheck(items.length, rules?.min_items ?? null);
    if (!check.ok && !acknowledgeLowCount) {
      return {
        ok: false,
        error: `${order.supplier_name} needs at least ${rules?.min_items} items. This order has ${items.length}.`,
      };
    }

    const { data, error } = await db()
      .from('supplier_orders')
      .update({ status: 'ready', ready_at: new Date().toISOString() })
      .eq('id', orderId)
      .eq('status', 'draft')
      .select('id');
    if (error) {
      console.error('markReady failed:', error.code, error.message);
      return SAVE_FAILED;
    }
    if (!data || data.length === 0) {
      const again = await getOrder(orderId);
      return again?.status === 'ready' ? { ok: true } : SAVE_FAILED;
    }
    return { ok: true };
  } catch (error) {
    console.error('markReady failed:', error);
    return SAVE_FAILED;
  }
}
