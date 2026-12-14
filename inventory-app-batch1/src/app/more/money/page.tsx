import AppHeader from '@/components/AppHeader';
import MoneyCalculator from '@/components/MoneyCalculator';
import { requireEmployee } from '@/lib/auth/session';
import { getActiveEmployees } from '@/lib/inventoryData';

export const dynamic = 'force-dynamic';

export default async function MoneyPage() {
  await requireEmployee();
  const employees = await getActiveEmployees().catch(() => []);
  return (
    <>
      <AppHeader title="Money Calculator" subtitle="The total updates as you type" backHref="/more" />
      <main className="mx-auto max-w-3xl px-5 py-5">
        <MoneyCalculator employees={employees} />
      </main>
    </>
  );
}
