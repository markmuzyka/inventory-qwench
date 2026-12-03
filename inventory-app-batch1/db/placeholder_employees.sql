-- Temporary employee names so the "Who is conducting inventory today?"
-- screen has something to show. Replace them later in the Admin Panel.
-- Safe to run more than once.
insert into employees (name)
select v.name
  from (values ('Employee 1'), ('Employee 2'), ('Employee 3')) as v(name)
 where not exists (select 1 from employees e where lower(e.name) = lower(v.name));
