insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('journal-photos', 'journal-photos', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']);

alter table public.journal_entries add column photo_purge_started_at timestamptz;

-- Storage paths contain exactly the owner, entry, and photo UUIDs.
create function public.journal_photo_access(p_name text, p_operation text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  parts text[] := string_to_array(p_name, '/');
  entry_id uuid;
begin
  if caller is null or cardinality(parts) is distinct from 3
    or parts[1] is distinct from caller::text
    or parts[2] !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or parts[3] !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  then
    return false;
  end if;

  entry_id := parts[2]::uuid;

  if p_operation = 'insert' then
    -- Hold the parent row while Storage creates its object metadata.
    perform 1 from public.journal_entries
    where id = entry_id and owner_id = caller and archived_at is null and trashed_at is null
    for share;
    return found;
  end if;

  return exists (
    select 1 from public.journal_entries
    where id = entry_id and owner_id = caller and (
      p_operation = 'select' or (p_operation = 'delete' and (
        (archived_at is null and trashed_at is null) or photo_purge_started_at is not null
      ))
    )
  );
end;
$$;

revoke all on function public.journal_photo_access(text, text) from public, anon, authenticated;
grant execute on function public.journal_photo_access(text, text) to authenticated;

create policy journal_photos_select on storage.objects
for select to authenticated
using (bucket_id = 'journal-photos' and public.journal_photo_access(name, 'select'));

create policy journal_photos_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'journal-photos' and public.journal_photo_access(name, 'insert'));

create policy journal_photos_delete on storage.objects
for delete to authenticated
using (bucket_id = 'journal-photos' and public.journal_photo_access(name, 'delete'));

create function public.begin_journal_photo_purge(p_id uuid, p_expected_revision integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_entry public.journal_entries%rowtype;
begin
  if caller is null or p_expected_revision is null then return null; end if;

  select * into current_entry from public.journal_entries
  where id = p_id and owner_id = caller and trashed_at is not null
  for update;

  if not found then return null; end if;
  if current_entry.photo_purge_started_at is not null then
    if current_entry.revision in (p_expected_revision, p_expected_revision::bigint + 1) then
      return current_entry.revision;
    end if;
    return null;
  end if;
  if current_entry.revision <> p_expected_revision then return null; end if;

  update public.journal_entries
  set photo_purge_started_at = now()
  where id = p_id and owner_id = caller
  returning revision into current_entry.revision;

  return current_entry.revision;
end;
$$;

revoke all on function public.begin_journal_photo_purge(uuid, integer) from public, anon, authenticated;
grant execute on function public.begin_journal_photo_purge(uuid, integer) to authenticated;

create function public.guard_journal_photo_purge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.photo_purge_started_at is not null and new.trashed_at is null then
      raise exception using errcode = 'P0001', message = 'Journal photo purge is in progress.';
    end if;
    return new;
  end if;

  if exists (
    select 1 from storage.objects
    where bucket_id = 'journal-photos'
      and name like old.owner_id::text || '/' || old.id::text || '/%'
  ) then
    raise exception using errcode = 'P0001', message = 'Remove the journal photos through Storage first.';
  end if;
  return old;
end;
$$;

revoke all on function public.guard_journal_photo_purge() from public, anon, authenticated;

create trigger guard_journal_photo_purge
before update of trashed_at on public.journal_entries
for each row execute function public.guard_journal_photo_purge();

create trigger guard_journal_photo_delete
before delete on public.journal_entries
for each row execute function public.guard_journal_photo_purge();
