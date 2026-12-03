-- =====================================================================
-- Inventory app: DRAFT database schema for review (Supabase / Postgres)
-- Not yet run against a database. Nothing here is final until approved.
-- =====================================================================
-- Design rules
--   1. Catalog (suppliers, categories, products) is editable by admins.
--   2. An inventory session copies ("snapshots") the catalog when it starts,
--      so old reports never change when the catalog changes.
--   3. Completed sessions and "ready" orders are locked by triggers.
--   4. A supplier order is a separate record created FROM a session.
--   5. All access goes through the server (service role). RLS is enabled
--      on every table with NO policies, so the public anon key can read
--      and write nothing.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------
create table app_settings (
  key   text primary key,
  value text not null
);

-- ---------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------
create table suppliers (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null unique,
  color_hex              text not null,          -- supplier color from the paper list
  sort_order             int  not null default 0,
  is_active              boolean not null default true,
  -- schedule and rules (all optional; ISO weekdays: 1=Mon ... 7=Sun)
  order_frequency        text,                   -- 'weekly' or 'delivery_days'
  delivery_days          smallint[],             -- Omar: {2,4,7}
  cutoff_time            time,                   -- Omar: 12:00 (business timezone)
  min_items              int,                    -- Sysco: 20
  due_before_weekday     smallint,               -- Sysco: 2 (before Tuesday)
  preferred_prep_weekday smallint,               -- Sysco: 5 (Friday)
  reminder_text          text,
  created_at             timestamptz not null default now()
);

-- A category belongs to one section (supplier table) of the paper list.
create table categories (
  id          uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers(id),
  name        text not null,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  unique (supplier_id, name),
  unique (id, supplier_id)                       -- lets products check consistency
);

-- One row per product PER SUPPLIER (no merging across suppliers).
--   list_supplier_id  = the section of the paper list where it appears
--   order_supplier_id = who it is ordered from (differs for Online items
--                       such as "Mocha Syrup (Restaurant Depot)")
create table products (
  id                uuid primary key default gen_random_uuid(),
  category_id       uuid,                        -- null for sections without categories (Company)
  list_supplier_id  uuid not null references suppliers(id),
  order_supplier_id uuid not null references suppliers(id),
  name              text not null,
  unit              text,                        -- empty until an admin fills it in
  source_note       text,                        -- original text, e.g. "Agave Syrup (Restaurant Depot, Costco)"
  sort_order        int  not null default 0,
  is_active         boolean not null default true,  -- deactivate, never delete
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (category_id, list_supplier_id)
    references categories (id, supplier_id),
  unique (list_supplier_id, order_supplier_id, name)
);
create index products_order_supplier_idx on products (order_supplier_id);

create table employees (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index employees_name_uidx on employees (lower(name));

-- ---------------------------------------------------------------------
-- Inventory sessions (the weekly stock record)
-- ---------------------------------------------------------------------
create type session_status as enum ('in_progress', 'completed');

create table inventory_sessions (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references employees(id),
  employee_name text not null,                   -- snapshot
  status        session_status not null default 'in_progress',
  session_date  date not null default current_date,
  started_at    timestamptz not null default now(),
  completed_at  timestamptz,
  notes         text,
  constraint completed_needs_time
    check (status <> 'completed' or completed_at is not null)
);
create index inventory_sessions_date_idx on inventory_sessions (session_date desc);
create index inventory_sessions_status_idx on inventory_sessions (status);

create table inventory_session_items (
  id                  uuid primary key default gen_random_uuid(),
  session_id          uuid not null references inventory_sessions(id),
  product_id          uuid references products(id) on delete set null,
  -- snapshot of the catalog at the moment the session started
  position            int  not null,             -- order on the paper list
  list_supplier_name  text not null,
  category_name       text,
  product_name        text not null,
  order_supplier_id   uuid references suppliers(id) on delete set null,
  order_supplier_name text not null,
  unit                text,
  -- what employees enter (null in_stock = not counted yet)
  in_stock            numeric(10,2) check (in_stock >= 0),
  order_qty           numeric(10,2) check (order_qty >= 0),
  counted_at          timestamptz,
  updated_at          timestamptz not null default now(),
  unique (session_id, product_id)
);
create index session_items_session_idx on inventory_session_items (session_id, position);
create index session_items_product_idx on inventory_session_items (product_id);

-- ---------------------------------------------------------------------
-- Supplier orders (prepared FROM a session; never sent automatically)
-- ---------------------------------------------------------------------
create type order_status as enum ('draft', 'ready');

create table supplier_orders (
  id            uuid primary key default gen_random_uuid(),
  session_id    uuid not null references inventory_sessions(id),
  supplier_id   uuid references suppliers(id) on delete set null,
  supplier_name text not null,                   -- snapshot
  delivery_day  smallint check (delivery_day between 1 and 7),  -- used for Omar
  status        order_status not null default 'draft',
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  ready_at      timestamptz
);
-- one order per supplier per delivery day within a session
create unique index supplier_orders_uidx
  on supplier_orders (session_id, supplier_id, coalesce(delivery_day, 0));

create table supplier_order_items (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references supplier_orders(id) on delete cascade,
  session_item_id uuid references inventory_session_items(id),
  category_name   text,
  product_name    text not null,
  unit            text,
  current_stock   numeric(10,2),                 -- copied from the session for display
  order_qty       numeric(10,2) not null check (order_qty >= 0),
  note            text,
  unique (order_id, session_item_id)
);
create index order_items_order_idx on supplier_order_items (order_id);

-- ---------------------------------------------------------------------
-- Login throttling for the shared and admin access codes
-- ---------------------------------------------------------------------
create table auth_attempts (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('employee', 'admin')),
  ip_hash    text not null,
  success    boolean not null,
  created_at timestamptz not null default now()
);
create index auth_attempts_lookup_idx on auth_attempts (kind, ip_hash, created_at desc);

-- ---------------------------------------------------------------------
-- Locks: history can never be rewritten
-- ---------------------------------------------------------------------
create function lock_completed_sessions() returns trigger
language plpgsql as $$
begin
  if old.status = 'completed' then
    raise exception 'Completed inventory sessions cannot be changed or deleted';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger inventory_sessions_lock
  before update or delete on inventory_sessions
  for each row execute function lock_completed_sessions();

create function lock_completed_session_items() returns trigger
language plpgsql as $$
declare s session_status;
begin
  select status into s from inventory_sessions
   where id = coalesce(new.session_id, old.session_id);
  if s = 'completed' then
    raise exception 'Items of a completed inventory session cannot be changed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger session_items_lock
  before insert or update or delete on inventory_session_items
  for each row execute function lock_completed_session_items();

create function lock_ready_orders() returns trigger
language plpgsql as $$
begin
  if old.status = 'ready' then
    raise exception 'A ready order cannot be changed or deleted';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger supplier_orders_lock
  before update or delete on supplier_orders
  for each row execute function lock_ready_orders();

create function lock_ready_order_items() returns trigger
language plpgsql as $$
declare s order_status;
begin
  select status into s from supplier_orders
   where id = coalesce(new.order_id, old.order_id);
  if s = 'ready' then
    raise exception 'Items of a ready order cannot be changed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger order_items_lock
  before insert or update or delete on supplier_order_items
  for each row execute function lock_ready_order_items();

-- ---------------------------------------------------------------------
-- Functions (atomic, called by the server only)
-- ---------------------------------------------------------------------

-- Start a session: copies every active product into the session.
create function start_inventory_session(p_employee_id uuid) returns uuid
language plpgsql as $$
declare
  v_emp     employees%rowtype;
  v_session uuid;
begin
  select * into v_emp from employees where id = p_employee_id and is_active;
  if not found then
    raise exception 'Employee not found or inactive';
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

-- Complete a session: locks it and creates one DRAFT order per supplier
-- that has at least one item with an order quantity above zero.
create function complete_inventory_session(p_session_id uuid) returns void
language plpgsql as $$
declare
  s        inventory_sessions%rowtype;
  o        record;
  v_order  uuid;
begin
  select * into s from inventory_sessions where id = p_session_id for update;
  if not found then
    raise exception 'Session not found';
  end if;
  if s.status = 'completed' then
    raise exception 'Session is already completed';
  end if;

  -- create orders first, while the session is still open for reading
  for o in
    select distinct order_supplier_id, order_supplier_name
      from inventory_session_items
     where session_id = p_session_id and coalesce(order_qty, 0) > 0
  loop
    insert into supplier_orders (session_id, supplier_id, supplier_name)
    values (p_session_id, o.order_supplier_id, o.order_supplier_name)
    returning id into v_order;

    insert into supplier_order_items
      (order_id, session_item_id, category_name, product_name, unit,
       current_stock, order_qty)
    select v_order, i.id, i.category_name, i.product_name, i.unit,
           i.in_stock, i.order_qty
      from inventory_session_items i
     where i.session_id = p_session_id
       and i.order_supplier_id is not distinct from o.order_supplier_id
       and coalesce(i.order_qty, 0) > 0;
  end loop;

  update inventory_sessions
     set status = 'completed', completed_at = now()
   where id = p_session_id;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security: deny everything to the public keys.
-- The server uses the service role key, which bypasses RLS.
-- ---------------------------------------------------------------------
alter table app_settings            enable row level security;
alter table suppliers               enable row level security;
alter table categories              enable row level security;
alter table products                enable row level security;
alter table employees               enable row level security;
alter table inventory_sessions      enable row level security;
alter table inventory_session_items enable row level security;
alter table supplier_orders         enable row level security;
alter table supplier_order_items    enable row level security;
alter table auth_attempts           enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;

-- ---------------------------------------------------------------------
-- Initial data: suppliers and their rules (from the inventory document)
-- ---------------------------------------------------------------------
insert into app_settings (key, value)
values ('business_timezone', 'America/Los_Angeles');   -- confirm

insert into suppliers
  (name, color_hex, sort_order, order_frequency, delivery_days, cutoff_time,
   min_items, due_before_weekday, preferred_prep_weekday, reminder_text)
values
  ('Omar',             '2E7D32', 1, 'delivery_days', '{2,4,7}', '12:00',
   null, null, null,
   'Deliveries on Tuesday, Thursday and Sunday. Send the order list to the Manager before 12:00 PM.'),
  ('Restaurant Depot', '1F3864', 2, 'weekly', null, null,
   null, null, null,
   'Ordered once a week.'),
  ('Sysco',            '9C2B2B', 3, 'weekly', null, null,
   20, 2, 5,
   'Minimum of 20 items. The order list must be ready before Tuesday. Best day to prepare it: Friday.'),
  ('Costco',           '5E35B1', 4, 'weekly', null, null,
   null, null, null,
   'Ordered once a week.'),
  ('Company',          'C76A00', 5, null, null, null,
   null, null, null, null),
  ('Online',           '424242', 6, null, null, null,
   null, null, null, null);

-- Products, categories and the 196 lines of the verified paper list will be
-- loaded from a generated seed.sql in the first implementation phase.
