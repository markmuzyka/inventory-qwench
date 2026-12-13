'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { moveProduct, setProductActive, setProductUnit } from '@/app/admin/actions';
import { ErrorLine, useRunner } from '@/components/admin/shared';

type Props = {
  id: string;
  name: string;
  unit: string | null;
  active: boolean;
  background: string;
  orderNote: string | null; // "order from X" when different
  canMove: boolean;
  first: boolean;
  last: boolean;
  unitHints: string[];
};

export default function ProductRow(props: Props) {
  const [unit, setUnit] = useState(props.unit ?? '');
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saved = useRef(props.unit ?? '');
  const mover = useRunner();
  const toggler = useRunner();
  const unitRunner = useRunner(false);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(unit);
  latest.current = unit;

  async function saveUnit() {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const value = latest.current.trim();
    if (value === saved.current) return;
    setState('saving');
    const ok = await unitRunner.run(() => setProductUnit(props.id, value));
    if (ok) {
      saved.current = value;
      setState(latest.current.trim() === value ? 'saved' : 'idle');
    } else setState('idle');
  }

  // Save by itself 0.7 s after typing stops (and when leaving the field),
  // also when the row disappears from the screen.
  useEffect(
    () => () => {
      if (timer.current && latest.current.trim() !== saved.current) void setProductUnit(props.id, latest.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div className="px-4 py-3" style={{ backgroundColor: props.background }}>
      <div className="flex items-start gap-2">
        {props.canMove ? (
          <div className="flex shrink-0 flex-col gap-1">
            <button
              type="button"
              aria-label="Move up"
              disabled={mover.busy || props.first}
              onClick={() => mover.run(() => moveProduct(props.id, 'up'))}
              className="h-8 w-9 rounded-lg border border-slate-300 bg-white text-sm disabled:opacity-30"
            >
              ▲
            </button>
            <button
              type="button"
              aria-label="Move down"
              disabled={mover.busy || props.last}
              onClick={() => mover.run(() => moveProduct(props.id, 'down'))}
              className="h-8 w-9 rounded-lg border border-slate-300 bg-white text-sm disabled:opacity-30"
            >
              ▼
            </button>
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <Link href={`/admin/products/${props.id}`} className={`text-base font-semibold underline ${props.active ? 'text-slate-900' : 'text-slate-500'}`}>
            {props.name}
          </Link>
          {!props.active ? <span className="ml-2 rounded-full bg-slate-300 px-2 py-0.5 text-xs font-bold text-slate-700">Not active</span> : null}
          {props.orderNote ? <p className="text-xs text-slate-600">{props.orderNote}</p> : null}
        </div>
        <div className="w-28 shrink-0">
          <input
            list="unit-hints"
            value={unit}
            maxLength={30}
            placeholder="unit"
            aria-label={`Unit for ${props.name}`}
            onChange={(e: { target: HTMLInputElement }) => {
              setUnit(e.target.value);
              setState('idle');
              if (timer.current) clearTimeout(timer.current);
              timer.current = setTimeout(() => void saveUnit(), 700);
            }}
            onBlur={saveUnit}
            onKeyDown={(e: { key: string; currentTarget: HTMLInputElement }) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className={`h-11 w-full rounded-xl border bg-white px-2 text-base ${unit.trim() === '' ? 'border-amber-400' : 'border-slate-300'}`}
          />
          {unit.trim() !== saved.current && state === 'idle' ? <p className="text-xs font-semibold text-amber-800">Not saved yet</p> : null}
          {state === 'saving' ? <p className="text-xs text-slate-600">Saving…</p> : null}
          {state === 'saved' ? <p className="text-xs font-semibold text-green-700">✓ Saved</p> : null}
        </div>
      </div>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          disabled={toggler.busy}
          onClick={() => toggler.run(() => setProductActive(props.id, !props.active))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-50"
        >
          {props.active ? 'Deactivate' : 'Activate'}
        </button>
      </div>
      <ErrorLine text={unitRunner.error ?? mover.error ?? toggler.error} />
    </div>
  );
}
