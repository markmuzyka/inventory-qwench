import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="rounded-3xl bg-white p-6 shadow-md">
        <h1 className="text-2xl font-bold text-navy">Page not found</h1>
        <p className="mt-2 text-slate-700">This page does not exist, or the inventory was removed.</p>
        <Link href="/" className="mt-5 block rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white">
          Go to the home screen
        </Link>
      </div>
    </main>
  );
}
