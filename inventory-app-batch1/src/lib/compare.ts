// Comparing two inventories, without the database (easy to test).
export type CmpItem = {
  product_id: string | null;
  position: number;
  list_supplier_name: string;
  category_name: string | null;
  product_name: string;
  unit: string | null;
  in_stock: number | null;
  order_qty: number | null;
};

export type CmpRow = {
  key: string;
  supplier: string;
  category: string | null;
  name: string;
  unit: string | null;
  position: number;
  stockA: number | null;
  stockB: number | null;
  orderA: number | null;
  orderB: number | null;
  stockDelta: number | null;
  inA: boolean;
  inB: boolean;
};

function keyOf(item: CmpItem): string {
  return item.product_id ?? `${item.list_supplier_name}|${item.category_name ?? ''}|${item.product_name}`;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function compareInventories(a: CmpItem[], b: CmpItem[]): CmpRow[] {
  const map = new Map<string, CmpRow>();
  for (const item of a) {
    map.set(keyOf(item), {
      key: keyOf(item),
      supplier: item.list_supplier_name,
      category: item.category_name,
      name: item.product_name,
      unit: item.unit,
      position: item.position,
      stockA: item.in_stock,
      stockB: null,
      orderA: item.order_qty,
      orderB: null,
      stockDelta: null,
      inA: true,
      inB: false,
    });
  }
  for (const item of b) {
    const existing = map.get(keyOf(item));
    if (existing) {
      existing.stockB = item.in_stock;
      existing.orderB = item.order_qty;
      existing.inB = true;
      // the newer inventory decides the position and the names
      existing.position = item.position;
      existing.supplier = item.list_supplier_name;
      existing.category = item.category_name;
      existing.name = item.product_name;
    } else {
      map.set(keyOf(item), {
        key: keyOf(item),
        supplier: item.list_supplier_name,
        category: item.category_name,
        name: item.product_name,
        unit: item.unit,
        position: item.position,
        stockA: null,
        stockB: item.in_stock,
        orderA: null,
        orderB: item.order_qty,
        stockDelta: null,
        inA: false,
        inB: true,
      });
    }
  }
  const rows = Array.from(map.values());
  for (const row of rows) {
    row.stockDelta = row.stockA !== null && row.stockB !== null ? round2(row.stockB - row.stockA) : null;
  }
  return rows.sort((x, y) => x.position - y.position);
}

// A row is "changed" when stock or order differs, or the product exists in only one inventory.
export function isChanged(row: CmpRow): boolean {
  if (row.inA !== row.inB) return true;
  return (row.stockA ?? null) !== (row.stockB ?? null) || (row.orderA ?? null) !== (row.orderB ?? null);
}
