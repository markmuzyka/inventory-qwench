'use client';

import { useState } from 'react';
import Link from 'next/link';
import { startInventory } from '@/app/inventory/new/actions';
import type { InventoryKind } from '@/lib/inventoryKind';

type Employee = { id: string; name: string };

export default function EmployeePicker({ employees, kind }: { employees: Employee[]; kind: InventoryKind }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);

  async function start() {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    setOpenSessionId(null);
    try {
      const result = await startInventory(selected, kind);
      if (result.ok) {
        window.location.assign(`/inventory/${result.sessionId}`);
        return;
      }
      setError(result.error);
      setOpenSessionId(result.openSessionId ?? null);
    } catch {
      setError('Could not reach the server. Please try again.');
    }
    setBusy(false);
  }

  return (
    <div>
      <ul className="space-y-2" role="radiogroup" aria-label="Who is conducting inventory today?">
        {employees.map((employee) => {
          const active = selected === employee.id;
          return (
            <li key={employee.id}>
              <button
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelected(employee.id)}
                className={`flex min-h-[60px] w-full items-center justify-between rounded-2xl border-2 px-5 py-3 text-left text-lg font-semibold ${
                  active ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                <span>{employee.name}</span>
                <span aria-hidden="true">{active ? '✓' : ''}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {error ? (
        <div role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-red-800">
          <p>{error}</p>
          {openSessionId ? (
            <Link href={`/inventory/${openSessionId}`} className="mt-2 inline-block font-bold underline">
              {kind === 'omar' ? 'Resume that Omar count' : 'Resume that inventory'}
            </Link>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        onClick={start}
        disabled={!selected || busy}
        className="mt-5 w-full rounded-2xl bg-navy px-5 py-4 text-lg font-bold text-white shadow-sm disabled:opacity-50"
      >
        {busy ? 'Starting…' : kind === 'omar' ? 'Start Omar count' : 'Start inventory'}
      </button>
    </div>
  );
}
