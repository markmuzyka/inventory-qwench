'use client';

import { useEffect, useRef, useState } from 'react';
import { SECTIONS, calculate, formatCents, parseCount, type SectionKey } from '@/lib/money';
import { saveRegisterReport } from '@/app/more/money/actions';

type Employee = { id: string; name: string };
type Enabled = Record<SectionKey, boolean>;

const STORE = 'money-calculator-v1';
const DEFAULT_ENABLED: Enabled = { notes: true, coins: true, rolls: false };

const LOOK: Record<SectionKey, { head: string; badge: string; chip: string }> = {
  notes: {
    head: 'from-emerald-600 to-teal-500',
    badge: 'bg-gradient-to-br from-emerald-100 to-emerald-200 text-emerald-900 border-emerald-300 rounded-lg',
    chip: 'bg-emerald-600',
  },
  coins: {
    head: 'from-amber-500 to-yellow-400',
    badge: 'bg-gradient-to-br from-yellow-100 to-amber-200 text-amber-900 border-amber-300 rounded-full',
    chip: 'bg-amber-500',
  },
  rolls: {
    head: 'from-indigo-600 to-violet-500',
    badge: 'bg-gradient-to-br from-indigo-100 to-violet-200 text-indigo-900 border-indigo-300 rounded-md',
    chip: 'bg-indigo-600',
  },
};

export default function MoneyCalculator({ employees }: { employees: Employee[] }) {
  const [enabled, setEnabled] = useState<Enabled>(DEFAULT_ENABLED);
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const loaded = useRef(false);
  const root = useRef<HTMLDivElement | null>(null);

  // Remember what was typed, so a phone that locks or a page that reloads does not lose the count.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null');
      if (saved && typeof saved === 'object') {
        if (saved.enabled) setEnabled({ ...DEFAULT_ENABLED, ...saved.enabled });
        if (saved.raw && typeof saved.raw === 'object') setRaw(saved.raw);
        if (typeof saved.employeeId === 'string') setEmployeeId(saved.employeeId);
      }
    } catch {
      /* storage not available: the calculator still works */
    }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(STORE, JSON.stringify({ enabled, raw, employeeId }));
    } catch {
      /* ignore */
    }
  }, [enabled, raw, employeeId]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 3500);
    return () => clearTimeout(t);
  }, [confirmClear]);

  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) counts[k] = parseCount(v);
  const totals = calculate(counts, enabled);
  const anything = totals.total > 0;

  function setCount(key: string, n: number) {
    setRaw((r) => ({ ...r, [key]: n <= 0 ? '' : String(Math.min(100000, n)) }));
    setMessage(null);
  }

  function onKey(e: { key: string; preventDefault: () => void; currentTarget: HTMLInputElement }) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const inputs = Array.from(root.current?.querySelectorAll<HTMLInputElement>('input[data-count]') ?? []);
    const next = inputs[inputs.indexOf(e.currentTarget) + 1];
    if (next) next.focus();
    else e.currentTarget.blur();
  }

  function clearAll() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setRaw({});
    setConfirmClear(false);
    setMessage(null);
  }

  async function save() {
    if (busy) return;
    if (!employeeId) {
      setMessage({ ok: false, text: 'Please choose who counted the register.' });
      return;
    }
    if (!anything) {
      setMessage({ ok: false, text: 'Nothing to save yet. Enter at least one count.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await saveRegisterReport({ employeeId, counts, enabled, note });
      if (result.ok) {
        setMessage({ ok: true, text: `Saved to the register reports: ${formatCents(result.totalCents)}.` });
        setRaw({});
        setNote('');
        setSaveOpen(false);
      } else {
        setMessage({ ok: false, text: result.error });
      }
    } catch {
      setMessage({ ok: false, text: 'Could not reach the server. Your numbers are still here. Please try again.' });
    }
    setBusy(false);
  }

  return (
    <div ref={root} className="pb-56">
      {/* which parts to count */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm font-bold uppercase tracking-wide text-slate-500">Count</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {SECTIONS.map((s) => {
            const on = enabled[s.key];
            return (
              <button
                key={s.key}
                type="button"
                aria-pressed={on}
                onClick={() => setEnabled((e) => ({ ...e, [s.key]: !e[s.key] }))}
                className={`flex min-h-[44px] items-center gap-2 rounded-full border-2 px-4 text-base font-bold transition active:scale-95 ${
                  on ? `${LOOK[s.key].chip} border-transparent text-white shadow` : 'border-slate-300 bg-white text-slate-600'
                }`}
              >
                <span aria-hidden="true">{on ? '✓' : '+'}</span>
                {s.title}
              </button>
            );
          })}
        </div>
      </div>

      {SECTIONS.filter((s) => enabled[s.key]).map((section) => (
        <section key={section.key} className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className={`flex items-center justify-between bg-gradient-to-r ${LOOK[section.key].head} px-5 py-3 text-white`}>
            <h2 className="text-lg font-bold">{section.title}</h2>
            <span className="rounded-full bg-white/25 px-3 py-1 text-sm font-bold">{formatCents(totals[section.key])}</span>
          </div>
          <ul>
            {section.denoms.map((d, i) => {
              const n = counts[d.key] ?? 0;
              return (
                <li
                  key={d.key}
                  className={`flex items-center gap-3 px-4 py-2.5 ${i % 2 ? 'bg-slate-50' : 'bg-white'}`}
                >
                  <span
                    className={`flex h-11 min-w-[3.5rem] shrink-0 items-center justify-center border px-2 text-base font-extrabold shadow-inner ${LOOK[section.key].badge}`}
                  >
                    {d.label}
                  </span>
                  <span className="min-w-0 flex-1 text-sm leading-tight text-slate-600">
                    {d.note ?? ''}
                    <span className={`block text-base font-bold ${n > 0 ? 'text-slate-900' : 'text-slate-400'}`}>
                      {formatCents(n * d.cents)}
                    </span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`${d.label}: one less`}
                      onClick={() => setCount(d.key, n - 1)}
                      disabled={n === 0}
                      className="h-11 w-11 rounded-full bg-slate-200 text-2xl font-bold text-slate-700 transition active:scale-90 disabled:opacity-35"
                    >
                      −
                    </button>
                    <input
                      data-count
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="next"
                      autoComplete="off"
                      aria-label={`${d.label}: how many ${section.countLabel}`}
                      placeholder="0"
                      value={raw[d.key] ?? ''}
                      onChange={(e: { target: HTMLInputElement }) => setCount(d.key, parseCount(e.target.value))}
                      onFocus={(e: { target: HTMLInputElement }) => e.target.select()}
                      onKeyDown={onKey}
                      className="h-11 w-[4.5rem] rounded-xl border-2 border-slate-300 bg-white text-center text-xl font-bold text-slate-900 outline-none focus:border-navy"
                    />
                    <button
                      type="button"
                      aria-label={`${d.label}: one more`}
                      onClick={() => setCount(d.key, n + 1)}
                      className="h-11 w-11 rounded-full bg-navy text-2xl font-bold text-white transition active:scale-90"
                    >
                      +
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {SECTIONS.every((s) => !enabled[s.key]) ? (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 font-semibold text-amber-900">Choose what to count above.</p>
      ) : null}

      {/* save panel */}
      {saveOpen ? (
        <div className="qw-reveal mt-4 rounded-2xl border-2 border-navy bg-white p-4 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Save to register report</h2>
          <p className="text-sm text-slate-600">The administrator can read it in the Admin Panel.</p>
          <label htmlFor="rr-employee" className="mt-3 block text-sm font-bold text-slate-700">
            Who counted?
          </label>
          <select
            id="rr-employee"
            value={employeeId}
            onChange={(e: { target: HTMLSelectElement }) => setEmployeeId(e.target.value)}
            className="mt-1 h-12 w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-base"
          >
            <option value="">Choose a name…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <label htmlFor="rr-note" className="mt-3 block text-sm font-bold text-slate-700">
            Note (optional)
          </label>
          <textarea
            id="rr-note"
            value={note}
            maxLength={500}
            rows={2}
            onChange={(e: { target: HTMLTextAreaElement }) => setNote(e.target.value)}
            placeholder="For example: morning register, before the deposit"
            className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2 text-base outline-none focus:border-navy"
          />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSaveOpen(false)}
              disabled={busy}
              className="rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="rounded-2xl bg-navy px-4 py-3 text-base font-bold text-white disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      ) : null}

      {message ? (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={`mt-4 rounded-xl px-4 py-3 font-semibold ${message.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}
        >
          {message.text}
        </p>
      ) : null}

      {/* total bar, always visible */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 shadow-[0_-6px_20px_rgba(15,30,60,0.12)] backdrop-blur">
        <div className="mx-auto max-w-3xl px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Total money</p>
              <p className="text-4xl font-extrabold leading-none tracking-tight text-navy" aria-live="polite">
                {formatCents(totals.total)}
              </p>
            </div>
            <div className="text-right text-xs leading-snug text-slate-600">
              {enabled.notes ? <p>Notes {formatCents(totals.notes)}</p> : null}
              {enabled.coins ? <p>Coins {formatCents(totals.coins)}</p> : null}
              {enabled.rolls ? <p>Rolls {formatCents(totals.rolls)}</p> : null}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={clearAll}
              disabled={!anything && !confirmClear}
              className={`min-h-[52px] rounded-2xl border px-4 text-base font-bold transition active:scale-95 disabled:opacity-40 ${
                confirmClear ? 'border-red-600 bg-red-600 text-white' : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {confirmClear ? 'Tap again to clear' : 'Clear'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSaveOpen(true);
                setMessage(null);
                setTimeout(() => document.getElementById('rr-employee')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
              }}
              disabled={!anything}
              className="min-h-[52px] rounded-2xl bg-navy px-4 text-base font-bold text-white shadow transition active:scale-95 disabled:opacity-40"
            >
              Save report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
