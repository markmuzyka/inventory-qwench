'use server';

import { redirect } from 'next/navigation';
import { endSessions } from '@/lib/auth/session';

export async function signOut() {
  endSessions();
  redirect('/access');
}
