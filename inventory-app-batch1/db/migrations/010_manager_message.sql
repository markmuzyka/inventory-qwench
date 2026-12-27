-- 010: a private Telegram message to the manager when a list is finished.
--
-- The manager is connected in Admin -> Telegram reminders. Nothing is sent
-- until then. Run 008 and 009 first. Safe to run more than once: it only ADDS
-- things.

alter table reminder_settings
  add column if not exists manager_chat_id text,          -- empty = no messages
  add column if not exists manager_name    text,
  add column if not exists manager_since   timestamptz,   -- only lists finished after this
  add column if not exists manager_error   text,          -- why the last message was not sent
  add column if not exists text_finished   text check (length(text_finished) <= 1000);

-- One row per message sent, so that no list is announced twice. (Finished
-- inventories are locked, so this cannot be a column there.)
create table if not exists finish_messages (
  session_id uuid primary key references inventory_sessions(id) on delete cascade,
  sent_at    timestamptz not null default now()
);

-- Private: only the app's server may use it.
alter table finish_messages enable row level security;
revoke all on finish_messages from anon, authenticated;
grant select, insert, update, delete on finish_messages to service_role;

-- Lets the app see the changes right away.
notify pgrst, 'reload schema';
