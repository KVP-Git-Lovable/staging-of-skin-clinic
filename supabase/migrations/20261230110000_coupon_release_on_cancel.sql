-- A cancelled or merged invoice gives its coupon use back, so the code can be used again and the limits stay true.
-- Additive: one NEW function and one NEW trigger on invoices that only ever writes to coupon_redemptions.
-- It does nothing for any invoice that never used a coupon. Safe to run twice.
create or replace function public.coupon_release_on_invoice_change() returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  if (new.status = 'Cancelled' and old.status is distinct from new.status)
     or (new.cancelled_at is not null and old.cancelled_at is null)
     or (new.merged_into_invoice_id is not null and old.merged_into_invoice_id is null) then
    update public.coupon_redemptions
       set released_at = now(), release_reason = 'invoice cancelled or merged'
     where invoice_id = new.id and released_at is null;
  end if;
  return new;
end;
$fn$;
revoke all on function public.coupon_release_on_invoice_change() from public, anon, authenticated;
drop trigger if exists coupon_release_on_invoice_change_trg on public.invoices;
create trigger coupon_release_on_invoice_change_trg
  after update of status, cancelled_at, merged_into_invoice_id on public.invoices
  for each row execute function public.coupon_release_on_invoice_change();
