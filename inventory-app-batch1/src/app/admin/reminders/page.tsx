import AppHeader from '@/components/AppHeader';
import ReminderChat from '@/components/admin/ReminderChat';
import ReminderScheduleForm from '@/components/admin/ReminderScheduleForm';
import ReminderTextForm from '@/components/admin/ReminderTextForm';
import { requireAdmin } from '@/lib/auth/session';
import { formatWhen } from '@/lib/dates';
import { env } from '@/lib/env';
import { getTimeZone } from '@/lib/inventoryData';
import { RemindersNotReady, getReminderSchedules, getReminderSettings, reminderTexts, type ReminderSettings } from '@/lib/reminders';
import type { ReminderSchedule } from '@/lib/reminderRules';

export const dynamic = 'force-dynamic';

const STALE_MS = 20 * 60_000; // the check runs every 5 minutes

export default async function RemindersPage() {
  const access = await requireAdmin();

  let settings: ReminderSettings | null = null;
  let schedules: ReminderSchedule[] = [];
  let timeZone = 'America/Los_Angeles';
  let problem: string | null = access.test
    ? 'Reminders are not available in the test profile, so a test can never write to the real group.'
    : null;
  if (!problem) {
    try {
      [settings, schedules, timeZone] = await Promise.all([getReminderSettings(), getReminderSchedules(), getTimeZone()]);
    } catch (error) {
      if (!(error instanceof RemindersNotReady)) console.error('Reminders page failed:', error);
      problem = error instanceof RemindersNotReady ? error.message : 'The reminders could not be loaded.';
    }
  }

  const checkedAt = settings?.last_check_at ?? null;
  const stale = !checkedAt || Date.now() - new Date(checkedAt).getTime() > STALE_MS;

  return (
    <>
      <AppHeader title="Telegram reminders" subtitle="Unfinished and finished inventories" backHref="/admin" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        {problem ? <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900 [overflow-wrap:anywhere]">{problem}</p> : null}
        {settings ? (
          <>
            {!env.telegramBotToken() ? (
              <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
                The bot token is missing. In Vercel add <b>TELEGRAM_BOT_TOKEN</b> (Settings → Environment Variables), then
                Redeploy.
              </p>
            ) : null}
            {settings.last_error ? (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
                The last reminder was not sent. {settings.last_error}
              </p>
            ) : null}
            {settings.manager_error ? (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
                The last message to the manager was not sent. {settings.manager_error}
              </p>
            ) : null}
            <ReminderChat target="group" connected={settings.chat_id ? settings.chat_title : null} />
            <ReminderChat target="manager" connected={settings.manager_chat_id ? settings.manager_name : null} />
            {schedules.map((s) => (
              <ReminderScheduleForm
                key={s.kind}
                kind={s.kind}
                initial={{
                  enabled: s.enabled,
                  days: s.days,
                  remindAt: s.remind_at.slice(0, 5),
                  repeatMinutes: s.repeat_minutes,
                  until: s.until_time.slice(0, 5),
                }}
              />
            ))}
            <ReminderTextForm initial={reminderTexts(settings)} />
            <div className="space-y-2 text-sm text-slate-600">
              <p>
                No message is sent if the inventory was finished that day or the day before. Times are in the{' '}
                {timeZone.replace(/_/g, ' ')} time zone.
              </p>
              {settings.site_url ? (
                <p className={stale ? 'font-semibold text-amber-800' : ''}>
                  {checkedAt ? `Last automatic check: ${formatWhen(checkedAt, timeZone)}.` : 'No automatic check yet.'}
                  {stale
                    ? ' It should run every 5 minutes. If this does not change in 10 minutes, run db/migrations/008_telegram_reminders.sql in Supabase again.'
                    : ''}
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </main>
    </>
  );
}
