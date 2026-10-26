-- When the nightly reconcile last asked Lulu about an order.
--
-- The reconcile read the fifty oldest open orders every night, in the same
-- order, with no note of which it had already looked at. Once there were more
-- open orders than fit in one run, the newest were never reached, and the
-- same old ones were asked about every night. Ordering by this column, oldest
-- check first, walks through all of them in turn.
--
-- Optional for the code: until this is applied, the reconcile falls back to
-- the old order and logs that the migration is pending.
alter table public.orders
  add column if not exists lulu_checked_at timestamptz;

create index if not exists orders_open_reconcile_idx
  on public.orders (lulu_checked_at nulls first)
  where status in ('paid', 'submitted', 'production');
