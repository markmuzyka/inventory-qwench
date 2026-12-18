'use server';

import { z } from 'zod';
import { assertAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import { getOpenSession } from '@/lib/inventoryData';
import type { StartResult } from '@/app/inventory/types';
import type { InventoryKind } from '@/lib/inventoryKind';

const schema = z.object({ employeeId: z.string().uuid(), kind: z.enum(['weekly', 'omar']) });

// Starts a new inventory. Weekly: every supplier except Omar. Omar: only the
// Omar products. The database copies the active products into the new
// inventory, so later catalog changes never change it.
export async function startInventory(employeeId: string, kind: InventoryKind = 'weekly'): Promise<StartResult> {
  try {
    await assertAccess('employee');
  } catch {
    return { ok: false, error: 'Please sign in again.' };
  }

  const parsed = schema.safeParse({ employeeId, kind });
  if (!parsed.success) return { ok: false, error: 'Please choose your name.' };

  try {
    // Only one unfinished inventory of each kind at a time for the whole team.
    const open = await getOpenSession(parsed.data.kind);
    if (open) {
      return {
        ok: false,
        error: `${parsed.data.kind === 'omar' ? 'An Omar count' : 'An inventory'} is already in progress (started by ${open.employee_name}).`,
        openSessionId: open.id,
      };
    }

    const { data, error } = await db().rpc('start_inventory_session', {
      p_employee_id: parsed.data.employeeId,
      p_kind: parsed.data.kind,
    });
    if (error) {
      console.error('start_inventory_session failed:', error.code, error.message);
      if (error.code === 'PGRST202' || /p_kind/.test(error.message ?? '')) {
        return {
          ok: false,
          error: 'The database needs an update first: ask the administrator to run db/migrations/005_omar_count.sql in Supabase.',
        };
      }
      if (error.code === '23505' || /already in progress/i.test(error.message ?? '')) {
        const again = await getOpenSession(parsed.data.kind);
        return {
          ok: false,
          error: `${parsed.data.kind === 'omar' ? 'An Omar count' : 'An inventory'} is already in progress.`,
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
