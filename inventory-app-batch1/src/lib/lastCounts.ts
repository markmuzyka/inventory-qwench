// What was counted for each product last time. Used to fill In Stock with a
// swipe while counting.
export type LastCount = { inStock: number; date: string };

export type FinishedCount = {
  session_date: string;
  items: { product_id: string | null; in_stock: number | string | null }[];
};

// "reports" must be newest first. A product that was left empty in the newest
// report takes its number from the report before it, and so on.
export function pickLastCounts(reports: FinishedCount[]): Map<string, LastCount> {
  const last = new Map<string, LastCount>();
  for (const report of reports) {
    for (const item of report.items) {
      if (item.product_id === null || item.in_stock === null || last.has(item.product_id)) continue;
      last.set(item.product_id, { inStock: Number(item.in_stock), date: report.session_date });
    }
  }
  return last;
}
