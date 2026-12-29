-- Coupon codes (admin-configured discounts used on the billing screen and in marketing offers).
-- Phase 1: data model and the server-side rules. Additive only: two NEW tables, three NEW nullable /
-- defaulted columns on invoices, and NEW functions. No existing policy, trigger or column is changed.
-- Safe to run twice.
--
-- Rules the functions enforce (the browser never decides whether a coupon is valid):
--   * one coupon per invoice; the discount is taken off ELIGIBLE lines only, before GST
--   * percent coupons may carry a rupee cap; a fixed discount never exceeds the eligible subtotal
--   * validity dates are India dates, both ends included
--   * usage limits count redemptions that have not been released; a redemption is recorded under a row
--     lock so two people cannot both take the last use
--   * products are excluded unless the coupon applies to "all" and include_products is on
-- No foreign key from invoices to coupons or from redemptions to invoices (keeps PostgREST embeds
-- unambiguous and lets invoices be merged or cancelled freely).

-- ── Tables ──────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  description text,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(12, 2) not null check (discount_value > 0),
  max_discount numeric(12, 2) check (max_discount is null or max_discount > 0),
  min_bill_amount numeric(12, 2) not null default 0 check (min_bill_amount >= 0),
  applies_to text not null default 'all' check (applies_to in ('all', 'selected')),
  service_ids uuid[] not null default '{}',
  categories text[] not null default '{}',
  include_products boolean not null default false,
  payment_types text[] not null default '{}',
  patient_scope text not null default 'anyone' check (patient_scope in ('anyone', 'listed', 'birthday_window')),
  patient_ids uuid[] not null default '{}',
  valid_from date,
  valid_to date,
  max_total_uses integer check (max_total_uses is null or max_total_uses > 0),
  max_uses_per_patient integer check (max_uses_per_patient is null or max_uses_per_patient > 0),
  status text not null default 'draft' check (status in ('draft', 'active', 'inactive')),
  campaign text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_percent_range check (discount_type <> 'percent' or discount_value <= 100),
  constraint coupons_dates check (valid_from is null or valid_to is null or valid_from <= valid_to),
  constraint coupons_code_format check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,30}$'),
  constraint coupons_payment_types check (payment_types <@ array['One-time', 'Staged', 'Recurring']::text[])
);
create unique index if not exists coupons_code_key on public.coupons (code);
create index if not exists coupons_status_idx on public.coupons (status, valid_to);

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete restrict,
  invoice_id uuid,
  recurring_group_id uuid,
  patient_id uuid,
  discount_amount numeric(12, 2) not null check (discount_amount >= 0),
  redeemed_by uuid,
  redeemed_at timestamptz not null default now(),
  released_at timestamptz,
  release_reason text
);
create index if not exists coupon_redemptions_live_idx on public.coupon_redemptions (coupon_id) where released_at is null;
create index if not exists coupon_redemptions_patient_idx on public.coupon_redemptions (coupon_id, patient_id) where released_at is null;
create index if not exists coupon_redemptions_invoice_idx on public.coupon_redemptions (invoice_id);

alter table public.invoices add column if not exists coupon_id uuid;
alter table public.invoices add column if not exists coupon_code text;
alter table public.invoices add column if not exists discount_amount numeric(12, 2) not null default 0;

create or replace function public.coupons_touch() returns trigger language plpgsql as $fn$
begin
  new.updated_at := now();
  return new;
end;
$fn$;
drop trigger if exists coupons_touch_trg on public.coupons;
create trigger coupons_touch_trg before update on public.coupons for each row execute function public.coupons_touch();

-- ── Access: admins manage coupons; every write to redemptions goes through the functions below ──
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
revoke all on public.coupons from anon;
revoke all on public.coupon_redemptions from anon;
grant select, insert, update, delete on public.coupons to authenticated;
grant select on public.coupon_redemptions to authenticated;
grant all on public.coupons to service_role;
grant all on public.coupon_redemptions to service_role;

drop policy if exists coupons_admin_all on public.coupons;
create policy coupons_admin_all on public.coupons for all to authenticated
  using ((select public.is_admin_user())) with check ((select public.is_admin_user()));
drop policy if exists coupon_redemptions_admin_select on public.coupon_redemptions;
create policy coupon_redemptions_admin_select on public.coupon_redemptions for select to authenticated
  using ((select public.is_admin_user()));

drop policy if exists signed_in_must_be_staff on public.coupons;
create policy signed_in_must_be_staff on public.coupons as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists signed_in_must_be_staff on public.coupon_redemptions;
create policy signed_in_must_be_staff on public.coupon_redemptions as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- ── Helpers ─────────────────────────────────────────────────────────────────────────────────────
create or replace function public.coupon_today_ist() returns date language sql stable as $fn$
  select (now() at time zone 'Asia/Kolkata')::date
$fn$;

-- True when `p_today` is inside a birthday window: from the birthday to the same date next month, both
-- days included (a 3 December birthday runs to 3 January). 29 Feb and month ends are clamped.
create or replace function public.coupon_birthday_window_active(p_dob date, p_today date) returns boolean
language plpgsql immutable as $fn$
declare
  v_m int; v_d int; v_y int; v_s date; v_e date; v_em int; v_ey int;
begin
  if p_dob is null or p_today is null then return false; end if;
  v_m := extract(month from p_dob)::int;
  v_d := extract(day from p_dob)::int;
  for v_y in (extract(year from p_today)::int - 1)..(extract(year from p_today)::int) loop
    v_s := make_date(v_y, v_m, least(v_d, extract(day from (make_date(v_y, v_m, 1) + interval '1 month - 1 day'))::int));
    v_em := case when v_m = 12 then 1 else v_m + 1 end;
    v_ey := case when v_m = 12 then v_y + 1 else v_y end;
    v_e := make_date(v_ey, v_em, least(v_d, extract(day from (make_date(v_ey, v_em, 1) + interval '1 month - 1 day'))::int));
    if p_today between v_s and v_e then return true; end if;
  end loop;
  return false;
end;
$fn$;

-- ── The one place the discount is worked out ─────────────────────────────────────────────────────
-- p_rules: discount_type, discount_value, max_discount, min_bill_amount, applies_to, service_ids,
--          categories, include_products   (a coupon row as JSON works, and so does an unsaved draft,
--          which is how the admin preview uses it)
-- p_lines: [{ kind: 'service'|'product', price, qty, service_id }]
-- Returns { ok, eligible_subtotal, discount_amount, line_discounts: [{ line (0-based), discount }] }
-- or { ok: false, code, message }.
create or replace function public.coupon_calc(p_rules jsonb, p_lines jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare
  v_type text := p_rules ->> 'discount_type';
  v_value numeric := coalesce(nullif(p_rules ->> 'discount_value', '')::numeric, 0);
  v_max numeric := nullif(p_rules ->> 'max_discount', '')::numeric;
  v_min numeric := coalesce(nullif(p_rules ->> 'min_bill_amount', '')::numeric, 0);
  v_applies text := coalesce(p_rules ->> 'applies_to', 'all');
  v_products boolean := coalesce((p_rules ->> 'include_products')::boolean, false);
  v_svc uuid[] := coalesce(array(select jsonb_array_elements_text(p_rules -> 'service_ids'))::uuid[], '{}');
  v_cats text[] := coalesce(array(select jsonb_array_elements_text(p_rules -> 'categories')), '{}');
  r record;
  v_amount numeric; v_kind text; v_sid uuid; v_cat text; v_ok boolean;
  v_idx int[] := '{}'; v_amt numeric[] := '{}';
  v_sub numeric := 0; v_disc numeric; v_alloc numeric := 0; v_share numeric;
  v_out jsonb := '[]'::jsonb; v_n int; v_i int;
begin
  if not public.is_active_staff() then
    return jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Only clinic staff can use coupons.');
  end if;
  if v_type not in ('percent', 'fixed') or v_value <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_rules', 'message', 'The coupon has no valid discount.');
  end if;

  for r in select t.l, t.ord from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality as t(l, ord) loop
    v_amount := coalesce(nullif(r.l ->> 'price', '')::numeric, 0) * coalesce(nullif(r.l ->> 'qty', '')::numeric, 1);
    v_kind := coalesce(r.l ->> 'kind', 'service');
    v_ok := false;
    if v_kind = 'service' then
      if v_applies = 'all' then
        v_ok := true;
      else
        v_sid := nullif(r.l ->> 'service_id', '')::uuid;
        select s.category into v_cat from public.services s where s.id = v_sid;
        v_ok := coalesce(v_sid = any (v_svc), false) or coalesce(v_cat = any (v_cats), false);
      end if;
    elsif v_kind = 'product' then
      v_ok := (v_applies = 'all' and v_products);
    end if;
    if v_ok and v_amount > 0 then
      v_idx := v_idx || (r.ord::int - 1);
      v_amt := v_amt || v_amount;
      v_sub := v_sub + v_amount;
    end if;
  end loop;

  if v_sub <= 0 then
    return jsonb_build_object('ok', false, 'code', 'no_eligible_items',
      'message', 'None of the items on this bill are covered by the coupon.');
  end if;
  if v_sub < v_min then
    return jsonb_build_object('ok', false, 'code', 'below_minimum', 'shortfall', v_min - v_sub, 'minimum', v_min,
      'message', format('The eligible bill must be at least ₹%s. Add ₹%s more.', trim(to_char(v_min, 'FM999999990.##')), trim(to_char(v_min - v_sub, 'FM999999990.##'))));
  end if;

  v_disc := case when v_type = 'percent' then round(v_sub * v_value / 100, 2) else v_value end;
  if v_type = 'percent' and v_max is not null then v_disc := least(v_disc, v_max); end if;
  v_disc := least(v_disc, v_sub);

  -- Spread over the eligible lines by price. Each line gets its share cut down to the paisa and the last
  -- line takes the remainder, so the shares add up exactly to the discount.
  v_n := coalesce(array_length(v_idx, 1), 0);
  for v_i in 1..v_n loop
    if v_i < v_n then
      v_share := trunc(v_disc * v_amt[v_i] / v_sub, 2);
      v_alloc := v_alloc + v_share;
    else
      v_share := least(v_disc - v_alloc, v_amt[v_i]);
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('line', v_idx[v_i], 'discount', v_share));
  end loop;

  return jsonb_build_object('ok', true, 'eligible_subtotal', v_sub, 'discount_amount', v_disc, 'line_discounts', v_out,
    'discount_type', v_type, 'discount_value', v_value);
end;
$fn$;

-- ── Checks that depend on the coupon, the patient and past use ──────────────────────────────────
create or replace function public.coupon_check_row(c public.coupons, p_patient_id uuid, p_lines jsonb, p_payment_type text)
returns jsonb language plpgsql stable security definer set search_path = public as $fn$
declare
  v_today date := public.coupon_today_ist();
  v_dob date; v_used int; v_used_by int; v_calc jsonb;
begin
  if c.status = 'draft' then
    return jsonb_build_object('ok', false, 'code', 'inactive', 'message', 'This coupon is not active yet.');
  elsif c.status = 'inactive' then
    return jsonb_build_object('ok', false, 'code', 'inactive', 'message', 'This coupon has been deactivated.');
  end if;
  if c.valid_from is not null and v_today < c.valid_from then
    return jsonb_build_object('ok', false, 'code', 'not_started', 'message', format('This coupon starts on %s.', to_char(c.valid_from, 'DD Mon YYYY')));
  end if;
  if c.valid_to is not null and v_today > c.valid_to then
    return jsonb_build_object('ok', false, 'code', 'expired', 'message', format('This coupon expired on %s.', to_char(c.valid_to, 'DD Mon YYYY')));
  end if;
  if p_patient_id is null then
    return jsonb_build_object('ok', false, 'code', 'patient_required', 'message', 'Choose the patient before applying a coupon.');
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
  select count(*) into v_used_by from public.coupon_redemptions where coupon_id = c.id and patient_id = p_patient_id and released_at is null;
  if c.max_uses_per_patient is not null and v_used_by >= c.max_uses_per_patient then
    return jsonb_build_object('ok', false, 'code', 'patient_limit', 'message', 'This patient has already used this coupon.');
  end if;

  v_calc := public.coupon_calc(to_jsonb(c), p_lines);
  if not (v_calc ->> 'ok')::boolean then return v_calc; end if;
  return v_calc || jsonb_build_object('coupon_id', c.id, 'code', c.code, 'name', c.name);
end;
$fn$;

-- Staff type a code on the billing screen: this says what it is worth, or why not.
create or replace function public.coupon_quote(p_code text, p_patient_id uuid, p_lines jsonb, p_payment_type text default 'One-time')
returns jsonb language plpgsql stable security definer set search_path = public as $fn$
declare c public.coupons;
begin
  if not public.is_active_staff() then
    return jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Only clinic staff can use coupons.');
  end if;
  select * into c from public.coupons where code = upper(btrim(coalesce(p_code, '')));
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This coupon code was not found.');
  end if;
  return public.coupon_check_row(c, p_patient_id, p_lines, p_payment_type);
end;
$fn$;

-- Called while the invoice is saved: checks again under a lock on the coupon, then records the use.
create or replace function public.coupon_redeem(
  p_coupon_id uuid, p_patient_id uuid, p_lines jsonb, p_payment_type text default 'One-time',
  p_invoice_id uuid default null, p_group_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $fn$
declare c public.coupons; v_res jsonb; v_id uuid;
begin
  if not public.is_active_staff() then
    return jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Only clinic staff can use coupons.');
  end if;
  select * into c from public.coupons where id = p_coupon_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This coupon code was not found.');
  end if;
  v_res := public.coupon_check_row(c, p_patient_id, p_lines, p_payment_type);
  if not (v_res ->> 'ok')::boolean then return v_res; end if;
  insert into public.coupon_redemptions (coupon_id, invoice_id, recurring_group_id, patient_id, discount_amount, redeemed_by)
  values (c.id, p_invoice_id, p_group_id, p_patient_id, (v_res ->> 'discount_amount')::numeric, auth.uid())
  returning id into v_id;
  return v_res || jsonb_build_object('redemption_id', v_id);
end;
$fn$;

-- A cancelled or merged invoice gives its use back.
create or replace function public.coupon_release(p_invoice_id uuid, p_reason text default 'invoice cancelled')
returns integer language plpgsql volatile security definer set search_path = public as $fn$
declare v_n integer;
begin
  if not public.is_active_staff() then return 0; end if;
  update public.coupon_redemptions set released_at = now(), release_reason = p_reason
   where invoice_id = p_invoice_id and released_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end;
$fn$;

-- The helpers are for the functions above and for staff through them; nobody calls them anonymously.
revoke all on function public.coupon_check_row(public.coupons, uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.coupon_calc(jsonb, jsonb) from public, anon;
revoke all on function public.coupon_quote(text, uuid, jsonb, text) from public, anon;
revoke all on function public.coupon_redeem(uuid, uuid, jsonb, text, uuid, uuid) from public, anon;
revoke all on function public.coupon_release(uuid, text) from public, anon;
grant execute on function public.coupon_calc(jsonb, jsonb) to authenticated, service_role;
grant execute on function public.coupon_quote(text, uuid, jsonb, text) to authenticated, service_role;
grant execute on function public.coupon_redeem(uuid, uuid, jsonb, text, uuid, uuid) to authenticated, service_role;
grant execute on function public.coupon_release(uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';
