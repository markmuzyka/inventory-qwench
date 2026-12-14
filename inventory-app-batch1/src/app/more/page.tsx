import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import { requireEmployee } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function MorePage() {
  await requireEmployee();
  return (
    <>
      <AppHeader title="More" subtitle="Extra tools" backHref="/" />
      <main className="mx-auto max-w-3xl space-y-3 px-5 py-6">
        <Link
          href="/more/money"
          className="flex min-h-[84px] items-center gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm active:opacity-90"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-3xl text-white shadow">
            $
          </span>
          <span>
            <span className="block text-lg font-bold text-slate-900">Money Calculator</span>
            <span className="mt-0.5 block text-sm text-slate-600">Count bills, coins and rolls. Save a register report.</span>
          </span>
        </Link>
      </main>
    </>
  );
}
