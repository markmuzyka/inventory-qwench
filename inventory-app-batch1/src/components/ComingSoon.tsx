import AppHeader from '@/components/AppHeader';

// Temporary page for screens that arrive in a later batch.
export default function ComingSoon({ title, batch }: { title: string; batch: string }) {
  return (
    <>
      <AppHeader title={title} backHref="/" />
      <main className="mx-auto max-w-3xl px-5 py-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-lg font-semibold text-navy">This screen is coming soon.</p>
          <p className="mt-2 text-slate-600">It will be added in {batch}.</p>
        </div>
      </main>
    </>
  );
}
