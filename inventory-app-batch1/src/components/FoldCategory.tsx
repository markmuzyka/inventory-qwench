'use client';

import { useEffect, useState, type ReactNode } from 'react';

// A category of a report that can be folded (hidden) and unfolded.
// When the report is printed, everything is shown.
export default function FoldCategory({
  title,
  count,
  background,
  color,
  children,
}: {
  title: string;
  count: number;
  background: string;
  color: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const onFold = (event: Event) => {
      const mode = (event as CustomEvent<string>).detail;
      setOpen(mode === 'expand');
    };
    window.addEventListener('report-fold', onFold);
    return () => window.removeEventListener('report-fold', onFold);
  }, []);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-center gap-2 px-4 py-2 text-base font-bold"
        style={{ backgroundColor: background, color }}
      >
        <span aria-hidden="true" className="inline-block w-4 print:hidden">
          {open ? '▾' : '▸'}
        </span>
        <span>{title}</span>
        <span className="text-sm font-semibold opacity-80 print:hidden">({count})</span>
      </button>
      <div className={open ? 'block' : 'hidden print:block'}>{children}</div>
    </div>
  );
}

export function FoldAll() {
  const send = (mode: 'collapse' | 'expand') => window.dispatchEvent(new CustomEvent('report-fold', { detail: mode }));
  return (
    <div className="grid grid-cols-2 gap-3 print:hidden">
      <button
        type="button"
        onClick={() => send('collapse')}
        className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-800"
      >
        Fold all
      </button>
      <button
        type="button"
        onClick={() => send('expand')}
        className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-800"
      >
        Unfold all
      </button>
    </div>
  );
}
