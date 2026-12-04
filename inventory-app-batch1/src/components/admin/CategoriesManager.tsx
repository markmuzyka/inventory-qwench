'use client';

import { useState } from 'react';
import { addCategory, moveCategory, renameCategory } from '@/app/admin/actions';
import { ErrorLine, buttonClass, inputClass, useRunner } from '@/components/admin/shared';
import type { Palette } from '@/lib/supplierColors';

type Category = { id: string; name: string };
type Section = { supplierId: string; supplierName: string; palette: Palette; categories: Category[] };

function Row({ category, first, last }: { category: Category; first: boolean; last: boolean }) {
  const [name, setName] = useState(category.name);
  const { busy, error, run } = useRunner();
  return (
    <li className="border-t border-slate-100 px-4 py-3">
      <div className="flex items-center gap-2">
        <div className="flex shrink-0 flex-col gap-1">
          <button
            type="button"
            aria-label="Move up"
            disabled={busy || first}
            onClick={() => run(() => moveCategory(category.id, 'up'))}
            className="h-9 w-10 rounded-lg border border-slate-300 bg-white text-base disabled:opacity-30"
          >
            ▲
          </button>
          <button
            type="button"
            aria-label="Move down"
            disabled={busy || last}
            onClick={() => run(() => moveCategory(category.id, 'down'))}
            className="h-9 w-10 rounded-lg border border-slate-300 bg-white text-base disabled:opacity-30"
          >
            ▼
          </button>
        </div>
        <input
          className={inputClass}
          value={name}
          maxLength={80}
          aria-label="Category name"
          onChange={(e: { target: HTMLInputElement }) => setName(e.target.value)}
        />
        <button
          type="button"
          disabled={busy || name.trim() === category.name}
          onClick={() => run(() => renameCategory(category.id, name))}
          className={buttonClass}
        >
          Save
        </button>
      </div>
      <ErrorLine text={error} />
    </li>
  );
}

function AddRow({ supplierId }: { supplierId: string }) {
  const [name, setName] = useState('');
  const { busy, error, run } = useRunner();
  return (
    <div className="border-t border-slate-200 bg-white px-4 py-3">
      <div className="flex items-center gap-2">
        <input
          className={inputClass}
          value={name}
          maxLength={80}
          placeholder="New category name"
          aria-label="New category name"
          onChange={(e: { target: HTMLInputElement }) => setName(e.target.value)}
        />
        <button type="button" disabled={busy || name.trim() === ''} onClick={() => run(() => addCategory(supplierId, name))} className={buttonClass}>
          Add
        </button>
      </div>
      <ErrorLine text={error} />
    </div>
  );
}

export default function CategoriesManager({ sections }: { sections: Section[] }) {
  return (
    <div className="space-y-5">
      {sections.map((section) => (
        <section key={section.supplierId} className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
          <h2 className="px-5 py-3 text-lg font-bold text-white" style={{ backgroundColor: section.palette.h }}>
            {section.supplierName}
          </h2>
          {section.categories.length === 0 ? (
            <p className="bg-white px-5 py-3 text-slate-600">No categories. Products here are shown as one list.</p>
          ) : (
            <ul className="bg-white">
              {section.categories.map((category, index) => (
                <Row key={category.id} category={category} first={index === 0} last={index === section.categories.length - 1} />
              ))}
            </ul>
          )}
          <AddRow supplierId={section.supplierId} />
        </section>
      ))}
      <p className="text-sm text-slate-600">
        Renaming or moving a category changes only the next inventories. Finished inventories keep what they had.
      </p>
    </div>
  );
}
