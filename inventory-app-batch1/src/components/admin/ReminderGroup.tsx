'use client';

import { useState } from 'react';
import { connectGroup, findGroups, sendTestMessage } from '@/app/admin/reminders/actions';
import { ErrorLine, buttonClass, ghostButtonClass, useRunner } from '@/components/admin/shared';
import type { TelegramGroup } from '@/lib/telegramGroups';

export default function ReminderGroup({ connected }: { connected: string | null }) {
  // No page refresh: it would throw away the groups found and unsaved times below.
  const { busy, error, run } = useRunner(false);
  const [title, setTitle] = useState(connected);
  const [groups, setGroups] = useState<TelegramGroup[] | null>(null);
  const [tested, setTested] = useState(false);

  const find = () =>
    run(async () => {
      setTested(false);
      setGroups(null);
      const result = await findGroups();
      if (!result.ok) return result;
      setGroups(result.groups);
      return { ok: true };
    });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-navy">Telegram group</h2>
      <p className="mt-1 text-slate-700">
        {title ? (
          <>
            Connected: <b>{title}</b>
          </>
        ) : (
          'Not connected. Add your bot to the group, then press Find group.'
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void find()} className={title ? ghostButtonClass : buttonClass}>
          {title ? 'Change group' : 'Find group'}
        </button>
        {title ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTested(false);
              void run(sendTestMessage, () => setTested(true));
            }}
            className={buttonClass}
          >
            Send a test message
          </button>
        ) : null}
      </div>
      {groups?.length === 0 ? (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
          No group found. Telegram only remembers the last 24 hours: remove the bot from the group, add it again, and press
          the button once more.
        </p>
      ) : null}
      {groups && groups.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {groups.map((group) => (
            <li key={group.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-100 px-4 py-2">
              <span className="font-semibold text-slate-900 [overflow-wrap:anywhere]">{group.title}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => connectGroup(group.id),
                    () => {
                      setTitle(group.title);
                      setGroups(null);
                    },
                  )
                }
                className={buttonClass}
              >
                Connect
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {tested ? <p className="mt-3 rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">✓ Sent. Check the group.</p> : null}
      <ErrorLine text={error} />
    </div>
  );
}
