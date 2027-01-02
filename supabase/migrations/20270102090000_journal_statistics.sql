create function public.journal_statistics(p_month date, p_today date)
returns table (
  tracking_start date,
  entry_count bigint,
  word_count bigint,
  completed_days integer,
  missed_days integer,
  current_streak integer,
  longest_streak integer,
  month_completed_days integer,
  month_tracked_days integer,
  year_completed_days integer,
  year_tracked_days integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with periods as (
    select
      date_trunc('month', p_month::timestamp)::date as month_start,
      (date_trunc('month', p_month::timestamp) + interval '1 month')::date as month_end,
      date_trunc('year', p_month::timestamp)::date as year_start,
      (date_trunc('year', p_month::timestamp) + interval '1 year')::date as year_end
  ),
  daily as (
    select journal_date, bool_or(status = 'completed') as completed,
      count(*) as entries, sum(regexp_count(body, '[^[:space:]]+')) as words
    from public.journal_entries
    where owner_id = (select auth.uid()) and trashed_at is null and journal_date <= p_today
    group by journal_date
  ),
  totals as (
    select
      min(journal_date) as started,
      coalesce(sum(entries), 0)::bigint as entries,
      coalesce(sum(words), 0)::bigint as words,
      count(*) filter (where completed)::integer as completed,
      count(*) filter (where completed and journal_date < p_today)::integer as earlier_completed,
      coalesce(bool_or(completed and journal_date = p_today), false) as today_completed,
      count(*) filter (
        where completed and journal_date >= periods.month_start and journal_date < periods.month_end
      )::integer as month_completed,
      count(*) filter (
        where completed and journal_date >= periods.year_start and journal_date < periods.year_end
      )::integer as year_completed
    from daily cross join periods
  ),
  streak_days as (
    select journal_date, journal_date - (row_number() over (order by journal_date))::integer as run
    from daily where completed
  ),
  runs as (
    select max(journal_date) as last_day, count(*)::integer as days
    from streak_days group by run
  ),
  streaks as (
    select
      coalesce(max(days) filter (where last_day >= p_today - 1), 0) as current,
      coalesce(max(days), 0) as longest
    from runs
  ),
  tracked as (
    select case when today_completed then p_today else p_today - 1 end as last_day
    from totals
  )
  select
    totals.started,
    totals.entries,
    totals.words,
    totals.completed,
    coalesce(p_today - totals.started, 0) - totals.earlier_completed,
    streaks.current,
    streaks.longest,
    totals.month_completed,
    case when totals.started is null then 0 else greatest(
      0, least(tracked.last_day, periods.month_end - 1) - greatest(totals.started, periods.month_start) + 1
    ) end,
    totals.year_completed,
    case when totals.started is null then 0 else greatest(
      0, least(tracked.last_day, periods.year_end - 1) - greatest(totals.started, periods.year_start) + 1
    ) end
  from totals cross join periods cross join streaks cross join tracked;
$$;

revoke all on function public.journal_statistics(date, date) from public, anon, authenticated;
grant execute on function public.journal_statistics(date, date) to authenticated;

-- Keep the journal overview consistent with the statistics page's date scope.
create or replace function public.journal_completed_day_count()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(distinct journal_date)::integer
  from public.journal_entries
  where owner_id = (select auth.uid()) and status = 'completed' and trashed_at is null
    and journal_date <= (now() at time zone 'Asia/Manila')::date;
$$;
