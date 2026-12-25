// The text behind "Copy list": only the supplier and what to buy, one product
// per line, so it is easy to read in a message.
export type OrderTextRow = { name: string; unit: string | null; qty: number };

export function orderListText(supplierName: string, rows: OrderTextRow[]): string {
  const lines = rows.map((row) => `${row.name} - ${row.qty}${row.unit ? ` ${row.unit}` : ''}`);
  return [supplierName.toUpperCase(), '', ...lines].join('\n');
}
