-- Dawn Billing: initial schema (PRD §8, §9)
-- Money is integer paise. Dates are Asia/Kolkata calendar dates.
-- Every table is readable/writable ONLY by users listed in studio_members.

set check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.new_share_token()
returns text
language sql
volatile
set search_path = ''
as $$
  -- 24 random bytes -> 32 url-safe characters
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
$$;

create or replace function public.today_ist()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Kolkata')::date;
$$;

-- ---------------------------------------------------------------------------
-- Access control: the allowlist
-- ---------------------------------------------------------------------------

create table public.studio_members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  name       text not null,
  role       text not null default 'owner' check (role in ('owner')),
  created_at timestamptz not null default now()
);

-- Security definer so policies can call it without recursing into RLS.
create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.studio_members m where m.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

alter table public.studio_members enable row level security;

-- Members can see who the members are. Nobody can add/change members through
-- the API: that is done only with the service-role script or SQL editor.
create policy "members read members" on public.studio_members
  for select to authenticated using ((select public.is_member()));

-- ---------------------------------------------------------------------------
-- Settings (single row)
-- ---------------------------------------------------------------------------

create table public.studio_settings (
  id                       boolean primary key default true check (id), -- only one row
  name                     text not null default '',
  address                  text not null default '',
  phone                    text not null default '',
  logo_url                 text,
  upi_id                   text not null default '',
  default_language         text not null default 'en' check (default_language in ('en', 'ta')),
  quotation_terms_en       text not null default '',
  quotation_terms_ta       text not null default '',
  footer_note_en           text not null default '',
  footer_note_ta           text not null default '',
  whatsapp_templates       jsonb not null default '{}'::jsonb,
  quotation_valid_days     integer not null default 15 check (quotation_valid_days between 1 and 365),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  updated_by               uuid references auth.users (id) default auth.uid()
);

insert into public.studio_settings (id) values (true);

-- ---------------------------------------------------------------------------
-- Customers, catalogue
-- ---------------------------------------------------------------------------

create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  phone       text,
  address     text,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);
create unique index customers_phone_key on public.customers (phone) where phone is not null and phone <> '';
create index customers_name_idx on public.customers (lower(name));

create table public.items (
  id          uuid primary key default gen_random_uuid(),
  name_en     text not null,
  name_ta     text not null default '',
  price       bigint not null default 0 check (price >= 0),
  kind        text not null default 'counter' check (kind in ('counter', 'wedding')),
  quick_tap   boolean not null default false,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);

create table public.packages (
  id              uuid primary key default gen_random_uuid(),
  name_en         text not null,
  name_ta         text not null default '',
  description_en  text not null default '',
  description_ta  text not null default '',
  price           bigint not null default 0 check (price >= 0),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references auth.users (id) default auth.uid()
);

create table public.package_lines (
  id              uuid primary key default gen_random_uuid(),
  package_id      uuid not null references public.packages (id) on delete cascade,
  description_en  text not null,
  description_ta  text not null default '',
  qty             numeric(10, 2) not null default 1 check (qty > 0),
  rate            bigint not null default 0 check (rate >= 0),
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references auth.users (id) default auth.uid()
);
create index package_lines_package_idx on public.package_lines (package_id);

-- ---------------------------------------------------------------------------
-- Document numbers (Q-0001, B-0001), handed out atomically, never reused
-- ---------------------------------------------------------------------------

create table public.counters (
  name        text primary key check (name in ('quotation', 'bill')),
  next_value  integer not null default 1 check (next_value > 0)
);
insert into public.counters (name) values ('quotation'), ('bill');

create or replace function public.next_doc_number(counter_name text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v integer;
begin
  if not public.is_member() then
    raise exception 'not allowed';
  end if;
  update public.counters
     set next_value = next_value + 1
   where name = counter_name
  returning next_value - 1 into v;
  if v is null then
    raise exception 'unknown counter %', counter_name;
  end if;
  return case counter_name when 'quotation' then 'Q-' else 'B-' end || lpad(v::text, 4, '0');
end;
$$;

revoke all on function public.next_doc_number(text) from public, anon;
grant execute on function public.next_doc_number(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Quotations and bills
-- ---------------------------------------------------------------------------

create table public.bills (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  kind          text not null check (kind in ('counter', 'booking')),
  customer_id   uuid references public.customers (id) on delete restrict,
  quotation_id  uuid, -- FK added below
  date          date not null default public.today_ist(),
  discount      bigint not null default 0 check (discount >= 0),
  language      text not null default 'en' check (language in ('en', 'ta')),
  notes         text,
  share_token   text not null unique default public.new_share_token(),
  cancelled     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id) default auth.uid(),
  constraint booking_needs_customer check (kind = 'counter' or customer_id is not null)
);
create index bills_customer_idx on public.bills (customer_id);
create index bills_date_idx on public.bills (date desc);

create table public.quotations (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  customer_id   uuid not null references public.customers (id) on delete restrict,
  date          date not null default public.today_ist(),
  valid_until   date,
  status        text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'declined', 'expired')),
  discount      bigint not null default 0 check (discount >= 0),
  language      text not null default 'en' check (language in ('en', 'ta')),
  terms         text,
  notes         text,
  share_token   text not null unique default public.new_share_token(),
  bill_id       uuid references public.bills (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id) default auth.uid()
);
create index quotations_customer_idx on public.quotations (customer_id);
create index quotations_date_idx on public.quotations (date desc);

alter table public.bills
  add constraint bills_quotation_fk foreign key (quotation_id) references public.quotations (id) on delete set null;

-- Lines belong to exactly one quotation or one bill. Amount = qty * rate (computed).
create table public.doc_lines (
  id            uuid primary key default gen_random_uuid(),
  quotation_id  uuid references public.quotations (id) on delete cascade,
  bill_id       uuid references public.bills (id) on delete cascade,
  item_id       uuid references public.items (id) on delete set null,
  description   text not null,
  qty           numeric(10, 2) not null default 1 check (qty > 0),
  rate          bigint not null default 0 check (rate >= 0),
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id) default auth.uid(),
  constraint doc_lines_one_parent check (num_nonnulls(quotation_id, bill_id) = 1)
);
create index doc_lines_quotation_idx on public.doc_lines (quotation_id);
create index doc_lines_bill_idx on public.doc_lines (bill_id);

create table public.events (
  id            uuid primary key default gen_random_uuid(),
  quotation_id  uuid references public.quotations (id) on delete cascade,
  bill_id       uuid references public.bills (id) on delete cascade,
  name          text not null,
  date          date not null,
  start_time    time,
  end_time      time,
  venue         text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id) default auth.uid(),
  constraint events_one_parent check (num_nonnulls(quotation_id, bill_id) = 1)
);
create index events_date_idx on public.events (date);
create index events_bill_idx on public.events (bill_id);
create index events_quotation_idx on public.events (quotation_id);

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  bill_id     uuid not null references public.bills (id) on delete restrict,
  date        date not null default public.today_ist(),
  amount      bigint not null check (amount > 0),
  method      text not null check (method in ('cash', 'upi', 'bank')),
  note        text,
  cancelled   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);
create index payments_bill_idx on public.payments (bill_id);
create index payments_date_idx on public.payments (date desc);

create table public.reminders (
  id          uuid primary key default gen_random_uuid(),
  bill_id     uuid not null references public.bills (id) on delete cascade,
  sent_at     timestamptz not null default now(),
  language    text not null default 'en' check (language in ('en', 'ta')),
  created_by  uuid references auth.users (id) default auth.uid()
);
create index reminders_bill_idx on public.reminders (bill_id);

-- ---------------------------------------------------------------------------
-- Derived totals (never stored by hand). security_invoker => RLS applies.
-- ---------------------------------------------------------------------------

create view public.bill_totals with (security_invoker = true) as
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
  select bill_id, round(sum(qty * rate))::bigint as subtotal
  from public.doc_lines where bill_id is not null group by bill_id
) l on l.bill_id = b.id
left join (
  select bill_id, sum(amount)::bigint as paid
  from public.payments where not cancelled group by bill_id
) p on p.bill_id = b.id;

create view public.quotation_totals with (security_invoker = true) as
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
  select quotation_id, round(sum(qty * rate))::bigint as subtotal
  from public.doc_lines where quotation_id is not null group by quotation_id
) l on l.quotation_id = q.id;

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'studio_settings', 'customers', 'items', 'packages', 'package_lines',
    'bills', 'quotations', 'doc_lines', 'events', 'payments'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security: members only, everywhere
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'studio_settings', 'customers', 'items', 'packages', 'package_lines',
    'counters', 'bills', 'quotations', 'doc_lines', 'events', 'payments', 'reminders'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy "members only" on public.%I for all to authenticated using ((select public.is_member())) with check ((select public.is_member()))', t);
  end loop;
end;
$$;

revoke all on public.studio_members from anon;
revoke all on public.bill_totals from anon;
revoke all on public.quotation_totals from anon;

-- Settings: the single row can be updated but never inserted or deleted again.
revoke insert, delete on public.studio_settings from authenticated;
-- Counters: only through next_doc_number().
revoke insert, delete on public.counters from authenticated;

-- ---------------------------------------------------------------------------
-- Public share links (PRD P1, P2): the ONLY thing reachable without signing in.
-- Returns one document by its token, or null.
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
      'language', q.language, 'terms', q.terms, 'discount', q.discount,
      'customer', (select jsonb_build_object('name', c.name, 'phone', c.phone) from public.customers c where c.id = q.customer_id),
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'rate', l.rate) order by l.sort_order)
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
      'language', b.language, 'discount', b.discount,
      'customer', (select jsonb_build_object('name', c.name, 'phone', c.phone) from public.customers c where c.id = b.customer_id),
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'rate', l.rate) order by l.sort_order)
                         from public.doc_lines l where l.bill_id = b.id), '[]'::jsonb),
      'events', coalesce((select jsonb_agg(jsonb_build_object('name', e.name, 'date', e.date, 'start_time', e.start_time, 'end_time', e.end_time, 'venue', e.venue) order by e.date, e.start_time)
                          from public.events e where e.bill_id = b.id), '[]'::jsonb),
      'payments', coalesce((select jsonb_agg(jsonb_build_object('date', p.date, 'amount', p.amount, 'method', p.method) order by p.date)
                            from public.payments p where p.bill_id = b.id and not p.cancelled), '[]'::jsonb),
      'totals', (select jsonb_build_object('subtotal', t.subtotal, 'total', t.total, 'paid', t.paid, 'balance', t.balance, 'status', t.status)
                 from public.bill_totals t where t.bill_id = b.id)
    );
  end if;

  return null;
end;
$$;

revoke all on function public.get_shared_document(text) from public;
grant execute on function public.get_shared_document(text) to anon, authenticated;

-- Regenerate a link (kills the old one). Members only.
create or replace function public.regenerate_share_token(doc_type text, doc_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  t text := public.new_share_token();
begin
  if not public.is_member() then
    raise exception 'not allowed';
  end if;
  if doc_type = 'quotation' then
    update public.quotations set share_token = t where id = doc_id;
  elsif doc_type = 'bill' then
    update public.bills set share_token = t where id = doc_id;
  else
    raise exception 'unknown document type %', doc_type;
  end if;
  return t;
end;
$$;

revoke all on function public.regenerate_share_token(text, uuid) from public, anon;
grant execute on function public.regenerate_share_token(text, uuid) to authenticated;

-- Lock down helper functions from anonymous callers.
revoke all on function public.new_share_token() from public, anon;
grant execute on function public.new_share_token() to authenticated; -- used by column defaults
revoke all on function public.today_ist() from anon;
