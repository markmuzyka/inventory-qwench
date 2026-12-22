import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { inTestProfile } from '@/lib/auth/profile';
import { COOKIES, TTL_SECONDS, createToken, verifyToken, type Role } from '@/lib/auth/token';

export type Access = { employee: boolean; admin: boolean; test: boolean };

// Who is signed in right now? An administrator can also do everything
// an employee can.
export async function getAccess(): Promise<Access> {
  const jar = cookies();
  // With a test cookie the database is the test copy, so real sign-ins do not
  // count: it is either a genuine test sign-in or nothing.
  if (inTestProfile()) {
    const test = await verifyToken(jar.get(COOKIES.test)?.value, 'test');
    return { employee: test, admin: test, test };
  }
  const admin = await verifyToken(jar.get(COOKIES.admin)?.value, 'admin');
  const employee = admin || (await verifyToken(jar.get(COOKIES.employee)?.value, 'employee'));
  return { employee, admin, test: false };
}

// For pages: send the visitor to the right sign-in screen.
export async function requireEmployee(): Promise<Access> {
  const access = await getAccess();
  if (!access.employee) redirect('/access');
  return access;
}

export async function requireAdmin(): Promise<Access> {
  const access = await getAccess();
  if (!access.admin) redirect('/admin/login');
  return access;
}

// For actions that change data: stop with an error instead of redirecting.
export async function assertAccess(role: 'employee' | 'admin'): Promise<void> {
  const access = await getAccess();
  const allowed = role === 'admin' ? access.admin : access.employee;
  if (!allowed) throw new Error('Not allowed');
}

export async function startSession(role: Role): Promise<void> {
  const token = await createToken(role);
  const jar = cookies();
  // A browser is in the test profile or in the real one, never in both.
  if (role === 'test') {
    jar.delete(COOKIES.employee);
    jar.delete(COOKIES.admin);
  } else {
    jar.delete(COOKIES.test);
  }
  jar.set(COOKIES[role], token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: TTL_SECONDS[role],
  });
}

export function endSessions(): void {
  const jar = cookies();
  jar.delete(COOKIES.employee);
  jar.delete(COOKIES.admin);
  jar.delete(COOKIES.test);
}
