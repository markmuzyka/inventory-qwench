'use client';

import { useState } from 'react';
import { deleteRegisterReport } from '@/app/admin/register-reports/actions';
import { useRunner } from '@/components/admin/shared';

export default function DeleteRegisterReport({ id }: { id: string }) {
  const [sure, setSure] = useState(false);
  const { busy, error, run } = useRunner();
  return (
    <div className="mt-3">
      {error ? <p role="alert" className="mb-2 text-sm font-semibold text-red-700">{error}</p> : null}
      {!sure ? (
        <button type="button" onClick={() => setSure(true)} className="text-sm font-semibold text-red-700 underline">
          Delete this report
        </button>
      ) : (
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-800">Delete for good?</span>
          <button type="button" disabled={busy} onClick={() => setSure(false)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">
            No
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => deleteRegisterReport(id))}
            className="rounded-xl bg-red-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? 'Deleting…' : 'Yes, delete'}
          </button>
        </div>
      )}
    </div>
  );
}
