import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import ProductRow from '@/components/admin/ProductRow';
import { requireAdmin } from '@/lib/auth/session';
import { listAllCategories, listAllProducts, listAllSuppliers } from '@/lib/adminData';
import { cleanSearch } from '@/lib/reportsData';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';

export const dynamic = 'force-dynamic';

type Search = { [key: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminProductsPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();

  const q = cleanSearch(one(searchParams.q)).toLowerCase();
  const supplierFilter = one(searchParams.supplier) || '';
  const missing = one(searchParams.missing) === '1';
  const showInactive = one(searchParams.inactive) === '1';

  let problem: string | null = null;
  let suppliers: Awaited<ReturnType<typeof listAllSuppliers>> = [];
  let categories: Awaited<ReturnType<typeof listAllCategories>> = [];
  let products: Awaited<ReturnType<typeof listAllProducts>> = [];
  try {
    [suppliers, categories, products] = await Promise.all([listAllSuppliers(), listAllCategories(), listAllProducts()]);
  } catch (error) {
    console.error('Admin products failed:', error);
    problem = 'The products could not be loaded.';
  }

  const supplierName = new Map(suppliers.map((s) => [s.id, s.name]));
  const categoryName = new Map(categories.map((c) => [c.id, c]));
  const unitHints = Array.from(new Set(products.map((p) => (p.unit ?? '').trim()).filter((u) => u !== ''))).sort();

  const canMove = !q && !missing && !showInactive;

  const visible = products
    .filter((p) => {
      if (!showInactive && !p.is_active) return false;
      if (supplierFilter && p.list_supplier_id !== supplierFilter) return false;
      if (missing && (p.unit ?? '').trim() !== '') return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => {
      const sa = SUPPLIER_ORDER.indexOf(supplierName.get(a.list_supplier_id) ?? '');
      const sb = SUPPLIER_ORDER.indexOf(supplierName.get(b.list_supplier_id) ?? '');
      if (sa !== sb) return sa - sb;
      const ca = a.category_id ? (categoryName.get(a.category_id)?.sort_order ?? 0) : 0;
      const cb = b.category_id ? (categoryName.get(b.category_id)?.sort_order ?? 0) : 0;
      return ca - cb || a.sort_order - b.sort_order || a.name.localeCompare(b.name);
    });

  // group: supplier -> category
  type Block = { key: string; supplier: string; category: string | null; items: typeof visible };
  const blocks: Block[] = [];
  for (const p of visible) {
    const supplier = supplierName.get(p.list_supplier_id) ?? '?';
    const category = p.category_id ? (categoryName.get(p.category_id)?.name ?? null) : null;
    const key = `${p.list_supplier_id}|${p.category_id ?? ''}`;
    const last = blocks[blocks.length - 1];
    if (last && last.key === key) last.items.push(p);
    else blocks.push({ key, supplier, category, items: [p] });
  }

  return (
    <>
      <AppHeader title="Products" subtitle={`${visible.length} shown`} backHref="/admin" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {problem ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{problem}</p> : null}

        <Link href="/admin/products/new" className="block rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white shadow-sm">
          + Add a product
        </Link>
        <Link href="/admin/par-levels" className="block rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white shadow-sm">
          Par levels
        </Link>
        <Link href="/admin/units" className="block rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white shadow-sm">
          Units
        </Link>

        <form method="get" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="block text-sm font-semibold text-slate-700">
            Product name
            <input type="search" name="q" defaultValue={q} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-3 text-base" />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Section
            <select name="supplier" defaultValue={supplierFilter} className="mt-1 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
              <option value="">All sections</option>
              {[...suppliers]
                .sort((a, b) => SUPPLIER_ORDER.indexOf(a.name) - SUPPLIER_ORDER.indexOf(b.name))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex items-center gap-3 text-base">
            <input type="checkbox" name="missing" value="1" defaultChecked={missing} className="h-6 w-6" />
            Only products without a unit
          </label>
          <label className="flex items-center gap-3 text-base">
            <input type="checkbox" name="inactive" value="1" defaultChecked={showInactive} className="h-6 w-6" />
            Also show products that are not active
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/admin/products" className="flex min-h-[52px] items-center justify-center rounded-2xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-700">
              Clear
            </Link>
            <button type="submit" className="min-h-[52px] rounded-2xl bg-navy px-4 text-base font-bold text-white">
              Show
            </button>
          </div>
        </form>

        <p className="text-sm text-slate-600">
          Type a unit next to a product (for example “case”) and leave the field: it saves by itself. An orange frame
          means no unit yet. Changes apply to the next inventories.
        </p>

        <datalist id="unit-hints">
          {unitHints.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>

        {blocks.length === 0 && !problem ? <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">No products match.</p> : null}

        {blocks.map((block, blockIndex) => {
          const palette = supplierPalette(block.supplier);
          const showSupplier = blockIndex === 0 || blocks[blockIndex - 1].supplier !== block.supplier;
          return (
            <section key={`${block.key}-${blockIndex}`} className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
              {showSupplier ? (
                <h2 className="px-5 py-3 text-lg font-bold text-white" style={{ backgroundColor: palette.h }}>
                  {block.supplier}
                </h2>
              ) : null}
              {block.category ? (
                <div className="px-5 py-2 text-center text-base font-bold" style={{ backgroundColor: palette.s, color: palette.st }}>
                  {block.category}
                </div>
              ) : null}
              {block.items.map((p, index) => {
                const orderFrom = supplierName.get(p.order_supplier_id);
                return (
                  <ProductRow
                    key={p.id}
                    id={p.id}
                    name={p.name}
                    unit={p.unit}
                    active={p.is_active}
                    background={index % 2 === 0 ? palette.a : palette.b}
                    orderNote={orderFrom && p.order_supplier_id !== p.list_supplier_id ? `order from ${orderFrom}` : null}
                    canMove={canMove}
                    first={index === 0}
                    last={index === block.items.length - 1}
                    unitHints={unitHints}
                  />
                );
              })}
            </section>
          );
        })}
      </main>
    </>
  );
}
