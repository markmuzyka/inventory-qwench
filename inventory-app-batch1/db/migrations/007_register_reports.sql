-- 007: the saved reports of the Money Calculator.
--
-- Employees save them in More -> Money Calculator; the administrator reads and
-- deletes them in Admin -> Register reports. Money is kept in whole cents.
-- Safe to run more than once. If the table is already there, the table and its
-- reports stay as they are.

create table if not exists register_reports (
  id            uuid primary key default gen_random_uuid(),
  report_date   date not null default business_today(),
  employee_name text not null,                   -- snapshot
  counts        jsonb not null,                  -- how many of each note, coin and roll
  enabled       jsonb not null,                  -- which parts were switched on
  notes_cents   bigint not null default 0 check (notes_cents >= 0),
  coins_cents   bigint not null default 0 check (coins_cents >= 0),
  rolls_cents   bigint not null default 0 check (rolls_cents >= 0),
  total_cents   bigint not null check (total_cents >= 0),
  note          text,
  created_at    timestamptz not null default now()
);
create index if not exists register_reports_date_idx
  on register_reports (report_date desc, created_at desc);

-- Private: only the app's server may use it.
alter table register_reports enable row level security;
revoke all on register_reports from anon, authenticated;
grant select, insert, update, delete on register_reports to service_role;

-- Lets the app see the new table right away.
notify pgrst, 'reload schema';
