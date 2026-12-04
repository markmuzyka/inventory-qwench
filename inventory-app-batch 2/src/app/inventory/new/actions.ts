'use server';

import { z } from 'zod';
import { assertAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import { getOpenSession } from '@/lib/inventoryData';
import type { StartResult } from '@/app/inventory/types';

const schema = z.object({ employeeId: z.string().uuid() });

// Starts a new weekly inventory. The database copies every active product
// into the new inventory, so later catalog changes never change it.
export async function startInventory(employeeId: string): Promise<StartResult> {
  try {
    await assertAccess('employee');
  } catch {
    return { ok: false, error: 'Please sign in again.' };
  }

  const parsed = schema.safeParse({ employeeId });
  if (!parsed.success) return { ok: false, error: 'Please choose your name.' };

  try {
    // Only one unfinished inventory at a time for the whole team.
    const open = await getOpenSession();
    if (open) {
      return {
        ok: false,
        error: `An inventory is already in progress (started by ${open.employee_name}).`,
        openSessionId: open.id,
      };
    }

    const { data, error } = await db().rpc('start_inventory_session', {
      p_employee_id: parsed.data.employeeId,
    });
    if (error) {
      console.error('start_inventory_session failed:', error.code, error.message);
      if (error.code === '23505' || /already in progress/i.test(error.message ?? '')) {
        const again = await getOpenSession();
        return {
          ok: false,
          error: 'An inventory is already in progress.',
          openSessionId: again?.id,
        };
      }
      return { ok: false, error: 'The inventory could not be started. Please try again.' };
    }
    if (typeof data !== 'string') {
      console.error('start_inventory_session returned an unexpected value:', data);
      return { ok: false, error: 'The inventory could not be started. Please try again.' };
    }
    return { ok: true, sessionId: data };
  } catch (error) {
    console.error('startInventory failed:', error);
    return { ok: false, error: 'The inventory could not be started. Please try again.' };
  }
}
