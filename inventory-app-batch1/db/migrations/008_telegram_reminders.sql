-- 008: Telegram reminders when an inventory is not finished in time.
--
-- The days, the times and the Telegram group are set in Admin -> Telegram
-- reminders. The bot token is NOT here: it is TELEGRAM_BOT_TOKEN in Vercel.
--
-- Every 5 minutes the database calls the app (Supabase Cron). The app decides
-- whether a reminder is due and sends it. Nothing is sent until the
-- administrator connects a group and switches a reminder on.
-- Safe to run more than once: settings that are already there stay.

-- 1. One row: the group and the connection between database and app --------
create table if not exists reminder_settings (
  id            smallint primary key default 1 check (id = 1),
  chat_id       text,                -- the Telegram group; empty = not connected
  chat_title    text,
  site_url      text,                -- filled in by the app
  -- Proves to the app that a call really comes from this database.
  cron_secret   text not null default (gen_random_uuid()::text || gen_random_uuid()::text),
  last_check_at timestamptz,         -- the last automatic check
  last_error    text                 -- why the last message was not sent
);
insert into reminder_settings (id) values (1) on conflict (id) do nothing;

-- 2. One row per kind of inventory ----------------------------------------
create table if not exists reminder_schedules (
  kind           text primary key check (kind in ('weekly', 'omar')),
  enabled        boolean not null default false,
  days           smallint[] not null check (days <@ '{1,2,3,4,5,6,7}'::smallint[]), -- 1=Mon ... 7=Sun
  remind_at      time not null,      -- first reminder, business time zone
  repeat_minutes int  not null default 60 check (repeat_minutes in (0, 60, 90, 120)), -- 0 = once
  until_time     time not null,      -- no messages after this time
  last_sent_at   timestamptz,
  check (until_time >= remind_at)
);
insert into reminder_schedules (kind, days, remind_at, repeat_minutes, until_time) values
  ('weekly', '{5}',     '18:00', 120, '22:00'),
  ('omar',   '{2,4,7}', '10:00', 60,  '12:00')
on conflict (kind) do nothing;

-- 3. Private: only the app's server may use them ---------------------------
alter table reminder_settings  enable row level security;
alter table reminder_schedules enable row level security;
revoke all on reminder_settings, reminder_schedules from anon, authenticated;
grant select, insert, update, delete on reminder_settings, reminder_schedules to service_role;

-- 4. The automatic check, every 5 minutes ----------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';
    execute 'create extension if not exists pg_net with schema extensions';
  end if;

  if to_regnamespace('cron') is null or to_regnamespace('net') is null then
    raise notice 'pg_cron or pg_net is not available here: reminders will not be checked automatically.';
    return;
  end if;

  -- The same name replaces the old job, so there is never a second one.
  perform cron.schedule('inventory-telegram-reminders', '*/5 * * * *', $job$
    select net.http_post(
      url := s.site_url || '/api/cron/inventory-reminder',
      body := '{}'::jsonb,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || s.cron_secret),
      timeout_milliseconds := 20000)
      from public.reminder_settings s
     where s.site_url is not null
  $job$);
end $$;

-- Lets the app see the new tables right away.
notify pgrst, 'reload schema';
