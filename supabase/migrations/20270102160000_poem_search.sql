create function public.search_poems(
  p_text text,
  p_mood text,
  p_tag text,
  p_favorite_only boolean,
  p_status text,
  p_offset integer
)
returns table (
  id uuid, date_written date, title text, status text, mood text, tags text[], favorite boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select poem.id, poem.date_written, poem.title, poem.status, poem.mood, poem.tags, poem.favorite
  from public.poems as poem
  where poem.owner_id = (select auth.uid()) and poem.trashed_at is null
    and (p_status is null or poem.status = p_status)
    and (p_mood is null or poem.mood = p_mood)
    and (p_tag is null or p_tag = any(poem.tags))
    and (not coalesce(p_favorite_only, false) or poem.favorite)
    and (
      p_text is null
      or strpos(lower(coalesce(poem.title, '')), lower(p_text)) > 0
      or strpos(lower(poem.body), lower(p_text)) > 0
    )
  order by poem.date_written desc, poem.id desc
  limit 21 offset greatest(0, least(coalesce(p_offset, 0), 19999980));
$$;

revoke all on function public.search_poems(text, text, text, boolean, text, integer)
from public, anon, authenticated;
grant execute on function public.search_poems(text, text, text, boolean, text, integer)
to authenticated;
