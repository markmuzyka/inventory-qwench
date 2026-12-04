import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import EmployeePicker from '@/components/EmployeePicker';
import { requireEmployee } from '@/lib/auth/session';
import { formatWhen } from '@/lib/dates';
import { getActiveEmployees, getOpenSession, getTimeZone } from '@/lib/inventoryData';

export const dynamic = 'force-dynamic';

export default async function NewInventoryPage() {
  await requireEmployee();
  const [open, employees, timeZone] = await Promise.all([getOpenSession(), getActiveEmployees(), getTimeZone()]);

  return (
    <>
      <AppHeader title="Start Weekly Inventory" backHref="/" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {open ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
            <p className="text-lg font-bold text-amber-900">An inventory is already in progress.</p>
            <p className="mt-1 text-amber-900">
              Started by {open.employee_name} · {formatWhen(open.started_at, timeZone)}
            </p>
            <p className="mt-1 text-sm text-amber-900">
              Only one inventory can be open at a time. Please resume it or finish it first.
            </p>
            <Link
              href={`/inventory/${open.id}`}
              className="mt-4 block rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white"
            >
              Resume inventory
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
            <h2 className="text-xl font-bold text-navy">Who is conducting inventory today?</h2>
            <EmployeePicker employees={employees} />
          </>
        )}
      </main>
    </>
  );
}
