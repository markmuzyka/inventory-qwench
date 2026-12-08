'use client';

import { useRef } from 'react';
import type { Palette } from '@/lib/supplierColors';

export type CountRow = {
  id: string;
  name: string;
  unit: string | null;
  inStock: string;
  order: string;
  // Set when the item is ordered from a different supplier than the list it is on.
  orderFrom: string | null;
};

export type Status = 'pending' | 'saving' | 'saved' | 'error' | 'invalid';

type Props = {
  rows: CountRow[];
  palette: Palette;
  readOnly: boolean;
  status: Record<string, Status>;
  messages: Record<string, string>;
  banner: { text: string; style: string };
  onChange: (id: string, field: 'inStock' | 'order', value: string) => void;
  onBlurSave: (id: string) => void;
  onRetry: (id: string) => void;
};

// The list of one category. It only shows the numbers; the saving is done by
// InventoryApp, which keeps all numbers in memory (so nothing is lost when
// you move between categories).
export default function CountList({
  rows,
  palette,
  readOnly,
  status,
  messages,
  banner,
  onChange,
  onBlurSave,
  onRetry,
}: Props) {
  const listRef = useRef<HTMLDivElement | null>(null);

  // Enter moves to the next field, like a form on paper.
  function onKey(event: { key: string; currentTarget: HTMLInputElement; preventDefault: () => void }) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const fields = Array.from(listRef.current?.querySelectorAll('input:not(:disabled)') ?? []) as HTMLInputElement[];
    const index = fields.indexOf(event.currentTarget);
    const next = fields[index + 1];
    if (next) next.focus();
    else event.currentTarget.blur();
  }

  const counted = rows.filter((r) => r.inStock.trim() !== '').length;
  const inputBase =
    'h-12 w-full rounded-xl border-2 bg-white px-2 text-center text-lg font-semibold outline-none disabled:bg-slate-100 disabled:text-slate-700';

  return (
    <div ref={listRef}>
      <div className={`flex items-center justify-between px-5 py-2 text-sm font-semibold ${banner.style}`} aria-live="polite">
        <span>{banner.text}</span>
        <span>
          {counted} of {rows.length} counted
        </span>
      </div>

      <div
        className="sticky top-0 z-10 grid grid-cols-[1fr_5.5rem_5.5rem] gap-2 px-5 py-2 text-sm font-bold"
        style={{ backgroundColor: palette.s, color: palette.st }}
      >
        <span>Item</span>
        <span className="text-center">In Stock</span>
        <span className="text-center">Order</span>
      </div>

      <ul>
        {rows.map((row, index) => {
          const state = status[row.id];
          const invalid = state === 'invalid';
          const failed = state === 'error';
          const border = invalid || failed ? 'border-red-500' : 'border-slate-300 focus:border-navy';
          return (
            <li
              key={row.id}
              className="grid grid-cols-[1fr_5.5rem_5.5rem] items-center gap-2 px-5 py-2"
              style={{ backgroundColor: index % 2 === 0 ? palette.a : palette.b }}
            >
              <div className="min-w-0">
                <p className="text-base font-semibold leading-tight text-slate-900">
                  {row.name}
                  {row.unit ? <span className="ml-1 text-sm font-normal text-slate-600">({row.unit})</span> : null}
                </p>
                {row.orderFrom ? <p className="text-xs font-semibold text-slate-700">Order from {row.orderFrom}</p> : null}
                {invalid ? <p className="text-xs text-red-700">Use a number like 3 or 2.5</p> : null}
                {failed ? (
                  <p className="text-xs text-red-700">
                    {messages[row.id] ?? 'Could not save.'}{' '}
                    <button type="button" onClick={() => onRetry(row.id)} className="font-bold underline">
                      Retry
                    </button>
                  </p>
                ) : null}
                {state === 'saving' || state === 'pending' ? <p className="text-xs text-slate-600">Saving…</p> : null}
                {state === 'saved' ? <p className="text-xs text-green-700">✓ Saved</p> : null}
              </div>

              <input
                type="text"
                inputMode="decimal"
                enterKeyHint="next"
                autoComplete="off"
                aria-label={`${row.name}: in stock`}
                value={row.inStock}
                disabled={readOnly}
                className={`${inputBase} ${border}`}
                onChange={(e: { target: HTMLInputElement }) => onChange(row.id, 'inStock', e.target.value)}
                onBlur={() => onBlurSave(row.id)}
                onFocus={(e: { target: HTMLInputElement }) => e.target.select()}
                onKeyDown={onKey}
              />
              <input
                type="text"
                inputMode="decimal"
                enterKeyHint="next"
                autoComplete="off"
                aria-label={`${row.name}: order`}
                value={row.order}
                disabled={readOnly}
                className={`${inputBase} ${border}`}
                onChange={(e: { target: HTMLInputElement }) => onChange(row.id, 'order', e.target.value)}
                onBlur={() => onBlurSave(row.id)}
                onFocus={(e: { target: HTMLInputElement }) => e.target.select()}
                onKeyDown={onKey}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
