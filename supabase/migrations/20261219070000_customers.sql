-- Customers page (PRD S9): one row per customer with their totals.
create view public.customer_list with (security_invoker = true) as
select
  c.id, c.name, c.phone, c.address, c.notes, c.created_at,
  coalesce(b.bill_count, 0) as bill_count,
  coalesce(q.quotation_count, 0) as quotation_count,
  coalesce(b.total_billed, 0) as total_billed,
  coalesce(b.total_paid, 0) as total_paid,
  coalesce(b.balance, 0) as balance,
  greatest(c.created_at, b.last_bill_at, q.last_quotation_at) as last_activity
from public.customers c
left join lateral (
  select count(*) as bill_count,
         sum(t.total) as total_billed,
         sum(t.paid) as total_paid,
         sum(t.balance) as balance,
         max(bl.created_at) as last_bill_at
  from public.bills bl
  join public.bill_totals t on t.bill_id = bl.id
  where bl.customer_id = c.id and not bl.cancelled
) b on true
left join lateral (
  select count(*) as quotation_count, max(qq.created_at) as last_quotation_at
  from public.quotations qq where qq.customer_id = c.id
) q on true;

revoke all on public.customer_list from anon;

-- Customer page lists their bills and quotations: expose customer_id
-- (added at the end so existing columns keep their order).
create or replace view public.bill_list with (security_invoker = true) as
select
  b.id, b.number, b.kind, b.date, b.cancelled, b.created_at,
  c.name as customer_name, c.phone as customer_phone,
  t.total, t.paid, t.balance, t.status,
  b.customer_id
from public.bills b
left join public.customers c on c.id = b.customer_id
join public.bill_totals t on t.bill_id = b.id;

create or replace view public.quotation_list with (security_invoker = true) as
select
  q.id, q.number, q.date, q.valid_until, q.created_at, q.bill_id,
  c.name as customer_name, c.phone as customer_phone,
  t.total, t.effective_status as status,
  (select min(e.date) from public.events e where e.quotation_id = q.id) as first_event_date,
  (select count(*) from public.events e where e.quotation_id = q.id) as event_count,
  q.customer_id
from public.quotations q
join public.customers c on c.id = q.customer_id
join public.quotation_totals t on t.quotation_id = q.id;
