'use client';

import { useRef, useState } from 'react';
import { addProduct, updateProduct } from '@/app/admin/actions';
import { DirtyNote, ErrorLine, buttonClass, inputClass, useRunner, useUnsavedGuard } from '@/components/admin/shared';

type Option = { id: string; name: string };

type Props = {
  mode: 'add' | 'edit';
  productId?: string;
  listSuppliers: Option[]; // add: choose; edit: only the current one
  categoriesBySupplier: Record<string, Option[]>;
  suppliers: Option[]; // for "order from"
  initial: { listSupplierId: string; categoryId: string | null; orderSupplierId: string; name: string; unit: string; parLevel: string };
  unitHints: string[];
};

export default function ProductForm(props: Props) {
  const [listSupplierId, setListSupplierId] = useState(props.initial.listSupplierId);
  const [categoryId, setCategoryId] = useState<string>(props.initial.categoryId ?? '');
  const [orderSupplierId, setOrderSupplierId] = useState(props.initial.orderSupplierId);
  const [name, setName] = useState(props.initial.name);
  const [unit, setUnit] = useState(props.initial.unit);
  const [parLevel, setParLevel] = useState(props.initial.parLevel);
  const { busy, error, run } = useRunner(false);
  const [done, setDone] = useState(false);
  const leaving = useRef(false);
  const dirty =
    name !== props.initial.name ||
    unit !== props.initial.unit ||
    parLevel !== props.initial.parLevel ||
    categoryId !== (props.initial.categoryId ?? '') ||
    orderSupplierId !== props.initial.orderSupplierId ||
    (props.mode === 'add' && listSupplierId !== props.initial.listSupplierId);
  useUnsavedGuard(dirty, leaving);

  const categories = props.categoriesBySupplier[listSupplierId] ?? [];

  async function submit() {
    setDone(false);
    const ok = await run(() =>
      props.mode === 'add'
        ? addProduct({
            listSupplierId,
            categoryId: categoryId || null,
            orderSupplierId,
            name,
            unit,
            parLevel,
          })
        : updateProduct(props.productId ?? '', { categoryId: categoryId || null, orderSupplierId, name, unit, parLevel }),
    );
    if (ok) {
      leaving.current = true;
      window.location.assign('/admin/products');
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <label className="block text-sm font-semibold text-slate-700">
        Name
        <input className={`${inputClass} mt-1`} value={name} maxLength={80} onChange={(e: { target: HTMLInputElement }) => setName(e.target.value)} />
      </label>

      <label className="block text-sm font-semibold text-slate-700">
        Section of the list
        <select
          className={`${inputClass} mt-1`}
          value={listSupplierId}
          disabled={props.mode === 'edit'}
          onChange={(e: { target: HTMLSelectElement }) => {
            setListSupplierId(e.target.value);
            setCategoryId('');
          }}
        >
          {props.listSuppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {props.mode === 'edit' ? (
          <span className="mt-1 block text-xs font-normal text-slate-600">
            To move a product to another section, deactivate it and add a new one there.
          </span>
        ) : null}
      </label>

      {categories.length > 0 ? (
        <label className="block text-sm font-semibold text-slate-700">
          Category
          <select className={`${inputClass} mt-1`} value={categoryId} onChange={(e: { target: HTMLSelectElement }) => setCategoryId(e.target.value)}>
            <option value="">Choose a category…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label className="block text-sm font-semibold text-slate-700">
        Order from
        <select className={`${inputClass} mt-1`} value={orderSupplierId} onChange={(e: { target: HTMLSelectElement }) => setOrderSupplierId(e.target.value)}>
          {props.suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm font-semibold text-slate-700">
        Unit (for example: case, lb, pcs)
        <input
          className={`${inputClass} mt-1`}
          list="unit-hints"
          value={unit}
          maxLength={30}
          onChange={(e: { target: HTMLInputElement }) => setUnit(e.target.value)}
        />
        <datalist id="unit-hints">
          {props.unitHints.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
      </label>

      <label className="block text-sm font-semibold text-slate-700">
        Par level (optional)
        <input
          className={`${inputClass} mt-1`}
          type="text"
          inputMode="decimal"
          placeholder="for example 3"
          value={parLevel}
          maxLength={10}
          onChange={(e: { target: HTMLInputElement }) => setParLevel(e.target.value)}
        />
        <span className="mt-1 block text-xs font-normal text-slate-600">
          The stock level at which this product is usually ordered. When the count is at or below it and the product is
          not in the order, the Order Summary shows a small &quot;Worth a check&quot; reminder. Leave empty for no reminder.
        </span>
      </label>

      <ErrorLine text={error} />
      <DirtyNote dirty={dirty} />
      {done ? <p className="text-green-700">Saved.</p> : null}
      <button type="button" disabled={busy || name.trim() === ''} onClick={submit} className={`${buttonClass} w-full`}>
        {busy ? 'Saving…' : props.mode === 'add' ? 'Add product' : 'Save changes'}
      </button>
      <p className="text-sm text-slate-600">Changes apply to the next inventories. Finished inventories are not changed.</p>
    </div>
  );
}
