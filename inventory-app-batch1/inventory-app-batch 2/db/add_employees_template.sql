-- Replace the example names with your real employees, then run this in the
-- Supabase SQL Editor. It is safe to run more than once (a name that already
-- exists is skipped).
insert into employees (name)
select v.name
  from (values
    ('Maria'),
    ('John'),
    ('Alex')
  ) as v(name)
 where not exists (select 1 from employees e where lower(e.name) = lower(v.name));

-- Hide the three temporary names from placeholder_employees.sql.
-- (They are hidden, not deleted, so old reports keep working.)
update employees
   set is_active = false
 where name in ('Employee 1', 'Employee 2', 'Employee 3');
