'use client';

import { useState } from 'react';
import { cancelInventory } from '@/app/inventory/[sessionId]/actions';

// Administrator only. Throws away an unfinished inventory.
export default function CancelInventory({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const result = await cancelInventory(sessionId, reason);
      if (result.ok) {
        window.location.assign('/');
        return;
      }
      setError(result.error);
    } catch {
      setError('Could not reach the server. Please try again.');
    }
    setBusy(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-2xl border border-red-300 bg-white px-5 py-3 text-base font-semibold text-red-700"
      >
        Cancel this inventory (administrator)
      </button>
    );
  }

  return (
    <div className="qw-reveal rounded-2xl border-2 border-red-300 bg-white p-4">
      <p className="font-semibold text-red-800">
        This permanently deletes the unfinished inventory and everything entered in it.
      </p>
      <label htmlFor="cancel-reason" className="mt-3 block text-sm font-semibold text-slate-700">
        Reason (required)
      </label>
      <input
        id="cancel-reason"
        type="text"
        value={reason}
        onChange={(e: { target: HTMLInputElement }) => setReason(e.target.value)}
        maxLength={300}
        className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-3"
        placeholder="For example: started by mistake"
      />
      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-red-800">
          {error}
        </p>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => setOpen(false)}
          className="rounded-2xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700"
        >
          Keep it
        </button>
        <button
          type="button"
          disabled={busy || reason.trim().length < 3}
          onClick={cancel}
          className="rounded-2xl bg-red-700 px-4 py-3 font-bold text-white disabled:opacity-50"
        >
          {busy ? 'Deleting…' : 'Delete it'}
        </button>
      </div>
    </div>
  );
}
