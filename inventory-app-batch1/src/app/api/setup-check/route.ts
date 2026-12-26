import { NextResponse } from 'next/server';
import { mainDb, testDb } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// TEMPORARY setup check. It never shows any secret value, only whether each
// setting looks right. Delete this file when the app is working.
function hashShape(value: string | undefined): string {
  if (!value) return 'MISSING';
  const parts = value.trim().split('$');
  if (parts.length !== 5) return `WRONG FORMAT (${parts.length} parts, it should have 5)`;
  if (parts[0] !== 'pbkdf2' || parts[1] !== 'sha256') return 'WRONG FORMAT (it should start with pbkdf2$sha256$)';
  if (!/^\d+$/.test(parts[2])) return 'WRONG FORMAT (the number of rounds is not a number)';
  return `OK (rounds: ${parts[2]})`;
}

function keyShape(value: string | undefined): string {
  if (!value) return 'MISSING';
  const v = value.trim();
  if (v.startsWith('sb_secret_')) return 'OK (secret key)';
  if (v.startsWith('sb_publishable_')) return 'WRONG: this is the publishable key, you need the secret key';
  if (v.startsWith('eyJ')) return 'old-style key (could be anon or service_role, cannot tell from here)';
  return 'UNRECOGNIZED format';
}

export async function GET() {
  const secret = process.env.SESSION_SECRET;
  const url = process.env.SUPABASE_URL;
  const employee = process.env.EMPLOYEE_ACCESS_CODE_HASH;
  const admin = process.env.ADMIN_CODE_HASH;

  let database = 'not tested';
  try {
    const { error, status } = await mainDb()
      .from('auth_attempts')
      .select('id', { count: 'exact', head: true });
    database = error
      ? `FAILED (HTTP ${status}, code ${error.code ?? '-'}: ${error.message || 'empty message'})`
      : 'OK';
  } catch (e) {
    database = `FAILED (${e instanceof Error ? e.message : 'unknown error'})`;
  }

  // Optional test profile (db/test_profile.sql)
  const testHash = process.env.TEST_ACCESS_CODE_HASH?.trim();
  let testDatabase = 'not used';
  if (testHash) {
    try {
      const { error } = await testDb().from('employees').select('id').limit(1);
      testDatabase = error ? `FAILED (code ${error.code ?? '-'}: ${error.message || 'empty message'})` : 'OK';
    } catch (e) {
      testDatabase = `FAILED (${e instanceof Error ? e.message : 'unknown error'})`;
    }
  }

  const telegram = process.env.TELEGRAM_BOT_TOKEN?.trim();

  return NextResponse.json({
    note: 'Temporary page. Delete src/app/api/setup-check/route.ts when everything works.',
    SESSION_SECRET: !secret ? 'MISSING' : secret.length >= 32 ? 'OK' : `TOO SHORT (${secret.length} characters)`,
    SUPABASE_URL: !url
      ? 'MISSING'
      : /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url.trim())
        ? 'OK'
        : 'LOOKS WRONG (it should look like https://something.supabase.co with nothing after it)',
    SUPABASE_SERVICE_ROLE_KEY: keyShape(process.env.SUPABASE_SERVICE_ROLE_KEY),
    EMPLOYEE_ACCESS_CODE_HASH: hashShape(employee),
    ADMIN_CODE_HASH: hashShape(admin),
    employeeAndAdminHashAreTheSame: Boolean(employee && admin && employee.trim() === admin.trim()),
    database,
    TEST_ACCESS_CODE_HASH: testHash ? hashShape(testHash) : 'not set (optional)',
    testDatabase,
    TELEGRAM_BOT_TOKEN: !telegram
      ? 'not set (optional)'
      : /^\d+:[\w-]{30,}$/.test(telegram)
        ? 'OK'
        : 'LOOKS WRONG (it should look like 123456789:ABC..., copied from BotFather)',
  });
}
