-- 004: par level per product.
--
-- The par level is the stock level at which this product is usually
-- re-ordered. When the count is at or below it and the product is not in
-- the order, the Order Summary shows a small "worth a check" hint.
-- Empty (null) = no par level, no hint.
-- Safe to run more than once. It only ADDS a column.

alter table products
  add column if not exists par_level numeric(10,2) check (par_level >= 0);
