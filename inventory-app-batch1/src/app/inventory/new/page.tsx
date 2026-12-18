import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import EmployeePicker from '@/components/EmployeePicker';
import { requireEmployee } from '@/lib/auth/session';
import { formatWhen } from '@/lib/dates';
import { getActiveEmployees, getOpenSession, getTimeZone } from '@/lib/inventoryData';
import { parseKind, startTitle } from '@/lib/inventoryKind';

export const dynamic = 'force-dynamic';

export default async function NewInventoryPage({ searchParams }: { searchParams: { kind?: string | string[] } }) {
  await requireEmployee();
  const kind = parseKind(searchParams.kind);
  const [open, employees, timeZone] = await Promise.all([getOpenSession(kind), getActiveEmployees(), getTimeZone()]);
  const omar = kind === 'omar';

  return (
    <>
      <AppHeader title={startTitle(kind)} backHref="/" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {open ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
            <p className="text-lg font-bold text-amber-900">
              {omar ? 'An Omar count is already in progress.' : 'An inventory is already in progress.'}
            </p>
            <p className="mt-1 text-amber-900">
              Started by {open.employee_name} · {formatWhen(open.started_at, timeZone)}
            </p>
            <p className="mt-1 text-sm text-amber-900">
              {omar
                ? 'Only one Omar count can be open at a time. Please resume it or finish it first.'
                : 'Only one weekly inventory can be open at a time. Please resume it or finish it first.'}
            </p>
            <Link
              href={`/inventory/${open.id}`}
              className="mt-4 block rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white"
            >
              {omar ? 'Resume Omar count' : 'Resume inventory'}
            </Link>
          </div>
        ) : employees.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-lg font-bold text-navy">No employees yet</p>
            <p className="mt-1 text-slate-700">
              An administrator needs to add the employee names first. The Admin Panel will do this in a later
              update. Until then, ask whoever set up the app to add the names in the database.
            </p>
          </div>
        ) : (
          <>
            <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-700">
              {omar
                ? 'Only the Omar products. Do this before each Omar delivery (Tue, Thu, Sun).'
                : 'Every supplier except Omar. Omar has its own count on the home screen.'}
            </p>
            <h2 className="text-xl font-bold text-navy">Who is conducting inventory today?</h2>
            <EmployeePicker employees={employees} kind={kind} />
          </>
        )}
      </main>
    </>
  );
}
