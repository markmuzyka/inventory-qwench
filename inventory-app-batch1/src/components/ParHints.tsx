import type { ParHint } from '@/lib/ordersData';

// A quiet "worth a check" note at the bottom of the order screens.
// Lists items counted at or below their par level that are not in the order,
// so a new employee's list can be compared with what is usually ordered.
// Uses <details>, so it works without JavaScript and stays out of the way.
export default function ParHints({ hints, showSupplier = false }: { hints: ParHint[]; showSupplier?: boolean }) {
  if (hints.length === 0) return null;
  const count = hints.length;

  return (
    <details className="group rounded-2xl border border-dashed border-sky-300 bg-sky-50/60 px-4 py-3 text-slate-800">
      <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 text-sm font-black text-white shadow-sm"
        >
          i
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-navy">Worth a check</span>
          <span className="block text-xs text-slate-600">
            {count} {count === 1 ? 'item is' : 'items are'} at or below the usual re-order level but not in the order.
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 8l5 5 5-5" />
        </svg>
      </summary>

      <ul className="mt-3 divide-y divide-sky-100 rounded-xl bg-white/80">
        {hints.map((hint) => (
          <li key={`${hint.supplierName}-${hint.productName}`} className="flex items-baseline justify-between gap-3 px-3 py-2">
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight text-slate-900">{hint.productName}</span>
              {showSupplier ? <span className="block text-xs text-slate-500">{hint.supplierName}</span> : null}
            </span>
            <span className="shrink-0 text-right text-xs text-slate-600">
              in stock <b className="text-slate-900">{hint.inStock}</b>
              <span className="mx-1 text-slate-300">·</span>
              usually ordered at <b className="text-slate-900">{hint.parLevel}</b>
              {hint.unit ? ` ${hint.unit}` : ''}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">
        Just a reminder, nothing is added by itself. Par levels are set by the administrator.
      </p>
    </details>
  );
}
