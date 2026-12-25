// A row of the inventory, copied from the catalog when the count started.
export type SessionItem = {
  id: string;
  product_id: string | null;
  position: number;
  list_supplier_name: string;
  category_name: string | null;
  product_name: string;
  unit: string | null;
  in_stock: number | null;
  order_qty: number | null;
  order_supplier_name: string;
  note: string | null;
};

// One screen of the count: one category of one supplier
// (a supplier without categories, like Company, is a single group).
export type Group = {
  index: number;
  supplier: string;
  category: string | null;
  items: SessionItem[];
};

export function buildGroups(items: SessionItem[]): Group[] {
  const sorted = [...items].sort((a, b) => a.position - b.position);
  const groups: Group[] = [];
  for (const item of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.supplier === item.list_supplier_name && last.category === item.category_name) {
      last.items.push(item);
    } else {
      groups.push({
        index: groups.length,
        supplier: item.list_supplier_name,
        category: item.category_name,
        items: [item],
      });
    }
  }
  return groups;
}

export function isCounted(item: SessionItem): boolean {
  return item.in_stock !== null;
}

export function progress(items: SessionItem[]): { total: number; counted: number } {
  return { total: items.length, counted: items.filter(isCounted).length };
}

export function hasOrder(item: SessionItem): boolean {
  return (item.order_qty ?? 0) > 0;
}

export function groupLabel(group: Group): string {
  return group.category ?? 'All items';
}
