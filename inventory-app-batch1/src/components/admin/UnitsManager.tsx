'use client';

import { useState } from 'react';
import { renameUnit } from '@/app/admin/actions';
import { DirtyNote, ErrorLine, buttonClass, inputClass, useRunner, useUnsavedGuard } from '@/components/admin/shared';

function Row({ unit, count }: { unit: string; count: number }) {
  const [value, setValue] = useState(unit);
  const { busy, error, run } = useRunner();
  const dirty = value.trim() !== unit;
  useUnsavedGuard(dirty);
  return (
    <li className="border-t border-slate-100 px-5 py-3">
      <div className="flex items-center gap-2">
        <input
          className={inputClass}
          value={value}
          maxLength={30}
          aria-label={`Rename unit ${unit}`}
          onChange={(e: { target: HTMLInputElement }) => setValue(e.target.value)}
        />
        <button type="button" disabled={busy || value.trim() === '' || value.trim() === unit} onClick={() => run(() => renameUnit(unit, value))} className={buttonClass}>
          Rename
        </button>
      </div>
      <DirtyNote dirty={dirty} />
      <p className="mt-1 text-sm text-slate-600">
        Used by {count} {count === 1 ? 'product' : 'products'}
      </p>
      <ErrorLine text={error} />
    </li>
  );
}

export default function UnitsManager({ units }: { units: { unit: string; count: number }[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <h2 className="px-5 py-3 text-lg font-bold text-navy">Units in use ({units.length})</h2>
      {units.length === 0 ? (
        <p className="border-t border-slate-100 px-5 py-4 text-slate-600">No units have been entered yet.</p>
      ) : (
        <ul>
          {units.map((u) => (
            <Row key={u.unit} unit={u.unit} count={u.count} />
          ))}
        </ul>
      )}
    </div>
  );
}
