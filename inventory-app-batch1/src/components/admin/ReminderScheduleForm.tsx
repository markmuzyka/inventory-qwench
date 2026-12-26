'use client';

import { useState } from 'react';
import { saveSchedule } from '@/app/admin/reminders/actions';
import { DirtyNote, ErrorLine, buttonClass, inputClass, useRunner, useUnsavedGuard } from '@/components/admin/shared';
import type { InventoryKind } from '@/lib/inventoryKind';
import { WEEKDAY_NAMES, WEEKDAY_SHORT } from '@/lib/orderRules';
import { REPEAT_OPTIONS } from '@/lib/reminderRules';

type Values = { enabled: boolean; days: number[]; remindAt: string; repeatMinutes: number; until: string };

const REPEAT_LABEL: Record<number, string> = { 0: 'Do not repeat', 60: 'Every hour', 90: 'Every 1.5 hours', 120: 'Every 2 hours' };

export default function ReminderScheduleForm({ kind, initial }: { kind: InventoryKind; initial: Values }) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(false);
  const snapshot = JSON.stringify({ ...values, days: [...values.days].sort() });
  const [baseline, setBaseline] = useState(snapshot);
  const dirty = snapshot !== baseline;
  const { busy, error, run } = useRunner(false);
  useUnsavedGuard(dirty);

  function change(part: Partial<Values>) {
    setValues((current) => ({ ...current, ...part }));
    setSaved(false);
  }

  async function save() {
    if (await run(() => saveSchedule({ kind, ...values }))) {
      setBaseline(snapshot);
      setSaved(true);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <label className="flex min-h-[48px] items-center justify-between gap-3">
        <span>
          <span className="block text-lg font-bold text-navy">{kind === 'omar' ? 'Omar' : 'Main list'}</span>
          <span className="block text-sm text-slate-600">{values.enabled ? 'Reminders are on' : 'Reminders are off'}</span>
        </span>
        <input
          type="checkbox"
          className="h-7 w-7 accent-navy"
          checked={values.enabled}
          onChange={(e: { target: HTMLInputElement }) => change({ enabled: e.target.checked })}
        />
      </label>

      <div>
        <p className="text-sm font-semibold text-slate-700">Days when it must be finished</p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => {
            const on = values.days.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={WEEKDAY_NAMES[d]}
                onClick={() => change({ days: on ? values.days.filter((x) => x !== d) : [...values.days, d] })}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold ${
                  on ? 'border-navy bg-navy text-white' : 'border-slate-300 bg-white text-slate-800'
                }`}
              >
                {WEEKDAY_SHORT[d]}
              </button>
            );
          })}
        </div>
      </div>

      <label className="block text-sm font-semibold text-slate-700">
        First reminder at
        <input type="time" className={`${inputClass} mt-1`} value={values.remindAt} onChange={(e: { target: HTMLInputElement }) => change({ remindAt: e.target.value })} />
      </label>
      <label className="block text-sm font-semibold text-slate-700">
        Repeat while it is not finished
        <select
          className={`${inputClass} mt-1`}
          value={values.repeatMinutes}
          onChange={(e: { target: HTMLSelectElement }) => change({ repeatMinutes: Number(e.target.value) })}
        >
          {REPEAT_OPTIONS.map((minutes) => (
            <option key={minutes} value={minutes}>
              {REPEAT_LABEL[minutes]}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold text-slate-700">
        No messages after
        <input type="time" className={`${inputClass} mt-1`} value={values.until} onChange={(e: { target: HTMLInputElement }) => change({ until: e.target.value })} />
      </label>

      <ErrorLine text={error} />
      <DirtyNote dirty={dirty} />
      {saved ? <p className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">✓ Saved</p> : null}
      <button type="button" disabled={busy || !dirty} onClick={() => void save()} className={`${buttonClass} w-full`}>
        {busy ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}
