-- Triggers & Signals (Communications Center > Triggers & Signals): News signals and Skin trends.
-- Additive only: three NEW tables. No existing table, column, function or policy is changed.
-- Access reuses the existing public.blog_agent_can() helper (admins, or staff whose role has the
-- Communications Center module). Writes come from the `signals` edge function (service role);
-- these policies govern direct reads and the save / dismiss buttons. Safe to run twice.

create table if not exists public.signal_runs (
  id uuid primary key default gen_random_uuid(),
  prompt text not null,
  filters jsonb not null default '{}'::jsonb,
  plan jsonb,
  status text not null default 'running' check (status in ('running','done','failed')),
  stats jsonb not null default '{}'::jsonb,
  error text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists signal_runs_created_idx on public.signal_runs (created_at desc);
create index if not exists signal_runs_user_idx on public.signal_runs (created_by, created_at desc);

create table if not exists public.signals (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.signal_runs(id) on delete cascade,
  rank int not null,
  headline text not null,
  company text,
  person text,
  designation text,
  region text,
  pain_point text not null,
  evidence text not null,
  why_it_matters text,
  score int not null default 0,
  reliability text not null check (reliability in ('high','medium','low')),
  reliability_reason text,
  sources jsonb not null default '[]'::jsonb,
  state text not null default 'new' check (state in ('new','saved','dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists signals_run_idx on public.signals (run_id, rank);
create index if not exists signals_state_idx on public.signals (state, created_at desc);

-- Aggregate skin-topic trends only: no usernames, handles, contacts or profile links.
create table if not exists public.signal_trends (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.signal_runs(id) on delete cascade,
  rank int not null,
  topic text not null,
  direction text not null check (direction in ('rising','steady','falling')),
  mentions int not null default 0,
  tone jsonb not null default '{}'::jsonb,
  region text not null check (region in ('mangalore','karnataka','india')),
  local_mentions int not null default 0,
  mix jsonb not null default '{}'::jsonb,
  examples jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  why_now text,
  campaign_angle text,
  score int not null default 0,
  reliability text not null check (reliability in ('high','medium','low')),
  reliability_reason text,
  state text not null default 'new' check (state in ('new','saved','dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists signal_trends_run_idx on public.signal_trends (run_id, rank);
create index if not exists signal_trends_state_idx on public.signal_trends (state, created_at desc);

alter table public.signal_runs enable row level security;
alter table public.signals enable row level security;
alter table public.signal_trends enable row level security;

drop policy if exists "signal_runs_select" on public.signal_runs;
create policy "signal_runs_select" on public.signal_runs for select to authenticated using (public.blog_agent_can('view'));
drop policy if exists "signals_select" on public.signals;
create policy "signals_select" on public.signals for select to authenticated using (public.blog_agent_can('view'));
drop policy if exists "signals_update" on public.signals;
create policy "signals_update" on public.signals for update to authenticated using (public.blog_agent_can('edit')) with check (public.blog_agent_can('edit'));
drop policy if exists "signal_trends_select" on public.signal_trends;
create policy "signal_trends_select" on public.signal_trends for select to authenticated using (public.blog_agent_can('view'));
drop policy if exists "signal_trends_update" on public.signal_trends;
create policy "signal_trends_update" on public.signal_trends for update to authenticated using (public.blog_agent_can('edit')) with check (public.blog_agent_can('edit'));

grant select on public.signal_runs to authenticated;
grant select, update on public.signals to authenticated;
grant select, update on public.signal_trends to authenticated;
grant all on public.signal_runs to service_role;
grant all on public.signals to service_role;
grant all on public.signal_trends to service_role;

notify pgrst, 'reload schema';
