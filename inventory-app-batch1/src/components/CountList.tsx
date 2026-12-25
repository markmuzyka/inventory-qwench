'use client';

import { useRef, useState } from 'react';
import NoteIcon from '@/components/NoteIcon';
import SwipeRow from '@/components/SwipeRow';
import type { Palette } from '@/lib/supplierColors';

export type CountRow = {
  id: string;
  name: string;
  unit: string | null;
  inStock: string;
  order: string;
  note: string;
  // Set when the item is ordered from a different supplier than the list it is on.
  orderFrom: string | null;
  // The number from the last finished report, filled in by a swipe.
  last: { inStock: string; date: string } | null;
};

export type Status = 'pending' | 'saving' | 'saved' | 'error' | 'invalid';

type Props = {
  rows: CountRow[];
  palette: Palette;
  readOnly: boolean;
  status: Record<string, Status>;
  messages: Record<string, string>;
  banner: { text: string; style: string };
  onChange: (id: string, field: 'inStock' | 'order' | 'note', value: string) => void;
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
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  // Rows filled in by a swipe, with the number that was there before (for Undo).
  const [swiped, setSwiped] = useState<Record<string, string>>({});

  function fillLast(row: CountRow) {
    if (!row.last || row.inStock === row.last.inStock) return;
    setSwiped((s) => ({ ...s, [row.id]: row.inStock }));
    onChange(row.id, 'inStock', row.last.inStock);
  }

  function undoSwipe(row: CountRow) {
    const before = swiped[row.id];
    setSwiped(({ [row.id]: _done, ...rest }) => rest);
    onChange(row.id, 'inStock', before);
  }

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
        className="sticky top-0 z-10 grid grid-cols-[1fr_2.5rem_4.75rem_4.75rem] gap-2 px-5 py-2 text-sm font-bold"
        style={{ backgroundColor: palette.s, color: palette.st }}
      >
        <span>Item</span>
        <span className="text-center" aria-hidden="true">
          ?
        </span>
        <span className="text-center">In Stock</span>
        <span className="text-center">Order</span>
      </div>

      {!readOnly && rows.some((r) => r.last) ? (
        <p className="hidden bg-white px-5 py-2 text-sm text-slate-600 [@media(pointer:coarse)]:block">
          Swipe an item to the right <span aria-hidden="true">→</span> to copy In Stock from the last report.
        </p>
      ) : null}

      <ul>
        {rows.map((row, index) => {
          const state = status[row.id];
          const invalid = state === 'invalid';
          const failed = state === 'error';
          const hasNote = row.note.trim() !== '';
          const noteOpen = !!openNotes[row.id];
          const border = invalid || failed ? 'border-red-500' : 'border-slate-300 focus:border-navy';
          return (
            <li key={row.id}>
             <SwipeRow
              lastStock={row.last?.inStock ?? null}
              disabled={readOnly}
              style={{ backgroundColor: index % 2 === 0 ? palette.a : palette.b }}
              onSwipe={() => fillLast(row)}
             >
             <div className="grid grid-cols-[1fr_2.5rem_4.75rem_4.75rem] items-center gap-2">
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
                {!readOnly && row.last && row.id in swiped && row.inStock === row.last.inStock ? (
                  <p className="text-xs text-slate-600">
                    From {row.last.date}{' '}
                    <button
                      type="button"
                      aria-label={`${row.name}: undo the swipe`}
                      onClick={() => undoSwipe(row)}
                      className="-my-2 px-1 py-2 text-xs font-bold text-navy underline"
                    >
                      Undo
                    </button>
                  </p>
                ) : null}
              </div>

              {readOnly && !hasNote ? (
                <span />
              ) : (
                <NoteIcon
                  hasNote={hasNote}
                  open={noteOpen}
                  label={`${row.name}: note`}
                  onClick={() => setOpenNotes((o) => ({ ...o, [row.id]: !o[row.id] }))}
                />
              )}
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
             </div>
              {hasNote && !noteOpen ? (
                <button
                  type="button"
                  onClick={() => setOpenNotes((o) => ({ ...o, [row.id]: true }))}
                  className="mt-1 block w-full truncate rounded-lg bg-amber-100/80 px-3 py-1 text-left text-sm text-amber-900"
                >
                  📝 {row.note}
                </button>
              ) : null}
              {noteOpen ? (
                <div className="mt-2 rounded-2xl border-2 border-violet-200 bg-white p-3 shadow-sm">
                  <label htmlFor={`note-${row.id}`} className="text-sm font-bold text-violet-800">
                    Note for {row.name}
                  </label>
                  <p className="text-xs text-slate-500">Why this amount in stock, or why this order? (optional)</p>
                  <textarea
                    id={`note-${row.id}`}
                    value={row.note}
                    disabled={readOnly}
                    maxLength={500}
                    rows={3}
                    placeholder="For example: party on Friday, expecting more guests"
                    className="mt-2 w-full resize-y rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-violet-500 disabled:bg-slate-100"
                    onChange={(e: { target: HTMLTextAreaElement }) => onChange(row.id, 'note', e.target.value)}
                    onBlur={() => onBlurSave(row.id)}
                  />
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{row.note.length} / 500</span>
                    <button
                      type="button"
                      onClick={() => setOpenNotes((o) => ({ ...o, [row.id]: false }))}
                      className="rounded-lg bg-violet-600 px-4 py-1.5 text-sm font-bold text-white"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : null}
             </SwipeRow>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
