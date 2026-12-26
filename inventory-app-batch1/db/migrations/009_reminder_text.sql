-- 009: the text of the Telegram reminders can be changed in
-- Admin -> Telegram reminders. Empty (null) = the standard text of the app.
-- Run 008_telegram_reminders.sql first. Safe to run more than once: it only
-- ADDS two columns.

alter table reminder_settings
  add column if not exists text_not_started text check (length(text_not_started) <= 1000),
  add column if not exists text_in_progress text check (length(text_in_progress) <= 1000);

-- Lets the app see the new columns right away.
notify pgrst, 'reload schema';
