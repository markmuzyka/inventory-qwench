'use client';

import { useState } from 'react';
import { changeEmployee } from '@/app/inventory/[sessionId]/actions';

type Props = {
  sessionId: string;
  currentName: string;
  employees: { id: string; name: string }[];
  onChanged: (name: string) => void;
};

// Hands an unfinished inventory over to another employee. The numbers stay.
export default function ChangeEmployee({ sessionId, currentName, employees, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const others = employees.filter((employee) => employee.name !== currentName);

  async function choose(employeeId: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await changeEmployee(sessionId, employeeId);
      if (result.ok) {
        onChanged(result.employeeName);
        setOpen(false);
      } else {
        setError(result.error);
      }
    } catch {
      setError('Could not reach the server. Please try again.');
    }
    setBusy(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="w-full rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-navy"
      >
        Change employee
        <span className="block text-sm font-normal text-slate-600">Now: {currentName}</span>
      </button>
    );
  }

  return (
    <div className="qw-reveal rounded-2xl border-2 border-slate-300 bg-white p-4">
      <p className="text-lg font-bold text-navy">Who is doing the inventory now?</p>
      <p className="mt-1 text-sm text-slate-600">Now: {currentName}. Everything already counted stays.</p>

      {others.length === 0 ? (
        <p className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-slate-700">There are no other names to choose.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {others.map((employee) => (
            <li key={employee.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => choose(employee.id)}
                className="min-h-[56px] w-full rounded-2xl border-2 border-slate-200 bg-white px-5 py-3 text-left text-lg font-semibold text-slate-900 disabled:opacity-50"
              >
                {employee.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-red-800">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen(false)}
        className="mt-3 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700"
      >
        {busy ? 'Saving…' : 'Keep ' + currentName}
      </button>
    </div>
  );
}
