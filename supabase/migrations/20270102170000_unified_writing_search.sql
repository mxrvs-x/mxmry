create function public.search_writing(
  p_kind text,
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
  kind text, id uuid, written_on date, title text, status text,
  mood text, tags text[], favorite boolean, archived boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select writing.kind, writing.id, writing.written_on, writing.title, writing.status,
    writing.mood, writing.tags, writing.favorite, writing.archived
  from (
    select 'journal'::text as kind, entry.id, entry.journal_date as written_on, entry.title, entry.status,
      entry.mood, entry.tags, entry.favorite, entry.archived_at is not null as archived, entry.body
    from public.journal_entries as entry
    where (p_kind is null or p_kind = 'journal')
      and entry.owner_id = (select auth.uid()) and entry.trashed_at is null

    union all

    select 'poem'::text, poem.id, poem.date_written, poem.title, poem.status,
      poem.mood, poem.tags, poem.favorite, false, poem.body
    from public.poems as poem
    where (p_kind is null or p_kind = 'poem')
      and poem.owner_id = (select auth.uid()) and poem.trashed_at is null
  ) as writing
  where (p_start_date is null or writing.written_on >= p_start_date)
    and (p_end_date is null or writing.written_on <= p_end_date)
    and (p_status is null or writing.status = p_status)
    and (p_mood is null or writing.mood = p_mood)
    and (p_tag is null or p_tag = any(writing.tags))
    and (not coalesce(p_favorite_only, false) or writing.favorite)
    and (
      p_text is null
      or strpos(lower(coalesce(writing.title, '')), lower(p_text)) > 0
      or strpos(lower(writing.body), lower(p_text)) > 0
    )
  order by writing.written_on desc, writing.id desc, writing.kind
  limit 21 offset greatest(0, least(coalesce(p_offset, 0), 19999980));
$$;

revoke all on function public.search_writing(text, text, text, text, boolean, text, integer, date, date)
from public, anon, authenticated;
grant execute on function public.search_writing(text, text, text, text, boolean, text, integer, date, date)
to authenticated;

create function public.writing_tag_suggestions()
returns table (tag text)
language sql
stable
security invoker
set search_path = ''
as $$
  select unnest(entry.tags) as tag
  from public.journal_entries as entry
  where entry.owner_id = (select auth.uid()) and entry.trashed_at is null
  union
  select unnest(poem.tags) as tag
  from public.poems as poem
  where poem.owner_id = (select auth.uid()) and poem.trashed_at is null
  order by tag
  limit 200;
$$;

revoke all on function public.writing_tag_suggestions() from public, anon, authenticated;
grant execute on function public.writing_tag_suggestions() to authenticated;

-- Keep existing clients working through the same search implementation.
create or replace function public.search_journal_entries(
  p_text text, p_mood text, p_tag text, p_favorite_only boolean, p_status text,
  p_offset integer, p_start_date date, p_end_date date
)
returns table (
  id uuid, journal_date date, title text, status text, mood text, tags text[], favorite boolean, archived boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select found.id, found.written_on, found.title, found.status, found.mood, found.tags, found.favorite, found.archived
  from public.search_writing('journal', p_text, p_mood, p_tag, p_favorite_only,
    p_status, p_offset, p_start_date, p_end_date) as found;
$$;

create or replace function public.search_poems(
  p_text text, p_mood text, p_tag text, p_favorite_only boolean, p_status text, p_offset integer
)
returns table (
  id uuid, date_written date, title text, status text, mood text, tags text[], favorite boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select found.id, found.written_on, found.title, found.status, found.mood, found.tags, found.favorite
  from public.search_writing('poem', p_text, p_mood, p_tag, p_favorite_only,
    p_status, p_offset, null, null) as found;
$$;
