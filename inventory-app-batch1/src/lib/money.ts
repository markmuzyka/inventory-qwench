// Money calculator: values and math. All math is in whole CENTS (integers),
// so there are never rounding errors like 0.1 + 0.2.
// Used by the screen and by the server (which re-checks the total before saving).

export type Denom = { key: string; label: string; cents: number; note?: string };
export type SectionKey = 'notes' | 'coins' | 'rolls';

export const SECTIONS: { key: SectionKey; title: string; countLabel: string; denoms: Denom[] }[] = [
  {
    key: 'notes',
    title: 'Banknotes',
    countLabel: 'bills',
    denoms: [
      { key: 'n1', label: '$1', cents: 100 },
      { key: 'n2', label: '$2', cents: 200 },
      { key: 'n5', label: '$5', cents: 500 },
      { key: 'n10', label: '$10', cents: 1000 },
      { key: 'n20', label: '$20', cents: 2000 },
      { key: 'n50', label: '$50', cents: 5000 },
      { key: 'n100', label: '$100', cents: 10000 },
    ],
  },
  {
    key: 'coins',
    title: 'Coins',
    countLabel: 'coins',
    denoms: [
      { key: 'c1', label: '1¢', cents: 1, note: 'Penny' },
      { key: 'c5', label: '5¢', cents: 5, note: 'Nickel' },
      { key: 'c10', label: '10¢', cents: 10, note: 'Dime' },
      { key: 'c25', label: '25¢', cents: 25, note: 'Quarter' },
      { key: 'c50', label: '50¢', cents: 50, note: 'Half dollar' },
      { key: 'c100', label: '$1', cents: 100, note: 'Dollar coin' },
    ],
  },
  {
    key: 'rolls',
    title: 'Rolled Coins',
    countLabel: 'rolls',
    // Standard US coin rolls: 50 pennies, 40 nickels, 50 dimes, 40 quarters,
    // 20 half dollars, 25 dollar coins.
    denoms: [
      { key: 'r1', label: '1¢ roll', cents: 50, note: '50 pennies' },
      { key: 'r5', label: '5¢ roll', cents: 200, note: '40 nickels' },
      { key: 'r10', label: '10¢ roll', cents: 500, note: '50 dimes' },
      { key: 'r25', label: '25¢ roll', cents: 1000, note: '40 quarters' },
      { key: 'r50', label: '50¢ roll', cents: 1000, note: '20 half dollars' },
      { key: 'r100', label: '$1 roll', cents: 2500, note: '25 dollar coins' },
    ],
  },
];

export const MAX_COUNT = 100000;
export const ALL_KEYS: string[] = SECTIONS.flatMap((s) => s.denoms.map((d) => d.key));

export type Counts = Record<string, number>; // key -> how many (whole number)

export type Totals = { notes: number; coins: number; rolls: number; total: number }; // cents

export function calculate(counts: Counts, enabled: Record<SectionKey, boolean> = { notes: true, coins: true, rolls: true }): Totals {
  const out: Totals = { notes: 0, coins: 0, rolls: 0, total: 0 };
  for (const section of SECTIONS) {
    if (!enabled[section.key]) continue;
    let sum = 0;
    for (const d of section.denoms) sum += (counts[d.key] ?? 0) * d.cents;
    out[section.key] = sum;
    out.total += sum;
  }
  return out;
}

export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  const dollars = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}

// "12abc" -> 12, "" -> 0, huge numbers are capped.
export function parseCount(text: string): number {
  const digits = text.replace(/\D/g, '').slice(0, 7);
  if (digits === '') return 0;
  return Math.min(MAX_COUNT, Number.parseInt(digits, 10));
}
