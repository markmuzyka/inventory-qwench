// Two kinds of inventory:
//   weekly = every supplier except Omar, once a week
//   omar   = only the Omar products, before each Omar delivery (Tue / Thu / Sun)
export type InventoryKind = 'weekly' | 'omar';

export function parseKind(value: unknown): InventoryKind {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'omar' ? 'omar' : 'weekly';
}

export function kindTitle(kind: InventoryKind): string {
  return kind === 'omar' ? 'Omar Count' : 'Weekly Inventory';
}

export function startTitle(kind: InventoryKind): string {
  return kind === 'omar' ? 'Start Omar Count' : 'Start Weekly Inventory';
}

export function startHref(kind: InventoryKind): string {
  return kind === 'omar' ? '/inventory/new?kind=omar' : '/inventory/new';
}
