import AppHeader from '@/components/AppHeader';
import EmployeesManager from '@/components/admin/EmployeesManager';
import { requireAdmin } from '@/lib/auth/session';
import { listAllEmployees } from '@/lib/adminData';

export const dynamic = 'force-dynamic';

export default async function EmployeesPage() {
  await requireAdmin();
  let employees: Awaited<ReturnType<typeof listAllEmployees>> = [];
  let problem: string | null = null;
  try {
    employees = await listAllEmployees();
  } catch (error) {
    console.error('Employees page failed:', error);
    problem = 'The employees could not be loaded.';
  }
  return (
    <>
      <AppHeader title="Employees" subtitle="Who can start an inventory" backHref="/admin" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {problem ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{problem}</p> : null}
        <EmployeesManager employees={employees} />
        <p className="text-sm text-slate-600">
          Employees are never deleted, because old inventories show who counted them. Deactivate someone to hide them
          from the “Who is conducting inventory” list.
        </p>
      </main>
    </>
  );
}
