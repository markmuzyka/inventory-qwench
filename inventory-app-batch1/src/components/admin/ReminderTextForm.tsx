'use client';

import { useRef, useState } from 'react';
import { saveTexts } from '@/app/admin/reminders/actions';
import { DirtyNote, ErrorLine, buttonClass, ghostButtonClass, useRunner, useUnsavedGuard } from '@/components/admin/shared';
import { DEFAULT_TEXTS, TEXT_FIELDS, TEXT_MAX, fillText, type ReminderTexts } from '@/lib/reminderRules';

// What the preview shows in place of the names in braces.
const SAMPLE = { day: 'Friday', list: 'Main list', name: 'Alex', started: 'Fri, Dec 25, 2:10 PM', left: '23', total: '165', finished: 'Fri, Dec 25, 6:40 PM', orders: 'Costco, Sysco' };

function TextField({
  which,
  label,
  value,
  onChange,
}: {
  which: keyof ReminderTexts;
  label: string;
  value: string;
  onChange: (text: string) => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);

  // Puts the name where the cursor is.
  function insert(name: string) {
    const field = area.current;
    if (!field) return;
    const start = field.selectionStart;
    const next = `${value.slice(0, start)}{${name}}${value.slice(field.selectionEnd)}`;
    if (next.length > TEXT_MAX) return;
    onChange(next);
    const cursor = start + name.length + 2;
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(cursor, cursor);
    });
  }

  return (
    <div>
      <label className="block text-sm font-semibold text-slate-700">
        {label}
        <textarea
          ref={area}
          className="mt-1 min-h-[120px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900"
          value={value}
          maxLength={TEXT_MAX}
          onChange={(e: { target: HTMLTextAreaElement }) => onChange(e.target.value)}
        />
      </label>
      <p className="mt-1 text-sm text-slate-600">Tap to add:</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {Object.entries(TEXT_FIELDS[which]).map(([name, meaning]) => (
          <button
            key={name}
            type="button"
            onClick={() => insert(name)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-left text-sm text-slate-700"
          >
            <b>{`{${name}}`}</b> {meaning}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm font-semibold text-slate-700">Example</p>
      <p className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-100 px-4 py-3 text-slate-900 [overflow-wrap:anywhere]">
        {fillText(value, SAMPLE)}
      </p>
    </div>
  );
}

export default function ReminderTextForm({ initial }: { initial: ReminderTexts }) {
  const [texts, setTexts] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useRunner(false);
  const same = (a: ReminderTexts, b: ReminderTexts) =>
    a.notStarted === b.notStarted && a.inProgress === b.inProgress && a.finished === b.finished;
  const dirty = !same(texts, baseline);
  useUnsavedGuard(dirty);

  function change(part: Partial<ReminderTexts>) {
    setTexts((current) => ({ ...current, ...part }));
    setSaved(false);
  }

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-bold text-navy">Message text</h2>
        <p className="mt-1 text-sm text-slate-600">The same for the Main list and Omar. Write in any language.</p>
      </div>
      <TextField which="notStarted" label="When nobody has started" value={texts.notStarted} onChange={(notStarted) => change({ notStarted })} />
      <TextField which="inProgress" label="When it is started but not finished" value={texts.inProgress} onChange={(inProgress) => change({ inProgress })} />
      <TextField which="finished" label="To the manager, when a list is finished" value={texts.finished} onChange={(finished) => change({ finished })} />

      <ErrorLine text={error} />
      <DirtyNote dirty={dirty} />
      {saved ? <p className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">✓ Saved</p> : null}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={busy || !dirty}
          onClick={() =>
            void run(
              () => saveTexts(texts),
              () => {
                setBaseline(texts);
                setSaved(true);
              },
            )
          }
          className={`${buttonClass} w-full`}
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        {!same(texts, DEFAULT_TEXTS) ? (
          <button type="button" disabled={busy} onClick={() => change(DEFAULT_TEXTS)} className={`${ghostButtonClass} w-full`}>
            Use the standard text
          </button>
        ) : null}
      </div>
    </div>
  );
}
