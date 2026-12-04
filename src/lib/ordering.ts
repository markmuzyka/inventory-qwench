// Moving one item up or down in a list that has a sort number.
// Numbers in the database may repeat (many 0s), so the list is first
// renumbered 1, 2, 3 ... and then two neighbors swap places.
export type Sortable = { id: string; sort_order: number; name: string };

export function moveInList(items: Sortable[], id: string, direction: 'up' | 'down'): { id: string; sort_order: number }[] {
  const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const index = sorted.findIndex((i) => i.id === id);
  if (index === -1) return [];
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= sorted.length) return [];
  const order = sorted.map((i) => i.id);
  [order[index], order[target]] = [order[target], order[index]];
  const before = new Map(sorted.map((i) => [i.id, i.sort_order]));
  return order
    .map((itemId, position) => ({ id: itemId, sort_order: position + 1 }))
    .filter((u) => before.get(u.id) !== u.sort_order);
}
