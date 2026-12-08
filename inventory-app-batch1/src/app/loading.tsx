// Shown at once while a page is being prepared, so taps feel instant.
export default function Loading() {
  return (
    <div className="min-h-screen" role="status" aria-label="Loading">
      <div className="h-[72px] bg-navy" />
      <div className="mx-auto max-w-3xl space-y-4 px-5 py-6">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    </div>
  );
}
