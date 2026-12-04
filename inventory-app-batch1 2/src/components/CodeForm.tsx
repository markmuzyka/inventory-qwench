'use client';

import { useEffect, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import type { AccessState } from '@/app/access/types';

type Props = {
  action: (prev: AccessState, formData: FormData) => Promise<AccessState>;
  next?: string;
  buttonLabel: string;
  placeholder: string;
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="mt-4 w-full rounded-2xl bg-navy px-5 py-4 text-lg font-bold text-white shadow-sm active:opacity-90 disabled:opacity-60"
    >
      {pending ? 'Checking…' : label}
    </button>
  );
}

export default function CodeForm({ action, next, buttonLabel, placeholder }: Props) {
  const [state, formAction] = useFormState(action, {} as AccessState);
  const [visible, setVisible] = useState(false);

  // After a correct code the server has set the sign-in cookie.
  // We move to the next page from the browser.
  useEffect(() => {
    if (state.redirectTo) window.location.assign(state.redirectTo);
  }, [state.redirectTo]);

  return (
    <form action={formAction} className="w-full">
      {next ? <input type="hidden" name="next" value={next} /> : null}

      <label htmlFor="code" className="sr-only">
        {placeholder}
      </label>
      <div className="flex items-stretch gap-2">
        <input
          id="code"
          name="code"
          type={visible ? 'text' : 'password'}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className="min-w-0 flex-1 rounded-2xl border-2 border-slate-300 bg-white px-4 py-4 text-lg outline-none focus:border-navy"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="rounded-2xl border-2 border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700"
          aria-pressed={visible}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>

      {state.error ? (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-base text-red-800">
          {state.error}
        </p>
      ) : null}

      {state.redirectTo ? (
        <p className="mt-3 rounded-xl bg-green-50 px-4 py-3 text-base text-green-800">Signed in. Opening…</p>
      ) : null}

      <SubmitButton label={buttonLabel} />
    </form>
  );
}
