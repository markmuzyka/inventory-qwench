import { redirect } from 'next/navigation';
import { SupplierStrip } from '@/components/AppHeader';
import CodeForm from '@/components/CodeForm';
import { getAccess } from '@/lib/auth/session';
import { submitAdminCode } from '@/app/admin/login/actions';

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage() {
  const access = await getAccess();
  if (access.admin) redirect('/admin');

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="overflow-hidden rounded-3xl bg-white shadow-md">
        <div className="bg-navy px-6 py-6 text-white">
          <h1 className="text-2xl font-bold">Administrator</h1>
          <p className="mt-1 text-white/80">Enter the administrator code.</p>
        </div>
        <SupplierStrip />
        <div className="px-6 py-6">
          <CodeForm action={submitAdminCode} buttonLabel="Sign in" placeholder="Administrator code" />
        </div>
      </div>
    </main>
  );
}
