create function public.search_journal_entries(
  p_text text,
  p_mood text,
  p_tag text,
  p_favorite_only boolean,
  p_status text,
  p_offset integer,
  p_start_date date,
  p_end_date date
)
returns table (
  id uuid, journal_date date, title text, status text, mood text, tags text[], favorite boolean, archived boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select entry.id, entry.journal_date, entry.title, entry.status, entry.mood, entry.tags,
    entry.favorite, entry.archived_at is not null
  from public.journal_entries as entry
  where entry.owner_id = (select auth.uid()) and entry.trashed_at is null
    and (p_start_date is null or entry.journal_date >= p_start_date)
    and (p_end_date is null or entry.journal_date <= p_end_date)
    and (p_status is null or entry.status = p_status)
    and (p_mood is null or entry.mood = p_mood)
    and (p_tag is null or p_tag = any(entry.tags))
    and (not coalesce(p_favorite_only, false) or entry.favorite)
    and (
      p_text is null
      or strpos(lower(coalesce(entry.title, '')), lower(p_text)) > 0
      or strpos(lower(entry.body), lower(p_text)) > 0
    )
  order by entry.journal_date desc, entry.id desc
  limit 21 offset greatest(0, least(coalesce(p_offset, 0), 19999980));
$$;

revoke all on function public.search_journal_entries(text, text, text, boolean, text, integer, date, date)
from public, anon, authenticated;
grant execute on function public.search_journal_entries(text, text, text, boolean, text, integer, date, date)
to authenticated;

-- Keep existing clients on the same search implementation with no date bounds.
create or replace function public.search_journal_entries(
  p_text text,
  p_mood text,
  p_tag text,
  p_favorite_only boolean,
  p_status text,
  p_offset integer
)
returns table (
  id uuid, journal_date date, title text, status text, mood text, tags text[], favorite boolean, archived boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from public.search_journal_entries(p_text, p_mood, p_tag, p_favorite_only, p_status, p_offset, null, null);
$$;
