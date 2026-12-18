import { notFound } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import ProductForm from '@/components/admin/ProductForm';
import { requireAdmin } from '@/lib/auth/session';
import { getProductById, getProductParLevel, listAllCategories, listAllProducts, listAllSuppliers } from '@/lib/adminData';
import { SUPPLIER_ORDER } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function EditProductPage({ params }: { params: { productId: string } }) {
  await requireAdmin();
  if (!isUuid(params.productId)) notFound();
  const product = await getProductById(params.productId);
  if (!product) notFound();

  const [suppliers, categories, products, parLevel] = await Promise.all([
    listAllSuppliers(),
    listAllCategories(),
    listAllProducts(),
    getProductParLevel(product.id),
  ]);
  const sorted = [...suppliers].sort((a, b) => SUPPLIER_ORDER.indexOf(a.name) - SUPPLIER_ORDER.indexOf(b.name));
  const options = sorted.map((s) => ({ id: s.id, name: s.name }));
  const current = options.filter((o) => o.id === product.list_supplier_id);
  const categoriesBySupplier: Record<string, { id: string; name: string }[]> = {
    [product.list_supplier_id]: categories
      .filter((c) => c.supplier_id === product.list_supplier_id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((c) => ({ id: c.id, name: c.name })),
  };
  const unitHints = Array.from(new Set(products.map((p) => (p.unit ?? '').trim()).filter((u) => u !== ''))).sort();

  return (
    <>
      <AppHeader title="Edit product" subtitle={product.name} backHref="/admin/products" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {!product.is_active ? (
          <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">This product is not active. It does not appear in new inventories.</p>
        ) : null}
        <ProductForm
          mode="edit"
          productId={product.id}
          listSuppliers={current}
          suppliers={options}
          categoriesBySupplier={categoriesBySupplier}
          unitHints={unitHints}
          initial={{
            listSupplierId: product.list_supplier_id,
            categoryId: product.category_id,
            orderSupplierId: product.order_supplier_id,
            name: product.name,
            unit: product.unit ?? '',
            parLevel: parLevel === null ? '' : String(parLevel),
          }}
        />
      </main>
    </>
  );
}
