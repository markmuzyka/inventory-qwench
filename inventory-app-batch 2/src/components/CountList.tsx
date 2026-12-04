'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { saveCount } from '@/app/inventory/[sessionId]/actions';
import type { SaveResult } from '@/app/inventory/types';
import { parseQuantity } from '@/lib/quantity';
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

type Status = 'pending' | 'saving' | 'saved' | 'error' | 'invalid';

type Props = {
  sessionId: string;
  rows: CountRow[];
  palette: Palette;
  readOnly: boolean;
};

const SAVE_DELAY_MS = 700;

// The counting list. Every change is saved automatically a moment after the
// employee stops typing (and immediately when they leave the field).
export default function CountList({ sessionId, rows: initialRows, palette, readOnly }: Props) {
  const [rows, setRows] = useState<CountRow[]>(initialRows);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});

  const rowsRef = useRef<CountRow[]>(rows);
  rowsRef.current = rows;
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const versions = useRef<Map<string, number>>(new Map());
  const unsaved = useRef<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement | null>(null);

  const flush = useCallback(
    async (id: string) => {
      const timer = timers.current.get(id);
      if (timer) {
        clearTimeout(timer);
        timers.current.delete(id);
      }
      const row = rowsRef.current.find((r) => r.id === id);
      if (!row) return;

      if (!parseQuantity(row.inStock).ok || !parseQuantity(row.order).ok) {
        setStatus((s) => ({ ...s, [id]: 'invalid' }));
        return;
      }

      const version = (versions.current.get(id) ?? 0) + 1;
      versions.current.set(id, version);
      setStatus((s) => ({ ...s, [id]: 'saving' }));

      let result: SaveResult;
      try {
        result = await saveCount({ sessionId, itemId: id, inStock: row.inStock, order: row.order });
      } catch {
        result = { ok: false, error: 'No connection. Tap Retry.' };
      }

      // A newer save for the same row is already running: ignore this answer.
      if (versions.current.get(id) !== version) return;

      if (result.ok) {
        unsaved.current.delete(id);
        setStatus((s) => ({ ...s, [id]: 'saved' }));
      } else {
        setStatus((s) => ({ ...s, [id]: 'error' }));
        setMessages((m) => ({ ...m, [id]: result.error }));
      }
    },
    [sessionId],
  );

  const flushAll = useCallback(() => {
    const ids = new Set<string>([...Array.from(unsaved.current), ...Array.from(timers.current.keys())]);
    ids.forEach((id) => {
      void flush(id);
    });
  }, [flush]);

  // Save everything when the person leaves the screen, switches apps or
  // closes the tab.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushAll();
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (unsaved.current.size > 0) {
        flushAll();
        event.preventDefault();
        event.returnValue = '';
      }
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
      flushAll();
    };
  }, [flushAll]);

  function change(id: string, field: 'inStock' | 'order', value: string) {
    setRows((current) => current.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
    unsaved.current.add(id);
    setStatus((s) => ({ ...s, [id]: 'pending' }));
    const existing = timers.current.get(id);
    if (existing) clearTimeout(existing);
    timers.current.set(
      id,
      setTimeout(() => {
        void flush(id);
      }, SAVE_DELAY_MS),
    );
  }

  // Leaving a field saves it right away, but only if something was changed.
  function blurSave(id: string) {
    if (unsaved.current.has(id)) void flush(id);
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
  const values = Object.values(status);
  const problems = values.filter((s) => s === 'error' || s === 'invalid').length;
  const working = values.filter((s) => s === 'pending' || s === 'saving').length;

  let banner = 'All changes saved';
  let bannerStyle = 'bg-green-50 text-green-800';
  if (readOnly) {
    banner = 'This inventory is finished. Numbers cannot be changed.';
    bannerStyle = 'bg-slate-100 text-slate-700';
  } else if (problems > 0) {
    banner = `${problems} not saved. Check the red rows.`;
    bannerStyle = 'bg-red-50 text-red-800';
  } else if (working > 0) {
    banner = 'Saving…';
    bannerStyle = 'bg-amber-50 text-amber-900';
  }

  const inputBase =
    'h-12 w-full rounded-xl border-2 bg-white px-2 text-center text-lg font-semibold outline-none disabled:bg-slate-100 disabled:text-slate-700';

  return (
    <div ref={listRef}>
      <div className={`flex items-center justify-between px-5 py-2 text-sm font-semibold ${bannerStyle}`} aria-live="polite">
        <span>{banner}</span>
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
                {row.orderFrom ? (
                  <p className="text-xs font-semibold text-slate-700">Order from {row.orderFrom}</p>
                ) : null}
                {invalid ? <p className="text-xs text-red-700">Use a number like 3 or 2.5</p> : null}
                {failed ? (
                  <p className="text-xs text-red-700">
                    {messages[row.id] ?? 'Could not save.'}{' '}
                    <button type="button" onClick={() => void flush(row.id)} className="font-bold underline">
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
                onChange={(e: { target: HTMLInputElement }) => change(row.id, 'inStock', e.target.value)}
                onBlur={() => blurSave(row.id)}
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
                onChange={(e: { target: HTMLInputElement }) => change(row.id, 'order', e.target.value)}
                onBlur={() => blurSave(row.id)}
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
