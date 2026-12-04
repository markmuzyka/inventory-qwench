'use client';

import { useState } from 'react';

export default function SignOutButton({ action }: { action: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await action();
        } finally {
          window.location.assign('/access');
        }
      }}
      className="w-full rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-700 disabled:opacity-60"
    >
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
  );
}
