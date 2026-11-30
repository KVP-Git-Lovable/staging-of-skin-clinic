-- Journeys that patients can enter again (for example a yearly birthday greeting). Safe to run more than once.
-- Deploy comms-journey-actions and comms-process-journeys together with this: they use the new key.
alter table public.comms_journeys add column if not exists reentry text not null default 'never';
alter table public.comms_journeys drop constraint if exists comms_journeys_reentry_check;
alter table public.comms_journeys add constraint comms_journeys_reentry_check check (reentry in ('never','yearly'));

-- Existing enrollments keep the empty key, so nothing about them changes.
alter table public.comms_journey_enrollments add column if not exists entry_key text not null default '';
alter table public.comms_journey_enrollments drop constraint if exists comms_journey_enrollments_journey_id_patient_id_key;
create unique index if not exists comms_journey_enrollments_entry_uidx
  on public.comms_journey_enrollments (journey_id, patient_id, entry_key);

-- Letting patients enter again changes who gets messaged, so it follows the same rule as dates and budget.
create or replace function public.comms_journeys_campaign_guard() returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') = 'authenticated'
     and (new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date
          or new.budget_cap is distinct from old.budget_cap or new.reentry is distinct from old.reentry) then
    if old.status = 'active' then raise exception 'Pause the journey before changing its dates, budget or re-entry'; end if;
    if old.approval_status = 'pending' then raise exception 'This journey is awaiting approval and cannot be edited'; end if;
    if old.approval_status = 'approved' then
      new.approval_status := 'draft'; new.approver_id := null; new.approved_at := null;
      new.submitted_at := null; new.submitted_by := null;
    end if;
  end if;
  return new;
end $$;
