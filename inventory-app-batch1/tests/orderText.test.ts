import { describe, expect, it } from 'vitest';
import { orderListText } from '@/lib/orderText';

describe('orderListText', () => {
  it('has only the supplier and what to buy', () => {
    const rows = [
      { name: 'Avocado', unit: 'case', qty: 2, category: 'Vegetables', stock: 1, note: 'soft ones' },
      { name: 'Lemon', unit: null, qty: 2.5, category: 'Fruits & Juice', stock: null, note: null },
    ];
    expect(orderListText('Omar', rows)).toBe('OMAR\n\nAvocado - 2 case\nLemon - 2.5');
  });
});
