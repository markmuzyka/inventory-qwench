import { expect, it } from 'vitest';
import { pickLastCounts } from '@/lib/lastCounts';

it('takes the newest number, and an older one when the newest report left it empty', () => {
  const last = pickLastCounts([
    {
      session_date: '2026-12-18',
      items: [
        { product_id: 'milk', in_stock: 0 },
        { product_id: 'eggs', in_stock: null },
        { product_id: null, in_stock: 9 },
      ],
    },
    {
      session_date: '2026-12-11',
      items: [
        { product_id: 'milk', in_stock: 5 },
        { product_id: 'eggs', in_stock: '2.50' },
      ],
    },
  ]);
  expect(Object.fromEntries(last)).toEqual({
    milk: { inStock: 0, date: '2026-12-18' },
    eggs: { inStock: 2.5, date: '2026-12-11' },
  });
});

it('has nothing before the first report', () => {
  expect(pickLastCounts([]).size).toBe(0);
});
