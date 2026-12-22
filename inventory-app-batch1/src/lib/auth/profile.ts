import 'server-only';
import { cookies } from 'next/headers';
import { COOKIES } from '@/lib/auth/token';

// Is this browser in the test profile? This is the one place that decides it,
// so the sign-in check and the database always agree.
// Right after a cookie is deleted, Next.js still lists it with an empty value
// until the request ends; that counts as "no".
export function inTestProfile(): boolean {
  return Boolean(cookies().get(COOKIES.test)?.value);
}
