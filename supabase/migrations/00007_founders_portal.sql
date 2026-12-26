-- ============================================================
-- 00007_founders_portal.sql
-- Founders-only Business Control portal (admin.distaura.com)
--
-- Access rule: auth.uid() on founder_allowlist with status 'active'
-- AND an aal2 (MFA) session. Enforced here independently of the app.
-- ============================================================

-- ── Founder allowlist (service-role only) ───────────────────
create table public.founder_allowlist (
  user_id      uuid primary key references auth.users(id) on delete restrict,
  founder_name text not null,
  status       text not null default 'active' check (status in ('active', 'suspended')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.founder_allowlist enable row level security;
-- No policies on purpose: browser roles can neither read nor write it.
revoke all on public.founder_allowlist from public, anon, authenticated;

create or replace function public.founder_allowlist_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.founder_allowlist) >= 2 then
    raise exception 'founder_allowlist is limited to two founders';
  end if;
  return new;
end;
$$;

create trigger founder_allowlist_limit
  before insert on public.founder_allowlist
  for each row execute function public.founder_allowlist_limit();

-- ── Access helpers ──────────────────────────────────────────
-- Answers only for the caller; never reveals who else is a founder.
create or replace function public.is_active_founder()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.founder_allowlist
    where user_id = auth.uid() and status = 'active'
  );
$$;

create or replace function public.founder_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_founder()
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

-- Lets a signed-in founder assign work to the other founder.
create or replace function public.founder_directory()
returns table (user_id uuid, founder_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.user_id, f.founder_name
  from public.founder_allowlist f
  where public.founder_access()
  order by f.founder_name;
$$;

revoke all on function public.is_active_founder() from public, anon;
revoke all on function public.founder_access() from public, anon;
revoke all on function public.founder_directory() from public, anon;
grant execute on function public.is_active_founder() to authenticated, service_role;
grant execute on function public.founder_access() to authenticated, service_role;
grant execute on function public.founder_directory() to authenticated, service_role;

-- ── Non-secret security status ──────────────────────────────
create table public.user_security_settings (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  mfa_enrolled         boolean not null default false,
  last_security_update timestamptz not null default now()
);

-- ── Leads ───────────────────────────────────────────────────
create table public.leads (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  company        text,
  email          text,
  phone          text,
  requirement    text,
  budget_range   text,
  lead_type      text not null default 'business' check (lead_type in ('business', 'supplier')),
  source         text not null default 'manual'
                 check (source in ('manual', 'website', 'whatsapp', 'referral', 'outreach', 'other')),
  status         text not null default 'new'
                 check (status in ('new', 'contacted', 'qualified', 'proposal', 'won', 'lost')),
  assigned_to    uuid references auth.users(id) on delete set null,
  next_follow_up date,
  notes          text,
  enquiry_id     uuid unique references public.enquiries(id) on delete set null,
  created_by     uuid default auth.uid() references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index idx_leads_status on public.leads(status);
create index idx_leads_assigned on public.leads(assigned_to);
create index idx_leads_follow_up on public.leads(next_follow_up);

-- ── Partnerships ────────────────────────────────────────────
create table public.partnerships (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  partner_type     text not null default 'supplier'
                   check (partner_type in ('supplier', 'reseller', 'referral', 'other')),
  status           text not null default 'prospect'
                   check (status in ('prospect', 'negotiating', 'active', 'paused', 'ended')),
  contact_name     text,
  email            text,
  phone            text,
  website          text,
  capabilities     text,
  commercial_terms text,
  agreement_start  date,
  agreement_end    date,
  notes            text,
  created_by       uuid default auth.uid() references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index idx_partnerships_status on public.partnerships(status);

-- ── Business records ────────────────────────────────────────
create table public.business_records (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  category   text not null default 'other'
             check (category in ('company_profile', 'brand', 'operations', 'finance', 'legal', 'other')),
  content    text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_business_records_category on public.business_records(category);

-- ── Business documents ──────────────────────────────────────
-- Named business_documents because public.documents already holds
-- customer order documents. Stores paths, never public URLs.
create table public.business_documents (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  category     text not null default 'other'
               check (category in ('legal', 'contract', 'financial', 'brand', 'supplier', 'customer', 'other')),
  description  text,
  storage_path text not null unique,
  file_name    text not null,
  mime_type    text,
  size_bytes   bigint,
  version      int not null default 1,
  linked_type  text check (linked_type in ('lead', 'partnership')),
  linked_id    uuid,
  uploaded_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check ((linked_type is null) = (linked_id is null))
);
create index idx_business_documents_category on public.business_documents(category);
create index idx_business_documents_linked on public.business_documents(linked_type, linked_id);

-- ── Audit events (append-only) ──────────────────────────────
create table public.audit_events (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid,
  event_type  text not null,
  record_type text,
  record_id   uuid,
  detail      jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index idx_audit_events_created on public.audit_events(created_at desc);

create or replace function public.audit_events_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_events is append-only';
end;
$$;

create trigger audit_events_append_only
  before update or delete on public.audit_events
  for each row execute function public.audit_events_append_only();

-- ── RLS: active founders with MFA only ──────────────────────
alter table public.user_security_settings enable row level security;
alter table public.leads enable row level security;
alter table public.partnerships enable row level security;
alter table public.business_records enable row level security;
alter table public.business_documents enable row level security;
alter table public.audit_events enable row level security;

revoke all on public.user_security_settings, public.leads, public.partnerships,
  public.business_records, public.business_documents, public.audit_events from anon;

create policy "Founders manage leads" on public.leads
  for all to authenticated
  using (public.founder_access()) with check (public.founder_access());

create policy "Founders manage partnerships" on public.partnerships
  for all to authenticated
  using (public.founder_access()) with check (public.founder_access());

create policy "Founders manage business records" on public.business_records
  for all to authenticated
  using (public.founder_access()) with check (public.founder_access());

create policy "Founders manage business documents" on public.business_documents
  for all to authenticated
  using (public.founder_access()) with check (public.founder_access());

create policy "Founders manage own security settings" on public.user_security_settings
  for all to authenticated
  using (public.founder_access() and user_id = auth.uid())
  with check (public.founder_access() and user_id = auth.uid());

create policy "Founders read audit events" on public.audit_events
  for select to authenticated
  using (public.founder_access());

create policy "Founders append own audit events" on public.audit_events
  for insert to authenticated
  with check (public.founder_access() and actor_id = auth.uid());

-- ── Triggers: updated_at and change auditing ────────────────
create or replace function public.founders_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Records which fields changed, never their contents.
create or replace function public.founders_audit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed text[];
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key), '{}') into changed
    from jsonb_each(to_jsonb(new)) n
    join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value and n.key <> 'updated_at';
  end if;

  insert into public.audit_events (actor_id, event_type, record_type, record_id, detail)
  values (
    auth.uid(),
    'record.' || lower(tg_op),
    tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end,
    case when tg_op = 'UPDATE' then jsonb_build_object('fields', changed) else '{}'::jsonb end
  );
  return null;
end;
$$;

revoke all on function public.founders_audit_change() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['leads', 'partnerships', 'business_records', 'business_documents'] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.founders_touch_updated_at()',
      t || '_touch', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.founders_audit_change()',
      t || '_audit', t);
  end loop;
end;
$$;

-- ── Website enquiries become leads ──────────────────────────
create or replace function public.enquiry_to_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.leads (name, company, email, phone, requirement, lead_type, source, enquiry_id, created_by, created_at)
  values (new.name, new.company_name, new.email, new.phone, new.message, new.enquiry_type, 'website', new.id, null, new.created_at)
  on conflict (enquiry_id) do nothing;
  return new;
exception when others then
  -- A CRM problem must never lose a customer enquiry.
  raise warning 'enquiry_to_lead failed: %', sqlerrm;
  return new;
end;
$$;

revoke all on function public.enquiry_to_lead() from public, anon, authenticated;

create trigger enquiries_to_leads
  after insert on public.enquiries
  for each row execute function public.enquiry_to_lead();

insert into public.leads (name, company, email, phone, requirement, lead_type, source, enquiry_id, created_by, created_at)
select name, company_name, email, phone, message, enquiry_type, 'website', id, null, created_at
from public.enquiries
on conflict (enquiry_id) do nothing;

-- ── Private document storage ────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit)
values ('founder-documents', 'founder-documents', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

create policy "Founders manage founder documents" on storage.objects
  for all to authenticated
  using (bucket_id = 'founder-documents' and public.founder_access())
  with check (bucket_id = 'founder-documents' and public.founder_access());
