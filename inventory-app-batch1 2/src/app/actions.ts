'use server';

import { endSessions } from '@/lib/auth/session';

export async function signOut(): Promise<void> {
  endSessions();
}
