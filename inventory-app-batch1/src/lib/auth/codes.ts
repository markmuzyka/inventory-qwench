import 'server-only';
import { pbkdf2, timingSafeEqual } from 'node:crypto';

// Checks a typed access code against its stored hash.
// Stored format (made by tools/hash-code.html):
//   pbkdf2$sha256$<iterations>$<salt in base64>$<hash in base64>
// The real code is never stored anywhere.
function derive(code: string, salt: Buffer, iterations: number, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    pbkdf2(code, salt, iterations, length, 'sha256', (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

export async function verifyCode(code: string, stored: string): Promise<boolean> {
  const parts = stored.trim().split('$');
  if (parts.length !== 5 || parts[0] !== 'pbkdf2' || parts[1] !== 'sha256') {
    console.warn(`Stored code hash has the wrong format (parts=${parts.length}, start=${parts[0]}).`);
    return false;
  }

  const iterations = Number(parts[2]);
  if (!Number.isInteger(iterations) || iterations < 100000 || iterations > 5000000) {
    console.warn('Stored code hash has an invalid iteration count.');
    return false;
  }

  const salt = Buffer.from(parts[3], 'base64');
  const expected = Buffer.from(parts[4], 'base64');
  if (salt.length === 0 || expected.length === 0) {
    console.warn('Stored code hash is missing its salt or hash part.');
    return false;
  }

  const actual = await derive(code, salt, iterations, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
