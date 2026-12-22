// Login tokens. This file is "edge safe" (it only uses the "jose" library),
// so both the middleware and the server code can use it.
import { SignJWT, jwtVerify } from 'jose';

// 'test' is the test profile: it can do everything, but only in the test copy
// of the data (see src/lib/supabase.ts).
export type Role = 'employee' | 'admin' | 'test';

export const COOKIES = { employee: 'inv_employee', admin: 'inv_admin', test: 'inv_test' } as const;

// Employees stay signed in for 30 days. Administrators only for 2 hours.
// The test profile ends after 12 hours, so nobody stays in it by accident.
export const TTL_SECONDS = { employee: 60 * 60 * 24 * 30, admin: 60 * 60 * 2, test: 60 * 60 * 12 } as const;

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be set and be at least 32 characters long');
  }
  return new TextEncoder().encode(secret);
}

export async function createToken(role: Role): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS[role]}s`)
    .sign(secretKey());
}

// True only if the token is genuine, not expired, and made for exactly this role.
export async function verifyToken(token: string | undefined, expected: Role): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });
    return payload.role === expected;
  } catch {
    return false;
  }
}
