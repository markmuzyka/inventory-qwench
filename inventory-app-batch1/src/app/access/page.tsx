import { redirect } from 'next/navigation';
import { SupplierStrip } from '@/components/AppHeader';
import CodeForm from '@/components/CodeForm';
import { ChristmasTree, LightsGarland, Snow, Stars } from '@/components/FestiveScene';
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
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-b from-[#0b1d33] via-[#14305a] to-[#1f4a7a]">
      <Stars />
      <Snow />
      <LightsGarland />
      <main className="relative mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 pb-10 pt-16">
        <div className="mx-auto -mb-2 w-44 relative z-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.35)]">
          <ChristmasTree className="h-auto w-full" />
        </div>
        <div className="relative z-10 overflow-hidden rounded-3xl bg-white shadow-md">
          <div className="bg-[#FFF1B8] px-6 py-6 text-slate-900">
            <h1 className="text-2xl font-bold">Inventory</h1>
            <p className="mt-1 text-slate-700">Enter your access code to continue.</p>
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
    </div>
  );
}
