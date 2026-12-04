// Reading and showing the numbers employees type in.
// Allowed: whole numbers or up to 2 decimals (3, 2.5, 0.25). A comma is
// accepted as a decimal point (2,5). An empty field means "not entered".
export type ParsedQuantity = { ok: true; value: number | null } | { ok: false };

export function parseQuantity(input: string): ParsedQuantity {
  const text = input.trim().replace(',', '.');
  if (text === '') return { ok: true, value: null };
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return { ok: false };
  return { ok: true, value: Number(text) };
}

export function formatQuantity(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value);
}
