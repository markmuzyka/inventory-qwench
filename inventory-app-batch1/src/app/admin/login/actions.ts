'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { env } from '@/lib/env';
import { verifyCode } from '@/lib/auth/codes';
import { startSession } from '@/lib/auth/session';
import { clientIpHash, isBlocked, recordAttempt } from '@/lib/auth/throttle';
import type { AccessState } from '@/app/access/types';

const schema = z.object({ code: z.string().min(1).max(200) });

// Administrator code check. Runs on the server only.
export async function submitAdminCode(_prev: AccessState, formData: FormData): Promise<AccessState> {
  const parsed = schema.safeParse({ code: formData.get('code') ?? '' });
  if (!parsed.success) return { error: 'Please enter the administrator code.' };

  const ipHash = clientIpHash();
  let ok = false;
  try {
    if (await isBlocked('admin', ipHash)) {
      return { error: 'Too many wrong attempts. Please wait 15 minutes and try again.' };
    }
    ok = await verifyCode(parsed.data.code, env.adminCodeHash());
    await recordAttempt('admin', ipHash, ok);
  } catch (error) {
    console.error('Admin access check failed:', error);
    return { error: 'The app is not set up correctly yet. Please check the environment variables.' };
  }

  if (!ok) return { error: 'That code is not correct.' };

  await startSession('admin');
  redirect('/admin');
}
