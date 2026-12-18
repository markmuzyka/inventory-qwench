-- 005: Omar gets its own count.
--
-- Omar is ordered three times a week (Tue / Thu / Sun), the other suppliers
-- once a week. So there are now two kinds of inventory:
--   weekly = every supplier EXCEPT Omar (once a week)
--   omar   = only the Omar products (before each Omar delivery)
-- One weekly and one Omar count can be open at the same time, but never two
-- of the same kind.
-- Old reports stay as they are (they keep their Omar lines) and count as weekly.
-- Safe to run more than once.

-- 1. The kind of each inventory -----------------------------------------
alter table inventory_sessions
  add column if not exists kind text not null default 'weekly';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'inventory_sessions_kind_check') then
    alter table inventory_sessions
      add constraint inventory_sessions_kind_check check (kind in ('weekly', 'omar'));
  end if;
end $$;

-- 2. One unfinished inventory PER KIND ----------------------------------
-- (the trigger that locks completed sessions does not let the kind change;
--  it is set once, when the count starts)
drop index if exists inventory_sessions_one_open_idx;
create unique index if not exists inventory_sessions_one_open_per_kind_idx
  on inventory_sessions (kind)
  where status = 'in_progress';

-- 3. Start a count of one kind ------------------------------------------
drop function if exists start_inventory_session(uuid);

create or replace function start_inventory_session(p_employee_id uuid, p_kind text default 'weekly')
returns uuid
language plpgsql as $$
declare
  v_emp     employees%rowtype;
  v_session uuid;
begin
  if p_kind is null or p_kind not in ('weekly', 'omar') then
    raise exception 'Unknown inventory kind: %', p_kind;
  end if;

  select * into v_emp from employees where id = p_employee_id and is_active;
  if not found then
    raise exception 'Employee not found or inactive';
  end if;

  if exists (select 1 from inventory_sessions where status = 'in_progress' and kind = p_kind) then
    if p_kind = 'omar' then
      raise exception 'An Omar count is already in progress. Please resume it.';
    end if;
    raise exception 'An inventory is already in progress. Please resume it.';
  end if;

  insert into inventory_sessions (employee_id, employee_name, kind)
  values (v_emp.id, v_emp.name, p_kind)
  returning id into v_session;

  -- Omar count: the Omar section of the list.
  -- Weekly: every other section.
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
   where p.is_active
     and (ls.name = 'Omar') = (p_kind = 'omar');

  return v_session;
end $$;

revoke all on function start_inventory_session(uuid, text) from public, anon, authenticated;
grant execute on function start_inventory_session(uuid, text) to service_role;
