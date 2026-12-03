import { NextResponse } from 'next/server';
import { getAccess } from '@/lib/auth/session';
import { db } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Setup check. After signing in, open /api/health in the browser.
// A healthy setup shows: suppliers 6, categories 31, products 197.
export async function GET() {
  const access = await getAccess();
  if (!access.employee) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }

  try {
    const tables = ['suppliers', 'categories', 'products', 'employees'];
    const counts: Record<string, number> = {};
    for (const table of tables) {
      const { count, error } = await db().from(table).select('*', { count: 'exact', head: true });
      if (error) throw new Error(`${table}: ${error.message}`);
      counts[table] = count ?? 0;
    }
    return NextResponse.json({ ok: true, counts });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
