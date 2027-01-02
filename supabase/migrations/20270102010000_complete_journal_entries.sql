grant insert (status), update (status) on public.journal_entries to authenticated;

alter policy journal_entries_insert_own_draft on public.journal_entries
  rename to journal_entries_insert_own;

alter policy journal_entries_insert_own on public.journal_entries
  with check ((select auth.uid()) = owner_id);

alter policy journal_entries_update_own_draft on public.journal_entries
  with check ((select auth.uid()) = owner_id);

create index journal_entries_owner_completed_date_idx
  on public.journal_entries (owner_id, journal_date)
  where status = 'completed';

create function public.journal_completed_day_count()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(distinct journal_date)::integer
  from public.journal_entries
  where owner_id = (select auth.uid()) and status = 'completed';
$$;

revoke all on function public.journal_completed_day_count() from public, anon, authenticated;
grant execute on function public.journal_completed_day_count() to authenticated;
