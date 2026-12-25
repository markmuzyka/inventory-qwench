-- 006: a note on each item of a count.
--
-- The count screen reads and saves this note ("party on Friday, expecting
-- more guests"). Without the column the inventory does not open.
-- Empty (null) = no note.
-- Safe to run more than once. It only ADDS a column, and does nothing if the
-- column is already there.

alter table inventory_session_items
  add column if not exists note text;

-- Lets the app see the new column right away.
notify pgrst, 'reload schema';
