'use client';

import { useState } from 'react';
import { deleteReport } from '@/app/reports/actions';

// Administrator only. Two steps: open, then write a reason and confirm.
export default function DeleteReport({
  sessionId,
  label,
  redirectTo,
  compact = false,
}: {
  sessionId: string;
  label: string; // for example "Dec 3, 2026"
  redirectTo: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const result = await deleteReport(sessionId, reason);
      if (result.ok) {
        window.location.assign(redirectTo);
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
        className={
          compact
            ? 'rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-700'
            : 'w-full rounded-2xl border-2 border-red-300 bg-white px-5 py-4 text-base font-bold text-red-700'
        }
      >
        Delete this report
      </button>
    );
  }

  return (
    <div className="qw-reveal space-y-3 rounded-2xl border-2 border-red-300 bg-red-50 p-4">
      <p className="font-bold text-red-900">Delete the report of {label}?</p>
      <p className="text-sm text-red-900">
        The inventory and all its orders (also the ones marked Ready) will be deleted for good. This cannot be undone.
        The History of changes keeps the date, the name, the number of items and your reason.
      </p>
      <label className="block text-sm font-semibold text-red-900">
        Reason
        <input
          className="mt-1 h-12 w-full rounded-xl border border-red-300 bg-white px-3 text-base text-slate-900"
          value={reason}
          maxLength={200}
          placeholder="for example: test inventory"
          onChange={(e: { target: HTMLInputElement }) => setReason(e.target.value)}
        />
      </label>
      <label className="flex items-start gap-3 text-base text-red-900">
        <input
          type="checkbox"
          checked={sure}
          onChange={(e: { target: HTMLInputElement }) => setSure(e.target.checked)}
          className="mt-1 h-6 w-6 shrink-0"
        />
        <span>I understand that this cannot be undone.</span>
      </label>
      {error ? (
        <p role="alert" className="rounded-xl bg-white px-4 py-3 text-red-800">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-700 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy || !sure || reason.trim().length < 3}
          onClick={remove}
          className="min-h-[48px] rounded-xl bg-red-700 px-4 text-base font-bold text-white disabled:opacity-50"
        >
          {busy ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </div>
  );
}
