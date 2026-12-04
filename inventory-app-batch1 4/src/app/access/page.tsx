import { redirect } from 'next/navigation';
import { SupplierStrip } from '@/components/AppHeader';
import CodeForm from '@/components/CodeForm';
import { getAccess } from '@/lib/auth/session';
import { safeNext } from '@/lib/safeNext';
import { submitAccessCode } from '@/app/access/actions';

export const dynamic = 'force-dynamic';

export default async function AccessPage({
  searchParams,
}: {
  searchParams: { next?: string };
}) {
  const access = await getAccess();
  const next = safeNext(searchParams.next, '/');
  if (access.employee) redirect(next);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="overflow-hidden rounded-3xl bg-white shadow-md">
        <div className="bg-navy px-6 py-6 text-white">
          <h1 className="text-2xl font-bold">Inventory</h1>
          <p className="mt-1 text-white/80">Enter your access code to continue.</p>
        </div>
        <SupplierStrip />
        <div className="px-6 py-6">
          <CodeForm
            action={submitAccessCode}
            next={next === '/' ? undefined : next}
            buttonLabel="Continue"
            placeholder="Access code"
          />
        </div>
      </div>
    </main>
  );
}
