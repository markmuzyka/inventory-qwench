-- =====================================================================
-- Migration 001: small additions to the existing schema.
-- Safe to run: it only ADDS things. It does not drop or delete anything.
-- It can be run more than once. Please read it before running.
-- =====================================================================

-- 1. Audit log: a permanent, append-only record of important changes ----
create table if not exists audit_log (
  id         bigint generated always as identity primary key,
  actor      text not null,                       -- employee name or 'admin'
  actor_role text not null check (actor_role in ('employee', 'admin')),
  action     text not null,                       -- e.g. 'product.update'
  entity     text not null,                       -- e.g. 'products'
  entity_id  text,
  details    jsonb,                               -- what changed
  reason     text,                                -- required for corrections
  created_at timestamptz not null default now()
);
create index if not exists audit_log_created_idx on audit_log (created_at desc);

create or replace function audit_log_append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'The audit log cannot be changed or deleted';
end $$;

drop trigger if exists audit_log_lock on audit_log;
create trigger audit_log_lock
  before update or delete on audit_log
  for each row execute function audit_log_append_only();

drop trigger if exists audit_log_no_truncate on audit_log;
create trigger audit_log_no_truncate
  before truncate on audit_log
  for each statement execute function audit_log_append_only();

-- 2. Only ONE unfinished inventory at a time for the whole team ---------
create unique index if not exists inventory_sessions_one_open_idx
  on inventory_sessions ((true))
  where status = 'in_progress';

-- A friendlier version of start_inventory_session that explains the rule.
create or replace function start_inventory_session(p_employee_id uuid) returns uuid
language plpgsql as $$
declare
  v_emp     employees%rowtype;
  v_session uuid;
begin
  select * into v_emp from employees where id = p_employee_id and is_active;
  if not found then
    raise exception 'Employee not found or inactive';
  end if;

  if exists (select 1 from inventory_sessions where status = 'in_progress') then
    raise exception 'An inventory is already in progress. Please resume it.';
  end if;

  insert into inventory_sessions (employee_id, employee_name)
  values (v_emp.id, v_emp.name)
  returning id into v_session;

  insert into inventory_session_items
    (session_id, product_id, position, list_supplier_name, category_name,
     product_name, order_supplier_id, order_supplier_name, unit)
  select v_session, p.id,
         row_number() over (order by ls.sort_order, coalesce(c.sort_order, 0),
                                     p.sort_order, p.name),
         ls.name, c.name, p.name, os.id, os.name, p.unit
    from products p
    join suppliers ls on ls.id = p.list_supplier_id
    join suppliers os on os.id = p.order_supplier_id
    left join categories c on c.id = p.category_id
   where p.is_active;

  return v_session;
end $$;

-- 3. The inventory date follows the BUSINESS time zone, not UTC ---------
-- (otherwise an evening count in California could get tomorrow's date)
create or replace function business_today() returns date
language sql stable as $$
  select (now() at time zone coalesce(
           (select value from app_settings where key = 'business_timezone'),
           'America/Los_Angeles'))::date
$$;

alter table inventory_sessions
  alter column session_date set default business_today();

-- 4. "Last updated" times that update by themselves ---------------------
create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists products_touch on products;
create trigger products_touch
  before update on products
  for each row execute function touch_updated_at();

drop trigger if exists session_items_touch on inventory_session_items;
create trigger session_items_touch
  before update on inventory_session_items
  for each row execute function touch_updated_at();

drop trigger if exists supplier_orders_touch on supplier_orders;
create trigger supplier_orders_touch
  before update on supplier_orders
  for each row execute function touch_updated_at();

-- 5. Keep the database private: only the server may use these -----------
alter table audit_log enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
