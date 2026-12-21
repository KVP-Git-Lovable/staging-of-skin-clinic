-- Find Signals: region tiers become Mangalore, Udupi, Karnataka, South India, India.
-- Widens the allowed values on two existing tables; existing rows stay valid. Safe to run twice.
do $$
declare t text; c record;
begin
  foreach t in array array['signal_trends','signal_buzz'] loop
    for c in
      select conname from pg_constraint
      where conrelid = ('public.' || t)::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%region%'
    loop
      execute format('alter table public.%I drop constraint %I', t, c.conname);
    end loop;
    execute format('alter table public.%I add constraint %I check (region in (''mangalore'',''udupi'',''karnataka'',''south_india'',''india''))', t, t || '_region_tier_check');
  end loop;
end $$;
notify pgrst, 'reload schema';
