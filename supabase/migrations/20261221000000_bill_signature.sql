-- Bill footer (2026-12-21): owner's signature image, and the legal lines
-- "E&OE" and "Subject to <city> Jurisdiction" at the end of every bill.
-- The signature is uploaded in Settings (Storage bucket `branding`), never
-- committed to Git.

alter table public.studio_settings
  add column signature_url text,
  add column jurisdiction text not null default 'Coimbatore';

-- Share pages: include the signature and jurisdiction city.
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
           'upi_id', s.upi_id, 'footer_note_en', s.footer_note_en, 'footer_note_ta', s.footer_note_ta,
           'signature_url', s.signature_url, 'jurisdiction', s.jurisdiction)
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
