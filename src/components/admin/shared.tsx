'use client';

import { useState } from 'react';
import type { AdminResult } from '@/app/admin/types';

// Runs a server action, shows "busy" and any error, and reloads the page
// after a successful change (so the lists are always fresh).
export function useRunner(reload = true) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<AdminResult>, onOk?: () => void): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.ok) {
        onOk?.();
        if (reload) window.location.reload();
        else setBusy(false);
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
