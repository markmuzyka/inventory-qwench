'use client';

import { useState } from 'react';
import { updateSupplierRules } from '@/app/admin/actions';
import { DirtyNote, ErrorLine, buttonClass, inputClass, useRunner, useUnsavedGuard } from '@/components/admin/shared';
import { WEEKDAY_NAMES } from '@/lib/orderRules';

type Props = {
  supplierId: string;
  usesDeliveryDays: boolean;
  initial: {
    minItems: number | null;
    cutoffTime: string; // HH:MM or ''
    deliveryDays: number[];
    dueBeforeWeekday: number | null;
    preferredPrepWeekday: number | null;
    reminderText: string;
  };
};

function WeekdaySelect({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  return (
    <label className="block text-sm font-semibold text-slate-700">
      {label}
      <select
        className={`${inputClass} mt-1`}
        value={value ?? ''}
        onChange={(e: { target: HTMLSelectElement }) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      >
        <option value="">Not used</option>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <option key={d} value={d}>
            {WEEKDAY_NAMES[d]}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function SupplierForm({ supplierId, usesDeliveryDays, initial }: Props) {
  const [minItems, setMinItems] = useState(initial.minItems === null ? '' : String(initial.minItems));
  const [cutoff, setCutoff] = useState(initial.cutoffTime);
  const [days, setDays] = useState<number[]>(initial.deliveryDays);
  const [due, setDue] = useState<number | null>(initial.dueBeforeWeekday);
  const [prep, setPrep] = useState<number | null>(initial.preferredPrepWeekday);
  const [reminder, setReminder] = useState(initial.reminderText);
  const { busy, error, run } = useRunner(false);
  const [saved, setSaved] = useState(false);
  const snapshot = JSON.stringify({ minItems: minItems.trim(), cutoff, days: [...days].sort(), due, prep, reminder });
  const [baseline, setBaseline] = useState(snapshot);
  const dirty = snapshot !== baseline;
  useUnsavedGuard(dirty);

  function toggleDay(day: number) {
    setDays((current) => (current.includes(day) ? current.filter((d) => d !== day) : [...current, day]));
    setSaved(false);
  }

  async function save() {
    setSaved(false);
    const trimmed = minItems.trim();
    const min = trimmed === '' ? null : Number(trimmed);
    if (min !== null && (!Number.isInteger(min) || min < 1)) {
      await run(async () => ({ ok: false as const, error: 'The minimum must be a whole number, like 20.' }));
      return;
    }
    const ok = await run(() =>
      updateSupplierRules(supplierId, {
        minItems: min,
        cutoffTime: cutoff === '' ? null : cutoff,
        deliveryDays: days,
        dueBeforeWeekday: due,
        preferredPrepWeekday: prep,
        reminderText: reminder,
      }),
    );
    if (ok) {
      setSaved(true);
      setBaseline(snapshot);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <label className="block text-sm font-semibold text-slate-700">
        Minimum number of items (empty = no minimum)
        <input className={`${inputClass} mt-1`} inputMode="numeric" value={minItems} onChange={(e: { target: HTMLInputElement }) => { setMinItems(e.target.value); setSaved(false); }} />
      </label>

      {usesDeliveryDays ? (
        <div>
          <p className="text-sm font-semibold text-slate-700">Delivery days</p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(d)}
                aria-pressed={days.includes(d)}
                className={`min-h-[48px] rounded-xl border-2 text-base font-bold ${
                  days.includes(d) ? 'border-navy bg-navy text-white' : 'border-slate-300 bg-white text-slate-800'
                }`}
              >
                {WEEKDAY_NAMES[d].slice(0, 3)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <label className="block text-sm font-semibold text-slate-700">
        Send the list to the Manager before (time, empty = none)
        <input
          type="time"
          className={`${inputClass} mt-1`}
          value={cutoff}
          onChange={(e: { target: HTMLInputElement }) => {
            setCutoff(e.target.value);
            setSaved(false);
          }}
        />
      </label>

      <WeekdaySelect label="The list must be ready before" value={due} onChange={(v) => { setDue(v); setSaved(false); }} />
      <WeekdaySelect label="Best day to prepare the list" value={prep} onChange={(v) => { setPrep(v); setSaved(false); }} />

      <label className="block text-sm font-semibold text-slate-700">
        Reminder text
        <textarea
          className="mt-1 min-h-[96px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
          value={reminder}
          maxLength={400}
          onChange={(e: { target: HTMLTextAreaElement }) => {
            setReminder(e.target.value);
            setSaved(false);
          }}
        />
      </label>

      <ErrorLine text={error} />
      <DirtyNote dirty={dirty} />
      {saved ? <p className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">✓ Saved</p> : null}
      <button type="button" disabled={busy} onClick={save} className={`${buttonClass} w-full`}>
        {busy ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}
