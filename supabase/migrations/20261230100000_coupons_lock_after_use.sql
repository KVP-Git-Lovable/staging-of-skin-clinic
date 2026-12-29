-- Once a coupon has been redeemed, its code and its discount cannot be edited: a different discount needs a
-- new coupon, so past invoices keep meaning what they said. Everything else (dates, limits, who it applies
-- to, active or not) stays editable. Additive: one NEW trigger on the NEW coupons table. Safe to run twice.
create or replace function public.coupons_lock_after_use() returns trigger language plpgsql as $fn$
begin
  if exists (select 1 from public.coupon_redemptions r where r.coupon_id = old.id)
     and (new.code is distinct from old.code
          or new.discount_type is distinct from old.discount_type
          or new.discount_value is distinct from old.discount_value
          or new.max_discount is distinct from old.max_discount) then
    raise exception 'This coupon has been used, so its code and discount cannot be changed. Create a new coupon instead.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$fn$;
drop trigger if exists coupons_lock_after_use_trg on public.coupons;
create trigger coupons_lock_after_use_trg before update on public.coupons
  for each row execute function public.coupons_lock_after_use();
