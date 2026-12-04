import Link from 'next/link';
import { notFound } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import CancelInventory from '@/components/CancelInventory';
import ProgressBar from '@/components/ProgressBar';
import { requireEmployee } from '@/lib/auth/session';
import { formatDateOnly } from '@/lib/dates';
import { buildGroups, groupLabel, hasOrder, progress, type Group } from '@/lib/grouping';
import { getItems, getSession } from '@/lib/inventoryData';
import { supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function InventoryOverviewPage({ params }: { params: { sessionId: string } }) {
  const access = await requireEmployee();
  if (!isUuid(params.sessionId)) notFound();

  const [session, items] = await Promise.all([getSession(params.sessionId), getItems(params.sessionId)]);
  if (!session) notFound();

  const groups = buildGroups(items);
  const total = progress(items);
  const orderLines = items.filter(hasOrder).length;
  const finished = session.status === 'completed';

  // One section per supplier, in the order of the printed list.
  const sections: { supplier: string; groups: Group[] }[] = [];
  for (const group of groups) {
    const last = sections[sections.length - 1];
    if (last && last.supplier === group.supplier) last.groups.push(group);
    else sections.push({ supplier: group.supplier, groups: [group] });
  }

  return (
    <>
      <AppHeader
        title={finished ? 'Finished Inventory' : 'Weekly Inventory'}
        subtitle={`${formatDateOnly(session.session_date)} · ${session.employee_name}`}
        backHref="/"
      />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {finished ? (
          <div className="rounded-2xl bg-slate-100 px-5 py-4 text-slate-800">
            <p className="font-bold">This inventory is finished and locked.</p>
            <p className="mt-1 text-sm">You can look at the numbers, but they cannot be changed.</p>
            <Link href="/orders" className="mt-3 inline-block font-bold text-navy underline">
              Open Order Summary
            </Link>
          </div>
        ) : null}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <ProgressBar counted={total.counted} total={total.total} color="#1F3864" label="Whole inventory" />
          <p className="mt-3 text-sm text-slate-600">
            {orderLines} {orderLines === 1 ? 'item' : 'items'} with an order quantity
          </p>
        </div>

        {sections.map((section) => {
          const palette = supplierPalette(section.supplier);
          const sectionItems = section.groups.flatMap((g) => g.items);
          const sectionProgress = progress(sectionItems);
          return (
            <section key={section.supplier} className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
              <div
                className="flex items-center justify-between px-5 py-3 text-white"
                style={{ backgroundColor: palette.h }}
              >
                <h2 className="text-lg font-bold">{section.supplier}</h2>
                <span className="text-sm font-semibold">
                  {sectionProgress.counted} / {sectionProgress.total}
                </span>
              </div>
              <ul>
                {section.groups.map((group, index) => {
                  const p = progress(group.items);
                  const done = p.counted === p.total;
                  return (
                    <li key={group.index} style={{ backgroundColor: index % 2 === 0 ? palette.a : palette.b }}>
                      <Link
                        href={`/inventory/${session.id}/count/${group.index}`}
                        className="flex min-h-[56px] items-center justify-between gap-3 px-5 py-3"
                      >
                        <span className="text-base font-semibold text-slate-900">{groupLabel(group)}</span>
                        <span
                          className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${
                            done ? 'bg-green-600 text-white' : 'bg-white/80 text-slate-700'
                          }`}
                        >
                          {done ? '✓ ' : ''}
                          {p.counted} / {p.total}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {!finished ? (
          <>
            <Link
              href={`/inventory/${session.id}/review`}
              className="block rounded-2xl bg-navy px-5 py-4 text-center text-lg font-bold text-white shadow-sm"
            >
              Review and finish
            </Link>
            {access.admin ? <CancelInventory sessionId={session.id} /> : null}
          </>
        ) : null}
      </main>
    </>
  );
}
