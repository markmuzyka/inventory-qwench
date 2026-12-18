import AppHeader from '@/components/AppHeader';
import UnitsManager from '@/components/admin/UnitsManager';
import { requireAdmin } from '@/lib/auth/session';
import { listAllProducts } from '@/lib/adminData';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function UnitsPage() {
  await requireAdmin();
  let units: { unit: string; count: number }[] = [];
  let missing = 0;
  let problem: string | null = null;
  try {
    const products = await listAllProducts();
    const counts = new Map<string, number>();
    for (const p of products) {
      const unit = (p.unit ?? '').trim();
      if (unit === '') {
        if (p.is_active) missing++;
        continue;
      }
      counts.set(unit, (counts.get(unit) ?? 0) + 1);
    }
    units = Array.from(counts.entries())
      .map(([unit, count]) => ({ unit, count }))
      .sort((a, b) => a.unit.localeCompare(b.unit));
  } catch (error) {
    console.error('Units page failed:', error);
    problem = 'The units could not be loaded.';
  }
  return (
    <>
      <AppHeader title="Units" subtitle="case, lb, pcs …" backHref="/admin/products" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {problem ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{problem}</p> : null}
        {missing > 0 ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-900">
            <p className="font-semibold">{missing} active products have no unit yet.</p>
            <Link href="/admin/products?missing=1" className="mt-1 inline-block font-bold underline">
              Fill them in
            </Link>
          </div>
        ) : null}
        <UnitsManager units={units} />
        <p className="text-sm text-slate-600">
          A unit is just a word shown next to the product, for example “case”. Renaming a unit here changes it on every
          product that uses it, for the next inventories. Finished inventories keep their old words.
        </p>
      </main>
    </>
  );
}
