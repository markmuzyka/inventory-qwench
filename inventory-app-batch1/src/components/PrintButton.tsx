'use client';

export default function PrintButton({ label = 'Print / Save as PDF' }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="min-h-[52px] w-full rounded-2xl bg-navy px-5 py-3 text-base font-bold text-white shadow-sm print:hidden"
    >
      {label}
    </button>
  );
}
