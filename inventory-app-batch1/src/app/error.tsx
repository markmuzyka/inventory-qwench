'use client';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="rounded-3xl bg-white p-6 shadow-md">
        <h1 className="text-2xl font-bold text-navy">Something went wrong</h1>
        <p className="mt-2 text-slate-700">
          The page could not be loaded. Your saved numbers are safe. Please try again.
        </p>
        {error.digest ? <p className="mt-2 text-xs text-slate-500">Reference: {error.digest}</p> : null}
        <button
          type="button"
          onClick={() => reset()}
          className="mt-5 w-full rounded-2xl bg-navy px-5 py-4 text-lg font-bold text-white"
        >
          Try again
        </button>
        <a href="/" className="mt-3 block text-center font-semibold text-navy underline">
          Go to the home screen
        </a>
      </div>
    </main>
  );
}
