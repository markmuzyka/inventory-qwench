import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import { requireEmployee } from '@/lib/auth/session';
import { db } from '@/lib/supabase';
import { DEFAULT_TIMEZONE, formatWhen } from '@/lib/dates';
import SignOutButton from '@/components/SignOutButton';
import { signOut } from '@/app/actions';
import { countDraftOrders } from '@/lib/ordersData';

export const dynamic = 'force-dynamic';

type OpenSession = { id: string; employee_name: string; started_at: string };

async function loadHomeData(): Promise<{
  open: OpenSession | null;
  timeZone: string;
  problem: string | null;
  drafts: { total: number; omar: number };
}> {
  try {
    const client = db();
    const [sessions, setting] = await Promise.all([
      client
        .from('inventory_sessions')
        .select('id, employee_name, started_at')
        .eq('status', 'in_progress')
        .order('started_at', { ascending: false })
        .limit(1),
      client.from('app_settings').select('value').eq('key', 'business_timezone').maybeSingle(),
    ]);
    if (sessions.error) throw new Error(sessions.error.message);
    const open = (sessions.data?.[0] as OpenSession | undefined) ?? null;
    const timeZone = (setting.data?.value as string | undefined) ?? DEFAULT_TIMEZONE;
    // Not critical: if this fails the home page still works.
    const drafts = await countDraftOrders().catch(() => ({ total: 0, omar: 0 }));
    return { open, timeZone, problem: null, drafts };
  } catch (error) {
    console.error('Home data failed:', error);
    return {
      open: null,
      timeZone: DEFAULT_TIMEZONE,
      problem: 'The database could not be reached.',
      drafts: { total: 0, omar: 0 },
    };
  }
}

function Tile({
  href,
  title,
  hint,
  primary,
}: {
  href: string;
  title: string;
  hint?: string;
  primary?: boolean;
}) {
  const style = primary
    ? 'bg-navy text-white border-navy'
    : 'bg-white text-slate-900 border-slate-200';
  return (
    <Link
      href={href}
      className={`block min-h-[76px] rounded-2xl border px-5 py-4 shadow-sm active:opacity-90 ${style}`}
    >
      <span className="block text-lg font-bold">{title}</span>
      {hint ? (
        <span className={`mt-0.5 block text-sm ${primary ? 'text-white/80' : 'text-slate-600'}`}>
          {hint}
        </span>
      ) : null}
    </Link>
  );
}

function DisabledTile({ title, hint }: { title: string; hint: string }) {
  return (
    <div
      aria-disabled="true"
      className="min-h-[76px] rounded-2xl border border-slate-200 bg-slate-100 px-5 py-4 text-slate-400"
    >
      <span className="block text-lg font-bold">{title}</span>
      <span className="mt-0.5 block text-sm">{hint}</span>
    </div>
  );
}

export default async function HomePage() {
  const access = await requireEmployee();
  const { open, timeZone, problem, drafts } = await loadHomeData();

  return (
    <>
      <AppHeader title="Inventory" subtitle="Weekly inventory and supplier orders" />
      <main className="mx-auto max-w-3xl space-y-3 px-5 py-6">
        {problem ? (
          <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
            {problem} Please tell the administrator.
          </p>
        ) : null}

        <Tile
          href="/inventory/new"
          title="Start Weekly Inventory"
          hint="Count the stock and enter what to order"
          primary
        />

        {open ? (
          <Tile
            href={`/inventory/${open.id}`}
            title="Resume Inventory"
            hint={`Started by ${open.employee_name} · ${formatWhen(open.started_at, timeZone)}`}
          />
        ) : (
          <DisabledTile title="Resume Inventory" hint="No unfinished inventory" />
        )}

        <Tile href="/reports" title="Previous Reports" hint="Look at earlier weeks" />
        <Tile
          href="/orders"
          title="Order Summary"
          hint={
            drafts.total > 0
              ? `${drafts.total} ${drafts.total === 1 ? 'order is' : 'orders are'} waiting${
                  drafts.omar > 0 ? ' · Omar: send to the Manager before 12:00 PM' : ''
                }`
              : 'What to order from each supplier'
          }
        />

        {access.admin ? null : <Tile href="/more" title="More" hint="Money Calculator and other tools" />}

        {access.admin ? <Tile href="/admin" title="Admin Panel" hint="Products, employees and more" /> : null}

        <Link href="/help" className="block px-2 pt-2 text-center text-base font-semibold text-navy underline">
          Add this app to your phone
        </Link>

        <div className="pt-2">
          <SignOutButton action={signOut} />
        </div>
      </main>
    </>
  );
}
