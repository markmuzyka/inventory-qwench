import AppHeader from '@/components/AppHeader';
import ProductForm from '@/components/admin/ProductForm';
import { requireAdmin } from '@/lib/auth/session';
import { listAllCategories, listAllProducts, listAllSuppliers } from '@/lib/adminData';
import { SUPPLIER_ORDER } from '@/lib/supplierColors';

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  await requireAdmin();
  const [suppliers, categories, products] = await Promise.all([listAllSuppliers(), listAllCategories(), listAllProducts()]);
  const sorted = [...suppliers].sort((a, b) => SUPPLIER_ORDER.indexOf(a.name) - SUPPLIER_ORDER.indexOf(b.name));
  const options = sorted.map((s) => ({ id: s.id, name: s.name }));
  const categoriesBySupplier: Record<string, { id: string; name: string }[]> = {};
  for (const s of sorted) {
    categoriesBySupplier[s.id] = categories
      .filter((c) => c.supplier_id === s.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((c) => ({ id: c.id, name: c.name }));
  }
  const unitHints = Array.from(new Set(products.map((p) => (p.unit ?? '').trim()).filter((u) => u !== ''))).sort();
  const first = options[0]?.id ?? '';
  return (
    <>
      <AppHeader title="Add a product" backHref="/admin/products" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        <ProductForm
          mode="add"
          listSuppliers={options}
          suppliers={options}
          categoriesBySupplier={categoriesBySupplier}
          unitHints={unitHints}
          initial={{ listSupplierId: first, categoryId: null, orderSupplierId: first, name: '', unit: '', parLevel: '' }}
        />
      </main>
    </>
  );
}
