-- Personal coupon codes: one code per patient, made in bulk from a campaign coupon.
-- A coupon with code_mode 'personal' is the CAMPAIGN: it holds the rules once (discount, services, minimum bill...).
-- Each patient then gets their own random code in public.coupon_codes. A personal code works for that patient only,
-- once at a time (a cancelled invoice gives it back), inside its own dates.
-- Additive: one new column on coupons and on coupon_redemptions, one NEW table, new functions, and the coupon
-- functions replaced by versions that also understand personal codes. Safe to run twice.

alter table public.coupons add column if not exists code_mode text not null default 'shared';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'coupons_code_mode_check') then
    alter table public.coupons add constraint coupons_code_mode_check check (code_mode in ('shared', 'personal'));
  end if;
end $$;

create table if not exists public.coupon_codes (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete restrict,
  code text not null,
  patient_id uuid not null,
  valid_from date,
  valid_to date,
  status text not null default 'active' check (status in ('active', 'revoked')),
  sent_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint coupon_codes_format check (code = upper(code) and code ~ '^[A-Z0-9_-]{6,40}$'),
  constraint coupon_codes_dates check (valid_from is null or valid_to is null or valid_from <= valid_to)
);
create unique index if not exists coupon_codes_code_key on public.coupon_codes (code);
create index if not exists coupon_codes_coupon_idx on public.coupon_codes (coupon_id);
create index if not exists coupon_codes_patient_idx on public.coupon_codes (patient_id, created_at desc);

alter table public.coupon_redemptions add column if not exists code_id uuid;
-- The hard guarantee: a personal code can be in use by only one live invoice at a time.
create unique index if not exists coupon_redemptions_code_live_key on public.coupon_redemptions (code_id)
  where code_id is not null and released_at is null;

alter table public.coupon_codes enable row level security;
revoke all on public.coupon_codes from anon;
revoke insert, delete on public.coupon_codes from authenticated;
grant select, update on public.coupon_codes to authenticated;
grant all on public.coupon_codes to service_role;
drop policy if exists coupon_codes_admin_select on public.coupon_codes;
create policy coupon_codes_admin_select on public.coupon_codes for select to authenticated using ((select public.is_admin_user()));
drop policy if exists coupon_codes_admin_update on public.coupon_codes;
create policy coupon_codes_admin_update on public.coupon_codes for update to authenticated
  using ((select public.is_admin_user())) with check ((select public.is_admin_user()));
drop policy if exists signed_in_must_be_staff on public.coupon_codes;
create policy signed_in_must_be_staff on public.coupon_codes as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- ── The checks, now aware of personal codes ─────────────────────────────────────────────────────
drop function if exists public.coupon_check_row(public.coupons, uuid, jsonb, text);
create or replace function public.coupon_check_row(c public.coupons, p_patient_id uuid, p_lines jsonb, p_payment_type text,
  p_code public.coupon_codes default null)
returns jsonb language plpgsql stable security definer set search_path = public as $fn$
declare
  v_today date := public.coupon_today_ist();
  v_from date; v_to date;
  v_dob date; v_used int; v_used_by int; v_calc jsonb;
begin
  if c.code_mode = 'personal' and p_code.id is null then
    return jsonb_build_object('ok', false, 'code', 'personal_code_required', 'message', 'This is a personal-code offer. Enter the patient''s own code.');
  end if;
  if c.status = 'draft' then
    return jsonb_build_object('ok', false, 'code', 'inactive', 'message', 'This coupon is not active yet.');
  elsif c.status = 'inactive' then
    return jsonb_build_object('ok', false, 'code', 'inactive', 'message', 'This coupon has been deactivated.');
  end if;
  if p_patient_id is null then
    return jsonb_build_object('ok', false, 'code', 'patient_required', 'message', 'Choose the patient before applying a coupon.');
  end if;
  if p_code.id is not null then
    if p_code.status <> 'active' then
      return jsonb_build_object('ok', false, 'code', 'revoked', 'message', 'This code has been cancelled.');
    end if;
    if p_code.patient_id <> p_patient_id then
      return jsonb_build_object('ok', false, 'code', 'code_other_patient', 'message', 'This code belongs to another patient.');
    end if;
    if exists (select 1 from public.coupon_redemptions r where r.code_id = p_code.id and r.released_at is null) then
      return jsonb_build_object('ok', false, 'code', 'code_used', 'message', 'This code has already been used.');
    end if;
  end if;
  -- A personal code carries its own dates (for example the patient's birthday period); otherwise the campaign's.
  v_from := case when p_code.id is not null and (p_code.valid_from is not null or p_code.valid_to is not null) then p_code.valid_from else c.valid_from end;
  v_to := case when p_code.id is not null and (p_code.valid_from is not null or p_code.valid_to is not null) then p_code.valid_to else c.valid_to end;
  if v_from is not null and v_today < v_from then
    return jsonb_build_object('ok', false, 'code', 'not_started', 'message', format('This coupon starts on %s.', to_char(v_from, 'DD Mon YYYY')));
  end if;
  if v_to is not null and v_today > v_to then
    return jsonb_build_object('ok', false, 'code', 'expired', 'message', format('This coupon expired on %s.', to_char(v_to, 'DD Mon YYYY')));
  end if;
  if coalesce(array_length(c.payment_types, 1), 0) > 0 and not (coalesce(p_payment_type, 'One-time') = any (c.payment_types)) then
    return jsonb_build_object('ok', false, 'code', 'payment_type', 'message', format('This coupon is not valid for %s payments.', coalesce(p_payment_type, 'One-time')));
  end if;
  if c.patient_scope = 'listed' and not (p_patient_id = any (c.patient_ids)) then
    return jsonb_build_object('ok', false, 'code', 'patient_not_eligible', 'message', 'This coupon is not valid for this patient.');
  elsif c.patient_scope = 'birthday_window' then
    select p.date_of_birth into v_dob from public.patients p where p.id = p_patient_id;
    if v_dob is null then
      return jsonb_build_object('ok', false, 'code', 'patient_not_eligible', 'message', 'This patient has no date of birth on file, so the birthday coupon cannot be checked.');
    end if;
    if not public.coupon_birthday_window_active(v_dob, v_today) then
      return jsonb_build_object('ok', false, 'code', 'patient_not_eligible', 'message', 'This coupon is valid only in the patient''s birthday month.');
    end if;
  end if;

  select count(*) into v_used from public.coupon_redemptions where coupon_id = c.id and released_at is null;
  if c.max_total_uses is not null and v_used >= c.max_total_uses then
    return jsonb_build_object('ok', false, 'code', 'exhausted', 'message', 'This coupon has been used the maximum number of times.');
  end if;
  if p_code.id is null then
    select count(*) into v_used_by from public.coupon_redemptions where coupon_id = c.id and patient_id = p_patient_id and released_at is null;
    if c.max_uses_per_patient is not null and v_used_by >= c.max_uses_per_patient then
      return jsonb_build_object('ok', false, 'code', 'patient_limit', 'message', 'This patient has already used this coupon.');
    end if;
  end if;

  v_calc := public.coupon_calc(to_jsonb(c), p_lines);
  if not (v_calc ->> 'ok')::boolean then return v_calc; end if;
  return v_calc || jsonb_build_object('coupon_id', c.id, 'code', coalesce(p_code.code, c.code), 'name', c.name)
    || case when p_code.id is not null then jsonb_build_object('code_id', p_code.id, 'valid_to', v_to) else '{}'::jsonb end;
end;
$fn$;

create or replace function public.coupon_quote(p_code text, p_patient_id uuid, p_lines jsonb, p_payment_type text default 'One-time')
returns jsonb language plpgsql stable security definer set search_path = public as $fn$
declare c public.coupons; cc public.coupon_codes; v_text text := upper(btrim(coalesce(p_code, '')));
begin
  if not public.is_active_staff() then
    return jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Only clinic staff can use coupons.');
  end if;
  select * into c from public.coupons where code = v_text;
  if found then
    return public.coupon_check_row(c, p_patient_id, p_lines, p_payment_type);
  end if;
  select * into cc from public.coupon_codes where code = v_text;
  if found then
    select * into c from public.coupons where id = cc.coupon_id;
    return public.coupon_check_row(c, p_patient_id, p_lines, p_payment_type, cc);
  end if;
  return jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This coupon code was not found.');
end;
$fn$;

drop function if exists public.coupon_redeem(uuid, uuid, jsonb, text, uuid, uuid);
create or replace function public.coupon_redeem(
  p_coupon_id uuid, p_patient_id uuid, p_lines jsonb, p_payment_type text default 'One-time',
  p_invoice_id uuid default null, p_group_id uuid default null, p_code_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $fn$
declare c public.coupons; cc public.coupon_codes; v_res jsonb; v_id uuid;
begin
  if not public.is_active_staff() then
    return jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Only clinic staff can use coupons.');
  end if;
  select * into c from public.coupons where id = p_coupon_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This coupon code was not found.');
  end if;
  if p_code_id is not null then
    select * into cc from public.coupon_codes where id = p_code_id and coupon_id = c.id for update;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This coupon code was not found.');
    end if;
    v_res := public.coupon_check_row(c, p_patient_id, p_lines, p_payment_type, cc);
  else
    v_res := public.coupon_check_row(c, p_patient_id, p_lines, p_payment_type);
  end if;
  if not (v_res ->> 'ok')::boolean then return v_res; end if;
  insert into public.coupon_redemptions (coupon_id, code_id, invoice_id, recurring_group_id, patient_id, discount_amount, redeemed_by)
  values (c.id, p_code_id, p_invoice_id, p_group_id, p_patient_id, (v_res ->> 'discount_amount')::numeric, auth.uid())
  returning id into v_id;
  return v_res || jsonb_build_object('redemption_id', v_id);
end;
$fn$;

-- ── Birthday period helper for per-patient dates ────────────────────────────────────────────────
-- The period that is running now or is the next to start: from the birthday to the same date next month.
create or replace function public.coupon_birthday_window(p_dob date, p_today date, out win_start date, out win_end date)
language plpgsql immutable as $fn$
declare v_m int; v_d int; v_y int; v_em int; v_ey int; v_s date; v_e date;
begin
  if p_dob is null or p_today is null then return; end if;
  v_m := extract(month from p_dob)::int;
  v_d := extract(day from p_dob)::int;
  for v_y in (extract(year from p_today)::int - 1)..(extract(year from p_today)::int + 1) loop
    v_s := make_date(v_y, v_m, least(v_d, extract(day from (make_date(v_y, v_m, 1) + interval '1 month - 1 day'))::int));
    v_em := case when v_m = 12 then 1 else v_m + 1 end;
    v_ey := case when v_m = 12 then v_y + 1 else v_y end;
    v_e := make_date(v_ey, v_em, least(v_d, extract(day from (make_date(v_ey, v_em, 1) + interval '1 month - 1 day'))::int));
    if v_e >= p_today then win_start := v_s; win_end := v_e; return; end if;
  end loop;
end;
$fn$;

-- ── Make the codes (admin only). Run with p_dry_run to count first. ─────────────────────────────
-- p_audience: {"kind":"all"} | {"kind":"birthday_month","month":12} | {"kind":"patients","ids":[...]} | {"kind":"phones","phones":[...]}
-- p_expiry:   {"mode":"birthday_window"} | {"mode":"fixed","from":"2026-12-01","to":"2026-12-31"} | {"mode":"campaign"}
create or replace function public.coupon_generate_codes(p_coupon_id uuid, p_audience jsonb, p_prefix text, p_expiry jsonb, p_dry_run boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $fn$
declare
  c public.coupons;
  v_kind text := p_audience ->> 'kind';
  v_mode text := coalesce(p_expiry ->> 'mode', 'campaign');
  v_prefix text := regexp_replace(upper(coalesce(p_prefix, '')), '[^A-Z0-9]', '', 'g');
  v_cap constant int := 5000;
  r record; v_ids uuid[]; v_phones text[]; v_month int;
  v_eligible int := 0; v_created int := 0; v_no_phone int := 0; v_no_dob int := 0; v_has int := 0; v_total int := 0;
  v_from date; v_to date; v_code text; v_tries int; v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; v_i int;
begin
  if not public.is_admin_user() then
    return jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Only admins can make coupon codes.');
  end if;
  select * into c from public.coupons where id = p_coupon_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Coupon not found.'); end if;
  if c.code_mode <> 'personal' then
    return jsonb_build_object('ok', false, 'code', 'not_personal', 'message', 'This coupon uses one shared code. Switch it to personal codes first.');
  end if;
  if v_mode not in ('birthday_window', 'fixed', 'campaign') then
    return jsonb_build_object('ok', false, 'code', 'bad_expiry', 'message', 'Choose how the codes expire.');
  end if;
  if v_mode = 'fixed' then
    v_from := nullif(p_expiry ->> 'from', '')::date; v_to := nullif(p_expiry ->> 'to', '')::date;
    if v_to is null then return jsonb_build_object('ok', false, 'code', 'bad_expiry', 'message', 'Enter the last valid day.'); end if;
    if v_from is not null and v_from > v_to then return jsonb_build_object('ok', false, 'code', 'bad_expiry', 'message', 'The end date is before the start date.'); end if;
  end if;
  if length(v_prefix) > 12 then v_prefix := left(v_prefix, 12); end if;

  if v_kind = 'patients' then
    v_ids := coalesce(array(select jsonb_array_elements_text(p_audience -> 'ids'))::uuid[], '{}');
  elsif v_kind = 'phones' then
    v_phones := coalesce(array(select right(regexp_replace(x, '\D', '', 'g'), 10) from jsonb_array_elements_text(p_audience -> 'phones') x), '{}');
  elsif v_kind = 'birthday_month' then
    v_month := (p_audience ->> 'month')::int;
    if v_month is null or v_month < 1 or v_month > 12 then return jsonb_build_object('ok', false, 'code', 'bad_audience', 'message', 'Choose a month.'); end if;
  elsif v_kind <> 'all' then
    return jsonb_build_object('ok', false, 'code', 'bad_audience', 'message', 'Choose who the codes are for.');
  end if;

  for r in
    select p.id, p.date_of_birth, p.phone, p.phone_last10
      from public.patients p
     where (v_kind = 'all'
            or (v_kind = 'patients' and p.id = any (v_ids))
            or (v_kind = 'phones' and p.phone_last10 = any (v_phones))
            or (v_kind = 'birthday_month' and extract(month from p.date_of_birth)::int = v_month))
     order by p.created_at
     limit v_cap + 1
  loop
    v_total := v_total + 1;
    if v_total > v_cap then
      return jsonb_build_object('ok', false, 'code', 'too_many', 'message', format('That is more than %s patients. Narrow the audience and run it again.', v_cap));
    end if;
    if coalesce(btrim(r.phone), '') = '' then v_no_phone := v_no_phone + 1; continue; end if;
    if v_mode = 'birthday_window' and r.date_of_birth is null then v_no_dob := v_no_dob + 1; continue; end if;
    if exists (select 1 from public.coupon_codes k where k.coupon_id = c.id and k.patient_id = r.id and k.status = 'active') then
      v_has := v_has + 1; continue;
    end if;
    v_eligible := v_eligible + 1;
    if p_dry_run then continue; end if;

    if v_mode = 'birthday_window' then
      select w.win_start, w.win_end into v_from, v_to from public.coupon_birthday_window(r.date_of_birth, public.coupon_today_ist()) w;
    elsif v_mode = 'campaign' then
      v_from := null; v_to := null;
    end if;

    v_tries := 0;
    loop
      v_code := case when v_prefix <> '' then v_prefix || '-' else '' end;
      for v_i in 1..6 loop
        v_code := v_code || substr(v_alpha, (get_byte(uuid_send(gen_random_uuid()), v_i - 1) % 32) + 1, 1);
      end loop;
      exit when not exists (select 1 from public.coupon_codes k where k.code = v_code)
            and not exists (select 1 from public.coupons x where x.code = v_code);
      v_tries := v_tries + 1;
      if v_tries > 20 then raise exception 'Could not find a free code. Try a different prefix.'; end if;
    end loop;
    insert into public.coupon_codes (coupon_id, code, patient_id, valid_from, valid_to, created_by)
    values (c.id, v_code, r.id, v_from, v_to, auth.uid());
    v_created := v_created + 1;
  end loop;

  return jsonb_build_object('ok', true, 'dry_run', p_dry_run, 'matched', v_total, 'eligible', v_eligible, 'created', v_created,
    'skipped_no_phone', v_no_phone, 'skipped_no_date_of_birth', v_no_dob, 'skipped_already_has_code', v_has);
end;
$fn$;

-- The newest personal code that can still be used by this patient. For journeys (service role only).
create or replace function public.coupon_code_for_patient(p_patient_id uuid)
returns table (code text, valid_to date) language sql stable security definer set search_path = public as $fn$
  select k.code, coalesce(k.valid_to, c.valid_to)
    from public.coupon_codes k
    join public.coupons c on c.id = k.coupon_id
   where k.patient_id = p_patient_id and k.status = 'active' and c.status = 'active'
     and (coalesce(k.valid_to, c.valid_to) is null or coalesce(k.valid_to, c.valid_to) >= public.coupon_today_ist())
     and not exists (select 1 from public.coupon_redemptions r where r.code_id = k.id and r.released_at is null)
   order by k.created_at desc
   limit 1
$fn$;

revoke all on function public.coupon_check_row(public.coupons, uuid, jsonb, text, public.coupon_codes) from public, anon, authenticated;
revoke all on function public.coupon_quote(text, uuid, jsonb, text) from public, anon;
revoke all on function public.coupon_redeem(uuid, uuid, jsonb, text, uuid, uuid, uuid) from public, anon;
revoke all on function public.coupon_generate_codes(uuid, jsonb, text, jsonb, boolean) from public, anon;
revoke all on function public.coupon_code_for_patient(uuid) from public, anon, authenticated;
revoke all on function public.coupon_birthday_window(date, date) from public, anon;
grant execute on function public.coupon_quote(text, uuid, jsonb, text) to authenticated, service_role;
grant execute on function public.coupon_redeem(uuid, uuid, jsonb, text, uuid, uuid, uuid) to authenticated, service_role;
grant execute on function public.coupon_generate_codes(uuid, jsonb, text, jsonb, boolean) to authenticated, service_role;
grant execute on function public.coupon_code_for_patient(uuid) to service_role;
grant execute on function public.coupon_birthday_window(date, date) to authenticated, service_role;

notify pgrst, 'reload schema';
