-- M4: bookings and payments (PRD §5.3, §5.4). Payments and bills are
-- cancelled, never deleted, so the history always stays (PRD §2 "Forgiving").

alter table public.payments
  add column cancelled_at  timestamptz,
  add column cancel_reason text;

alter table public.bills
  add column cancelled_at  timestamptz,
  add column cancel_reason text;

-- Shared check for a new payment against a bill.
create or replace function public.check_payment(p_bill uuid, p_amount bigint, p_method text, p_date date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_cancelled boolean;
  v_balance bigint;
begin
  select b.cancelled, t.balance into v_cancelled, v_balance
  from public.bills b join public.bill_totals t on t.bill_id = b.id
  where b.id = p_bill;
  if not found then
    raise exception 'not_found';
  end if;
  if v_cancelled then
    raise exception 'bill_cancelled';
  end if;
  if not exists (select 1 from public.payment_methods where code = p_method and active) then
    raise exception 'bad_method';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > v_balance then
    raise exception 'bad_amount';
  end if;
  if p_date is not null and p_date > public.today_ist() then
    raise exception 'future_date';
  end if;
end;
$$;

revoke all on function public.check_payment(uuid, bigint, text, date) from public, anon;

-- Customer agreed: turn a quotation into a booking bill (same lines, events,
-- discount and total), record the advance, and lock the quotation.
-- p_advance: {amount, method, date?} or null for no advance.
create or replace function public.accept_quotation(p_id uuid, p_advance jsonb default null)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_q public.quotations%rowtype;
  v_bill public.bills%rowtype;
  v_amount bigint := coalesce((p_advance->>'amount')::bigint, 0);
  v_date date := coalesce(nullif(p_advance->>'date', '')::date, public.today_ist());
begin
  if not public.is_member() then
    raise exception 'not_allowed';
  end if;
  select * into v_q from public.quotations where id = p_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_q.status in ('accepted', 'declined') then
    raise exception 'locked';
  end if;

  insert into public.bills (number, kind, customer_id, quotation_id, discount, discount_label, language, notes)
  values (public.next_doc_number('bill'), 'booking', v_q.customer_id, v_q.id, v_q.discount, v_q.discount_label, v_q.language, v_q.notes)
  returning * into v_bill;

  insert into public.doc_lines (bill_id, item_id, package_id, description, details, qty, rate, discount, sort_order)
  select v_bill.id, item_id, package_id, description, details, qty, rate, discount, sort_order
  from public.doc_lines where quotation_id = v_q.id;

  insert into public.events (bill_id, name, date, start_time, end_time, venue, notes)
  select v_bill.id, name, date, start_time, end_time, venue, notes
  from public.events where quotation_id = v_q.id;

  update public.quotations set status = 'accepted', bill_id = v_bill.id where id = v_q.id;

  if v_amount > 0 then
    perform public.check_payment(v_bill.id, v_amount, p_advance->>'method', v_date);
    insert into public.payments (bill_id, amount, method, date, note)
    values (v_bill.id, v_amount, p_advance->>'method', v_date, nullif(trim(coalesce(p_advance->>'note', '')), ''));
  elsif v_amount < 0 then
    raise exception 'bad_amount';
  end if;

  return jsonb_build_object('id', v_bill.id, 'number', v_bill.number);
end;
$$;

revoke all on function public.accept_quotation(uuid, jsonb) from public, anon;
grant execute on function public.accept_quotation(uuid, jsonb) to authenticated;

-- Add a payment to any bill. Never more than the balance.
create or replace function public.add_payment(p_bill uuid, p_amount bigint, p_method text, p_date date default null, p_note text default null)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_member() then
    raise exception 'not_allowed';
  end if;
  -- Lock the bill so two devices cannot overpay it at the same moment.
  perform 1 from public.bills where id = p_bill for update;
  perform public.check_payment(p_bill, p_amount, p_method, p_date);
  insert into public.payments (bill_id, amount, method, date, note)
  values (p_bill, p_amount, p_method, coalesce(p_date, public.today_ist()), nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.add_payment(uuid, bigint, text, date, text) from public, anon;
grant execute on function public.add_payment(uuid, bigint, text, date, text) to authenticated;

-- Cancel a payment entered by mistake. It stays in the history, struck out.
create or replace function public.cancel_payment(p_payment uuid, p_reason text default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'not_allowed';
  end if;
  update public.payments
     set cancelled = true, cancelled_at = now(), cancel_reason = nullif(trim(coalesce(p_reason, '')), '')
   where id = p_payment and not cancelled;
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

revoke all on function public.cancel_payment(uuid, text) from public, anon;
grant execute on function public.cancel_payment(uuid, text) to authenticated;

-- Cancel a whole bill. Payments must be cancelled first, so money is never
-- silently lost. Cancelling a booking reopens its quotation (status Sent),
-- so an accidental "Customer agreed" can be undone.
create or replace function public.cancel_bill(p_bill uuid, p_reason text default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_bill public.bills%rowtype;
begin
  if not public.is_member() then
    raise exception 'not_allowed';
  end if;
  select * into v_bill from public.bills where id = p_bill for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_bill.cancelled then
    raise exception 'bill_cancelled';
  end if;
  if exists (select 1 from public.payments where bill_id = p_bill and not cancelled) then
    raise exception 'has_payments';
  end if;
  update public.bills
     set cancelled = true, cancelled_at = now(), cancel_reason = nullif(trim(coalesce(p_reason, '')), '')
   where id = p_bill;
  if v_bill.quotation_id is not null then
    update public.quotations set status = 'sent', bill_id = null where id = v_bill.quotation_id and bill_id = p_bill;
  end if;
end;
$$;

revoke all on function public.cancel_bill(uuid, text) from public, anon;
grant execute on function public.cancel_bill(uuid, text) to authenticated;
