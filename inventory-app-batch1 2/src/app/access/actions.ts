'use server';

import { z } from 'zod';
import { env } from '@/lib/env';
import { verifyCode } from '@/lib/auth/codes';
import { startSession } from '@/lib/auth/session';
import { clientIpHash, isBlocked, recordAttempt } from '@/lib/auth/throttle';
import { safeNext } from '@/lib/safeNext';
import type { AccessState } from '@/app/access/types';

const schema = z.object({
  code: z.string().min(1).max(200),
  next: z.string().max(300).optional(),
});

// Employee access code check. Runs on the server only.
export async function submitAccessCode(_prev: AccessState, formData: FormData): Promise<AccessState> {
  const parsed = schema.safeParse({
    code: formData.get('code') ?? '',
    next: formData.get('next') ?? undefined,
  });
  if (!parsed.success) return { error: 'Please enter the access code.' };

  const ipHash = clientIpHash();
  let ok = false;
  try {
    if (await isBlocked('employee', ipHash)) {
      return { error: 'Too many wrong attempts. Please wait 15 minutes and try again.' };
    }
    ok = await verifyCode(parsed.data.code, env.employeeCodeHash());
    await recordAttempt('employee', ipHash, ok);
  } catch (error) {
    console.error('Employee access check failed:', error);
    return { error: 'The app is not set up correctly yet. Please tell the administrator.' };
  }

  if (!ok) return { error: 'That code is not correct.' };

  await startSession('employee');
  // The page itself moves on (see CodeForm). This avoids a server-side redirect.
  return { redirectTo: safeNext(parsed.data.next, '/') };
}
