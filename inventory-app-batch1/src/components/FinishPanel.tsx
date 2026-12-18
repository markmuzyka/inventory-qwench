'use client';

import { useState } from 'react';
import { finishInventory } from '@/app/inventory/[sessionId]/actions';

type Props = { sessionId: string; notCounted: number };

export default function FinishPanel({ sessionId, notCounted }: Props) {
  const [understood, setUnderstood] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = notCounted === 0 || understood;

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      const result = await finishInventory(sessionId);
      if (result.ok) {
        window.location.assign(`/inventory/${sessionId}/done`);
        return;
      }
      setError(result.error);
    } catch {
      setError('Could not reach the server. Please try again.');
    }
    setBusy(false);
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-navy">Finish inventory</h2>

      {notCounted > 0 ? (
        <div className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
          <p className="font-semibold">
            {notCounted} {notCounted === 1 ? 'item was' : 'items were'} not counted.
          </p>
          <label className="mt-2 flex items-start gap-3 text-base">
            <input
              type="checkbox"
              checked={understood}
              onChange={(e: { target: HTMLInputElement }) => setUnderstood(e.target.checked)}
              className="mt-1 h-6 w-6 shrink-0"
            />
            <span>I understand that these items will be saved as not counted.</span>
          </label>
        </div>
      ) : (
        <p className="mt-3 rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">Every item was counted.</p>
      )}

      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-red-800">
          {error}
        </p>
      ) : null}

      {!confirming ? (
        <button
          type="button"
          disabled={!ready}
          onClick={() => setConfirming(true)}
          className="mt-4 w-full rounded-2xl bg-navy px-5 py-4 text-lg font-bold text-white shadow-sm disabled:opacity-50"
        >
          Finish inventory
        </button>
      ) : (
        <div className="qw-reveal mt-4 rounded-xl border-2 border-navy p-4">
          <p className="font-semibold text-slate-900">
            This locks the inventory so it cannot be changed, and prepares the supplier orders for the Manager to check. Finish now?
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className="rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-700 disabled:opacity-50"
            >
              Go back
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={finish}
              className="rounded-2xl bg-navy px-4 py-3 text-base font-bold text-white disabled:opacity-50"
            >
              {busy ? 'Finishing…' : 'Yes, finish'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
