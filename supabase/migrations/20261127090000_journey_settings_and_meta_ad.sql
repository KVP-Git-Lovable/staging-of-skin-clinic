-- Journey screen: per-journey exclusions, campaign window and budget, and the Meta Ad step.
-- Additive and safe to run more than once. Existing rows and the published build are unaffected.

-- Campaign window and budget (all optional) used by the Meta Ad step.
alter table public.comms_journeys
  add column if not exists start_date timestamptz,
  add column if not exists end_date timestamptz,
  add column if not exists budget_cap numeric check (budget_cap is null or budget_cap >= 0);

-- Patients left out of one journey. The key is its own id on purpose: a composite primary key on
-- (journey_id, patient_id) would give the API a second journeys-to-patients route.
create table if not exists public.comms_journey_exclusions (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.comms_journeys(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  reason text,
  excluded_by uuid references public.staff(id) on delete set null default public.current_staff_id(),
  excluded_at timestamptz not null default now(),
  unique (journey_id, patient_id)
);
create index if not exists comms_journey_exclusions_journey_idx on public.comms_journey_exclusions (journey_id);

alter table public.comms_journey_exclusions enable row level security;
drop policy if exists signed_in_must_be_staff on public.comms_journey_exclusions;
create policy signed_in_must_be_staff on public.comms_journey_exclusions as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "staff view journey exclusions" on public.comms_journey_exclusions;
create policy "staff view journey exclusions" on public.comms_journey_exclusions for select to authenticated using ((select public.is_active_staff()));
drop policy if exists "staff add journey exclusions" on public.comms_journey_exclusions;
create policy "staff add journey exclusions" on public.comms_journey_exclusions for insert to authenticated with check ((select public.is_active_staff()));
drop policy if exists "staff remove journey exclusions" on public.comms_journey_exclusions;
create policy "staff remove journey exclusions" on public.comms_journey_exclusions for delete to authenticated using ((select public.is_active_staff()));
grant select, insert, delete on public.comms_journey_exclusions to authenticated;
grant all on public.comms_journey_exclusions to service_role;

-- Customer lists can now also be fed by a journey step.
alter table public.social_custom_audiences drop constraint if exists social_custom_audiences_source_check;
alter table public.social_custom_audiences add constraint social_custom_audiences_source_check check (source in ('customer_list','journey'));
alter table public.social_custom_audiences drop constraint if exists social_custom_audiences_origin_check;
alter table public.social_custom_audiences add constraint social_custom_audiences_origin_check check (origin in ('file','list_view','journey_node'));

-- One row per Meta Ad step: which ad set it feeds, the audience, and what has been applied on Meta.
create table if not exists public.comms_journey_meta_ad_links (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.comms_journeys(id) on delete cascade,
  node_id text not null,
  ad_set_id uuid not null references public.social_ad_sets(id) on delete cascade,
  audience_id uuid not null references public.social_custom_audiences(id) on delete cascade,
  pushed_count int not null default 0,
  applied_start_at timestamptz,
  applied_end_at timestamptz,
  applied_budget numeric,
  applied_budget_type text,
  applied_at timestamptz,
  last_error text,
  paused_by_journey boolean not null default false,
  spend_amount numeric,
  spend_synced_at timestamptz,
  created_by uuid references public.staff(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (journey_id, node_id)
);
create index if not exists comms_journey_meta_ad_links_ad_set_idx on public.comms_journey_meta_ad_links (ad_set_id);
drop trigger if exists comms_journey_meta_ad_links_updated_at on public.comms_journey_meta_ad_links;
create trigger comms_journey_meta_ad_links_updated_at before update on public.comms_journey_meta_ad_links for each row execute function public.comms_set_updated_at();

alter table public.comms_journey_meta_ad_links enable row level security;
drop policy if exists signed_in_must_be_staff on public.comms_journey_meta_ad_links;
create policy signed_in_must_be_staff on public.comms_journey_meta_ad_links as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "staff view journey meta links" on public.comms_journey_meta_ad_links;
create policy "staff view journey meta links" on public.comms_journey_meta_ad_links for select to authenticated using ((select public.is_active_staff()));
grant select on public.comms_journey_meta_ad_links to authenticated;
grant all on public.comms_journey_meta_ad_links to service_role;

-- Counts one pushed contact without losing concurrent increments.
create or replace function public.comms_increment_meta_push(p_link_id uuid) returns void
language sql security invoker set search_path = public as $$
  update public.comms_journey_meta_ad_links set pushed_count = pushed_count + 1 where id = p_link_id;
$$;
revoke all on function public.comms_increment_meta_push(uuid) from public, anon, authenticated;
grant execute on function public.comms_increment_meta_push(uuid) to service_role;

-- Dates and budget steer real ad spend, so changing them follows the same rule as editing the steps:
-- not while active or awaiting approval, and an approved journey goes back to draft. Runs after
-- comms_journeys_guard (trigger names fire in order), which is left unchanged.
create or replace function public.comms_journeys_campaign_guard() returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') = 'authenticated'
     and (new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date or new.budget_cap is distinct from old.budget_cap) then
    if old.status = 'active' then raise exception 'Pause the journey before changing its dates or budget'; end if;
    if old.approval_status = 'pending' then raise exception 'This journey is awaiting approval and cannot be edited'; end if;
    if old.approval_status = 'approved' then
      new.approval_status := 'draft'; new.approver_id := null; new.approved_at := null;
      new.submitted_at := null; new.submitted_by := null;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists comms_journeys_zz_campaign_guard on public.comms_journeys;
create trigger comms_journeys_zz_campaign_guard before update on public.comms_journeys for each row execute function public.comms_journeys_campaign_guard();
