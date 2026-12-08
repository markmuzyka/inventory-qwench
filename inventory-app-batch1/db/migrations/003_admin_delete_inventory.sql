-- 003: lets the ADMINISTRATOR delete a whole inventory (report) from the app.
--
-- Finished inventories and ready orders are normally locked by the database.
-- This file adds ONE controlled way around the lock:
--   * only the function admin_delete_inventory_session() can use it,
--   * a reason is required,
--   * a line is written to the permanent history (audit_log) that keeps the
--     date, the employee, the number of items and the orders that were deleted.
--
-- It deletes: the inventory, all its items, all its orders and order items.
-- It does NOT touch products, categories, suppliers or employees.
-- Safe to run more than once.

-- 1. The four lock functions: same rules as before, except that DELETE is
--    allowed while the special switch 'app.admin_delete' is on (the switch
--    is turned on only inside admin_delete_inventory_session, for one
--    transaction).

create or replace function lock_completed_sessions() returns trigger
language plpgsql as $$
begin
  if old.status = 'completed' then
    if tg_op = 'DELETE' and current_setting('app.admin_delete', true) = 'on' then
      return old;
    end if;
    raise exception 'Completed inventory sessions cannot be changed or deleted';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create or replace function lock_completed_session_items() returns trigger
language plpgsql as $$
declare s session_status;
begin
  if tg_op = 'DELETE' and current_setting('app.admin_delete', true) = 'on' then
    return old;
  end if;
  select status into s from inventory_sessions
   where id = coalesce(new.session_id, old.session_id);
  if s = 'completed' then
    raise exception 'Items of a completed inventory session cannot be changed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create or replace function lock_ready_orders() returns trigger
language plpgsql as $$
begin
  if old.status = 'ready' then
    if tg_op = 'DELETE' and current_setting('app.admin_delete', true) = 'on' then
      return old;
    end if;
    raise exception 'A ready order cannot be changed or deleted';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create or replace function lock_ready_order_items() returns trigger
language plpgsql as $$
declare s order_status;
begin
  if tg_op = 'DELETE' and current_setting('app.admin_delete', true) = 'on' then
    return old;
  end if;
  select status into s from supplier_orders
   where id = coalesce(new.order_id, old.order_id);
  if s = 'ready' then
    raise exception 'Items of a ready order cannot be changed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- 2. The delete function (called by the app's server only).

create or replace function admin_delete_inventory_session(p_session_id uuid, p_reason text)
returns void
language plpgsql as $$
declare
  v_sess   inventory_sessions%rowtype;
  v_items  integer;
  v_orders jsonb;
begin
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'A reason is required';
  end if;

  select * into v_sess from inventory_sessions where id = p_session_id for update;
  if not found then
    raise exception 'Inventory not found';
  end if;

  select count(*) into v_items from inventory_session_items where session_id = p_session_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'supplier', o.supplier_name,
           'delivery_day', o.delivery_day,
           'status', o.status,
           'lines', (select count(*) from supplier_order_items i where i.order_id = o.id)
         )), '[]'::jsonb)
    into v_orders
    from supplier_orders o
   where o.session_id = p_session_id;

  -- turn the switch on for this transaction only
  perform set_config('app.admin_delete', 'on', true);

  delete from supplier_order_items
   where order_id in (select id from supplier_orders where session_id = p_session_id);
  delete from supplier_orders where session_id = p_session_id;
  delete from inventory_session_items where session_id = p_session_id;
  delete from inventory_sessions where id = p_session_id;

  perform set_config('app.admin_delete', 'off', true);

  insert into audit_log (actor, actor_role, action, entity, entity_id, details, reason)
  values (
    'admin', 'admin', 'inventory.delete', 'inventory_sessions', p_session_id::text,
    jsonb_build_object(
      'session_date', v_sess.session_date,
      'employee', v_sess.employee_name,
      'status', v_sess.status,
      'completed_at', v_sess.completed_at,
      'items', v_items,
      'orders', v_orders
    ),
    trim(p_reason)
  );
end $$;

-- 3. Only the server may call it.
revoke all on function admin_delete_inventory_session(uuid, text) from public, anon, authenticated;
grant execute on function admin_delete_inventory_session(uuid, text) to service_role;
