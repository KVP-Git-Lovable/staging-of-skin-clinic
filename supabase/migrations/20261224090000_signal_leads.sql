-- Leads (Triggers & Signals): people named in a professional role, with business contact details the
-- organisation published itself. Consent first: nobody is contacted until status is 'consented'.
-- Writes go through the signals function only. Safe to run twice.
create table if not exists public.signal_leads (
  id uuid primary key default gen_random_uuid(),
  lead_key text not null unique,
  name text not null,
  role text not null,
  company text not null,
  email text,
  phone text,
  website_domain text,
  source_url text,
  source_site text,
  source_sentence text,
  signal_id uuid,
  reported_platform text,
  lawful_basis text not null default 'Business contact published by the organisation. Consent requested before any marketing.',
  status text not null default 'not_contacted' check (status in ('not_contacted','consent_requested','consented','declined','unsubscribed')),
  consent_at timestamptz,
  retain_until timestamptz not null,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists signal_leads_status_idx on public.signal_leads (status, created_at desc);
create table if not exists public.signal_suppressions (key text primary key, created_at timestamptz not null default now());
create table if not exists public.signal_lead_events (
  id uuid primary key default gen_random_uuid(), lead_id uuid, event text not null, actor uuid, at timestamptz not null default now()
);
alter table public.signal_leads enable row level security;
alter table public.signal_suppressions enable row level security;
alter table public.signal_lead_events enable row level security;
drop policy if exists "signal_leads_select" on public.signal_leads;
create policy "signal_leads_select" on public.signal_leads for select to authenticated using (public.blog_agent_can('view'));
grant select on public.signal_leads to authenticated;
grant all on public.signal_leads, public.signal_suppressions, public.signal_lead_events to service_role;
notify pgrst, 'reload schema';
