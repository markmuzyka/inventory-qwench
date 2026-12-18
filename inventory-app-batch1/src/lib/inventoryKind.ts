// Two kinds of inventory:
//   weekly = every supplier except Omar, once a week
//   omar   = only the Omar products, before each Omar delivery (Tue / Thu / Sun)
export type InventoryKind = 'weekly' | 'omar';

export function parseKind(value: unknown): InventoryKind {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'omar' ? 'omar' : 'weekly';
}

export function kindTitle(kind: InventoryKind): string {
  return kind === 'omar' ? 'Inventory · Omar' : 'Weekly Inventory';
}

export function startTitle(kind: InventoryKind): string {
  return kind === 'omar' ? 'Start: Omar' : 'Start: Main list';
}

export function startHref(kind: InventoryKind): string {
  // Always with ?kind=: /inventory/new on its own is the Main list / Omar chooser.
  return `/inventory/new?kind=${kind}`;
}
