'use client';

import { useRef, useState } from 'react';
import {
  addAnotherDay,
  markReady,
  removeOrderItem,
  saveOrderQty,
  setDeliveryDay,
} from '@/app/orders/[orderId]/actions';

export type EditorRow = {
  id: string;
  category: string | null;
  name: string;
  unit: string | null;
  stock: number | null;
  qty: number;
  note: string | null;
};

export type EditorPalette = { h: string; s: string; st: string; a: string; b: string };

type Props = {
  orderId: string;
  supplierName: string;
  ready: boolean;
  rows: EditorRow[];
  palette: EditorPalette;
  // Omar-style suppliers (delivery on chosen weekdays)
  dayChoices: { day: number; label: string; suggested: boolean; usedBy: string | null }[] | null;
  deliveryDay: number | null;
  deliveryLabel: string | null;
  minItems: number | null;
  inventoryLabel: string;
};

function qtyText(value: number): string {
  return String(value);
}

export default function OrderEditor(props: Props) {
  const { orderId, ready, palette } = props;
  const [rows, setRows] = useState<EditorRow[]>(props.rows);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);

  const missing = props.minItems && rows.length < props.minItems ? props.minItems - rows.length : 0;
  const needsDay = props.dayChoices !== null && props.deliveryDay === null;

  function go(url: string) {
    window.location.assign(url);
  }

  async function run(action: () => Promise<{ ok: boolean; error?: string }>, onOk?: () => void) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await action();
      if (result.ok) {
        onOk?.();
      } else {
        setMessage({ kind: 'error', text: result.error ?? 'Something went wrong.' });
      }
    } catch {
      setMessage({ kind: 'error', text: 'Could not reach the server. Please try again.' });
    }
    setBusy(false);
  }

  function chooseDay(day: number) {
    void run(
      () => setDeliveryDay(orderId, day),
      () => go(`/orders/${orderId}`),
    );
  }

  function addDay(day: number) {
    setBusy(true);
    setMessage(null);
    addAnotherDay(orderId, day)
      .then((result) => {
        if (result.ok) go(`/orders/${result.orderId}`);
        else {
          setMessage({ kind: 'error', text: result.error });
          setBusy(false);
        }
      })
      .catch(() => {
        setMessage({ kind: 'error', text: 'Could not reach the server. Please try again.' });
        setBusy(false);
      });
  }

  function finalize() {
    void run(
      () => markReady(orderId, acknowledged),
      () => go(`/orders/${orderId}`),
    );
  }

  function removeRow(row: EditorRow) {
    void run(
      () => removeOrderItem(orderId, row.id),
      () => setRows((current) => current.filter((r) => r.id !== row.id)),
    );
  }

  function orderText(): string {
    const lines: string[] = [];
    lines.push(`${props.supplierName.toUpperCase()} ORDER${props.deliveryLabel ? ` - delivery ${props.deliveryLabel}` : ''}`);
    lines.push(props.inventoryLabel);
    let category: string | null | undefined = undefined;
    for (const row of rows) {
      if (row.category !== category) {
        category = row.category;
        lines.push('');
        if (category) lines.push(category);
      }
      lines.push(`- ${row.name}: ${qtyText(row.qty)}${row.unit ? ` ${row.unit}` : ''}`);
    }
    return lines.join('\n');
  }

  async function copyText() {
    const text = orderText();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setMessage({ kind: 'error', text: 'Copying is not allowed in this browser. Use Print instead.' });
    }
  }

  // Group lines by category for display.
  const sections: { category: string | null; rows: EditorRow[] }[] = [];
  for (const row of rows) {
    const last = sections[sections.length - 1];
    if (last && last.category === row.category) last.rows.push(row);
    else sections.push({ category: row.category, rows: [row] });
  }

  return (
    <div className="space-y-5">
      {props.dayChoices ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Delivery day</h2>
          {ready ? (
            <p className="mt-2 text-xl font-bold text-slate-900">{props.deliveryLabel}</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-600">Tap the day this order is for.</p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                {props.dayChoices.map((choice) => {
                  const selected = props.deliveryDay === choice.day;
                  const taken = choice.usedBy !== null && !selected;
                  return (
                    <button
                      key={choice.day}
                      type="button"
                      disabled={busy || taken}
                      onClick={() => chooseDay(choice.day)}
                      className={`min-h-[64px] rounded-2xl border-2 px-2 py-2 text-base font-bold disabled:opacity-40 ${
                        selected ? 'text-white' : 'bg-white text-slate-900'
                      }`}
                      style={
                        selected
                          ? { backgroundColor: palette.h, borderColor: palette.h }
                          : { borderColor: palette.h }
                      }
                    >
                      {choice.label}
                      {choice.suggested && !selected ? (
                        <span className="block text-xs font-semibold text-slate-600">next delivery</span>
                      ) : null}
                      {taken ? <span className="block text-xs font-semibold">has an order</span> : null}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      ) : null}

      {message ? (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 ${
            message.kind === 'error' ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {props.minItems ? (
        missing > 0 ? (
          <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 font-semibold text-amber-900">
            Only {rows.length} {rows.length === 1 ? 'item' : 'items'}. {props.supplierName} needs at least{' '}
            {props.minItems}. {missing} more {missing === 1 ? 'item is' : 'items are'} needed.
          </p>
        ) : (
          <p className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">
            {rows.length} items: the minimum of {props.minItems} is reached.
          </p>
        )
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between px-5 py-3 text-white" style={{ backgroundColor: palette.h }}>
          <h2 className="text-lg font-bold">To order</h2>
          <span className="text-sm font-semibold">
            {rows.length} {rows.length === 1 ? 'item' : 'items'}
          </span>
        </div>
        {rows.length === 0 ? (
          <p className="bg-white px-5 py-4 text-slate-600">This order has no items.</p>
        ) : (
          sections.map((section, sectionIndex) => (
            <div key={`${section.category ?? 'none'}-${sectionIndex}`}>
              {section.category ? (
                <div
                  className="px-5 py-2 text-center text-base font-bold"
                  style={{ backgroundColor: palette.s, color: palette.st }}
                >
                  {section.category}
                </div>
              ) : null}
              {section.rows.map((row, index) => (
                <Line
                  key={row.id}
                  row={row}
                  orderId={orderId}
                  ready={ready}
                  disabled={busy}
                  background={index % 2 === 0 ? palette.a : palette.b}
                  onSaved={(qty) =>
                    setRows((current) => current.map((r) => (r.id === row.id ? { ...r, qty } : r)))
                  }
                  onRemove={() => removeRow(row)}
                />
              ))}
            </div>
          ))
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-navy">Send the list</h2>
        <p className="mt-1 text-sm text-slate-600">
          The app never sends anything by itself. Copy the list and send it, or print this page.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={copyText}
            className="min-h-[56px] rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-800"
          >
            {copied ? '✓ Copied' : 'Copy list'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[56px] rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-800"
          >
            Print
          </button>
        </div>
      </section>

      {props.dayChoices && props.deliveryDay !== null ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Another delivery day</h2>
          <p className="mt-1 text-sm text-slate-600">
            Makes a second order for another day with a copy of these items. Then change the quantities in each order.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {props.dayChoices
              .filter((choice) => choice.day !== props.deliveryDay)
              .map((choice) => (
                <button
                  key={choice.day}
                  type="button"
                  disabled={busy || choice.usedBy !== null}
                  onClick={() => addDay(choice.day)}
                  className="min-h-[56px] rounded-2xl border border-slate-300 bg-white px-2 py-2 text-base font-bold text-slate-800 disabled:opacity-40"
                >
                  + {choice.label}
                  {choice.usedBy ? <span className="block text-xs font-semibold">has an order</span> : null}
                </button>
              ))}
          </div>
        </section>
      ) : null}

      {!ready ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Mark as ready</h2>
          <p className="mt-1 text-sm text-slate-600">
            Do this when the list is final. A ready order is locked and cannot be changed.
          </p>

          {needsDay ? (
            <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-900">Choose the delivery day first.</p>
          ) : null}

          {missing > 0 ? (
            <label className="mt-3 flex items-start gap-3 rounded-xl bg-amber-50 px-4 py-3 text-base text-amber-900">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e: { target: HTMLInputElement }) => setAcknowledged(e.target.checked)}
                className="mt-1 h-6 w-6 shrink-0"
              />
              <span>
                I understand this order has fewer than {props.minItems} items and may be refused or delayed.
              </span>
            </label>
          ) : null}

          {!confirming ? (
            <button
              type="button"
              disabled={busy || rows.length === 0 || needsDay || (missing > 0 && !acknowledged)}
              onClick={() => setConfirming(true)}
              className="mt-4 w-full rounded-2xl bg-navy px-5 py-4 text-lg font-bold text-white shadow-sm disabled:opacity-50"
            >
              Mark as ready
            </button>
          ) : (
            <div className="mt-4 rounded-xl border-2 border-navy p-4">
              <p className="font-semibold text-slate-900">This order will be locked. Mark it as ready now?</p>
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
                  onClick={finalize}
                  className="rounded-2xl bg-navy px-4 py-3 text-base font-bold text-white disabled:opacity-50"
                >
                  {busy ? 'Saving…' : 'Yes, ready'}
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

function Line({
  row,
  orderId,
  ready,
  disabled,
  background,
  onSaved,
  onRemove,
}: {
  row: EditorRow;
  orderId: string;
  ready: boolean;
  disabled: boolean;
  background: string;
  onSaved: (qty: number) => void;
  onRemove: () => void;
}) {
  const [value, setValue] = useState(qtyText(row.qty));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const saved = useRef(qtyText(row.qty));

  async function save() {
    if (value.trim() === saved.current) return;
    setState('saving');
    setError(null);
    try {
      const result = await saveOrderQty(orderId, row.id, value);
      if (result.ok) {
        saved.current = value.trim();
        const number = Number(value.trim().replace(',', '.'));
        if (!Number.isNaN(number)) onSaved(number);
        setState('saved');
      } else {
        setState('error');
        setError(result.error);
      }
    } catch {
      setState('error');
      setError('Could not reach the server.');
    }
  }

  return (
    <div className="px-5 py-3" style={{ backgroundColor: background }}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight text-slate-900">{row.name}</p>
          <p className="text-sm text-slate-600">
            {row.unit ? `${row.unit} · ` : ''}
            in stock: {row.stock === null ? '—' : row.stock}
          </p>
        </div>
        {ready ? (
          <p className="shrink-0 text-xl font-bold text-slate-900">{qtyText(row.qty)}</p>
        ) : (
          <>
            <input
              type="text"
              inputMode="decimal"
              aria-label={`Order quantity for ${row.name}`}
              value={value}
              disabled={disabled}
              onChange={(e: { target: HTMLInputElement }) => {
                setValue(e.target.value);
                setState('idle');
              }}
              onBlur={save}
              onKeyDown={(e: { key: string; currentTarget: HTMLInputElement }) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              className="h-12 w-20 shrink-0 rounded-xl border border-slate-300 bg-white px-2 text-center text-lg font-bold"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={onRemove}
              aria-label={`Remove ${row.name}`}
              className="h-12 w-12 shrink-0 rounded-xl border border-slate-300 bg-white text-xl font-bold text-red-700 disabled:opacity-50"
            >
              ×
            </button>
          </>
        )}
      </div>
      {row.note ? (
        <div className="mt-2 flex w-full items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-xs font-black text-white">
            ?
          </span>
          <span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
            <span className="font-bold">Note from the count: </span>
            {row.note}
          </span>
        </div>
      ) : null}
      {state === 'saving' ? <p className="mt-1 text-sm text-slate-600">Saving…</p> : null}
      {state === 'saved' ? <p className="mt-1 text-sm font-semibold text-green-700">✓ Saved</p> : null}
      {state === 'error' && error ? (
        <p role="alert" className="mt-1 text-sm font-semibold text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
