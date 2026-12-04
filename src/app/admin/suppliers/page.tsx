import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import { requireAdmin } from '@/lib/auth/session';
import { listAllSuppliers } from '@/lib/adminData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';

export const dynamic = 'force-dynamic';

export default async function AdminSuppliersPage() {
  await requireAdmin();
  let suppliers: Awaited<ReturnType<typeof listAllSuppliers>> = [];
  let problem: string | null = null;
  try {
    suppliers = await listAllSuppliers();
  } catch (error) {
    console.error('Suppliers page failed:', error);
    problem = 'The suppliers could not be loaded.';
  }
  const sorted = [...suppliers].sort((a, b) => SUPPLIER_ORDER.indexOf(a.name) - SUPPLIER_ORDER.indexOf(b.name));
  return (
    <>
      <AppHeader title="Suppliers" subtitle="Minimums, delivery days and reminders" backHref="/admin" />
      <main className="mx-auto max-w-3xl space-y-3 px-5 py-6">
        {problem ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{problem}</p> : null}
        {sorted.map((s) => (
          <Link
            key={s.id}
            href={`/admin/suppliers/${s.id}`}
            className="block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="px-5 py-3 text-lg font-bold text-white" style={{ backgroundColor: supplierPalette(s.name).h }}>
              {s.name}
            </div>
            <p className="px-5 py-3 text-sm text-slate-700">
              {s.min_items ? `Minimum ${s.min_items} items. ` : ''}
              {s.order_frequency === 'delivery_days' ? 'Delivery on chosen days. ' : s.order_frequency === 'weekly' ? 'Ordered once a week. ' : ''}
              {s.reminder_text ?? (s.min_items || s.order_frequency ? '' : 'No special rules.')}
            </p>
          </Link>
        ))}
        <p className="text-sm text-slate-600">
          Supplier names and colors are part of the app design and cannot be changed here.
        </p>
      </main>
    </>
  );
}
