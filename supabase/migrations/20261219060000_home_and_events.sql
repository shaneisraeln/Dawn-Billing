-- M6: Home figures and Upcoming events (PRD S2, S8).

-- Every event the studio should know about:
--  * booked: from booking bills that are not cancelled
--  * pending: from quotations still open (draft/sent, not expired, not yet a
--    booking), shown as "not confirmed" so dates are not double-booked
create view public.event_list with (security_invoker = true) as
select
  e.id, e.name, e.date, e.start_time, e.end_time, e.venue,
  'booked'::text as source,
  b.id as doc_id, b.number as doc_number,
  c.name as customer_name, c.phone as customer_phone,
  t.balance
from public.events e
join public.bills b on b.id = e.bill_id and not b.cancelled
left join public.customers c on c.id = b.customer_id
join public.bill_totals t on t.bill_id = b.id
union all
select
  e.id, e.name, e.date, e.start_time, e.end_time, e.venue,
  'pending'::text as source,
  q.id as doc_id, q.number as doc_number,
  c.name as customer_name, c.phone as customer_phone,
  null::bigint as balance
from public.events e
join public.quotations q on q.id = e.quotation_id and q.bill_id is null
join public.quotation_totals qt on qt.quotation_id = q.id and qt.effective_status in ('draft', 'sent')
join public.customers c on c.id = q.customer_id;

revoke all on public.event_list from anon;

-- Figures for the Home screen, in one round trip. Runs as the caller (RLS).
create or replace function public.dashboard_summary()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_today date := public.today_ist();
begin
  if not public.is_member() then
    raise exception 'not_allowed';
  end if;
  return jsonb_build_object(
    'today_collection', coalesce((
      select sum(p.amount) from public.payments p join public.bills b on b.id = p.bill_id
      where not p.cancelled and not b.cancelled and p.date = v_today), 0),
    'today_payments', (
      select count(*) from public.payments p join public.bills b on b.id = p.bill_id
      where not p.cancelled and not b.cancelled and p.date = v_today),
    'month_collection', coalesce((
      select sum(p.amount) from public.payments p join public.bills b on b.id = p.bill_id
      where not p.cancelled and not b.cancelled and date_trunc('month', p.date) = date_trunc('month', v_today)), 0),
    'to_collect', coalesce((select sum(balance) from public.dues_list), 0),
    'overdue', coalesce((select sum(balance) from public.dues_list where overdue), 0),
    'dues_count', (select count(*) from public.dues_list),
    'open_quotations', (select count(*) from public.quotation_totals where effective_status in ('draft', 'sent')),
    'events_7_days', (select count(*) from public.event_list where source = 'booked' and date between v_today and v_today + 6)
  );
end;
$$;

revoke all on function public.dashboard_summary() from public, anon;
grant execute on function public.dashboard_summary() to authenticated;
