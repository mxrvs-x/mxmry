create index journal_entries_owner_date_updated_idx
  on public.journal_entries (owner_id, journal_date, updated_at desc, id desc);

create function public.journal_calendar_days(month_date date)
returns table (journal_date date, status text)
language sql
stable
security invoker
set search_path = ''
as $$
  select entries.journal_date,
    case when bool_or(entries.status = 'completed') then 'completed' else 'draft' end
  from public.journal_entries as entries
  where entries.owner_id = (select auth.uid())
    and entries.journal_date >= date_trunc('month', month_date::timestamp)::date
    and entries.journal_date < (date_trunc('month', month_date::timestamp) + interval '1 month')::date
  group by entries.journal_date;
$$;

revoke all on function public.journal_calendar_days(date) from public, anon, authenticated;
grant execute on function public.journal_calendar_days(date) to authenticated;
