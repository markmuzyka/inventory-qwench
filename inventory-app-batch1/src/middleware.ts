import { NextResponse, type NextRequest } from 'next/server';
import { COOKIES, verifyToken } from '@/lib/auth/token';

// Runs before every page. Visitors without a valid sign-in are sent to the
// access screen. Pages and actions ALSO check on the server, so this is only
// the first of two locks.
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // The reminder check is called by the database, which cannot sign in. It has its own secret.
  if (
    pathname === '/access' ||
    pathname === '/admin/login' ||
    pathname === '/api/setup-check' ||
    pathname === '/api/cron/inventory-reminder'
  ) {
    return NextResponse.next();
  }

  // Test profile: every page, but only the test copy of the data.
  const testCookie = request.cookies.get(COOKIES.test)?.value;
  if (testCookie) {
    if (await verifyToken(testCookie, 'test')) return NextResponse.next();
    return NextResponse.redirect(new URL('/access', request.url));
  }

  const adminOk = await verifyToken(request.cookies.get(COOKIES.admin)?.value, 'admin');

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (adminOk) return NextResponse.next();
    return NextResponse.redirect(new URL('/admin/login', request.url));
  }

  const employeeOk =
    adminOk || (await verifyToken(request.cookies.get(COOKIES.employee)?.value, 'employee'));
  if (employeeOk) return NextResponse.next();

  const url = new URL('/access', request.url);
  if (pathname !== '/') url.searchParams.set('next', pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except Next.js internal files and files with an extension
  // (images, icons, the web manifest).
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
