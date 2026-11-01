-- The PDF credit on a hardcover order.
--
-- A customer who bought the $14.99 PDF of a book and then orders the
-- hardcover of that same book within 30 days has what they paid for the PDF
-- taken off the hardcover, once. `credit_price` is that amount, in dollars,
-- set when the order is opened (src/lib/order/pdf-credit.ts) and subtracted
-- by `expectedOrderAmount` in src/lib/order/amount.ts. Null means no credit,
-- which is every order placed before this.
--
-- APPLY BEFORE DEPLOYING the code that ships with it: opening an order,
-- checkout, the order page and the payment webhook select this column by name.
alter table public.orders
  add column if not exists credit_price numeric(10, 2) check (credit_price is null or credit_price >= 0);

comment on column public.orders.credit_price is
  'What a PDF bought earlier for the same book takes off this hardcover, once, in dollars. Null for none.';
