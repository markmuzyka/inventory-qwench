import AppHeader from '@/components/AppHeader';
import CategoriesManager from '@/components/admin/CategoriesManager';
import { requireAdmin } from '@/lib/auth/session';
import { listAllCategories, listAllSuppliers } from '@/lib/adminData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';

export const dynamic = 'force-dynamic';

export default async function CategoriesPage() {
  await requireAdmin();
  let problem: string | null = null;
  let sections: Parameters<typeof CategoriesManager>[0]['sections'] = [];
  try {
    const [suppliers, categories] = await Promise.all([listAllSuppliers(), listAllCategories()]);
    sections = [...suppliers]
      .sort((a, b) => SUPPLIER_ORDER.indexOf(a.name) - SUPPLIER_ORDER.indexOf(b.name))
      .map((s) => ({
        supplierId: s.id,
        supplierName: s.name,
        palette: supplierPalette(s.name),
        categories: categories
          .filter((c) => c.supplier_id === s.id)
          .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
          .map((c) => ({ id: c.id, name: c.name })),
      }));
  } catch (error) {
    console.error('Categories page failed:', error);
    problem = 'The categories could not be loaded.';
  }
  return (
    <>
      <AppHeader title="Categories" subtitle="Names and order" backHref="/admin" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {problem ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{problem}</p> : null}
        <CategoriesManager sections={sections} />
      </main>
    </>
  );
}
