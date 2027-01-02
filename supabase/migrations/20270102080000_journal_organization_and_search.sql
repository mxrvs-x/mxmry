alter table public.journal_entries
  add column mood text check (
    mood in ('happy', 'calm', 'grateful', 'hopeful', 'neutral', 'tired', 'sad', 'anxious', 'frustrated')
  ),
  add column tags text[] not null default '{}' check (
    cardinality(tags) <= 12 and coalesce(array_ndims(tags), 1) = 1
    and array_position(tags, null) is null and octet_length(tags::text) <= 3000
  ),
  add column favorite boolean not null default false;

-- Keep entry details and the writing in the same optimistic-concurrency save.
create function public.save_journal_entry_details(
  p_id uuid,
  p_expected_revision integer,
  p_journal_date date,
  p_title text,
  p_body text,
  p_body_doc jsonb,
  p_mood text,
  p_tags text[],
  p_favorite boolean,
  p_mode text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_entry public.journal_entries%rowtype;
  expected_status text := case when p_mode = 'edit' then 'completed' else 'draft' end;
  next_status text := case when p_mode in ('edit', 'complete') then 'completed' else 'draft' end;
  version_kind text := case p_mode when 'edit' then 'edited' when 'complete' then 'completed' else 'saved' end;
begin
  if caller is null or p_mode is null or p_mode not in ('auto', 'save', 'complete', 'edit') then
    return null;
  end if;

  if p_expected_revision is null and p_mode <> 'edit' then
    insert into public.journal_entries
      (id, owner_id, journal_date, title, body, body_doc, mood, tags, favorite, status)
    values (p_id, caller, p_journal_date, p_title, p_body, p_body_doc, p_mood, p_tags, p_favorite, next_status)
    on conflict (id) do nothing
    returning * into current_entry;

    if found then
      if p_mode <> 'auto' then perform public.record_journal_version(current_entry, version_kind); end if;
      return current_entry.revision;
    end if;
  end if;

  select * into current_entry from public.journal_entries
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null
  for update;

  if not found then return null; end if;

  -- An explicit save can checkpoint an autosaved revision. An identical
  -- retry can also acknowledge a commit that already succeeded.
  if current_entry.revision in (p_expected_revision, coalesce(p_expected_revision::bigint, 0) + 1)
    and (current_entry.journal_date, current_entry.title, current_entry.body, current_entry.body_doc,
         current_entry.mood, current_entry.tags, current_entry.favorite, current_entry.status)
      is not distinct from (p_journal_date, p_title, p_body, p_body_doc, p_mood, p_tags, p_favorite, next_status)
  then
    if p_mode <> 'auto' then perform public.record_journal_version(current_entry, version_kind); end if;
    return current_entry.revision;
  end if;

  if current_entry.revision is distinct from p_expected_revision or current_entry.status <> expected_status then
    return null;
  end if;

  if p_mode = 'edit' then perform public.record_journal_version(current_entry, 'before_edit'); end if;

  update public.journal_entries
  set journal_date = p_journal_date, title = p_title, body = p_body, body_doc = p_body_doc,
      mood = p_mood, tags = p_tags, favorite = p_favorite, status = next_status
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null
  returning * into current_entry;

  if p_mode <> 'auto' then perform public.record_journal_version(current_entry, version_kind); end if;
  return current_entry.revision;
end;
$$;

revoke all on function public.save_journal_entry_details(uuid, integer, date, text, text, jsonb, text, text[], boolean, text)
  from public, anon, authenticated;
grant execute on function public.save_journal_entry_details(uuid, integer, date, text, text, jsonb, text, text[], boolean, text)
  to authenticated;

create function public.set_journal_entry_favorite(p_id uuid, p_favorite boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_favorite boolean;
begin
  if caller is null or p_favorite is null then return null; end if;

  select favorite into current_favorite from public.journal_entries
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null
  for update;

  if not found then return null; end if;
  if current_favorite is distinct from p_favorite then
    update public.journal_entries set favorite = p_favorite
    where id = p_id and owner_id = caller;
  end if;
  return p_favorite;
end;
$$;

revoke all on function public.set_journal_entry_favorite(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_journal_entry_favorite(uuid, boolean) to authenticated;

create function public.journal_tag_suggestions()
returns table (tag text)
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct item.tag
  from public.journal_entries as entry
  cross join lateral unnest(entry.tags) as item(tag)
  where entry.owner_id = (select auth.uid()) and entry.trashed_at is null
  order by item.tag
  limit 200;
$$;

revoke all on function public.journal_tag_suggestions() from public, anon, authenticated;
grant execute on function public.journal_tag_suggestions() to authenticated;

create function public.search_journal_entries(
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
  select entry.id, entry.journal_date, entry.title, entry.status, entry.mood, entry.tags,
    entry.favorite, entry.archived_at is not null
  from public.journal_entries as entry
  where entry.owner_id = (select auth.uid()) and entry.trashed_at is null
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

revoke all on function public.search_journal_entries(text, text, text, boolean, text, integer) from public, anon, authenticated;
grant execute on function public.search_journal_entries(text, text, text, boolean, text, integer) to authenticated;
