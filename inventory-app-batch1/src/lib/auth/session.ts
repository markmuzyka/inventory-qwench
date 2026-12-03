import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIES, TTL_SECONDS, createToken, verifyToken, type Role } from '@/lib/auth/token';

export type Access = { employee: boolean; admin: boolean };

// Who is signed in right now? An administrator can also do everything
// an employee can.
export async function getAccess(): Promise<Access> {
  const jar = cookies();
  const admin = await verifyToken(jar.get(COOKIES.admin)?.value, 'admin');
  const employee = admin || (await verifyToken(jar.get(COOKIES.employee)?.value, 'employee'));
  return { employee, admin };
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
export async function assertAccess(role: Role): Promise<void> {
  const access = await getAccess();
  const allowed = role === 'admin' ? access.admin : access.employee;
  if (!allowed) throw new Error('Not allowed');
}

export async function startSession(role: Role): Promise<void> {
  const token = await createToken(role);
  cookies().set(COOKIES[role], token, {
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
}
