'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { AdminResult } from '@/app/admin/types';

// Warns before leaving the page while there are changes that were not saved.
export function useUnsavedGuard(dirty: boolean, bypass?: { current: boolean }) {
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      if (bypass?.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty, bypass]);
}

// Runs a server action, shows "busy" and any error, and refreshes the lists
// after a successful change. The refresh keeps whatever is typed in the other
// fields of the page (a full reload used to throw those away).
export function useRunner(reload = true) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<AdminResult>, onOk?: () => void): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.ok) {
        onOk?.();
        if (reload) router.refresh();
        setBusy(false);
        return true;
      }
      setError(result.error);
    } catch {
      setError('Could not reach the server. Please try again.');
    }
    setBusy(false);
    return false;
  }

  return { busy, error, setError, run };
}

export function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="mt-2 rounded-xl bg-red-50 px-4 py-3 text-base text-red-800">
      {text}
    </p>
  ) : null;
}

export const inputClass = 'h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base';
export const buttonClass =
  'min-h-[48px] rounded-xl bg-navy px-4 text-base font-bold text-white disabled:opacity-50';
export const ghostButtonClass =
  'min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-700 disabled:opacity-50';

export function DirtyNote({ dirty }: { dirty: boolean }) {
  return dirty ? <p className="mt-1 text-sm font-semibold text-amber-800">Not saved yet</p> : null;
}
