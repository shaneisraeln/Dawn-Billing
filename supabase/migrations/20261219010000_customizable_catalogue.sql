-- M1: make the catalogue and option lists customizable (PRD §8, decision 2026-12-19).
-- Everything here is editable from Settings, so new categories, event types,
-- payment methods and discounts never need a code change.

-- ---------------------------------------------------------------------------
-- Item categories (Passport photos, Frames, Albums ...)
-- ---------------------------------------------------------------------------
create table public.item_categories (
  id          uuid primary key default gen_random_uuid(),
  name_en     text not null check (length(trim(name_en)) > 0),
  name_ta     text not null default '',
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);

alter table public.items
  add column category_id uuid references public.item_categories (id) on delete set null,
  add column unit        text not null default '',     -- e.g. "set", "pcs"; blank = none
  add column description text not null default '';
create index items_category_idx on public.items (category_id);

alter table public.packages
  add column sort_order integer not null default 0;

-- ---------------------------------------------------------------------------
-- Event types (Engagement, Wedding, Reception ...) used as quick buttons
-- ---------------------------------------------------------------------------
create table public.event_types (
  id          uuid primary key default gen_random_uuid(),
  name_en     text not null check (length(trim(name_en)) > 0),
  name_ta     text not null default '',
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);

insert into public.event_types (name_en, name_ta, sort_order) values
  ('Engagement', 'நிச்சயதார்த்தம்', 1),
  ('Wedding', 'திருமணம்', 2),
  ('Reception', 'வரவேற்பு', 3),
  ('Pre-wedding shoot', 'திருமணத்திற்கு முந்தைய படப்பிடிப்பு', 4),
  ('Baby shower', 'வளைகாப்பு', 5),
  ('Birthday', 'பிறந்தநாள்', 6);

-- ---------------------------------------------------------------------------
-- Payment methods: was a fixed check (cash/upi/bank), now a list.
-- `code` is stable and stored on payments; names can be changed freely.
-- ---------------------------------------------------------------------------
create table public.payment_methods (
  code        text primary key check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  name_en     text not null,
  name_ta     text not null default '',
  shows_upi_qr boolean not null default false,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);

insert into public.payment_methods (code, name_en, name_ta, shows_upi_qr, sort_order) values
  ('cash', 'Cash', 'பணம்', false, 1),
  ('upi', 'UPI', 'UPI', true, 2),
  ('bank', 'Bank transfer', 'வங்கி பரிமாற்றம்', false, 3);

alter table public.payments drop constraint payments_method_check;
alter table public.payments
  add constraint payments_method_fk foreign key (method) references public.payment_methods (code) on update cascade;

-- ---------------------------------------------------------------------------
-- Discount presets ("Regular customer 5%", "Festival ₹500 off" ...)
-- Picked on a bill or quotation; the resulting amount is copied onto the
-- document so later edits to a preset never change old bills.
-- ---------------------------------------------------------------------------
create table public.discount_presets (
  id          uuid primary key default gen_random_uuid(),
  name_en     text not null check (length(trim(name_en)) > 0),
  name_ta     text not null default '',
  kind        text not null check (kind in ('percent', 'amount')),
  -- percent: basis points (10% = 1000); amount: paise
  value       bigint not null check (value > 0),
  applies_to  text not null default 'any' check (applies_to in ('any', 'counter', 'wedding')),
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid(),
  constraint percent_max_100 check (kind <> 'percent' or value <= 10000)
);

-- Per-line discount (paise), alongside the document discount.
alter table public.doc_lines
  add column discount bigint not null default 0 check (discount >= 0);

-- Remember which preset (if any) produced the document discount.
alter table public.bills      add column discount_label text;
alter table public.quotations add column discount_label text;

-- ---------------------------------------------------------------------------
-- Totals views now subtract per-line discounts.
-- ---------------------------------------------------------------------------
create or replace view public.bill_totals with (security_invoker = true) as
select
  b.id as bill_id,
  coalesce(l.subtotal, 0)                                   as subtotal,
  b.discount,
  greatest(coalesce(l.subtotal, 0) - b.discount, 0)          as total,
  coalesce(p.paid, 0)                                       as paid,
  greatest(coalesce(l.subtotal, 0) - b.discount, 0) - coalesce(p.paid, 0) as balance,
  case
    when b.cancelled then 'cancelled'
    when coalesce(p.paid, 0) = 0 and greatest(coalesce(l.subtotal, 0) - b.discount, 0) > 0 then 'unpaid'
    when coalesce(p.paid, 0) < greatest(coalesce(l.subtotal, 0) - b.discount, 0) then 'part_paid'
    else 'paid'
  end as status,
  public.today_ist() - b.date as age_days
from public.bills b
left join (
  select bill_id, sum(greatest(round(qty * rate)::bigint - discount, 0))::bigint as subtotal
  from public.doc_lines where bill_id is not null group by bill_id
) l on l.bill_id = b.id
left join (
  select bill_id, sum(amount)::bigint as paid
  from public.payments where not cancelled group by bill_id
) p on p.bill_id = b.id;

create or replace view public.quotation_totals with (security_invoker = true) as
select
  q.id as quotation_id,
  coalesce(l.subtotal, 0)                          as subtotal,
  q.discount,
  greatest(coalesce(l.subtotal, 0) - q.discount, 0) as total,
  case
    when q.status in ('draft', 'sent') and q.valid_until is not null and q.valid_until < public.today_ist()
      then 'expired'
    else q.status
  end as effective_status
from public.quotations q
left join (
  select quotation_id, sum(greatest(round(qty * rate)::bigint - discount, 0))::bigint as subtotal
  from public.doc_lines where quotation_id is not null group by quotation_id
) l on l.quotation_id = q.id;

-- ---------------------------------------------------------------------------
-- Triggers and members-only security for the new tables
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['item_categories', 'event_types', 'payment_methods', 'discount_presets'] loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy "members only" on public.%I for all to authenticated using ((select public.is_member())) with check ((select public.is_member()))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Logo storage. Public read (the logo appears on customer share pages),
-- members-only write. Images only, max 2 MB.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

-- Needed for listing and for remove() (it looks the object up first).
create policy "members read branding" on storage.objects
  for select to authenticated
  using (bucket_id = 'branding' and (select public.is_member()));

create policy "members upload branding" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'branding' and (select public.is_member()));

create policy "members update branding" on storage.objects
  for update to authenticated
  using (bucket_id = 'branding' and (select public.is_member()))
  with check (bucket_id = 'branding' and (select public.is_member()));

create policy "members delete branding" on storage.objects
  for delete to authenticated
  using (bucket_id = 'branding' and (select public.is_member()));

-- ---------------------------------------------------------------------------
-- Share pages: include line discounts, discount label and payment method names.
-- ---------------------------------------------------------------------------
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
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'rate', l.rate, 'discount', l.discount) order by l.sort_order)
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
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'rate', l.rate, 'discount', l.discount) order by l.sort_order)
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


-- ---------------------------------------------------------------------------
-- Save a package and all its lines in one transaction.
-- pkg: {id?, name_en, name_ta, description_en, description_ta, price, active}
-- lines: [{description_en, description_ta, qty, rate}] in display order
-- Returns the package id. Runs as the caller, so RLS (members only) applies.
-- ---------------------------------------------------------------------------
create or replace function public.save_package(pkg jsonb, lines jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  pid uuid := nullif(pkg->>'id', '')::uuid;
begin
  if not public.is_member() then
    raise exception 'not allowed';
  end if;

  if pid is null then
    insert into public.packages (name_en, name_ta, description_en, description_ta, price, active, sort_order)
    values (pkg->>'name_en', coalesce(pkg->>'name_ta', ''), coalesce(pkg->>'description_en', ''),
            coalesce(pkg->>'description_ta', ''), (pkg->>'price')::bigint, coalesce((pkg->>'active')::boolean, true),
            coalesce((select max(sort_order) + 1 from public.packages), 0))
    returning id into pid;
  else
    update public.packages set
      name_en = pkg->>'name_en',
      name_ta = coalesce(pkg->>'name_ta', ''),
      description_en = coalesce(pkg->>'description_en', ''),
      description_ta = coalesce(pkg->>'description_ta', ''),
      price = (pkg->>'price')::bigint,
      active = coalesce((pkg->>'active')::boolean, true)
    where id = pid;
    if not found then
      raise exception 'package not found';
    end if;
    delete from public.package_lines where package_id = pid;
  end if;

  insert into public.package_lines (package_id, description_en, description_ta, qty, rate, sort_order)
  select pid, l.value->>'description_en', coalesce(l.value->>'description_ta', ''),
         (l.value->>'qty')::numeric, (l.value->>'rate')::bigint, (l.ordinality - 1)::integer
  from jsonb_array_elements(coalesce(lines, '[]'::jsonb)) with ordinality as l(value, ordinality);

  return pid;
end;
$$;

revoke all on function public.save_package(jsonb, jsonb) from public, anon;
grant execute on function public.save_package(jsonb, jsonb) to authenticated;
