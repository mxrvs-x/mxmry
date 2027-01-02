alter table public.poems
  add column inspiration text check (char_length(inspiration) <= 2000),
  add column mood text check (
    mood in ('happy', 'calm', 'grateful', 'hopeful', 'neutral', 'tired', 'sad', 'anxious', 'frustrated')
  ),
  add column theme text check (char_length(theme) <= 120),
  add column tags text[] not null default '{}' check (
    cardinality(tags) <= 12 and coalesce(array_ndims(tags), 1) = 1
    and array_position(tags, null) is null and octet_length(tags::text) <= 3000
  ),
  add column cover_purge_started_at timestamptz;

grant insert (inspiration, mood, theme, tags), update (inspiration, mood, theme, tags)
on public.poems to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('poem-covers', 'poem-covers', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']);

create function public.poem_cover_access(p_name text, p_operation text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  parts text[] := string_to_array(p_name, '/');
  target uuid;
begin
  if caller is null or cardinality(parts) is distinct from 3
    or parts[1] is distinct from caller::text
    or parts[2] !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or parts[3] is distinct from 'cover'
  then
    return false;
  end if;
  target := parts[2]::uuid;

  if p_operation = 'read' then
    return exists (select 1 from public.poems where id = target and owner_id = caller);
  end if;

  -- Serialize cover writes with Trash, restore, and permanent deletion.
  perform 1 from public.poems
  where id = target and owner_id = caller and (
    (p_operation = 'write' and trashed_at is null)
    or (p_operation = 'delete' and (trashed_at is null or cover_purge_started_at is not null))
  )
  for share;
  return found;
end;
$$;

revoke all on function public.poem_cover_access(text, text) from public, anon, authenticated;
grant execute on function public.poem_cover_access(text, text) to authenticated;

create policy poem_covers_select on storage.objects for select to authenticated
using (bucket_id = 'poem-covers' and public.poem_cover_access(name, 'read'));

create policy poem_covers_insert on storage.objects for insert to authenticated
with check (bucket_id = 'poem-covers' and public.poem_cover_access(name, 'write'));

create policy poem_covers_update on storage.objects for update to authenticated
using (bucket_id = 'poem-covers' and public.poem_cover_access(name, 'write'))
with check (bucket_id = 'poem-covers' and public.poem_cover_access(name, 'write'));

create policy poem_covers_delete on storage.objects for delete to authenticated
using (bucket_id = 'poem-covers' and public.poem_cover_access(name, 'delete'));

create function public.begin_poem_cover_purge(p_id uuid, p_expected_revision integer)
returns table (purge_revision integer, remove_cover boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_poem public.poems%rowtype;
begin
  if caller is null or p_id is null or p_expected_revision is null then return; end if;
  select * into current_poem from public.poems
  where id = p_id and owner_id = caller and trashed_at is not null
  for update;

  if not found then
    if exists (select 1 from public.poem_deletions where poem_id = p_id and owner_id = caller) then
      return query select p_expected_revision, false;
    end if;
    return;
  end if;

  if current_poem.revision <> p_expected_revision and not (
    current_poem.cover_purge_started_at is not null
    and current_poem.revision = p_expected_revision::bigint + 1
  ) then return; end if;

  remove_cover := exists (
    select 1 from storage.objects
    where bucket_id = 'poem-covers' and name = caller::text || '/' || p_id::text || '/cover'
  );
  purge_revision := current_poem.revision;

  if remove_cover and current_poem.cover_purge_started_at is null then
    update public.poems set cover_purge_started_at = now()
    where id = p_id and owner_id = caller
    returning revision into purge_revision;
  end if;
  return next;
end;
$$;

revoke all on function public.begin_poem_cover_purge(uuid, integer) from public, anon, authenticated;
grant execute on function public.begin_poem_cover_purge(uuid, integer) to authenticated;

create function public.guard_poem_cover_purge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.cover_purge_started_at is not null and new.trashed_at is null then
      raise exception using errcode = 'P0001', message = 'Poem cover removal is in progress.';
    end if;
    return new;
  end if;

  if exists (
    select 1 from storage.objects
    where bucket_id = 'poem-covers' and name = old.owner_id::text || '/' || old.id::text || '/cover'
  ) then
    raise exception using errcode = 'P0001', message = 'Remove the poem cover through Storage first.';
  end if;
  return old;
end;
$$;

revoke all on function public.guard_poem_cover_purge() from public, anon, authenticated;

create trigger guard_poem_cover_restore
before update of trashed_at on public.poems
for each row execute function public.guard_poem_cover_purge();

create trigger guard_poem_cover_delete
before delete on public.poems
for each row execute function public.guard_poem_cover_purge();
