import type { Metadata, Viewport } from 'next';
import { inTestProfile } from '@/lib/auth/profile';
import './globals.css';

export const metadata: Metadata = {
  title: 'Inventory',
  description: 'Weekly inventory and supplier orders',
  robots: { index: false, follow: false },
  applicationName: 'Inventory',
  appleWebApp: { capable: true, title: 'Inventory', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1F3864',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {/* Also printed, so a test list is never mistaken for a real one. */}
        {inTestProfile() ? (
          <p className="bg-amber-300 px-5 py-2 text-center text-sm font-bold text-slate-900">
            TEST PROFILE · nothing here changes the real data
          </p>
        ) : null}
        {children}
      </body>
    </html>
  );
}
