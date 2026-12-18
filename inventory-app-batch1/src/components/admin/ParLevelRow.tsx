'use client';

import { useEffect, useRef, useState } from 'react';
import { setProductParLevel } from '@/app/admin/actions';
import { ErrorLine, useRunner } from '@/components/admin/shared';

type Props = {
  id: string;
  name: string;
  unit: string | null;
  parLevel: number | null;
  background: string;
};

// One product on the Par levels page. Saves by itself 0.7 s after typing
// stops, and when leaving the field. Empty = no par level.
export default function ParLevelRow(props: Props) {
  const initial = props.parLevel === null ? '' : String(props.parLevel);
  const [value, setValue] = useState(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saved = useRef(initial);
  const runner = useRunner(false);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(value);
  latest.current = value;

  async function save() {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const text = latest.current.trim();
    if (text === saved.current) return;
    setState('saving');
    const ok = await runner.run(() => setProductParLevel(props.id, text));
    if (ok) {
      saved.current = text;
      setState(latest.current.trim() === text ? 'saved' : 'idle');
    } else setState('idle');
  }

  useEffect(
    () => () => {
      if (timer.current && latest.current.trim() !== saved.current) void setProductParLevel(props.id, latest.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div className="px-4 py-3" style={{ backgroundColor: props.background }}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight text-slate-900">{props.name}</p>
          <p className="text-xs text-slate-600">{props.unit ? props.unit : 'no unit'}</p>
        </div>
        <div className="w-24 shrink-0">
          <input
            type="text"
            inputMode="decimal"
            value={value}
            maxLength={10}
            placeholder="—"
            aria-label={`Par level for ${props.name}`}
            onChange={(e: { target: HTMLInputElement }) => {
              setValue(e.target.value);
              setState('idle');
              if (timer.current) clearTimeout(timer.current);
              timer.current = setTimeout(() => void save(), 700);
            }}
            onBlur={save}
            onKeyDown={(e: { key: string; currentTarget: HTMLInputElement }) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className="h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-center text-base font-bold"
          />
          {value.trim() !== saved.current && state === 'idle' ? <p className="text-xs font-semibold text-amber-800">Not saved yet</p> : null}
          {state === 'saving' ? <p className="text-xs text-slate-600">Saving…</p> : null}
          {state === 'saved' ? <p className="text-xs font-semibold text-green-700">✓ Saved</p> : null}
        </div>
      </div>
      <ErrorLine text={runner.error} />
    </div>
  );
}
