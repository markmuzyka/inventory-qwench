import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import { requireAdmin } from '@/lib/auth/session';
import { listAllCategories, listAllEmployees, listAllProducts, listAllSuppliers } from '@/lib/adminData';

export const dynamic = 'force-dynamic';

function Tile({ href, title, hint }: { href: string; title: string; hint: string }) {
  return (
    <Link href={href} className="block min-h-[76px] rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm active:opacity-90">
      <span className="block text-lg font-bold text-slate-900">{title}</span>
      <span className="mt-0.5 block text-sm text-slate-600">{hint}</span>
    </Link>
  );
}

export default async function AdminPage() {
  await requireAdmin();

  let counts: { products: number; inactive: number; noUnit: number; employees: number; categories: number; suppliers: number } | null = null;
  try {
    const [products, employees, categories, suppliers] = await Promise.all([
      listAllProducts(),
      listAllEmployees(),
      listAllCategories(),
      listAllSuppliers(),
    ]);
    const active = products.filter((p) => p.is_active);
    counts = {
      products: active.length,
      inactive: products.length - active.length,
      noUnit: active.filter((p) => !p.unit || p.unit.trim() === '').length,
      employees: employees.filter((e) => e.is_active).length,
      categories: categories.length,
      suppliers: suppliers.length,
    };
  } catch (error) {
    console.error('Admin dashboard failed:', error);
  }

  return (
    <>
      <AppHeader title="Admin Panel" subtitle="Products, employees and more" backHref="/" />
      <main className="mx-auto max-w-3xl space-y-3 px-5 py-6">
        {!counts ? (
          <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
            The numbers could not be loaded, but you can still open the pages below.
          </p>
        ) : null}
        <Tile
          href="/admin/products"
          title="Products"
          hint={counts ? `${counts.products} active${counts.inactive ? ` · ${counts.inactive} not active` : ''}${counts.noUnit ? ` · ${counts.noUnit} without a unit` : ''}` : 'Add, edit, turn off'}
        />
        <Tile href="/admin/categories" title="Categories" hint={counts ? `${counts.categories} categories` : 'Names and order'} />
        <Tile href="/admin/suppliers" title="Suppliers" hint="Minimums, delivery days and reminders" />
        <Tile href="/admin/employees" title="Employees" hint={counts ? `${counts.employees} active` : 'Add and turn off'} />
        <Tile href="/admin/reminders" title="Telegram reminders" hint="When an inventory is not finished in time" />
        <Tile href="/admin/register-reports" title="Register reports" hint="Cash counts saved from the Money Calculator" />
        <Tile href="/admin/audit" title="History of changes" hint="Who changed what, and when" />
      </main>
    </>
  );
}
