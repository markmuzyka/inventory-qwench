'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import CancelInventory from '@/components/CancelInventory';
import ChangeEmployee from '@/components/ChangeEmployee';
import CountList, { type CountRow, type Status } from '@/components/CountList';
import ProgressBar from '@/components/ProgressBar';
import { saveCount } from '@/app/inventory/[sessionId]/actions';
import type { SaveResult } from '@/app/inventory/types';
import { parseQuantity } from '@/lib/quantity';
import type { Palette } from '@/lib/supplierColors';
import { kindTitle, type InventoryKind } from '@/lib/inventoryKind';

export type GroupData = {
  index: number;
  supplier: string;
  label: string;
  palette: Palette;
  rows: CountRow[]; // the numbers as they were when the page loaded
};

type Props = {
  sessionId: string;
  finished: boolean;
  kind: InventoryKind;
  isAdmin: boolean;
  dateLabel: string;
  employeeName: string;
  employees: { id: string; name: string }[]; // who can take over the count
  groups: GroupData[];
  initialGroup: number | null;
};

const SAVE_DELAY_MS = 700;

function hasNumber(value: string): boolean {
  const parsed = parseQuantity(value);
  return parsed.ok && parsed.value !== null;
}

function isOrdered(value: string): boolean {
  const parsed = parseQuantity(value);
  return parsed.ok && parsed.value !== null && parsed.value > 0;
}

// The whole count of one inventory lives here, in the browser. Moving between
// categories is instant and never loses a number; saving happens quietly in
// the background.
export default function InventoryApp({ sessionId, finished, kind, isAdmin, dateLabel, employeeName, employees, groups, initialGroup }: Props) {
  const [values, setValues] = useState<Record<string, { inStock: string; order: string; note: string }>>(() => {
    const map: Record<string, { inStock: string; order: string; note: string }> = {};
    for (const group of groups) for (const row of group.rows) map[row.id] = { inStock: row.inStock, order: row.order, note: row.note };
    return map;
  });
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [current, setCurrent] = useState<number | null>(
    initialGroup !== null && initialGroup >= 0 && initialGroup < groups.length ? initialGroup : null,
  );
  const [countedBy, setCountedBy] = useState(employeeName);
  const [leaving, setLeaving] = useState(false);
  const [navError, setNavError] = useState<string | null>(null);

  const valuesRef = useRef(values);
  valuesRef.current = values;
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const versions = useRef<Map<string, number>>(new Map());
  const unsaved = useRef<Set<string>>(new Set());
  const inflight = useRef<Set<Promise<void>>>(new Set());

  // ---------------------------------------------------------------- saving

  const flush = useCallback(
    (id: string): Promise<void> => {
      const timer = timers.current.get(id);
      if (timer) {
        clearTimeout(timer);
        timers.current.delete(id);
      }
      const row = valuesRef.current[id];
      if (!row) return Promise.resolve();

      if (!parseQuantity(row.inStock).ok || !parseQuantity(row.order).ok) {
        setStatus((s) => ({ ...s, [id]: 'invalid' }));
        return Promise.resolve();
      }

      const version = (versions.current.get(id) ?? 0) + 1;
      versions.current.set(id, version);
      setStatus((s) => ({ ...s, [id]: 'saving' }));

      const job = (async () => {
        let result: SaveResult;
        try {
          result = await saveCount({ sessionId, itemId: id, inStock: row.inStock, order: row.order, note: row.note });
        } catch {
          result = { ok: false, error: 'No connection. Tap Retry.' };
        }
        // A newer save for the same row is already running: ignore this answer.
        if (versions.current.get(id) !== version) return;
        if (result.ok) {
          unsaved.current.delete(id);
          setStatus((s) => ({ ...s, [id]: 'saved' }));
        } else {
          setStatus((s) => ({ ...s, [id]: 'error' }));
          setMessages((m) => ({ ...m, [id]: result.error }));
        }
      })();
      inflight.current.add(job);
      void job.finally(() => inflight.current.delete(job));
      return job;
    },
    [sessionId],
  );

  const pendingIds = useCallback(
    () => new Set<string>([...Array.from(unsaved.current), ...Array.from(timers.current.keys())]),
    [],
  );

  const flushAll = useCallback(() => {
    pendingIds().forEach((id) => {
      void flush(id);
    });
  }, [flush, pendingIds]);

  // Saves everything and waits until it is really saved.
  const flushAllAndWait = useCallback(async (): Promise<boolean> => {
    pendingIds().forEach((id) => {
      void flush(id);
    });
    await Promise.all(Array.from(inflight.current));
    return unsaved.current.size === 0 && timers.current.size === 0;
  }, [flush, pendingIds]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushAll();
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (unsaved.current.size > 0) {
        flushAll();
        event.preventDefault();
        event.returnValue = '';
      }
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
      flushAll();
    };
  }, [flushAll]);

  function change(id: string, field: 'inStock' | 'order' | 'note', value: string) {
    setValues((v) => ({ ...v, [id]: { ...v[id], [field]: value } }));
    unsaved.current.add(id);
    setStatus((s) => ({ ...s, [id]: 'pending' }));
    const existing = timers.current.get(id);
    if (existing) clearTimeout(existing);
    timers.current.set(
      id,
      setTimeout(() => {
        void flush(id);
      }, SAVE_DELAY_MS),
    );
  }

  function blurSave(id: string) {
    if (unsaved.current.has(id)) void flush(id);
  }

  // ------------------------------------------------------------ navigation

  const basePath = `/inventory/${sessionId}`;

  const go = useCallback(
    (target: number | null) => {
      setCurrent(target);
      setNavError(null);
      try {
        window.history.pushState(null, '', target === null ? basePath : `${basePath}?g=${target}`);
      } catch {
        // not important
      }
      window.scrollTo(0, 0);
    },
    [basePath],
  );

  // The phone's Back button moves between screens of this page.
  useEffect(() => {
    const onPop = () => {
      const g = new URLSearchParams(window.location.search).get('g');
      const n = g === null ? null : Number(g);
      setCurrent(n !== null && Number.isInteger(n) && n >= 0 && n < groups.length ? n : null);
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [groups.length]);

  async function goReview() {
    setLeaving(true);
    setNavError(null);
    const ok = finished ? true : await flushAllAndWait();
    if (!ok) {
      setLeaving(false);
      setNavError('Some numbers are not saved yet. Open the rows marked in red, fix them, then try again.');
      return;
    }
    window.location.assign(`${basePath}/review`);
  }

  // ------------------------------------------------------------- numbers

  const rowsOf = (group: GroupData): CountRow[] =>
    group.rows.map((r) => ({ ...r, inStock: values[r.id]?.inStock ?? r.inStock, order: values[r.id]?.order ?? r.order, note: values[r.id]?.note ?? r.note }));

  const allRows = groups.flatMap((g) => g.rows.map((r) => values[r.id] ?? { inStock: r.inStock, order: r.order, note: r.note }));
  const totalCounted = allRows.filter((v) => hasNumber(v.inStock)).length;
  const orderLines = allRows.filter((v) => isOrdered(v.order)).length;

  const statusValues = Object.values(status);
  const problems = statusValues.filter((s) => s === 'error' || s === 'invalid').length;
  const working = statusValues.filter((s) => s === 'pending' || s === 'saving').length;
  let banner = { text: 'All changes saved', style: 'bg-green-50 text-green-800' };
  if (finished) banner = { text: 'This inventory is finished. Numbers cannot be changed.', style: 'bg-slate-100 text-slate-700' };
  else if (problems > 0) banner = { text: `${problems} not saved. Check the red rows.`, style: 'bg-red-50 text-red-800' };
  else if (working > 0) banner = { text: 'Saving…', style: 'bg-amber-50 text-amber-900' };

  // ----------------------------------------------------------- category

  if (current !== null) {
    const group = groups[current];
    const previous = groups[current - 1];
    const next = groups[current + 1];
    return (
      <>
        <AppHeader
          title={group.label}
          subtitle={`${group.supplier} · ${current + 1} of ${groups.length}`}
          onBack={() => go(null)}
          color={group.palette.h}
        />
        <main className="mx-auto max-w-3xl pb-8">
          <CountList
            rows={rowsOf(group)}
            palette={group.palette}
            readOnly={finished}
            status={status}
            messages={messages}
            banner={banner}
            onChange={change}
            onBlurSave={blurSave}
            onRetry={(id) => void flush(id)}
          />

          {navError ? (
            <p role="alert" className="mx-5 mt-4 rounded-xl bg-red-50 px-4 py-3 text-red-800">
              {navError}
            </p>
          ) : null}

          <nav className="mt-6 grid grid-cols-2 gap-3 px-5">
            <button
              type="button"
              onClick={() => go(previous ? current - 1 : null)}
              className="rounded-2xl border border-slate-300 bg-white px-4 py-4 text-center text-base font-semibold text-slate-800"
            >
              ‹ {previous ? previous.label : 'Overview'}
            </button>
            {next ? (
              <button
                type="button"
                onClick={() => go(current + 1)}
                className="rounded-2xl px-4 py-4 text-center text-base font-bold text-white"
                style={{ backgroundColor: next.palette.h }}
              >
                {next.label} ›
              </button>
            ) : finished ? (
              <button
                type="button"
                onClick={() => go(null)}
                className="rounded-2xl bg-navy px-4 py-4 text-center text-base font-bold text-white"
              >
                Overview ›
              </button>
            ) : (
              <button
                type="button"
                disabled={leaving}
                onClick={goReview}
                className="rounded-2xl bg-navy px-4 py-4 text-center text-base font-bold text-white disabled:opacity-60"
              >
                {leaving ? 'Saving…' : 'Review ›'}
              </button>
            )}
          </nav>
        </main>
      </>
    );
  }

  // ------------------------------------------------------------ overview

  const sections: { supplier: string; palette: Palette; groups: GroupData[] }[] = [];
  for (const group of groups) {
    const last = sections[sections.length - 1];
    if (last && last.supplier === group.supplier) last.groups.push(group);
    else sections.push({ supplier: group.supplier, palette: group.palette, groups: [group] });
  }
  const countedIn = (group: GroupData) =>
    group.rows.filter((r) => hasNumber(values[r.id]?.inStock ?? r.inStock)).length;

  return (
    <>
      <AppHeader
        title={finished ? `Finished ${kindTitle(kind)}` : kindTitle(kind)}
        subtitle={`${dateLabel} · ${countedBy}`}
        backHref="/"
      />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {finished ? (
          <div className="rounded-2xl bg-slate-100 px-5 py-4 text-slate-800">
            <p className="font-bold">This inventory is finished and locked.</p>
            <p className="mt-1 text-sm">You can look at the numbers, but they cannot be changed.</p>
            <a href="/orders" className="mt-3 inline-block font-bold text-navy underline">
              Open Order Summary
            </a>
          </div>
        ) : (
          <p className={`rounded-xl px-4 py-2 text-sm font-semibold ${banner.style}`} aria-live="polite">
            {banner.text}
          </p>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <ProgressBar
            counted={totalCounted}
            total={allRows.length}
            color="#1F3864"
            label="Whole inventory"
          />
          <p className="mt-3 text-sm text-slate-600">
            {orderLines} {orderLines === 1 ? 'item' : 'items'} with an order quantity
          </p>
        </div>

        {sections.map((section) => {
          const sectionTotal = section.groups.reduce((n, g) => n + g.rows.length, 0);
          const sectionCounted = section.groups.reduce((n, g) => n + countedIn(g), 0);
          return (
            <section key={section.supplier} className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
              <div
                className="flex items-center justify-between px-5 py-3 text-white"
                style={{ backgroundColor: section.palette.h }}
              >
                <h2 className="text-lg font-bold">{section.supplier}</h2>
                <span className="text-sm font-semibold">
                  {sectionCounted} / {sectionTotal}
                </span>
              </div>
              <ul>
                {section.groups.map((group, index) => {
                  const counted = countedIn(group);
                  const done = counted === group.rows.length;
                  return (
                    <li
                      key={group.index}
                      style={{ backgroundColor: index % 2 === 0 ? section.palette.a : section.palette.b }}
                    >
                      <button
                        type="button"
                        onClick={() => go(group.index)}
                        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-5 py-3 text-left"
                      >
                        <span className="text-base font-semibold text-slate-900">{group.label}</span>
                        <span
                          className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${
                            done ? 'bg-green-600 text-white' : 'bg-white/80 text-slate-700'
                          }`}
                        >
                          {done ? '✓ ' : ''}
                          {counted} / {group.rows.length}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {navError ? (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
            {navError}
          </p>
        ) : null}

        {!finished ? (
          <>
            <button
              type="button"
              disabled={leaving}
              onClick={goReview}
              className="block w-full rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white shadow-sm disabled:opacity-60"
            >
              {leaving ? 'Saving…' : 'Review and finish'}
            </button>
            <ChangeEmployee sessionId={sessionId} currentName={countedBy} employees={employees} onChanged={setCountedBy} />
            {isAdmin ? <CancelInventory sessionId={sessionId} /> : null}
          </>
        ) : null}
      </main>
    </>
  );
}
