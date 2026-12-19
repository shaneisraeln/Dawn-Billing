-- M5: Money to collect (PRD §5.5).

-- Close a gap from M2: a part payment at the counter also leaves a balance,
-- so it needs a customer name or phone, just like "Pay later".
create or replace function public.create_counter_bill(
  p_customer jsonb,
  p_lines jsonb,
  p_discount bigint default 0,
  p_discount_label text default null,
  p_language text default 'en',
  p_payment jsonb default null,
  p_notes text default null
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_name text := nullif(trim(coalesce(p_customer->>'name', '')), '');
  v_phone text := public.normalize_phone(p_customer->>'phone');
  v_customer uuid;
  v_bill public.bills%rowtype;
  v_subtotal bigint;
  v_total bigint;
  v_amount bigint;
  v_method text;
begin
  if not public.is_member() then
    raise exception 'not_allowed';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'no_lines';
  end if;
  if v_phone is not null and length(v_phone) <> 10 then
    raise exception 'bad_phone';
  end if;
  if p_payment is null and v_name is null and v_phone is null then
    raise exception 'customer_required'; -- pay later needs someone to collect from
  end if;

  -- Customer: reuse by phone, else create when a name or phone was given.
  if v_phone is not null then
    select id into v_customer from public.customers where phone = v_phone;
    if v_customer is null then
      insert into public.customers (name, phone) values (coalesce(v_name, v_phone), v_phone)
      returning id into v_customer;
    end if;
  elsif v_name is not null then
    insert into public.customers (name) values (v_name) returning id into v_customer;
  end if;

  insert into public.bills (number, kind, customer_id, discount, discount_label, language, notes)
  values (public.next_doc_number('bill'), 'counter', v_customer, greatest(coalesce(p_discount, 0), 0),
          nullif(trim(coalesce(p_discount_label, '')), ''),
          case when p_language = 'ta' then 'ta' else 'en' end, nullif(trim(coalesce(p_notes, '')), ''))
  returning * into v_bill;

  insert into public.doc_lines (bill_id, item_id, description, qty, rate, discount, sort_order)
  select v_bill.id,
         nullif(l.value->>'item_id', '')::uuid,
         trim(l.value->>'description'),
         (l.value->>'qty')::numeric,
         (l.value->>'rate')::bigint,
         coalesce((l.value->>'discount')::bigint, 0),
         (l.ordinality - 1)::integer
  from jsonb_array_elements(p_lines) with ordinality as l(value, ordinality);

  select subtotal, total into v_subtotal, v_total from public.bill_totals where bill_id = v_bill.id;
  if coalesce(p_discount, 0) > v_subtotal then
    raise exception 'discount_too_big';
  end if;

  if p_payment is not null then
    v_amount := (p_payment->>'amount')::bigint;
    v_method := p_payment->>'method';
    if not exists (select 1 from public.payment_methods where code = v_method and active) then
      raise exception 'bad_method';
    end if;
    if v_amount is null or v_amount <= 0 or v_amount > v_total then
      raise exception 'bad_amount';
    end if;
    if v_amount < v_total and v_customer is null then
      raise exception 'customer_required'; -- a balance needs someone to collect from
    end if;
    insert into public.payments (bill_id, amount, method) values (v_bill.id, v_amount, v_method);
  end if;

  return jsonb_build_object('id', v_bill.id, 'number', v_bill.number, 'share_token', v_bill.share_token);
end;
$$;

-- Every bill with money still due, with what the dues screen needs.
-- Overdue = older than 30 days, or a booking whose last event has passed.
create view public.dues_list with (security_invoker = true) as
select
  b.id, b.number, b.kind, b.date, b.language, b.share_token,
  c.name as customer_name, c.phone as customer_phone,
  t.total, t.paid, t.balance, t.age_days,
  ev.last_event_date,
  r.last_reminder_at, coalesce(r.reminder_count, 0) as reminder_count,
  (t.age_days > 30 or (ev.last_event_date is not null and ev.last_event_date < public.today_ist())) as overdue
from public.bills b
join public.bill_totals t on t.bill_id = b.id
left join public.customers c on c.id = b.customer_id
left join lateral (select max(e.date) as last_event_date from public.events e where e.bill_id = b.id) ev on true
left join lateral (
  select max(rm.sent_at) as last_reminder_at, count(*) as reminder_count
  from public.reminders rm where rm.bill_id = b.id
) r on true
where not b.cancelled and t.balance > 0;

revoke all on public.dues_list from anon;
