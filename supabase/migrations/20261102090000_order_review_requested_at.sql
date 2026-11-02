-- When we asked the customer for a review of this order's book.
--
-- The daily cron (src/lib/cron/review-requests.ts) emails one review ask
-- about five days after a hardcover should have arrived, and sets this so no
-- order is ever asked twice. Null means not asked yet, which is every order
-- placed before this.
--
-- Safe in either order: the cron checks for this column and skips the review
-- step, with a log line, until it exists. Nothing else reads or writes it.
alter table public.orders
  add column if not exists review_requested_at timestamptz;

comment on column public.orders.review_requested_at is
  'When the one review request email for this order was sent. Null for not yet.';
