-- v2.0 scope change (PRD §4, 2026-12-20): bills only.
-- Discounts and payments are no longer used by the app; their tables and
-- functions stay so nothing is lost. New: bill description, customer email,
-- and create_bill() without any payment step.

alter table public.bills add column description text;

alter table public.customers add column email text
  check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
create index customers_email_idx on public.customers (lower(email));

-- Save a bill (counter or custom) in one step. Customer is optional.
-- p_customer: {name?, phone?, email?}
-- p_lines:    [{item_id?, description, qty, rate}]
-- Returns {id, number, share_token}.
create or replace function public.create_bill(
  p_customer jsonb,
  p_lines jsonb,
  p_language text default 'en',
  p_description text default null
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_name text := nullif(trim(coalesce(p_customer->>'name', '')), '');
  v_phone text := public.normalize_phone(p_customer->>'phone');
  v_email text := nullif(lower(trim(coalesce(p_customer->>'email', ''))), '');
  v_customer uuid;
  v_bill public.bills%rowtype;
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
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'bad_email';
  end if;

  -- Reuse a customer by phone (filling in a missing email), else create one
  -- when a name, phone or email was given. No details = walk-in.
  if v_phone is not null then
    select id into v_customer from public.customers where phone = v_phone;
    if v_customer is null then
      insert into public.customers (name, phone, email) values (coalesce(v_name, v_phone), v_phone, v_email)
      returning id into v_customer;
    elsif v_email is not null then
      update public.customers set email = v_email where id = v_customer and email is null;
    end if;
  elsif v_name is not null or v_email is not null then
    insert into public.customers (name, email) values (coalesce(v_name, v_email), v_email) returning id into v_customer;
  end if;

  insert into public.bills (number, kind, customer_id, language, description)
  values (public.next_doc_number('bill'), 'counter', v_customer,
          case when p_language = 'ta' then 'ta' else 'en' end,
          nullif(trim(coalesce(p_description, '')), ''))
  returning * into v_bill;

  insert into public.doc_lines (bill_id, item_id, description, qty, rate, discount, sort_order)
  select v_bill.id,
         nullif(l.value->>'item_id', '')::uuid,
         trim(l.value->>'description'),
         (l.value->>'qty')::numeric,
         (l.value->>'rate')::bigint,
         0,
         (l.ordinality - 1)::integer
  from jsonb_array_elements(p_lines) with ordinality as l(value, ordinality);

  return jsonb_build_object('id', v_bill.id, 'number', v_bill.number, 'share_token', v_bill.share_token);
end;
$$;

revoke all on function public.create_bill(jsonb, jsonb, text, text) from public, anon;
grant execute on function public.create_bill(jsonb, jsonb, text, text) to authenticated;

-- Home figures without payments: how much was billed today / this month.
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
    'today_billed', coalesce((select sum(t.total) from public.bills b join public.bill_totals t on t.bill_id = b.id
                              where not b.cancelled and b.date = v_today), 0),
    'today_bills', (select count(*) from public.bills b where not b.cancelled and b.date = v_today),
    'month_billed', coalesce((select sum(t.total) from public.bills b join public.bill_totals t on t.bill_id = b.id
                              where not b.cancelled and date_trunc('month', b.date) = date_trunc('month', v_today)), 0),
    'month_bills', (select count(*) from public.bills b where not b.cancelled and date_trunc('month', b.date) = date_trunc('month', v_today)),
    'open_quotations', (select count(*) from public.quotation_totals where effective_status in ('draft', 'sent')),
    'events_7_days', (select count(*) from public.event_list where source = 'booked' and date between v_today and v_today + 6)
  );
end;
$$;

-- Customers list: show email too (added at the end).
create or replace view public.customer_list with (security_invoker = true) as
select
  c.id, c.name, c.phone, c.address, c.notes, c.created_at,
  coalesce(b.bill_count, 0) as bill_count,
  coalesce(q.quotation_count, 0) as quotation_count,
  coalesce(b.total_billed, 0) as total_billed,
  coalesce(b.total_paid, 0) as total_paid,
  coalesce(b.balance, 0) as balance,
  greatest(c.created_at, b.last_bill_at, q.last_quotation_at) as last_activity,
  c.email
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

-- Bills list: show description and email too (added at the end).
create or replace view public.bill_list with (security_invoker = true) as
select
  b.id, b.number, b.kind, b.date, b.cancelled, b.created_at,
  c.name as customer_name, c.phone as customer_phone,
  t.total, t.paid, t.balance, t.status,
  b.customer_id,
  b.description, c.email as customer_email
from public.bills b
left join public.customers c on c.id = b.customer_id
join public.bill_totals t on t.bill_id = b.id;

-- Share pages: bill description and customer email.
create or replace function public.get_shared_document(token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q public.quotations%rowtype;
  b public.bills%rowtype;
  studio jsonb;
begin
  if token is null or length(token) < 22 then
    return null;
  end if;

  select jsonb_build_object(
           'name', s.name, 'address', s.address, 'phone', s.phone, 'logo_url', s.logo_url,
           'upi_id', s.upi_id, 'footer_note_en', s.footer_note_en, 'footer_note_ta', s.footer_note_ta)
    into studio
    from public.studio_settings s;

  select * into q from public.quotations where share_token = token;
  if found then
    return jsonb_build_object(
      'type', 'quotation',
      'studio', studio,
      'number', q.number, 'date', q.date, 'valid_until', q.valid_until,
      'status', (select effective_status from public.quotation_totals where quotation_id = q.id),
      'language', q.language, 'terms', q.terms, 'discount', q.discount, 'discount_label', q.discount_label,
      'customer', (select jsonb_build_object('name', c.name, 'phone', c.phone, 'email', c.email) from public.customers c where c.id = q.customer_id),
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'rate', l.rate, 'discount', l.discount, 'details', l.details) order by l.sort_order)
                         from public.doc_lines l where l.quotation_id = q.id), '[]'::jsonb),
      'events', coalesce((select jsonb_agg(jsonb_build_object('name', e.name, 'date', e.date, 'start_time', e.start_time, 'end_time', e.end_time, 'venue', e.venue) order by e.date, e.start_time)
                          from public.events e where e.quotation_id = q.id), '[]'::jsonb),
      'totals', (select jsonb_build_object('subtotal', t.subtotal, 'total', t.total) from public.quotation_totals t where t.quotation_id = q.id)
    );
  end if;

  select * into b from public.bills where share_token = token;
  if found then
    return jsonb_build_object(
      'type', 'bill',
      'studio', studio,
      'number', b.number, 'date', b.date, 'kind', b.kind, 'cancelled', b.cancelled, 'description', b.description,
      'language', b.language, 'discount', b.discount, 'discount_label', b.discount_label,
      'customer', (select jsonb_build_object('name', c.name, 'phone', c.phone, 'email', c.email) from public.customers c where c.id = b.customer_id),
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'rate', l.rate, 'discount', l.discount, 'details', l.details) order by l.sort_order)
                         from public.doc_lines l where l.bill_id = b.id), '[]'::jsonb),
      'events', coalesce((select jsonb_agg(jsonb_build_object('name', e.name, 'date', e.date, 'start_time', e.start_time, 'end_time', e.end_time, 'venue', e.venue) order by e.date, e.start_time)
                          from public.events e where e.bill_id = b.id), '[]'::jsonb),
      'payments', coalesce((select jsonb_agg(jsonb_build_object('date', p.date, 'amount', p.amount, 'method', p.method, 'method_en', m.name_en, 'method_ta', m.name_ta) order by p.date)
                            from public.payments p join public.payment_methods m on m.code = p.method where p.bill_id = b.id and not p.cancelled), '[]'::jsonb),
      'totals', (select jsonb_build_object('subtotal', t.subtotal, 'total', t.total, 'paid', t.paid, 'balance', t.balance, 'status', t.status)
                 from public.bill_totals t where t.bill_id = b.id)
    );
  end if;

  return null;
end;
$$;
