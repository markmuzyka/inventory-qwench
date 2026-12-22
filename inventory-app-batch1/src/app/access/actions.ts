'use server';

import { z } from 'zod';
import { env } from '@/lib/env';
import { verifyCode } from '@/lib/auth/codes';
import { startSession } from '@/lib/auth/session';
import { clientIpHash, isBlocked, recordAttempt } from '@/lib/auth/throttle';
import { testDb } from '@/lib/supabase';
import { safeNext } from '@/lib/safeNext';
import type { AccessState } from '@/app/access/types';

const schema = z.object({
  code: z.string().min(1).max(200),
  next: z.string().max(300).optional(),
});

// Tries the code exactly as typed. If that fails, tries it once more without
// spaces at the start or end (a very common copy-and-paste slip).
async function matches(code: string, storedHash: string): Promise<boolean> {
  if (await verifyCode(code, storedHash)) return true;
  const trimmed = code.trim();
  return trimmed.length > 0 && trimmed !== code && (await verifyCode(trimmed, storedHash));
}

// One screen, three codes:
//   employee code -> signs in as an employee
//   administrator code -> signs in as an administrator (who can also do
//   everything an employee can)
//   test code (optional) -> signs in to the test profile, which has its own
//   copy of the data
// Runs on the server only. The codes are never stored, only their hashes.
export async function submitAccessCode(_prev: AccessState, formData: FormData): Promise<AccessState> {
  const parsed = schema.safeParse({
    code: formData.get('code') ?? '',
    next: formData.get('next') ?? undefined,
  });
  if (!parsed.success) return { error: 'Please enter the access code.' };

  const ipHash = clientIpHash();
  let isEmployee = false;
  let isAdmin = false;
  let isTest = false;

  try {
    const [employeeBlocked, adminBlocked] = await Promise.all([
      isBlocked('employee', ipHash),
      isBlocked('admin', ipHash),
    ]);
    if (employeeBlocked || adminBlocked) {
      return { error: 'Too many wrong attempts. Please wait 15 minutes and try again.' };
    }

    [isEmployee, isAdmin] = await Promise.all([
      matches(parsed.data.code, env.employeeCodeHash()),
      matches(parsed.data.code, env.adminCodeHash()),
    ]);

    const testHash = env.testCodeHash();
    if (isAdmin) {
      await recordAttempt('admin', ipHash, true);
    } else if (isEmployee) {
      await recordAttempt('employee', ipHash, true);
    } else if (testHash && (await matches(parsed.data.code, testHash))) {
      const { error } = await testDb().from('employees').select('id').limit(1);
      if (error) {
        console.error('Test profile is not ready:', error.code, error.message);
        return { error: 'The test profile is not set up yet. See "Test profile" in the README.' };
      }
      isTest = true;
    } else {
      // A wrong guess counts against both codes, so trying the same wrong
      // code on this screen and on /admin/login cannot double the attempts.
      await Promise.all([
        recordAttempt('employee', ipHash, false),
        recordAttempt('admin', ipHash, false),
      ]);
    }
  } catch (error) {
    console.error('Access check failed:', error);
    return { error: 'The app is not set up correctly yet. Please tell the administrator.' };
  }

  if (!isAdmin && !isEmployee && !isTest) return { error: 'That code is not correct.' };

  if (isAdmin) {
    await startSession('admin');
    // Also keep the longer employee sign-in, so when the 2-hour administrator
    // sign-in ends the person is still signed in as an employee.
    await startSession('employee');
  } else if (isTest) {
    await startSession('test');
  } else {
    await startSession('employee');
  }

  // The page itself moves on (see CodeForm). This avoids a server-side redirect.
  return { redirectTo: safeNext(parsed.data.next, '/') };
}
