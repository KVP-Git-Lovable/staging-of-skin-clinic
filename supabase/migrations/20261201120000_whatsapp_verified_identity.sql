-- Who the WhatsApp bot has checked it is talking to, on a number shared by a family.
--
-- About one phone number in five carries more than one patient. The bot asks
-- for the patient's name and date of birth and remembers the answer here, per
-- phone number, for an hour after the last message. It also counts wrong tries
-- so a number cannot be used to guess birthdays.
--
-- Nothing here changes an existing table or column, so the CURRENTLY PUBLISHED
-- build keeps working untouched: it never reads this table. Only the
-- whatsapp-webhook function (service role) reads and writes it.

create table if not exists public.whatsapp_verified_identity (
  phone_last10    text primary key,
  -- null while nobody is verified (after "switch patient", or while counting wrong tries)
  patient_id      uuid references public.patients(id) on delete cascade,
  verified_at     timestamptz,
  last_seen_at    timestamptz not null default now(),
  failed_attempts integer not null default 0,
  locked_until    timestamptz,
  updated_at      timestamptz not null default now()
);

comment on table public.whatsapp_verified_identity is
  'Which patient the WhatsApp bot has verified for a shared phone number (name + date of birth), valid for an hour after the last message. Written only by the whatsapp-webhook function.';

alter table public.whatsapp_verified_identity enable row level security;

-- Staff-only at the database, like every other table. There are deliberately no
-- other policies: the webhook uses the service role, which bypasses RLS.
drop policy if exists signed_in_must_be_staff on public.whatsapp_verified_identity;
create policy signed_in_must_be_staff on public.whatsapp_verified_identity
  as restrictive for all to authenticated
  using ((select public.is_active_staff()))
  with check ((select public.is_active_staff()));

revoke all on public.whatsapp_verified_identity from anon;
