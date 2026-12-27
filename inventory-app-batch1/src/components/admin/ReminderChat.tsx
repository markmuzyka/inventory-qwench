'use client';

import { useState } from 'react';
import {
  connectGroup,
  connectManager,
  disconnectManager,
  findGroups,
  findPeople,
  sendManagerTest,
  sendTestMessage,
} from '@/app/admin/reminders/actions';
import { ErrorLine, buttonClass, ghostButtonClass, useRunner } from '@/components/admin/shared';
import type { TelegramGroup } from '@/lib/telegramGroups';

// The same card for the two places messages go to.
const CARDS = {
  group: {
    heading: 'Telegram group',
    about: 'Gets the reminders about unfinished lists.',
    start: 'Not connected. Add your bot to the group, then press Find group.',
    findLabel: 'Find group',
    changeLabel: 'Change group',
    none: 'No group found. Telegram only remembers the last 24 hours: remove the bot from the group, add it again, and press the button once more.',
    sent: '✓ Sent. Check the group.',
    find: findGroups,
    connect: connectGroup,
    test: sendTestMessage,
    disconnect: null,
  },
  manager: {
    heading: 'Manager',
    about: 'Gets a private message each time the Main list or Omar is finished.',
    start: 'Not connected. The manager opens your bot in Telegram and presses Start. Then press Find manager.',
    findLabel: 'Find manager',
    changeLabel: 'Change manager',
    none: 'Nobody found. Telegram only remembers the last 24 hours: ask the manager to send the bot any message, then press the button once more.',
    sent: '✓ Sent to the manager.',
    find: findPeople,
    connect: connectManager,
    test: sendManagerTest,
    disconnect: disconnectManager,
  },
};

export default function ReminderChat({ target, connected }: { target: keyof typeof CARDS; connected: string | null }) {
  const card = CARDS[target];
  // No page refresh: it would throw away the groups found and unsaved times below.
  const { busy, error, run } = useRunner(false);
  const [title, setTitle] = useState(connected);
  const [groups, setGroups] = useState<TelegramGroup[] | null>(null);
  const [tested, setTested] = useState(false);

  const find = () =>
    run(async () => {
      setTested(false);
      setGroups(null);
      const result = await card.find();
      if (!result.ok) return result;
      setGroups(result.groups);
      return { ok: true };
    });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-navy">{card.heading}</h2>
      <p className="text-sm text-slate-600">{card.about}</p>
      <p className="mt-1 text-slate-700">
        {title ? (
          <>
            Connected: <b>{title}</b>
          </>
        ) : (
          card.start
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void find()} className={title ? ghostButtonClass : buttonClass}>
          {title ? card.changeLabel : card.findLabel}
        </button>
        {title ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTested(false);
              void run(card.test, () => setTested(true));
            }}
            className={buttonClass}
          >
            Send a test message
          </button>
        ) : null}
        {title && card.disconnect ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTested(false);
              void run(card.disconnect, () => setTitle(null));
            }}
            className={ghostButtonClass}
          >
            Turn off
          </button>
        ) : null}
      </div>
      {groups?.length === 0 ? (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
          {card.none}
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
                    () => card.connect(group.id),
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
      {tested ? <p className="mt-3 rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">{card.sent}</p> : null}
      <ErrorLine text={error} />
    </div>
  );
}
