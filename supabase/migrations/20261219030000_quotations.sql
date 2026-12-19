-- M3: wedding quotations (PRD §5.2).

-- A package goes onto a quotation as ONE line (package name, package price)
-- with its inclusions listed in `details`, the way studios usually quote.
alter table public.doc_lines
  add column details    text,
  add column package_id uuid references public.packages (id) on delete set null;

-- Save (create or update) a quotation with its customer, events and lines in
-- one transaction. Accepted or declined quotations are locked.
-- p_customer: {name, phone}  (both required: quotations go out on WhatsApp)
-- p_events:   [{name, date, start_time?, end_time?, venue?}]
-- p_lines:    [{item_id?, package_id?, description, details?, qty, rate, discount?}]
create or replace function public.save_quotation(
  p_id uuid,
  p_customer jsonb,
  p_events jsonb,
  p_lines jsonb,
  p_discount bigint default 0,
  p_discount_label text default null,
  p_language text default 'en',
  p_valid_until date default null,
  p_terms text default null,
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
  v_q public.quotations%rowtype;
  v_subtotal bigint;
begin
  if not public.is_member() then
    raise exception 'not_allowed';
  end if;
  if v_name is null then
    raise exception 'name_required';
  end if;
  if v_phone is null or length(v_phone) <> 10 then
    raise exception 'bad_phone';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'no_lines';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) e
    where nullif(trim(coalesce(e->>'name', '')), '') is null or nullif(e->>'date', '') is null
  ) then
    raise exception 'bad_event';
  end if;

  select id into v_customer from public.customers where phone = v_phone;
  if v_customer is null then
    insert into public.customers (name, phone) values (v_name, v_phone) returning id into v_customer;
  end if;

  if p_id is null then
    insert into public.quotations (number, customer_id, discount, discount_label, language, valid_until, terms, notes)
    values (public.next_doc_number('quotation'), v_customer, greatest(coalesce(p_discount, 0), 0),
            nullif(trim(coalesce(p_discount_label, '')), ''), case when p_language = 'ta' then 'ta' else 'en' end,
            p_valid_until, nullif(trim(coalesce(p_terms, '')), ''), nullif(trim(coalesce(p_notes, '')), ''))
    returning * into v_q;
  else
    select * into v_q from public.quotations where id = p_id for update;
    if not found then
      raise exception 'not_found';
    end if;
    if v_q.status in ('accepted', 'declined') then
      raise exception 'locked';
    end if;
    update public.quotations set
      customer_id = v_customer,
      discount = greatest(coalesce(p_discount, 0), 0),
      discount_label = nullif(trim(coalesce(p_discount_label, '')), ''),
      language = case when p_language = 'ta' then 'ta' else 'en' end,
      valid_until = p_valid_until,
      terms = nullif(trim(coalesce(p_terms, '')), ''),
      notes = nullif(trim(coalesce(p_notes, '')), ''),
      -- an expired quotation that is edited and re-dated becomes a draft again
      status = case when status = 'expired' then 'draft' else status end
    where id = p_id
    returning * into v_q;
    delete from public.doc_lines where quotation_id = p_id;
    delete from public.events where quotation_id = p_id;
  end if;

  insert into public.doc_lines (quotation_id, item_id, package_id, description, details, qty, rate, discount, sort_order)
  select v_q.id,
         nullif(l.value->>'item_id', '')::uuid,
         nullif(l.value->>'package_id', '')::uuid,
         trim(l.value->>'description'),
         nullif(trim(coalesce(l.value->>'details', '')), ''),
         (l.value->>'qty')::numeric,
         (l.value->>'rate')::bigint,
         coalesce((l.value->>'discount')::bigint, 0),
         (l.ordinality - 1)::integer
  from jsonb_array_elements(p_lines) with ordinality as l(value, ordinality);

  insert into public.events (quotation_id, name, date, start_time, end_time, venue)
  select v_q.id, trim(e->>'name'), (e->>'date')::date,
         nullif(e->>'start_time', '')::time, nullif(e->>'end_time', '')::time,
         nullif(trim(coalesce(e->>'venue', '')), '')
  from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) e;

  select subtotal into v_subtotal from public.quotation_totals where quotation_id = v_q.id;
  if coalesce(p_discount, 0) > v_subtotal then
    raise exception 'discount_too_big';
  end if;

  return jsonb_build_object('id', v_q.id, 'number', v_q.number, 'share_token', v_q.share_token);
end;
$$;

revoke all on function public.save_quotation(uuid, jsonb, jsonb, jsonb, bigint, text, text, date, text, text) from public, anon;
grant execute on function public.save_quotation(uuid, jsonb, jsonb, jsonb, bigint, text, text, date, text, text) to authenticated;

-- Status changes the app may make directly (accepting is M4's job).
create or replace function public.set_quotation_status(p_id uuid, p_status text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  if not public.is_member() then
    raise exception 'not_allowed';
  end if;
  if p_status not in ('draft', 'sent', 'declined') then
    raise exception 'bad_status';
  end if;
  select status into v_status from public.quotations where id = p_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_status = 'accepted' then
    raise exception 'locked';
  end if;
  update public.quotations set status = p_status where id = p_id;
end;
$$;

revoke all on function public.set_quotation_status(uuid, text) from public, anon;
grant execute on function public.set_quotation_status(uuid, text) to authenticated;

-- Quotations list: customer, total, effective status, first event date.
create view public.quotation_list with (security_invoker = true) as
select
  q.id, q.number, q.date, q.valid_until, q.created_at, q.bill_id,
  c.name as customer_name, c.phone as customer_phone,
  t.total, t.effective_status as status,
  (select min(e.date) from public.events e where e.quotation_id = q.id) as first_event_date,
  (select count(*) from public.events e where e.quotation_id = q.id) as event_count
from public.quotations q
join public.customers c on c.id = q.customer_id
join public.quotation_totals t on t.quotation_id = q.id;

revoke all on public.quotation_list from anon;

-- Share pages: include line details.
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
      'customer', (select jsonb_build_object('name', c.name, 'phone', c.phone) from public.customers c where c.id = q.customer_id),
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
      'number', b.number, 'date', b.date, 'kind', b.kind, 'cancelled', b.cancelled,
      'language', b.language, 'discount', b.discount, 'discount_label', b.discount_label,
      'customer', (select jsonb_build_object('name', c.name, 'phone', c.phone) from public.customers c where c.id = b.customer_id),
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
