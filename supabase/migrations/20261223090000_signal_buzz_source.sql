-- Social buzz: mark each card as news-reported or a direct public post found by web search.
-- One new column; nothing else is touched. Safe to run twice.
alter table public.signal_buzz add column if not exists source text not null default 'news';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'signal_buzz_source_check') then
    alter table public.signal_buzz add constraint signal_buzz_source_check check (source in ('news','direct'));
  end if;
end $$;
notify pgrst, 'reload schema';
