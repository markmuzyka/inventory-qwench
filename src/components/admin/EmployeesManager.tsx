'use client';

import { useState } from 'react';
import { addEmployee, renameEmployee, setEmployeeActive } from '@/app/admin/actions';
import { ErrorLine, buttonClass, ghostButtonClass, inputClass, useRunner } from '@/components/admin/shared';

type Employee = { id: string; name: string; is_active: boolean };

function Row({ employee }: { employee: Employee }) {
  const [name, setName] = useState(employee.name);
  const { busy, error, run } = useRunner();
  return (
    <li className="border-t border-slate-100 px-5 py-3">
      <div className="flex items-center gap-2">
        <input
          className={`${inputClass} ${employee.is_active ? '' : 'text-slate-500'}`}
          value={name}
          maxLength={80}
          aria-label="Employee name"
          onChange={(e: { target: HTMLInputElement }) => setName(e.target.value)}
        />
        <button
          type="button"
          disabled={busy || name.trim() === employee.name}
          onClick={() => run(() => renameEmployee(employee.id, name))}
          className={buttonClass}
        >
          Save
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className={`text-sm font-semibold ${employee.is_active ? 'text-green-700' : 'text-slate-500'}`}>
          {employee.is_active ? 'Active' : 'Not active (hidden from the list)'}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => setEmployeeActive(employee.id, !employee.is_active))}
          className={ghostButtonClass}
        >
          {employee.is_active ? 'Deactivate' : 'Activate'}
        </button>
      </div>
      <ErrorLine text={error} />
    </li>
  );
}

export default function EmployeesManager({ employees }: { employees: Employee[] }) {
  const [name, setName] = useState('');
  const { busy, error, run } = useRunner();
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-navy">Add an employee</h2>
        <div className="mt-3 flex items-center gap-2">
          <input
            className={inputClass}
            value={name}
            maxLength={80}
            placeholder="Full name"
            aria-label="New employee name"
            onChange={(e: { target: HTMLInputElement }) => setName(e.target.value)}
          />
          <button type="button" disabled={busy || name.trim() === ''} onClick={() => run(() => addEmployee(name))} className={buttonClass}>
            Add
          </button>
        </div>
        <ErrorLine text={error} />
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h2 className="px-5 py-3 text-lg font-bold text-navy">Employees ({employees.length})</h2>
        <ul>
          {employees.map((employee) => (
            <Row key={employee.id} employee={employee} />
          ))}
        </ul>
      </div>
    </div>
  );
}
