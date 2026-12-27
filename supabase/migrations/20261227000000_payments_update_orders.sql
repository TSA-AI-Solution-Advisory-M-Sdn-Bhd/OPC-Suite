-- Payments and the orders they belong to.
--
-- 1. sales_orders.amount_paid and purchase_orders.amount_paid were shown on
--    every order but nothing ever wrote them, so a paid order still showed its
--    full balance. A trigger now keeps them equal to the linked payments.
-- 2. payment_records refused two kinds of payment the app creates (recurring
--    expenses, and claims paid by e-wallet), so those payments were lost.
-- 3. Claim payments were stored as 'manual', so the profit and loss statement
--    counted them twice: once as a claim, once as another expense.

-- ─── allowed values ──────────────────────────────────────────────────────
do $$
declare
  r record;
begin
  for r in
    select distinct c.conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.payment_records'::regclass
      and c.contype = 'c'
      and a.attname in ('source_type', 'method')
  loop
    execute format('alter table public.payment_records drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.payment_records
  add constraint payment_records_source_type_check
    check (source_type in ('sales_order', 'purchase_order', 'claim', 'recurring_expense', 'manual')),
  add constraint payment_records_method_check
    check (method in ('cash', 'bank_transfer', 'card', 'cheque', 'ewallet', 'other'));

-- ─── existing claim payments ─────────────────────────────────────────────
update public.payment_records p
set source_type = 'claim'
from public.claims c
where p.source_type = 'manual'
  and p.source_id = c.id
  and p.user_id = c.user_id;

-- ─── amount_paid follows the linked payments ─────────────────────────────
-- Money received minus money returned for a sales order, and the reverse for a
-- purchase order. Payments in another currency are left out: adding them would
-- give a wrong balance. Runs with the caller's rights, so row level security
-- still decides which orders can be touched.
create or replace function public.sync_order_amount_paid()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select new.source_type as source_type, new.source_id as source_id, new.user_id as user_id
    where tg_op <> 'DELETE'
    union
    select old.source_type, old.source_id, old.user_id
    where tg_op <> 'INSERT'
    order by source_id
  loop
    -- Lock first, then add up in a second statement, so two payments saved at
    -- the same moment both end up in the sum.
    if r.source_type = 'sales_order' then
      perform 1 from public.sales_orders where id = r.source_id and user_id = r.user_id for update;
      update public.sales_orders o
      set amount_paid = coalesce((
        select sum(case when p.direction = 'inbound' then p.amount else -p.amount end)
        from public.payment_records p
        where p.source_type = 'sales_order' and p.source_id = o.id and p.user_id = o.user_id
          and coalesce(p.currency, o.currency) is not distinct from coalesce(o.currency, p.currency)
      ), 0)
      where o.id = r.source_id and o.user_id = r.user_id;
    elsif r.source_type = 'purchase_order' then
      perform 1 from public.purchase_orders where id = r.source_id and user_id = r.user_id for update;
      update public.purchase_orders o
      set amount_paid = coalesce((
        select sum(case when p.direction = 'outbound' then p.amount else -p.amount end)
        from public.payment_records p
        where p.source_type = 'purchase_order' and p.source_id = o.id and p.user_id = o.user_id
          and coalesce(p.currency, o.currency) is not distinct from coalesce(o.currency, p.currency)
      ), 0)
      where o.id = r.source_id and o.user_id = r.user_id;
    end if;
  end loop;
  return null;
end $$;

drop trigger if exists trg_payment_records_sync_orders on public.payment_records;
create trigger trg_payment_records_sync_orders
  after insert or delete or update of source_type, source_id, user_id, direction, amount, currency
  on public.payment_records
  for each row execute function public.sync_order_amount_paid();

-- ─── existing orders ─────────────────────────────────────────────────────
-- Only orders that have a linked payment are touched.
update public.sales_orders o
set amount_paid = s.paid
from (
  select p.source_id, p.user_id, coalesce(p.currency, so.currency) as currency,
         sum(case when p.direction = 'inbound' then p.amount else -p.amount end) as paid
  from public.payment_records p
  join public.sales_orders so on so.id = p.source_id and so.user_id = p.user_id
  where p.source_type = 'sales_order'
    and coalesce(p.currency, so.currency) is not distinct from coalesce(so.currency, p.currency)
  group by 1, 2, 3
) s
where o.id = s.source_id and o.user_id = s.user_id and o.amount_paid is distinct from s.paid;

update public.purchase_orders o
set amount_paid = s.paid
from (
  select p.source_id, p.user_id, coalesce(p.currency, po.currency) as currency,
         sum(case when p.direction = 'outbound' then p.amount else -p.amount end) as paid
  from public.payment_records p
  join public.purchase_orders po on po.id = p.source_id and po.user_id = p.user_id
  where p.source_type = 'purchase_order'
    and coalesce(p.currency, po.currency) is not distinct from coalesce(po.currency, p.currency)
  group by 1, 2, 3
) s
where o.id = s.source_id and o.user_id = s.user_id and o.amount_paid is distinct from s.paid;
